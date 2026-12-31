/**
 * Dinheiro de longo prazo: assinaturas, investimentos fictícios, financiamentos e bens. Tudo em centavos inteiros.
 * Assinatura e parcela viram um boleto comum por mês, então atraso, multa e débito automático seguem as regras de sempre.
 */
import { absoluteDay, hasBoss } from './calendar.js';
import { netWorth, openBills, payBill, receive } from './economy.js';
import { random } from './rng.js';
import { knows } from './study.js';

const fail = (reason) => ({ ok: false, reason });
const round = (n) => Math.round(n / 100) * 100;

export const SUBS = [
  { id: 'filmes', name: 'Filmaria', cents: 2990, text: 'Série e filme em casa rendem mais. A senha não é para emprestar. (Vão pedir.)' },
  { id: 'musica', name: 'Ouvidoria', cents: 1990, text: 'Música sem propaganda: 1 a menos de estresse por dia.' },
  { id: 'jogos', name: 'Joga Tudo', cents: 3990, text: 'Videogame rende mais felicidade.' },
  { id: 'mercado', name: 'Clube do Mercado', cents: 2490, text: 'Cada compra no mercado rende uma porção a mais.' },
];
export const FUNDS = {
  cdb: { name: 'CDB do Sofrimento', text: 'Rende 0,9% ao mês. Chato e confiável, como feijão.', rate: [0.009, 0.009] },
  acoes: { name: 'Ações da Bolsa', text: 'De -8% a +11% por mês. Você vai conferir seis vezes por dia.', rate: [-0.08, 0.11] },
};
/** A reserva rende como poupança. */
const SAVINGS = 0.005;

/** Virada do mês: rendimentos, assinaturas e parcelas. Roda uma vez, dentro de nextMonth. */
export function monthlyWealth(s) {
  const { vida } = s, notes = [];
  const savings = Math.floor(s.reserveCents * SAVINGS);
  if (savings) { s.reserveCents += savings; vida.earned += savings; notes.push(['poupanca', savings]); }
  for (const [id, fund] of Object.entries(FUNDS)) {
    if (!vida.invest[id]) continue;
    const [a, b] = fund.rate, gain = Math.round(vida.invest[id] * (a === b ? a : a + random(s) * (b - a)));
    vida.invest[id] = Math.max(0, vida.invest[id] + gain); vida.earned += gain; notes.push([id, gain]);
  }
  vida.yields = Object.fromEntries(notes);
  const add = (id, kind, name, cents, day) => s.bills.push({ id, kind, name, cents, baseCents: cents, month: s.month, day, paid: false, late: false });
  const subs = SUBS.filter((x) => vida.subs.includes(x.id));
  if (subs.length) add(`assinaturas-${s.month}`, 'assinaturas', `Assinaturas (${subs.length})`, subs.reduce((t, x) => t + x.cents, 0), 14);
  for (const loan of vida.loans) { loan.left -= 1; add(`parcela-${loan.item}-${s.month}`, 'parcela', `${loan.name}: parcela ${loan.months - loan.left} de ${loan.months}`, loan.cents, 8); }
  vida.loans = vida.loans.filter((l) => l.left > 0);
  for (const pet of vida.pets) add(`pet-${pet.id}-${s.month}`, 'pet', `Ração e cuidados: ${pet.name}`, pet.id === 'cachorro' ? 14000 : 9000, 16);
}

export function toggleSub(s, id) {
  if (!SUBS.some((x) => x.id === id)) return fail('Assinatura desconhecida.');
  const on = s.vida.subs.includes(id);
  s.vida.subs = on ? s.vida.subs.filter((x) => x !== id) : [...s.vida.subs, id];
  return { ok: true, on: !on };
}

