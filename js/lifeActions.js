/** Ações do Modo Vida que o jogador faz pelas telas. Cada uma recebe o rascunho da partida e devolve { ok, text } ou { ok: false, reason }. */
import { absoluteDay, isWorkday } from './calendar.js';
import { formatMoney, pay } from './economy.js';
import { updateAttributes } from './gameState.js';
import { applyEffects, count, resolveEffects } from './effects.js';
import { courseOf, currentCourse, knows, setStudy, startCourse } from './study.js';
import { FUNDS, addLoan, financeBlock, financeOf, moveFund, renegotiate, sellItem, toggleSub } from './wealth.js';
import { moveTo } from './home.js';
import { checkDreams, pickDream } from './dreams.js';
import { commentPost, likePost, postMoment } from './feed.js';
import { addFame, answerRumor } from './fame.js';
import { addTrait } from './traits.js';
import { chronicle } from './vida.js';
import { inflation } from './inflation.js';
import { startMood } from './moods.js';

const fail = (reason) => ({ ok: false, reason });
const today = (s) => absoluteDay(s.month, s.day);
const needsLife = (s) => (s.vida.on ? '' : 'Isso é assunto para depois do primeiro mês.');
const guarded = (fn) => (s, data, ...args) => { const reason = needsLife(s); return reason ? fail(reason) : fn(s, data, ...args); };

/** Compras grandes financiadas. O que cada uma pede está em data/items.json. */
export const CAR_PLAN = { down: 0.2, months: 24, rate: 0.012 };
export const planFor = (s, item) => financeOf(Math.round(item.priceCents), CAR_PLAN);
export function financeReason(s, item) {
  if (item.course && !knows(s, item.course)) return 'Precisa da carteira. Faça a autoescola em Estudos.';
  if (s.items.includes(item.id) || s.deliveries.some((d) => d.item === item.id)) return 'Você já tem.';
  return financeBlock(s, planFor(s, item));
}

export const PETS = [
  { id: 'cachorro', name: 'Cachorro', cents: 9000, text: 'Caramelo de coração. Late para o entregador e para o vento.' },
  { id: 'gato', name: 'Gato', cents: 6000, text: 'Mora com você por conveniência. A sua.' },
];
const PET_NAMES = { cachorro: ['Boleto', 'Farofa', 'Pingado'], gato: ['Dissídio', 'Coxinha', 'Estagiário'] };
function adopt(s, data, id) {
  const pet = PETS.find((p) => p.id === id);
  if (!pet) return fail('Bicho desconhecido.');
  if (s.vida.pets.some((p) => p.id === id)) return fail('Você já tem um. Ele é ciumento.');
  if (s.housing === 'pais') return fail('Sua mãe disse que na casa dela, não.');
  const res = pay(s, pet.cents, { desc: `Vacina e enxoval: ${pet.name.toLowerCase()}`, category: 'casa' }, data.config);
  if (!res.ok) return res;
  const names = PET_NAMES[id], name = names[today(s) % names.length];
  s.vida.pets.push({ id, name, since: today(s) });
  updateAttributes(s, { happiness: 16, stress: -6 });
  chronicle(s, `${name} chegou em casa. ${id === 'gato' ? 'Ele escolheu o seu travesseiro.' : 'O chinelo não sobreviveu.'}`, { big: true });
  return { ok: true, text: `${name} chegou. A casa tem um novo gerente.` };
}

/** Rotina própria: o que o automático tenta fazer no tempo livre, em ordem, nos dias úteis e no fim de semana. */
export const PLAN_MAX = 4;
export const plannable = (data) => data.activities.filter((a) => typeof a.minutes === 'number' && !a.job && !a.self && !a.extraOnly && !['cozinhar', 'banho', 'escovar', 'arrumar', 'nada'].includes(a.id) && a.minutes <= 240);
function setPlan(s, data, plan) {
  if (plan === null) { s.vida.plan = null; return { ok: true }; }
  const ids = new Set(plannable(data).map((a) => a.id));
  const clean = (list) => (Array.isArray(list) ? [...new Set(list)].filter((id) => ids.has(id)).slice(0, PLAN_MAX) : []);
  s.vida.plan = { semana: clean(plan.semana), fds: clean(plan.fds) };
  return { ok: true };
}

/** Enfeites que mudam o desenho da casa. É só aparência. */
export const DECOR = { parede: ['Padrão', 'Verde', 'Azul', 'Rosa', 'Terracota'], piso: ['Padrão', 'Madeira clara', 'Madeira escura', 'Azulejo'] };
function setDecor(s, data, key, value) {
  if (!Object.hasOwn(DECOR, key) || !Number.isInteger(value) || !DECOR[key][value]) return fail('Opção inválida.');
  s.vida.decor[key] = value;
  return { ok: true };
}

