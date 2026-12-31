/** Economia: todo dinheiro é um inteiro em centavos e toda movimentação passa pelo extrato. */
import { absoluteDay, hasBoss } from './calendar.js';

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const formatMoney = (cents) => BRL.format(cents / 100);

function assertCents(cents) {
  if (!Number.isSafeInteger(cents) || cents < 0) throw new Error(`Valor em centavos inválido: ${cents}`);
}

function record(state, { desc, category, cents, method }) {
  state.ledger.push({ month: state.month, day: state.day, minute: state.minute, desc, category, cents, method, balance: state.moneyCents });
}

export function receive(state, cents, desc, category = 'renda') {
  assertCents(cents);
  if (!cents) return;
  state.moneyCents += cents;
  state.stats.incomeCents += cents;
  record(state, { desc, category, cents, method: 'conta' });
}

export const usedLimit = (state) =>
  state.card.charges.reduce((s, c) => s + c.cents, 0) + state.bills.filter((b) => b.kind === 'fatura' && !b.paid && b.id !== 'fatura-0').reduce((s, b) => s + b.baseCents, 0);
export const availableLimit = (state) => Math.max(0, state.card.limitCents - usedLimit(state));

/** Total de uma compra parcelada: sem juros até 3x, 2% por parcela extra depois disso. */
export const installmentTotal = (cents, n) => (n <= 3 ? cents : Math.round(cents * (1 + 0.02 * (n - 3))));

/** Diz se um pagamento é possível antes de qualquer mudança no estado. */
export function canPay(state, cents, method = 'auto') {
  assertCents(cents);
  if (method === 'debit') return state.moneyCents >= cents;
  if (method === 'credit') return availableLimit(state) >= cents;
  return state.moneyCents >= cents || availableLimit(state) >= cents;
}

function spendStats(state, cents, category) {
  state.stats.spentCents += cents;
  state.stats.byCategory[category] = (state.stats.byCategory[category] ?? 0) + cents;
  const since = state.day - 5;
  if (state.salaryMonths.includes(state.month) && since >= 0 && since < 3) state.stats.spentAfterSalaryCents += cents;
}

/**
 * Paga usando 'debit', 'credit' ou 'auto' (saldo primeiro, cartão depois).
 * `forced` é para imprevistos inevitáveis: o que faltar vira dívida, nunca saldo negativo.
 */
export function pay(state, cents, { desc, category, method = 'auto', installments = 1, forced = false }, config) {
  assertCents(cents);
  if (!cents) return { ok: true, method: 'nenhum' };
  let use = method;
  if (method === 'auto') use = state.moneyCents >= cents ? 'debit' : 'credit';
  if (use === 'debit' && state.moneyCents >= cents) {
    state.moneyCents -= cents;
    spendStats(state, cents, category);
    record(state, { desc, category, cents: -cents, method: 'débito' });
    return { ok: true, method: 'debit' };
  }
  if (use === 'credit') {
    const total = installmentTotal(cents, installments);
    if (availableLimit(state) >= total) {
      const first = state.day <= config.closingDay ? state.month : state.month + 1;
      const base = Math.floor(total / installments);
      for (let i = 0; i < installments; i++)
        state.card.charges.push({ desc: installments > 1 ? `${desc} (${i + 1}/${installments})` : desc, cents: i === 0 ? total - base * (installments - 1) : base, invoice: first + i });
      spendStats(state, total, category);
      record(state, { desc: installments > 1 ? `${desc} em ${installments}x` : desc, category, cents: -total, method: 'crédito' });
      if (availableLimit(state) === 0) state.card.everMaxed = true;
      return { ok: true, method: 'credit' };
    }
  }
  if (!forced) return { ok: false, reason: 'Saldo e limite insuficientes.' };
  const fromBalance = Math.min(state.moneyCents, cents);
  state.moneyCents -= fromBalance;
  const missing = cents - fromBalance;
  state.debts.push({ id: `divida-${state.month}-${state.day}-${state.debts.length}-${state.ledger.length}`, desc, cents: missing, dailyRate: 0.004 });
  spendStats(state, cents, category);
  record(state, { desc: `${desc} (${formatMoney(missing)} virou dívida)`, category, cents: -fromBalance, method: 'dívida' });
  return { ok: true, method: 'debt', debtCents: missing };
}

/** Partes do pagamento do mês: salário proporcional aos dias de casa, variáveis e auxílios. */
export function paycheck(state) {
  const { job } = state;
  const days = Math.min(30, absoluteDay(state.month, state.day) - job.startAbs);
  const share = Math.max(0, days) / 30;
  const extra = job.benefitsCut ? 0 : 1;
  return {
    share,
    salary: Math.round(job.salaryCents * share),
    comissao: job.benefits.comissao ? Math.round(job.salaryCents * share * 0.1 * (job.prod / 100)) * extra : 0,
    bonus: job.benefits.bonus && job.prod >= 75 ? Math.round(job.salaryCents * share * 0.06) * extra : 0,
    home: Math.round((job.benefits.home ?? 0) * share),
    va: Math.round((job.benefits.va ?? 0) * share), vr: Math.round((job.benefits.vr ?? 0) * share),
  };
}

