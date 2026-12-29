// Grava cada fala do roteiro em WAV de 32 bits float, sem nenhum tratamento:
// o navegador não filtra ruído, não cancela eco e não mexe no ganho. A limpeza
// é feita depois, sobre a tomada bruta, que fica guardada.

const $ = (id) => document.getElementById(id);
const SEGUNDOS_TOM = 5;
const PRE_ROLAGEM = 0.3; // segundos de áudio antes do clique, para não cortar a primeira sílaba

const estado = {
  capitulos: [],
  falas: [],
  tom: [],
  i: 0,
  ctx: null,
  stream: null,
  fonte: null,
  no: null,
  gravando: null, // { id, blocos, auto }
  anel: [],
  picoVisual: -90,
  audio: null,
};

const db = (x) => (x > 0 ? 20 * Math.log10(x) : -90);
const fmt = (v) => `${v.toFixed(1).replace('.', ',')}`;

/* ------------------------------ roteiro ------------------------------ */

async function carregarRoteiro() {
  const r = await fetch('/api/roteiro').then((x) => x.json());
  estado.capitulos = r.capitulos;
  estado.falas = r.capitulos.flatMap((c) => c.falas.map((f) => ({ ...f, capitulo: c })));
  estado.tom = r.tomDaSala;
  desenharLista();
  mostrarFala();
  mostrarTom();
}

function situacao(f) {
  if (f.pendencias.includes('conferir')) return { classe: 'bloq', texto: 'não gravar' };
  const ultima = f.tomadas.at(-1);
  if (ultima && ultima.hash !== f.hash) return { classe: 'aviso', texto: 'texto mudou' };
  if (ultima) return { classe: 'ok', texto: `✓ ${f.tomadas.length}` };
  if (f.pendencias.includes('captura')) return { classe: 'aviso', texto: 'após captura' };
  return { classe: '', texto: '' };
}

function desenharLista() {
  const nav = $('lista');
  nav.replaceChildren();
  for (const c of estado.capitulos) {
    const h = document.createElement('h2');
    h.textContent = `${c.id} · ${c.titulo}`;
    nav.append(h);
    for (const f of c.falas) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fala';
      const idx = estado.falas.findIndex((x) => x.id === f.id);
      b.setAttribute('aria-current', String(idx === estado.i));
      const s = situacao(estado.falas[idx]);
      b.innerHTML = `<span class="id"></span><span class="selo ${s.classe}"></span>`;
      b.querySelector('.id').textContent = f.id;
      b.querySelector('.selo').textContent = s.texto;
      b.addEventListener('click', () => irPara(idx));
      nav.append(b);
    }
  }
}

function mostrarFala() {
  const f = estado.falas[estado.i];
  if (!f) return;
  $('cabeca').textContent = `${f.capitulo.id} · ${f.capitulo.titulo} — fala ${f.id} (${estado.i + 1} de ${estado.falas.length})`;
  $('texto').textContent = f.texto;
  const avisos = $('avisos');
  avisos.replaceChildren();
  const aviso = (txt, bloq) => {
    const d = document.createElement('div');
    d.className = `aviso-fala${bloq ? ' bloq' : ''}`;
    d.textContent = txt;
    avisos.append(d);
  };
  if (f.pendencias.includes('conferir')) aviso('Esta fala depende de conferência no roteiro. Não grave ainda.', true);
  if (f.pendencias.includes('captura')) aviso('Um rótulo desta fala só se confirma ao capturar a tela do Eproc. Se gravar agora, talvez seja preciso regravar.');
  const ultima = f.tomadas.at(-1);
  if (ultima && ultima.hash !== f.hash) aviso('O texto mudou depois da última tomada. Grave de novo.');
  $('btOuvir').disabled = !ultima;
  $('resultado').textContent = ultima
    ? `${f.tomadas.length} tomada(s). Última: pico ${fmt(ultima.picoDb)} dBFS, ${fmt(ultima.duracao)} s.`
    : 'Nenhuma tomada ainda.';
  atualizarBotaoGravar();
}

function irPara(i) {
  if (estado.gravando) return;
  estado.i = Math.max(0, Math.min(estado.falas.length - 1, i));
  pararAudio();
  desenharLista();
  mostrarFala();
}

function mostrarTom() {
  const t = estado.tom.at(-1);
  $('tomInfo').textContent = t ? `Silêncio da sala: ${fmt(t.fundoDb)} dBFS — ${avaliarFundo(t.fundoDb)}` : 'Meça antes de começar.';
}

function avaliarFundo(v) {
  if (v <= -60) return 'ótimo';
  if (v <= -50) return 'aceitável';
  return 'alto: desligue ventilador e ar, feche a janela';
}

/* ------------------------------ áudio ------------------------------ */

