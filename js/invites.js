/**
 * Convites do ZapZap: quem chama, quando cabe na agenda, quanto custa e o que acontece no dia.
 * Um convite aceito vira um combinado, com dia e hora. Quando a hora chega, o motor pergunta como você vai.
 * Textos e valores em data/invites.json. A prévia usa a mesma conta do resultado, porque os dois passam por resolveEffects.
 */
import { CLASS_MINUTES, CLASS_START, WEEKDAYS, absoluteDay, isFlexible, isWorkday, shiftClock, examOn } from './calendar.js';
import { DAY_MINUTES, durationText, hhmm, overlaps } from './time.js';
import { travelMinutes, workPlace } from './routine.js';
import { random, weightedPick } from './rng.js';
import { applyEffects, resolveEffects } from './effects.js';
import { formatMoney } from './economy.js';
import { meetsConditions } from './events.js';
import { FRIENDS, PAR, isKnown, pinPar, whoIs } from './people.js';
import { coldUntil, remember } from './memory.js';

const fail = (reason) => ({ ok: false, reason });
/** Quantos convites podem estar esperando resposta ou marcados ao mesmo tempo. */
const MAX_OPEN = 3;
const GAP = 2;
const CHANCE = 0.62;
const GUEST_AFFINITY = 40;
const LOW_SOCIAL = 45;
const CHEAP = 0.75;

const today = (s) => absoluteDay(s.month, s.day);
/** Régua única de tempo: minutos corridos. */
const slot = (abs, minute) => abs * DAY_MINUTES + minute;
const now = (s) => slot(today(s), s.minute);
/** O combinado chama um pouco antes da hora. Depois da tolerância, é furo. */
export const PLAN_EARLY = 20, PLAN_LATE = 60;
export const inviteOf = (data, id) => data.invites.find((i) => i.id === id);
export const inviteTitle = (data, item) => (item.cheap ? inviteOf(data, item.id).cheap.title : inviteOf(data, item.id).title);
const costOf = (def, item) => (item.cheap ? def.cheap.cents : def.cents);

/** "hoje às 20:00", "sábado (dia 7) às 15:00" */
export function whenText(state, item) {
  const gap = item.on - today(state), hour = `às ${hhmm(item.at)}`;
  if (gap <= 0) return `hoje ${hour}`;
  const day = ((item.on - 1) % 30) + 1;
  return `${gap === 1 ? 'amanhã' : WEEKDAYS[(item.on - 1) % 7].toLowerCase()} (dia ${day}) ${hour}`;
}

/** O que impede de ir naquele dia e período. Vazio quando a agenda está livre. */
export function slotProblem(state, data, on, at, minutes = 120, except = null) {
  const day = on - (state.month - 1) * 30;
  const mine = { from: at, to: at + minutes };
  if (day > data.config.days) return 'Já passou do fim do mês.';
  if (slot(on, at) <= now(state)) return 'Esse horário já passou.';
  const exam = examOn(state, data, day);
  const lesson = CLASS_START[state.study.period];
  if (exam && state.study.active && overlaps(mine, { from: lesson - 30, to: lesson + CLASS_MINUTES })) return `${exam.name} é bem nesse horário.`;
  if (!isFlexible(state.job)) {
    const way = travelMinutes(state, data, 'quarto', workPlace(state, day));
    const [from, to] = shiftClock(state.job);
    if (isWorkday(state, data, day) && overlaps(mine, { from: from - way, to })) return `Você trabalha nesse horário (${hhmm(from)} às ${hhmm(to)}).`;
    if (to > DAY_MINUTES && isWorkday(state, data, day - 1) && at < to - DAY_MINUTES + 480) return 'Você vai estar dormindo depois do turno da noite.';
  }
  if (state.invites.plans.some((p) => p.id !== except && p.on === on && overlaps(mine, { from: p.at, to: p.at + inviteOf(data, p.id).minutes }))) return 'Você já combinou outra coisa nesse horário.';
  return '';
}

/** Dias e horas em que um convite poderia acontecer, a partir de um dia. */
function slotsFor(state, data, def, from, to) {
  const out = [];
  for (let on = from; on <= to; on++) {
    if (def.dow && !def.dow.includes((on - 1) % 7)) continue;
    if (on - (state.month - 1) * 30 > data.config.days) break;
    for (const at of def.times) if (slot(on, at) > now(state) + 30) out.push({ on, at });
  }
  return out;
}

