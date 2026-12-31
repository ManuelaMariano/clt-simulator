/** Motor de eventos orientado a dados: tudo vem de data/events.json e data/chats.json. */
import { random, weightedPick } from './rng.js';
import { absoluteDay, hasBoss, isFlexible, isRemote, isSelf, isWeekend, isWorkday, shiftPeriods, weekdayOf } from './calendar.js';
import { hasItem, resolveEffects, applyEffects } from './effects.js';
import { canPay } from './economy.js';
import { PAR, isKnown, whoIs } from './people.js';

const inRange = (n, [min, max]) => n >= min && n <= max;

/** O ônibus só entra na história de quem depende dele. */
export const ridesBus = (state) => state.travel === 'onibus' && !['bicicleta', 'moto', 'carro'].some((i) => state.items.includes(i));

/** O próximo período está livre? Sem expediente começando, sem prova e antes de o dia acabar. */
export function nextIsFree(state, data) {
  const next = state.period + 1;
  if (next > 2) return false;
  const exam = data.config.exams[state.day];
  if (exam && state.study.active && state.study.period === next && state.stats.exams[exam.id] === undefined) return false;
  if (state.invites.plans.some((p) => p.on === absoluteDay(state.month, state.day) && p.period === next)) return false;
  if (!isWorkday(state, data) || state.limits.day.trabalhar) return true;
  return isFlexible(state.job) ? next < 2 : shiftPeriods(state.job)[0] !== next;
}

/** Texto do evento conforme a vida amorosa de quem joga. */
export const eventFor = (state, event) => ({ ...event, ...event.by?.[state.social.love] });

export function meetsConditions(state, data, c = {}) {
  const weekend = isWeekend(state.month, state.day);
  if (c.minDay && state.month === 1 && state.day < c.minDay) return false;
  if (c.weekend !== undefined && c.weekend !== weekend) return false;
  if (c.weekday !== undefined && c.weekday === weekend) return false;
  if (c.period && !c.period.includes(Math.min(state.period, 2))) return false;
  const boss = hasBoss(state);
  if (c.hasBoss !== undefined && c.hasBoss !== boss) return false;
  if (c.self !== undefined && c.self !== isSelf(state)) return false;
  if (c.unemployed !== undefined && c.unemployed === state.job.active) return false;
  if (c.kind && !(state.job.active && c.kind.includes(state.job.kind))) return false;
  if (c.workday !== undefined && c.workday !== isWorkday(state, data)) return false;
  if (c.dayOff && (!boss || isWorkday(state, data) || absoluteDay(state.month, state.day) < state.job.startAbs)) return false;
  if (c.remote !== undefined && c.remote !== isRemote(state)) return false;
  if (c.mode && !c.mode.includes(state.job.mode)) return false;
  if (c.shift && !c.shift.includes(state.job.shift)) return false;
  if (c.minTenure && absoluteDay(state.month, state.day) - state.job.startAbs < c.minTenure) return false;
  if (c.ex !== undefined && c.ex !== state.social.ex) return false;
  if (c.par && !state.social.with) return false;
  if (c.match && (state.social.with || !data.npcs.some((n) => n.meet && !isKnown(state, n.id)))) return false;
  if (c.love && !c.love.includes(state.social.love)) return false;
  if (c.freeNext && !nextIsFree(state, data)) return false;
  if (c.dow && !c.dow.includes(weekdayOf(state.month, state.day))) return false;
  if (c.student !== undefined && c.student !== state.study.active) return false;
  if (c.byBus && !ridesBus(state)) return false;
  if (c.housing && !c.housing.includes(state.housing)) return false;
  if (c.difficulty && !c.difficulty.includes(state.difficulty)) return false;
  if (c.gym !== undefined && c.gym !== state.gym) return false;
  if (c.item && !hasItem(state, c.item)) return false;
  if (c.noItem && hasItem(state, c.noItem)) return false;
  if (c.maxMoneyCents !== undefined && state.moneyCents > c.maxMoneyCents) return false;
  if (c.flags && !c.flags.every((f) => state.flags.includes(f))) return false;
  if (c.notFlags && c.notFlags.some((f) => state.flags.includes(f))) return false;
  if (c.attr && !Object.entries(c.attr).every(([k, r]) => inRange(state.attrs[k], r))) return false;
  if (c.npc && !Object.entries(c.npc).every(([k, r]) => isKnown(state, k) && inRange(state.npcs[whoIs(state, k)].affinity, r))) return false;
  return true;
}

const PERSISTENT = ['casa_geladeira'];

export function eligibleEvents(state, data) {
  const today = absoluteDay(state.month, state.day);
  return data.events.filter((e) => {
    if (e.weight <= 0) return false;
    const last = state.eventDays[e.id];
    if (last !== undefined && today - last < e.cooldown) return false;
    if (PERSISTENT.includes(e.id) && hasItem(state, 'geladeira')) return false;
    return meetsConditions(state, data, e.conditions);
  });
}

