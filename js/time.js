/**
 * Relógio da partida. O tempo é um número inteiro de minutos desde a meia-noite do dia do jogo (`state.minute`).
 * Passa de 1440 quando o dia do jogo entra pela madrugada: 25:30 é 01:30 do dia seguinte, antes de dormir.
 * `state.period` (0 manhã, 1 tarde, 2 noite) é só um resumo do minuto, para luz do cenário e regras de eventos.
 * Só `setClock` escreve os dois. Nada aqui anda sozinho: quem gasta minutos é uma ação do jogador.
 */
export const DAY_MINUTES = 1440;
export const NOON = 720, EVENING = 1080;
/** Depois das 2h só dá para dormir. Às 3h o corpo dorme sozinho. */
export const LAST_START = 1560;
export const PASS_OUT = 1620;

export const periodAt = (minute) => (minute < NOON ? 0 : minute < EVENING ? 1 : 2);
export function setClock(state, minute) {
  if (!Number.isSafeInteger(minute) || minute < 0) throw new Error('Horário inválido.');
  state.minute = minute;
  state.period = periodAt(minute);
}

/** 1530 vira "01:30". */
export const hhmm = (minute) => `${String(Math.floor((minute % DAY_MINUTES) / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
/** 95 vira "1 h 35 min". */
export function durationText(minutes) {
  if (minutes < 60) return minutes ? `${minutes} min` : 'na hora';
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
/** Nome do momento do dia, com a madrugada separada. */
export const momentOf = (minute) => (minute % DAY_MINUTES < 300 ? 'Madrugada' : ['Manhã', 'Tarde', 'Noite'][periodAt(minute)]);

/** Quantas marcas de `step` minutos ficam entre dois horários. Dividir uma espera em pedaços nunca muda a conta. */
export const marksBetween = (from, to, step) => Math.floor(to / step) - Math.floor(from / step);
/** Desgaste contínuo: `rate` pontos por minuto, sem perder nem repetir fração. */
export const wearBetween = (from, to, rate) => Math.floor(to * rate) - Math.floor(from * rate);

/** Dois intervalos se cruzam? */
export const overlaps = (a, b) => a.from < b.to && b.from < a.to;
/** Encaixa um valor em um degrau de minutos. */
export const snap = (minutes, step = 5) => Math.round(minutes / step) * step;
