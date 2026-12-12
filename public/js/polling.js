import { api } from "./api.js";

let timerId = null;
let generation = 0;

export function pararPolling() {
  generation++;
  if (timerId) {
    clearTimeout(timerId);
    timerId = null;
  }
}

export function iniciarPollingSala({ salaId, telaPresenca, onData, onError, intervaloMs = 1500 }) {
  pararPolling();
  const myGen = generation;

  async function tick() {
    if (myGen !== generation) return;
    try {
      const snapshot = await api.estadoSala({ salaId, tela: telaPresenca });
      if (myGen !== generation) return;
      onData(snapshot);
    } catch (err) {
      if (myGen !== generation) return;
      if (onError) onError(err);
    }
    if (myGen === generation) {
      timerId = setTimeout(tick, intervaloMs);
    }
  }

  tick();
}
