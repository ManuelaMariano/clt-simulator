/** Moradia: onde dá para morar, quanto custa mudar e o que muda. As condições de cada casa ficam em `housing`, em data/config.json. */
import { formatMoney, openBills, pay } from './economy.js';
import { addLoan, dropLoan, financeBlock, financeOf, lateOn, owedOn, steadyIncome } from './wealth.js';
import { billsAt, updateAttributes } from './gameState.js';
import { addNpcHistory } from './effects.js';

const fail = (reason) => ({ ok: false, reason });
export const HOMES = ['pais', 'dividir', 'sozinho', 'casa', 'apartamento', 'casa_propria'];

/** Preço de mudar para uma casa: caução e frete no aluguel, entrada e parcelas na compra. */
export function moveCost(s, data, id) {
  const home = data.config.housing[id];
  if (home.buy) { const plan = financeOf(home.buy.priceCents, home.buy); return { plan, cents: plan.entry, monthly: plan.cents }; }
  return { plan: null, cents: home.moveCents ?? 0, monthly: billsAt(s, data, id).rent };
}
export function moveBlock(s, data, id) {
  if (!HOMES.includes(id)) return 'Moradia desconhecida.';
  if (!s.vida.on) return 'Mudar de casa é assunto para depois do primeiro mês.';
  if (s.housing === id) return 'Você já mora aqui.';
  if (s.shift || s.pending.length || s.finished) return 'Agora não dá.';
  if (s.vida.movedMonth === s.month) return 'Uma mudança por mês. As caixas pedem respeito.';
  const { plan, cents, monthly } = moveCost(s, data, id);
  if (id === 'pais') return '';
  if (openBills(s).some((b) => b.kind === 'aluguel' && b.late)) return 'Primeiro, o aluguel atrasado.';
  const loans = s.vida.loans.reduce((t, l) => t + l.cents, 0);
  if (plan) return financeBlock(s, plan) || (steadyIncome(s) < billsAt(s, data, id).total + plan.cents + loans ? 'Com a parcela e as contas dessa casa, o mês não fecha.' : '');
  if (steadyIncome(s) < monthly * 2) return `A imobiliária pede renda de ${formatMoney(monthly * 2)}, duas vezes o aluguel.`;
  if (steadyIncome(s) < billsAt(s, data, id).total * 1.1 + loans) return 'As contas dessa casa passam da sua renda.';
  return s.moneyCents < cents ? 'Falta dinheiro para a caução e o frete.' : '';
}
export function moveTo(s, data, id) {
  const reason = moveBlock(s, data, id);
  if (reason) return fail(reason);
  const { plan, cents } = moveCost(s, data, id), home = data.config.housing[id], old = s.housing;
  if (cents) { const res = pay(s, cents, { desc: plan ? `Entrada: ${home.name}` : `Mudança: ${home.name}`, category: 'moradia', method: 'debit' }, data.config); if (!res.ok) return res; }
  // Quem sai de um imóvel financiado devolve as chaves e recebe metade do que já pagou
  if (data.config.housing[old].buy) sellHome(s, data, old);
  if (plan) addLoan(s, id, home.name, plan);
  s.housing = id;
  s.place = 'quarto';
  s.vida.movedMonth = s.month;
  s.life.moves = (s.life.moves ?? 0) + 1;
  updateAttributes(s, id === 'pais' ? { stress: -6, happiness: -4 } : { stress: 6, happiness: plan ? 20 : 12, energy: -12 });
  addNpcHistory(s, 'mae', id === 'pais' ? 4 : old === 'pais' ? -2 : 0, id === 'pais' ? 'Você voltou para casa' : 'Você se mudou');
  return { ok: true, home: home.name, bought: !!plan, old };
}
function sellHome(s, data, id) {
  const { priceCents } = data.config.housing[id].buy, owed = owedOn(s, id);
  dropLoan(s, id);
  const back = Math.max(0, Math.round((priceCents * 1.02 - owed) * 0.9));
  if (back) { s.moneyCents += back; s.ledger.push({ month: s.month, day: s.day, minute: s.minute, desc: 'Venda do imóvel', category: 'moradia', cents: back, method: 'conta', balance: s.moneyCents }); }
}

/** Três parcelas atrasadas: o banco toma o bem. Devolve o que foi levado. */
export function repossess(s, data) {
  const taken = [];
  for (const { item, name } of [...s.vida.loans]) {
    if (item === 'acordo' || lateOn(s, item) < 3) continue;
    dropLoan(s, item);
    if (item === s.housing) { s.housing = 'pais'; s.place = 'quarto'; s.vida.movedMonth = s.month; } else s.items = s.items.filter((i) => i !== item);
    taken.push(name);
  }
  return taken;
}
