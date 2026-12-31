/**
 * Memória da partida: o que você fez e os outros não esqueceram. Cada lembrança tem uma chave, uma pessoa (ou ninguém) e um texto
 * escrito para completar a frase "porque...". Eventos e conversas perguntam por ela, e o texto aparece como explicação.
 */
import { absoluteDay } from './calendar.js';
import { whoIs } from './people.js';

const MAX = 90;
const today = (s) => absoluteDay(s.month, s.day);

export function remember(state, { key, who = null, text }) {
  state.memory.push({ day: today(state), key, who: who && whoIs(state, who), text });
  if (state.memory.length > MAX) state.memory.shift();
}
/** A lembrança mais recente que combina com o pedido, ou null. `ago` limita a idade em dias. */
export function recall(state, { key, who, ago = [0, 99] }) {
  const id = who && whoIs(state, who);
  return state.memory.findLast((m) => (!key || [key].flat().includes(m.key)) && (!id || m.who === id) && today(state) - m.day >= ago[0] && today(state) - m.day <= ago[1]) ?? null;
}

/** Furos e desmarcadas seguidas cansam. Depois da segunda em dez dias, a pessoa para de chamar por uma semana. */
const FLAKES = 2, FLAKE_WINDOW = 10, COLD_DAYS = 7;
export function coldUntil(state, who) {
  const id = whoIs(state, who);
  const list = state.memory.filter((m) => m.key === 'furou' && m.who === id && today(state) - m.day <= FLAKE_WINDOW);
  const until = list.length >= FLAKES ? list.at(-1).day + COLD_DAYS : 0;
  return until > today(state) ? until : 0;
}
