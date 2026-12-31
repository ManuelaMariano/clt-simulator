/** Regras das atividades: onde acontecem, disponibilidade, prévia e limites. */
import { lockedBy } from './progress.js';
import { CLASS_START, FLEX_MINUTES, absoluteDay, examOn, hasBoss, hasClasses, isFlexible, isRemote, isSelf, isWeekend, isWorkday, shiftClock } from './calendar.js';
import { LAST_START, durationText, hhmm } from './time.js';
import { conflictsOf, lateLimit, openAt, sleepPlan, travelMinutes } from './routine.js';
import { hasItem, perkSum, resolveEffects } from './effects.js';
import { canPay, walletShare } from './economy.js';
import { jobPressure, neededKnowledge } from './gameState.js';
import { currentCourse, knows } from './study.js';
import { companyOf } from './company.js';
import { inflation } from './inflation.js';

export const TIRED_LIMIT = 15;
export const SICK_LIMIT = 20;
const LUNCH_CENTS = 1800;

/** Em dia de home office, o expediente é no quarto. */
export const placeOf = (state, act) => (act.anywhere ? state.place : act.job && isRemote(state) ? 'quarto' : act.place);

/** Duração pedida, se a atividade tiver essa opção. */
export const minutesOf = (act, minutes) => (act.options?.includes(minutes) || (act.free && Number.isInteger(minutes) && minutes >= 5 && minutes <= 600) ? minutes : act.minutes);

/** Quando começa e quando termina, com o caminho. O expediente espera a hora de entrar e acaba no horário, mesmo para quem se atrasa. */
export function timingOf(state, data, act, minutes) {
  const travel = travelMinutes(state, data, state.place, placeOf(state, act));
  const from = state.minute + travel;
  if (act.job) {
    const clock = hasBoss(state) ? shiftClock(state.job) : null;
    const start = clock ? Math.max(from, clock[0]) : from;
    const end = clock ? Math.max(clock[1], start + 30) : from + FLEX_MINUTES;
    return { travel, start, end, minutes: end - start, late: clock ? Math.max(0, from - clock[0]) : 0 };
  }
  if (act.minutes === 'sleep') { const plan = sleepPlan(state, data); return { travel, start: from, end: from + plan.minutes, minutes: plan.minutes, late: 0, wake: plan.wake }; }
  const spent = minutesOf(act, minutes);
  return { travel, start: from, end: from + spent, minutes: spent, late: 0 };
}

/** Atividades que não têm nada a ver com a vida atual do personagem nem aparecem na lista. */
export function isRelevant(state, act, data) {
  if (act.par && !state.social.with) return false;
  if (act.self && !(isSelf(state) && act.self.includes(state.job.kind))) return false;
  if ((act.job || act.boss) && !hasBoss(state)) return false;
  if (act.unemployed && state.job.active) return false;
  if (act.notKind && state.job.active && state.job.kind === act.notKind) return false;
  if (act.student && !hasClasses(state)) return false;
  if (act.vida && !state.vida.on) return false;
  if (act.homes && !act.homes.includes(state.housing)) return false;
  if (act.sub && !state.vida.subs.includes(act.sub)) return false;
  if (act.pet && act.pet !== true && !state.vida.pets.some((p) => p.id === act.pet)) return false;
  if (act.pet && !state.vida.pets.length) return false;
  if (act.course && !currentCourse(state, data)) return false;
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

const part = (fx, share) => Object.fromEntries(Object.entries(fx).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * share) : v !== null && typeof v === 'object' && !Array.isArray(v) && k !== 'counters' ? part(v, share) : v]));

export const overtimeCents = (state) => Math.max(4000, Math.round((state.job.salaryCents * 0.018) / 100) * 100);
export const dayOffCents = (state) => Math.max(6000, Math.round((state.job.salaryCents * 0.05) / 100) * 100);

/** Quem sai de casa sem banho, sem escovar os dentes e de pijama passa vergonha. Em casa, ninguém vê. */
export const groomed = (state) => ['banho', 'banho_longo', 'escovar', 'arrumar'].filter((id) => state.limits.day[id]).length;

/**
 * Efeitos de um expediente: escala, turno, modalidade, pressão e comportamento escolhido.
 * `share` é a parte da jornada, de 0 a 1. Com `lunch` falso, o almoço fica por conta de quem joga.
 */
