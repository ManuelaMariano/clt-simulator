/** Regras das atividades: onde acontecem, disponibilidade, prévia e limites. */
import { absoluteDay, hasBoss, isFlexible, isRemote, isSelf, isWeekend, isWorkday, PERIODS, shiftPeriods } from './calendar.js';
import { inviteTitle, planInside } from './invites.js';
import { hasItem, perkSum, resolveEffects } from './effects.js';
import { canPay, walletShare } from './economy.js';
import { jobPressure, neededKnowledge } from './gameState.js';

export const TIRED_LIMIT = 15;
export const SICK_LIMIT = 20;
const LUNCH_CENTS = 1800;

/** Em dia de home office, o expediente é no quarto. */
export const placeOf = (state, act) => (act.job && isRemote(state) ? 'quarto' : act.place);
export const periodsOf = (state, data, act) => (act.periods === 'job' ? Math.max(1, hasBoss(state) ? shiftPeriods(state.job).length : 1) : act.periods);

/** Atividades que não têm nada a ver com a vida atual do personagem nem aparecem na lista. */
export function isRelevant(state, act) {
  if (act.par && !state.social.with) return false;
  if (act.self && !(isSelf(state) && act.self.includes(state.job.kind))) return false;
  if ((act.job || act.boss) && !hasBoss(state)) return false;
  if (act.unemployed && state.job.active) return false;
  if (act.notKind && state.job.active && state.job.kind === act.notKind) return false;
  if (act.student && !state.study.active) return false;
  if (act.notHousing === state.housing) return false;
  return !act.onlyHousing || act.onlyHousing === state.housing;
}

/** Soma dois conjuntos de efeitos, inclusive os indicadores do trabalho. */
export function mergeEffects(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    if (typeof v === 'number') out[k] = (out[k] ?? 0) + v;
    else if (['job', 'affinity', 'counters'].includes(k)) out[k] = mergeEffects(out[k] ?? {}, v);
    else out[k] = v;
  }
  return out;
}

export const overtimeCents = (state) => Math.max(4000, Math.round((state.job.salaryCents * 0.018) / 100) * 100);
export const dayOffCents = (state) => Math.max(6000, Math.round((state.job.salaryCents * 0.05) / 100) * 100);

/** Efeitos de um expediente: escala, turno, modalidade, pressão e comportamento escolhido. */
export function workEffects(state, data, behaviorId = 'normal') {
  const { job } = state;
  const kind = data.jobs.kinds[job.kind];
  const b = data.jobs.behaviors.find((x) => x.id === behaviorId) ?? data.jobs.behaviors[0];
  const p = jobPressure(job, data);
  const half = job.scale === 'meio';
  const base = half ? 11 : job.scale === '12x36' ? 26 : isFlexible(job) ? 17 : 19;
  const ride = ['bicicleta', 'moto', 'carro'].some((i) => hasItem(state, i)) || state.travel === 'carro';
  const commute = isRemote(state) ? 0 : ride ? 1 : 3 + (data.config.housing[state.housing].perks.commute ?? 0) + (state.travel === 'ape' ? 4 : 0);
  const shortage = Math.max(0, neededKnowledge(job.salaryCents) - state.attrs.knowledge);
  let fx = {
    energy: -Math.round((base + p * (half ? 4 : 10)) * (b.energy ?? 1) + commute),
    stress: Math.round((3.5 + p * 13) * (half ? 0.6 : 1)),
    hunger: half || isFlexible(job) ? 0 : -14, reputation: 1 + perkSum(state, data, 'workReputation'),
    xp: Math.round((5 + Math.floor(state.attrs.knowledge / 20) + job.growth) * (kind.xpFactor ?? 1)), knowledge: kind.learn ?? 0,
    health: (hasItem(state, 'bicicleta') && !isRemote(state) ? 2 : 0) - (job.shift === 'noturno' ? 1 : 0),
    job: { prod: -Math.round(p * 3 + shortage / 18), satisfaction: Math.round(1.5 - p * 4), burnout: Math.round(p * 5 - 1) },
  };
  if (fx.hunger && (state.wallets.vr ?? 0) >= LUNCH_CENTS) { fx.hunger = -30; fx.vr = -LUNCH_CENTS; }
  if (state.attrs.energy < TIRED_LIMIT) fx = mergeEffects(fx, { health: -4, stress: 4, counters: { coffee: 1 } });
  fx = mergeEffects(fx, b.effects);
  if (b.extra) fx.moneyCents = overtimeCents(state);
  for (const k of Object.keys(fx)) if (fx[k] === 0) delete fx[k];
  return resolveEffects(state, data, fx, ['trabalho', ...(b.extra ? ['extra'] : []), ...(b.tags ?? [])]);
}