/** Chega um convite espontâneo de vez em quando, sem repetir no mês e sem lotar o celular. */
export function rollInvite(state, data) {
  const inv = state.invites;
  const t = today(state);
  if (inv.inbox.length + inv.plans.length >= MAX_OPEN || t - inv.last < GAP || t <= 1 || random(state) > CHANCE) return null;
  const pool = data.invites.filter((d) => (inv.seen[d.id] === undefined || t - inv.seen[d.id] >= 30)
    && (!(d.from === PAR || state.npcs[d.from]) || (isKnown(state, d.from) && hostOf(state, d).affinity >= d.minAffinity && !coldUntil(state, d.from))) && meetsConditions(state, data, d.conditions))
    .map((d) => ({ d, slots: slotsFor(state, data, d, t + d.ahead[0], t + d.ahead[1]) })).filter((x) => x.slots.length);
  const pick = weightedPick(state, pool, (x) => x.d.weight * (isPar(state, x.d) && state.social.love !== 'solteiro' ? 1.5 : 1)); // quem namora continua recebendo mais convites do par, mesmo com muita gente nova
  if (!pick) return null;
  // Quem te conhece tenta um horário livre. Às vezes só existe horário ruim, como na vida real
  const free = pick.slots.filter((x) => !slotProblem(state, data, x.on, x.at, pick.d.minutes));
  const list = free.length ? free : pick.slots;
  const when = list[Math.floor(random(state) * list.length)];
  const item = { id: pick.d.id, ...when, cheap: false, tried: false, moved: false };
  inv.inbox.push(item);
  inv.seen[item.id] = t;
  inv.last = t;
  state.stats.invites.received += 1;
  return item;
}

/** Desmarcar e furar ficam na memória de quem chamou. */
const flake = (state, def, text) => { if (hostOf(state, def)) remember(state, { key: 'furou', who: def.from, text: pinPar(state, `${text}: ${def.title}`) }); };
/** Quem convidou, quando é uma pessoa e não um grupo. */
const hostOf = (state, def) => state.npcs[whoIs(state, def.from)];
const isPar = (state, def) => !!state.social.with && whoIs(state, def.from) === state.social.with;
const affinityOf = (state, def) => (hostOf(state, def)?.affinity ?? 60);
const hostAffinity = (state, def, n) => (hostOf(state, def) ? { affinity: { [whoIs(state, def.from)]: n } } : {});
/** Dizer não tem preço social. Quem está carente sente falta do rolê; quem segura um gasto grande sente orgulho. */
function refusal(state, def, item) {
  const fx = { social: -2, invite: 'no', ...hostAffinity(state, def, -3) };
  if (state.attrs.social < LOW_SOCIAL) return { ...fx, happiness: -3, mood: 'frustrado' };
  return costOf(def, item) >= 5000 ? { ...fx, mood: 'economizou' } : fx;
}

const scale = (fx, factor) => Object.fromEntries(Object.entries(fx).map(([k, v]) => [k, typeof v === 'number' && v > 0 && k !== 'stress' ? Math.round(v * factor) : v]));
const WILD = { bebida: { mood: 'ressaca', extra: { energy: -8, health: -3 } }, comida: { extra: { health: -3 } }, compra: { extra: { counters: { impulse: 1 } } }, romance: { extra: { counters: { romance: 1 } } } };

/** Efeitos de cada jeito de ir. `guest` é quem você levou junto. */
function goEffects(state, def, item, how) {
  const cost = costOf(def, item);
  const base = item.cheap ? scale(def.effects, CHEAP) : def.effects;
  const out = { ...base, affinity: { ...base.affinity }, counters: { roles: 1 }, minutes: item.cheap ? Math.min(def.minutes, 120) : def.minutes };
  let cents = cost;
  if (how === 'wild') {
    const { mood, extra = {} } = WILD[def.wild] ?? {};
    cents = Math.round((cost * 1.7) / 100) * 100;
    out.happiness = Math.round(out.happiness * 1.35);
    out.social = Math.round((out.social ?? 0) * 1.2);
    for (const [k, v] of Object.entries(extra)) { if (k === 'counters') Object.assign(out.counters, v); else out[k] = (out[k] ?? 0) + v; }
    if (mood) out.mood = mood;
  }
  if (how === 'tight') { cents = Math.round((cost * 0.5) / 100) * 100; out.happiness = Math.round(out.happiness * 0.65); out.social = Math.round((out.social ?? 0) * 0.8); }
  if (item.guest) { out.affinity[item.guest] = (out.affinity[item.guest] ?? 0) + 6; out.happiness += 3; out.social += 2; }
  if (isPar(state, def)) out.counters.romance = 1;
  if (cents) out.moneyCents = -cents;
  return out;
}