function eventWeight(state, e) {
  let w = e.weight;
  // Assunto repetido perde a graça: o mesmo tema fica raro por alguns dias
  if (e.theme && absoluteDay(state.month, state.day) - (state.eventDays[`tema:${e.theme}`] ?? -99) < THEME_GAP) w *= 0.25;
  if (state.personality === 'sortudo' && e.tone === 'positive') w *= 2;
  if (state.difficulty === 'facil' && e.tone === 'negative') w *= 0.6;
  if (state.difficulty === 'dificil' && e.tone === 'negative') w *= 1.3;
  return w;
}

/** Sorteia (ou não) um evento depois de uma atividade. */
const THEME_GAP = 5;
export function rollEvent(state, data) {
  const diff = data.config.difficulties[state.difficulty];
  if (state.eventsToday >= diff.maxEvents || state.pending.length) return null;
  if (random(state) >= diff.eventChance) return null;
  const chosen = weightedPick(state, eligibleEvents(state, data), (e) => eventWeight(state, e));
  if (chosen) { queueEvent(state, chosen.id); if (chosen.theme) state.eventDays[`tema:${chosen.theme}`] = absoluteDay(state.month, state.day); }
  return chosen;
}

export function queueEvent(state, id, { counts = true } = {}) {
  state.pending.push({ id });
  if (counts) state.eventsToday += 1;
  state.eventDays[id] = absoluteDay(state.month, state.day);
}

export const TAGS = { trabalho: ['evento-trabalho'], vida_social: ['social'], amizades: ['social'], faculdade: [], saude: ['saude'] };
const LEDGER = { vida_social: 'lazer', amizades: 'lazer', relacionamentos: 'lazer', transporte: 'transporte', saude: 'saude', casa: 'casa', faculdade: 'faculdade', familia: 'familia', financas: 'compras' };

/** Opções prontas para a tela, com a prévia real e o motivo quando não dá para escolher. */
export function describeChoices(state, data, event) {
  return event.choices.map((choice) => {
    if (choice.risk) {
      const ok = choice.outcomes.every((o) => affordable(state, data, event, o.effects));
      return { text: choice.text, risk: true, ok, reason: ok ? '' : 'Sem saldo nem limite para o risco.' };
    }
    const fx = resolveEffects(state, data, choice.effects, TAGS[event.category]);
    const ok = affordable(state, data, event, choice.effects);
    return { text: choice.text, preview: fx, ok, reason: ok ? '' : 'Sem saldo nem limite.' };
  });
}

function affordable(state, data, event, effects) {
  const fx = resolveEffects(state, data, effects, TAGS[event.category]);
  return fx.forced || !(fx.moneyCents < 0) || canPay(state, -fx.moneyCents);
}

export function resolveChoice(state, data, event, index) {
  const choice = event.choices[index];
  if (!choice) return { ok: false, reason: 'Opção inválida.' };
  const info = describeChoices(state, data, event)[index];
  if (!info.ok) return { ok: false, reason: info.reason };
  const outcome = choice.risk ? weightedPick(state, choice.outcomes) : choice;
  const fx = resolveEffects(state, data, outcome.effects, TAGS[event.category]);
  const res = applyEffects(state, data, fx, { desc: event.title, category: LEDGER[event.category] ?? 'outros' });
  if (!res.ok) return res;
  return { ok: true, result: outcome.result, effects: { ...res.applied, moneyCents: res.moneyCents }, raw: fx, paid: res.paid, choice: choice.text, saved: savedBy(info, describeChoices(state, data, event)) };
}

/** Quanto a opção sem custo deixou de gastar, comparada com a mais cara. Alimenta a retrospectiva. */
function savedBy(info, options) {
  if (info.risk || info.preview.moneyCents < 0) return 0;
  return Math.max(0, ...options.map((o) => -(o.preview?.moneyCents ?? 0)));
}

/** Chega no máximo uma conversa nova por dia no ZapZap. */
export function rollChat(state, data) {
  if (state.chat.inbox.length >= 3 || random(state) > 0.72) return null;
  const waiting = new Set(state.chat.inbox.map((c) => c.id));
  const options = data.chats.filter((c) => !state.chat.done.includes(c.id) && !waiting.has(c.id) && (!(c.from === PAR || data.npcs.some((n) => n.id === c.from)) || isKnown(state, c.from)) && meetsConditions(state, data, c.conditions));
  if (!options.length) return null;
  const chat = options[Math.floor(random(state) * options.length)];
  state.chat.inbox.push({ id: chat.id, month: state.month, day: state.day });
  return chat;
}
