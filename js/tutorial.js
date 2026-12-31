/**
 * Tutorial guiado. O jogador usa os controles de verdade, mas em uma cópia de treino (training.js).
 * Na partida real, só muda o progresso do próprio tutorial.
 */
import { el, button } from './dom.js';
import { drawPerson } from './art.js';
import { hiCanvas } from './person.js';
import { hasBoss, isSelf, paydayOf } from './calendar.js';
import { formatMoney } from './economy.js';
import { TRAINING_BILL, TRAINING_FRIEND, TRAINING_INVITE, TrainingGame } from './training.js';

const $ = (sel) => document.querySelector(sel);
/** Em tela pequena o celular do jogo fica escondido atrás de um botão. */
const compact = () => { const fab = $('.phone-fab'); return !!fab && getComputedStyle(fab).display !== 'none'; };

function moneyText(state, data) {
  if (hasBoss(state) && state.job.salaryCents) return `O número maior é o seu saldo. O menor diz quanto sobra no fim: ele já conta o salário, que cai no dia ${paydayOf(state, data)}, e desconta os boletos do mês.`;
  if (isSelf(state)) return 'O número maior é o seu saldo. O menor desconta os boletos do mês. Sua renda entra nos dias em que você trabalha, sem data marcada.';
  return 'O número maior é o seu saldo. O menor desconta os boletos do mês. Sem emprego não há salário: bicos e vagas ficam no TrampoJá.';
}

/**
 * Cada passo: `sel` é o que fica em destaque, `until` diz quando a ação foi feita, `demo` faz por quem preferir ver.
 * Sem `until`, basta tocar em Próximo. `free` deixa mexer no destaque mesmo sem obrigação.
 */
