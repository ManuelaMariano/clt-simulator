/** Compras online, entregas, arrependimento e devolução. */
import { absoluteDay } from './calendar.js';
import { random, randomInt } from './rng.js';
import { updateAttributes } from './gameState.js';
import { count, hasItem } from './effects.js';
import { pay, receive, installmentTotal } from './economy.js';

export const RETURN_DAYS = 3;
export const priceOf = (state, item) => Math.round(item.priceCents * (state.personality === 'economico' ? 0.9 : 1));

export function buyItem(state, data, itemId, method, installments = 1) {
  const item = data.items.find((i) => i.id === itemId);
  if (!item) return { ok: false, reason: 'Produto não encontrado.' };
  if (item.old) return { ok: false, reason: 'Este produto saiu de linha.' };
  if (item.life && !state.vida.on) return { ok: false, reason: 'Isso não cabe em 30 dias.' };
  if (item.course && state.vida.courses[item.course] !== -1) return { ok: false, reason: 'Precisa da carteira. Faça a autoescola.' };
  if (hasItem(state, itemId) || state.deliveries.some((d) => d.item === itemId)) return { ok: false, reason: 'Você já tem ou já comprou esse item.' };
  if (state.purchases.some((p) => p.item === itemId && p.returnedMonth === state.month)) return { ok: false, reason: 'Você devolveu esse item neste mês.' };
  if (!['debit', 'credit'].includes(method) || !Number.isInteger(installments) || installments < 1 || installments > 10) return { ok: false, reason: 'Forma de pagamento inválida.' };
  const cents = priceOf(state, item);
  const n = method === 'credit' ? installments : 1;
  const before = state.card.charges.length;
  const res = pay(state, cents, { desc: item.name, category: 'compras', method, installments: n }, data.config);
  if (!res.ok) return res;
  const id = `compra-${state.month}-${state.day}-${itemId}`;
  for (const charge of state.card.charges.slice(before)) charge.purchase = id;
  const total = method === 'credit' ? installmentTotal(cents, n) : cents;
  state.purchases.push({ id, item: itemId, totalCents: total, method });
  const days = randomInt(state, 1, 3);
  state.deliveries.push({ item: itemId, purchase: id, arrives: absoluteDay(state.month, state.day) + days });
  if (n === 10) count(state, 'tenTimes');
  state.limits.day.lazer = 1;
  return { ok: true, days, totalCents: total };
}

/** Entrega o que chega hoje. Uma em cada cinco compras bate aquele arrependimento. */
export function receiveDeliveries(state, data) {
  const today = absoluteDay(state.month, state.day);
  const arrived = state.deliveries.filter((d) => d.arrives <= today);
  state.deliveries = state.deliveries.filter((d) => d.arrives > today);
  return arrived.map((d) => {
    const item = data.items.find((i) => i.id === d.item);
    if (!hasItem(state, d.item)) state.items.push(d.item);
    if (item.perks.trip) updateAttributes(state, { happiness: 31, stress: -50 });
    const purchase = state.purchases.find((p) => p.id === d.purchase);
    purchase.arrivedOn = today;
    const regret = !item.life && random(state) < 0.2;
    if (regret) count(state, 'regrets');
    updateAttributes(state, { happiness: regret ? -4 : 9 });
    purchase.joy = regret ? -4 : 9;
    return `${item.name} chegou! ${regret ? 'Mas bateu um arrependimento...' : 'Valeu cada centavo.'}`;
  });
}

export function canReturn(state, itemId) {
  const p = state.purchases.findLast((x) => x.item === itemId && !x.returnedMonth);
  if (p && ['viagem', 'moto', 'carro', 'apartamento'].includes(itemId)) return null;
  return p?.arrivedOn !== undefined && absoluteDay(state.month, state.day) - p.arrivedOn <= RETURN_DAYS ? p : null;
}

export function returnItem(state, itemId) {
  const p = canReturn(state, itemId);
  if (!p) return { ok: false, reason: 'O prazo de devolução acabou.' };
  // Parcelas ainda não faturadas são canceladas; o que já virou fatura volta para a conta
  const open = state.card.charges.filter((c) => c.purchase === p.id).reduce((s, c) => s + c.cents, 0);
  state.card.charges = state.card.charges.filter((c) => c.purchase !== p.id);
  const refund = p.totalCents - open;
  if (refund) receive(state, refund, 'Estorno de devolução', 'estorno');
  state.items = state.items.filter((i) => i !== itemId);
  p.returnedMonth = state.month;
  updateAttributes(state, { happiness: -Math.max(0, p.joy) });
  return { ok: true, refundCents: p.totalCents };
}
