/**
 * Rotinas rápidas: uma sequência de atividades de verdade, feita de uma vez. Cada passo gasta o tempo e tem o efeito dele.
 * A prévia roda a mesma sequência em uma cópia da partida, então o que ela mostra é o que acontece.
 */
import { ATTRIBUTES } from './gameState.js';

const done = (s, id) => !!s.limits.day[id] || (id === 'banho' && !!s.limits.day.banho_longo);
const working = (g) => { const next = g.nextUp(); return next?.type === 'trabalho' ? next : null; };

export const ROUTINES = [
  { id: 'manha', name: 'Fazer minha rotina da manhã', ico: 'sun', text: 'Dentes, banho e café. Pular o que já foi feito também é maturidade.', when: ({ state: s }) => s.minute < 720 && !s.shift, steps: () => ['escovar', 'banho', 'cafe'] },
  { id: 'preparar', name: 'Me preparar para trabalhar', ico: 'work', text: 'Banho, roupa e um lanche se a barriga pedir. O crachá é por sua conta.', when: (g) => !g.state.shift && !!working(g) && working(g).leave - g.state.minute < 240, steps: ({ state: s }) => ['banho', 'arrumar', ...(s.attrs.hunger >= 35 ? ['lanche'] : [])] },
  { id: 'expediente', name: 'Cumprir o expediente', ico: 'clock', text: 'Bate o ponto, trabalha no seu ritmo de sempre e almoça o mais barato. Para se algo pedir uma decisão.', when: (g) => !!g.state.shift || !!g.describe('trabalhar')?.ok, shift: true, steps: () => [] },
  { id: 'noite', name: 'Me preparar para dormir', ico: 'moon', text: 'Escovar os dentes e tomar um banho. A cama fica para depois, quando você quiser.', when: ({ state: s }) => !s.shift && s.minute >= 1140, steps: () => ['escovar', 'banho'] },
];

/** O que ainda falta fazer de uma rotina, cabendo antes do próximo compromisso. */
const stepsOf = (game, routine) => routine.steps(game).filter((id) => (id === 'escovar' ? (game.state.limits.day.escovar ?? 0) < (game.state.minute >= 1140 ? 2 : 1) : !done(game.state, id)) && game.describe(id)?.ok);

/** Rotinas que fazem sentido agora. */
export const routinesFor = (game) => (game.state.finished || game.state.pending.length ? [] : ROUTINES.filter((r) => r.when(game) && (r.shift || stepsOf(game, r).length)));

function shiftStep(game, behavior) {
  const view = game.shift();
  if (!view) return game.clockIn();
  if (!view.lunch) return game.work(game.behaviors().find((b) => b.id === behavior)?.ok ? behavior : 'normal');
  const meal = view.meals.find((m) => m.id === 'marmita' && m.ok) ?? view.meals.filter((m) => m.ok).sort((a, b) => (b.preview.moneyCents ?? 0) - (a.preview.moneyCents ?? 0))[0];
  return meal ? game.lunch(meal.id) : { ok: false, reason: 'Sem dinheiro para o almoço.' };
}

/** Executa. Para no meio se algo pedir uma decisão, e conta só o que foi feito. */
export function runRoutine(game, id) {
  const routine = ROUTINES.find((r) => r.id === id);
  if (!routine || !routinesFor(game).includes(routine)) return { ok: false, reason: 'Essa rotina não cabe agora.' };
  const before = game.state;
  const log = [], missions = [];
  let note = null, reason = '';
  const step = (res) => { if (!res.ok) { reason = res.reason; return false; } log.push(res.text); missions.push(...(res.missions ?? [])); note = res.note ?? note; return true; };
  const halted = () => game.state.pending.length || game.state.finished || game.state.day !== before.day;
  if (routine.shift) for (let i = 0; i < 8 && !halted(); i++) { if (!step(shiftStep(game, before.routine.work)) || (!game.state.shift && log.length > 1)) break; }
  else for (const act of stepsOf(game, routine)) { if (halted()) break; const row = game.describe(act); if (row?.ok) step(game.perform(act)); }
  if (!log.length) return { ok: false, reason: reason || 'Nada para fazer nessa rotina agora.' };
  const now = game.state, effects = { moneyCents: now.moneyCents - before.moneyCents };
  for (const k of ATTRIBUTES) effects[k] = now.attrs[k] - before.attrs[k];
  return { ok: true, log, missions, note, effects, start: before.minute, end: now.minute, minutes: now.minute - before.minute, stopped: !!now.pending.length, text: routine.name };
}
