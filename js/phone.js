/** O celular do jogador e seus dez aplicativos. */
import { el, button, effectChips } from './dom.js';
import { icon, drawPerson } from './art.js';
import { agendaOf, hasBoss, PERIODS, WEEKDAYS, absoluteDay, weekdayOf } from './calendar.js';
import * as eco from './economy.js';
import { expectedGrade, POSTS } from './gameEngine.js';
import { marketBadge, renderTrampoJa } from './trampoja.js';
import { OBJECTIVES } from './objectives.js';
import { canReturn, priceOf } from './inventory.js';
import { mood } from './relationships.js';
import { resolveEffects } from './effects.js';

export const APPS = [
  ['banco', 'Banco do Sofrimento'], ['zap', 'ZapZap'], ['fome', 'FomeJá'], ['loja', 'Carrinho Cheio'], ['trampos', 'TrampoJá'],
  ['calendario', 'Calendário'], ['academia', 'Academia'], ['faculdade', 'Faculdade'], ['socialapp', 'Social'], ['calculadora', 'Calculadora'],
];
const { formatMoney } = eco;
const GROUPS = { grupo: 'Grupo dos desempregados Premium', vizinhos: 'Condomínio (oficial)', numero: 'Número desconhecido' };

export function avatar(look, size = 40, moodName = 'normal') {
  const c = el('canvas', { width: 20, height: 20, class: 'avatar', style: `width:${size}px;height:${size}px`, 'aria-hidden': 'true' });
  drawPerson(c.getContext('2d'), 10, 37, look, { t: 900, shadow: false, mood: moodName });
  return c;
}

export class Phone {
  constructor(ui) { this.ui = ui; this.app = null; this.view = null; this.calc = { a: '', op: '', b: '' }; }

  get s() { return this.ui.game.state; }
  get data() { return this.ui.data; }
  open(app, view = null) { this.app = app; this.view = view; this.ui.sound.play('phone'); this.ui.renderPhone(true); }

  badge(id) {
    const { s } = this;
    if (id === 'zap') return s.chat.inbox.length;
    if (id === 'banco') return s.bills.filter((b) => !b.paid && absoluteDay(b.month, b.day) <= absoluteDay(s.month, s.day) + 1).length;
    if (id === 'trampos') return marketBadge(s);
    if (id === 'faculdade' && s.study.active) return this.data.config.exams[s.day] || this.data.config.exams[s.day + 1] ? 1 : 0;
    return 0;
  }

  render() {
    const { s } = this;
    const clock = ['08:00', '14:00', '20:00', '23:59'][s.period];
    const status = el('div', { class: 'phone-status' }, el('span', {}, clock), el('span', {}, `Dia ${s.day}`));
    const body = this.app ? this[this.app]() : this.home();
    const title = this.app ? APPS.find((a) => a[0] === this.app)[1] : null;
    return [status, title ? el('header', { class: 'app-bar' }, el('button', { type: 'button', class: 'back', 'aria-label': 'Voltar', onClick: () => { if (this.view) this.open(this.app); else this.open(null); } }, '‹'), icon(this.app, 20), el('h2', {}, title)) : null,
      el('div', { class: `phone-body ${this.app ?? 'home'}`, tabIndex: -1 }, body),
      el('button', { type: 'button', class: 'home-btn', 'aria-label': 'Tela inicial do celular', onClick: () => this.open(null) })];
  }

  home() {
    const { s } = this;
    return [
      s.notifications.length ? el('ul', { class: 'notifs' }, s.notifications.slice(0, 4).map((n) => el('li', {}, el('button', { type: 'button', onClick: () => this.open(n.app) }, icon(n.app, 18), el('span', {}, n.text))))) : el('p', { class: 'muted center' }, 'Nenhuma notificação. Que paz.'),
      el('div', { class: 'app-grid' }, APPS.map(([id, name]) => {
        const n = this.badge(id);
        return el('button', { type: 'button', class: 'app', data: { app: id }, onClick: () => this.open(id), 'aria-label': n ? `${name}, ${n} aviso(s)` : name }, icon(id, 40), el('span', {}, name), n ? el('b', { class: 'badge' }, n) : null);
      })),
    ];
  }

