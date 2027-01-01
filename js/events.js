/** Motor de eventos orientado a dados: tudo vem de data/events.json e data/chats.json. */
import { random, weightedPick } from './rng.js';
import { absoluteDay, hasBoss, isRemote, isSelf, isWeekend, isWorkday, monthOfYear, weekdayOf } from './calendar.js';
import { festivalsOn, isBirthday } from './seasons.js';
import { calmFactor, noteEvent, noveltyOf, wornOut } from './director.js';
import { has as hasTrait } from './traits.js';
import { companyId } from './company.js';
import { conflictsOf } from './routine.js';
import { DAY_MINUTES } from './time.js';
import { hasItem, resolveEffects, applyEffects } from './effects.js';
import { canPay } from './economy.js';
import { PAR, RELATIVES, isKnown, whoIs } from './people.js';
import { recall } from './memory.js';
import { phaseWeight } from './progress.js';

const inRange = (n, [min, max]) => n >= min && n <= max;

/** O ônibus só entra na história de quem depende dele. */
export const ridesBus = (state) => state.travel === 'onibus' && !['bicicleta', 'moto', 'carro'].some((i) => state.items.includes(i));

/** Dá para sair agora por duas horas? Sem expediente, prova ou combinado no caminho, e antes de o dia acabar. */
export const nextIsFree = (state, data) => !state.shift && state.minute + 120 <= DAY_MINUTES && !conflictsOf(state, data, state.minute, state.minute + 120).some((c) => !c.light);

/**
 * Texto do evento para esta partida: muda com a vida amorosa e com a primeira variação cujas condições valem.
 * As variações sem condição se revezam, para o mesmo acontecimento não voltar com as mesmas palavras.
 */
export function eventFor(state, event, data) {
  const out = { ...event, ...event.by?.[state.social.love], ...variantOf(state, event, data) };
  const past = event.conditions?.memory && recall(state, event.conditions.memory);
  return event.conditions?.memory ? withPast(out, past ?? { who: null, text: 'você fez uma escolha' }) : out;
}
/** Troca {quem} pela pessoa de quem o acontecimento fala. */
export const castWho = (event, who) => (who ? withPast(event, { who, text: '' }) : event);
function variantOf(state, event, data) {
  if (!event.variants) return null;
  const fit = event.variants.filter((v) => v.when && meetsConditions(state, data, v.when));
  if (fit.length) return fit[0];
  const turns = [null, ...event.variants.filter((v) => !v.when)];
  return turns[Math.max(0, (state.vida.seen[event.id] ?? 1) - 1) % turns.length];
}
/** Eventos que nascem de uma lembrança citam quem ({quem}) e o motivo ({porque}). */
function withPast(event, past) {
  const fill = (v) => {
    if (v === 'quem') return past.who ?? 'rafa';
    if (typeof v === 'string') return v.replace(/\{porque\}/g, past.text).replace(/\{quem(?=[:}])/g, `{${past.who ?? 'rafa'}`);
    if (Array.isArray(v)) return v.map(fill);
    return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k === 'quem' ? past.who ?? 'rafa' : k, fill(x)])) : v;
  };
  return { ...fill({ ...event, conditions: undefined }), conditions: event.conditions };
}

export function meetsConditions(state, data, c = {}) {
  const weekend = isWeekend(state.month, state.day);
  if (c.minDay && state.month === 1 && state.day < c.minDay) return false;
  if (c.weekend !== undefined && c.weekend !== weekend) return false;
  if (c.weekday !== undefined && c.weekday === weekend) return false;
  if (c.period && !c.period.includes(state.period)) return false;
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
  if (c.memory && !recall(state, c.memory)) return false;
  if (c.life !== undefined && c.life !== state.vida.on) return false;
  if (c.hasAbsence && !state.stats.absences) return false;
  if (c.invested && !(state.vida.invest.acoes > 0)) return false;
  if (c.minMonth && state.month < c.minMonth) return false;
  if (c.monthOf && !c.monthOf.includes(monthOfYear(state.month))) return false;
  if (c.date && !(state.vida.on && (festivalsOn(data, state.month, state.day).some((f) => c.date.includes(f.id)) || (c.date.includes('meu_aniversario') && isBirthday(state, 'eu'))))) return false;
  if (c.trait && !c.trait.some((id) => hasTrait(state, id))) return false;
  if (c.notTrait && c.notTrait.some((id) => hasTrait(state, id))) return false;
  if (c.fame && !Object.entries(c.fame).every(([k, r]) => inRange(state.vida.fame[k], r))) return false;
  if (c.job && !(state.job.active && Object.entries(c.job).every(([k, r]) => inRange(state.job[k], r)))) return false;
  if (c.company && !(hasBoss(state) && c.company.includes(companyId(state.job)))) return false;
  if (c.degree !== undefined && c.degree !== state.vida.degree) return false;
  if (c.course && state.vida.courses[c.course] !== -1) return false;
  if (c.pet !== undefined && c.pet !== state.vida.pets.length > 0) return false;
  if (c.noPet && state.vida.pets.some((p) => p.id === c.noPet)) return false;
  if (c.minMoneyCents !== undefined && state.moneyCents + state.reserveCents < c.minMoneyCents) return false;
  if (c.indebted !== undefined && c.indebted !== (state.debts.length > 0 || state.vida.loans.length > 0)) return false;
  if (c.home && state.housing === 'pais') return false;
  if (c.loveDays && state.vida.loveDays < c.loveDays) return false;
  if (c.npc && !Object.entries(c.npc).every(([k, r]) => isKnown(state, k) && inRange(state.npcs[whoIs(state, k)].affinity, r))) return false;
  return true;
}