/** O que responder a um convite, com custo, efeito e motivo quando a opção não vale. */
export function inviteOptions(state, data, id) {
  const item = state.invites.inbox.find((i) => i.id === id);
  if (!item) return null;
  const def = inviteOf(data, id);
  const clash = slotProblem(state, data, item.on, item.at, def.minutes);
  const preview = resolveEffects(state, data, goEffects(state, def, item, 'full'), ['social']);
  const option = (key, text, reason = '', more = {}) => ({ key, text, ok: !reason, reason, ...more });
  const list = [option('yes', 'Combinado, eu vou', clash)];
  if (def.cheap && !item.cheap) list.push(option('cheap', `Sugerir: ${def.cheap.title.toLowerCase()} (${def.cheap.cents ? formatMoney(def.cheap.cents) : 'de graça'})`, item.tried ? 'Você já tentou negociar.' : ''));
  if (clash) list.push(option('move', 'Pedir outro dia', item.moved ? 'Você já pediu para remarcar.' : ''));
  list.push(option('no', 'Dessa vez não vai dar', '', { preview: resolveEffects(state, data, refusal(state, def, item)) }));
  return { def, item, clash, cents: -(preview.moneyCents ?? 0), preview, when: `${whenText(state, item)}, ${durationText(def.minutes)}`, options: list };
}

const drop = (state, id) => { state.invites.inbox = state.invites.inbox.filter((i) => i.id !== id); };

export function replyInvite(state, data, id, key) {
  const view = inviteOptions(state, data, id);
  const option = view?.options.find((o) => o.key === key);
  if (!option?.ok) return fail(option?.reason ?? 'Convite indisponível.');
  const { def, item } = view;
  if (key === 'yes') {
    drop(state, id);
    state.invites.plans.push({ id, on: item.on, at: item.at, cheap: item.cheap, guest: null, asked: [] });
    state.stats.invites.accepted += 1;
    const res = applyEffects(state, data, { invite: 'mine', mood: 'empolgado', ...hostAffinity(state, def, 1) }, { desc: `Combinou: ${def.title}` });
    return { ok: true, text: def.answers.yes, effects: res.applied, mood: 'empolgado', plan: true };
  }
  if (key === 'cheap') {
    item.tried = true;
    if (random(state) > 0.4 + affinityOf(state, def) / 200) return { ok: true, text: def.cheap.no, effects: {} };
    item.cheap = true;
    return { ok: true, text: def.cheap.yes, effects: {} };
  }
  if (key === 'move') {
    item.moved = true;
    const t = today(state);
    const free = slotsFor(state, data, def, t + 1, t + 9).filter((x) => !slotProblem(state, data, x.on, x.at, def.minutes))[0];
    if (!free) return { ok: true, text: 'Olhamos a agenda inteira e nenhum horário bate com o seu trabalho. A CLT venceu desta vez.', effects: {} };
    Object.assign(item, free);
    return { ok: true, text: `${def.answers.move} (Ficou para ${whenText(state, item)}.)`, effects: {} };
  }
  const fx = resolveEffects(state, data, refusal(state, def, item));
  drop(state, id);
  const res = applyEffects(state, data, { ...fx, invite: 'no', counted: true }, { desc: `Recusou: ${def.title}` });
  return { ok: true, text: def.answers.no, effects: res.applied, mood: fx.mood };
}

/** Quem dá para levar junto em um combinado. */
export function guestOptions(state, data, id) {
  const plan = state.invites.plans.find((p) => p.id === id);
  const def = plan && inviteOf(data, id);
  if (!plan || !def.guests || plan.guest) return [];
  return [...FRIENDS, ...Object.keys(state.met)].filter((n) => n !== whoIs(state, def.from) && isKnown(state, n) && !(def.from === 'grupo' && ['rafa', 'bia'].includes(n)))
    .map((n) => {
      const reason = plan.asked.includes(n) ? 'Já respondeu que não pode.' : state.npcs[n].affinity < GUEST_AFFINITY ? `Falta intimidade: ${state.npcs[n].affinity} de ${GUEST_AFFINITY}.` : n === 'rafa' && state.flags.includes('brigaRafa') ? 'Vocês estão brigados.' : '';
      return { id: n, ok: !reason, reason };
    });
}
export function inviteGuest(state, data, id, npcId) {
  const option = guestOptions(state, data, id).find((g) => g.id === npcId);
  if (!option?.ok) return fail(option?.reason ?? 'Não dá para levar essa pessoa.');
  const plan = state.invites.plans.find((p) => p.id === id);
  if (random(state) < 0.3 + state.npcs[npcId].affinity / 160) { plan.guest = npcId; return { ok: true, text: `{${npcId}}: "Opa, me coloca nessa! Cada um paga o seu, né?"`, effects: {} }; }
  plan.asked.push(npcId);
  return { ok: true, text: `{${npcId}}: "Ai, nesse dia não consigo. Me chama na próxima?"`, effects: {} };
}

