/** Transforma um efeito "de tabela" no efeito real, com personalidade, itens e dificuldade. */
import { updateAttributes, updateJob } from './gameState.js';
import { canPay, pay, receive, spendWallet } from './economy.js';
import { absoluteDay } from './calendar.js';
import { ATTRIBUTES } from './gameState.js';
import { PAR, choosePar, pinPar, settleLove, whoIs } from './people.js';
import { feelEffects, tuneEffects } from './moods.js';
import { tuneTraits } from './traits.js';

export const hasItem = (state, id) => state.items.includes(id);
export const perkSum = (state, data, key) => data.items.filter((i) => hasItem(state, i.id)).reduce((s, i) => s + (i.perks[key] ?? 0), 0);

/** Quanto de um ganho aproveita quem já está bem: [a partir de, fração]. É o que impede uma noite de série de resolver o mês. */
const HABIT = { happiness: [[85, 0.25], [68, 0.55]], social: [[80, 0.3], [60, 0.6]], stress: [[12, 0.25], [28, 0.6]] };
/** Costume: alegria sobre alegria rende menos, e descanso sobre descanso também. Perdas nunca encolhem. */
function settle(state, fx) {
  for (const [key, steps] of Object.entries(HABIT)) {
    const v = fx[key], low = key === 'stress';
    if (!v || (low ? v > 0 : v < 0)) continue;
    const step = steps.find(([at]) => (low ? state.attrs[key] <= at : state.attrs[key] >= at));
    if (step) fx[key] = Math.sign(v) * Math.max(1, Math.round(Math.abs(v) * step[1]));
  }
  return fx;
}

/** Cálculo puro. É o mesmo usado na prévia, por isso a prévia nunca mente. */
export function resolveEffects(state, data, effects, tags = []) {
  const out = { ...effects };
  if (out.affinity && PAR in out.affinity) { const { [PAR]: n, ...rest } = out.affinity; const id = whoIs(state, PAR); out.affinity = id ? { ...rest, [id]: (rest[id] ?? 0) + n } : rest; }
  const has = (t) => tags.includes(t);
  const mul = (key, factor, when = () => true) => { if (out[key] !== undefined && when(out[key])) out[key] = Math.round(out[key] * factor); };
  const up = (n) => n > 0, down = (n) => n < 0;
  const diff = data.config.difficulties[state.difficulty];

  if (has('freela') && out.moneyCents) out.moneyCents = Math.round(out.moneyCents * (1 + perkSum(state, data, 'freelanceBonus') + state.attrs.knowledge / 400) * (state.vida.courses.programacao === -1 ? 1.2 : 1));
  if (has('estudo')) {
    // Quanto mais se sabe, mais difícil aprender coisa nova
    mul('knowledge', (1 - state.attrs.knowledge / 160) * (1 + perkSum(state, data, 'studyBonus')), up);
    if (state.personality === 'estudioso') { mul('knowledge', 1.3, up); mul('energy', 1.25, down); }
  }
  if (has('trabalho') || has('evento-trabalho')) mul('reputation', diff.pressure, down);
  if (state.personality === 'trabalhador') { if (has('extra') || has('propria')) mul('moneyCents', 1.25, up); if (has('extra') || has('trabalho')) mul('stress', 1.3, up); }
  if (state.personality === 'rolezeiro' && has('social')) { mul('happiness', 1.25, up); mul('moneyCents', 1.2, down); }
  if (state.personality === 'economico' && has('compra')) mul('moneyCents', 0.9, down);
  if (state.personality === 'sortudo') mul('xp', 0.75, up);
  if (has('saude') && state.job.active && state.job.benefits.saude) mul('moneyCents', 0.5, down);
  if (out.clients && state.personality === 'rolezeiro') mul('clients', 1.2, up);
  if (state.personality === 'caseiro') { if (has('casa')) mul('energy', 1.2, up); mul('social', 0.7, up); }
  if (has('casa') && has('social')) mul('happiness', data.config.housing[state.housing].perks.socialPenalty ?? 1, up);
  if (out.xp && state.vida.degree) mul('xp', 1.1, up);
  return settle(state, tuneTraits(state, tuneEffects(state, data, out, tags), tags));
}

export function addNpcHistory(state, id, amount, text) {
  const npc = state.npcs[id];
  if (!npc) throw new Error(`Personagem desconhecido: ${id}`);
  npc.affinity = Math.min(100, Math.max(0, npc.affinity + amount));
  npc.history.unshift({ month: state.month, day: state.day, amount, text });
  npc.history.length = Math.min(npc.history.length, 12);
}

