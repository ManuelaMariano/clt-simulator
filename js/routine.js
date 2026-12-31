/**
 * Rotina e deslocamento: quanto tempo leva para chegar, que horas o despertador toca, quais são os compromissos do dia
 * e o que uma atividade atropelaria. Só lê a partida. A tela mostra e o motor cobra com as mesmas contas.
 */
import { CLASS_MINUTES, CLASS_START, absoluteDay, examOn, hasBoss, hasClasses, isFlexible, isRemote, isWeekend, isWorkday, shiftClock } from './calendar.js';
import { DAY_MINUTES, overlaps, snap } from './time.js';

export const HOME = ['quarto', 'cozinha', 'sala', 'banheiro'];
export const atHome = (place) => HOME.includes(place);
const RIDES = ['bicicleta', 'moto', 'carro'];
export const hasRide = (state) => state.travel === 'carro' || RIDES.some((i) => state.items.includes(i));

/** Minutos entre dois lugares. Os cômodos da casa ficam a um passo, e quem tem condução própria corta o caminho pela metade. */
export function travelMinutes(state, data, from, to) {
  if (from === to || (atHome(from) && atHome(to))) return 0;
  const { travel, housing } = data.config;
  const leg = (place) => (atHome(place) ? 0 : (travel[place] ?? 15) + (place === 'escritorio' ? (housing[state.housing].perks.commute ?? 0) * 3 + (state.travel === 'ape' ? 15 : 0) : 0));
  const a = leg(from), b = leg(to);
  const minutes = a && b ? (a + b) * 0.6 : a + b;
  return Math.max(5, snap(hasRide(state) ? minutes * 0.55 : minutes));
}
export const workPlace = (state, day) => (isRemote(state, day) ? 'quarto' : 'escritorio');

/** O lugar está aberto neste minuto? */
export function openAt(data, place, minute) {
  const hours = data.config.hours[place];
  return !hours || (minute >= hours[0] && minute < hours[1]) || (minute + DAY_MINUTES >= hours[0] && minute + DAY_MINUTES < hours[1]);
}

/** Compromissos com hora marcada em um dia do mês atual, em ordem. `leave` já desconta o caminho, saindo de casa. */
export function commitmentsOf(state, data, day = state.day) {
  const list = [];
  const add = (type, id, from, to, place, title, more = {}) => list.push({ type, id, from, to, place, title, leave: from - travelMinutes(state, data, 'quarto', place), ...more });
  const today = day === state.day;
  const clock = hasBoss(state) && isWorkday(state, data, day) && !(today && (state.limits.day.trabalhar || state.duty.out)) ? shiftClock(state.job) : null;
  if (clock) add('trabalho', 'trabalho', clock[0], clock[1], workPlace(state, day), 'Trabalho');
  if (hasClasses(state)) {
    const from = CLASS_START[state.study.period];
    const exam = examOn(state, data, day);
    if (exam) { if (state.stats.exams[exam.id] === undefined) add('prova', exam.id, from, from + CLASS_MINUTES, 'faculdade', exam.name); }
    else if (!isWeekend(state.month, day) && !(today && state.limits.day.aula)) add('aula', 'aula', from, from + CLASS_MINUTES, 'faculdade', 'Aula na faculdade', { light: true });
  }
  const abs = absoluteDay(state.month, day);
  for (const p of state.invites.plans) if (p.on === abs) {
    const def = data.invites.find((i) => i.id === p.id);
    add('convite', p.id, p.at, p.at + def.minutes, 'barzinho', p.cheap ? def.cheap.title : def.title);
  }
  return list.sort((a, b) => a.from - b.from);
}

/** O próximo compromisso de hoje que ainda não acabou. */
export const nextCommitment = (state, data) => (state.shift ? null : commitmentsOf(state, data).find((c) => c.to > state.minute) ?? null);

/** O que uma atividade entre dois horários atropelaria. A aula entra como aviso leve: faltar nela não gera falta no trabalho. */
export const conflictsOf = (state, data, from, to, except = null) => commitmentsOf(state, data).filter((c) => c.id !== except && c.to > from && overlaps({ from, to }, { from: c.leave, to: c.to }));

const PREP = 75, EARLY_PREP = 45;
/** Hora do despertador em um dia do mês. Sem compromisso cedo, ele nem toca. */
export function alarmOf(state, data, day) {
  if (day > data.config.days) return null;
  const first = commitmentsOf(state, data, day).filter((c) => c.type !== 'convite')[0];
  if (!first || first.leave - PREP >= 480) return null;
  return Math.max(240, Math.floor((first.leave - (first.from <= 420 ? EARLY_PREP : PREP)) / 15) * 15);
}

const FULL = 480;
/** Quanto a pessoa dormiria deitando agora, e quando acordaria. O corpo acorda sozinho depois de oito horas e meia, mas nunca antes das 5h. */
export function sleepPlan(state, data) {
  const bed = state.minute + travelMinutes(state, data, state.place, 'quarto');
  const start = bed - DAY_MINUTES;
  const tomorrow = state.day + 1;
  const alarm = alarmOf(state, data, tomorrow);
  const natural = Math.max(300, start + FULL + 30);
  let wake = alarm === null ? Math.max(natural, 420) : Math.min(alarm, natural);
  // Quem trabalha de noite precisa estar de pé só para o próximo turno, e dorme de dia
  if (start > 180) wake = start + 435;
  wake = Math.ceil(Math.max(wake, start + 60) / 15) * 15;
  return { bed, wake, minutes: Math.min(wake - start, 660), alarm: wake === alarm };
}
/** Energia que a noite devolve, pela duração. Oito horas valem 58; daí para cima não rende mais. */
export const sleepEnergy = (minutes) => Math.round(Math.min(minutes, FULL + 30) * 0.12);
/** Sono atrasado, em minutos. Dormir bem paga a dívida aos poucos. */
export const DEBT_MAX = 720;
export const nextDebt = (debt, minutes) => Math.min(DEBT_MAX, Math.max(0, debt + (minutes < 420 ? 420 - minutes : -(minutes - 420) * 2)));
/** Pontos a menos por cansaço acumulado: um a cada hora de atraso, a partir da terceira. */
export const debtLoss = (debt) => Math.min(8, Math.max(0, Math.floor(debt / 60) - 2));

/** Tolerância na entrada, antes de o atraso virar falta. Avisar compra mais tempo. */
export const LATE_LIMIT = 90, NOTICE_EXTRA = 90, LATE_FREE = 10;
export const lateLimit = (state) => LATE_LIMIT + (state.duty.notice ? NOTICE_EXTRA : 0);
export { isFlexible };