/** Desmarcar antes da hora pesa pouco. Furar em cima da hora pesa mais. */
export function cancelPlan(state, data, id) {
  const plan = state.invites.plans.find((p) => p.id === id);
  if (!plan) return fail('Esse combinado não existe mais.');
  const def = inviteOf(data, id);
  state.invites.plans = state.invites.plans.filter((p) => p !== plan);
  state.stats.invites.missed += 1;
  flake(state, def, 'você desmarcou');
  delete state.moods.until.empolgado;
  const res = applyEffects(state, data, resolveEffects(state, data, { social: -3, happiness: -2, ...hostAffinity(state, def, -5) }), { desc: `Desmarcou: ${def.title}` });
  return { ok: true, text: 'Você desmarcou. Avisar antes conta pontos, mas nem tantos.', effects: res.applied };
}

/** Limpa o que passou da hora. Mensagem ignorada e furo têm consequência. Devolve os avisos. */
export function expireInvites(state, data) {
  const notes = [];
  const t = now(state);
  for (const item of state.invites.inbox.filter((i) => slot(i.on, i.at) <= t)) {
    const def = inviteOf(data, item.id);
    drop(state, item.id);
    state.stats.invites.missed += 1;
    applyEffects(state, data, { social: -2, mood: 'frustrado', ...hostAffinity(state, def, -3) }, { desc: `Não respondeu: ${def.title}` });
    notes.push(pinPar(state, `Convite sem resposta: ${def.title}`));
  }
  for (const plan of state.invites.plans.filter((p) => slot(p.on, p.at) + PLAN_LATE < t && !state.pending.some((x) => x.invite === p.id))) {
    const def = inviteOf(data, plan.id);
    state.invites.plans = state.invites.plans.filter((p) => p !== plan);
    state.stats.invites.missed += 1;
    flake(state, def, 'você não apareceu');
    applyEffects(state, data, { social: -4, happiness: -3, mood: 'frustrado', ...hostAffinity(state, def, -8) }, { desc: `Furou: ${def.title}` });
    notes.push(pinPar(state, `Você furou: ${def.title}`));
  }
  return notes;
}

/** Chegou a hora de algum combinado? Vale de um pouco antes até o fim da tolerância. */
export const duePlan = (state) => state.invites.plans.find((p) => { const gap = now(state) - slot(p.on, p.at); return gap >= -PLAN_EARLY && gap <= PLAN_LATE && !state.pending.some((x) => x.invite === p.id); }) ?? null;

/** O combinado na forma de um evento, com até quatro jeitos de resolver. */
export function inviteEvent(state, data, head) {
  const plan = state.invites.plans.find((p) => p.id === head.invite);
  const def = inviteOf(data, plan.id);
  const cost = costOf(def, plan);
  const price = (how) => { const c = -(resolveEffects(state, data, goEffects(state, def, plan, how), ['social']).moneyCents ?? 0); return c ? ` (${formatMoney(c)})` : ''; };
  const choices = [{ text: `Ir e aproveitar${price('full')}`, effects: goEffects(state, def, plan, 'full'), result: plan.cheap ? def.cheap.text : def.texts.full }];
  if (!plan.cheap && def.texts.wild && cost >= 2000) choices.push({ text: `Ir e se jogar${price('wild')}`, effects: goEffects(state, def, plan, 'wild'), result: def.texts.wild });
  if (!plan.cheap && def.texts.tight && cost >= 2000) choices.push({ text: `Ir e segurar os gastos${price('tight')}`, effects: goEffects(state, def, plan, 'tight'), result: def.texts.tight });
  choices.push({ text: 'Desmarcar em cima da hora', cancel: true, effects: { energy: 5, social: -4, happiness: -3, mood: 'frustrado', ...hostAffinity(state, def, -7) }, result: 'Você mandou "gente, imprevisto". Todo mundo sabe o que é um imprevisto.' });
  const guest = plan.guest ? ` {${plan.guest}} vai com você.` : '';
  return { id: plan.id, plan, title: `Chegou a hora: ${inviteTitle(data, plan)}`, category: 'amizades', tone: 'positive', theme: 'role', description: `Você combinou para as ${hhmm(plan.at)}, e deve durar ${durationText(def.minutes)}. O lugar é ${plan.cheap ? 'o do plano econômico' : def.place}.${guest} ${state.minute > plan.at + 15 ? 'Você está atrasado(a), mas ainda dá. ' : ''}Como você vai?`, choices };
}
export function settlePlan(state, data, plan, choice) {
  state.invites.plans = state.invites.plans.filter((p) => p.id !== plan.id);
  delete state.moods.until.empolgado;
  const def = inviteOf(data, plan.id);
  if (choice.cancel) { state.stats.invites.missed += 1; flake(state, def, 'você desmarcou em cima da hora'); return; }
  state.limits.day.lazer = 1;
  if (hostOf(state, def)) remember(state, { key: 'foi', who: def.from, text: pinPar(state, `você apareceu: ${def.title}`) });
}