/** Conta no mês e na vida inteira do personagem. */
export function count(state, key, n = 1) {
  state.life[key] = (state.life[key] ?? 0) + n;
  state.stats.counters[key] = (state.stats.counters[key] ?? 0) + n;
}

/** Guarda uma decisão que mexeu no bolso, com o que ela trouxe em troca. A retrospectiva escolhe a melhor e a pior. */
export function noteMoney(state, { title, choice, cents, applied = {}, gain = null, saved = 0 }) {
  if (!cents && saved < 3000) return;
  const sum = ['happiness', 'social', 'health', 'knowledge', 'reputation'].reduce((t, k) => t + (applied[k] ?? 0), 0) - (applied.stress ?? 0) * 0.5 + (applied.energy ?? 0) * 0.3;
  state.stats.money.push({ day: state.day, title, choice, cents, gain: Math.round(gain ?? sum), saved });
  if (state.stats.money.length > 200) state.stats.money.shift();
}

/** Aplica um efeito já resolvido. Valida o pagamento antes de tocar em qualquer coisa. */
export function applyEffects(state, data, fx, { desc, category = 'outros', method = 'auto' }) {
  const money = fx.moneyCents ?? 0;
  if (money < 0 && !fx.forced && !canPay(state, -money, method)) return { ok: false, reason: 'Você não tem saldo nem limite para isso.' };
  desc = pinPar(state, desc);
  const before = { love: state.social.love, with: state.social.with, affinity: state.npcs[state.social.with]?.affinity ?? 0 };
  let paid = null;
  if (money < 0) paid = pay(state, -money, { desc, category, method, forced: !!fx.forced }, data.config);
  if (money > 0) receive(state, money, desc, 'extra');
  const attrs = {};
  for (const key of [...ATTRIBUTES, 'xp']) if (fx[key] !== undefined) attrs[key] = fx[key];
  const applied = updateAttributes(state, attrs);
  for (const [id, amount] of Object.entries(fx.affinity ?? {})) addNpcHistory(state, id, amount, desc);
  for (const wallet of ['va', 'vr']) if (fx[wallet]) spendWallet(state, wallet, -fx[wallet], desc);
  const job = fx.job ? updateJob(state, fx.job) : {};
  if (fx.clients) state.self.clients = Math.min(100, Math.max(0, state.self.clients + fx.clients));
  if (state.job.active && fx.salaryPct && state.job.salaryCents) { state.job.salaryCents = Math.round((state.job.salaryCents * (1 + fx.salaryPct / 100)) / 1000) * 1000; state.job.raiseAbs = absoluteDay(state.month, state.day); }
  if (state.job.active && fx.workMode) state.job.mode = fx.workMode;
  for (const flag of fx.flags ?? []) if (!state.flags.includes(flag)) state.flags.push(flag);
  if (fx.pair) choosePar(state, data, fx.pair);
  settleLove(state, data, fx.love);
  if (fx.clearFlags) state.flags = state.flags.filter((f) => !fx.clearFlags.includes(f));
  for (const s of fx.schedule ?? []) state.scheduled.push({ event: s.event, on: absoluteDay(state.month, state.day) + s.in });
  for (const [key, n] of Object.entries(fx.counters ?? {})) { if (key === 'portions') state.portions += n; else count(state, key, n); }
  if (fx.item && !hasItem(state, fx.item)) state.items.push(fx.item);
  feelEffects(state, fx, before);
  if (fx.counters?.impulse && money < 0) state.stats.impulseCents -= money;
  // 'mine' é rolê que partiu de você ou já contado; 'yes' e 'no' respondem a um convite que apareceu agora
  if (['yes', 'no'].includes(fx.invite)) {
    if (!fx.counted) state.stats.invites.received += 1;
    state.stats.invites[fx.invite === 'yes' ? 'accepted' : 'refused'] += 1;
  }
  if (fx.invite === 'yes' || fx.invite === 'mine') state.refusedStreak = 0;
  if (fx.invite === 'no') { state.refusedStreak += 1; state.stats.counters.maxRefused = Math.max(state.stats.counters.maxRefused ?? 0, state.refusedStreak); }
  const special = Object.fromEntries(['va', 'vr', 'clients', 'salaryPct', 'warning', 'offer'].filter((k) => fx[k]).map((k) => [k, fx[k]]));
  return { ok: true, applied: { ...applied, ...(Object.keys(job).length ? { job } : {}), ...special }, moneyCents: money, paid };
}
