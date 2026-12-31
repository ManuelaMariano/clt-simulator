/**
 * Meus sonhos: objetivos de vida que o jogador escolhe e troca quando quiser. Etapas e prêmios ficam em data/dreams.json.
 * O andamento é sempre lido da partida, então um sonho escolhido tarde já começa com o que você conquistou.
 */
import { absoluteDay, isSelf } from './calendar.js';
import { netWorth } from './economy.js';
import { applyEffects } from './effects.js';
import { knows } from './study.js';
import { patrimonyOf } from './wealth.js';

export const MAX_DREAMS = 3;
const fail = (reason) => ({ ok: false, reason });

/** Medidas que uma etapa pode pedir. Cada uma devolve um número, comparado com o alvo. */
const FACTS = {
  money: (s) => Math.round((s.moneyCents + s.reserveCents + s.vida.invest.cdb + s.vida.invest.acoes) / 100),
  net: (s) => Math.round(netWorth(s) / 100),
  patrimony: (s, d) => Math.round(patrimonyOf(s, d) / 100),
  invested: (s) => Math.round((s.reserveCents + s.vida.invest.cdb + s.vida.invest.acoes) / 100),
  item: (s, d, id) => (s.items.includes(id) ? 1 : 0),
  course: (s, d, id) => (knows(s, id) ? 1 : 0),
  home: (s, d, ids) => ([ids].flat().includes(s.housing) ? 1 : 0),
  away: (s) => (s.housing === 'pais' ? 0 : 1),
  credits: (s) => s.vida.credits,
  degree: (s) => (s.vida.degree ? 1 : 0),
  met: (s) => Object.keys(s.met).length,
  dates: (s) => s.life.romance ?? 0,
  love: (s, d, list) => ([list].flat().includes(s.social.love) ? 1 : 0),
  loveDays: (s) => (s.social.with ? s.vida.loveDays : 0),
  bond: (s) => (s.social.with ? s.npcs[s.social.with].affinity : 0),
  family: (s) => s.vida.fame.familia,
  pets: (s) => s.vida.pets.length,
  self: (s) => (isSelf(s) ? 1 : 0),
  business: (s) => (isSelf(s) && s.job.kind === 'empreendedor' ? 1 : 0),
  clients: (s) => (isSelf(s) ? s.self.clients : 0),
  selfMonths: (s) => (isSelf(s) ? s.job.monthsHere : 0),
  calmDays: (s) => s.vida.calmDays,
  trips: (s) => s.life.trips ?? 0,
  abroad: (s) => s.life.abroad ?? 0,
  places: (s) => s.vida.places.length,
  level: (s) => (s.job.active ? s.job.level : 0),
  friends: (s) => Object.values(s.npcs).filter((n) => n.affinity >= 75).length,
};
export const MEASURES = Object.keys(FACTS);

/** Uma etapa com o quanto já foi feito. */
function stepOf(state, data, step) {
  const now = FACTS[step.is](state, data, step.of), goal = step.min ?? 1;
  return { ...step, now: Math.max(0, Math.min(now, goal)), goal, ok: now >= goal };
}
export function dreamView(state, data, id) {
  const def = data.dreams.find((d) => d.id === id);
  const steps = def.steps.map((x) => stepOf(state, data, x));
  const part = steps.reduce((t, x) => t + Math.min(1, x.now / x.goal), 0) / steps.length;
  return { ...def, steps, percent: Math.floor(part * 100), done: state.vida.doneDreams.some((d) => d.id === id), active: state.vida.dreams.includes(id) };
}
export const dreamsOf = (state, data) => state.vida.dreams.map((id) => dreamView(state, data, id));

export function pickDream(state, data, id) {
  if (!data.dreams.some((d) => d.id === id)) return fail('Sonho desconhecido.');
  const { vida } = state;
  if (vida.dreams.includes(id)) { vida.dreams = vida.dreams.filter((d) => d !== id); return { ok: true, active: false }; }
  if (vida.doneDreams.some((d) => d.id === id)) return fail('Esse você já realizou.');
  if (vida.dreams.length >= MAX_DREAMS) return fail('Três sonhos por vez. Solte um para pegar outro.');
  if (dreamView(state, data, id).steps.every((x) => x.ok)) return fail('Isso já faz parte da sua vida.');
  vida.dreams.push(id);
  return { ok: true, active: true };
}
/** Confere os sonhos escolhidos depois de cada ação. O prêmio sai uma vez só. */
export function checkDreams(state, data) {
  const out = [];
  for (const id of [...state.vida.dreams]) {
    const view = dreamView(state, data, id);
    if (!view.steps.every((x) => x.ok)) continue;
    state.vida.dreams = state.vida.dreams.filter((d) => d !== id);
    state.vida.doneDreams.push({ id, on: absoluteDay(state.month, state.day) });
    applyEffects(state, data, view.reward, { desc: `Sonho: ${view.name}` });
    out.push(view);
  }
  return out;
}