/** Faixa de ganho de quem trabalha por conta própria. O valor exato só se sabe no fim. */
export function selfRange(state, data) {
  const kind = data.jobs.kinds[state.job.kind];
  const factor = (0.55 + state.self.clients / 110) * (1 + state.self.level * 0.12) * (1 + state.attrs.knowledge / 260)
    * (state.job.kind === 'freelancer' ? 1 + perkSum(state, data, 'freelanceBonus') : 1) * (state.personality === 'trabalhador' ? 1.25 : 1);
  return kind.payCents.map((c) => Math.round((c * factor) / 100) * 100);
}

/** Efeitos reais da atividade agora. Usado na prévia e na execução. */
export function activityEffects(state, data, act, options = {}) {
  if (act.job) return workEffects(state, data, options.behavior);
  let fx = { ...act.effects };
  const cost = act.costCents ?? 0;
  if (act.id === 'hora_extra') fx.moneyCents = overtimeCents(state);
  if (act.id === 'cobrir_folga') fx.moneyCents = dayOffCents(state);
  if (act.id === 'videogame' && perkSum(state, data, 'gaming')) Object.assign(fx, { stress: -15, happiness: 12 });
  if (act.id === 'cozinhar') {
    if (state.portions <= 0) fx.moneyCents = -cost;
    if (hasItem(state, 'airfryer')) { fx.hunger -= 10; fx.happiness += 2; }
  } else if (cost) fx.moneyCents = -cost;
  if (act.counters) fx = mergeEffects(fx, { counters: act.counters });
  const out = resolveEffects(state, data, fx, act.tags);
  // O vale paga primeiro; o que faltar sai do bolso
  if (act.wallet && out.moneyCents < 0) {
    const share = walletShare(state, act.wallet, -out.moneyCents);
    if (share) { out[act.wallet] = -share; out.moneyCents += share; if (!out.moneyCents) delete out.moneyCents; }
  }
  if (act.tags.includes('propria')) out.range = selfRange(state, data);
  return out;
}

/** Freelas, horas extras, folgas trabalhadas e bicos dividem o mesmo limite: sem dinheiro infinito. */
export function extraLimit(state, data) {
  const max = state.job.active ? data.config.extrasPerWeek : data.config.extrasUnemployed;
  if (state.limits.day.extra) return 'Um trabalho extra por dia.';
  if ((state.limits.week.extra ?? 0) >= max) return `Limite de ${max} trabalhos extras por semana.`;
  return '';
}
export function markExtra(state) {
  state.limits.day.extra = 1;
  state.limits.week.extra = (state.limits.week.extra ?? 0) + 1;
}

/** Por que não dá para trabalhar agora? Vazio quando dá. */
export function workBlock(state, data) {
  if (!hasBoss(state)) return 'Você está sem emprego fixo. Veja o TrampoJá.';
  if (absoluteDay(state.month, state.day) < state.job.startAbs) return 'Você começa no emprego novo amanhã.';
  if (!isWorkday(state, data)) return 'Hoje é folga.';
  if (state.limits.day.trabalhar) return 'Você já trabalhou hoje.';
  if (isFlexible(state.job)) return '';
  const [first] = shiftPeriods(state.job);
  if (state.period !== first) return state.period < first ? `Seu turno começa à ${PERIODS[first].toLowerCase()}.` : 'Você perdeu o horário de entrada.';
  return '';
}

