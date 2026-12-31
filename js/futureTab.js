/** Aba Futuro do banco: patrimônio, investimentos, financiamentos, assinaturas e o acordo de dívidas. As regras ficam em wealth.js. */
import { el } from './dom.js';
import { formatMoney, netWorth } from './economy.js';
import { DEAL, FUNDS, SUBS, assetsOf, dealOf, patrimonyOf } from './wealth.js';
import { knows } from './study.js';

const STEP = 10000;
export function renderFuture(ph) {
  const { s, ui, data } = ph, g = ui.game, deal = dealOf(s);
  const line = (a, b) => el('small', {}, `${a}: ${formatMoney(b)}`);
  return [
    el('div', { class: 'balance' }, el('small', {}, 'Patrimônio'), el('b', { class: patrimonyOf(s, data) < 0 ? 'neg' : '' }, formatMoney(patrimonyOf(s, data))), line('Dinheiro, reserva e investimentos, menos as contas', netWorth(s)), line('Bens', assetsOf(s, data)), line('Falta pagar de parcelas', s.vida.loans.reduce((t, l) => t + l.left * l.cents, 0))),
    deal.total ? el('div', { class: 'offer', data: { deal: '1' } }, el('strong', {}, 'Acordo de dívidas'), el('span', {}, `Junta ${formatMoney(deal.total)} de dívida e boleto atrasado em ${deal.months} parcelas de ${formatMoney(deal.cents)}, sem juros e com 20% de desconto.`),
      ph.act('Fechar acordo', () => g.life('deal'), { ok: !deal.reason, reason: deal.reason, cls: 'wide', confirm: `Trocar tudo o que você deve por ${deal.months} parcelas de ${formatMoney(deal.cents)}? Um novo acordo só em ${DEAL.gap} dias.`, showText: true, sfx: 'money' })) : null,
    el('h3', {}, 'Investimentos'), Object.entries(FUNDS).map(([id, f]) => { const have = s.vida.invest[id], locked = id === 'acoes' && !knows(s, 'financas');
      return el('div', { class: 'block', data: { fund: id } }, el('strong', {}, `${f.name}: ${formatMoney(have)}`), el('span', {}, f.text), el('div', { class: 'pair' }, ph.act('+ R$\u00a0100', () => g.life('fund', id, STEP), { ok: !locked && s.moneyCents >= STEP, quiet: true }), ph.act('+ R$\u00a01.000', () => g.life('fund', id, STEP * 10), { ok: !locked && s.moneyCents >= STEP * 10, quiet: true }), ph.act('Resgatar', () => g.life('fund', id, -have), { ok: have > 0, quiet: true, confirm: `Resgatar ${formatMoney(have)}?` })), locked ? el('small', { class: 'muted' }, 'Pede o curso de finanças, em Minha Vida.') : null); }),
    el('p', { class: 'muted' }, `A reserva rende 0,5% ao mês. Seus rendimentos até hoje: ${formatMoney(s.vida.earned)}. São investimentos de mentira, com nomes inventados.`),
    s.vida.loans.length ? [el('h3', {}, 'Parcelas'), s.vida.loans.map((l) => ph.row(l.name, `Faltam ${l.left} de ${l.months}`, el('b', {}, formatMoney(l.cents))))] : null,
    el('h3', {}, 'Assinaturas'), SUBS.map((x) => ph.row(`${x.name}, ${formatMoney(x.cents)} por mês`, x.text, el('div', { data: { sub: x.id } }, ph.act(s.vida.subs.includes(x.id) ? 'Cancelar' : 'Assinar', () => g.life('sub', x.id), { showText: true, cls: s.vida.subs.includes(x.id) ? 'small ghost' : 'small' })))),
  ];
}
