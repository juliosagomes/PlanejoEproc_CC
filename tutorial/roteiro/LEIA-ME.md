# Roteiro do tutorial

Um arquivo por módulo, ou por capítulo quando o capítulo é grande. Piloto:
`A-conceitos.md` e `C3-regra-atp.md` (ver `../PLANO.md`, Etapas).

## Como ler

Cada fala tem um id estável (`a1-03`), que vira o nome do arquivo de áudio. Não
renumere falas já gravadas: fala nova entre `a1-03` e `a1-04` vira `a1-03b`.

```
### a1-03
Cena: cards, acende "Analisar Contestação"
Gatilhos: "de trabalho", "gabinete"

Texto que vai ser dito, exatamente como será dito.
```

- **Cena**: o que o palco mostra (tipos em `../PLANO.md`).
- **Gatilhos**: palavras da fala que acendem os itens da cena, na ordem.
- O parágrafo sem rótulo é a narração. Só ele vai para o áudio e para a legenda.
- `[conferir: ...]` marca o que depende de confirmação no Eproc ou da sua
  experiência. Nenhuma fala com `[conferir]` é gravada.
- `[captura: ...]` marca um rótulo de tela do Eproc que se confirma na hora de
  capturar a tela. A fala pode ser gravada depois disso.
- `> Na tela:` marca texto que aparece escrito e não é narrado (perguntas,
  respostas, tarefas).

O texto é escrito para uma voz só, falado: frases curtas, sem parênteses, nomes
de localizador entre aspas para quem lê saber onde há pausa.

## Gravação, se a narração for sua

Antes de gravar tudo, grave só o `a1-localizador` e me mande. É com ele que
ajusto o tratamento do som.

**Lugar e equipamento**

- Sala silenciosa, com cortina, armário ou estante. Sala vazia de paredes lisas
  ecoa.
- Fone com microfone, ou o celular a um palmo da boca, apoiado, sem segurar na
  mão.
- O mesmo lugar e o mesmo microfone em todas as sessões. Diferença de ambiente
  entre capítulos é o que mais se nota, e o que menos tem conserto depois.
- No Windows, em Configurações > Sistema > Som > (o microfone) > Propriedades,
  desligue "Melhorias de áudio", se existir. O gravador desliga o tratamento do
  navegador, mas não o do Windows.

**O gravador**

`node tutorial/gravador/servidor.mjs` e abra http://localhost:5178 no Chrome.

- Ative o microfone e escolha qual usar.
- Meça o silêncio da sala: 5 segundos calado. Abaixo de −60 dBFS é ótimo, e
  acima de −50 é alto demais.
- Cada fala aparece grande na tela. Espaço grava, espaço para. Fale com o
  medidor entre as duas marcas (−12 e −6 dBFS).
- Depois de cada tomada, o gravador diz se estourou ou ficou baixa.
- Errou? Grave de novo. A última tomada é a que vale, e as anteriores ficam
  guardadas.
- Fala marcada `[conferir]` não grava. Fala com `[captura]` grava, com aviso.
- Fale como explicaria a um colega na mesa ao lado, sem voz de locutor.

As tomadas ficam em `tutorial/audio-bruto/<fala>/`, em WAV de 32 bits sem
nenhum tratamento, com o texto lido e o hash dele ao lado. Essa pasta não vai
para o git.

**O que eu faço com as tomadas** (`python tutorial/gravador/tratar.py a1`)

1. Pego a última tomada de cada fala e confiro se o hash do texto ainda é o do
   roteiro.
2. Transcrevo localmente (faster-whisper, nada sai do computador), com o tempo
   de cada palavra, e aviso onde o texto lido difere do escrito.
3. Corto o silêncio do começo e do fim, deixando uma margem curta.
4. Trato o som com `ffmpeg`: corte de graves abaixo de 80 Hz, redução de ruído,
   um portão suave que abaixa o fundo nas pausas, compressão leve e volume
   uniforme entre as falas (-18 LUFS).
5. Exporto cada fala em Opus mono (`tutorial/audio/`), com o hash do texto e o
   tempo de cada palavra ao lado, e monto em `audio-bruto/_previa/` o capítulo
   antes e depois do tratamento, para ouvir de uma vez.

O tempo de cada palavra tem um ganho extra: as palavras-gatilho acendem no
instante exato em que são ditas, e não por estimativa, como no podcast.