function buildSteps(ui, real) {
  const { data } = ui;
  const game = () => ui.game;
  const phone = () => ui.phone;
  const showPhone = (app, view = null) => { if (compact() && !ui.phoneOpen) ui.togglePhone(true); if (phone().app !== app || phone().view !== view) { phone().app = app; phone().view = view; ui.renderPhone(true); } };
  const billPaid = () => !!game().state.bills.find((b) => b.id === TRAINING_BILL)?.paid;
  const friend = () => game().person(TRAINING_FRIEND).name;
  const invited = () => game().state.npcs[TRAINING_FRIEND].lastInvite !== -99;
  const enter = (place) => { if (compact()) ui.togglePhone(false); if (game().state.place !== place) { game().set('place', place); ui.avatar = null; ui.render(); } };
  const spot = (name) => `[data-spot="${name}"]`;
  const idle = () => !document.querySelector('dialog[open]');
  return [
    { id: 'inicio', text: `Oi, ${real.name}! Seu desafio: chegar ao dia 30 com as contas pagas, três objetivos cumpridos e a cabeça no lugar. Vamos praticar em uma cópia da partida: nada daqui gasta seu dinheiro ou seu tempo.` },
    { id: 'andar', sel: '.stage', before: () => { ui.walked = false; enter('quarto'); }, text: 'Este é o seu quarto. Toque em qualquer ponto do chão para andar até lá.', until: () => ui.walked, demo: () => {}, more: 'No teclado, as setas e WASD também andam. Móvel e parede ninguém atravessa.' },
    { id: 'tempo', sel: spot('Cama'), before: () => enter('quarto'), text: 'Tudo que tem um losango amarelo dá para usar. Toque na cama, escolha "Tirar um cochilo" e confirme.', until: () => !!game().state.limits.day.cochilar && idle(), demo: () => game().perform('cochilar') },
    { id: 'relogio', sel: '.clock', text: 'Viu? O relógio andou. Ele só anda quando você faz alguma coisa, e cada atividade mostra antes a hora em que termina. O dia acaba quando você dorme. O último é o dia 30.' },
    { id: 'compromisso', sel: '.next', text: hasBoss(real) ? 'Aqui fica o próximo compromisso e a hora de sair. Quando ela chega, o jogo pergunta: ir, avisar que vai atrasar, inventar uma desculpa ou faltar. Você decide, e o mês lembra.' : 'Aqui fica o próximo compromisso e a hora de sair. Toque quando quiser ver a agenda dos próximos dias.' },
    { id: 'saldo', sel: '.wallet', text: moneyText(real, data) },
    { id: 'atributos', sel: '.attrs', text: 'Este é você em números. Fome e estresse: quanto menos, melhor. O resto, quanto mais, melhor. Tocar em um deles mostra o que ajuda.', more: 'Fome acima de 70 rouba energia e saúde. Quando algo entra em alerta, a barra muda de cor.' },
    { id: 'missoes', sel: '.now .missions', text: 'As missões de hoje. Faixa amarela é obrigação, azul é opcional e rosa é uma chance que só vale hoje. Toque em uma para saber como fazer, quando estiver na sua partida.' },
    { id: 'agora', sel: '[data-key="what"]', before: () => { ui.read = null; }, text: 'Ficou sem saber o que fazer? Este botão sugere até três caminhos para o momento. Toque, dê uma olhada e feche.', until: () => ui.read === 'agora' && idle(), demo: () => {} },
    { id: 'lugar', sel: spot('Porta'), before: () => enter('quarto'), text: 'Hora de sair. Toque na porta e escolha o Supermercado. Ir até lá gasta alguns minutos, e o mapa mostra quantos.', until: () => game().state.place === 'supermercado' && idle(), demo: () => { game().go('supermercado'); ui.avatar = null; } },
    { id: 'compras', sel: spot('Prateleiras'), before: () => enter('supermercado'), text: 'Faça as compras nas prateleiras. Antes de confirmar, compare o que ajuda e o que pesa.', until: () => !!game().state.limits.day.mercado && idle(), demo: () => game().perform('mercado') },
    { id: 'emocao', sel: '[data-mood="fome"]', before: () => { ui.read = null; }, text: 'Bateu a fome! Suas emoções aparecem no topo. Os traços embaixo do ícone mostram a intensidade. Toque nele, leia e feche.', until: () => ui.read === 'fome' && idle(), demo: () => {}, more: 'Seta para cima é bônus, seta para baixo é penalidade. No computador, a tecla E abre a lista.' },
    { id: 'cuidar', sel: spot('Fogão e pia'), before: () => enter('cozinha'), text: 'Para fome, o caminho é a Cozinha. Toque no fogão, cozinhe e veja o ícone sumir.', until: () => !game().moods().some((m) => m.id === 'fome') && idle(), demo: () => game().perform('cozinhar') },
    { id: 'pessoas', sel: '.stage', before: () => enter('sala'), text: 'Gente também dá para tocar. Quem tem um balão em cima ainda não te conhece: se apresente e, se der certo, a pessoa entra no seu ZapZap. Cada um tem a própria rotina, então o lugar muda conforme a hora.' },
    { id: 'celular', sel: () => (compact() ? '.phone-fab' : '.phone'), text: () => (compact() ? 'Contas, conversas e vagas ficam no celular. Toque aqui para abrir.' : 'Contas, conversas e vagas ficam no celular. No computador, ele está sempre deste lado. A tecla C leva você até ele.'), until: () => !compact() || ui.phoneOpen, manual: () => !compact(), demo: () => ui.togglePhone(true), before: () => { if (compact()) ui.togglePhone(false); } },
    { id: 'banco', sel: '[data-app="banco"]', text: `${hasBoss(real) && real.job.salaryCents ? 'O salário caiu' : 'O dinheiro entrou'} e os boletos já estão na fila. Bora pagar um de mentirinha? Abra o Banco do Sofrimento.`, before: () => showPhone(null), until: () => phone().app === 'banco', demo: () => showPhone('banco') },
    { id: 'pagar', sel: `[data-bill="${TRAINING_BILL}"]`, before: () => showPhone('banco'), text: 'Em Conta, desça até Contas. Cada boleto mostra nome, valor, vencimento e quanto sobra depois. Toque em Pagar.', until: billPaid, demo: () => { showPhone('banco'); game().payBill(TRAINING_BILL); }, more: 'Conta vencida ganha 10% de multa no primeiro dia e mais 1% por dia. Também deixa você estressado(a).' },
    { id: 'extrato', sel: '[data-tab="extrato"]', before: () => showPhone('banco'), text: () => { const paid = game().state.ledger.find((l) => l.desc === 'Luz de mentirinha'); return `Pago! O saldo foi de ${formatMoney((paid?.balance ?? 0) - (paid?.cents ?? 0))} para ${formatMoney(paid?.balance ?? 0)}, e o boleto saiu da lista. Toque em Extrato para conferir.`; }, until: () => phone().view === 'extrato', demo: () => showPhone('banco', 'extrato') },
    { id: 'comprovante', sel: '.ledger li', before: () => showPhone('banco', 'extrato'), text: 'Olha ele aqui. Se está no extrato, está pago. Pode guardar o drama.' },
    { id: 'atalhos', sel: '.bill-tools', free: true, before: () => showPhone('banco'), text: '"Pagar tudo o que der" vai do vencimento mais antigo ao mais novo e deixa na lista o que o saldo não cobre. O débito automático paga no dia do vencimento, mas só se houver saldo.', more: 'Saldo é seu dinheiro. Limite é o que o cartão empresta. A fatura fecha no dia 20 e vence no dia 25, como mais um boleto nesta lista.' },
    { id: 'voltar', sel: '.home-btn', before: () => showPhone('banco'), text: 'Este traço volta para a tela inicial do celular. A seta no topo volta uma tela. Toque no traço.', until: () => phone().app === null, demo: () => showPhone(null) },
    { id: 'zap', sel: '[data-app="zap"]', before: () => { game().toAfternoon(); ui.render(); showPhone(null); }, text: 'Boleto pago, agora a parte boa: gente. Abra o ZapZap.', until: () => phone().app === 'zap', demo: () => showPhone('zap') },
    { id: 'recebido', sel: '.offer', before: () => showPhone('zap', { invite: TRAINING_INVITE }), text: 'Os amigos também te chamam, e o convite espera sua resposta. Aqui você vê quando é, quanto custa e o que muda em você, antes de decidir.', more: 'Dá para aceitar, sugerir um plano mais barato, pedir outro dia ou recusar. Quem aceita pode levar mais alguém. Você só paga no dia.' },
    { id: 'contato', sel: `[data-npc="${TRAINING_FRIEND}"]`, before: () => showPhone('zap'), text: () => `Ninguém chamou? Não precisa esperar. Em Contatos, você puxa assunto com quem quiser. Toque em ${friend()}.`, until: () => phone().view?.npc === TRAINING_FRIEND, demo: () => showPhone('zap', { npc: TRAINING_FRIEND }) },
    { id: 'convite', sel: '[data-act="invite"]', before: () => { if (phone().view?.npc !== TRAINING_FRIEND) showPhone('zap', { npc: TRAINING_FRIEND }); }, text: 'Antes de convidar, veja o custo, o tempo e a chance de ouvir um sim. Toque em Chamar para sair.', until: invited, demo: () => { const res = game().interact(TRAINING_FRIEND, 'invite'); showPhone('zap', { npc: TRAINING_FRIEND, text: res.text, effects: res.effects }); } },
    { id: 'resposta', sel: '.bubbles', before: () => { if (!phone().view?.npc) showPhone('zap', { npc: TRAINING_FRIEND }); }, text: () => `${friend()} topou! Às vezes a resposta é não. Nesse caso, você não paga nem perde tempo.`, more: 'Convites pedem afinidade 40, ser depois do meio-dia, energia 10 e quatro dias desde o último. Se estiver bloqueado, o motivo aparece embaixo do botão. Bater papo aumenta a afinidade. Com 75, dá para pedir favores. Abaixo de 35, dá para pedir desculpas.' },
    { id: 'fechar', sel: () => (compact() ? '.phone-close' : '.phone-body'), text: () => (compact() ? 'Para guardar o celular, toque no X.' : 'Os outros aplicativos dão uma dica curta na primeira vez que você abrir.'), before: () => { if (compact()) ui.togglePhone(true); }, until: () => !compact() || !ui.phoneOpen, manual: () => !compact(), demo: () => ui.togglePhone(false) },
    { id: 'automatico', sel: '.hud-actions', before: () => { if (compact()) ui.togglePhone(false); }, text: 'Cansou da rotina? O botão verde é o piloto automático: ele trabalha, come e paga o que vence no dia, e para quando surge uma decisão. O outro é a pausa. As rotinas rápidas, embaixo das missões, resolvem banho e café de uma vez.' },
    { id: 'fim', text: `${hasBoss(real) ? 'Pronto! Sua primeira missão de verdade: chegar ao trabalho na hora, de banho tomado.' : isSelf(real) ? 'Pronto! Sua primeira missão de verdade: fazer o primeiro dinheiro do mês.' : 'Pronto! Sua primeira missão de verdade: se candidatar a uma vaga no TrampoJá.'} Travou? Em Pausa ficam a ajuda e o "Refazer tutorial".` },
  ];
}

