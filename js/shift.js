/**
 * Expediente em partes: entrar, trabalhar até o almoço, almoçar, trabalhar até o fim e as pequenas pausas no meio.
 * `state.shift` só existe enquanto o personagem está no trabalho. Quem prefere resolver de uma vez usa a jornada inteira,
 * que cobra exatamente a mesma tabela (workEffects, em activities.js). Aqui também fica a hora de sair de casa: `state.duty`.
 */
import { hasBoss, isFlexible, isRemote, lunchClock, shiftClock, FLEX_MINUTES } from './calendar.js';
import { hhmm } from './time.js';
import { applyEffects, count, resolveEffects } from './effects.js';
import { remember } from './memory.js';
import { canPay } from './economy.js';
import { LATE_FREE, commitmentsOf, lateLimit, travelMinutes, workPlace } from './routine.js';
import { workEffects } from './activities.js';

const fail = (reason) => ({ ok: false, reason });
/** Minutos de trabalho de verdade em uma jornada, sem o almoço. */
export function workMinutes(job) {
  const clock = shiftClock(job);
  if (!clock) return FLEX_MINUTES;
  return clock[1] - clock[0] - (lunchClock(job) ? 60 : 0);
}

/** Preço do atraso. Quem avisou antes perde metade. */
export function lateEffects(state, data, late) {
  if (late <= LATE_FREE) return null;
  const soft = state.duty.notice ? 0.5 : 1;
  const hard = data.config.difficulties[state.difficulty].pressure * soft;
  return { reputation: -Math.max(1, Math.round((1 + late / 30) * hard)), stress: 3, job: { stability: -Math.max(1, Math.round((2 + late / 45) * soft)), prod: -2 }, affinity: { chefe: state.duty.notice ? -1 : -3 } };
}
export function chargeLate(state, data, late) {
  const fx = lateEffects(state, data, late);
  if (!fx) return null;
  applyEffects(state, data, fx, { desc: 'Chegou atrasado(a)' });
  count(state, 'lates');
  remember(state, { key: 'atrasou', who: 'chefe', text: `você chegou ${late} minutos atrasado(a)` });
  return { text: `Você chegou ${late} minutos atrasado(a).${state.duty.notice ? ' Pelo menos avisou.' : ' Todo mundo olhou para o relógio, e depois para você.'}`, bad: true };
}

/** Em que pé está o expediente e o que dá para fazer agora. */
export function shiftView(state, data) {
  const { shift } = state;
  if (!shift) return null;
  const lunch = shift.lunch && !shift.ate && state.minute >= shift.lunch[0];
  const until = shift.lunch && !shift.ate && state.minute < shift.lunch[0] ? shift.lunch[0] : shift.to;
  const share = Math.max(0, until - state.minute) / shift.work;
  const breaks = data.jobs.breaks.filter((b) => !b.presence || !isRemote(state)).map((b) => {
    const reason = shift.done.includes(b.id) ? 'Uma vez por expediente.' : state.minute + b.minutes > shift.to ? 'Não dá mais tempo.' : lunch ? 'Primeiro, o almoço.' : '';
    return { ...b, ok: !reason, reason, preview: resolveEffects(state, data, b.effects, ['trabalho']) };
  });
  const meals = data.jobs.lunches.map((m) => {
    const fx = lunchEffects(state, data, m);
    const reason = m.portion && state.portions < 1 ? 'Você não tem marmita em casa.' : fx.moneyCents < 0 && !canPay(state, -fx.moneyCents) ? 'Sem saldo nem limite.' : '';
    return { ...m, ok: !reason, reason, preview: fx };
  });
  return { from: shift.from, to: shift.to, until, share, lunch: !!lunch, half: until !== shift.to, breaks, meals };
}

function lunchEffects(state, data, meal) {
  const fx = { ...meal.effects };
  if (meal.cents) {
    const vr = Math.min(state.wallets.vr ?? 0, meal.cents);
    if (vr) fx.vr = -vr;
    if (meal.cents - vr) fx.moneyCents = -(meal.cents - vr);
  }
  return resolveEffects(state, data, fx, ['comida']);
}

/** Bate o ponto. O tempo até a entrada quem gasta é o motor. */
export function openShift(state, timing) {
  const flex = isFlexible(state.job);
  const lunch = flex ? null : lunchClock(state.job);
  state.shift = { from: timing.start, to: timing.end, work: workMinutes(state.job), lunch: lunch && lunch[1] < timing.end && timing.start < lunch[1] ? lunch : null, ate: false, done: [], extra: false };
}