/** Preço de uma viagem hoje. Quem namora paga por dois só se quiser: aqui a viagem é sua. */
export const tripCents = (s, trip) => Math.round((trip.cents * inflation(s.month)) / 1000) * 1000;
export function tripBlock(s, data, trip) {
  const reason = needsLife(s);
  if (reason) return reason;
  if (s.pending.length || s.shift) return 'Agora não dá.';
  if (trip.course && !knows(s, trip.course)) return `Pede o curso: ${courseOf(data, trip.course).name}.`;
  if (s.minute > 840) return 'Saia até as 14:00.';
  if (s.day + trip.nights > data.config.days) return 'A viagem passaria do fim do mês. Espere o mês virar.';
  for (let i = 0; i <= trip.nights; i++) if (isWorkday(s, data, s.day + i) && !(i === 0 && s.limits.day.trabalhar)) return trip.nights > 1 ? 'Tem trabalho no caminho. Espere as férias ou uma folga longa.' : 'Só com dois dias de folga seguidos.';
  if (s.moneyCents < tripCents(s, trip)) return 'Falta dinheiro. Viagem no crédito volta com você.';
  return '';
}
export function startTrip(s, data, id) {
  const trip = data.trips.find((t) => t.id === id);
  if (!trip) return fail('Destino desconhecido.');
  const reason = tripBlock(s, data, trip);
  if (reason) return fail(reason);
  const res = pay(s, tripCents(s, trip), { desc: `Viagem: ${trip.name}`, category: 'lazer', method: 'debit' }, data.config);
  if (!res.ok) return res;
  // Combinado que cairia no meio da viagem é desmarcado antes, sem virar furo
  s.invites.plans = s.invites.plans.filter((p) => p.on > today(s) + trip.nights);
  s.duty.ask = null;
  s.limits.day.fora = 1;
  return { ok: true, nights: trip.nights, trip };
}
export function endTrip(s, data, { trip }) {
  count(s, 'trips');
  if (trip.abroad) count(s, 'abroad');
  if (!s.vida.places.includes(trip.id)) s.vida.places.push(trip.id);
  if (trip.fame) addFame(s, trip.fame);
  addTrait(s, data, 'caseiro', -40);
  const res = applyEffects(s, data, resolveEffects(s, data, trip.fx, ['lazer']), { desc: trip.name, category: 'lazer' });
  chronicle(s, `Viagem: ${trip.name}. ${trip.story}`, { big: true });
  return { ok: true, text: trip.story, effects: { ...res.applied }, name: trip.name };
}

export const ACTIONS = {
  dream: guarded((s, data, id) => pickDream(s, data, id)),
  move: guarded((s, data, id) => { const r = moveTo(s, data, id); if (r.ok) { if (s.custom?.bills) s.custom.bills.aluguel = data.config.housing[id].rentCents; chronicle(s, r.bought ? `Você comprou: ${r.home.replace(/^Comprar /, '')}.` : `Casa nova: ${r.home.toLowerCase()}.`, { big: true }); r.text = r.bought ? 'As chaves são suas. As 180 e tantas parcelas também.' : 'Mudança feita. Falta achar a caixa do carregador.'; } return r; }),
  fund: guarded((s, data, id, cents) => { const r = moveFund(s, id, cents); if (r.ok) { if (cents > 0) addTrait(s, data, 'economico', 12); r.text = `${cents > 0 ? 'Aplicado' : 'Resgatado'}: ${formatMoney(Math.abs(cents))} em ${FUNDS[id].name}.`; } return r; }),
  sub: guarded((s, data, id) => { const r = toggleSub(s, id); if (r.ok) r.text = r.on ? 'Assinado. A cobrança entra no próximo mês.' : 'Cancelado. Só levou uma tela de "tem certeza?".'; return r; }),
  course: guarded((s, data, id) => { const r = startCourse(s, data, id); if (r.ok) r.text = `Matrícula feita: ${courseOf(data, id).name}. As aulas são em Faculdade, no mapa.`; return r; }),
  study: guarded((s, data, on) => { const r = setStudy(s, on); if (r.ok) r.text = on ? 'Matrícula reativada.' : 'Faculdade trancada. Dá para voltar quando quiser.'; return r; }),
  finance: guarded((s, data, id) => {
    const item = data.items.find((i) => i.id === id && i.vehicle);
    if (!item) return fail('Isso não dá para financiar.');
    const reason = financeReason(s, item);
    if (reason) return fail(reason);
    const plan = planFor(s, item);
    const res = pay(s, plan.entry, { desc: `Entrada: ${item.name}`, category: 'compras', method: 'debit' }, data.config);
    if (!res.ok) return res;
    addLoan(s, id, item.name, plan);
    s.items.push(id);
    updateAttributes(s, { happiness: 18 });
    chronicle(s, `Você financiou: ${item.name.toLowerCase()}, em ${plan.months} vezes.`, { big: true });
    return { ok: true, text: `É seu e do banco. Primeira parcela no mês que vem.` };
  }),
  sell: guarded((s, data, id) => { const r = sellItem(s, data, id); if (r.ok) { chronicle(s, `Você vendeu: ${data.items.find((i) => i.id === id).name.toLowerCase()}.`); r.text = r.cents >= 0 ? `Vendido. Sobraram ${formatMoney(r.cents)}.` : `Vendido. Você completou ${formatMoney(-r.cents)} para quitar.`; } return r; }),
  deal: guarded((s) => { const r = renegotiate(s); if (r.ok) { updateAttributes(s, { stress: -12 }); chronicle(s, `Você renegociou as dívidas em ${r.months} vezes.`, { big: true }); r.text = `Acordo fechado: ${r.months} parcelas de ${formatMoney(r.cents)}, sem juros. A primeira vem no mês que vem.`; } return r; }),
  adopt: guarded(adopt),
  plan: guarded(setPlan),
  decor: guarded(setDecor),
  like: guarded((s, data, id) => likePost(s, id)),
  comment: guarded((s, data, id, tone) => commentPost(s, id, tone)),
  share: guarded((s, data, on, text) => postMoment(s, on, text)),
  rumor: guarded((s, data, id, way) => answerRumor(s, id, way)),
};
/** Sonhos que se completaram com a última ação. */
export function settleDreams(s, data) {
  if (!s.vida.on || !s.vida.dreams.length) return [];
  const done = checkDreams(s, data);
  if (done.length) startMood(s, 'orgulhoso');
  for (const d of done) chronicle(s, `Sonho realizado: ${d.name}.`, { big: true });
  return done.map((d) => d.name);
}
export { currentCourse };
