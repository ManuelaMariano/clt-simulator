/** Telas, cenário e fluxo da partida. A interface só lê o estado; quem muda é o motor. */
import { el, svg, button, effectChips } from './dom.js';
import { icon, drawPerson, drawDog, drawLogo, LOGO, VIEW, project } from './art.js';
import { PLACES, placeName, drawScene, drawSkyline, hotspot, standPoint } from './scenes.js';
import { Game } from './gameEngine.js';
import { ATTRIBUTES, ATTR_NAMES, BAD_WHEN_HIGH } from './gameState.js';
import { MONTHS, PERIODS, WEEKDAYS, agendaOf, hasBoss, isFlexible, isWorkday, monthOfYear, shiftPeriods, weekdayOf, yearOf } from './calendar.js';
import { committedThisMonth, formatMoney } from './economy.js';
import { showCreator, MODE_INFO } from './creator.js';
import { yearlyStats } from './endings.js';
import { OBJECTIVES } from './objectives.js';
import { jobTitle } from './career.js';
import { Phone } from './phone.js';
import { SLOTS } from './saveSystem.js';
import { downloadBlob, downloadImage, resultImage } from './shareImage.js';

const RARITY = { comum: 'Comum', incomum: 'Incomum', rara: 'Rara', lendaria: 'Lendária' };
const CATEGORY = { moradia: 'Moradia', contas: 'Contas', alimentacao: 'Alimentação', lazer: 'Lazer', compras: 'Compras', transporte: 'Transporte', saude: 'Saúde', casa: 'Casa', faculdade: 'Faculdade', familia: 'Família', juros: 'Juros e multas', negocio: 'Negócio', faltas: 'Faltas', outros: 'Outros' };
const $ = (sel) => document.querySelector(sel);

const PHRASES = ['Calculando quanto sobrou do salário...', 'Procurando vontade de trabalhar...', 'Parcelando a felicidade em 12 vezes...', 'Simulando um aumento que nunca vem...', 'Atualizando o saldo devedor...', 'Carregando mais uma reunião desnecessária...', 'Fingindo produtividade...', 'Esperando o PIX cair...', 'Negociando com a segunda-feira...', 'Calculando se vale a pena pedir demissão...'];