export function workEffects(state, data, behaviorId = 'normal', { share = 1, lunch = true } = {}) {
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
    stress: Math.round((8 + p * 17) * (half ? 0.6 : 1)),
    hunger: half || isFlexible(job) ? 0 : -14, reputation: 1 + perkSum(state, data, 'workReputation'),
    xp: Math.round((5 + Math.floor(state.attrs.knowledge / 20) + job.growth) * (kind.xpFactor ?? 1)), knowledge: kind.learn ?? 0,
    health: (hasItem(state, 'bicicleta') && !isRemote(state) ? 2 : 0) - (job.shift === 'noturno' ? 1 : 0),
    job: { prod: -Math.round(p * 3 + shortage / 18), satisfaction: Math.round(1.5 - p * 4), burnout: Math.round(p * 5 - 1) },
  };
  if (!isRemote(state)) { const n = groomed(state); if (!n) fx.reputation -= 2; else if (n >= 2) fx.reputation += 1; }
  // O tipo de empresa e o curso de planilhas mexem um pouco em cada dia
  const firm = companyOf(job);
  fx.xp = Math.max(1, fx.xp + (firm.xp ?? 0)); fx.stress = Math.max(1, fx.stress + (firm.stress ?? 0)); fx.job.stability = firm.stability ?? 0; if (firm.happiness) fx.happiness = firm.happiness;
  if (knows(state, 'excel')) fx.job.prod += 1;
  if (!lunch) fx.hunger = 0;
  if (fx.hunger && (state.wallets.vr ?? 0) >= LUNCH_CENTS) { fx.hunger = -30; fx.vr = -LUNCH_CENTS; }
  if (state.attrs.energy < TIRED_LIMIT) fx = mergeEffects(fx, { health: -4, stress: 4, counters: { coffee: 1 } });
  fx = mergeEffects(fx, b.effects);
  if (b.extra) fx.moneyCents = overtimeCents(state);
  if (share < 1) fx = part(fx, share);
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

/** Minutos por dia que rendem inteiro. Depois disso o corpo e a cabeça aproveitam metade, e ficar parado não descansa mais. */
export const FRESH = { estudo: 120, treino: 60, lazer: 90, descanso: 120 };
/** Fazer o mesmo lazer dois dias seguidos ainda distrai, mas já não é novidade. */
const AGAIN = 0.7;
const FRESH_KEYS = { estudo: ['knowledge'], treino: ['health', 'stress'], lazer: ['happiness', 'stress'], descanso: ['energy', 'stress'] };
const freshTag = (act) => Object.keys(FRESH).find((t) => act.tags.includes(t));
/** Parte da atividade que ainda rende, de 0 a 1. */
export function freshness(state, act, minutes) {
  const tag = freshTag(act);
  if (!tag) return 1;
  const again = tag === 'lazer' && state.limits.last[act.id] === absoluteDay(state.month, state.day) - 1 ? AGAIN : 1;
  const left = Math.max(0, FRESH[tag] - (state.limits.day[`min_${tag}`] ?? 0));
  return minutes ? (again * (Math.min(left, minutes) + Math.max(0, minutes - left) * (tag === 'descanso' ? 0 : 0.5))) / minutes : 1;
}
/** Ajusta a tabela à duração escolhida. O que é bom arredonda para baixo: fatiar o tempo nunca rende mais. */
function forTime(state, act, fx, minutes) {
  if (typeof act.minutes !== 'number') return { ...fx };
  const ratio = minutes / act.minutes, fresh = freshness(state, act, minutes), keys = FRESH_KEYS[freshTag(act)] ?? [];
  if (ratio === 1 && fresh === 1) return { ...fx };
  return Object.fromEntries(Object.entries(fx).map(([k, v]) => {
    if (typeof v !== 'number') return [k, v];
    const good = k === 'stress' || k === 'hunger' ? v < 0 : v > 0;
    const n = v * ratio * (good && keys.includes(k) ? fresh : 1);
    return [k, good ? Math.trunc(n + Math.sign(n) * 1e-9) : Math.round(n)];
  }));
}