const plain = (v) => (typeof v === 'function' ? v() : v);

export class Tutorial {
  /** @param from passo inicial  @param redo true quando a pessoa pediu para rever: o progresso da partida fica como estava */
  constructor(ui, { from = 0, redo = false } = {}) {
    this.ui = ui;
    this.redo = redo;
    this.real = ui.game;
    this.keep = { app: ui.phone.app, view: ui.phone.view, open: ui.phoneOpen };
    ui.game = new TrainingGame(ui.data, this.real.state);
    ui.phone.app = null; ui.phone.view = null;
    this.steps = buildSteps(ui, this.real.state);
    this.saved = [];
    this.i = -1;
    this.dims = [0, 1, 2, 3].map(() => el('div', { class: 'tour-dim' }));
    this.cover = el('div', { class: 'tour-cover' });
    this.ring = el('div', { class: 'tour-ring' }, el('i', { class: 'tour-arrow' }));
    this.box = el('div', { class: 'coach', role: 'dialog', 'aria-label': 'Tutorial', tabIndex: -1 });
    this.layer = el('div', { class: 'tour' }, this.dims, this.cover, this.ring, el('p', { class: 'tour-tag' }, 'Treino • não afeta sua partida'), this.box);
    document.body.append(this.layer);
    this.keys = (e) => this.#guard(e);
    document.addEventListener('focusin', this.keys);
    this.checking = true;
    ui.tour = this;
    document.body.classList.add('touring');
    ui.avatar = null;
    ui.render();
    const target = Math.min(Math.max(0, from), this.steps.length - 1);
    // Retomar: refaz em silêncio, no treino, o que já tinha sido feito
    for (let n = 0; n < target; n++) { this.i = n; this.#snapshot(); this.steps[n].before?.(); this.steps[n].demo?.(); }
    this.i = target - 1;
    ui.render();
    this.checking = false;
    this.timer = setInterval(() => this.place(), 150);
    this.next();
  }

  get step() { return this.steps[this.i]; }
  /** Passo que espera uma ação do jogador (e não só o botão Próximo). */
  get waiting() { return !!this.step.until && !this.step.manual?.() && !this.shown; }
  target() { const sel = plain(this.step.sel); return sel ? $(sel) : null; }

  #snapshot() { const { ui } = this; this.saved[this.i] = { state: structuredClone(ui.game.state), app: ui.phone.app, view: structuredClone(ui.phone.view), open: ui.phoneOpen }; }

  next() {
    this.i += 1;
    this.shown = false;
    if (this.i >= this.steps.length) { this.end('concluido'); return; }
    this.#snapshot();
    this.step.before?.();
    if (!this.redo) this.real.setTutorial('andamento', this.i);
    this.draw();
  }

  /** Volta um passo e devolve o treino ao que era antes dele. */
  back() {
    const { ui } = this;
    this.i -= 1;
    this.shown = false;
    const old = this.saved[this.i];
    ui.game.state = structuredClone(old.state);
    ui.phone.app = old.app; ui.phone.view = structuredClone(old.view);
    ui.avatar = null;
    ui.togglePhone(old.open);
    ui.render();
    this.step.before?.();
    if (!this.redo) this.real.setTutorial('andamento', this.i);
    this.draw();
  }

  /** Mostra a ação feita, para quem não achou o botão ou prefere só olhar. */
  demo() {
    this.step.demo?.();
    this.ui.render();
    this.next();
  }

  draw() {
    const { ui, step, i, steps } = this;
    const last = i === steps.length - 1;
    const waiting = this.waiting;
    this.layer.dataset.step = step.id;
    const face = hiCanvas(22, 40, { class: 'coach-face', 'aria-hidden': 'true' });
    drawPerson(face.getContext('2d'), 11, 38, ui.game.person(TRAINING_FRIEND).look, { t: 900, mood: 'feliz', shadow: false });
    this.box.replaceChildren(face, el('div', {},
      el('div', { class: 'tour-progress', role: 'progressbar', 'aria-label': 'Progresso do tutorial', 'aria-valuemin': 1, 'aria-valuemax': steps.length, 'aria-valuenow': i + 1 }, el('i', { style: `width:${((i + 1) / steps.length) * 100}%` })),
      el('p', { 'aria-live': 'polite' }, plain(step.text)),
      step.more ? el('details', { onToggle: () => this.reveal() }, el('summary', {}, 'Saiba mais'), el('p', {}, step.more)) : null,
      el('div', { class: 'coach-actions' }, el('small', {}, `${i + 1} de ${steps.length}`),
        last ? null : button('Pular tutorial', () => this.end('pulado'), { cls: 'small ghost' }),
        i > 0 ? button('Voltar', () => this.back(), { cls: 'small ghost' }) : null,
        waiting ? button('Mostrar para mim', () => this.demo(), { cls: 'small ghost', 'aria-label': 'Fazer este passo por mim, no treino' }) : button(last ? 'Começar!' : 'Próximo', () => this.next(), { cls: 'small primary' }))));
    const target = this.target();
    this.reveal();
    if (waiting && target) (target.matches('button') ? target : target.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
    else this.box.querySelector('.primary')?.focus({ preventScroll: true });
  }

  /** Rola até o destaque. Em tela pequena, encosta em uma ponta para sobrar lugar para o balão. */
  reveal() {
    this.target()?.style.setProperty('scroll-margin', '34px');
    for (const block of ['center', 'start', 'end']) { this.target()?.scrollIntoView({ block, behavior: 'auto' }); if (this.place()) return; }
  }

  /** O foco do teclado fica no balão e no controle em destaque. */
  #guard(e) {
    if (document.querySelector('dialog[open]') || this.box.contains(e.target)) return;
    const target = this.target();
    if (target && (this.waiting || this.step.free) && (target.contains(e.target) || e.target === target)) return;
    (this.box.querySelector('.primary') ?? this.box.querySelector('button'))?.focus({ preventScroll: true });
  }

  /** Escurece em volta do destaque e põe o balão onde ele não cobre nada. */
  place() {
    const W = document.documentElement.clientWidth, H = window.innerHeight, gap = 14;
    const target = this.target();
    const b = this.box.getBoundingClientRect();
    const set = (node, x, y, w, h) => { node.style.cssText = `left:${Math.round(x)}px;top:${Math.round(y)}px;width:${Math.max(0, Math.round(w))}px;height:${Math.max(0, Math.round(h))}px`; };
    if (!target) {
      set(this.dims[0], 0, 0, W, H); this.dims.slice(1).forEach((d) => set(d, 0, 0, 0, 0)); set(this.cover, 0, 0, 0, 0);
      this.ring.hidden = true;
      this.box.style.left = `${Math.round((W - b.width) / 2)}px`; this.box.style.top = `${Math.round((H - b.height) / 2)}px`;
      return true;
    }
    let r = target.getBoundingClientRect();
    // Dentro do celular, só vale a parte visível do que está em destaque
    const body = target.closest('.phone-body');
    const pad = 6;
    let x0 = r.left - pad, y0 = r.top - pad, x1 = r.right + pad, y1 = r.bottom + pad;
    if (body && target !== body) { const p = body.getBoundingClientRect(); y0 = Math.max(y0, p.top); y1 = Math.min(y1, p.bottom); }
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W, x1); y1 = Math.min(H, y1);
    set(this.dims[0], 0, 0, W, y0); set(this.dims[1], 0, y1, W, H - y1); set(this.dims[2], 0, y0, x0, y1 - y0); set(this.dims[3], x1, y0, W - x1, y1 - y0);
    set(this.cover, x0, y0, this.waiting || this.step.free ? 0 : x1 - x0, y1 - y0);
    this.ring.hidden = false;
    set(this.ring, x0, y0, x1 - x0, y1 - y0);
    const midX = Math.min(W - b.width - 10, Math.max(10, (x0 + x1 - b.width) / 2)), midY = Math.min(H - b.height - 10, Math.max(10, (y0 + y1 - b.height) / 2));
    const spots = [
      { side: 'abaixo', room: H - y1 - gap * 2 - b.height, x: midX, y: y1 + gap * 2 }, { side: 'acima', room: y0 - gap * 2 - b.height, x: midX, y: y0 - gap * 2 - b.height },
      { side: 'esquerda', room: x0 - gap * 2 - b.width, x: x0 - gap * 2 - b.width, y: midY }, { side: 'direita', room: W - x1 - gap * 2 - b.width, x: x1 + gap * 2, y: midY },
    ];
    const fits = spots.find((s) => s.room >= 4);
    const best = fits ?? (y0 > H - y1 ? { side: 'acima', x: midX, y: 6 } : { side: 'abaixo', x: midX, y: H - b.height - 6 });
    this.box.style.left = `${Math.round(best.x)}px`; this.box.style.top = `${Math.round(best.y)}px`;
    this.ring.dataset.side = best.side;
    return !!fits;
  }

  /** Chamado pela interface depois de cada mudança na tela. */
  check() {
    if (this.closed || this.checking) return;
    if (this.waiting && this.step.until()) {
      this.checking = true;
      const now = this.i;
      queueMicrotask(() => { this.checking = false; if (!this.closed && this.i === now) this.next(); });
    } else this.place();
  }

  /** Devolve a partida de verdade, intacta. */
  end(status) {
    if (this.closed) return;
    const { ui, real, keep } = this;
    this.closed = true;
    document.body.classList.remove('touring');
    clearInterval(this.timer);
    document.removeEventListener('focusin', this.keys);
    this.layer.remove();
    ui.tour = null;
    ui.game = real;
    ui.phone.app = keep.app; ui.phone.view = keep.view;
    ui.togglePhone(false);
    ui.avatar = null;
    if (!this.redo) real.setTutorial(status, 0);
    if (status === 'concluido' && !real.state.help.bank) real.noteHelp({ bank: true });
    ui.render();
    if (status === 'pulado' && !this.redo) ui.toast('Tutorial pulado. Para ver depois: Pausa, Refazer tutorial.');
    if (!ui.busy) ui.flow();
  }
}
