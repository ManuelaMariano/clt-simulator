import fs from 'node:fs';
import { Game } from '../js/gameEngine.js';

const dir = new URL('../data/', import.meta.url);
export const data = Object.fromEntries(fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'))]));
/** CLT 5x2 comercial de R$ 2.500: o emprego de referência dos testes. */
export const CLT = { kind: 'clt', salaryCents: 250000, scale: '5x2', shift: 'comercial', mode: 'presencial', benefits: {} };
export const newGame = ({ job, ...o } = {}) => Game.create(data, { name: 'Teste', mode: 'vida', job: { ...CLT, ...job }, personality: 'caseiro', difficulty: 'normal', housing: 'dividir', seed: 'teste', now: '2026-01-01T00:00:00.000Z', ...o });

/** Resolve eventos com a primeira opção possível até liberar o jogo. */
export function clearPending(game) {
  while (game.state.pending.length) {
    const ev = game.currentEvent();
    const i = ev.options.findIndex((o) => o.ok);
    if (i < 0) throw new Error(`Evento sem saída: ${ev.id}`);
    const r = game.choose(i);
    if (!r.ok) throw new Error(r.reason);
  }
}
export function goToDay(game, day) {
  for (let i = 0; i < 400 && game.state.day < day && !game.state.finished; i++) {
    clearPending(game);
    if (game.state.summary) game.clearSummary();
    if (game.state.day < day) game.autoDay();
  }
  clearPending(game);
}
