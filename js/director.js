/**
 * Antirrepetição: decide quanto pesa cada acontecimento no sorteio. Só olha o que já aconteceu nesta partida.
 * Novidade e consequência vêm na frente; repetido recente, assunto igual ao de ontem e dias cheios vêm atrás.
 */
import { absoluteDay } from './calendar.js';

const today = (s) => absoluteDay(s.month, s.day);
const REMEMBER = 8;

/** Já passou do limite de vezes desta partida? */
export const wornOut = (state, event) => event.max !== undefined && (state.vida.seen[event.id] ?? 0) >= event.max;

export function noveltyOf(state, event) {
  const { seen, recent } = state.vida;
  const times = seen[event.id] ?? 0, last = state.eventDays[event.id];
  let w = 1 / (1 + times * 1.4);
  if (last !== undefined) { const gap = today(state) - last; if (gap < 45) w *= 0.3; else if (gap < 120) w *= 0.6; }
  // Alterna o assunto: a categoria de agora há pouco perde a vez
  if (recent.at(-1)?.cat === event.category) w *= 0.4;
  else if (recent.slice(-3).some((r) => r.cat === event.category)) w *= 0.7;
  if (event.conditions.life) w *= 1.5;
  return w;
}
/** Depois de dois dias cheios, a vida dá uma trégua. */
export function calmFactor(state) {
  const near = state.vida.recent.filter((r) => today(state) - r.on <= 2).length;
  return near >= 5 ? 0.35 : near >= 3 ? 0.65 : 1;
}
export function noteEvent(state, event) {
  const { vida } = state;
  vida.seen[event.id] = (vida.seen[event.id] ?? 0) + 1;
  vida.recent.push({ id: event.id, cat: event.category, on: today(state) });
  if (vida.recent.length > REMEMBER) vida.recent.shift();
}
