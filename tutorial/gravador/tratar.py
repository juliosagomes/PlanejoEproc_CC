"""Trata as tomadas do gravador e gera o áudio final de cada fala.

Uso (na raiz do projeto):
    python tutorial/gravador/tratar.py a1          # todas as falas que começam com a1
    python tutorial/gravador/tratar.py a1-01 a1-02
    python tutorial/gravador/tratar.py a1 --aceitar-texto a1-02
        # a tomada de a1-02 passa a valer para o texto atual do roteiro
        # (depois de ajustar o roteiro ao que foi dito)

Para cada fala, pega a tomada mais recente de tutorial/audio-bruto/<fala>/ e:
  1. confere se o texto do roteiro ainda é o que foi lido (hash);
  2. transcreve localmente (faster-whisper), com o tempo de cada palavra, e
     lista onde o lido difere do escrito;
  3. corta o silêncio do começo e do fim, e com ele os cliques da tecla;
  4. passa-altas em 80 Hz, redução de ruído, portão suave nas pausas,
     compressão leve e volume uniforme (-18 LUFS, pico -1,5 dBTP);
  5. grava tutorial/audio/<fala>.opus e <fala>.json (hash, duração, palavras).

Gera também, em tutorial/audio-bruto/_previa/, o capítulo inteiro antes e
depois do tratamento, para ouvir de uma vez.

Requer ffmpeg no PATH, numpy, faster-whisper e o modelo large-v3 em cache.
"""

import argparse
import json
import re
import subprocess
import sys
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np

RAIZ = Path(__file__).resolve().parents[2]
BRUTO = RAIZ / 'tutorial' / 'audio-bruto'
SAIDA = RAIZ / 'tutorial' / 'audio'
PREVIA = BRUTO / '_previa'
TAXA = 48000
VOCABULARIO = 'Eproc, vara, localizadores, ATP, Analisar Contestação, Conclusos para Decisão, secretaria, gabinete.'

# Os primeiros e os últimos instantes da tomada têm o clique da tecla.
IGNORAR_INICIO = 0.35
IGNORAR_FIM = 0.25
MARGEM_ANTES = 0.12
MARGEM_DEPOIS = 0.25


def roteiro():
    saida = subprocess.run(['node', str(Path(__file__).with_name('roteiro.mjs'))],
                           capture_output=True, check=True).stdout
    return {f['id']: f for c in json.loads(saida) for f in c['falas']}


def ultima_tomada(fala_id):
    tomadas = sorted((BRUTO / fala_id).glob('*.wav'))
    return tomadas[-1] if tomadas else None


def decodificar(caminho, taxa=TAXA, filtros=None):
    cmd = ['ffmpeg', '-v', 'error', '-i', str(caminho)]
    if filtros:
        cmd += ['-af', filtros]
    cmd += ['-ac', '1', '-ar', str(taxa), '-f', 'f32le', '-']
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, dtype='<f4').copy()


def limites_da_fala(x):
    """Início e fim da voz, pela energia em blocos de 10 ms."""
    bloco = TAXA // 100
    n = len(x) // bloco
    energia = 20 * np.log10(np.sqrt((x[:n * bloco].reshape(n, bloco) ** 2).mean(1)) + 1e-12)
    fundo = float(np.percentile(energia, 5))
    primeiro = int(IGNORAR_INICIO * 100)
    ultimo = n - int(IGNORAR_FIM * 100)
    voz = np.where(energia[primeiro:ultimo] > fundo + 15)[0] + primeiro
    if len(voz) == 0:
        return None, fundo
    inicio = max(IGNORAR_INICIO, voz[0] / 100 - MARGEM_ANTES)
    fim = min(n / 100 - IGNORAR_FIM, (voz[-1] + 1) / 100 + MARGEM_DEPOIS)
    return (float(inicio), float(fim)), fundo


def normalizar(texto):
    texto = unicodedata.normalize('NFC', texto.lower())
    return re.sub(r'[^\w ]', ' ', texto).split()


def divergencias(escrito, lido):
    a, b = normalizar(escrito), normalizar(lido)
    return [
        {'tipo': op, 'roteiro': ' '.join(a[i1:i2]), 'lido': ' '.join(b[j1:j2])}
        for op, i1, i2, j1, j2 in SequenceMatcher(None, a, b, autojunk=False).get_opcodes()
        if op != 'equal'
    ]


def loudnorm(entrada, filtros):
    """Duas passadas: mede e depois aplica, linear, para não bombear o volume."""
    alvo = 'I=-18:TP=-1.5:LRA=7'
    medida = subprocess.run(
        ['ffmpeg', '-hide_banner', '-nostats', '-i', str(entrada), '-af',
         f'{filtros},loudnorm={alvo}:print_format=json', '-f', 'null', '-'],
        capture_output=True, text=True, encoding='utf-8', errors='replace', check=True).stderr
    m = json.loads(medida[medida.rindex('{'):medida.rindex('}') + 1])
    return (f"{filtros},loudnorm={alvo}:measured_I={m['input_i']}:measured_TP={m['input_tp']}"
            f":measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}"
            f":offset={m['target_offset']}:linear=true")