/** Aplica ou resgata. Investir não é gasto: o dinheiro só muda de lugar. */
export function moveFund(s, id, cents) {
  if (!Object.hasOwn(FUNDS, id) || !Number.isSafeInteger(cents) || !cents) return fail('Valor inválido.');
  if (id === 'acoes' && cents > 0 && !knows(s, 'financas')) return fail('Faça o curso de finanças antes. Bolsa sem aula é susto.');
  if (cents > 0 && s.moneyCents < cents) return fail('Saldo insuficiente.');
  if (cents < 0 && s.vida.invest[id] < -cents) return fail('Você não tem esse valor aplicado.');
  s.moneyCents -= cents;
  s.vida.invest[id] += cents;
  s.ledger.push({ month: s.month, day: s.day, minute: s.minute, desc: `${cents > 0 ? 'Aplicação' : 'Resgate'}: ${FUNDS[id].name}`, category: 'reserva', cents: -cents, method: 'conta', balance: s.moneyCents });
  return { ok: true };
}

/** Parcela de um financiamento, com juros simples embutidos. Prévia e contrato usam a mesma conta. */
export function financeOf(priceCents, { down, months, rate }) {
  const entry = round(priceCents * down), rest = priceCents - entry;
  return { entry, months, cents: round((rest * (1 + rate * months)) / months), total: entry + round((rest * (1 + rate * months)) / months) * months };
}
/** Renda com que dá para contar, usada para aprovar crédito e aluguel: o salário, ou o pior dos últimos três meses de quem vive por conta própria. Bico e rescisão não contam. */
export const steadyIncome = (s) => { if (hasBoss(s) && s.job.salaryCents > 0) return s.job.salaryCents; const last = s.months.slice(-3); return last.length ? Math.min(...last.map((m) => m.incomeCents)) : s.stats.incomeCents; };
export function financeBlock(s, plan) {
  if (s.vida.loans.filter((l) => l.item !== DEAL.item).length >= 3) return 'Três financiamentos é o limite. Do banco e da sanidade.';
  if (openBills(s).some((b) => b.late)) return 'O banco não aprova com conta atrasada.';
  if (steadyIncome(s) < plan.cents * 3) return 'A parcela precisa caber em um terço da sua renda.';
  if (s.moneyCents < plan.entry) return 'Falta dinheiro para a entrada.';
  return '';
}
export const addLoan = (s, item, name, plan) => { s.vida.loans.push({ item, name, cents: plan.cents, months: plan.months, left: plan.months, from: absoluteDay(s.month, s.day) }); };
/** Quanto ainda falta pagar de um bem. */
export const owedOn = (s, item) => s.vida.loans.filter((l) => l.item === item).reduce((t, l) => t + l.left * l.cents, 0) + s.bills.filter((b) => !b.paid && b.kind === 'parcela' && b.id.startsWith(`parcela-${item}-`)).reduce((t, b) => t + b.cents, 0);
export const lateOn = (s, item) => s.bills.filter((b) => !b.paid && b.late && b.id.startsWith(`parcela-${item}-`)).length;
/** Encerra o financiamento de um bem que foi vendido, devolvido ou tomado. */
export function dropLoan(s, item) {
  s.vida.loans = s.vida.loans.filter((l) => l.item !== item);
  s.bills = s.bills.filter((b) => b.paid || !b.id.startsWith(`parcela-${item}-`));
}

/**
 * Acordo de dívidas: a saída para quem afundou. Junta dívidas, boletos atrasados e o que faltava do acordo anterior em parcelas sem juros,
 * com 20% de desconto. Existe para nenhuma partida longa virar beco sem saída, e só pode ser feito de 90 em 90 dias.
 */