/** Credita salário e benefícios no máximo uma vez por mês, mesmo que seja chamada de novo. */
export function creditSalary(state) {
  if (!hasBoss(state) || state.salaryMonths.includes(state.month)) return false;
  const p = paycheck(state);
  if (!p.share) return false;
  state.salaryMonths.push(state.month);
  receive(state, p.salary, p.share < 1 ? 'Salário proporcional' : 'Salário', 'salario');
  receive(state, p.comissao, 'Comissão', 'salario');
  receive(state, p.bonus, 'Bônus por desempenho', 'salario');
  receive(state, p.home, 'Auxílio home office', 'salario');
  state.wallets.va += p.va;
  state.wallets.vr += p.vr;
  return true;
}

/** Pagamentos que só existem uma vez por período (13º, lucros, férias). A chave impede repetição. */
export function creditOnce(state, key, cents, desc) {
  if (state.paidOnce.includes(key)) return false;
  state.paidOnce.push(key);
  receive(state, cents, desc, 'salario');
  return true;
}

/** Gasta do vale primeiro. Devolve quanto sobrou para pagar com dinheiro. */
export const walletShare = (state, wallet, cents) => (wallet ? Math.min(state.wallets[wallet] ?? 0, cents) : 0);

export function spendWallet(state, wallet, cents, desc) {
  assertCents(cents);
  if ((state.wallets[wallet] ?? 0) < cents) throw new Error('Saldo de vale insuficiente.');
  state.wallets[wallet] -= cents;
  state.ledger.push({ month: state.month, day: state.day, minute: state.minute, desc, category: 'beneficio', cents: -cents, method: wallet === 'va' ? 'vale-alimentação' : 'vale-refeição', balance: state.moneyCents });
}

/** Ajuda da família: uma vez por mês, só para quem está sem dinheiro. */
export function familyHelp(state, config) {
  if (state.market.helpMonth === state.month) return { ok: false, reason: 'A família já ajudou neste mês.' };
  if (state.moneyCents >= config.familyHelpBelowCents) return { ok: false, reason: `Só dá para pedir com menos de ${formatMoney(config.familyHelpBelowCents)} na conta.` };
  state.market.helpMonth = state.month;
  receive(state, config.familyHelpCents, 'Ajuda da família', 'extra');
  state.npcs.mae.affinity = Math.max(0, state.npcs.mae.affinity - 3);
  return { ok: true, cents: config.familyHelpCents };
}

/** Fecha a fatura do mês: as compras do período viram um boleto. */
export function closeInvoice(state, config) {
  const id = `fatura-${state.month}`;
  if (state.bills.some((b) => b.id === id)) return null;
  const charges = state.card.charges.filter((c) => c.invoice <= state.month);
  const cents = charges.reduce((s, c) => s + c.cents, 0);
  if (!cents) return null;
  state.card.charges = state.card.charges.filter((c) => c.invoice > state.month);
  const bill = { id, kind: 'fatura', name: 'Fatura do cartão', cents, baseCents: cents, month: state.month, day: config.invoiceDay, paid: false, late: false, charges };
  state.bills.push(bill);
  return bill;
}

/** Situação de um boleto hoje, com texto e ícone. É a mesma em todo aviso, lista e atalho. */
export function billStatus(state, bill) {
  if (bill.paid) return { id: 'paga', label: 'Quitada', icon: 'check', left: null };
  const left = absoluteDay(bill.month, bill.day) - absoluteDay(state.month, state.day);
  if (bill.late || left < 0) return { id: 'atrasada', label: 'Atrasada', icon: 'stress', left };
  if (left === 0) return { id: 'hoje', label: 'Vence hoje', icon: 'clock', left };
  if (left === 1) return { id: 'amanha', label: 'Vence amanhã', icon: 'calendar', left };
  return { id: 'aberta', label: `Vence dia ${bill.day}`, icon: 'calendar', left };
}

/** Boletos abertos, do vencimento mais antigo para o mais novo. É também a ordem do "Pagar tudo o que der". */
export const openBills = (state) => state.bills.filter((b) => !b.paid).sort((a, b) => absoluteDay(a.month, a.day) - absoluteDay(b.month, b.day));
/** O que pede atenção agora: atrasadas, as de hoje e as de amanhã, nessa ordem. */
export const urgentBills = (state) => openBills(state).filter((b) => billStatus(state, b).id !== 'aberta');