/** Efeitos reais da atividade agora. Usado na prévia e na execução. */
export function activityEffects(state, data, act, options = {}) {
  if (act.job) return workEffects(state, data, options.behavior);
  let fx = forTime(state, act, act.effects, minutesOf(act, options.minutes));
  const cost = Math.round(((act.costCents ?? 0) * inflation(state.month)) / 100) * 100;
  const { subs } = state.vida;
  if (fx.happiness > 0 && ((subs.includes('filmes') && ['serie', 'filme'].includes(act.id)) || (subs.includes('jogos') && act.id === 'videogame'))) fx.happiness = Math.round(fx.happiness * 1.3);
  if (act.id === 'cozinhar' && knows(state, 'culinaria')) fx.happiness = (fx.happiness ?? 0) + 3;
  if (act.id === 'hora_extra') fx.moneyCents = overtimeCents(state);
  if (act.id === 'cobrir_folga') fx.moneyCents = dayOffCents(state);
  if (act.id === 'videogame' && perkSum(state, data, 'gaming')) Object.assign(fx, { stress: Math.round(fx.stress * 1.8), happiness: Math.round(fx.happiness * 1.8) });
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

/** Quanto antes dá para chegar ao trabalho, e até que hora a jornada flexível pode começar. */
const EARLY_IN = 120, FLEX_LAST = 1140;
/** Por que não dá para trabalhar agora? Vazio quando dá. */
export function workBlock(state, data) {
  if (!hasBoss(state)) return 'Você está sem emprego fixo. Veja o TrampoJá.';
  if (absoluteDay(state.month, state.day) < state.job.startAbs) return 'Você começa no emprego novo amanhã.';
  if (!isWorkday(state, data)) return 'Hoje é folga.';
  if (state.limits.day.trabalhar) return 'Você já trabalhou hoje.';
  if (state.duty.out) return 'Você já avisou que não vai hoje.';
  if (isFlexible(state.job)) return state.minute > FLEX_LAST ? 'Ficou tarde para começar a jornada.' : '';
  const [from] = shiftClock(state.job);
  const arrive = state.minute + travelMinutes(state, data, state.place, isRemote(state) ? 'quarto' : 'escritorio');
  if (arrive < from - EARLY_IN) return `Seu turno começa às ${hhmm(from)}. Ainda é cedo para ir.`;
  if (arrive > from + lateLimit(state)) return 'Você perdeu o horário de entrada.';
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

/** Janela em que uma atividade pode começar: a dela e a do lugar. */
export function windowOf(state, data, act) {
  if (act.student) { const from = CLASS_START[state.study.period]; return [from - CLASS_EARLY, from + CLASS_LATE]; }
  const [open, close] = (!act.anywhere && data.config.hours[act.place]) || [0, Infinity];
  return [Math.max(act.from ?? 0, open), Math.min(act.to ?? Infinity, close - 15)];
}
const CLASS_EARLY = 30, CLASS_LATE = 45;

/** @param minutes duração escolhida, quando a atividade oferece mais de uma */
export function checkActivity(state, data, act, minutes) {
  const no = (reason) => ({ ok: false, reason });
  if (state.finished) return no('O mês acabou.');
  if (state.pending.length) return no('Resolva o que está acontecendo primeiro.');
  if (state.shift) return no('Você está no expediente.');
  if (!isRelevant(state, act, data)) return no('Não combina com a sua vida atual.');
  const locked = lockedBy(state, act.unlock);
  if (locked) return no(locked);
  if (act.needsGym && !state.gym) return no('Matricule-se pelo app Academia.');
  if (act.job) { const reason = workBlock(state, data); if (reason) return no(reason); }
  if (act.dayOff && (isWorkday(state, data) || absoluteDay(state.month, state.day) < state.job.startAbs)) return no('Só em dia de folga.');
  if (act.afterWork && !state.limits.day.trabalhar) return no('Só depois do expediente.');
  if (act.weekdayOnly && isWeekend(state.month, state.day)) return no('Não tem aula no fim de semana.');
  if (act.student && examOn(state, data)) return no('Hoje não tem aula, tem avaliação.');
  const { start } = timingOf(state, data, act, minutes);
  const place = placeOf(state, act);
  if (act.minutes !== 'sleep' && !act.job) {
    if (start >= LAST_START) return no('Já é tarde demais. Hora de dormir.');
    const [from, to] = windowOf(state, data, act);
    if (start < from) return no(act.student ? `Sua aula começa às ${hhmm(from + CLASS_EARLY)}.` : `Só a partir das ${hhmm(from)}.`);
    if (start > to) return no(act.student ? 'A aula já começou faz tempo.' : `Só até as ${hhmm(to)}.`);
    if (!openAt(data, place, start)) return no('O lugar está fechado agora.');
  } else if (act.minutes === 'sleep' && start < act.from) return no(`Cedo demais. Dá para dormir a partir das ${hhmm(act.from)}.`);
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
  const money = activityEffects(state, data, act, { minutes }).moneyCents ?? 0;
  if (money < 0 && !canPay(state, -money)) return no('Sem saldo nem limite.');
  return { ok: true, reason: '' };
}

/** Cada atividade com motivo, efeito, horário e o que ela atropelaria. É daqui que a tela tira tudo o que mostra antes de confirmar. */
export function describeActivity(state, data, act, minutes) {
  const time = timingOf(state, data, act, minutes);
  return { act, ...checkActivity(state, data, act, minutes), effects: activityEffects(state, data, act, { minutes }), ...time, conflicts: act.job || act.minutes === 'sleep' ? [] : conflictsOf(state, data, state.minute, time.end, act.student ? 'aula' : null) };
}
export const listActivities = (state, data, place) => data.activities.filter((a) => isRelevant(state, a, data) && (!place || placeOf(state, a) === place)).map((act) => describeActivity(state, data, act));
/** "1 h 15 min, com 15 min de caminho" */
export const timeText = (row) => `${durationText(row.minutes + row.travel)}${row.travel ? `, com ${durationText(row.travel)} de caminho` : ''}`;

/** Registra os limites diários, semanais e o intervalo de repetição. */
export function markActivity(state, act, minutes = 0) {
  const { day, week, last } = state.limits;
  day[act.id] = (day[act.id] ?? 0) + 1;
  week[act.id] = (week[act.id] ?? 0) + 1;
  last[act.id] = absoluteDay(state.month, state.day);
  const tag = freshTag(act);
  if (tag) day[`min_${tag}`] = (day[`min_${tag}`] ?? 0) + minutes;
  if (act.tags.includes('extra')) markExtra(state);
  if (act.tags.includes('propria')) week.propria = (week.propria ?? 0) + 1;
  if (act.tags.some((t) => t === 'lazer' || t === 'social')) day.lazer = 1;
}