export const DEAL = { item: 'acordo', min: 40000, off: 0.2, gap: 90 };
export function dealOf(s) {
  const late = s.bills.filter((b) => !b.paid && b.late), old = s.vida.loans.filter((l) => l.item === DEAL.item);
  const total = s.debts.reduce((t, d) => t + d.cents, 0) + late.reduce((t, b) => t + b.cents, 0) + old.reduce((t, l) => t + l.left * l.cents, 0);
  const months = total < 300000 ? 10 : total < 1000000 ? 24 : 48;
  const wait = s.vida.dealOn ? DEAL.gap - (absoluteDay(s.month, s.day) - s.vida.dealOn) : 0;
  const reason = !s.vida.on ? 'O banco só negocia depois do primeiro mês.' : !s.debts.length && !late.length ? 'Você não tem dívida nem boleto atrasado.' : s.moneyCents + s.reserveCents + s.vida.invest.cdb >= total ? 'Você tem dinheiro para pagar tudo. O banco conferiu.' : total < DEAL.min ? 'O valor é baixo demais para um acordo. Pague direto.' : wait > 0 ? `Novo acordo só em ${wait} dia${wait > 1 ? 's' : ''}.` : '';
  return { total, months, cents: round((total * (1 - DEAL.off)) / months), reason };
}
export function renegotiate(s) {
  const { months, cents, reason } = dealOf(s);
  if (reason) return fail(reason);
  s.debts = [];
  s.bills = s.bills.filter((b) => b.paid || !b.late);
  s.vida.loans = s.vida.loans.filter((l) => l.item !== DEAL.item);
  addLoan(s, DEAL.item, 'Acordo de dívidas', { cents, months });
  s.vida.dealOn = absoluteDay(s.month, s.day);
  return { ok: true, months, cents };
}

/**
 * Conta com mais de 60 dias de atraso, em quem tem saldo, vira bloqueio: o valor sai sozinho. Sempre sobram R$ 300 na conta,
 * para a cobrança nunca deixar ninguém sem comer. Sem isso, não pagar era o melhor investimento do jogo.
 */
export const SEIZE = { days: 60, keep: 30000 };
export function seize(s) {
  const now = absoluteDay(s.month, s.day), out = [];
  for (const b of s.bills.filter((x) => !x.paid && x.late && now - absoluteDay(x.month, x.day) > SEIZE.days).sort((x, y) => absoluteDay(x.month, x.day) - absoluteDay(y.month, y.day)))
    if (s.moneyCents - b.cents >= SEIZE.keep && payBill(s, b.id).ok) out.push(b.name);
  return out;
}

/** Quanto vale o que você tem: metade do preço das coisas grandes e o imóvel inteiro. */
export function assetsOf(s, data) {
  const things = data.items.filter((i) => i.life && s.items.includes(i.id) && i.id !== 'viagem').reduce((t, i) => t + Math.round(i.priceCents * 0.6), 0);
  const home = data.config.housing[s.housing].buy?.priceCents ?? 0;
  return things + home;
}
/** Patrimônio total: dinheiro, investimentos e bens, menos tudo o que falta pagar. */
export const patrimonyOf = (s, data) => netWorth(s) + assetsOf(s, data) - s.vida.loans.reduce((t, l) => t + l.left * l.cents, 0);

/** Vende um bem grande e quita o que faltava dele. */
export function sellItem(s, data, id) {
  const item = data.items.find((i) => i.id === id);
  if (!item?.life || !['moto', 'carro'].includes(id) || !s.items.includes(id)) return fail('Isso não dá para vender.');
  const price = Math.round(item.priceCents * 0.6), owed = owedOn(s, id), net = price - owed;
  if (net < 0 && s.moneyCents < -net) return fail('A venda não cobre o que falta pagar, e o saldo também não.');
  dropLoan(s, id);
  s.items = s.items.filter((i) => i !== id);
  if (net >= 0) receive(s, net, `Venda: ${item.name}`, 'extra'); else { s.moneyCents += net; s.ledger.push({ month: s.month, day: s.day, minute: s.minute, desc: `Quitação na venda: ${item.name}`, category: 'dividas', cents: net, method: 'débito', balance: s.moneyCents }); }
  return { ok: true, cents: net };
}