async function ativarMicrofone(deviceId) {
  pararMicrofone();
  estado.stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
      channelCount: 1,
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  });
  if (!estado.ctx) {
    estado.ctx = new AudioContext();
    await estado.ctx.audioWorklet.addModule('/captura-worklet.js');
  }
  await estado.ctx.resume();
  estado.fonte = estado.ctx.createMediaStreamSource(estado.stream);
  estado.no = new AudioWorkletNode(estado.ctx, 'captura', { numberOfOutputs: 1 });
  estado.no.port.onmessage = (e) => receberBloco(e.data);
  const mudo = estado.ctx.createGain();
  mudo.gain.value = 0;
  estado.fonte.connect(estado.no).connect(mudo).connect(estado.ctx.destination);
  await listarDispositivos();
  conferirProcessamento();
  $('btMic').textContent = 'Microfone ativo';
  $('btMic').disabled = true;
  $('btTom').disabled = false;
  atualizarBotaoGravar();
  requestAnimationFrame(desenharMedidor);
}

function pararMicrofone() {
  estado.stream?.getTracks().forEach((t) => t.stop());
  estado.fonte?.disconnect();
  estado.no?.disconnect();
  estado.stream = estado.fonte = estado.no = null;
}

async function listarDispositivos() {
  const sel = $('selDispositivo');
  const atual = estado.stream.getAudioTracks()[0].getSettings().deviceId;
  const entradas = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
  sel.replaceChildren(
    ...entradas.map((d) => {
      const o = new Option(d.label || 'Microfone', d.deviceId);
      o.selected = d.deviceId === atual;
      return o;
    }),
  );
  sel.disabled = false;
}

function conferirProcessamento() {
  const s = estado.stream.getAudioTracks()[0].getSettings();
  const ligados = ['echoCancellation', 'noiseSuppression', 'autoGainControl'].filter((k) => s[k]);
  estado.config = { taxa: estado.ctx.sampleRate, dispositivo: estado.stream.getAudioTracks()[0].label, ligados };
  if (ligados.length) {
    $('resultado').innerHTML = '';
    const sp = document.createElement('span');
    sp.className = 'aviso';
    sp.textContent = `O navegador não desligou: ${ligados.join(', ')}. A gravação perde qualidade.`;
    $('resultado').append(sp);
  }
}

function receberBloco(bloco) {
  let pico = 0;
  for (let k = 0; k < bloco.length; k++) pico = Math.max(pico, Math.abs(bloco[k]));
  estado.picoVisual = Math.max(estado.picoVisual - 1.5, db(pico));
  if (estado.gravando) {
    estado.gravando.blocos.push(bloco);
  } else {
    estado.anel.push(bloco);
    const limite = Math.ceil((PRE_ROLAGEM * estado.ctx.sampleRate) / bloco.length);
    while (estado.anel.length > limite) estado.anel.shift();
  }
}

function desenharMedidor() {
  if (!estado.stream) return;
  const v = estado.picoVisual;
  const pct = Math.max(0, Math.min(100, ((v + 60) / 60) * 100));
  const nivel = $('nivel');
  nivel.style.width = `${pct}%`;
  nivel.style.background = v > -1 ? 'var(--erro)' : v > -6 ? 'var(--aviso)' : 'var(--ok)';
  $('leitura').textContent = `${v <= -89 ? '—' : fmt(v)} dBFS · fale entre as duas marcas (−12 e −6)`;
  requestAnimationFrame(desenharMedidor);
}

/* ------------------------------ gravação ------------------------------ */

function atualizarBotaoGravar() {
  const f = estado.falas[estado.i];
  const b = $('btGravar');
  b.disabled = !estado.stream || !f || f.pendencias.includes('conferir') || estado.gravando?.auto;
  b.classList.toggle('ativo', Boolean(estado.gravando && !estado.gravando.auto));
  b.textContent = estado.gravando && !estado.gravando.auto ? 'Parar' : 'Gravar';
}

function iniciar(id, auto = false) {
  pararAudio();
  estado.gravando = { id, blocos: auto ? [] : [...estado.anel], auto };
  atualizarBotaoGravar();
  $('resultado').textContent = auto ? 'Medindo o silêncio. Fique quieto…' : 'Gravando…';
}

async function parar() {
  const g = estado.gravando;
  estado.gravando = null;
  atualizarBotaoGravar();
  const total = g.blocos.reduce((n, b) => n + b.length, 0);
  const amostras = new Float32Array(total);
  let pos = 0;
  for (const b of g.blocos) {
    amostras.set(b, pos);
    pos += b.length;
  }
  const medidas = medir(amostras, g.blocos);
  const fala = estado.falas.find((f) => f.id === g.id);
  const meta = {
    texto: fala?.texto,
    hash: fala?.hash,
    picoDb: medidas.picoDb,
    fundoDb: medidas.fundoDb,
    duracao: total / estado.ctx.sampleRate,
    ...estado.config,
  };
  const r = await fetch(`/api/tomada?id=${encodeURIComponent(g.id)}`, {
    method: 'POST',
    headers: { 'content-type': 'audio/wav', 'x-meta': encodeURIComponent(JSON.stringify(meta)) },
    body: wavFloat32(amostras, estado.ctx.sampleRate),
  }).then((x) => x.json());
  if (r.erro) {
    $('resultado').textContent = `Não salvou: ${r.erro}`;
    return;
  }
  const tomada = { arquivo: r.arquivo, hash: meta.hash, picoDb: meta.picoDb, duracao: meta.duracao, fundoDb: meta.fundoDb };
  if (g.auto) {
    estado.tom.push(tomada);
    mostrarTom();
    $('resultado').textContent = `Silêncio da sala: ${fmt(meta.fundoDb)} dBFS — ${avaliarFundo(meta.fundoDb)}.`;
    return;
  }
  fala.tomadas.push(tomada);
  desenharLista();
  mostrarFala();
  avaliarTomada(meta);
}

