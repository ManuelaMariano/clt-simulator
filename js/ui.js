/** Telas, cenário e fluxo da partida. A interface só lê o estado; quem muda é o motor. */
import { avatar, el, button, effectChips, setMoods, setVoice } from './dom.js';
import { icon, drawPerson, drawDog, drawLogo, LOGO, VIEW, project } from './art.js';
import { PLACES, floorAt, objectName, doorOf, drawScene, drawSkyline, hotspot, isFree, placeName, spawnOf, standPoint, useOf, walkTo } from './scenes.js';
import { dirOf, hiCanvas, moodOf } from './person.js';
import { Cast } from './cast.js';
import { Game } from './gameEngine.js';
import { ATTRIBUTES, BAD_WHEN_HIGH } from './gameState.js';
import { hasBoss, isFlexible, isWorkday, shiftClock } from './calendar.js';
import { DAY_MINUTES, durationText, hhmm, momentOf } from './time.js';
import { atHome } from './routine.js';
import { billStatus, formatMoney, urgentBills } from './economy.js';
import { showCreator } from './creator.js';
import { showEnding } from './endScreen.js';
import { monthName } from './yearbook.js';
import { faceOf } from './moods.js';
import { albumDialog } from './moodPanel.js';
import { dock, hud, needs, nowPanel, herePanel, placesBar } from './hud.js';
import { paginate } from './pager.js';
import { activitySheet, objectSheet, personSheet, shiftSheet } from './sheets.js';
import { bagSheet, missionsSheet, youSheet, adviceSheet } from './panels.js';
import { dayBrief, daySummary } from './dayScreens.js';
import { yearlyStats } from './endings.js';
import { jobTitle } from './career.js';
import { Phone } from './phone.js';
import { isKnown, namesOf } from './people.js';
import { helpDialog } from './help.js';
import { pickTip, tipNow } from './tips.js';
import { Tutorial } from './tutorial.js';
import { SAVE_MAX, SLOTS } from './saveSystem.js';
import { downloadBlob } from './shareImage.js';

const RARITY = { comum: 'Comum', incomum: 'Incomum', rara: 'Rara', lendaria: 'Lendária' };
/** Nome da partida na pausa. Os dois últimos só aparecem em partidas salvas antes da versão 3. */
const MODE_LABEL = { desafio: 'Desafio de 30 dias', vida: 'Modo Vida', realidade: 'Partida do antigo modo Minha realidade' };
const $ = (sel) => document.querySelector(sel);
/** Largura do cômodo dentro do desenho, com uma folga. */
const ROOM = 248;
/** Menor área de toque de um objeto, em pixels da tela. */
const TOUCH = 40;

const PHRASES = ['Calculando quanto sobrou do salário...', 'Procurando vontade de trabalhar...', 'Parcelando a felicidade em 12 vezes...', 'Simulando um aumento que nunca vem...', 'Atualizando o saldo devedor...', 'Carregando mais uma reunião desnecessária...', 'Fingindo produtividade...', 'Esperando o PIX cair...', 'Negociando com a segunda-feira...', 'Calculando se vale a pena pedir demissão...'];

