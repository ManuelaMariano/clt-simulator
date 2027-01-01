/** O celular do jogador e seus onze aplicativos. */
import { reveal } from './pager.js';
import { GROUPS as WHO, groupOf, relationOf } from './who.js';
import { avatar, el, button, effectChips } from './dom.js';
import { icon } from './art.js';
import { CLASS_START, agendaOf, clockOf, WEEKDAYS, weekdayOf, examOn, examsOf } from './calendar.js';
import { inviteOf, inviteTitle, whenText } from './invites.js';
import * as eco from './economy.js';
import { durationText, hhmm } from './time.js';
import { POSTS } from './gameEngine.js';
import { expectedGrade } from './gameState.js';
import { marketBadge, renderTrampoJa } from './trampoja.js';
import { OBJECTIVES } from './objectives.js';
import { canReturn, priceOf } from './inventory.js';
import { bondOf, loveChance, mood } from './relationships.js';
import { resolveEffects } from './effects.js';
import { namesOf } from './people.js';
import { aboutBlock, editPerson, familySheet } from './peopleEditor.js';
import { renderLife } from './lifeApp.js';
import { renderFeed } from './feedApp.js';
import { renderFuture } from './futureTab.js';
import { financeReason, planFor } from './lifeActions.js';
import { lifeHints } from './today.js';
import { festivalsIn } from './seasons.js';
import { monthName } from './yearbook.js';

export const APPS = [
  ['banco', 'Banco do Sofrimento'], ['zap', 'ZapZap'], ['fome', 'FomeJá'], ['loja', 'Carrinho Cheio'], ['trampos', 'TrampoJá'],
  ['calendario', 'Calendário'], ['academia', 'Academia'], ['faculdade', 'Faculdade'], ['socialapp', 'Espia'], ['calculadora', 'Calculadora'], ['vida', 'Minha Vida'],
];
/** Dica curta da primeira visita a cada aplicativo. Banco e ZapZap são ensinados no tutorial; aqui é o reforço para quem pulou. */
export const APP_TIPS = {
  banco: 'Seus boletos ficam em Conta, na parte de Contas. Toque em Pagar antes do vencimento e confira no Extrato.',
  zap: 'Convites chegam aqui e esperam a sua resposta. Para chamar alguém, não precisa esperar mensagem: vá até Contatos, escolha a pessoa e toque em Chamar para sair.',
  fome: 'Peça comida quando a fome não espera. Leva 45 minutos e sai mais caro que cozinhar.',
  loja: 'Compre no débito ou parcele no cartão. Tudo chega em até 3 dias, e várias coisas dão bônus.',
  trampos: 'Vagas, entrevistas, propostas e bicos moram aqui. As respostas demoram alguns dias.',
  calendario: 'Toque em um dia para ver contas, provas e trabalho. As cores estão na legenda.',
  academia: 'Com o plano ativo, treinar melhora saúde e humor. A mensalidade entra nas contas.',
  faculdade: 'Veja as datas das avaliações e quanto você tiraria hoje. A média é 6.',
  socialapp: 'O Espia é a rede do bairro. Uma publicação por dia, que rende vida social, humor ou vergonha.',
  vida: 'Aqui fica o que dura mais de um dia: seu jeito, suas escolhas em aberto e a linha do tempo. Depois do primeiro mês, também sonhos, moradia e viagens.',
  calculadora: 'Some sem medo. O botão de baixo traz a sobra do mês, já com as contas descontadas.',
};
const { formatMoney } = eco;
const GROUPS = { grupo: 'Grupo dos desempregados Premium', vizinhos: 'Condomínio (oficial)', numero: 'Número desconhecido' };

export class Phone {
  constructor(ui) { this.ui = ui; this.app = null; this.view = null; this.calc = { a: '', op: '', b: '' }; }

  get s() { return this.ui.game.state; }
  get data() { return this.ui.data; }
  open(app, view = null) {
    this.app = APPS.some((a) => a[0] === app) ? app : null; this.view = view; this.focusBill = null;
    this.ui.sound.play('phone');
    if (app === 'banco' && !this.s.help.bank) this.ui.game.noteHelp({ bank: true });
    this.ui.renderPhone(true);
  }

  /** Vai direto ao boleto, inclusive de outro mês. Se ele já foi pago, mostra o comprovante no extrato. */
  openBill(id) {
    const bill = this.s.bills.find((b) => b.id === id);
    const paid = !bill || bill.paid;
    this.open('banco', paid ? 'extrato' : null);
    if (paid) { this.ui.toast(bill ? `${bill.name}: já está quitada.` : 'Essa conta já foi quitada.'); return; }
    this.focusBill = id;
    this.ui.renderPhone();
    const row = this.ui.phoneBox.querySelector(`[data-bill="${CSS.escape(id)}"]`);
    reveal(row);
    row?.scrollIntoView({ block: 'center', behavior: 'auto' });
    row?.querySelector('button')?.focus({ preventScroll: true });
  }

  badge(id) {
    const { s } = this;
    if (id === 'zap') return s.chat.inbox.length + s.invites.inbox.length;
    if (id === 'banco') return eco.urgentBills(s).length;
    if (id === 'trampos') return marketBadge(s);
    if (id === 'vida') return lifeHints(s, this.data).filter((h) => ['boato', 'acordo'].includes(h.id) || h.id.startsWith('niver-')).length;
    if (id === 'faculdade' && s.study.active) return examOn(s, this.data) || examOn(s, this.data, s.day + 1) ? 1 : 0;
    return 0;
  }