/** Pico da tomada e ruído de fundo (o 10º percentil da energia por bloco). */
function medir(amostras, blocos) {
  let pico = 0;
  for (let k = 0; k < amostras.length; k++) pico = Math.max(pico, Math.abs(amostras[k]));
  const energias = blocos
    .map((b) => Math.sqrt(b.reduce((s, x) => s + x * x, 0) / b.length))
    .sort((a, b) => a - b);
  const fundo = energias[Math.floor(energias.length * 0.1)] ?? 0;
  return { picoDb: db(pico), fundoDb: db(fundo) };
}

function avaliarTomada(m) {
  const sp = document.createElement('span');
  if (m.picoDb > -1) {
    sp.className = 'erro';
    sp.textContent = `Estourou (pico ${fmt(m.picoDb)} dBFS). Afaste-se um palmo ou baixe o volume do microfone no Windows, e grave de novo.`;
  } else if (m.picoDb < -20) {
    sp.className = 'aviso';
    sp.textContent = `Baixo (pico ${fmt(m.picoDb)} dBFS). Aproxime-se ou suba o volume do microfone, e grave de novo.`;
  } else {
    sp.className = 'ok';
    sp.textContent = `Salva. Pico ${fmt(m.picoDb)} dBFS, fundo ${fmt(m.fundoDb)} dBFS, ${fmt(m.duracao)} s.`;
  }
  $('resultado').replaceChildren(sp);
}

function wavFloat32(amostras, taxa) {
  const n = amostras.length;
  const buf = new ArrayBuffer(44 + n * 4);
  const v = new DataView(buf);
  const ascii = (o, t) => [...t].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0)));
  ascii(0, 'RIFF');
  v.setUint32(4, 36 + n * 4, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 3, true); // IEEE float
  v.setUint16(22, 1, true);
  v.setUint32(24, taxa, true);
  v.setUint32(28, taxa * 4, true);
  v.setUint16(32, 4, true);
  v.setUint16(34, 32, true);
  ascii(36, 'data');
  v.setUint32(40, n * 4, true);
  for (let k = 0; k < n; k++) v.setFloat32(44 + k * 4, amostras[k], true);
  return buf;
}

/* ------------------------------ escuta ------------------------------ */

function pararAudio() {
  estado.audio?.pause();
  estado.audio = null;
}

function ouvir() {
  const f = estado.falas[estado.i];
  const ultima = f?.tomadas.at(-1);
  if (!ultima || estado.gravando) return;
  pararAudio();
  estado.audio = new Audio(`/api/audio/${f.id}/${ultima.arquivo}`);
  estado.audio.play();
}

/* ------------------------------ controles ------------------------------ */

function alternarGravacao() {
  const f = estado.falas[estado.i];
  if (!estado.stream || !f || estado.gravando?.auto) return;
  if (estado.gravando) parar();
  else if (!f.pendencias.includes('conferir')) iniciar(f.id);
}

$('btMic').addEventListener('click', () =>
  ativarMicrofone().catch((e) => ($('resultado').textContent = `Microfone indisponível: ${e.message}`)),
);
$('selDispositivo').addEventListener('change', (e) => ativarMicrofone(e.target.value));
$('btGravar').addEventListener('click', alternarGravacao);
$('btOuvir').addEventListener('click', ouvir);
$('btAnterior').addEventListener('click', () => irPara(estado.i - 1));
$('btProxima').addEventListener('click', () => irPara(estado.i + 1));
$('btTom').addEventListener('click', () => {
  if (estado.gravando) return;
  iniciar('tom-da-sala', true);
  $('btTom').disabled = true;
  setTimeout(async () => {
    await parar();
    $('btTom').disabled = false;
  }, SEGUNDOS_TOM * 1000);
});

document.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLSelectElement || e.repeat) return;
  if (e.key === ' ') {
    e.preventDefault();
    // Sem isso, o botão em foco também recebe o espaço e a gravação liga e desliga.
    if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
    alternarGravacao();
  } else if (e.key === 'ArrowRight') irPara(estado.i + 1);
  else if (e.key === 'ArrowLeft') irPara(estado.i - 1);
  else if (e.key === 'o' || e.key === 'O') ouvir();
});

carregarRoteiro().catch((e) => ($('texto').textContent = `Não consegui ler o roteiro: ${e.message}`));
