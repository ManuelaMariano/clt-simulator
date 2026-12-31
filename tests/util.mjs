import fs from 'node:fs';
import { Game } from '../js/gameEngine.js';
import { createBills, resetStats } from '../js/gameState.js';

const dir = new URL('../data/', import.meta.url);
export const data = Object.fromEntries(fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'))]));
/** CLT 5x2 comercial de R$ 2.500: o emprego de referência dos testes. */
export const CLT = { kind: 'clt', salaryCents: 250000, scale: '5x2', shift: 'comercial', mode: 'presencial', benefits: {} };
export const newGame = ({ job, ...o } = {}) => Game.create(data, { name: 'Teste', mode: 'vida', job: { ...CLT, ...job }, personality: 'caseiro', difficulty: 'normal', housing: 'dividir', seed: 'teste', now: '2026-01-01T00:00:00.000Z', ...o });

/**
 * Partida antiga em outro mês. O jogo termina no dia 30, mas quem parou no meio do segundo mês (ou do décimo segundo)
 * antes da versão 3 continua de onde estava, e as regras mensais dessas partidas ainda precisam valer.
 */
export function legacyNextMonth(game) {
  const s = structuredClone(game.state);
  if (!s.finished) throw new Error('O mês ainda não acabou.');
  Object.assign(s, { mode: s.mode === 'desafio' ? 'vida' : s.mode, month: s.month + 1, day: 1, period: 0, finished: false, summary: null, history: [], eventsToday: 0, posted: false, sleep: null, workedNight: false });
  if (s.job.active) { s.job.monthsHere += 1; s.job.yearMonths += 1; }
  s.bills = s.bills.filter((b) => !b.paid).concat(createBills(s, data));
  resetStats(s, data);
  s.limits.day = {};
  s.invites.inbox = []; s.invites.plans = [];
  s.today = { attrs: { ...s.attrs }, moneyCents: s.moneyCents, incomeCents: 0, spentCents: 0, notes: [] };
  game.state = s;
}

/** Só os contatos que já existiam no save antigo: a migração acrescenta quem ainda vai ser conhecido. */
export const sameNpcs = (state, old) => Object.fromEntries(Object.keys(old.npcs).map((id) => [id, state.npcs[id]]));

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