  render() {
    const { s } = this;
    const { time, weekday, day } = clockOf(s);
    const status = el('div', { class: 'phone-status' }, el('span', { class: 'phone-clock' }, time), el('span', {}, `${weekday.slice(0, 3).toLowerCase()}, dia ${day}`));
    const body = this.app ? this[this.app]() : this.home();
    const title = this.app ? APPS.find((a) => a[0] === this.app)[1] : null;
    return [status, title ? el('header', { class: 'app-bar' }, el('button', { type: 'button', class: 'back', 'aria-label': 'Voltar', onClick: () => { if (this.view) this.open(this.app); else this.open(null); } }, '‹'), icon(this.app, 20), el('h2', {}, title)) : null,
      el('div', { class: `phone-body ${this.app ?? 'home'}`, tabIndex: -1 }, this.firstTip(), body),
      el('button', { type: 'button', class: 'home-btn', 'aria-label': 'Tela inicial do celular', onClick: () => this.open(null) })];
  }

  firstTip() {
    if (!this.app || this.view || this.s.help.apps.includes(this.app)) return null;
    const { app } = this;
    return el('div', { class: 'app-tip' }, icon('star', 18), el('p', {}, APP_TIPS[app]), button('Entendi', () => { this.ui.game.noteHelp({ app }); this.ui.renderPhone(); }, { cls: 'small' }));
  }

  notification(n) {
    const { s } = this;
    const bill = n.bill && this.s.bills.find((b) => b.id === n.bill);
    const done = n.bill && (!bill || bill.paid);
    const kind = done ? 'paga' : bill ? eco.billStatus(this.s, bill).id : '';
    return el('li', {}, el('button', { type: 'button', class: kind, onClick: () => (n.bill ? this.openBill(n.bill) : this.open(n.app, n.invite && s.invites.inbox.some((i) => i.id === n.invite) ? { invite: n.invite } : null)) }, icon(done ? 'check' : n.app, 18), el('span', {}, done ? `Quitada: ${bill?.name ?? n.text.split(': ').at(-1)}` : this.ui.game.say(n.text))));
  }

  home() {
    const { s } = this;
    const notes = s.notifications.length ? el('ul', { class: 'notifs' }, s.notifications.slice(0, 5).map((n) => this.notification(n))) : el('p', { class: 'muted center' }, 'Nenhuma notificação. Que paz.');
    const apps = el('div', { class: 'app-grid' }, APPS.map(([id, name]) => {
        const n = this.badge(id);
        return el('button', { type: 'button', class: 'app', data: { app: id }, onClick: () => this.open(id), 'aria-label': n ? `${name}, ${n} aviso(s)` : name }, icon(id, 40), el('span', {}, name), n ? el('b', { class: 'badge' }, n) : null);
    }));
    // Em tela pequena, os aplicativos vêm antes dos avisos para caberem na primeira página
    return this.ui.small ? [apps, notes] : [notes, apps];
  }

  row(title, sub, right) { return el('div', { class: 'row' }, el('div', { class: 'grow' }, el('strong', {}, title), sub ? el('small', {}, sub) : null), right); }
  act(label, fn, { ok = true, reason = '', cls = 'small', ...o } = {}) { return el('div', { class: 'act' }, button(label, () => this.ui.run(fn, o), { cls, disabled: !ok }), !ok && reason ? el('small', { class: 'muted' }, reason) : null); }