def tratar(fala, tomada, modelo, aceitar):
    meta_tomada = tomada.with_suffix('.json')
    meta = json.loads(meta_tomada.read_text(encoding='utf-8'))
    if aceitar:
        meta['texto'], meta['hash'] = fala['texto'], fala['hash']
        meta_tomada.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding='utf-8')
    texto_mudou = meta.get('hash') != fala['hash']

    bruto = decodificar(tomada)
    limites, fundo = limites_da_fala(bruto)
    if not limites:
        return {'id': fala['id'], 'erro': 'nenhuma voz encontrada'}
    inicio, fim = limites

    segmentos, _ = modelo.transcribe(decodificar(tomada, 16000), language='pt', word_timestamps=True,
                                     beam_size=5, initial_prompt=VOCABULARIO)
    palavras = [[w.word.strip(), round(w.start - inicio, 2), round(w.end - inicio, 2)]
                for s in segmentos for w in s.words]
    lido = ' '.join(p[0] for p in palavras)

    # Redução de ruído moderada e um portão suave: nas pausas o fundo cai 12 dB
    # (range=0.25), sem cortar o fim das palavras. Medido em a1: fundo das
    # pausas de -48 para -66 dBFS, com a voz intacta.
    nf = max(-60, min(-35, round(fundo) + 5))
    limiar = 10 ** ((fundo + 10) / 20)
    filtros = (f'atrim={inicio:.3f}:{fim:.3f},asetpts=PTS-STARTPTS,'
               'highpass=f=80:poles=2,highpass=f=80:poles=2,'
               f'afftdn=nr=12:nf={nf},'
               f'agate=threshold={limiar:.5f}:ratio=2:range=0.25:attack=5:release=150,'
               'acompressor=threshold=-24dB:ratio=2.5:attack=10:release=200,'
               f'afade=t=in:d=0.02,afade=t=out:st={fim - inicio - 0.06:.3f}:d=0.06')
    SAIDA.mkdir(parents=True, exist_ok=True)
    opus = SAIDA / f"{fala['id']}.opus"
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(tomada), '-af', loudnorm(tomada, filtros),
                    '-ac', '1', '-ar', str(TAXA), '-c:a', 'libopus', '-b:a', '48k', str(opus)], check=True)

    resultado = {
        'id': fala['id'],
        'hash': meta.get('hash'),
        'tomada': tomada.name,
        'duracao': round(fim - inicio, 2),
        'palavras': palavras,
        'lido': lido,
        'divergencias': divergencias(fala['texto'], lido),
    }
    (SAIDA / f"{fala['id']}.json").write_text(json.dumps(resultado, ensure_ascii=False, indent=1), encoding='utf-8')
    resultado.update(textoMudou=texto_mudou, fundoDb=round(fundo, 1), corte=[round(inicio, 2), round(fim, 2)],
                     filtros=filtros)
    return resultado


def previa(nome, entradas):
    """Concatena as falas com 0,7 s de silêncio entre elas, em WAV."""
    PREVIA.mkdir(parents=True, exist_ok=True)
    cmd = ['ffmpeg', '-v', 'error', '-y']
    for e in entradas:
        cmd += ['-i', str(e)]
    partes = ''.join(f'[{i}:a]aresample={TAXA},aformat=channel_layouts=mono,apad=pad_dur=0.7[p{i}];'
                     for i in range(len(entradas)))
    juntar = ''.join(f'[p{i}]' for i in range(len(entradas)))
    cmd += ['-filter_complex', f'{partes}{juntar}concat=n={len(entradas)}:v=0:a=1[s]', '-map', '[s]',
            '-c:a', 'pcm_s16le', str(PREVIA / nome)]
    subprocess.run(cmd, check=True)


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    ap = argparse.ArgumentParser()
    ap.add_argument('falas', nargs='+', help='ids de fala ou prefixos (a1, c3)')
    ap.add_argument('--aceitar-texto', nargs='*', default=[], metavar='FALA')
    args = ap.parse_args()

    todas = roteiro()
    ids = [i for i in todas if any(i == f or i.startswith(f + '-') for f in args.falas)]
    if not ids:
        sys.exit('Nenhuma fala corresponde.')

    from faster_whisper import WhisperModel
    modelo = WhisperModel('large-v3', device='cpu', compute_type='int8')

    feitos, brutos = [], []
    for fala_id in ids:
        tomada = ultima_tomada(fala_id)
        if not tomada:
            print(f'{fala_id}: sem tomada')
            continue
        r = tratar(todas[fala_id], tomada, modelo, fala_id in args.aceitar_texto)
        if 'erro' in r:
            print(f"{fala_id}: {r['erro']}")
            continue
        feitos.append(SAIDA / f'{fala_id}.opus')
        recorte = PREVIA / f'.{fala_id}-bruto.wav'
        PREVIA.mkdir(parents=True, exist_ok=True)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(tomada), '-af',
                        f"atrim={r['corte'][0]}:{r['corte'][1]}", '-c:a', 'pcm_s16le', str(recorte)], check=True)
        brutos.append(recorte)
        aviso = '  TEXTO MUDOU desde a gravação' if r['textoMudou'] else ''
        print(f"{fala_id}: {r['duracao']} s, fundo {r['fundoDb']} dBFS, corte {r['corte']}{aviso}")
        for d in r['divergencias']:
            print(f"    {d['tipo']}: roteiro [{d['roteiro']}] / lido [{d['lido']}]")

    if feitos:
        prefixo = '_'.join(args.falas)
        previa(f'{prefixo}-antes.wav', brutos)
        previa(f'{prefixo}-depois.wav', feitos)
        for b in brutos:
            b.unlink()
        print(f'Prévia: {PREVIA / (prefixo + "-antes.wav")} e {prefixo}-depois.wav')


if __name__ == '__main__':
    main()