export function checkBehavior(state, data, behavior) {
  if (behavior.extra) return extraLimit(state, data);
  if (behavior.raise) {
    const wait = 60 - (absoluteDay(state.month, state.day) - Math.max(state.job.raiseAbs, state.job.startAbs + 15));
    return wait > 0 ? `Ainda é cedo. Tente em ${wait} dia(s).` : '';
  }
  return '';
}

export function checkActivity(state, data, act) {
  const no = (reason) => ({ ok: false, reason });
  if (state.finished) return no('O mês acabou.');
  if (state.pending.length) return no('Resolva o que está acontecendo primeiro.');
  if (state.period > 2) return no('O dia já acabou.');
  if (!isRelevant(state, act)) return no('Não combina com a sua vida atual.');
  if (act.needsGym && !state.gym) return no('Matricule-se pelo app Academia.');
  if (act.job) { const reason = workBlock(state, data); if (reason) return no(reason); }
  if (act.dayOff && (isWorkday(state, data) || absoluteDay(state.month, state.day) < state.job.startAbs)) return no('Só em dia de folga.');
  if (act.afterWork && !state.limits.day.trabalhar) return no('Só depois do expediente.');
  if (act.student && state.period !== state.study.period) return no(`Sua aula é no período da ${PERIODS[state.study.period].toLowerCase()}.`);
  if (act.weekdayOnly && isWeekend(state.month, state.day)) return no('Não tem aula no fim de semana.');
  if (act.when && !act.when.includes(state.period)) return no(`Disponível de ${act.when.map((p) => PERIODS[p].toLowerCase()).join(' ou ')}.`);
  if (act.periods === 2 && state.period > 1) return no('Não dá tempo de fazer isso hoje.');
  const plan = act.periods === 2 && planInside(state, 2);
  if (plan) return no(`Você combinou: ${inviteTitle(data, plan)}. Desmarque no ZapZap se mudou de ideia.`);
  if (act.limitDay && (state.limits.day[act.id] ?? 0) >= act.limitDay) return no('Limite de hoje atingido.');
  const last = state.limits.last[act.id];
  if (act.cooldown && last !== undefined) {
    const wait = act.cooldown + 1 - (absoluteDay(state.month, state.day) - last);
    if (wait > 0) return no(`Disponível de novo em ${wait} dia${wait > 1 ? 's' : ''}.`);
  }
  if (act.stock && state.self.stock < act.stock) return no('Sem estoque. Compre antes de abrir.');
  if (act.restock && state.self.stock >= 9) return no('Não cabe mais estoque.');
  if (act.tiring && !act.job && state.attrs.energy < TIRED_LIMIT) return no('Cansado(a) demais para isso.');
  if (act.tiring && !act.job && state.attrs.health < SICK_LIMIT) return no('Sua saúde pede descanso.');
  if (act.tags.includes('extra')) { const reason = extraLimit(state, data); if (reason) return no(reason); }
  if (act.tags.includes('propria')) {
    const max = data.jobs.kinds[state.job.kind].weekLimit;
    if ((state.limits.week.propria ?? 0) >= max) return no(`Você já trabalhou ${max} vezes nesta semana. Descanse.`);
  }
  const money = activityEffects(state, data, act).moneyCents ?? 0;
  if (money < 0 && !canPay(state, -money)) return no('Sem saldo nem limite.');
  return { ok: true, reason: '' };
}

export const listActivities = (state, data, place) =>
  data.activities.filter((a) => isRelevant(state, a) && (!place || placeOf(state, a) === place)).map((act) => ({
    act, ...checkActivity(state, data, act), effects: activityEffects(state, data, act), periods: periodsOf(state, data, act),
  }));

/** Registra os limites diários, semanais e o intervalo de repetição. */
export function markActivity(state, act) {
  const { day, week, last } = state.limits;
  day[act.id] = (day[act.id] ?? 0) + 1;
  week[act.id] = (week[act.id] ?? 0) + 1;
  last[act.id] = absoluteDay(state.month, state.day);
  if (act.tags.includes('extra')) markExtra(state);
  if (act.tags.includes('propria')) week.propria = (week.propria ?? 0) + 1;
  if (act.tags.some((t) => t === 'lazer' || t === 'social')) day.lazer = 1;
}