  // ---------- Banco
  banco() {
    const { s, ui } = this;
    const g = ui.game;
    const tabs = [['conta', 'Conta'], ['cartao', 'Cartão'], ['extrato', 'Extrato'], ...(s.vida.on ? [['futuro', 'Futuro']] : [])];
    const tab = this.view ?? 'conta';
    const nav = el('div', { class: 'tabs', role: 'tablist' }, tabs.map(([id, t]) => el('button', { type: 'button', role: 'tab', data: { tab: id }, 'aria-selected': String(tab === id), onClick: () => { this.view = id === 'conta' ? null : id; ui.renderPhone(); } }, t)));
    if (tab === 'futuro' && s.vida.on) return [nav, renderFuture(this)];
    if (tab === 'extrato') return [nav, s.ledger.length ? el('ul', { class: 'ledger' }, s.ledger.slice(-60).reverse().map((l) => el('li', {}, el('div', { class: 'grow' }, el('strong', {}, g.say(l.desc)), el('small', {}, `Dia ${l.day}${l.month > 1 ? ` · ${monthName(l.month)}` : ''} · ${l.method}`)), el('b', { class: l.cents < 0 ? 'neg' : 'pos' }, formatMoney(l.cents))))) : el('p', { class: 'muted center' }, 'Nada por aqui ainda. Aproveite.')];
    if (tab === 'cartao') {
      const used = eco.usedLimit(s);
      const current = s.card.charges.filter((c) => c.invoice <= s.month);
      const future = s.card.charges.filter((c) => c.invoice > s.month);
      const sum = (a) => a.reduce((t, c) => t + c.cents, 0);
      return [nav, el('div', { class: 'card-art' }, el('span', {}, 'SOFRIMENTO GOLD'), el('b', {}, formatMoney(eco.availableLimit(s))), el('small', {}, `disponível de ${formatMoney(s.card.limitCents)}`), el('div', { class: 'meter' }, el('i', { style: `width:${Math.min(100, (used / s.card.limitCents) * 100)}%` }))),
        this.row('Fatura aberta', s.day <= this.data.config.closingDay ? 'Fecha no dia 20 e vence no dia 25' : 'Já fechada neste mês', el('b', {}, formatMoney(sum(current)))),
        current.map((c) => this.row(c.desc, '', el('span', {}, formatMoney(c.cents)))),
        this.row('Parcelas futuras', `${future.length} cobrança(s) nos próximos meses`, el('b', {}, formatMoney(sum(future)))),
        this.explain('Saldo, limite, fechamento e vencimento', [
          'Saldo é o dinheiro que é seu, na conta. Limite é o que o cartão deixa você gastar antes de pagar.',
          `Fechamento, dia ${this.data.config.closingDay}: a fatura soma o que foi gasto até ali. Depois disso, a compra vai para o mês seguinte.`,
          'Vencimento, dia 25: a fatura vira um boleto em Conta, na parte de Contas. Pagar libera o limite de novo.',
        ])];
    }
    const open = eco.openBills(s);
    const committed = eco.committedThisMonth(s);
    const limit = eco.loanLimit(s);
    return [nav,
      el('div', { class: 'balance' }, el('small', {}, 'Saldo em conta'), el('b', {}, formatMoney(s.moneyCents)), el('small', {}, `Contas do mês em aberto: ${formatMoney(committed)}`), el('small', { class: s.moneyCents - committed < 0 ? 'neg' : 'pos' }, `Sobra depois delas: ${formatMoney(s.moneyCents - committed)}`)),
      s.job.benefits.va || s.job.benefits.vr || s.wallets.va || s.wallets.vr ? [el('h3', {}, 'Vales'), this.row('Vale-alimentação', 'Só no supermercado', el('b', {}, formatMoney(s.wallets.va))), this.row('Vale-refeição', 'Almoço do trabalho, delivery e pastel', el('b', {}, formatMoney(s.wallets.vr)))] : null,
      s.moneyCents < this.data.config.familyHelpBelowCents ? this.act(`Pedir ajuda à família (${formatMoney(this.data.config.familyHelpCents)})`, () => g.familyHelp(), { ok: s.market.helpMonth !== s.month, reason: 'Eles já ajudaram neste mês.', cls: 'small wide', sfx: 'money', done: '"Toma, meu amor. Não precisa devolver."' }) : null,
      el('h3', {}, 'Contas'),
      open.length ? open.map((b) => this.billRow(b)) : el('p', { class: 'muted' }, 'Tudo pago. Emoldure este momento.'),
      el('div', { class: 'bill-tools' },
        open.length > 1 ? this.act('Pagar tudo o que der', () => g.payAllDue(), { sfx: 'money', quiet: true, cls: 'small wide', then: (res) => ui.toast(res.left ? `${res.count} conta(s) paga(s). ${res.left} ficou na lista por falta de saldo.` : 'Tudo pago. Emoldure este momento.') }) : null,
        el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: s.autoPay, onChange: (e) => ui.run(() => g.set('autoPay', e.target.checked), { quiet: true }) }), 'Débito automático no vencimento'),
        this.explain('Como funcionam esses botões', [
          '"Pagar tudo o que der" paga na ordem do vencimento, da mais antiga para a mais nova. Se o saldo não cobre uma conta, ela fica na lista e o banco tenta a próxima.',
          'O débito automático tenta pagar no fim do dia do vencimento, e só com o saldo da conta. Se faltar, ele avisa e tenta de novo a cada noite.',
          'Conta vencida ganha 10% de multa, mais 1% por dia, e pesa no estresse.',
        ])),
      s.debts.length ? [el('h3', {}, 'Dívidas'), s.debts.map((d) => this.row(d.desc, `${formatMoney(d.cents)} · juros de 0,4% ao dia`, this.act('Quitar', () => g.payDebt(d.id), { ok: s.moneyCents >= d.cents, sfx: 'money', done: 'Dívida quitada!' })))] : null,
      el('h3', {}, 'Reserva financeira'),
      this.row(formatMoney(s.reserveCents), 'Guardada longe da tentação', el('div', { class: 'pair' }, this.act('+ R$ 50', () => g.reserve(5000), { ok: s.moneyCents >= 5000 }), this.act('- R$ 50', () => g.reserve(-5000), { ok: s.reserveCents >= 5000 }))),
      el('h3', {}, 'Empréstimo'),
      this.row(`Até ${formatMoney(limit)}`, 'Você paga 15% a mais, e ainda correm juros por dia.', this.act('Pedir', () => g.loan(limit), { ok: limit > 0 && !s.debts.some((d) => d.loan), confirm: `Pegar ${formatMoney(limit)} e dever ${formatMoney(Math.round(limit * 1.15))}?`, sfx: 'money', done: 'Dinheiro na conta. E o boleto também.' })),
    ];
  }

  explain(title, lines) { return el('details', { class: 'explain' }, el('summary', {}, title), lines.map((l) => el('p', {}, l))); }

  billRow(b) {
    const { s, ui } = this;
    const st = eco.billStatus(s, b);
    const ok = s.moneyCents >= b.cents;
    const when = `dia ${b.day}${b.month !== s.month ? ` de ${monthName(b.month).toLowerCase()}` : ''}`;
    return el('div', { class: `row bill ${st.id} ${this.focusBill === b.id ? 'found' : ''}`, data: { bill: b.id } },
      el('div', { class: 'grow' }, el('strong', {}, b.name, ' ', el('b', { class: 'bill-value' }, formatMoney(b.cents))),
        el('span', { class: 'bill-when' }, icon(st.icon, 14), st.id === 'aberta' ? `Vence ${when}` : st.id === 'atrasada' ? `Atrasada, venceu ${when}` : st.label),
        el('small', {}, ok ? `Saldo depois de pagar: ${formatMoney(s.moneyCents - b.cents)}` : `Faltam ${formatMoney(b.cents - s.moneyCents)} no saldo`)),
      this.act('Pagar', () => ui.game.payBill(b.id), { ok, sfx: 'money', done: `${b.name}: paga! Está no extrato.` }));
  }

  // ---------- ZapZap
  zap() {
    const { s, ui, data } = this;
    const names = namesOf(s, data);
    const say = (t) => ui.game.say(t);
    if (this.view?.invite) return this.inviteView(names);
    if (this.view?.plan) return this.planView(names);
    if (this.view?.chat) {
      const chat = data.chats.find((c) => c.id === this.view.chat);
      if (!s.chat.inbox.some((c) => c.id === chat.id) && !this.view.answer) { this.view = null; return this.zap(); }
      const who = names[chat.from] ?? GROUPS[chat.from];
      return [el('h3', { class: 'chat-name' }, who), el('div', { class: 'bubbles' }, chat.messages.map((m) => el('p', { class: 'in' }, say(m))), this.view.answer ? [el('p', { class: 'out' }, say(this.view.reply)), el('p', { class: 'in' }, this.view.answer)] : null),
        this.view.answer ? [this.view.effects ? effectChips(this.view.effects, names) : null, button('Voltar às conversas', () => this.open('zap'), { cls: 'small wide' })]
          : el('div', { class: 'replies' }, chat.replies.map((r, i) => {
            const fx = resolveEffects(s, data, r.effects, r.effects.counters?.roles ? ['social'] : []);
            const ok = !(fx.moneyCents < 0) || eco.canPay(s, -fx.moneyCents);
            return el('button', { type: 'button', class: 'reply', disabled: !ok, onClick: () => ui.run(() => ui.game.replyChat(chat.id, i), { quiet: true, sfx: 'phone', then: (res) => { this.view = { chat: chat.id, reply: r.text, answer: res.text, effects: res.effects }; ui.renderPhone(); } }) }, el('span', {}, say(r.text)), effectChips(fx, names), ok ? null : el('small', {}, 'Sem saldo nem limite.'));
          }))];
    }
    if (this.view?.npc) {
      const npc = ui.game.person(this.view.npc);
      const rel = s.npcs[npc.id];
      const about = ui.game.about(npc.id), tab = this.view.tab ?? 'conversar';
      const nav = el('div', { class: 'tabs', role: 'tablist' }, [['conversar', 'Conversar'], ['quem', 'Quem é'], ['historico', 'Histórico']].map(([t, label]) => el('button', { type: 'button', role: 'tab', data: { tab: t }, 'aria-selected': String(t === tab), onClick: () => { this.view = { npc: npc.id, tab: t }; ui.renderPhone(true); } }, label)));
      const top = [el('div', { class: 'contact' }, avatar(npc.look, 60), el('div', { class: 'grow' }, el('h3', {}, npc.name), el('small', { class: 'relation' }, `${about.relation} · ${about.age} anos`), el('div', { class: 'meter heart' }, el('i', { style: `width:${rel.affinity}%` })), el('small', {}, `${mood(rel.affinity)} · afinidade ${rel.affinity}`))), nav];
      if (tab === 'quem') return [...top, aboutBlock(about), button('Mudar nome e aparência', () => editPerson(ui, npc.id), { cls: 'small ghost wide', ico: 'gear' })];
      if (tab === 'historico') return [...top, rel.history.length ? el('ul', { class: 'plain' }, rel.history.slice(0, 12).map((h) => el('li', {}, `Dia ${h.day}: ${say(h.text)} `, el('b', { class: h.amount < 0 ? 'neg' : 'pos' }, `${h.amount > 0 ? '+' : ''}${h.amount}`)))) : el('p', { class: 'muted' }, 'Vocês ainda não têm história neste mês.')];
      return [...top,
        this.view.text ? el('div', { class: 'bubbles' }, el('p', { class: 'in' }, this.view.text), this.view.effects ? effectChips(this.view.effects) : null) : null,
        bondOf(s, npc.id) ? el('p', { class: 'bond' }, icon('heart', 14), ' Vocês: ', el('strong', {}, bondOf(s, npc.id))) : null,
        ui.game.npcActions(npc.id).map((a) => el('div', { class: 'npc-act', data: { act: a.id } }, this.act(a.label, () => ui.game.interact(npc.id, a.id), { ...a, cls: 'small wide', quiet: true, sfx: 'phone', skipsWork: a.id === 'invite', confirm: a.id === 'amizade' && s.social.love !== 'solteiro' ? `Terminar com ${npc.name} e ficar só na amizade? Convites e planos a dois serão desmarcados.` : null, then: (res) => { this.view = { npc: npc.id, text: res.text, effects: res.effects }; ui.renderPhone(); } }), a.id === 'invite' && a.ok ? this.invite(npc.id, names) : a.ok && loveChance(s, npc.id, a.id) ? el('small', { class: 'muted' }, `Chance de dar certo: ${Math.round(loveChance(s, npc.id, a.id) * 100)}%`) : null)),
      ];
    }
    return [
      s.invites.inbox.length ? [el('h3', { class: 'first' }, 'Convites para você'), s.invites.inbox.map((i) => { const def = inviteOf(data, i.id); return el('button', { type: 'button', class: 'row chat-row unread', data: { invite: i.id }, onClick: () => this.open('zap', { invite: i.id }) }, this.face(def.from), el('div', { class: 'grow' }, el('strong', {}, names[def.from] ?? GROUPS[def.from]), el('small', {}, `${def.title}, ${whenText(s, i)}`)), el('b', { class: 'badge' }, '!')); })] : null,
      s.invites.plans.length ? [el('h3', {}, 'Combinados'), s.invites.plans.map((p) => el('button', { type: 'button', class: 'row chat-row', data: { plan: p.id }, onClick: () => this.open('zap', { plan: p.id }) }, icon('calendario', 36), el('div', { class: 'grow' }, el('strong', {}, inviteTitle(data, p)), el('small', {}, whenText(s, p)))))] : null,
      s.invites.inbox.length || s.invites.plans.length ? el('h3', {}, 'Conversas') : null,
      s.chat.inbox.length ? s.chat.inbox.map((m) => { const chat = data.chats.find((c) => c.id === m.id); const npc = ui.game.person(chat.from); return el('button', { type: 'button', class: 'row chat-row unread', onClick: () => this.open('zap', { chat: chat.id }) }, npc ? avatar(npc.look) : icon('chat', 36), el('div', { class: 'grow' }, el('strong', {}, names[chat.from] ?? GROUPS[chat.from]), el('small', {}, say(chat.messages.at(-1)))), el('b', { class: 'badge' }, chat.messages.length)); }) : el('p', { class: 'muted center' }, 'Nenhuma mensagem nova. O silêncio é um luxo.'),
      el('h3', {}, 'Contatos'),
      ...WHO.map(([id, title]) => [title, ui.game.contacts().filter((n) => groupOf(s, n) === id), id]).filter(([, list]) => list.length).flatMap(([title, list, id]) => [
        el('div', { class: 'group-head' }, el('h4', {}, title), id === 'familia' ? el('button', { type: 'button', class: 'link', data: { key: 'familia' }, onClick: () => familySheet(ui) }, 'Quem faz parte') : null),
        ...list.map((n) => el('button', { type: 'button', class: 'row chat-row', data: { npc: n.id }, onClick: () => this.open('zap', { npc: n.id }) }, avatar(n.look), el('div', { class: 'grow' }, el('strong', {}, n.name), el('small', {}, `${relationOf(s, data, n.id)} · ${mood(s.npcs[n.id].affinity)}`)), el('span', { class: 'aff' }, icon('heart', 14), String(s.npcs[n.id].affinity))))]),
    ];
  }

  face(from) { const npc = this.ui.game.person(from); return npc ? avatar(npc.look) : icon('chat', 36); }

  /** Convite que chegou: mensagem, quando é, quanto custa, o que muda e as respostas. Nada acontece antes da resposta. */
  inviteView(names) {
    const { s, ui, data } = this;
    const say = (t) => ui.game.say(t);
    const { invite: id, talk = [], done } = this.view;
    const def = inviteOf(data, id);
    const chat = [el('h3', { class: 'chat-name' }, names[def.from] ?? GROUPS[def.from]), el('div', { class: 'bubbles' }, def.messages.map((m) => el('p', { class: 'in' }, say(m))), talk.map(([mine, answer]) => [el('p', { class: 'out' }, say(mine)), el('p', { class: 'in' }, answer)]))];
    if (done) return [chat, effectChips(done.effects, names), done.plan ? this.guests(id) : null, button('Voltar às conversas', () => this.open('zap'), { cls: 'small wide' })];
    const view = ui.game.inviteOptions(id);
    if (!view) { this.view = null; return this.zap(); }
    const { item, cents, preview, when, clash, options } = view;
    const how = cents > s.moneyCents ? ' Hoje seu saldo não cobre: iria para o cartão.' : '';
    const answer = (o) => ui.run(() => ui.game.replyInvite(id, o.key), { quiet: true, sfx: 'phone', then: (res) => {
      const next = [...talk, [o.text, res.text]];
      this.view = { invite: id, talk: next, done: ['yes', 'no'].includes(o.key) ? { effects: { ...res.effects, mood: res.mood }, plan: !!res.plan } : null };
      ui.renderPhone();
      ui.phoneBox.querySelector('.replies, .phone-body > .btn')?.scrollIntoView({ block: 'nearest' });
    } });
    return [chat, el('div', { class: 'offer' }, el('strong', {}, item.cheap ? def.cheap.title : def.title), el('span', {}, `${when[0].toUpperCase()}${when.slice(1)}`), el('span', {}, `${cents ? formatMoney(cents) : 'De graça'}, pago só no dia. Dura ${durationText(def.minutes)}.${how}`), clash ? el('span', { class: 'why' }, clash) : null, el('small', {}, 'Se você for:'), effectChips(preview, names)),
      el('div', { class: 'replies' }, options.map((o) => el('button', { type: 'button', class: 'reply', disabled: !o.ok, data: { reply: o.key }, onClick: () => answer(o) }, el('span', {}, o.text), o.preview ? effectChips(o.preview, names) : null, o.ok ? null : el('small', { class: 'why' }, o.reason))))];
  }

  /** Quem dá para levar em um combinado. */
  guests(id) {
    const { ui, s } = this;
    const list = ui.game.guestOptions(id);
    const plan = s.invites.plans.find((p) => p.id === id);
    if (plan?.guest) return el('p', { class: 'pos' }, `${ui.game.person(plan.guest).name} vai com você.`);
    if (!list.length) return null;
    return [el('h3', {}, 'Levar alguém junto'), list.map((g) => el('div', { data: { guest: g.id } }, this.act(ui.game.person(g.id).name, () => ui.game.inviteGuest(id, g.id), { ok: g.ok, reason: g.reason, cls: 'small wide', quiet: true, sfx: 'phone', then: (res) => { this.view = { plan: id, text: res.text }; ui.renderPhone(true); } })))];
  }

  planView() {
    const { s, ui, data } = this;
    const { plan: id, text } = this.view;
    const plan = s.invites.plans.find((p) => p.id === id);
    if (!plan) return [el('p', { class: 'result' }, text ?? 'Esse combinado já passou.'), button('Voltar às conversas', () => this.open('zap'), { cls: 'small wide' })];
    const def = inviteOf(data, id);
    const cents = plan.cheap ? def.cheap.cents : def.cents;
    return [el('div', { class: 'offer' }, el('strong', {}, inviteTitle(data, plan)), el('span', {}, whenText(s, plan)), el('span', {}, cents ? `Cerca de ${formatMoney(cents)}, pago no dia` : 'De graça'), el('small', {}, 'Na hora marcada, o jogo pergunta como você vai.')),
      text ? el('div', { class: 'bubbles' }, el('p', { class: 'in' }, text)) : null, this.guests(id),
      this.act('Desmarcar', () => ui.game.cancelPlan(id), { cls: 'small wide ghost', quiet: true, sfx: 'phone', confirm: 'Desmarcar agora pesa um pouco na amizade. Furar na hora pesa mais.', then: (res) => { this.view = { plan: id, text: res.text }; ui.renderPhone(true); } }), button('Voltar às conversas', () => this.open('zap'), { cls: 'small wide' })];
  }

  /** O que o convite custa de verdade, já com personalidade e modificadores. */
  invite(id, names) {
    const p = this.ui.game.invitePreview(id);
    const { s } = this;
    const how = p.cents > s.moneyCents ? ' Seu saldo não cobre, então vai para o cartão.' : '';
    return el('div', { class: 'invite' }, el('small', {}, `Se aceitar: ${formatMoney(p.cents)} e umas 2 horas. Chance de sim: ${Math.round(p.chance * 100)}%. Se recusar, você não paga nada.${how}`), effectChips(p.effects, names));
  }

  fome() {
    const row = this.ui.game.activities('cozinha').find((a) => a.act.id === 'delivery');
    return [el('div', { class: 'banner' }, icon('fome', 56), el('div', {}, el('strong', {}, 'Combo "Hoje eu mereço"'), el('small', {}, 'Hambúrguer, batata e nenhuma culpa.'))), effectChips(row.effects), this.act('Pedir agora', () => this.ui.game.perform('delivery'), { ok: row.ok, reason: row.reason, cls: 'wide', done: 'O motoboy está a caminho. Não entre no banho.' }),
      this.row('Na despensa', 'Porções prontas para cozinhar', el('b', {}, String(this.s.portions))), el('p', { class: 'muted' }, `Pedidos no mês: ${this.s.stats.counters.delivery ?? 0}`)];
  }

  // ---------- Loja
  loja() {
    const { s, ui, data } = this;
    if (this.view?.item) {
      const item = data.items.find((i) => i.id === this.view.item);
      const price = priceOf(s, item);
      const n = this.view.n ?? 1;
      const total = eco.installmentTotal(price, n);
      const buy = (method, k) => ({ then: () => { this.view = null; ui.renderPhone(); }, quiet: true, sfx: 'money', done: `${item.name} comprado! Chega em até 3 dias.`, confirm: `Comprar ${item.name} ${method === 'debit' ? `por ${formatMoney(price)} no débito` : `em ${k}x, total de ${formatMoney(total)}`}?` });
      return [el('h3', {}, item.name), el('p', {}, item.desc), el('p', { class: 'price' }, formatMoney(price)),
        item.vehicle ? this.finance(item) : null,
        this.act('Pagar no débito', () => ui.game.buy(item.id, 'debit'), { ok: s.moneyCents >= price, reason: 'Saldo insuficiente.', cls: 'wide', ...buy('debit') }),
        el('label', { class: 'field' }, 'Parcelas no cartão', el('select', { onChange: (e) => { this.view = { item: item.id, n: Number(e.target.value) }; ui.renderPhone(); } }, [1, 2, 3, 5, 10].map((k) => el('option', { value: k, selected: k === n }, `${k}x de ${formatMoney(Math.floor(eco.installmentTotal(price, k) / k))}${k > 3 ? ' com juros' : ' sem juros'}`)))),
        this.act(`Pagar ${formatMoney(total)} no crédito`, () => ui.game.buy(item.id, 'credit', n), { ok: eco.availableLimit(s) >= total, reason: `Limite disponível: ${formatMoney(eco.availableLimit(s))}.`, cls: 'wide', ...buy('credit', n) })];
    }
    const own = (i) => s.items.includes(i.id);
    const shown = data.items.filter((i) => !i.life || own(i) || (s.vida.on && !i.old));
    return shown.map((i) => {
      const coming = s.deliveries.find((d) => d.item === i.id);
      const returned = s.purchases.some((p) => p.item === i.id && p.returnedMonth === s.month);
      const right = own(i) && i.vehicle && s.vida.on ? this.act('Vender', () => ui.game.life('sell', i.id), { confirm: `Vender ${i.name.toLowerCase()} por cerca de 60% do preço? Se houver parcelas, elas são quitadas na hora.`, showText: true, sfx: 'money' }) : own(i) && i.life ? el('span', { class: 'tag' }, 'É seu') : own(i) ? (canReturn(s, i.id) ? this.act('Devolver', () => ui.game.returnItem(i.id), { confirm: `Devolver ${i.name}? O valor volta para você.`, done: 'Devolvido. O dinheiro voltou.' }) : el('span', { class: 'tag' }, 'É seu')) : coming ? el('span', { class: 'tag' }, 'A caminho') : returned ? el('span', { class: 'tag' }, 'Devolvido') : button('Ver', () => this.open('loja', { item: i.id }), { cls: 'small' });
      return this.row(i.name, `${formatMoney(priceOf(s, i))} · ${i.desc}`, right);
    });
  }

  /** Compra grande em parcelas do banco, com a conta inteira à vista antes de assinar. */
  finance(item) {
    const plan = planFor(this.s, item), why = financeReason(this.s, item);
    return el('div', { class: 'offer' }, el('strong', {}, 'Financiar'), el('span', {}, `Entrada de ${formatMoney(plan.entry)} e ${plan.months} parcelas de ${formatMoney(plan.cents)}. Total: ${formatMoney(plan.total)}.`), el('small', {}, 'Três parcelas atrasadas e o banco leva de volta.'),
      this.act('Financiar', () => this.ui.game.life('finance', item.id), { ok: !why, reason: why, cls: 'wide', confirm: `Financiar ${item.name.toLowerCase()} em ${plan.months} vezes?`, showText: true, sfx: 'money', then: () => { this.view = null; this.ui.renderPhone(); } }));
  }

  vida() { return renderLife(this); }

  trampos() { return renderTrampoJa(this); }

  calendario() {
    const { s, data } = this;
    const first = weekdayOf(s.month, 1);
    const day = this.view?.day ?? s.day;
    const cells = [];
    for (let i = 0; i < first; i++) cells.push(el('span', {}));
    for (let d = 1; d <= data.config.days; d++) {
      const types = [...new Set(agendaOf(s, data, d).filter((a) => !a.paid).map((a) => a.type))];
      cells.push(el('button', { type: 'button', class: `cell ${d < s.day ? 'past' : ''} ${d === s.day ? 'today' : ''} ${d === day ? 'sel' : ''}`, 'aria-label': `Dia ${d}, ${types.length ? types.join(', ') : 'livre'}`, onClick: () => { this.view = { day: d }; this.ui.renderPhone(); } }, String(d), el('i', {}, types.slice(0, 3).map((t) => el('b', { class: `dot ${t}` })))));
    }
    const list = agendaOf(s, data, day);
    const dates = s.vida.on ? festivalsIn(data, s.month) : [];
    return [s.vida.on ? el('h3', { class: 'first' }, monthName(s.month)) : null, s.objectives.length ? el('div', { class: 'objectives' }, el('h3', {}, 'Objetivos do mês'), el('ul', { class: 'plain checks' }, s.objectives.map((id) => { const ok = OBJECTIVES[id].done(s); return el('li', { class: ok ? 'pos' : '' }, `${ok ? '✓' : '○'} ${OBJECTIVES[id].text}`); }))) : null, el('div', { class: 'calendar' }, WEEKDAYS.map((w) => el('small', {}, w.slice(0, 3))), cells), dates.length ? el('p', { class: 'muted' }, `Datas do mês: ${dates.map((f) => `${f.name} (${f.on})`).join(', ')}.`) : null, el('h3', {}, `Dia ${day}, ${WEEKDAYS[weekdayOf(s.month, day)].toLowerCase()}`),
      list.length ? el('ul', { class: 'plain' }, list.map((a) => el('li', {}, el('b', { class: `dot ${a.type}` }), ` ${a.text}${a.paid ? ' (pago)' : ''}`))) : el('p', { class: 'muted' }, 'Nada marcado. Suspeito.'),
      el('p', { class: 'legend' }, [['trabalho', 'trabalho'], ['folga', 'folga especial'], ['conta', 'conta'], ['pagamento', 'pagamento'], ['prova', 'avaliação'], ['feriado', 'feriado'], ['entrega', 'entrega'], ['convite', 'combinado']].map(([c, t]) => el('span', {}, el('b', { class: `dot ${c}` }), t)))];
  }

  academia() {
    const { s, ui } = this;
    const n = s.stats.counters.gym ?? 0;
    const row = ui.game.activities('academia')[0];
    return [el('div', { class: 'banner' }, icon('academia', 56), el('div', {}, el('strong', {}, s.gym ? 'Matrícula ativa' : 'Sem matrícula'), el('small', {}, `${n} treino(s) neste mês`))),
      el('div', { class: 'meter' }, el('i', { style: `width:${Math.min(100, n * 12.5)}%` })), el('p', { class: 'muted' }, n >= 8 ? 'Já te chamam pelo nome na recepção.' : n > 1 ? 'Constância é tudo. Ou quase.' : 'A esteira está com saudade.'),
      this.row('Saúde', 'Sobe com treino e caminhada', el('b', {}, String(s.attrs.health))),
      s.gym ? [effectChips(row.effects), this.act(`Treinar (${durationText(row.minutes + row.travel)})`, () => ui.game.perform('treinar'), { ok: row.ok, reason: row.reason, cls: 'wide', skipsWork: row.minutes + row.travel }), this.act('Cancelar matrícula', () => ui.game.setGym(false), { cls: 'small wide ghost', confirm: 'Cancelar? A mensalidade deste mês continua valendo.', done: 'Matrícula cancelada a partir do próximo mês.' })]
        : this.act('Fazer matrícula', () => ui.game.setGym(true), { cls: 'wide', confirm: 'A mensalidade é cobrada agora, se você ainda não pagou neste mês. Continuar?', done: 'Bem-vindo(a) ao time!' })];
  }

  faculdade() {
    const { s, data } = this;
    if (!s.study.active) return [el('p', { class: 'muted center' }, s.vida.degree ? 'Você já se formou. A biblioteca continua aberta para todos.' : 'Você não está na faculdade nesta vida. A biblioteca continua aberta para todos.'), this.row('Conhecimento', `${s.stats.studySessions} sessões de estudo no mês`, el('b', {}, String(s.attrs.knowledge)))];
    return [this.row('Conhecimento', `${s.stats.studySessions} sessões de estudo · ${s.stats.counters.classes ?? 0} aulas`, el('b', {}, String(s.attrs.knowledge))), el('h3', {}, 'Avaliações'),
      examsOf(s, data).map(([day, e]) => { const g = s.stats.exams[e.id]; const x = expectedGrade(s, e.id); return this.row(e.name, g === undefined ? `Dia ${day}, às ${hhmm(CLASS_START[s.study.period])}. Se fosse hoje: entre ${Math.max(0, x - 1.2).toFixed(1).replace('.', ',')} e ${Math.min(10, x + 1.2).toFixed(1).replace('.', ',')}` : g >= 6 ? 'Aprovado(a)' : 'Abaixo da média', el('b', { class: g === undefined ? '' : g >= 6 ? 'pos' : 'neg' }, g === undefined ? '--' : g.toLocaleString('pt-BR', { minimumFractionDigits: 1 }))); }),
      el('p', { class: 'muted' }, 'A média é 6. Contam conhecimento, energia, estresse e presença. No PI, conta também sua amizade com ' + this.ui.game.say('{kaue:o}.'))];
  }

  socialapp() {
    const { s, ui } = this;
    if (s.vida.on) return renderFeed(this);
    return [el('h3', {}, s.posted ? 'Você já publicou hoje' : 'Publicar'), s.posted ? null : POSTS.map((p) => this.act(p.text, () => ui.game.post(p.id), { cls: 'small wide', sfx: 'phone', showText: true })), el('h3', {}, 'Feed'),
      s.feed.length ? s.feed.map((f) => el('div', { class: 'block' }, el('strong', {}, f.me ? s.name : ui.game.say(f.who)), el('span', {}, ui.game.say(f.text)), el('small', {}, `${f.likes} curtidas · dia ${f.day}`))) : el('p', { class: 'muted' }, 'O feed está vazio. Que saudade da timeline cronológica.')];
  }

  calculadora() {
    const c = this.calc;
    const show = c.b || c.op || c.a || '0';
    const num = (t) => Number(t.replace(',', '.') || 0);
    const press = (k) => {
      if (/[\d,]/.test(k)) { const f = c.op ? 'b' : 'a'; if (c.done && !c.op) { c.a = ''; c.done = false; } if (c[f].length < 10 && !(k === ',' && c[f].includes(','))) c[f] += k; }
      else if (k === 'C') Object.assign(c, { a: '', b: '', op: '', done: false });
      else if (k === '=') { if (c.op && c.b) { const a = num(c.a), b = num(c.b); const r = c.op === '+' ? a + b : c.op === '−' ? a - b : c.op === '×' ? a * b : b ? a / b : NaN; Object.assign(c, { a: Number.isFinite(r) ? String(Math.round(r * 100) / 100).replace('.', ',') : '', b: '', op: '', done: true }); if (!Number.isFinite(r)) this.ui.toast('Dividir por zero? Nem o banco faz isso.'); } }
      else if (c.a) { c.op = k; c.done = false; }
      this.ui.renderPhone();
    };
    const { s } = this;
    return [el('output', { class: 'calc-screen' }, el('small', {}, c.op ? `${c.a} ${c.op}` : ''), show), el('div', { class: 'keys' }, ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', ',', '=', '+', 'C'].map((k) => el('button', { type: 'button', class: /\d|,/.test(k) ? '' : 'op', onClick: () => press(k) }, k))),
      button(`Usar "sobra do mês": ${formatMoney(s.moneyCents - eco.committedThisMonth(s))}`, () => { Object.assign(c, { a: String((s.moneyCents - eco.committedThisMonth(s)) / 100).replace('.', ','), b: '', op: '', done: true }); this.ui.renderPhone(); }, { cls: 'small wide' })];
  }
}