export class UI {
  constructor({ root, data, saves, settings, sound, achievements }) {
    Object.assign(this, { root, data, saves, settings, sound, achievements });
    this.game = null;
    this.busy = false;
    this.phone = new Phone(this);
    this.live = el('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
    document.body.append(this.live);
    this.applySettings();
    requestAnimationFrame((t) => this.#loop(t));
  }

  get still() { return !this.settings.motion; }

  applySettings() {
    document.documentElement.classList.toggle('no-motion', !this.settings.motion);
    document.documentElement.classList.toggle('big-text', this.settings.bigText);
    this.sound.apply();
    this.saves.writeJson('settings', this.settings);
    this.dirty = true;
  }

  /** Tela de carregamento, com uma frase diferente a cada vez. */
  loading(then) {
    const last = this.phrase;
    do { this.phrase = PHRASES[Math.floor(Math.random() * PHRASES.length)]; } while (this.phrase === last);
    const text = el('p', { role: 'status' }, this.phrase);
    this.screen('loading', el('div', {}, el('h1', {}, 'CLT SIMULATOR'), el('div', { class: 'load-bar', 'aria-hidden': 'true' }, el('i', {})), text));
    setTimeout(then, this.still ? 250 : 1100);
  }

  screen(name, ...children) {
    this.current = name;
    this.phoneOpen = false;
    this.root.replaceChildren(el('main', { class: `screen ${name}` }, children));
    this.dirty = true;
    window.scrollTo(0, 0);
  }

  // ---------- Avisos e janelas
  toast(text, kind = '', ico = null) {
    const node = el('div', { class: `toast ${kind}` }, ico ? icon(ico, 28) : null, el('div', {}, text));
    this.live.append(node);
    while (this.live.children.length > 4) this.live.firstChild.remove();
    setTimeout(() => node.remove(), kind === 'trophy' ? 5200 : 3200);
  }

  /** Janela modal nativa: prende o foco e devolve o valor escolhido. */
  dialog(build, { dismiss = true, cls = '' } = {}) {
    return new Promise((resolve) => {
      const box = el('dialog', { class: `modal ${cls}` });
      let value = null;
      const close = (v = null) => { value = v; box.close(); };
      box.append(...[build(close, box)].flat(Infinity).filter(Boolean));
      box.addEventListener('cancel', (e) => { if (!dismiss) e.preventDefault(); });
      box.addEventListener('keydown', (e) => { if (!dismiss && e.key === 'Escape') e.preventDefault(); });
      box.addEventListener('close', () => { box.remove(); resolve(value); });
      if (dismiss) box.addEventListener('click', (e) => { if (e.target === box) close(null); });
      document.body.append(box);
      box.showModal();
    });
  }
  confirm(text, yes = 'Confirmar', title = 'Tem certeza?') {
    return this.dialog((close) => [el('h2', {}, title), el('p', {}, text), el('div', { class: 'modal-actions' }, button('Voltar', () => close(false), { cls: 'ghost' }), button(yes, () => close(true), { cls: 'primary' }))]);
  }

  // ---------- Menu
  menu() {
    this.game = null;
    document.querySelector('.toasts')?.replaceChildren();
    const slots = SLOTS.map((n) => ({ n, ...this.saves.load(n) }));
    const last = this.saves.readJson('last', { slot: 0 }).slot;
    const resume = slots.find((s) => s.n === last && s.ok) ?? slots.find((s) => s.ok);
    this.menuCanvas = el('canvas', { width: 320, height: 200, class: 'menu-bg', 'aria-hidden': 'true' });
    this.screen('menu', this.menuCanvas, el('div', { class: 'menu-box' },
      el('h1', { class: 'logo', 'aria-label': 'CLT Simulator' }, this.logoCanvas = el('canvas', { width: LOGO.w, height: LOGO.h, 'aria-hidden': 'true' })),
      el('p', { class: 'tagline' }, 'Cansado, Liso e Tentando.'),
      el('nav', { class: 'menu-nav', 'aria-label': 'Menu principal' },
        resume ? button(`Continuar: ${resume.state.name}, dia ${resume.state.day}`, () => this.load(resume.n), { cls: 'primary', ico: 'play' }) : null,
        Object.entries(MODE_INFO).map(([id, [name, desc, ico]], i) => el('button', { type: 'button', class: `btn mode ${!resume && !i ? 'primary' : ''}`, data: { mode: id }, onClick: () => this.newGame(slots, id) }, icon(ico, 26), el('span', {}, name, el('small', {}, desc)))),
        el('div', { class: 'menu-more' },
        button('Partidas salvas', () => this.slotsDialog(), { ico: 'phone' }),
        button('Conquistas', () => this.achievementsDialog(), { ico: 'reputation' }),
        button('Como jogar', () => this.helpDialog(), { ico: 'book' }),
        button('Configurações', () => this.settingsDialog(), { ico: 'gear' }),
        button('Créditos', () => this.creditsDialog(), { ico: 'heart' })))));
  }

  async newGame(slots, mode) {
    let slot = slots.find((s) => s.empty)?.n;
    if (!slot) {
      slot = await this.dialog((close) => [el('h2', {}, 'Os três espaços estão cheios'), el('p', {}, 'Escolha qual partida substituir. Ela será apagada quando a nova começar.'), slots.map((s) => button(s.ok ? `Espaço ${s.n}: ${s.state.name}, dia ${s.state.day}` : `Espaço ${s.n}: corrompido`, () => close(s.n), { cls: 'wide' })), button('Voltar', () => close(null), { cls: 'ghost wide' })]);
      if (!slot) return;
    }
    showCreator(this, slot, mode);
  }

  load(slot) {
    const res = this.saves.load(slot);
    if (!res.ok) { this.toast(res.reason ?? 'Espaço vazio.', 'bad'); return; }
    if (res.recovered) this.toast('O save estava danificado. Recuperei a cópia anterior.', 'bad');
    if (res.migrated) this.toast('Partida da versão antiga convertida. Uma cópia do original ficou guardada.');
    this.loading(() => this.start(res.state, slot));
  }

  slotsDialog() {
    return this.dialog((close, box) => {
      const file = el('input', { type: 'file', accept: '.json,application/json', class: 'sr', 'aria-label': 'Arquivo de save' });
      let target = 1;
      file.addEventListener('change', async () => {
        const f = file.files[0];
        file.value = '';
        if (!f) return;
        const res = this.saves.importText(await f.text());
        if (!res.ok) { this.toast(res.reason, 'bad'); return; }
        this.toast(this.saves.save(target, res.state) ? (res.migrated ? 'Partida antiga importada e convertida!' : 'Partida importada!') : 'Não consegui salvar neste navegador.');
        draw();
      });
      const list = el('div', { class: 'slots' });
      const importTo = async (n, full) => { if (full && !(await this.confirm('Importar aqui apaga a partida deste espaço.', 'Importar'))) return; target = n; file.click(); };
      const draw = () => list.replaceChildren(...SLOTS.map((n) => {
        const s = this.saves.load(n);
        const head = s.ok ? [el('strong', {}, `${s.state.name} · mês ${s.state.month}, dia ${s.state.day}`), el('small', {}, `${jobTitle(s.state, this.data)} · ${formatMoney(s.state.moneyCents)} · ${this.data.config.difficulties[s.state.difficulty].name}`)] : [el('strong', {}, s.empty ? 'Espaço vazio' : 'Save corrompido'), el('small', {}, s.empty ? 'Pronto para um novo mês' : s.reason)];
        return el('div', { class: 'slot' }, el('b', { class: 'slot-n' }, n), el('div', { class: 'grow' }, head), el('div', { class: 'slot-actions' },
          s.ok ? button('Jogar', () => { close(); this.load(n); }, { cls: 'small primary' }) : null,
          s.ok ? button('Exportar', () => downloadBlob(new Blob([this.saves.exportText(s.state)], { type: 'application/json' }), `clt-simulator-espaco-${n}.json`), { cls: 'small' }) : null,
          button('Importar', () => importTo(n, !s.empty), { cls: 'small' }),
          s.empty ? null : button('Excluir', async () => { if (await this.confirm('Esta partida será apagada para sempre.', 'Excluir')) { this.saves.remove(n); draw(); } }, { cls: 'small danger' })));
      }));
      draw();
      return [el('h2', {}, 'Partidas salvas'), list, file, button('Fechar', () => close(), { cls: 'ghost wide' })];
    }).then(() => { if (this.current === 'menu') this.menu(); });
  }

  achievementsDialog() {
    const got = this.achievements;
    return this.dialog((close) => [el('h2', {}, `Conquistas (${Object.keys(got).length} de ${this.data.achievements.length})`),
      el('div', { class: 'trophies' }, this.data.achievements.map((a) => el('div', { class: `trophy ${got[a.id] ? `on ${a.rarity}` : ''}` }, icon(got[a.id] ? a.icon : 'lock', 30), el('div', {}, el('strong', {}, a.name), el('span', {}, a.desc), el('small', {}, got[a.id] ? `${RARITY[a.rarity]} · ${new Date(got[a.id]).toLocaleDateString('pt-BR')}` : RARITY[a.rarity]))))),
      button('Fechar', () => close(), { cls: 'ghost wide' })], { cls: 'wide' });
  }

  helpDialog() {
    const items = [['calendar', 'O mês', 'São 30 dias, com manhã, tarde e noite. Cada atividade mostra quanto tempo gasta e o que muda antes de você confirmar.'], ['work', 'Trabalho', 'Sua escala e seu turno definem quando você trabalha. No expediente, escolha como se comportar: dar o máximo, enrolar ou pedir aumento. Fazer outra coisa no horário de entrada conta como falta.'], ['trampos', 'TrampoJá', 'Mostra seus indicadores e o que falta para a promoção. Também tem vagas, entrevistas, propostas e bicos. As respostas demoram alguns dias.'], ['money', 'Dinheiro', 'O salário cai no dia 5. Contas vencidas ganham 10% de multa e mais 1% por dia. O cartão fecha no dia 20 e vence no 25.'], ['heart', 'Você', 'Fome e estresse devem ficar baixos; o resto, alto. Fome acima de 70 rouba energia e saúde. Produtividade e reputação muito baixas podem dar demissão, mas a vida continua sem emprego.'], ['phone', 'Celular', 'Contas, conversas, compras, vagas e provas ficam nos aplicativos.'], ['play', 'Piloto automático', 'Joga a sua rotina até o dia acabar ou aparecer uma decisão.'], ['star', 'Modos', 'No Desafio, são 30 dias com objetivos e nota. No Vida Adulta, os meses não acabam. Em Minha realidade, você usa seus próprios números.']];
    return this.dialog((close) => [el('h2', {}, 'Como jogar'), el('div', { class: 'help' }, items.map(([i, t, d]) => el('div', {}, icon(i, 30), el('p', {}, el('strong', {}, `${t}. `), d)))), el('p', { class: 'muted' }, 'Pelo teclado: Tab navega, Enter confirma, C abre o celular e P liga o piloto automático.'), button('Entendi', () => close(), { cls: 'primary wide' })]);
  }

  creditsDialog() {
    return this.dialog((close) => [el('h2', {}, 'Créditos'), el('p', {}, el('strong', {}, 'CLT Simulator: Cansado, Liso e Tentando'), ' é um projeto de Manuela Mariano, desenvolvido com auxílio de IA (Claude).'), el('p', {}, 'Pixel art, músicas e efeitos sonoros são originais e gerados por código.'), el('p', {}, 'Fontes: Jersey 15 e Atkinson Hyperlegible, ambas com licença SIL Open Font License 1.1.'), el('p', { class: 'muted' }, 'Pessoas, empresas e valores são fictícios. Qualquer semelhança com o seu extrato é coincidência. Ou não.'), button('Fechar', () => close(), { cls: 'ghost wide' })]);
  }

  settingsDialog() {
    const range = (key, label) => el('label', { class: 'field' }, `${label}: `, el('output', {}, `${this.settings[key]}%`), el('input', { type: 'range', min: 0, max: 100, step: 5, value: this.settings[key], onInput: (e) => { this.settings[key] = Number(e.target.value); e.target.previousElementSibling.textContent = `${e.target.value}%`; this.applySettings(); }, onChange: () => this.sound.play('ok') }));
    const check = (key, label) => el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: this.settings[key], onChange: (e) => { this.settings[key] = e.target.checked; this.applySettings(); } }), label);
    return this.dialog((close) => [el('h2', {}, 'Configurações'), range('sfx', 'Efeitos sonoros'), range('music', 'Música'), check('motion', 'Animações'), check('bigText', 'Texto maior'),
      button('Apagar conquistas', async () => { if (await this.confirm('Todas as conquistas serão apagadas. As partidas continuam salvas.', 'Apagar')) { for (const k of Object.keys(this.achievements)) delete this.achievements[k]; this.saves.writeJson('achievements', this.achievements); this.toast('Conquistas apagadas.'); } }, { cls: 'small danger' }),
      button('Fechar', () => close(), { cls: 'ghost wide' })]);
  }

  // ---------- Partida
  start(state, slot) {
    this.slot = slot;
    this.saves.writeJson('last', { slot });
    this.game = new Game(this.data, state, (s, unlocked) => this.#changed(s, unlocked));
    this.phone.app = null;
    this.phone.view = null;
    this.avatar = null;
    this.gameScreen();
    if (!state.tutorialDone && state.month === 1 && state.day === 1 && !state.pending.length) this.tutorial();
    else this.flow();
  }

  #changed(state, unlocked) {
    if (!this.saves.save(this.slot, state) && !this.warned) { this.warned = true; this.toast('Este navegador bloqueou o salvamento. Exporte a partida antes de sair.', 'bad'); }
    for (const id of unlocked) {
      const a = this.data.achievements.find((x) => x.id === id);
      if (state.mode === 'realidade') { this.toast([el('small', {}, 'Conquista só desta partida'), el('strong', {}, a.name)], '', a.icon); continue; }
      if (this.achievements[id]) continue;
      this.achievements[id] = new Date().toISOString();
      this.sound.play('achievement');
      this.toast([el('small', {}, `Conquista ${RARITY[a.rarity].toLowerCase()}`), el('strong', {}, a.name), el('span', {}, a.desc)], 'trophy', a.icon);
    }
    if (unlocked.length) this.saves.writeJson('achievements', this.achievements);
  }

  gameScreen() {
    this.stage = el('canvas', { width: VIEW.w, height: VIEW.h, class: 'stage-canvas', 'aria-hidden': 'true' });
    this.spots = el('div', { class: 'spots' });
    this.floats = el('div', { class: 'floats', 'aria-hidden': 'true' });
    this.phoneBox = el('section', { class: 'phone', 'aria-label': 'Celular' });
    this.screen('game',
      el('header', { class: 'hud' }),
      el('div', { class: 'play' }, el('div', { class: 'stage' }, this.stage, this.spots, this.floats, el('div', { class: 'place-name' })), el('section', { class: 'attrs', 'aria-label': 'Atributos' }), el('nav', { class: 'map', 'aria-label': 'Lugares' }), el('section', { class: 'actions', 'aria-label': 'Atividades deste lugar' })),
      el('div', { class: 'phone-wrap' }, this.phoneBox),
      el('button', { type: 'button', class: 'phone-fab', 'aria-label': 'Abrir o celular', onClick: () => this.togglePhone() }, icon('phone', 34)));
    this.render();
  }

  togglePhone(open = !this.phoneOpen) { this.phoneOpen = open; $('.phone-wrap')?.classList.toggle('open', open); if (open) { this.sound.play('phone'); this.phoneBox.querySelector('button')?.focus(); } this.dirty = true; }

  render() {
    if (this.current !== 'game') return;
    const s = this.game.state;
    const keep = document.activeElement?.dataset?.key;
    const { config } = this.data;
    const waiting = hasBoss(s) && !s.salaryMonths.includes(s.month) && s.day <= this.data.config.salaryDay + 2;
    const left = s.moneyCents - committedThisMonth(s) + (waiting ? Math.round(s.job.salaryCents * Math.min(1, Math.max(0, (s.month - 1) * 30 + this.data.config.salaryDay - s.job.startAbs) / 30)) : 0);
    const today = agendaOf(s, this.data, s.day).filter((a) => !a.paid).sort((a, b) => (b.type === 'trabalho') - (a.type === 'trabalho'));
    $('.hud').replaceChildren(
      el('div', { class: 'date' }, el('b', {}, `Dia ${s.day}`), el('span', {}, `${WEEKDAYS[weekdayOf(s.month, s.day)]} · ${MONTHS[monthOfYear(s.month) - 1]}${s.month > 12 ? `, ano ${yearOf(s.month)}` : ''}`), el('div', { class: 'periods' }, PERIODS.map((p, i) => el('span', { class: i === s.period ? 'on' : i < s.period ? 'done' : '', 'aria-current': i === s.period ? 'time' : undefined }, icon(['sun', 'sun', 'moon'][i], 14), p)))),
      el('div', { class: 'wallet' }, el('b', {}, formatMoney(s.moneyCents)), el('small', { class: left < 0 ? 'neg' : 'pos' }, `${formatMoney(left)} ${waiting ? 'com o salário e as contas' : 'depois das contas'}`)),
      el('div', { class: 'today' }, today.length ? today.slice(0, 3).map((a) => el('span', { class: `pill ${a.type}` }, a.text)) : el('span', { class: 'pill' }, s.job.active && !hasBoss(s) ? 'Você faz seu horário' : 'Dia livre')),
      el('div', { class: 'hud-actions' }, button('Automático', () => this.autopilot(), { cls: 'small', ico: 'play', 'aria-label': 'Piloto automático' }), button('Pausa', () => this.pause(), { cls: 'small ghost', ico: 'gear' })));
    $('.attrs').replaceChildren(...ATTRIBUTES.map((k) => { const v = s.attrs[k]; const bad = BAD_WHEN_HIGH.has(k) ? v >= 70 : ['knowledge'].includes(k) ? false : v <= 25; return el('div', { class: `attr ${bad ? 'alert' : ''}` }, icon(k, 20), el('span', {}, ATTR_NAMES[k]), el('b', {}, String(v)), el('div', { class: `bar ${BAD_WHEN_HIGH.has(k) ? 'inv' : ''}`, role: 'meter', 'aria-label': ATTR_NAMES[k], 'aria-valuenow': v, 'aria-valuemin': 0, 'aria-valuemax': 100 }, el('i', { style: `width:${v}%` }))); }));
    $('.map').replaceChildren(...Object.entries(PLACES).map(([id, p]) => el('button', { type: 'button', class: `place ${s.place === id ? 'on' : ''}`, data: { key: `place-${id}` }, 'aria-current': s.place === id ? 'true' : undefined, onClick: () => this.go(id) }, icon(p.icon, 22), el('span', {}, placeName(s, id)))));
    $('.place-name').textContent = placeName(s, s.place);
    $('.actions').replaceChildren(...this.game.activities(s.place).sort((a, b) => b.ok - a.ok).map((a) => this.actionCard(a)));
    this.#spots();
    this.renderPhone();
    if (keep) document.querySelector(`[data-key="${keep}"]`)?.focus({ preventScroll: true });
    if (config && !this.avatar) this.#resetAvatar();
    this.dirty = true;
  }

  actionCard({ act, ok, reason, effects, periods }, after) {
    const names = Object.fromEntries(this.data.npcs.map((n) => [n.id, n.name]));
    return el('button', { type: 'button', class: 'action', disabled: !ok, data: { key: `act-${act.id}` }, onClick: () => { after?.(); if (act.job) this.workDialog(); else this.doActivity(act, periods, effects); } },
      el('span', { class: 'action-top' }, el('strong', {}, act.name), el('em', {}, periods ? `${periods} período${periods > 1 ? 's' : ''}` : 'na hora')), el('small', {}, act.desc), effectChips(effects, names), act.sleep ? el('small', {}, `Você acorda com cerca de ${act.sleep > 48 ? 'mais' : 'menos'} energia que o normal.`) : null, ok ? null : el('small', { class: 'why' }, reason));
  }

  renderPhone(reset = false) {
    if (!this.phoneBox || this.current !== 'game') return;
    const top = reset ? 0 : this.phoneBox.querySelector('.phone-body')?.scrollTop ?? 0;
    this.phoneBox.replaceChildren(...this.phone.render().filter(Boolean), el('button', { type: 'button', class: 'phone-close', 'aria-label': 'Fechar o celular', onClick: () => this.togglePhone(false) }, '×'));
    this.phoneBox.querySelector('.phone-body').scrollTop = top;
    const n = this.game.state.chat.inbox.length;
    $('.phone-fab')?.classList.toggle('ping', n > 0);
    this.tour?.check();
  }

  #resetAvatar() { const [x, y] = PLACES[this.game.state.place].spawn; this.avatar = { x, y, tx: x, ty: y, walking: false, flip: false }; }

  go(place) {
    if (this.busy || this.game.state.place === place) return;
    this.sound.play('step');
    this.game.set('place', place);
    this.avatar = null;
    this.render();
    if (!this.still) { this.stage.classList.remove('enter'); void this.stage.offsetWidth; this.stage.classList.add('enter'); }
  }

  #spots() {
    const s = this.game.state;
    const scene = PLACES[s.place];
    const here = new Set(this.game.activities(s.place).map((a) => a.act.id));
    this.spots.replaceChildren(...scene.objects.filter((o) => o.acts.some((a) => here.has(a))).map((o) => {
      const r = hotspot(o);
      return el('button', { type: 'button', class: 'spot', 'aria-label': `${o.name}: ver atividades`, data: { key: `spot-${o.name}` }, style: `left:${(r.x / VIEW.w) * 100}%;top:${(r.y / VIEW.h) * 100}%;width:${(r.w / VIEW.w) * 100}%;height:${(r.h / VIEW.h) * 100}%`, onClick: () => this.#touch(o) }, el('span', {}, o.name));
    }));
  }

  async #touch(o) {
    if (this.busy) return;
    const [x, y] = standPoint(o);
    await this.#walk(x, y);
    const list = this.game.activities(this.game.state.place).filter((a) => o.acts.includes(a.act.id));
    if (this.current !== 'game') return;
    await this.dialog((close) => [el('h2', {}, o.name), el('div', { class: 'actions in-modal' }, list.map((a) => this.actionCard(a, () => close()))), button('Voltar', () => close(), { cls: 'ghost wide' })]);
  }

  #walk(x, y) {
    if (!this.avatar) this.#resetAvatar();
    const a = this.avatar;
    const [sx] = project(a.x, a.y), [ex] = project(x, y);
    Object.assign(a, { tx: x, ty: y, flip: ex < sx });
    if (this.still) { a.x = x; a.y = y; this.dirty = true; return Promise.resolve(); }
    a.walking = true;
    return new Promise((resolve) => { a.done = resolve; setTimeout(resolve, 1400); });
  }

  #skipsWork(periods) {
    const s = this.game.state;
    if (!periods || !isWorkday(s, this.data) || s.limits.day.trabalhar) return false;
    if (isFlexible(s.job)) return s.period + periods > 2;
    const [first] = shiftPeriods(s.job);
    return first >= s.period && first < s.period + periods;
  }
  #warnAbsence() {
    const s = this.game.state;
    return this.confirm(`Você vai faltar ao trabalho: perde reputação e ${formatMoney(Math.round(s.job.salaryCents / 30))} de desconto.`, 'Faltar mesmo assim', 'Seu turno é agora');
  }

  async doActivity(act, periods, effects) {
    if (this.busy) return;
    if (!act.job && this.#skipsWork(periods) && !(await this.#warnAbsence())) return;
    const cost = -(effects.moneyCents ?? 0);
    if (cost > this.game.state.moneyCents && !(await this.confirm(`Seu saldo não cobre ${formatMoney(cost)}. A compra vai para o cartão de crédito.`, 'Usar o cartão', 'Crédito?'))) return;
    await this.run(() => this.game.perform(act.id), { done: act.name });
  }

  /** Executa uma ação com trava contra clique duplo, som, animação e próximo passo. */
  async run(fn, { sfx, done, quiet = false, confirm = null, then = null, showText = false, skipsWork = false } = {}) {
    if (this.busy) return null;
    this.busy = true;
    try {
      if (confirm && !(await this.confirm(confirm))) return null;
      if (skipsWork && this.#skipsWork(1) && !(await this.#warnAbsence())) return null;
      const before = this.game.state;
      let res;
      try { res = fn(); } catch (error) { console.error(error); this.toast('Algo deu errado e nada foi alterado.', 'bad'); return null; }
      if (!res.ok) { this.sound.play('bad'); this.toast(res.reason, 'bad'); return res; }
      this.sound.play(sfx ?? (res.effects?.moneyCents > 0 ? 'money' : 'ok'));
      if (res.effects && !quiet) this.#float(res.effects);
      if (done || showText) this.toast(showText ? res.text : done);
      if (res.note) this.toast(res.note.text, res.note.bad ? 'bad' : '');
      if (res.paid?.method === 'credit') this.toast('Foi para o cartão de crédito.');
      if (res.paid?.method === 'debt') this.toast(`Faltou dinheiro: ${formatMoney(res.paid.debtCents)} virou dívida.`, 'bad');
      this.render();
      then?.(res);
      const after = this.game.state;
      if (after.summary || after.pending.length || after.finished || after.period !== before.period) { await this.#pause(quiet ? 50 : 420); }
      return res;
    } finally {
      this.busy = false;
      this.flow();
    }
  }
  #pause(ms) { return new Promise((r) => setTimeout(r, this.still ? 0 : ms)); }

  #float(fx) {
    if (this.still) return;
    const list = [...effectChips(fx).children].slice(0, 5);
    list.forEach((chip, i) => { chip.classList.add('float'); chip.style.cssText = `--d:${i * 90}ms;left:${22 + i * 12}%`; this.floats.append(chip); setTimeout(() => chip.remove(), 1700 + i * 90); });
  }

  /** Depois de cada ação: resumo do dia, evento pendente ou fim do mês, nessa ordem. */
  async flow() {
    if (this.busy || this.flowing || this.current !== 'game' || this.tour) return;
    this.flowing = true;
    try {
      while (this.current === 'game' && this.game) {
        const s = this.game.state;
        if (s.summary) { await this.#daySummary(s.summary); this.game.clearSummary(); this.avatar = null; this.render(); continue; }
        if (s.finished) { this.ending(); break; }
        if (s.market.interview) { await this.#interview(); this.render(); continue; }
        if (s.pending.length) { await this.#event(); this.render(); continue; }
        break;
      }
    } finally { this.flowing = false; }
  }

  #daySummary(sum) {
    this.sound.play('day');
    return this.dialog((close) => [el('h2', {}, `Fim do dia ${sum.day}`), el('div', { class: 'sum' }, el('div', {}, el('small', {}, 'Entrou'), el('b', { class: 'pos' }, formatMoney(sum.incomeCents))), el('div', {}, el('small', {}, 'Saiu'), el('b', { class: 'neg' }, formatMoney(sum.spentCents))), el('div', {}, el('small', {}, 'Saldo'), el('b', {}, formatMoney(sum.balanceCents)))),
      el('p', { class: 'muted' }, 'Seu dia, já contando a noite de sono:'), effectChips(sum.attrs), sum.notes.length ? el('ul', { class: 'plain' }, sum.notes.map((n) => el('li', {}, n))) : null, button(sum.day >= this.data.config.days ? 'Ver como foi o mês' : 'Próximo dia', () => close(), { cls: 'primary wide', autofocus: true })], { dismiss: false });
  }

  #event() {
    this.sound.play('event');
    const ev = this.game.currentEvent();
    const names = Object.fromEntries(this.data.npcs.map((n) => [n.id, n.name]));
    return this.dialog((close, box) => {
      const choose = (i) => {
        if (box.dataset.done) return;
        box.dataset.done = '1';
        const res = this.game.choose(i);
        if (!res.ok) { delete box.dataset.done; this.toast(res.reason, 'bad'); return; }
        const total = ATTRIBUTES.reduce((t, k) => t + (res.effects[k] ?? 0) * (BAD_WHEN_HIGH.has(k) ? -1 : 1), 0) + (res.effects.moneyCents ?? 0) / 500;
        this.sound.play(total < 0 ? 'bad' : 'ok');
        box.replaceChildren(...[el('h2', {}, ev.title), el('p', { class: 'result' }, res.result), effectChips(res.effects), res.paid?.debtCents ? el('p', { class: 'neg' }, `Faltou dinheiro: ${formatMoney(res.paid.debtCents)} virou dívida.`) : null, button('Continuar', () => close(), { cls: 'primary wide' })].filter(Boolean));
        box.querySelector('button').focus();
        this.render();
      };
      return [el('div', { class: `event-tag ${ev.tone}` }, icon({ trabalho: 'work', faculdade: 'faculdade', familia: 'home', relacionamentos: 'heart', amizades: 'social', saude: 'health', financas: 'money', transporte: 'bus', sorte: 'star', casa: 'home', imprevistos: 'dice', vida_social: 'party' }[ev.category], 22), { trabalho: 'Trabalho', faculdade: 'Faculdade', familia: 'Família', relacionamentos: 'Coração', amizades: 'Amizade', saude: 'Saúde', financas: 'Dinheiro', transporte: 'Transporte', sorte: 'Sorte', casa: 'Casa', imprevistos: 'Caos', vida_social: 'Rolê' }[ev.category]),
        el('h2', {}, ev.title), el('p', {}, ev.description),
        el('div', { class: 'choices' }, ev.options.map((o, i) => el('button', { type: 'button', class: 'choice', disabled: !o.ok, onClick: () => choose(i) }, el('strong', {}, o.text), o.risk ? el('span', { class: 'chip risk' }, icon('dice', 14), 'Arriscado: resultado incerto') : effectChips(o.preview, names), o.ok ? null : el('small', { class: 'why' }, o.reason))))];
    }, { dismiss: false, cls: 'event' });
  }

  /** Escolha do comportamento no expediente. "Repetir sempre" guarda a escolha e não pergunta mais. */
  async workDialog() {
    if (this.busy) return;
    const s = this.game.state;
    const act = this.data.activities.find((a) => a.job);
    const options = this.game.behaviors();
    const saved = options.find((b) => b.id === s.routine.work);
    if (!s.routine.ask && saved?.ok) { await this.run(() => this.game.perform(act.id, { behavior: saved.id }), { done: saved.name }); return; }
    let ask = true;
    const names = Object.fromEntries(this.data.npcs.map((n) => [n.id, n.name]));
    const id = await this.dialog((close) => [el('h2', {}, 'Como vai ser o expediente?'), s.attrs.energy < 15 ? el('p', { class: 'neg' }, 'Você está exausto(a). Trabalhar assim custa saúde.') : null,
      el('div', { class: 'choices' }, options.map((b) => el('button', { type: 'button', class: `choice ${b.id === s.routine.work ? 'last' : ''}`, disabled: !b.ok, data: { behavior: b.id }, onClick: () => close(b.id) }, el('strong', {}, b.name), el('small', {}, b.desc), effectChips(b.preview, names), b.risk ? el('span', { class: 'chip risk' }, icon('dice', 14), `${Math.round(b.risk.chance * 100 * this.data.config.difficulties[s.difficulty].pressure)}% de chance de dar problema`) : null, b.raise ? el('span', { class: 'chip risk' }, icon('dice', 14), 'Depende do chefe, da produtividade e da reputação') : null, b.ok ? null : el('small', { class: 'why' }, b.reason)))),
      el('label', { class: 'check' }, el('input', { type: 'checkbox', onChange: (e) => { ask = !e.target.checked; } }), 'Repetir sempre e não perguntar mais (dá para mudar no Automático)'), button('Voltar', () => close(null), { cls: 'ghost wide' })], { cls: 'event' });
    if (!id) return;
    if (id !== 'aumento') this.game.set('routine', { work: id, ask });
    await this.run(() => this.game.perform(act.id, { behavior: id }), { done: options.find((b) => b.id === id).name });
  }

  /** Entrevista: quatro perguntas seguidas. Continua de onde parou se a página recarregar. */
  #interview() {
    this.sound.play('event');
    return this.dialog((close, box) => {
      const draw = () => {
        const talk = this.game.state.market.interview;
        const q = this.data.interviews.find((x) => x.id === talk.questions[talk.index]);
        box.replaceChildren(el('div', { class: 'event-tag' }, icon('trampos', 22), `Entrevista: pergunta ${talk.index + 1} de ${talk.questions.length}`), el('p', { class: 'recruiter' }, talk.reply || 'A recrutadora sorriu e abriu uma pasta com o seu nome.'), el('h2', {}, q.question),
          el('div', { class: 'choices' }, q.options.map((o, i) => el('button', { type: 'button', class: 'choice', onClick: () => pick(i) }, el('strong', {}, o.text)))));
        box.querySelector('.choice').focus();
      };
      const pick = (i) => {
        const res = this.game.answer(i);
        if (!res.ok) { this.toast(res.reason, 'bad'); return; }
        this.sound.play('click');
        if (!res.done) { draw(); return; }
        box.replaceChildren(el('h2', {}, 'Fim da entrevista'), el('p', { class: 'recruiter' }, res.reply), el('p', { class: 'result' }, res.text), el('p', { class: 'muted' }, 'A resposta chega em alguns dias, no TrampoJá.'), button('Continuar', () => close(), { cls: 'primary wide' }));
        box.querySelector('button').focus();
      };
      queueMicrotask(draw);
      return [el('p', {}, 'Um momento...')];
    }, { dismiss: false, cls: 'event' });
  }

  historyDialog() {
    const { months } = this.game.state;
    const years = yearlyStats(months);
    const max = Math.max(1, ...months.map((m) => Math.abs(m.netCents)));
    return this.dialog((close) => [el('h2', {}, 'Seu histórico'), months.length ? [el('h3', {}, 'Por ano'), years.map((y) => el('p', {}, el('strong', {}, `Ano ${y.year} (${y.months} ${y.months === 1 ? 'mês' : 'meses'}): `), `recebeu ${formatMoney(y.incomeCents)}, gastou ${formatMoney(y.spentCents)}, trabalhou ${y.workedDays} dias e atrasou ${y.lateBills} conta(s). Patrimônio: ${formatMoney(y.netCents)}.${y.firstSalaryCents && y.salaryCents ? ` Salário: de ${formatMoney(y.firstSalaryCents)} para ${formatMoney(y.salaryCents)}.` : ''}`)),
      el('h3', {}, 'Patrimônio por mês'), el('div', { class: 'bars' }, months.slice(-24).map((m) => el('div', { class: 'bar-row' }, el('span', { title: m.title }, `Mês ${m.month}`), el('div', {}, el('i', { class: m.netCents < 0 ? 'minus' : '', style: `width:${Math.max(2, (Math.abs(m.netCents) / max) * 100)}%` })), el('b', {}, formatMoney(m.netCents)))))] : el('p', { class: 'muted' }, 'O histórico aparece quando o primeiro mês terminar.'), button('Fechar', () => close(), { cls: 'ghost wide' })], { cls: 'wide' });
  }

  async autopilot() {
    if (this.busy) return;
    const s = this.game.state;
    const r = { ...s.routine };
    let days = 1;
    const go = await this.dialog((close) => [el('h2', {}, 'Piloto automático'), el('p', {}, 'Trabalha no horário, come quando bate a fome e segue a sua noite. Para se aparecer uma decisão.'),
      el('label', { class: 'field' }, 'À noite, quero', el('select', { onChange: (e) => { r.night = e.target.value; } }, [['descansar', 'dormir cedo'], ['estudar', 'ir à aula ou estudar'], ['treinar', 'treinar'], ['lazer', 'ficar de boa em casa'], ['freela', 'fazer freelance']].map(([v, t]) => el('option', { value: v, selected: r.night === v }, t)))),
      hasBoss(s) ? el('label', { class: 'field' }, 'No trabalho, quero', el('select', { onChange: (e) => { r.work = e.target.value; } }, this.data.jobs.behaviors.filter((b) => !b.raise).map((b) => el('option', { value: b.id, selected: r.work === b.id }, b.name.toLowerCase())))) : null,
      el('label', { class: 'field' }, 'Jogar', el('select', { data: { days: 1 }, onChange: (e) => { days = Number(e.target.value); } }, [[1, 'só este dia'], [7, 'até 7 dias'], [30, 'até o fim do mês']].map(([v, t]) => el('option', { value: v }, t)))),
      hasBoss(s) ? el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: r.ask, onChange: (e) => { r.ask = e.target.checked; } }), 'Perguntar como trabalhar quando eu jogar sem o automático') : null,
      el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: r.eat, onChange: (e) => { r.eat = e.target.checked; } }), 'Cozinhar quando estiver com fome'), el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: r.pay, onChange: (e) => { r.pay = e.target.checked; } }), 'Pagar as contas que vencem hoje'),
      el('div', { class: 'modal-actions' }, button('Voltar', () => close(false), { cls: 'ghost' }), button('Jogar', () => close(true), { cls: 'primary', ico: 'play' }))]);
    if (!go) return;
    this.game.set('routine', r);
    await this.run(() => (days > 1 ? this.game.autoDays(days) : this.game.autoDay()), { quiet: true, then: (res) => this.toast(`Rotina: ${[...new Set(res.log)].join(', ')}.`) });
  }

  pause() {
    return this.dialog((close) => [el('h2', {}, 'Pausa'), el('p', {}, `${MODE_INFO[this.game.state.mode][0]}. ${this.game.state.name}, ${jobTitle(this.game.state, this.data)}. Seed: ${this.game.state.seed}`),
      button('Salvar agora', () => { this.toast(this.saves.save(this.slot, this.game.state) ? 'Partida salva.' : 'O navegador bloqueou o salvamento.'); }, { cls: 'wide', ico: 'star' }),
      button('Exportar partida', () => downloadBlob(new Blob([this.saves.exportText(this.game.state)], { type: 'application/json' }), `clt-simulator-${this.slot}.json`), { cls: 'wide', ico: 'phone' }),
      button('Histórico', () => this.historyDialog(), { cls: 'wide', ico: 'calendar' }), button('Conquistas', () => this.achievementsDialog(), { cls: 'wide', ico: 'reputation' }), button('Como jogar', () => this.helpDialog(), { cls: 'wide', ico: 'book' }), button('Configurações', () => this.settingsDialog(), { cls: 'wide', ico: 'gear' }),
      button('Sair para o menu', () => { close(); this.menu(); }, { cls: 'wide', ico: 'home' }), button('Voltar ao jogo', () => close(), { cls: 'primary wide', ico: 'play' })]);
  }

  // ---------- Tutorial
  tutorial() {
    const steps = [
      { text: `Oi, ${this.game.state.name}! Sua missão é fechar o mês com as contas pagas e a cabeça no lugar. Vamos dar uma volta?` },
      { sel: '.hud', text: 'Aqui ficam o dia, o período e o dinheiro. O valor menor é a previsão: conta o salário do dia 5 e desconta os boletos do mês.' },
      { sel: '.attrs', text: 'Estes são seus atributos. Fome e estresse precisam ficar baixos. O resto, alto.' },
      { sel: '[data-key="place-supermercado"]', text: 'Sua vez: toque em Supermercado.', until: () => this.game.state.place === 'supermercado' },
      { sel: '[data-key="act-mercado"]', text: 'Cada atividade mostra o que vai mudar. Faça as compras: comida em casa é o segredo do adulto funcional.', until: () => !!this.game.state.limits.day.mercado },
      { sel: '.phone-wrap', before: () => this.togglePhone(true), text: 'Este é seu celular. Abra o Banco do Sofrimento.', until: () => this.phone.app === 'banco' },
      { sel: '.hud-actions', before: () => this.togglePhone(false), text: 'Cansou da rotina? O Automático joga o dia por você e para quando algo acontece.' },
      { text: hasBoss(this.game.state) ? 'É isso! Cumpra sua escala, coma, durma e desconfie de "vai ser baratinho". Boa sorte!' : 'É isso! Vagas e bicos ficam no TrampoJá. Coma, durma e desconfie de "vai ser baratinho". Boa sorte!' },
    ];
    let i = -1;
    const box = el('div', { class: 'coach', role: 'dialog', 'aria-label': 'Tutorial' });
    document.body.append(box);
    const end = () => { document.querySelectorAll('.lit').forEach((n) => n.classList.remove('lit')); box.remove(); this.tour = null; this.game.set('tutorialDone', true); this.togglePhone(false); this.render(); this.flow(); };
    const light = () => { document.querySelectorAll('.lit').forEach((n) => n.classList.remove('lit')); const t = steps[i]?.sel && $(steps[i].sel); if (t) t.classList.add('lit'); return t; };
    const next = () => {
      i += 1;
      if (i >= steps.length) return end();
      steps[i].before?.();
      const target = light();
      target?.scrollIntoView({ block: 'center', behavior: this.still ? 'auto' : 'smooth' });
      box.classList.toggle('top', !!target && ['.phone-wrap', '[data-key="act-mercado"]', '[data-key="place-supermercado"]'].includes(steps[i].sel));
      box.replaceChildren(el('canvas', { width: 22, height: 38, class: 'coach-face', 'aria-hidden': 'true' }), el('div', {}, el('p', {}, steps[i].text), el('div', { class: 'modal-actions' }, el('small', {}, `${i + 1} de ${steps.length}`), button('Pular tutorial', end, { cls: 'small ghost' }), steps[i].until ? null : button(i === steps.length - 1 ? 'Começar!' : 'Próximo', next, { cls: 'small primary' }))));
      drawPerson(box.querySelector('canvas').getContext('2d'), 11, 36, this.data.npcs[0].look, { t: 900, mood: 'feliz', shadow: false });
      if (!steps[i].until) box.querySelector('.primary').focus({ preventScroll: true });
      return null;
    };
    this.tour = { check: () => { light(); if (steps[i]?.until?.()) { const now = i; queueMicrotask(() => { if (i === now) next(); }); } } };
    next();
  }

  // ---------- Fim do mês
  ending() {
    const s = this.game.state;
    const r = this.game.retrospective();
    this.sound.play(r.victory ? 'achievement' : 'bad');
    const art = el('canvas', { width: VIEW.w, height: VIEW.h, class: 'end-art', 'aria-hidden': 'true' });
    drawScene(art.getContext('2d'), r.victory ? 'praca' : 'quarto', { ...s, period: r.victory ? 0 : 2 }, this.data, { x: 6, y: 6.6 }, 900, r.victory ? 'feliz' : 'triste', true);
    const stat = (v, l) => el('div', { class: 'stat' }, el('b', {}, v), el('small', {}, l));
    const exams = Object.values(r.exams);
    this.screen('end', el('section', { class: `end-hero ${r.victory ? 'win' : 'lose'}` }, art, el('div', {}, el('p', { class: 'event-tag' }, `${s.mode === 'desafio' ? 'Fim do desafio' : `Fim de ${MONTHS[monthOfYear(s.month) - 1].toLowerCase()}`}: ${r.victory ? 'no azul' : 'no vermelho'}`), el('h1', {}, r.title), el('p', {}, r.text))),
      r.score ? el('section', { class: 'score' }, el('div', { class: `rank ${r.score.rank}`, role: 'img', 'aria-label': `Nota ${r.score.rank}` }, r.score.rank), el('div', {}, el('h2', {}, `${r.score.total} pontos de 1.000`), el('div', { class: 'chips' }, Object.entries(r.score.parts).map(([k, v]) => el('span', { class: 'chip' }, `${k[0].toUpperCase()}${k.slice(1)}: ${v}`))), el('ul', { class: 'plain checks' }, s.objectives.map((id) => { const ok = r.score.done.includes(id); return el('li', { class: ok ? 'pos' : 'neg' }, `${ok ? '✓' : '✗'} ${OBJECTIVES[id].text}`); })))) : null,
      el('section', { class: 'stats' }, stat(formatMoney(r.incomeCents), 'recebidos'), stat(formatMoney(r.spentCents), 'gastos'), stat(formatMoney(r.leftCents), 'na conta e na reserva'), stat(formatMoney(r.netCents), 'saldo, já com as dívidas'), stat(r.workedDays, r.workedDays === 1 ? 'dia trabalhado' : 'dias trabalhados'), stat(`${r.studyHours} h`, 'de estudo'), stat(r.roles, r.roles === 1 ? 'rolê' : 'rolês'), stat(exams.length ? (exams.reduce((a, b) => a + b, 0) / exams.length).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '--', 'média na faculdade')),
      el('section', { class: 'charts' }, el('figure', {}, el('figcaption', {}, 'Seu dinheiro dia a dia (conta e reserva)'), lineChart(r.history)), el('figure', {}, el('figcaption', {}, r.categories.length ? `Para onde foi: ${CATEGORY[r.categories[0][0]] ?? 'Outros'} liderou` : 'Você não gastou nada. Como?'), barChart(r.categories))),
      el('section', { class: 'two' }, el('div', {}, el('h2', {}, 'Decisões que pesaram'), r.decisions.length ? el('ul', { class: 'plain' }, r.decisions.map((d) => el('li', {}, el('strong', {}, `Dia ${d.day}: ${d.title}. `), `${d.choice}: ${d.result}`))) : el('p', {}, 'Um mês sem grandes emoções.')),
        el('div', {}, el('h2', {}, 'Você mudou'), el('ul', { class: 'plain evo' }, ATTRIBUTES.map((k) => { const d = r.attrs[k] - r.startAttrs[k]; const good = BAD_WHEN_HIGH.has(k) ? d <= 0 : d >= 0; return el('li', {}, icon(k, 18), ` ${ATTR_NAMES[k]}: ${r.startAttrs[k]} → ${r.attrs[k]} `, el('b', { class: good ? 'pos' : 'neg' }, `${d > 0 ? '+' : ''}${d}`)); })))),
      el('section', {}, el('h2', {}, `Conquistas desta partida (${r.unlocked.length})`), el('div', { class: 'trophies' }, r.unlocked.map((id) => { const a = this.data.achievements.find((x) => x.id === id); return el('div', { class: `trophy on ${a.rarity}` }, icon(a.icon, 30), el('div', {}, el('strong', {}, a.name), el('span', {}, a.desc))); }))),
      el('div', { class: 'end-go' }, button('Baixar imagem do resultado', async (e) => { const b = e.currentTarget; b.disabled = true; try { await downloadImage(await resultImage(s, this.data, r), 'clt-simulator-resultado.png'); this.toast('Imagem pronta para postar.'); } catch (err) { this.toast(err.message, 'bad'); } b.disabled = false; }, { cls: 'primary', ico: 'star' }),
        button(s.mode === 'desafio' ? 'Continuar no Vida Adulta' : 'Encarar mais um mês', () => { const res = this.game.nextMonth(); if (!res.ok) { this.toast(res.reason, 'bad'); return; } this.avatar = null; this.loading(() => { this.gameScreen(); this.flow(); }); }, { ico: 'calendar' }), button('Histórico', () => this.historyDialog(), { ico: 'book' }), button('Menu principal', () => this.menu(), { cls: 'ghost', ico: 'home' })));
  }

  // ---------- Desenho contínuo
  mood() {
    const a = this.game.state.attrs;
    if (a.stress >= 70) return 'estressado';
    if (a.energy <= 25) return 'cansado';
    if (a.happiness <= 30) return 'triste';
    return a.happiness >= 65 ? 'feliz' : 'normal';
  }

  #loop(t) {
    requestAnimationFrame((n) => this.#loop(n));
    if (document.hidden || (this.still && !this.dirty) || (!this.dirty && t - (this.lastDraw ?? 0) < 45)) return;
    const dt = Math.min(80, t - (this.lastDraw ?? t));
    this.lastDraw = t;
    this.dirty = false;
    const time = this.still ? 900 : t;
    if (this.current === 'menu' && this.menuCanvas) this.#drawMenu(this.menuCanvas.getContext('2d'), time);
    if (this.current === 'creator' && this.previewCanvas) { const c = this.previewCanvas.getContext('2d'); c.clearRect(0, 0, 44, 50); drawPerson(c, 22, 45, this.preview.look, { t: time, mood: 'feliz' }); }
    if (this.current === 'game' && this.stage && this.game) {
      const a = this.avatar;
      if (a?.walking) {
        const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy), step = dt * 0.0085;
        if (d <= step) { Object.assign(a, { x: a.tx, y: a.ty, walking: false }); a.done?.(); } else { a.x += (dx / d) * step; a.y += (dy / d) * step; }
      }
      drawScene(this.stage.getContext('2d'), this.game.state.place, this.game.state, this.data, a, time, this.mood(), this.still);
    }
  }

  #drawMenu(ctx, t) {
    drawLogo(this.logoCanvas.getContext('2d'), t);
    drawSkyline(ctx, 1, t, 320, 142, t / 60);
    ctx.fillStyle = '#d9cdb8'; ctx.fillRect(0, 142, 320, 20);
    ctx.fillStyle = '#b5a88f'; for (let i = 0; i < 9; i++) ctx.fillRect(((i * 40 - (t / 60) % 40)), 142, 1, 20);
    ctx.fillStyle = '#4a4a5e'; ctx.fillRect(0, 162, 320, 38);
    ctx.fillStyle = '#ffc93c'; for (let i = 0; i < 8; i++) ctx.fillRect(i * 48 - (t / 60) % 48, 180, 24, 2);
    // Poste e fios
    ctx.fillStyle = '#38305a'; const px = 320 - ((t / 60) % 360); ctx.fillRect(px, 70, 4, 74); ctx.fillRect(px - 12, 78, 28, 3); ctx.fillRect(0, 82, 320, 1); ctx.fillRect(0, 88, 320, 1);
    // Ônibus
    const bx = ((t / 14) % 620) - 150; const r = (c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(bx) + x, y, w, h); };
    r('#1b1033', 0, 142, 96, 38); r('#ffc93c', 1, 143, 94, 32); r('#2ec27e', 1, 164, 94, 5); for (let i = 0; i < 5; i++) r('#bfe8ff', 6 + i * 16, 148, 12, 12); r('#fff8e7', 84, 146, 10, 6); r('#ef476f', 92, 166, 3, 4); for (const w of [14, 70]) { r('#1b1033', w, 172, 12, 12); r('#b9b3cc', w + 4, 176, 4, 4); }
    // Gente na calçada
    const npcs = this.data.npcs;
    [[0, 60, 1], [1, 130, 1], [5, 236, 0], [3, 288, 1]].forEach(([n, x, walk]) => { const gx = walk ? ((x + t / 45) % 360) - 20 : x; drawPerson(ctx, gx, 158, npcs[n].look, { t: t + x * 9, walk, mood: 'feliz' }); });
    drawDog(ctx, ((112 + t / 45) % 360) - 20, 159, t);
  }
}