/** Quem mudou de cidade não aparece em cena. Vale para qualquer texto que cite a pessoa. */
const cited = new WeakMap();
export function missesSomeone(state, data, thing) {
  const away = Object.keys(state.vida.people).filter((id) => state.vida.people[id].away);
  if (!cited.has(thing)) { const text = JSON.stringify(thing); cited.set(thing, data.npcs.map((n) => n.id).filter((id) => text.includes(`{${id}`) || text.includes(`"${id}"`))); }
  return cited.get(thing).some((id) => away.includes(id) || (RELATIVES.includes(id) && !isKnown(state, id))) || (thing.conditions?.par && away.includes(state.social.with));
}

const PERSISTENT = ['casa_geladeira'];

export function eligibleEvents(state, data) {
  const today = absoluteDay(state.month, state.day);
  return data.events.filter((e) => {
    if (e.weight <= 0) return false;
    const last = state.eventDays[e.id];
    if (last !== undefined && today - last < (state.vida.on ? Math.max(60, e.cooldown * 3) : e.cooldown)) return false;
    if (PERSISTENT.includes(e.id) && hasItem(state, 'geladeira')) return false;
    if (e.conditions.date || wornOut(state, e) || missesSomeone(state, data, e)) return false;
    return meetsConditions(state, data, e.conditions);
  });
}

function eventWeight(state, e) {
  let w = e.weight * phaseWeight(state, e) * (state.vida.on ? noveltyOf(state, e) : 1);
  // Assunto repetido perde a graça: o mesmo tema fica raro por alguns dias
  if (e.theme && absoluteDay(state.month, state.day) - (state.eventDays[`tema:${e.theme}`] ?? -99) < THEME_GAP) w *= 0.25;
  if (state.personality === 'sortudo' && e.tone === 'positive') w *= 2;
  if (state.difficulty === 'facil' && e.tone === 'negative') w *= 0.6;
  if (state.difficulty === 'dificil' && e.tone === 'negative') w *= 1.3;
  return w;
}

/** Minutos em que cabe, em média, um sorteio inteiro. Uma escovada de dentes quase nunca traz novidade; um expediente, quase sempre. */
const ROLL_MINUTES = 330;
/** Sorteia (ou não) um evento depois de uma atividade. Quanto mais tempo passa, maior a chance. */
const THEME_GAP = 5;
export function rollEvent(state, data, minutes = ROLL_MINUTES) {
  const diff = data.config.difficulties[state.difficulty];
  if (state.eventsToday >= diff.maxEvents || state.pending.length) return null;
  if (random(state) >= 1 - (1 - diff.eventChance * (state.vida.on ? calmFactor(state) : 1)) ** (minutes / ROLL_MINUTES)) return null;
  const chosen = weightedPick(state, eligibleEvents(state, data), (e) => eventWeight(state, e));
  if (chosen) { queueEvent(state, chosen.id); noteEvent(state, chosen); if (chosen.theme) state.eventDays[`tema:${chosen.theme}`] = absoluteDay(state.month, state.day); }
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
    if (choice.blocked) return { text: choice.text, ok: false, reason: choice.blocked };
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
  return { ok: true, result: outcome.result, effects: { ...res.applied, moneyCents: res.moneyCents }, raw: fx, paid: res.paid, choice: choice.text, picked: choice, outcome, good: !!outcome.good, saved: savedBy(info, describeChoices(state, data, event)) };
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
  const options = data.chats.filter((c) => !state.chat.done.includes(c.id) && !waiting.has(c.id) && !missesSomeone(state, data, c) && (!(c.from === PAR || data.npcs.some((n) => n.id === c.from)) || isKnown(state, c.from)) && meetsConditions(state, data, c.conditions));
  if (!options.length) return null;
  const chat = options[Math.floor(random(state) * options.length)];
  state.chat.inbox.push({ id: chat.id, month: state.month, day: state.day });
  return chat;
}
