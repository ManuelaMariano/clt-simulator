/**
 * Modo Vida: a partida que continua depois do dia 30. Aqui mora o que todo mês e toda noite novos precisam: virar o mês sem perder
 * nem repetir nada, somar os hábitos, guardar os momentos importantes e resumir o que ficou velho.
 * Cada assunto tem o próprio arquivo, e todos leem `state.vida`.
 */
import { absoluteDay, hasBoss, monthOfYear, yearOf } from './calendar.js';
import { ATTRIBUTES, createBills, resetStats, updateAttributes } from './gameState.js';
import { pickObjectives } from './objectives.js';
import { planStories } from './stories.js';
import { monthlyWealth, patrimonyOf, seize } from './wealth.js';
import { addTrait, habitsOfDay, has, snapshotTraits } from './traits.js';
import { plant } from './later.js';
import { addFame, spreadRumors, startRumor } from './fame.js';
import { addNews, liveOneDay } from './npcLife.js';
import { atHome } from './routine.js';
import { isFamily, isKnown } from './people.js';
import { festivalsOn, isBirthday } from './seasons.js';
import { meetsConditions } from './events.js';
import { repossess } from './home.js';
import { averageOf, closeStudy } from './study.js';
import { addNpcHistory } from './effects.js';

const today = (s) => absoluteDay(s.month, s.day);
const CHRONICLE = 140, LEDGER_MONTHS = 1;

/** Um momento para lembrar na linha do tempo. Os menos importantes saem primeiro quando a lista enche. */
export function chronicle(state, text, { kind = 'momento', big = false } = {}) {
  const list = state.vida.chronicle;
  list.push({ on: today(state), text: String(text).slice(0, 220), kind, big });
  if (list.length > CHRONICLE) list.splice(Math.max(0, list.findIndex((x) => !x.big)), 1);
}

/** Começa o próximo mês com tudo o que já existia. O salário continua travado por `salaryMonths`, um por mês. */
export function nextMonth(s, data) {
  const first = !s.vida.on;
  s.vida.on = true;
  if (s.mode === 'desafio') s.mode = 'vida';
  s.month += 1;
  s.day = 1;
  s.finished = false;
  s.summary = null;
  s.history = [];
  s.shift = null;
  if (s.job.active) { s.job.monthsHere += 1; s.job.yearMonths += 1; }
  trimOld(s);
  resetStats(s, data);
  monthlyWealth(s, data);
  // Dissídio: uma vez por ano, em maio, para quem tem chefe
  if (monthOfYear(s.month) === 5 && hasBoss(s) && s.job.salaryCents) s.job.salaryCents = Math.round((s.job.salaryCents * 1.045) / 1000) * 1000;
  s.bills = s.bills.filter((b) => !b.paid).concat(createBills(s, data));
  s.vida.traitStart = snapshotTraits(s);
  s.limits.day = {};
  s.market.interview = null;
  s.objectives = pickObjectives(s);
  const { active, done } = s.stories;
  s.stories = { ...planStories(s, data), active, done };
  if (first) chronicle(s, 'O primeiro mês acabou e a vida continuou.', { big: true });
  if (monthOfYear(s.month) === 1) chronicle(s, `Começou o ano ${yearOf(s.month)} da sua vida adulta.`, { big: true });
}

/** O que passou vira resumo: extrato do mês e do anterior, um registro por mês e as últimas histórias. */
export function trimOld(s) {
  s.ledger = s.ledger.filter((l) => l.month >= s.month - LEDGER_MONTHS);
  s.salaryMonths = s.salaryMonths.slice(-14);
  s.paidOnce = s.paidOnce.slice(-40);
  s.purchases = s.purchases.slice(-20);
  s.stories.done = s.stories.done.slice(-40);
  // Metade das conversas mais antigas do ZapZap pode voltar
  if (s.chat.done.length > 24) s.chat.done = s.chat.done.slice(-Math.floor(s.chat.done.length / 2));
  if (s.months.length > 240) s.months = s.months.slice(-240);
  for (const id of Object.keys(s.eventDays)) if (today(s) - s.eventDays[id] > 720) delete s.eventDays[id];
}

