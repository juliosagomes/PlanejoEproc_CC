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
- Grave no formato de maior qualidade do aparelho (WAV, ou M4A do gravador do
  celular).

**Como gravar**

- Um arquivo por capítulo, com o nome do capítulo (`a1-localizador.wav`).
- Leia as falas na ordem, com uns 2 segundos de silêncio entre uma e outra. Não
  diga o id da fala.
- Errou? Pare, fique 3 segundos em silêncio e leia a fala inteira de novo,
  desde o começo. Fico sempre com a última leitura.
- Fale como explicaria a um colega na mesa ao lado, sem voz de locutor.

**O que eu faço com o arquivo**

1. Transcrevo localmente (faster-whisper, nada sai do computador), com o tempo
   de cada palavra.
2. Alinho a transcrição ao roteiro: acho cada fala, descarto as leituras
   repetidas e aviso onde o texto lido difere do escrito.
3. Corto cada fala no próprio arquivo, com uma margem curta de silêncio.
4. Trato o som com `ffmpeg`: corte de graves abaixo de 80 Hz, redução leve de
   ruído e volume uniforme entre as falas e entre os capítulos.
5. Exporto cada fala em Opus mono, com o hash do texto ao lado.

O tempo de cada palavra tem um ganho extra: as palavras-gatilho acendem no
instante exato em que são ditas, e não por estimativa, como no podcast.