  row(title, sub, right) { return el('div', { class: 'row' }, el('div', { class: 'grow' }, el('strong', {}, title), sub ? el('small', {}, sub) : null), right); }
  act(label, fn, { ok = true, reason = '', cls = 'small', ...o } = {}) { return el('div', { class: 'act' }, button(label, () => this.ui.run(fn, o), { cls, disabled: !ok }), !ok && reason ? el('small', { class: 'muted' }, reason) : null); }

  // ---------- Banco
  banco() {
    const { s, ui } = this;
    const g = ui.game;
    const tabs = [['conta', 'Conta'], ['cartao', 'Cartão'], ['extrato', 'Extrato']];
    const tab = this.view ?? 'conta';
    const nav = el('div', { class: 'tabs', role: 'tablist' }, tabs.map(([id, t]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === id), onClick: () => { this.view = id === 'conta' ? null : id; ui.renderPhone(); } }, t)));
    if (tab === 'extrato') return [nav, s.ledger.length ? el('ul', { class: 'ledger' }, s.ledger.slice(-60).reverse().map((l) => el('li', {}, el('div', { class: 'grow' }, el('strong', {}, l.desc), el('small', {}, `Dia ${l.day}${l.month > 1 ? ` · mês ${l.month}` : ''} · ${l.method}`)), el('b', { class: l.cents < 0 ? 'neg' : 'pos' }, formatMoney(l.cents))))) : el('p', { class: 'muted center' }, 'Nada por aqui ainda. Aproveite.')];
    if (tab === 'cartao') {
      const used = eco.usedLimit(s);
      const current = s.card.charges.filter((c) => c.invoice <= s.month);
      const future = s.card.charges.filter((c) => c.invoice > s.month);
      const sum = (a) => a.reduce((t, c) => t + c.cents, 0);
      return [nav, el('div', { class: 'card-art' }, el('span', {}, 'SOFRIMENTO GOLD'), el('b', {}, formatMoney(eco.availableLimit(s))), el('small', {}, `disponível de ${formatMoney(s.card.limitCents)}`), el('div', { class: 'meter' }, el('i', { style: `width:${Math.min(100, (used / s.card.limitCents) * 100)}%` }))),
        this.row('Fatura aberta', s.day <= this.data.config.closingDay ? 'Fecha no dia 20 e vence no dia 25' : 'Já fechada neste mês', el('b', {}, formatMoney(sum(current)))),
        current.map((c) => this.row(c.desc, '', el('span', {}, formatMoney(c.cents)))),
        this.row('Parcelas futuras', `${future.length} cobrança(s) nos próximos meses`, el('b', {}, formatMoney(sum(future))))];
    }
    const open = s.bills.filter((b) => !b.paid).sort((a, b) => absoluteDay(a.month, a.day) - absoluteDay(b.month, b.day));
    const committed = eco.committedThisMonth(s);
    const limit = eco.loanLimit(s);
    return [nav,
      el('div', { class: 'balance' }, el('small', {}, 'Saldo em conta'), el('b', {}, formatMoney(s.moneyCents)), el('small', {}, `Contas do mês em aberto: ${formatMoney(committed)}`), el('small', { class: s.moneyCents - committed < 0 ? 'neg' : 'pos' }, `Sobra depois delas: ${formatMoney(s.moneyCents - committed)}`)),
      s.job.benefits.va || s.job.benefits.vr || s.wallets.va || s.wallets.vr ? [el('h3', {}, 'Vales'), this.row('Vale-alimentação', 'Só no supermercado', el('b', {}, formatMoney(s.wallets.va))), this.row('Vale-refeição', 'Almoço do trabalho, delivery e pastel', el('b', {}, formatMoney(s.wallets.vr)))] : null,
      s.moneyCents < this.data.config.familyHelpBelowCents ? this.act(`Pedir ajuda à família (${formatMoney(this.data.config.familyHelpCents)})`, () => g.familyHelp(), { ok: s.market.helpMonth !== s.month, reason: 'Eles já ajudaram neste mês.', cls: 'small wide', sfx: 'money', done: '"Toma, meu amor. Não precisa devolver."' }) : null,
      el('h3', {}, 'Contas'),
      open.length ? open.map((b) => this.row(b.name, `${b.late ? 'Atrasada! ' : ''}Vence dia ${b.day}${b.month !== s.month ? ` (mês ${b.month})` : ''} · ${formatMoney(b.cents)}`, this.act('Pagar', () => g.payBill(b.id), { ok: s.moneyCents >= b.cents, sfx: 'money', done: `${b.name}: paga!` }))) : el('p', { class: 'muted' }, 'Tudo pago. Emoldure este momento.'),
      open.length > 1 ? this.act('Pagar tudo o que der', () => g.payAllDue(), { sfx: 'money', done: 'Contas pagas.', cls: 'small wide' }) : null,
      el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: s.autoPay, onChange: (e) => ui.run(() => g.set('autoPay', e.target.checked), { quiet: true }) }), 'Débito automático no vencimento'),
      s.debts.length ? [el('h3', {}, 'Dívidas'), s.debts.map((d) => this.row(d.desc, `${formatMoney(d.cents)} · juros de 0,4% ao dia`, this.act('Quitar', () => g.payDebt(d.id), { ok: s.moneyCents >= d.cents, sfx: 'money', done: 'Dívida quitada!' })))] : null,
      el('h3', {}, 'Reserva financeira'),
      this.row(formatMoney(s.reserveCents), 'Guardada longe da tentação', el('div', { class: 'pair' }, this.act('+ R$ 50', () => g.reserve(5000), { ok: s.moneyCents >= 5000 }), this.act('- R$ 50', () => g.reserve(-5000), { ok: s.reserveCents >= 5000 }))),
      el('h3', {}, 'Empréstimo'),
      this.row(`Até ${formatMoney(limit)}`, 'Você paga 15% a mais, e ainda correm juros por dia.', this.act('Pedir', () => g.loan(limit), { ok: limit > 0 && !s.debts.some((d) => d.loan), confirm: `Pegar ${formatMoney(limit)} e dever ${formatMoney(Math.round(limit * 1.15))}?`, sfx: 'money', done: 'Dinheiro na conta. E o boleto também.' })),
    ];
  }

  // ---------- ZapZap
  zap() {
    const { s, ui, data } = this;
    const names = Object.fromEntries(data.npcs.map((n) => [n.id, n.name]));
    if (this.view?.chat) {
      const chat = data.chats.find((c) => c.id === this.view.chat);
      if (!s.chat.inbox.some((c) => c.id === chat.id) && !this.view.answer) { this.view = null; return this.zap(); }
      const who = names[chat.from] ?? GROUPS[chat.from];
      return [el('h3', { class: 'chat-name' }, who), el('div', { class: 'bubbles' }, chat.messages.map((m) => el('p', { class: 'in' }, m)), this.view.answer ? [el('p', { class: 'out' }, this.view.reply), el('p', { class: 'in' }, this.view.answer)] : null),
        this.view.answer ? [this.view.effects ? effectChips(this.view.effects) : null, button('Voltar às conversas', () => this.open('zap'), { cls: 'small wide' })]
          : el('div', { class: 'replies' }, chat.replies.map((r, i) => {
            const fx = resolveEffects(s, data, r.effects, r.effects.counters?.roles ? ['social'] : []);
            const ok = !(fx.moneyCents < 0) || eco.canPay(s, -fx.moneyCents);
            return el('button', { type: 'button', class: 'reply', disabled: !ok, onClick: () => ui.run(() => ui.game.replyChat(chat.id, i), { quiet: true, sfx: 'phone', then: (res) => { this.view = { chat: chat.id, reply: r.text, answer: res.text, effects: res.effects }; ui.renderPhone(); } }) }, el('span', {}, r.text), effectChips(fx, names), ok ? null : el('small', {}, 'Sem saldo nem limite.'));
          }))];
    }
    if (this.view?.npc) {
      const npc = data.npcs.find((n) => n.id === this.view.npc);
      const rel = s.npcs[npc.id];
      return [el('div', { class: 'contact' }, avatar(npc.look, 64), el('div', { class: 'grow' }, el('h3', {}, npc.name), el('small', {}, npc.desc), el('div', { class: 'meter heart' }, el('i', { style: `width:${rel.affinity}%` })), el('small', {}, `${mood(rel.affinity)} · afinidade ${rel.affinity}`))),
        this.view.text ? el('div', { class: 'bubbles' }, el('p', { class: 'in' }, this.view.text), this.view.effects ? effectChips(this.view.effects) : null) : null,
        ui.game.npcActions(npc.id).map((a) => this.act(a.label, () => ui.game.interact(npc.id, a.id), { ...a, cls: 'small wide', quiet: true, sfx: 'phone', then: (res) => { this.view = { npc: npc.id, text: res.text, effects: res.effects }; ui.renderPhone(); } })),
        el('h3', {}, 'Histórico'), rel.history.length ? el('ul', { class: 'plain' }, rel.history.slice(0, 6).map((h) => el('li', {}, `Dia ${h.day}: ${h.text} `, el('b', { class: h.amount < 0 ? 'neg' : 'pos' }, `${h.amount > 0 ? '+' : ''}${h.amount}`)))) : el('p', { class: 'muted' }, 'Vocês ainda não têm história neste mês.')];
    }
    return [
      s.chat.inbox.length ? s.chat.inbox.map((m) => { const chat = data.chats.find((c) => c.id === m.id); const npc = data.npcs.find((n) => n.id === chat.from); return el('button', { type: 'button', class: 'row chat-row unread', onClick: () => this.open('zap', { chat: chat.id }) }, npc ? avatar(npc.look) : icon('chat', 36), el('div', { class: 'grow' }, el('strong', {}, names[chat.from] ?? GROUPS[chat.from]), el('small', {}, chat.messages.at(-1))), el('b', { class: 'badge' }, chat.messages.length)); }) : el('p', { class: 'muted center' }, 'Nenhuma mensagem nova. O silêncio é um luxo.'),
      el('h3', {}, 'Contatos'),
      data.npcs.filter((n) => n.id !== 'chefe' || hasBoss(s)).map((n) => el('button', { type: 'button', class: 'row chat-row', onClick: () => this.open('zap', { npc: n.id }) }, avatar(n.look), el('div', { class: 'grow' }, el('strong', {}, n.name), el('small', {}, mood(s.npcs[n.id].affinity))), el('span', { class: 'aff' }, icon('heart', 14), String(s.npcs[n.id].affinity)))),
    ];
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
        this.act('Pagar no débito', () => ui.game.buy(item.id, 'debit'), { ok: s.moneyCents >= price, reason: 'Saldo insuficiente.', cls: 'wide', ...buy('debit') }),
        el('label', { class: 'field' }, 'Parcelas no cartão', el('select', { onChange: (e) => { this.view = { item: item.id, n: Number(e.target.value) }; ui.renderPhone(); } }, [1, 2, 3, 5, 10].map((k) => el('option', { value: k, selected: k === n }, `${k}x de ${formatMoney(Math.floor(eco.installmentTotal(price, k) / k))}${k > 3 ? ' com juros' : ' sem juros'}`)))),
        this.act(`Pagar ${formatMoney(total)} no crédito`, () => ui.game.buy(item.id, 'credit', n), { ok: eco.availableLimit(s) >= total, reason: `Limite disponível: ${formatMoney(eco.availableLimit(s))}.`, cls: 'wide', ...buy('credit', n) })];
    }
    const own = (i) => s.items.includes(i.id);
    return data.items.filter((i) => !i.life || s.mode !== 'desafio').map((i) => {
      const coming = s.deliveries.find((d) => d.item === i.id);
      const returned = s.purchases.some((p) => p.item === i.id && p.returnedMonth === s.month);
      const right = own(i) && i.life ? el('span', { class: 'tag' }, 'É seu') : own(i) ? (canReturn(s, i.id) ? this.act('Devolver', () => ui.game.returnItem(i.id), { confirm: `Devolver ${i.name}? O valor volta para você.`, done: 'Devolvido. O dinheiro voltou.' }) : el('span', { class: 'tag' }, 'É seu')) : coming ? el('span', { class: 'tag' }, 'A caminho') : returned ? el('span', { class: 'tag' }, 'Devolvido') : button('Ver', () => this.open('loja', { item: i.id }), { cls: 'small' });
      return this.row(i.name, `${formatMoney(priceOf(s, i))} · ${i.desc}`, right);
    });
  }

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
    return [s.objectives.length && s.mode === 'desafio' ? el('div', { class: 'objectives' }, el('h3', {}, 'Objetivos do mês'), el('ul', { class: 'plain checks' }, s.objectives.map((id) => { const ok = OBJECTIVES[id].done(s); return el('li', { class: ok ? 'pos' : '' }, `${ok ? '✓' : '○'} ${OBJECTIVES[id].text}`); }))) : null, el('div', { class: 'calendar' }, WEEKDAYS.map((w) => el('small', {}, w.slice(0, 3))), cells), el('h3', {}, `Dia ${day}, ${WEEKDAYS[weekdayOf(s.month, day)].toLowerCase()}`),
      list.length ? el('ul', { class: 'plain' }, list.map((a) => el('li', {}, el('b', { class: `dot ${a.type}` }), ` ${a.text}${a.paid ? ' (pago)' : ''}`))) : el('p', { class: 'muted' }, 'Nada marcado. Suspeito.'),
      el('p', { class: 'legend' }, [['trabalho', 'trabalho'], ['folga', 'folga especial'], ['conta', 'conta'], ['pagamento', 'pagamento'], ['prova', 'avaliação'], ['feriado', 'feriado'], ['entrega', 'entrega']].map(([c, t]) => el('span', {}, el('b', { class: `dot ${c}` }), t)))];
  }

  academia() {
    const { s, ui } = this;
    const n = s.stats.counters.gym ?? 0;
    const row = ui.game.activities('academia')[0];
    return [el('div', { class: 'banner' }, icon('academia', 56), el('div', {}, el('strong', {}, s.gym ? 'Matrícula ativa' : 'Sem matrícula'), el('small', {}, `${n} treino(s) neste mês`))),
      el('div', { class: 'meter' }, el('i', { style: `width:${Math.min(100, n * 12.5)}%` })), el('p', { class: 'muted' }, n >= 8 ? 'Já te chamam pelo nome na recepção.' : n > 1 ? 'Constância é tudo. Ou quase.' : 'A esteira está com saudade.'),
      this.row('Saúde', 'Sobe com treino e caminhada', el('b', {}, String(s.attrs.health))),
      s.gym ? [effectChips(row.effects), this.act('Treinar (1 período)', () => ui.game.perform('treinar'), { ok: row.ok, reason: row.reason, cls: 'wide', skipsWork: true }), this.act('Cancelar matrícula', () => ui.game.setGym(false), { cls: 'small wide ghost', confirm: 'Cancelar? A mensalidade deste mês continua valendo.', done: 'Matrícula cancelada a partir do próximo mês.' })]
        : this.act('Fazer matrícula', () => ui.game.setGym(true), { cls: 'wide', confirm: 'A mensalidade é cobrada agora, se você ainda não pagou neste mês. Continuar?', done: 'Bem-vindo(a) ao time!' })];
  }

  faculdade() {
    const { s, data } = this;
    if (!s.study.active) return [el('p', { class: 'muted center' }, 'Você não está na faculdade nesta vida. A biblioteca continua aberta para todos.'), this.row('Conhecimento', `${s.stats.studySessions} sessões de estudo no mês`, el('b', {}, String(s.attrs.knowledge)))];
    return [this.row('Conhecimento', `${s.stats.studySessions} sessões de estudo · ${s.stats.counters.classes ?? 0} aulas`, el('b', {}, String(s.attrs.knowledge))), el('h3', {}, 'Avaliações'),
      Object.entries(data.config.exams).map(([day, e]) => { const g = s.stats.exams[e.id]; const x = expectedGrade(s, e.id); return this.row(e.name, g === undefined ? `Dia ${day}, ${PERIODS[s.study.period].toLowerCase()}. Se fosse hoje: entre ${Math.max(0, x - 1.2).toFixed(1).replace('.', ',')} e ${Math.min(10, x + 1.2).toFixed(1).replace('.', ',')}` : g >= 6 ? 'Aprovado(a)' : 'Abaixo da média', el('b', { class: g === undefined ? '' : g >= 6 ? 'pos' : 'neg' }, g === undefined ? '--' : g.toLocaleString('pt-BR', { minimumFractionDigits: 1 }))); }),
      el('p', { class: 'muted' }, 'A média é 6. Contam conhecimento, energia, estresse e presença. No PI, conta também sua amizade com o Kauê.')];
  }

  socialapp() {
    const { s, ui } = this;
    return [el('h3', {}, s.posted ? 'Você já publicou hoje' : 'Publicar'), s.posted ? null : POSTS.map((p) => this.act(p.text, () => ui.game.post(p.id), { cls: 'small wide', sfx: 'phone', showText: true })), el('h3', {}, 'Feed'),
      s.feed.length ? s.feed.map((f) => el('div', { class: 'block' }, el('strong', {}, f.who), el('span', {}, f.text), el('small', {}, `${f.likes} curtidas · dia ${f.day}`))) : el('p', { class: 'muted' }, 'O feed está vazio. Que saudade da timeline cronológica.')];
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