// ---------- O que uma escolha deixa
/** Hábitos que dá para ler nos números de uma escolha, sem ninguém precisar anotar. */
function traitsFrom(fx, picked) {
  const out = {}, add = (id, n) => { out[id] = (out[id] ?? 0) + n; };
  const money = fx.moneyCents ?? 0;
  if (fx.counters?.impulse) add('impulsivo', 14);
  if (picked.risk) add('impulsivo', 6);
  if (money <= -8000 && !fx.forced && (fx.happiness ?? 0) > 0) add('consumista', 10);
  if (fx.invite === 'yes') { add('festeiro', 8); add('extrovertido', 6); }
  if (fx.invite === 'no') { add('caseiro', 8); add('economico', 4); }
  if ((fx.love && fx.love !== 'solteiro') || fx.counters?.romance) add('romantico', 12);
  if ((fx.job?.prod ?? 0) >= 4) add('ambicioso', 5);
  if ((fx.job?.prod ?? 0) <= -4) add('revoltado', 7);
  if (Object.values(fx.affinity ?? {}).some((n) => n >= 6)) add('emocionado', 5);
  return out;
}
/**
 * Tudo o que uma escolha marca além dos números: hábito, consequência para depois, boato, reputação, bicho e lembrança.
 * `raw` é o efeito aplicado; `outcome`, o desfecho sorteado quando havia risco.
 */
export function settleChoice(s, data, { event, title, picked, outcome = picked, raw = {} }) {
  for (const [id, n] of Object.entries(traitsFrom(raw, picked))) addTrait(s, data, id, n);
  const parts = outcome === picked ? [picked] : [picked, outcome];
  for (const part of parts) {
    for (const [id, n] of Object.entries(part.traits ?? {})) addTrait(s, data, id, n);
    if (part.fame) addFame(s, part.fame);
    if (part.later) plant(s, part, { from: title, who: event.who ?? null, text: picked.text });
    if (part.rumor) startRumor(s, { id: event.id, ...part.rumor });
    if (part.pet && !s.vida.pets.some((p) => p.id === part.pet.id)) s.vida.pets.push({ ...part.pet, since: today(s) });
    if (part.big) chronicle(s, part.big, { big: true });
    if (part.course && s.vida.courses[part.course] === undefined) s.vida.courses[part.course] = 0;
  }
}

// ---------- Manhã
/** O que a data de hoje traz: um evento de época que ainda não aconteceu, ou o aniversário de alguém. */
export function dateEvent(s, data) {
  if (!s.vida.on) return null;
  const now = today(s);
  const free = (e) => (s.eventDays[e.id] === undefined || now - s.eventDays[e.id] >= e.cooldown) && meetsConditions(s, data, e.conditions);
  const dates = festivalsOn(data, s.month, s.day).map((f) => f.id);
  if (isBirthday(s, 'eu')) dates.push('meu_aniversario');
  const list = data.events.filter((e) => e.conditions.date?.some((d) => dates.includes(d)) && free(e));
  if (!list.length) return null;
  // O evento de data que ficou mais tempo sem aparecer vem primeiro
  return list.sort((a, b) => (s.vida.seen[a.id] ?? 0) - (s.vida.seen[b.id] ?? 0) || (s.eventDays[a.id] ?? 0) - (s.eventDays[b.id] ?? 0))[0];
}
/** Quem faz aniversário hoje, entre quem você conhece. */
export const birthdaysToday = (s, data) => data.npcs.map((n) => n.id).filter((id) => isKnown(s, id) && isBirthday(s, id));

// ---------- Noite
const COUNTED = ['roles', 'romance', 'impulse', 'regrets'];
/** Contadores do começo do dia, para a noite saber o que mudou. */
export const dayBase = (s) => ({ ...Object.fromEntries(COUNTED.map((k) => [k, s.stats.counters[k] ?? 0])), absences: s.stats.absences, late: s.stats.lateBills, risks: 0 });