/** Um pedaço de trabalho no ritmo escolhido. Devolve quantos minutos ele leva. */
export function shiftWork(state, data, behavior) {
  const view = shiftView(state, data);
  if (view.lunch) return fail('Hora do almoço. Escolha como vai ser.');
  if (view.share <= 0) return fail('O expediente acabou.');
  const fx = workEffects(state, data, behavior.id, { share: view.share, lunch: false });
  const res = applyEffects(state, data, fx, { desc: 'Trabalhar', category: 'outros' });
  return res.ok ? { ok: true, minutes: view.until - state.minute, share: view.share, text: behavior.name, effects: { ...res.applied, moneyCents: res.moneyCents } } : res;
}
export function shiftBreak(state, data, id) {
  const item = shiftView(state, data).breaks.find((b) => b.id === id);
  if (!item?.ok) return fail(item?.reason ?? 'Pausa inválida.');
  state.shift.done.push(id);
  const res = applyEffects(state, data, item.preview, { desc: item.name });
  return { ok: true, minutes: item.minutes, text: item.result, effects: res.applied };
}
export function shiftLunch(state, data, id) {
  const view = shiftView(state, data);
  const meal = view.meals.find((m) => m.id === id);
  if (!view.lunch) return fail('Ainda não é hora do almoço.');
  if (!meal?.ok) return fail(meal?.reason ?? 'Almoço inválido.');
  state.shift.ate = true;
  if (meal.portion) state.portions -= 1;
  const res = applyEffects(state, data, meal.preview, { desc: meal.name, category: 'alimentacao' });
  return { ok: true, minutes: Math.max(15, Math.min(60, state.shift.lunch[1] - state.minute)), text: meal.result, effects: { ...res.applied, moneyCents: res.moneyCents } };
}

// ---------- Hora de sair de casa
/** Já é hora de perguntar, ou já passou do limite? */
export function dutyNow(state, data) {
  if (state.shift || !hasBoss(state)) return null;
  const work = commitmentsOf(state, data).find((c) => c.type === 'trabalho');
  if (!work) return null;
  const arrive = state.minute + travelMinutes(state, data, state.place, workPlace(state));
  if (arrive > work.from + lateLimit(state)) return 'missed';
  return state.duty.ask !== null && state.minute >= state.duty.ask ? 'ask' : null;
}

/** Chance de a desculpa colar. Cada uma usada no mês gasta a seguinte. */
export const excuseChance = (state) => Math.min(0.85, Math.max(0.1, 0.6 + (state.npcs.chefe.affinity - 50) / 200 - (state.stats.counters.excuses ?? 0) * 0.22));

export function dutyEvent(state, data) {
  const work = commitmentsOf(state, data).find((c) => c.type === 'trabalho');
  const way = travelMinutes(state, data, state.place, workPlace(state));
  const late = work ? Math.max(0, state.minute + way - work.from) : 0;
  const chance = excuseChance(state);
  const word = chance >= 0.6 ? 'boa' : chance >= 0.35 ? 'média' : 'baixa';
  return {
    id: 'hora_do_trabalho', category: 'trabalho', tone: 'neutral', title: 'Hora de ir trabalhar',
    description: `São ${hhmm(state.minute)}, e seu turno começa às ${hhmm(work?.from ?? 0)}.${way ? ` O caminho leva ${way} minutos.` : ''}${late > LATE_FREE ? ` Saindo agora, você chega ${late} minutos atrasado(a).` : ' Saindo agora, dá tempo.'}`,
    choices: [
      { key: 'ir', text: 'Ir trabalhar', effects: {}, result: 'Crachá no pescoço, fone no ouvido. Bora.' },
      ...(state.duty.notice ? [] : [{ key: 'aviso', text: 'Avisar que vou me atrasar', effects: { stress: 1, affinity: { chefe: -1 } }, result: '"Ok." Com ponto final. Você ganhou mais uma hora e meia e um chefe pensativo.' }]),
      { key: 'desculpa', text: `Inventar uma desculpa (chance ${word})`, risk: true, outcomes: [
        { weight: Math.round(chance * 100), effects: { stress: -4, counters: { excuses: 1 } }, result: 'Colou! "Melhoras." Agora você precisa lembrar qual foi a doença.', good: true },
        { weight: Math.round((1 - chance) * 100), effects: { stress: 8, affinity: { chefe: -9 }, counters: { excuses: 1 } }, result: '"Que estranho, te vi online no Socialzinho." O dia vai ser descontado.' }] },
      { key: 'faltar', text: 'Faltar', effects: {}, result: 'Você virou para o outro lado. O dia não vem no salário.' },
      { key: 'ficar', text: 'Continuar o que estou fazendo', effects: {}, result: 'O relógio continua andando. O seu chefe também.' },
    ],
  };
}