function lineChart(history) {
  if (!history.length) return el('p', {}, 'Sem dados.');
  const W = 420, H = 190, L = 62, B = 26, T = 12;
  const max = Math.max(...history.map((h) => h.balance), 10000);
  const x = (d) => L + ((d - 1) / 29) * (W - L - 12), y = (v) => T + (1 - v / max) * (H - T - B);
  const ticks = [0, max / 2, max];
  const pts = history.map((h) => `${x(h.day).toFixed(1)},${y(h.balance).toFixed(1)}`).join(' ');
  return svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Dinheiro por dia: começou em ${formatMoney(history[0].balance)} e terminou em ${formatMoney(history.at(-1).balance)}` },
    ticks.map((v) => [svg('line', { x1: L, x2: W - 12, y1: y(v), y2: y(v), class: 'grid' }), svg('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, `R$ ${Math.round(v / 100).toLocaleString('pt-BR')}`)]),
    [1, 5, 10, 15, 20, 25, 30].map((d) => svg('text', { x: x(d), y: H - 6, 'text-anchor': 'middle' }, String(d))),
    svg('polyline', { points: pts, class: 'line' }),
    history.map((h) => { const c = svg('circle', { cx: x(h.day), cy: y(h.balance), r: 3, class: 'pt' }); c.append(svg('title', {}, `Dia ${h.day}: ${formatMoney(h.balance)}`)); return c; }));
}

function barChart(categories) {
  const top = categories.slice(0, 7);
  const max = Math.max(...top.map((c) => c[1]), 1);
  return el('div', { class: 'bars' }, top.map(([k, v]) => el('div', { class: 'bar-row' }, el('span', {}, CATEGORY[k] ?? 'Outros'), el('div', {}, el('i', { style: `width:${Math.max(2, (v / max) * 100)}%` })), el('b', {}, formatMoney(v)))));
}