/** Fecha o dia: hábitos, sequências, vida dos outros e boatos. Devolve o que a tela conta e os eventos que nasceram. */
export function closeDay(s, data) {
  const now = today(s), { vida } = s, base = s.today.base ?? dayBase(s);
  const mine = s.ledger.filter((l) => l.month === s.month && l.day === s.day);
  const more = (k) => (s.stats.counters[k] ?? 0) - (base[k] ?? 0);
  const day = {
    loose: mine.filter((l) => l.cents < 0 && ['lazer', 'compras'].includes(l.category)).reduce((t, l) => t - l.cents, 0), saved: mine.some((l) => l.category === 'reserva' && l.cents < 0),
    paid: mine.some((l) => l.category === 'contas'), late: s.stats.lateBills > (base.late ?? 0), talks: Math.min(4, Object.values(s.npcs).filter((n) => n.lastTalk === now).length),
    met: Object.values(s.met).includes(now), roles: more('roles') > 0, romance: more('romance') > 0, impulse: more('impulse') > 0, risk: (base.risks ?? 0) > 0, absent: s.stats.absences > (base.absences ?? 0),
    out: !!s.limits.day.fora, bed: s.minute, gossip: !!s.limits.day.fofoca, missed: s.missions.items.filter((m) => m.state === 'perdida' && m.kind === 'obrigacao').length,
  };
  const changed = habitsOfDay(s, data, day);
  if (has(s, 'consumista', 2) && !day.loose) updateAttributes(s, { happiness: -1 });
  if (s.job.active && s.job.kind === 'clt') vida.peak = Math.max(vida.peak, s.job.level);
  vida.loveDays = s.social.with && s.social.with === vida.loveWho ? vida.loveDays + 1 : 0;
  vida.loveWho = s.social.with ?? '';
  vida.calmDays = s.attrs.stress <= 35 && s.attrs.happiness >= 50 && !s.bills.some((b) => !b.paid && b.late) ? vida.calmDays + 1 : 0;
  if (vida.pets.length) updateAttributes(s, { happiness: 2, stress: -1 });
  if (vida.subs.includes('musica')) updateAttributes(s, { stress: -1 });
  const events = [], notes = [];
  if (vida.on) {
    for (const x of liveOneDay(s, data)) events.push(x);
    if (now % 7 === 0) driftApart(s, data);
    for (const name of seize(s)) notes.push(`Bloqueio na conta: ${name}. Eram mais de 60 dias de atraso`);
    for (const name of repossess(s, data)) { notes.push(`O banco levou: ${name}. Três parcelas atrasadas`); chronicle(s, `O banco levou: ${name}.`, { big: true }); updateAttributes(s, { happiness: -18, stress: 14 }); }
  }
  events.push(...spreadRumors(s, data));
  return { changed, events, notes };
}
/** Amizade sem conversa esfria devagar. Nunca some: só volta a ser de conhecido. */
function driftApart(s, data) {
  const now = today(s);
  for (const { id } of data.npcs) {
    const n = s.npcs[id];
    if (!isKnown(s, id) || id === 'chefe' || id === s.social.with || n.affinity <= 42) continue;
    const last = n.history[0] ? absoluteDay(n.history[0].month, n.history[0].day) : 0;
    if (now - Math.max(last, n.lastTalk) > 14) { addNpcHistory(s, id, -2, 'Faz tempo que vocês não se falam'); if (isFamily(id)) addFame(s, { familia: -2 }); }
  }
}

// ---------- Fim do mês
/** Fecha o que o mês decidiu, antes de as notas e os contadores zerarem. Devolve o que entra no registro do mês. */
export function closeMonth(s, data) {
  const average = averageOf(s.stats.exams), study = closeStudy(s);
  if (study === 'formou') { chronicle(s, 'Você se formou. O capelo era alugado, o choro era seu.', { big: true }); addNews(s, { who: 'eu', kind: 'formatura', text: 'Você se formou.' }); }
  const top = topPerson(s);
  return {
    study: study ?? '', average: Math.round(average * 10) / 10, patrimony: patrimonyOf(s, data), top, delivery: s.stats.counters.delivery ?? 0, roles: s.stats.counters.roles ?? 0,
    met: Object.values(s.met).filter((on) => on > (s.month - 1) * 30).length, traits: snapshotTraits(s), attrs: Object.fromEntries(ATTRIBUTES.map((k) => [k, s.attrs[k]])),
    best: s.vida.chronicle.findLast((c) => c.on > (s.month - 1) * 30 && c.big)?.text ?? '', byCategory: { ...s.stats.byCategory }, crises: s.stats.lateBills + s.stats.absences + (s.stats.counters.regrets ?? 0),
  };
}
/** Com quem você mais teve história neste mês. */
export function topPerson(s) {
  const list = Object.entries(s.npcs).map(([id, n]) => [id, n.history.filter((h) => h.month === s.month).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  return list[0]?.[0] ?? null;
}
/** Marca se o personagem saiu de casa hoje. */
export const noteOut = (s) => { if (!atHome(s.place)) s.limits.day.fora = 1; };
