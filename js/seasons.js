/**
 * Calendário brasileiro do Modo Vida. O ano do jogo tem 12 meses de 30 dias, então cada data móvel é uma conta:
 * `near` é o dia da semana (0 é segunda) mais perto de `day`. O primeiro mês da partida não usa nada disto.
 */
import { absoluteDay, dayOf, monthOfYear } from './calendar.js';
import { hashSeed } from './rng.js';

/** As datas de um mês corrido, com o dia já calculado. */
export const festivalsIn = (data, month) => data.calendar.filter((f) => f.month === monthOfYear(month)).map((f) => ({ ...f, on: dayOf(f, month) }));
/** Datas que valem para hoje, contando a véspera e o dia seguinte de quem tem `span`. */
export const festivalsOn = (data, month, day) => festivalsIn(data, month).filter((f) => { const [a, b] = f.span ?? [0, 0]; return day >= f.on + a && day <= f.on + b; });
export const isFestival = (data, state, id) => festivalsOn(data, state.month, state.day).some((f) => f.id === id);

/** Aniversário de cada pessoa e do personagem, tirado da seed: mês do ano e dia. */
export function birthdayOf(state, id) {
  const n = hashSeed(`${state.seed}:aniversario:${id}`);
  return { month: (n % 12) + 1, day: ((n >>> 8) % 28) + 1 };
}
export const isBirthday = (state, id, day = state.day) => { const b = birthdayOf(state, id); return b.month === monthOfYear(state.month) && b.day === day; };
/** Quantos dias faltam para o próximo aniversário. */
export function daysToBirthday(state, id) {
  const b = birthdayOf(state, id), now = absoluteDay(monthOfYear(state.month), state.day), on = absoluteDay(b.month, b.day);
  return (on - now + 360) % 360;
}