export class UI {
  constructor({ root, data, saves, settings, sound, achievements }) {
    Object.assign(this, { root, data, saves, settings, sound, achievements });
    this.game = null;
    setMoods(data.moods);
    this.busy = false;
    this.phone = new Phone(this);
    this.cast = new Cast();
    this.live = el('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
    document.body.append(this.live);
    this.applySettings();
    requestAnimationFrame((t) => this.#loop(t));
    addEventListener('resize', () => { this.#fitStage(); if (this.current === 'end' || (this.current === 'creator' && this.small !== this.wasSmall)) this.refit?.(); this.wasSmall = this.small; });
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
    this.pages = {};
    this.root.replaceChildren(el('main', { class: `screen ${name}` }, children));
    this.dirty = true;
    window.scrollTo(0, 0);
  }

  // ---------- Movimento e animações da cena
  /** Termina na hora a animação em curso. O resultado da ação já foi aplicado antes dela. */
  skipScene() { if (!this.playing) return; this.skipping = true; this.#arrive(); this.wake?.(); }
  stopScene() { this.skipScene(); this.avatar = null; }
  /** Uma animação nunca segura a próxima jogada: ela é encerrada, e a jogada segue. */
  async #ready() {
    if (!this.busy) return true;
    if (!this.playing) return false;
    this.skipScene();
    await this.idle;
    return !this.busy && this.current === 'game' && !document.querySelector('dialog[open]');
  }
  #wait(ms) { return new Promise((r) => { this.wake = r; setTimeout(r, ms); }); }
  /** Chegou, ou foi levado direto ao fim do caminho. */
  #arrive() {
    const a = this.avatar;
    if (!a) return;
    if (a.path?.length) [a.x, a.y] = a.path.at(-1);
    a.path = []; a.walking = false; this.dirty = true;
    const { done } = a; a.done = null; done?.();
  }
  /** Anima uma ação já calculada: anda até o objeto, faz a pose e mostra as horas passando. */
  async #play(use, { from, to, label }) {
    this.playing = true; this.skipping = false;
    $('.skip-hint').hidden = false;
    if (use) { await this.#walk(...use.stand); for (const p of use.stroll ?? []) if (!this.skipping) await this.#walk(...p); }
    const a = this.avatar;
    if (a && !this.skipping) {
      const [x, y] = [a.x, a.y];
      if (use) { if (use.at) [a.x, a.y] = use.at; Object.assign(a, { dir: use.dir, pose: use.pose, z: use.z, over: use.over, after: use.after }); }
      this.dirty = true;
      await this.#flowTime(from, to, label);
      if (use?.at) Object.assign(a, { x, y });
      Object.assign(a, { pose: null, z: undefined, over: null, after: null });
    }
    this.playing = false; this.dirty = true;
    const hint = $('.skip-hint'); if (hint) hint.hidden = true;
  }
  /** O relógio corre na tela, e a luz do cenário acompanha. O valor final é o que o motor já decidiu. */
  async #flowTime(from, to, label) {
    if (to <= from) { await this.#wait(900); return; }
    const box = $('.passing'), face = $('.clock-time'), ms = Math.min(2600, 1100 + (to - from) * 3);
    const now = el('b', {}, hhmm(from)), bar = el('i', {});
    box.replaceChildren(el('span', {}, label ?? 'O tempo passa'), now, el('div', { class: 'meter' }, bar)); box.hidden = false;
    const start = performance.now();
    this.clock = (t) => {
      const k = Math.min(1, (t - start) / ms), m = Math.round((from + (to - from) * k) / 5) * 5;
      now.textContent = hhmm(m); if (face) face.textContent = hhmm(m); bar.style.width = `${k * 100}%`;
      if (this.sceneState) this.sceneState = { ...this.sceneState, minute: m, period: { Manhã: 0, Tarde: 1 }[momentOf(m)] ?? 2 };
    };
    await this.#wait(ms);
    this.clock = null; box.hidden = true;
  }

  // ---------- Avisos e janelas
  toast(text, kind = '', ico = null) {
    if (this.tour && kind !== 'bad') return;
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

  /** Gaveta: sobe de baixo no celular e abre no meio no computador. */
  sheet(build, { cls = '' } = {}) { return this.dialog(build, { cls: `sheet ${cls}` }).then((v) => { queueMicrotask(() => this.tour?.check()); return v; }); }

  // ---------- Menu
  menu() {
    setVoice('nd');
    this.game = null;
    document.querySelector('.toasts')?.replaceChildren();
    const slots = SLOTS.map((n) => ({ n, ...this.saves.load(n) }));
    const last = this.saves.readJson('last', { slot: 0 }).slot;
    const resume = slots.find((s) => s.n === last && s.ok) ?? slots.find((s) => s.ok);
    this.menuCanvas = hiCanvas(320, 200, { class: 'menu-bg', 'aria-hidden': 'true' });
    this.screen('menu', this.menuCanvas, el('div', { class: 'menu-box' },
      el('h1', { class: 'logo', 'aria-label': 'CLT Simulator' }, this.logoCanvas = el('canvas', { width: LOGO.w, height: LOGO.h, 'aria-hidden': 'true' })),
      el('p', { class: 'tagline' }, 'Cansado, Liso e Tentando.'),
      el('p', { class: 'slogan' }, 'Sobreviver é obrigatório. Ter estabilidade é conteúdo desbloqueável.'),
      el('nav', { class: 'menu-nav', 'aria-label': 'Menu principal' },
        el('button', { type: 'button', class: 'btn primary play-btn', data: { play: 'new' }, onClick: () => this.newGame(slots) }, icon('play', 30), el('span', {}, 'Jogar', el('small', {}, 'Um mês, um salário e muita opinião alheia.'))),
        resume ? button(`Continuar: ${resume.state.name}, ${resume.state.finished ? 'fim do mês' : `dia ${resume.state.day}`}`, () => this.load(resume.n), { ico: 'calendar', data: { play: 'continue' } }) : null,
        el('div', { class: 'menu-more' },
        button('Partidas salvas', () => this.slotsDialog(), { ico: 'phone' }),
        button('Conquistas', () => this.achievementsDialog(), { ico: 'reputation' }),
        button('Como jogar', () => this.helpDialog(), { ico: 'book' }),
        button('Configurações', () => this.settingsDialog(), { ico: 'gear' }),
        button('Créditos', () => this.creditsDialog(), { ico: 'heart' })))));
  }

  async newGame(slots) {
    let slot = slots.find((s) => s.empty)?.n;
    if (!slot) {
      slot = await this.dialog((close) => [el('h2', {}, 'Os três espaços estão cheios'), el('p', {}, 'Escolha qual partida substituir. Ela será apagada quando a nova começar.'), slots.map((s) => button(s.ok ? `Espaço ${s.n}: ${s.state.name}, dia ${s.state.day}` : `Espaço ${s.n}: corrompido`, () => close(s.n), { cls: 'wide' })), button('Voltar', () => close(null), { cls: 'ghost wide' })]);
      if (!slot) return;
    }
    showCreator(this, slot);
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
        const res = f.size > SAVE_MAX ? { ok: false, reason: 'Arquivo grande demais para ser um save.' } : this.saves.importText(await f.text());
        if (!res.ok) { this.toast(res.reason, 'bad'); return; }
        this.toast(this.saves.save(target, res.state) ? (res.migrated ? 'Partida antiga importada e convertida!' : 'Partida importada!') : 'Não consegui salvar neste navegador.');
        draw();
      });
      const list = el('div', { class: 'slots' });
      const importTo = async (n, full) => { if (full && !(await this.confirm('Importar aqui apaga a partida deste espaço.', 'Importar'))) return; target = n; file.click(); };
      const draw = () => list.replaceChildren(...SLOTS.map((n) => {
        const s = this.saves.load(n);
        const head = s.ok ? [el('strong', {}, `${s.state.name} · ${s.state.month > 1 ? `${monthName(s.state.month).toLowerCase()}, ` : ''}${s.state.finished ? 'fim do mês' : `dia ${s.state.day}`}`), el('small', {}, `${jobTitle(s.state, this.data)} · ${formatMoney(s.state.moneyCents)} · ${this.data.config.difficulties[s.state.difficulty].name}`)] : [el('strong', {}, s.empty ? 'Espaço vazio' : 'Save corrompido'), el('small', {}, s.empty ? 'Pronto para um novo mês' : s.reason)];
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

  helpDialog() { return helpDialog(this, { onTutorial: this.current === 'game' && !this.tour ? () => this.redoTutorial() : null }); }

  /** Atalho da ajuda, das dicas e da rotina: leva à tela certa e não confirma nada. Ir a outro lugar da cidade pergunta antes. */
  async goHelp({ app, view = null, place, bill, act }) {
    if (this.current !== 'game' || (this.busy && !this.playing) || this.tour) return;
    if (place) {
      this.togglePhone(false);
      if (this.game.state.place !== place && !(await this.travel(place))) return;
      if (act && this.game.activities(place).some((r) => r.act.id === act)) await activitySheet(this, act);
      return;
    }
    this.togglePhone(true);
    if (bill) this.phone.openBill(bill); else this.phone.open(app, view);
  }
  /** Segue uma sugestão ou um item da rotina. */
  async follow(go) {
    if (go.event) { this.flow(); return; }
    if (go.shift) { await this.openShift(); return; }
    if (go.wait) {
      const s = this.game.state;
      if (await this.confirm(`Descansar até as ${hhmm(go.wait)}? São ${durationText(go.wait - s.minute)} sem fazer nada, e recupera um pouco de energia.`, 'Esperar', 'Esperar o horário')) await this.run(() => this.game.waitUntil(go.wait), { done: 'Você esperou', use: s.place === 'sala' ? useOf(s, 'nada') : null });
      return;
    }
    await this.goHelp(go);
  }
  openShift() { return this.game.state.shift ? shiftSheet(this) : null; }

  creditsDialog() {
    return this.dialog((close) => [el('h2', {}, 'Créditos'), el('p', {}, el('strong', {}, 'CLT Simulator: Cansado, Liso e Tentando'), ' é um projeto de Manuela Mariano, desenvolvido com auxílio de IA (Claude).'), el('p', {}, 'Pixel art, músicas e efeitos sonoros são originais e gerados por código.'), el('p', {}, 'Fontes: Jersey 15 e Atkinson Hyperlegible, ambas com licença SIL Open Font License 1.1.'), el('p', { class: 'muted' }, 'Pessoas, empresas e valores são fictícios. Qualquer semelhança com o seu extrato é coincidência. Ou não.'), button('Fechar', () => close(), { cls: 'ghost wide' })]);
  }

  settingsDialog() {
    const range = (key, label) => el('label', { class: 'field' }, `${label}: `, el('output', {}, `${this.settings[key]}%`), el('input', { type: 'range', min: 0, max: 100, step: 5, value: this.settings[key], onInput: (e) => { this.settings[key] = Number(e.target.value); e.target.previousElementSibling.textContent = `${e.target.value}%`; this.applySettings(); }, onChange: () => this.sound.play('ok') }));
    const check = (key, label) => el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: this.settings[key], onChange: (e) => { this.settings[key] = e.target.checked; this.applySettings(); } }), label);
    return this.dialog((close) => [el('h2', {}, 'Configurações'), range('sfx', 'Efeitos sonoros'), range('music', 'Música'), check('motion', 'Animações'), check('bigText', 'Texto maior'), check('tips', 'Dicas durante a partida'),
      button('Apagar conquistas', async () => { if (await this.confirm('Todas as conquistas serão apagadas. As partidas continuam salvas.', 'Apagar')) { for (const k of Object.keys(this.achievements)) delete this.achievements[k]; this.saves.writeJson('achievements', this.achievements); this.toast('Conquistas apagadas.'); } }, { cls: 'small danger' }),
      button('Fechar', () => close(), { cls: 'ghost wide' })]);
  }

  // ---------- Partida
  start(state, slot) {
    setVoice(state.gender);
    this.slot = slot;
    this.saves.writeJson('last', { slot });
    this.game = new Game(this.data, state, (s, unlocked) => this.#changed(s, unlocked));
    this.phone.app = null;
    this.phone.view = null;
    this.avatar = null; this.briefed = null; this.sceneState = null; this.cast.key = null;
    this.paid = state.salaryMonths.at(-1);
    this.payday = false;
    this.gameScreen();
    const { status, step } = state.tutorial;
    if (status === 'andamento') this.#resumeTutorial(step);
    else if (status === 'novo' && state.month === 1 && state.day === 1) this.tutorial();
    else this.flow();
  }

  #changed(state, unlocked) {
    if (!this.saves.save(this.slot, state) && !this.warned) { this.warned = true; this.toast('Este navegador bloqueou o salvamento. Exporte a partida antes de sair.', 'bad'); }
    // Só o salário que acabou de cair comemora; reabrir a partida não repete a festa
    if (state.salaryMonths.at(-1) !== this.paid) { this.paid = state.salaryMonths.at(-1); this.payday = true; }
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
    this.stage = hiCanvas(VIEW.w, VIEW.h, { class: 'stage-canvas', 'aria-hidden': 'true' });
    this.spots = el('div', { class: 'spots' });
    this.floats = el('div', { class: 'floats', 'aria-hidden': 'true' });
    this.phoneBox = el('section', { class: 'phone', 'aria-label': 'Celular' });
    this.world = el('div', { class: 'world' }, this.stage, this.spots);
    this.screen('game',
      el('header', { class: 'hud' }),
      el('section', { class: 'stage', 'aria-label': 'Cenário', onClick: (e) => this.#tapFloor(e) }, this.world, this.floats, el('div', { class: 'place-name' }), el('div', { class: 'passing', hidden: true, role: 'status' }), el('div', { class: 'skip-hint', hidden: true, 'aria-hidden': 'true' }, 'Toque para pular')),
      el('nav', { class: 'places', 'aria-label': 'Lugares' }),
      el('aside', { class: 'side-panel' }, el('div', { class: 'notices' }, el('div', { class: 'due', role: 'status', hidden: true }), el('div', { class: 'tip', role: 'status', hidden: true })), el('div', { class: 'attrs', role: 'group', 'aria-label': 'Suas necessidades' }), el('div', { class: 'now' })),
      el('section', { class: 'here', 'aria-label': 'O que dá para fazer aqui' }),
      el('nav', { class: 'dock', 'aria-label': 'Ações' }),
      el('div', { class: 'phone-wrap', onClick: (e) => { if (e.target.classList.contains('phone-wrap')) this.togglePhone(false); } }, this.phoneBox));
    this.render();
    this.#fitStage();
  }

  /** Toque em algo da tela. No tutorial, só o que está em destaque recebe o toque. */
  async tap(fn) { return (await this.#ready()) ? fn() : null; }
  /** Abre um menu só quando nada está em andamento. */
  async guard(fn) { if (this.tour || !(await this.#ready())) return null; return fn(); }
  open(name) { return this.guard(() => ({ missoes: missionsSheet, mochila: bagSheet, voce: youSheet, agora: adviceSheet })[name](this)); }

  /**
   * Encaixa o cenário no espaço que sobra. O cômodo ocupa os 248 pixels do meio do desenho, então a tela em pé
   * corta só o fundo dos lados. O tamanho é um múltiplo exato de pixels sempre que isso não encolhe demais.
   */
  #fitStage() {
    if (this.current !== 'game' || !this.stage) return;
    const box = this.root.querySelector('.stage'), dpr = window.devicePixelRatio || 1;
    const tall = getComputedStyle(this.root.querySelector('.game')).getPropertyValue('--layout').trim() !== 'wide';
    const w = box.clientWidth, h = tall ? this.#stageRoom() : box.clientHeight;
    let scale = Math.min(w / ROOM, h / VIEW.h);
    const steps = Math.floor(scale * dpr + 0.02);
    const snap = steps > 1 && steps / dpr / scale >= (dpr >= 2 ? 0.95 : 0.84);
    if (snap) scale = steps / dpr;
    if (tall) box.style.height = `${Math.round(VIEW.h * scale)}px`; else box.style.height = '';
    this.world.style.width = `${VIEW.w * scale}px`; this.world.style.height = `${VIEW.h * scale}px`;
    this.scale = scale;
    // Fora do múltiplo cheio, o personagem anda de pixel em pixel do cenário e não treme
    this.grid = snap && steps % 2 === 0 ? 0.5 : 1;
    if (this.game) { this.#spots(); this.#pages(); }
    this.dirty = true;
  }

  /** O fundo dos lados repete as cores da borda do desenho, e o cenário não parece um quadro colado. */
  #backdrop() {
    const s = this.game.state, key = `${s.place}:${s.period}`;
    if (this.backAt === key) return;
    this.backAt = key;
    const { width, height } = this.stage, ctx = this.stage.getContext('2d'), rows = 12;
    const side = (x) => `linear-gradient(${Array.from({ length: rows + 1 }, (_, i) => { const [r, g, b] = ctx.getImageData(x, Math.min(height - 1, Math.round((i / rows) * height)), 1, 1).data; return `rgb(${r} ${g} ${b}) ${Math.round((i / rows) * 100)}%`; }).join(', ')})`;
    $('.stage').style.background = `${side(1)} left / 50.5% 100% no-repeat, ${side(width - 2)} right / 50.5% 100% no-repeat`;
  }
  /** Em pé, o cenário fica com o que sobra depois dos lugares, das necessidades e de três linhas do que dá para fazer. */
  #stageRoom() {
    const tallOf = (sel) => this.root.querySelector(sel)?.offsetHeight ?? 0;
    const used = ['.hud', '.places', '.side-panel', '.dock'].reduce((t, sel) => t + tallOf(sel), 0);
    return Math.round(Math.max(innerHeight * 0.17, Math.min(innerHeight * 0.44, innerHeight - used - (innerHeight < 720 ? 165 : 218))));
  }

  togglePhone(open = !this.phoneOpen) { const was = this.phoneOpen; this.phoneOpen = open; $('.phone-wrap')?.classList.toggle('open', open); if (open && !was && this.small) this.renderPhone(); if (open) { this.sound.play('phone'); this.phoneBox.querySelector('button')?.focus(); } this.dirty = true; this.tour?.check(); }

  render() {
    if (this.current !== 'game') return;
    const s = this.game.state;
    const keep = document.activeElement?.dataset?.key;
    $('.hud').replaceChildren(...hud(this));
    $('.attrs').replaceChildren(...needs(this));
    $('.now').replaceChildren(...nowPanel(this).filter(Boolean));
    $('.dock').replaceChildren(...dock(this));
    $('.places').replaceChildren(...placesBar(this));
    $('.here').replaceChildren(...herePanel(this));
    this.#scenery();
    this.#dueBar();
    this.#tipBar();
    this.renderPhone();
    // Aviso que aparece ou some muda a altura que sobra para o cenário
    const used = this.root.querySelector('.side-panel').offsetHeight;
    if (used !== this.sideRoom) { this.sideRoom = used; this.#fitStage(); } else this.#pages(keep);
    if (keep) document.querySelector(`[data-key="${keep}"]`)?.focus({ preventScroll: true });
    this.dirty = true;
  }
  /** Em aparelho pequeno, lista longa vira páginas. No computador, tudo rola como sempre. */
  get small() { return matchMedia('(max-width: 1079px) and (orientation: portrait), (max-width: 759px), (max-height: 560px)').matches; }
  /** Divide em páginas o que não cabe no lugar. Cada lugar começa na primeira. */
  #pages(keep) {
    const box = this.root.querySelector('.here');
    if (!box) return;
    const key = `here-${this.game.state.place}`;
    if (this.pagesAt !== key) { this.pagesAt = key; this.pages[key] = 0; }
    paginate(box, { store: this.pages, key, focus: keep ? box.querySelector(`[data-key="${keep}"]`) : null });
  }
  /** Só o cenário: lugar, objetos e quem está aqui. */
  #scenery() {
    const s = this.game.state;
    $('.place-name').textContent = placeName(s, s.place);
    $('.stage').dataset.place = s.place;
    this.cast.sync(s, this.data, { calm: this.still || !!this.tour });
    if (this.tour) this.cast.list = this.cast.list.filter((p) => isKnown(s, p.npc));
    if (!this.avatar) this.#resetAvatar();
    this.#spots();
  }

  renderPhone(reset = false) {
    if (!this.phoneBox || this.current !== 'game') return;
    const top = reset ? 0 : this.phoneBox.querySelector('.phone-body')?.scrollTop ?? 0;
    this.phoneBox.replaceChildren(...this.phone.render().filter(Boolean), el('button', { type: 'button', class: 'phone-close', 'aria-label': 'Fechar o celular', onClick: () => this.togglePhone(false) }, '×'));
    const body = this.phoneBox.querySelector('.phone-body');
    if (this.small) { const key = `${this.phone.app}:${JSON.stringify(this.phone.view)}`; if (reset) this.pages[key] = 0; paginate(body, { pin: '.tabs, .contact, .chat-name', store: this.pages, key }); } else body.scrollTop = top;
    this.tour?.check();
  }

  #resetAvatar(at = spawnOf(this.game.state, this.game.state.place, this.data)) { const [x, y] = at; this.avatar = { x, y, dir: 0, dist: 0, path: [], walking: false, pose: null }; }

  /** Vai a um lugar. Dentro de casa é na hora; na cidade, mostra o tempo do caminho e o que ele atropela antes de sair. */
  async travel(place, { asked = false } = {}) {
    if (!(await this.#ready())) return false;
    const { game } = this, s = game.state;
    if (s.place === place) return true;
    const minutes = game.travelTo(place), next = game.nextUp();
    const late = next && !next.light && next.place !== place && s.minute + minutes > next.leave;
    if (minutes && (!asked || late)) {
      const text = `${placeName(s, place)} fica a ${durationText(minutes)}. Você chega às ${hhmm(s.minute + minutes)}.${late ? ` Atenção: ${game.say(next.title).toLowerCase()} começa às ${hhmm(next.from)}.` : ''}`;
      if (!(await this.confirm(text, 'Ir', 'Sair de onde você está?'))) return false;
    }
    const inside = atHome(place) && atHome(s.place);
    if (!this.still && !this.tour) { this.playing = true; this.busy = true; let free; this.idle = new Promise((r) => { free = r; }); this.skipping = false; await this.#walk(...doorOf(s.place)); this.playing = false; this.busy = false; free(); }
    const res = await this.run(() => game.go(place), { quiet: true, sfx: 'step', arrive: true, noFlow: false, label: inside ? null : 'No caminho' });
    return !!res?.ok && this.game.state.place === place && !this.game.state.pending.length;
  }

  /** Botões invisíveis sobre os objetos e as pessoas: servem para o toque, o teclado e o leitor de tela. */
  #spots() {
    const s = this.game.state, k = this.scale ?? 1, min = TOUCH / k;
    const here = new Set(this.game.activities(s.place).map((a) => a.act.id));
    const pct = (r) => `left:${(r.x / VIEW.w) * 100}%;top:${(r.y / VIEW.h) * 100}%;width:${(r.w / VIEW.w) * 100}%;height:${(r.h / VIEW.h) * 100}%`;
    const useful = (m) => (m.special === 'mapa' ? false : m.special === 'pausa' ? !!s.shift : m.person ? this.cast.list.some((p) => p.npc === m.person) : true);
    const objects = PLACES[s.place].objects.filter((o) => o.acts.some((a) => here.has(a)) || o.more.some(useful)).sort((a, b) => a.x + a.y - b.x - b.y);
    this.spots.replaceChildren(...objects.map((o) => {
      const r = hotspot(o), grow = (size) => Math.max(0, min - size) / 2;
      const [gx, gy] = [grow(r.w), grow(r.h)];
      const name = objectName(s, this.data, o);
      return el('button', { type: 'button', class: 'spot', 'aria-label': `${name}: ver o que dá para fazer`, data: { key: `spot-${o.name}`, spot: o.name }, style: pct({ x: r.x - gx, y: r.y - gy, w: r.w + gx * 2, h: r.h + gy * 2 }), onClick: () => this.#touch(o) }, el('span', {}, name));
    }), ...this.cast.list.filter((p) => !p.leaving).map((p) => {
      const known = isKnown(s, p.npc), name = known ? this.game.person(p.npc).name : 'Alguém novo';
      return p.spot = el('button', { type: 'button', class: 'spot npc', 'aria-label': `${name}: conversar`, data: { key: `npc-${p.npc}`, npc: p.npc }, style: this.#npcStyle(p), onClick: () => this.guard(() => personSheet(this, p.npc)) }, el('span', {}, name));
    }));
  }
  #npcStyle(p) { const [x, y] = project(p.x, p.y, 0), w = Math.max(20, TOUCH / (this.scale ?? 1)), h = 44; return `left:${((x - w / 2) / VIEW.w) * 100}%;top:${((y - h + 2 - (p.z ? 4 : 0)) / VIEW.h) * 100}%;width:${(w / VIEW.w) * 100}%;height:${(h / VIEW.h) * 100}%`; }

  /** Toque no chão: anda até lá. No meio de uma animação, pula para o fim dela. */
  async #tapFloor(e) {
    if (e.target.closest('.spot')) return;
    if (this.playing) { this.skipScene(); return; }
    if (this.busy || (this.tour && this.tour.step.id !== 'andar')) return;
    const box = this.stage.getBoundingClientRect();
    const at = floorAt(((e.clientX - box.left) / box.width) * VIEW.w, ((e.clientY - box.top) / box.height) * VIEW.h);
    if (!at) return;
    this.heading = null;
    await this.#walk(...at);
    this.tour?.check();
  }
  /** Passo pelo teclado, sem atravessar móvel nem parede. */
  step(dx, dy) {
    const a = this.avatar;
    if (!a || this.busy || this.tour) return;
    const [x, y] = a.path?.at(-1) ?? [a.x, a.y];
    for (const k of [0.9, 0.5]) { const to = [x + dx * k, y + dy * k]; if (isFree(this.game.state, this.game.state.place, ...to, this.data)) { this.heading = null; this.#walk(...to); return; } }
    a.dir = dirOf(dx, dy, a.dir); this.dirty = true;
  }

  async #touch(o) {
    // Segundo toque no mesmo objeto: chega na hora
    if (this.avatar?.walking && this.heading === o) { this.#arrive(); return; }
    if (!(await this.#ready())) return;
    this.heading = o;
    const { stand, dir } = standPoint(o);
    await this.#walk(...stand);
    if (this.heading !== o || this.busy || this.current !== 'game' || document.querySelector('dialog[open]')) return;
    this.heading = null;
    if (this.avatar) this.avatar.dir = dir;
    await objectSheet(this, o);
  }
  /** Chega perto de alguém para conversar. */
  async meetUp(id) {
    const p = this.cast.hold(id, this.avatar);
    if (!p) return;
    const spot = [[0.9, 0.3], [0.3, 0.9], [-0.9, 0.3], [0.3, -0.9], [1.2, 0]].map(([x, y]) => [p.x + x, p.y + y]).find(([x, y]) => isFree(this.game.state, this.game.state.place, x, y, this.data));
    if (spot) await this.#walk(...spot);
    if (this.avatar) this.avatar.dir = dirOf(p.x - this.avatar.x, p.y - this.avatar.y, this.avatar.dir);
    this.cast.hold(id, this.avatar);
  }

  #walk(x, y) {
    if (!this.avatar) this.#resetAvatar();
    const a = this.avatar;
    const { done } = a; a.done = null; done?.();
    Object.assign(a, { pose: null, until: 0, z: undefined, over: null, after: null, dist: 0, path: walkTo(this.game.state, this.sceneState?.place ?? this.game.state.place, [a.x, a.y], [x, y], this.data, this.cast.list) });
    if (!a.path.length) { a.walking = false; return Promise.resolve(); }
    if (this.still || this.skipping) { this.#arrive(); return Promise.resolve(); }
    a.walking = true;
    // Aba escondida para o desenho; o prazo garante que ninguém fica preso no caminho
    return new Promise((resolve) => { a.done = resolve; setTimeout(() => { if (a.done === resolve) this.#arrive(); }, 5000); });
  }

  /** Uma ação do celular que tomaria a hora do turno. */
  #skipsWork(minutes) {
    const s = this.game.state;
    if (!minutes || s.shift || !hasBoss(s) || !isWorkday(s, this.data) || s.limits.day.trabalhar || s.duty.out) return false;
    if (isFlexible(s.job)) return s.minute + minutes > DAY_MINUTES;
    const [from] = shiftClock(s.job) ?? [DAY_MINUTES * 2];
    return s.minute < from + 30 && s.minute + minutes > from;
  }

  useFor(id, object) { return useOf(this.game.state, id, object); }
  async doActivity(act, { minutes, object, behavior } = {}) {
    if (!(await this.#ready())) return;
    const row = this.game.describe(act.id, minutes);
    const cost = -(row.effects.moneyCents ?? 0);
    if (!act.job && cost > this.game.state.moneyCents && !(await this.confirm(`Seu saldo não cobre ${formatMoney(cost)}. A compra vai para o cartão de crédito.`, 'Usar o cartão', 'Crédito?'))) return;
    await this.run(() => this.game.perform(act.id, { minutes, behavior }), { done: this.game.say(act.name), use: (s) => useOf(s, act.id, object), label: this.game.say(act.name), sleep: act.minutes === 'sleep' });
  }

  /** Avisos que toda ação pode trazer: missão resolvida, bronca, crédito e dívida. */
  after(res) {
    if (res.note) this.toast(res.note.text, res.note.bad ? 'bad' : '');
    if (res.paid?.method === 'credit') this.toast('Foi para o cartão de crédito.');
    if (res.paid?.method === 'debt') this.toast(`Faltou dinheiro: ${formatMoney(res.paid.debtCents)} virou dívida.`, 'bad');
    for (const name of res.dreams ?? []) this.toast([el('small', {}, 'Sonho realizado'), el('strong', {}, name)], 'done');
    for (const m of res.missions ?? []) this.toast([el('small', {}, m.state === 'feita' ? 'Rotina em dia' : 'Não deu tempo'), el('strong', {}, this.game.say(m.title))], m.state === 'feita' ? 'done' : 'bad', m.state === 'feita' ? 'check' : 'clock');
  }

  /** Executa uma ação com trava contra clique duplo, som, animação e próximo passo. O motor decide antes; a tela só conta depois. */
  async run(fn, { sfx, done, quiet = false, confirm = null, then = null, showText = false, skipsWork = 0, use = null, label = null, sleep = false, noFlow = false, arrive = false } = {}) {
    if (!(await this.#ready())) return null;
    this.busy = true;
    let free;
    this.idle = new Promise((r) => { free = r; });
    try {
      if (confirm && !(await this.confirm(confirm))) return null;
      if (skipsWork && this.#skipsWork(skipsWork === true ? 120 : skipsWork) && !(await this.confirm('Isso passa da hora de entrar no trabalho. Você chega atrasado(a) ou perde o dia.', 'Fazer mesmo assim', 'Seu turno é agora'))) return null;
      const before = this.game.state;
      let res;
      try { res = fn(); } catch (error) { console.error(error); this.toast('Algo deu errado e nada foi alterado.', 'bad'); return null; }
      if (!res.ok) { this.sound.play('bad'); this.toast(res.reason, 'bad'); return res; }
      const after = this.game.state;
      const sameDay = after.day === before.day && after.month === before.month;
      const moved = after.place !== before.place && sameDay;
      if (moved || arrive) this.#enter();
      if (!this.still && !this.tour && this.current === 'game') {
        const to = sleep || !sameDay ? before.minute + Math.min(720, res.slept ?? 60) : after.minute;
        const pose = typeof use === 'function' ? use(sleep ? before : after) : use;
        if (pose || to - before.minute >= 30) {
          // Enquanto a cena roda, o desenho parte da hora de antes
          this.sceneState = { ...(sleep ? before : after), minute: before.minute, period: before.period };
          if (sleep && before.place !== 'quarto') { this.sceneState.place = 'quarto'; this.avatar = null; this.#resetAvatar(spawnOf(this.sceneState, 'quarto', this.data)); this.cast.list = []; }
          await this.#play(pose, { from: before.minute, to, label });
          this.sceneState = null;
        }
      }
      if (!sameDay) this.avatar = null;
      this.sound.play(sfx ?? (res.effects?.moneyCents > 0 ? 'money' : 'ok'));
      if (res.effects && !quiet) this.#float(res.effects);
      if (done || showText) this.toast(showText ? res.text : done);
      this.after(res);
      this.render();
      then?.(res);
      if (after.summary || after.pending.length || after.finished) await this.#pause(quiet ? 50 : 420);
      return res;
    } finally {
      this.busy = false; this.sceneState = null; this.clock = null;
      this.playing = false; this.skipping = false;
      if (!noFlow) this.flow();
      free();
    }
  }
  /** Chega a um lugar novo pela porta. */
  #enter() {
    this.avatar = null;
    this.#resetAvatar(doorOf(this.game.state.place));
    this.#scenery();
    if (!this.still) { this.stage.classList.remove('enter'); void this.stage.offsetWidth; this.stage.classList.add('enter'); }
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
        if (s.summary) { await daySummary(this, s.summary); this.game.clearSummary(); this.avatar = null; this.render(); continue; }
        if (s.finished) { this.ending(); break; }
        const today = `${s.seed}:${s.month}:${s.day}`;
        if (this.briefed !== today && !s.shift) { this.briefed = today; await dayBrief(this); this.render(); continue; }
        if (s.market.interview) { await this.#interview(); this.render(); continue; }
        if (s.pending.length) { await this.#event(); this.render(); if (this.duty === 'ir') { this.duty = null; this.flowing = false; await activitySheet(this, 'trabalhar'); return; } continue; }
        break;
      }
    } finally { this.flowing = false; }
    if (this.current === 'game' && this.game && !this.tour && !this.busy) { this.#tipBar(true); if (this.payday) this.#celebrate(); }
  }

  /** Salário na conta: pulinho, som e pronto. Não bloqueia nada. */
  #celebrate() {
    this.payday = false;
    this.sound.play('money');
    this.toast('Salário na conta! Aproveite os três minutos de riqueza.', '', 'money');
    if (this.still) return;
    if (!this.avatar) this.#resetAvatar();
    if (!this.avatar.walking) Object.assign(this.avatar, { pose: 'comemorar', dir: 0, until: performance.now() + 1800 });
  }

  #event() {
    this.sound.play('event');
    const ev = this.game.currentEvent();
    const names = namesOf(this.game.state, this.data);
    return this.dialog((close, box) => {
      const choose = (i) => {
        if (box.dataset.done) return;
        box.dataset.done = '1';
        const before = this.game.state, res = this.game.choose(i);
        if (!res.ok) { delete box.dataset.done; this.toast(res.reason, 'bad'); return; }
        const total = ATTRIBUTES.reduce((t, k) => t + (res.effects[k] ?? 0) * (BAD_WHEN_HIGH.has(k) ? -1 : 1), 0) + (res.effects.moneyCents ?? 0) / 500;
        this.sound.play(total < 0 ? 'bad' : 'ok');
        box.replaceChildren(...[el('h2', {}, ev.title), el('p', { class: 'result' }, res.result), effectChips(res.effects), res.paid?.debtCents ? el('p', { class: 'neg' }, `Faltou dinheiro: ${formatMoney(res.paid.debtCents)} virou dívida.`) : null, this.game.state.minute - before.minute >= 15 && this.game.state.day === before.day ? el('p', { class: 'muted' }, `Agora são ${hhmm(this.game.state.minute)}.`) : null, res.ending ? el('div', { class: `story ${res.ending.good ? 'good' : ''}` }, el('small', {}, 'Fim desta história'), el('strong', {}, res.ending.title), el('p', {}, res.ending.text)) : null, button('Continuar', () => close(), { cls: 'primary wide' })].filter(Boolean));
        box.querySelector('button').focus();
        this.after({ missions: res.missions });
        if (this.game.state.place !== before.place) this.avatar = null;
        this.duty = res.duty;
        this.render();
      };
      return [el('div', { class: `event-tag ${ev.tone}` }, icon({ trabalho: 'work', faculdade: 'faculdade', familia: 'home', relacionamentos: 'heart', amizades: 'social', saude: 'health', financas: 'money', transporte: 'bus', sorte: 'star', casa: 'home', imprevistos: 'dice', vida_social: 'party' }[ev.category], 22), { trabalho: 'Trabalho', faculdade: 'Faculdade', familia: 'Família', relacionamentos: 'Coração', amizades: 'Amizade', saude: 'Saúde', financas: 'Dinheiro', transporte: 'Transporte', sorte: 'Sorte', casa: 'Casa', imprevistos: 'Caos', vida_social: 'Rolê' }[ev.category]),
        ev.chapter ? el('small', { class: 'chapter' }, ev.chapter) : null, el('h2', {}, ev.title), ev.why ? el('p', { class: 'because' }, icon('clock', 16), ev.why) : null,
        ev.people?.length ? el('div', { class: 'cast-row' }, ev.people.map((p) => el('span', { class: 'cast-chip' }, avatar(p.look, 34), el('span', {}, el('strong', {}, p.name), el('small', {}, p.relation))))) : null, el('p', {}, ev.description),
        el('div', { class: 'choices' }, ev.options.map((o, i) => el('button', { type: 'button', class: 'choice', disabled: !o.ok, onClick: () => choose(i) }, el('strong', {}, o.text), o.risk ? el('span', { class: 'chip risk' }, icon('dice', 14), 'Arriscado: resultado incerto') : effectChips(o.preview, names), o.ok ? null : el('small', { class: 'why' }, o.reason))))];
    }, { dismiss: false, cls: 'event' });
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

  /** Janela com todas as emoções. Também abre pela tecla E. */
  moodAlbum() { return this.tour || this.current !== 'game' ? null : albumDialog(this); }

  async autopilot() {
    if (this.tour || !(await this.#ready())) return;
    const s = this.game.state;
    const r = { ...s.routine };
    let days = 1;
    const go = await this.dialog((close) => [el('h2', {}, 'Piloto automático'), el('p', {}, 'Trabalha no horário, come quando bate a fome e segue a sua noite. Para se aparecer uma decisão ou uma resposta de vaga.'),
      s.vida.plan ? el('p', { class: 'result' }, 'Sua rotina própria está valendo no tempo livre. Mude em Minha Vida, no celular.') : null,
      el('label', { class: 'field' }, 'À noite, quero', el('select', { onChange: (e) => { r.night = e.target.value; } }, [['descansar', 'dormir cedo'], ['estudar', 'ir à aula ou estudar'], ['treinar', 'treinar'], ['lazer', 'ficar de boa em casa'], ['freela', 'fazer freelance']].map(([v, t]) => el('option', { value: v, selected: r.night === v }, t)))),
      hasBoss(s) ? el('label', { class: 'field' }, 'No trabalho, quero', el('select', { onChange: (e) => { r.work = e.target.value; } }, this.data.jobs.behaviors.filter((b) => !b.raise).map((b) => el('option', { value: b.id, selected: r.work === b.id }, b.name.toLowerCase())))) : null,
      el('label', { class: 'field' }, 'Jogar', el('select', { data: { days: 1 }, onChange: (e) => { days = Number(e.target.value); } }, [[1, 'só este dia'], [7, 'até 7 dias'], [30, 'até o fim do mês']].map(([v, t]) => el('option', { value: v }, t)))),
      s.vida.on && !s.job.active ? el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: r.jobs !== false, onChange: (e) => { r.jobs = e.target.checked; } }), 'Mandar currículo sozinho enquanto eu estiver sem emprego') : null,
      hasBoss(s) ? el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: r.ask, onChange: (e) => { r.ask = e.target.checked; } }), 'Perguntar como trabalhar quando eu jogar sem o automático') : null,
      el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: r.eat, onChange: (e) => { r.eat = e.target.checked; } }), 'Cozinhar quando estiver com fome'), el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: r.pay, onChange: (e) => { r.pay = e.target.checked; } }), 'Pagar as contas que vencem hoje'),
      el('div', { class: 'modal-actions' }, button('Voltar', () => close(false), { cls: 'ghost' }), button('Jogar', () => close(true), { cls: 'primary', ico: 'play' }))]);
    if (!go) return;
    this.game.set('routine', r);
    await this.run(() => (days > 1 ? this.game.autoDays(days) : this.game.autoDay()), { quiet: true, then: (res) => this.toast(`Rotina: ${[...new Set(res.log)].map((l) => this.game.say(l)).join(', ')}.`) });
  }

  pause() {
    if (this.tour) return null;
    return this.dialog((close) => [el('h2', {}, 'Pausa'), el('p', {}, `${MODE_LABEL[this.game.state.mode]}. ${this.game.state.name}, ${jobTitle(this.game.state, this.data)}. Seed: ${this.game.state.seed}`),
      button('Salvar agora', () => { this.toast(this.saves.save(this.slot, this.game.state) ? 'Partida salva.' : 'O navegador bloqueou o salvamento.'); }, { cls: 'wide', ico: 'star' }),
      button('Exportar partida', () => downloadBlob(new Blob([this.saves.exportText(this.game.state)], { type: 'application/json' }), `clt-simulator-${this.slot}.json`), { cls: 'wide', ico: 'phone' }),
      button('Emoções', () => this.moodAlbum(), { cls: 'wide', ico: 'mood_alto_astral' }), this.game.state.months.length ? button('Histórico', () => this.historyDialog(), { cls: 'wide', ico: 'calendar' }) : null, button('Conquistas', () => this.achievementsDialog(), { cls: 'wide', ico: 'reputation' }), button('Como jogar', () => { close(); this.helpDialog(); }, { cls: 'wide', ico: 'book' }), button('Refazer tutorial', () => { close(); this.redoTutorial(); }, { cls: 'wide', ico: 'help' }), button('Configurações', () => this.settingsDialog(), { cls: 'wide', ico: 'gear' }),
      button('Sair para o menu', () => { close(); this.menu(); }, { cls: 'wide', ico: 'home' }), button('Voltar ao jogo', () => close(), { cls: 'primary wide', ico: 'play' })]);
  }

  // ---------- Tutorial
  tutorial(options) { if (this.tour || this.current !== 'game') return; this.hideTip(); this.stopScene(); new Tutorial(this, options); }
  redoTutorial() { if (!this.busy) this.tutorial({ redo: true }); }

  /** Ao reabrir com o tutorial pela metade, a pessoa escolhe. Quem já terminou ou pulou não é interrompido. */
  async #resumeTutorial(step) {
    const answer = await this.dialog((close) => [el('h2', {}, 'Continuar o tutorial?'), el('p', {}, `Você parou no passo ${step + 1}. Sua partida está como você deixou.`), el('div', { class: 'modal-actions' }, button('Pular tutorial', () => close('pular'), { cls: 'ghost' }), button('Do começo', () => close('inicio'), { cls: 'ghost' }), button('Continuar', () => close('seguir'), { cls: 'primary' }))], { dismiss: false });
    if (answer === 'pular') { this.game.setTutorial('pulado'); this.flow(); } else this.tutorial({ from: answer === 'seguir' ? step : 0 });
  }

  // ---------- Avisos e dicas
  #dueBar() {
    const box = $('.due');
    const s = this.game.state;
    const [bill, ...more] = this.tour ? [] : urgentBills(s);
    box.hidden = !bill;
    if (!bill) { box.replaceChildren(); return; }
    const st = billStatus(s, bill);
    box.className = `due ${st.id}`;
    box.replaceChildren(icon(st.icon, 24), el('div', { class: 'grow' }, el('strong', {}, `${st.label}: ${bill.name}, ${formatMoney(bill.cents)}`), more.length ? el('small', {}, `E mais ${more.length} ${more.length === 1 ? 'conta pede' : 'contas pedem'} atenção.`) : null, s.help.bank ? null : el('small', {}, 'Você paga pelo celular: Banco do Sofrimento, aba Conta, parte de Contas.')),
      button('Ir ao banco', () => this.goHelp({ bill: bill.id }), { cls: 'small', data: { key: 'due' } }));
  }

  hideTip() { this.tip = null; const box = $('.tip'); if (box) { box.hidden = true; box.replaceChildren(); } }
  /** Mostra uma dica quando não há nada acontecendo, e some com ela se a situação já se resolveu. */
  #tipBar(fresh = false) {
    if (this.current !== 'game') return;
    if (!this.settings.tips || this.tour) { this.hideTip(); return; }
    if (this.tip) { this.tip = tipNow(this.game.state, this.data, this.tip.id); if (!this.tip) { this.hideTip(); return; } }
    else if (fresh && !document.querySelector('dialog[open]')) { this.tip = pickTip(this.game.state, this.data); if (this.tip) this.game.noteHelp({ tip: this.tip.id }); }
    if (!this.tip) return;
    const { text, go } = this.tip;
    const box = $('.tip');
    box.hidden = false;
    box.replaceChildren(icon('star', 24), el('p', { class: 'grow' }, text), el('div', { class: 'tip-actions' }, button(go.label, () => { this.hideTip(); this.goHelp(go); }, { cls: 'small' }), button('Dispensar', () => this.hideTip(), { cls: 'small ghost' }), button('Não mostrar dicas', () => { this.settings.tips = false; this.applySettings(); this.hideTip(); this.toast('Dicas desligadas. Dá para religar em Configurações.'); }, { cls: 'small ghost' })));
  }

  // ---------- Fim do mês
  ending() { showEnding(this); }
  /** Outra partida: a que acabou fica no espaço dela até a pessoa escolher o que substituir. */
  /** Depois do dia 30: o mês seguinte começa com tudo o que já existia. */
  continueLife() {
    const res = this.game.continueLife();
    if (!res.ok) { this.toast(res.reason, 'bad'); return; }
    this.sound.play('day');
    this.phone.app = null; this.phone.view = null; this.avatar = null; this.briefed = null;
    this.gameScreen();
    this.flow();
  }
  playAgain() { this.newGame(SLOTS.map((n) => ({ n, ...this.saves.load(n) }))); }

  // ---------- Desenho contínuo
  /** Rosto do personagem. Só é recalculado quando a partida muda, e não a cada quadro. */
  mood() {
    const s = this.game.state;
    if (this.face?.state !== s) this.face = { state: s, mood: faceOf(s, this.data, moodOf(s.attrs)) };
    return this.face.mood;
  }

  #loop(t) {
    requestAnimationFrame((n) => this.#loop(n));
    if (document.hidden || (this.still && !this.dirty) || (!this.dirty && t - (this.lastDraw ?? 0) < (this.avatar?.walking || this.moving ? 15 : 45))) return;
    const dt = Math.min(80, t - (this.lastDraw ?? t));
    this.lastDraw = t;
    this.dirty = false;
    const time = this.still ? 900 : t;
    if (this.current === 'menu' && this.menuCanvas) this.#drawMenu(this.menuCanvas.getContext('2d'), time);
    if (this.current === 'creator' && this.previewCanvas) { const c = this.previewCanvas.getContext('2d'); c.clearRect(0, 0, 44, 50); drawPerson(c, 22, 45, this.preview.look, { t: time, mood: 'feliz', dir: [0, 0, 1, 2, 0, 0, 7, 4][Math.floor(time / 1300) % 8] }); }
    if (this.current === 'game' && this.stage && this.game) {
      const a = this.avatar;
      if (a?.until && t > a.until) { a.until = 0; a.pose = null; }
      // Anda pelo caminho; as pernas seguem a distância percorrida, então o pé não escorrega
      for (let left = a?.walking ? dt * 0.0046 : 0; left > 0 && a.walking;) {
        const [tx, ty] = a.path[0], dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy);
        a.dir = dirOf(dx, dy, a.dir);
        const step = Math.min(left, d);
        if (d > 0) { a.x += (dx / d) * step; a.y += (dy / d) * step; }
        a.dist += step; left -= step;
        if (d - step < 1e-6) { if (a.path.length === 1) { this.#arrive(); break; } a.path.shift(); }
      }
      if (a) a.grid = this.grid;
      this.clock?.(t);
      if (!this.still) {
        this.moving = this.cast.tick(t, dt);
        for (const p of this.cast.list) if (p.spot?.isConnected && (p.walking || p.moved)) { p.spot.style.cssText = this.#npcStyle(p); p.moved = p.walking; }
      }
      const s = this.sceneState ?? this.game.state;
      drawScene(this.stage.getContext('2d'), s.place, s, this.data, a, time, this.mood(), this.still, this.cast.list);
      this.#backdrop();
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
    const looks = [null, null, null, null, null, { skin: 3, hair: 4, hairColor: 0, outfit: 5, acc: 1, body: 0 }];
    [[0, 60, 1], [1, 130, 1], [5, 236, 0], [3, 288, 1]].forEach(([n, x, walk]) => { const gx = walk ? ((x + t / 45) % 360) - 20 : x; drawPerson(ctx, gx, 158, (looks[n] ?? this.data.npcs[n].look), { t: t + x * 9, walk, dist: (t / 45 + x) / 17, dir: walk ? 2 : 0, pose: walk ? null : 'celular', mood: 'feliz' }); });
    drawDog(ctx, ((112 + t / 45) % 360) - 20, 159, t);
  }
}