export function payBill(state, billId) {
  const bill = state.bills.find((b) => b.id === billId);
  if (!bill) return { ok: false, reason: 'Conta não encontrada.' };
  if (bill.paid) return { ok: false, reason: 'Essa conta já foi paga.' };
  if (state.moneyCents < bill.cents) return { ok: false, reason: 'Saldo insuficiente para essa conta.' };
  state.moneyCents -= bill.cents;
  bill.paid = true;
  // Compras no cartão já entraram nos gastos; da fatura, só a multa é gasto novo
  const isCard = bill.kind === 'fatura' && bill.id !== 'fatura-0';
  spendStats(state, isCard ? bill.cents - bill.baseCents : bill.cents, isCard ? 'juros' : bill.kind === 'aluguel' ? 'moradia' : 'contas');
  record(state, { desc: bill.name, category: 'contas', cents: -bill.cents, method: 'débito' });
  return { ok: true };
}

/** Roda no fim do dia: multa de 10% no primeiro atraso e 1% por dia depois. */
export function processOverdue(state) {
  const today = absoluteDay(state.month, state.day);
  const newlyLate = [];
  for (const bill of state.bills) {
    if (bill.paid || absoluteDay(bill.month, bill.day) > today) continue;
    if (!bill.late) {
      bill.late = true;
      bill.cents += Math.round(bill.baseCents * 0.1);
      state.stats.lateBills += 1;
      newlyLate.push(bill);
    } else if (bill.cents < bill.baseCents * 1.5) bill.cents += Math.round(bill.baseCents * 0.01);
  }
  // Juros têm fim: seis meses para a dívida e metade do valor para o boleto. Sem isso, uma partida longa viraria beco sem saída
  for (const debt of state.debts) if (state.month - Number(debt.id.split('-')[1]) < 6 || !/^\w+-\d+/.test(debt.id)) debt.cents += Math.round(debt.cents * debt.dailyRate);
  return newlyLate;
}

export const loanLimit = (state) => Math.round((state.stats.salaryCents * 0.5) / 5000) * 5000;

export function takeLoan(state, cents) {
  assertCents(cents);
  if (state.debts.some((d) => d.loan)) return { ok: false, reason: 'Você já tem um empréstimo aberto.' };
  if (!cents || cents > loanLimit(state)) return { ok: false, reason: 'Valor acima do limite do empréstimo.' };
  state.moneyCents += cents;
  record(state, { desc: 'Empréstimo contratado', category: 'emprestimo', cents, method: 'conta' });
  state.debts.push({ id: `emprestimo-${state.month}-${state.day}`, desc: 'Empréstimo do Banco do Sofrimento', cents: Math.round(cents * 1.15), dailyRate: 0.004, loan: true });
  spendStats(state, Math.round(cents * 0.15), 'juros');
  return { ok: true };
}

export function payDebt(state, id) {
  const index = state.debts.findIndex((d) => d.id === id);
  if (index < 0) return { ok: false, reason: 'Dívida não encontrada.' };
  const debt = state.debts[index];
  if (state.moneyCents < debt.cents) return { ok: false, reason: 'Saldo insuficiente para quitar.' };
  state.moneyCents -= debt.cents;
  record(state, { desc: `Quitação: ${debt.desc}`, category: 'dividas', cents: -debt.cents, method: 'débito' });
  state.debts.splice(index, 1);
  return { ok: true };
}

/** Move dinheiro entre a conta e a reserva. Não é ganho nem gasto. */
export function moveReserve(state, cents) {
  if (!Number.isSafeInteger(cents) || !cents) return { ok: false, reason: 'Valor inválido.' };
  if (cents > 0 && state.moneyCents < cents) return { ok: false, reason: 'Saldo insuficiente.' };
  if (cents < 0 && state.reserveCents < -cents) return { ok: false, reason: 'A reserva não tem esse valor.' };
  state.moneyCents -= cents;
  state.reserveCents += cents;
  record(state, { desc: cents > 0 ? 'Guardado na reserva' : 'Resgate da reserva', category: 'reserva', cents: -cents, method: 'conta' });
  return { ok: true };
}

/** O que já está comprometido neste mês: contas abertas e compras da próxima fatura. */
export function committedThisMonth(state) {
  const bills = state.bills.filter((b) => !b.paid).reduce((s, b) => s + b.cents, 0);
  const invoiceClosed = state.bills.some((b) => b.id === `fatura-${state.month}`);
  const card = invoiceClosed ? 0 : state.card.charges.filter((c) => c.invoice <= state.month).reduce((s, c) => s + c.cents, 0);
  return bills + card;
}

/** Patrimônio: o que você tem menos tudo o que deve, inclusive parcelas futuras. */
export const netWorth = (state) =>
  state.moneyCents + state.reserveCents + (state.vida ? state.vida.invest.cdb + state.vida.invest.acoes : 0)
  - state.bills.filter((b) => !b.paid).reduce((s, b) => s + b.cents, 0)
  - state.debts.reduce((s, d) => s + d.cents, 0)
  - state.card.charges.reduce((s, c) => s + c.cents, 0);
