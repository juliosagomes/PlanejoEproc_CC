// Repassa as amostras do microfone, sem alterar, em blocos de 2048.
class Captura extends AudioWorkletProcessor {
  constructor() {
    super();
    this.bloco = new Float32Array(2048);
    this.n = 0;
  }

  process(inputs) {
    const canal = inputs[0] && inputs[0][0];
    if (canal) {
      for (let i = 0; i < canal.length; i++) {
        this.bloco[this.n++] = canal[i];
        if (this.n === this.bloco.length) {
          this.port.postMessage(this.bloco);
          this.bloco = new Float32Array(2048);
          this.n = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor('captura', Captura);
