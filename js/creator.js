/** Criação do personagem: aparência, vida profissional, gente em volta, moradia e dificuldade. O salário inicial vem das regras. */
import { el, button, effectChips, setVoice } from './dom.js';
import { icon } from './art.js';
import { LOOKS, fitLook, randomLook } from './look.js';
import { GENDERS } from './people.js';
import { hiCanvas } from './person.js';
import { Game } from './gameEngine.js';
import { formatMoney } from './economy.js';
import { challengeSalary, jobPressure, neededKnowledge } from './gameState.js';
import { WEEKDAYS, hasBoss, isWorkday } from './calendar.js';
import { describeJob, shiftHours } from './career.js';
import { LOOK_LABELS, nextLook, socialPick, socialSection } from './peopleEditor.js';

const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
const dice = (n) => Math.floor(Math.random() * n);
/** O que cada gênero traz para o visual. */
const GENDER_HINT = { mulher: 'Cabelos, corpos, roupas e maquiagem.', homem: 'Cabelos, corpos, roupas e barba.', nb: 'Todas as opções, sem separação.', nd: 'Todas as opções, com textos neutros.' };
const pressureText = (p) => (p < 0.25 ? 'Leve' : p < 0.45 ? 'Moderada' : p < 0.7 ? 'Alta' : 'Muito alta');

export function showCreator(ui, slot) {
  const { config, jobs } = ui.data;
  const pick = {
    mode: 'desafio', name: '', personality: pickOne(Object.keys(config.personalities)), difficulty: 'normal', housing: 'dividir', gym: false, study: true, seed: '',
    gender: 'nd', allLooks: false, look: randomLook('nd', dice),
    job: { kind: 'clt', title: '', scale: '5x2', shift: 'comercial', mode: 'presencial', offset: 6, offDays: [6], benefits: { vt: true, va: jobs.benefits.va.cents } },
  };
  const social = socialPick();
  const options = () => ({ ...pick, name: pick.name.trim() || 'Você', job: { ...pick.job, salaryCents: challengeSalary(ui.data, pick.job.kind) ?? 0 }, social: { ...social } });

  ui.preview = { look: pick.look };
  ui.previewCanvas = hiCanvas(44, 50, { class: 'preview', role: 'img', 'aria-label': 'Prévia do personagem' });
  const info = el('div', { class: 'preview-info' });
  const body = el('div', { class: 'creator-body' });

  const cards = (value, set, list, key) => el('div', { class: 'cards', role: 'radiogroup' }, list.map(([id, title, ...lines]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(value === id), class: `card ${value === id ? 'on' : ''}`, data: { id: `${key}-${id}` }, onClick: () => { set(id); ui.sound.play('click'); draw(`[data-id="${key}-${id}"]`); } }, el('strong', {}, title), lines.filter(Boolean).map((l) => el('small', {}, l)))));
  const select = (label, value, set, list, id) => el('label', { class: 'field' }, label, el('select', { data: { id }, onChange: (e) => { set(e.target.value); draw(`[data-id="${id}"]`); } }, list.map(([v, t]) => el('option', { value: v, selected: String(v) === String(value) }, t))));
  const check = (label, checked, set) => el('label', { class: 'check' }, el('input', { type: 'checkbox', checked, onChange: (e) => { set(e.target.checked); draw(); } }), label);
  const shown = () => (pick.allLooks ? 'nd' : pick.gender);
  const cycle = (key) => {
    const label = LOOK_LABELS[key], names = LOOKS[key];
    const move = (d) => { pick.look[key] = nextLook(shown(), key, pick.look[key], d); ui.sound.play('click'); draw(`[data-id="${key}${d}"]`); };
    return el('div', { class: 'cycle' }, el('span', {}, label), el('button', { type: 'button', 'aria-label': `${label}: anterior`, data: { id: `${key}-1` }, onClick: () => move(-1) }, '‹'), names[0].startsWith('#') ? el('i', { class: 'swatch', style: `background:${names[pick.look[key]]}` }) : el('b', {}, names[pick.look[key]]), el('button', { type: 'button', 'aria-label': `${label}: próximo`, data: { id: `${key}1` }, onClick: () => move(1) }, '›'));
  };

  /** Mostra o efeito das escolhas antes de começar: pressão, desgaste e as próximas duas semanas. */
  const box = el('div', { class: 'work-summary', 'aria-live': 'polite' });
  function summary() {
    let game;
    try { game = Game.create(ui.data, { ...options(), seed: 'previa' }); } catch (e) { box.replaceChildren(el('p', { class: 'neg' }, e.message)); return; }
    const s = game.state;
    info.replaceChildren(el('strong', {}, pick.name.trim() || 'Seu nome aqui'), el('span', {}, s.job.title || jobs.kinds[s.job.kind].name), el('span', {}, s.job.salaryCents ? `${formatMoney(s.job.salaryCents)} por mês` : 'Renda variável'));
    if (!hasBoss(s)) {
      const row = game.activities().find((a) => a.effects.range);
      const start = s.debts.reduce((t, d) => t + d.cents, 0);
      box.replaceChildren(el('p', {}, el('strong', {}, `Você começa com ${formatMoney(s.moneyCents)}`), start ? ` e uma dívida de ${formatMoney(start)}.` : '.'), row ? el('p', {}, `Cada dia de trabalho rende de ${formatMoney(row.effects.range[0])} a ${formatMoney(row.effects.range[1])} no começo.`) : el('p', {}, 'Bicos, ajuda da família e vagas ficam no celular.'));
      return;
    }
    const p = jobPressure(s.job, ui.data);
    const need = neededKnowledge(s.job.salaryCents);
    box.replaceChildren(
      el('p', {}, el('strong', {}, describeJob(s.job, ui.data))),
      el('div', { class: 'pressure' }, el('span', {}, `Pressão: ${pressureText(p).toLowerCase()}`), el('div', { class: `meter ${p >= 0.7 ? 'hot' : ''}` }, el('i', { style: `width:${Math.round(p * 100)}%` }))),
      el('p', { class: 'muted' }, `Esperam ${need} de conhecimento, e você começa com ${s.attrs.knowledge}. Abaixo disso, a produtividade cai mais rápido.`),
      el('p', {}, 'Cada expediente normal:'), effectChips(game.behaviors()[0].preview),
      el('p', {}, 'Seus primeiros 14 dias:'),
      el('div', { class: 'strip' }, Array.from({ length: 14 }, (_, i) => { const on = isWorkday(s, ui.data, i + 1); return el('span', { class: on ? 'on' : '', title: `${WEEKDAYS[i % 7]}: ${on ? 'trabalho' : 'folga'}` }, el('small', {}, WEEKDAYS[i % 7][0]), on ? 'T' : 'F'); })),
      el('p', { class: 'muted' }, 'T é trabalho, F é folga.'));
  }

  /** A renda inicial só aparece: quem decide é a configuração do jogo. */
  function lockedPay(id, kind) {
    const cents = challengeSalary(ui.data, id);
    return el('div', { class: 'locked-pay', data: { id: 'locked-pay' } }, icon(cents === null ? 'dice' : 'lock', 30), el('div', {},
      el('small', {}, cents === null ? 'Renda inicial' : 'Salário inicial'),
      el('b', {}, cents !== null ? `${formatMoney(cents)} por mês` : kind.self ? 'Renda variável' : 'Sem salário por enquanto'),
      el('span', {}, cents !== null ? 'Queria escolher o próprio salário? A gente também. Aumento, promoção e emprego melhor você conquista jogando.' : kind.self ? 'Depende da clientela, da sua experiência e de quantos dias você trabalha.' : 'Bicos, ajuda da família e vagas do TrampoJá seguram as pontas até aparecer um emprego.')));
  }

  function workSection() {
    const { job } = pick;
    const kind = jobs.kinds[job.kind];
    const parts = [el('h2', {}, 'Sua vida profissional'), cards(job.kind, (id) => { job.kind = id; const k = jobs.kinds[id]; if (k.boss) { if (!k.scales.includes(job.scale)) job.scale = k.scales[0]; if (id !== 'clt' && job.shift === 'comercial') job.shift = 'vespertino'; } }, Object.entries(jobs.kinds).map(([id, k]) => [id, k.name, k.desc, `+ ${k.good}`, `- ${k.bad}`]), 'kind')];
    parts.push(el('label', { class: 'field' }, 'Sua profissão (opcional, só para a história)', el('input', { type: 'text', maxLength: 30, value: job.title, placeholder: 'Ex.: confeiteira, eletricista, astronauta', onInput: (e) => { job.title = e.target.value; summary(); } })));
    parts.push(lockedPay(job.kind, kind));
    if (kind.boss) {
      const fixedShift = job.scale === 'flex' ? ['flexivel'] : job.scale === '12x36' ? ['comercial', 'noturno'] : job.scale === 'meio' ? ['matutino', 'vespertino', 'noturno'] : ['matutino', 'vespertino', 'comercial', 'noturno'];
      if (!fixedShift.includes(job.shift)) [job.shift] = fixedShift;
      parts.push(el('div', { class: 'grid-fields' },
        select('Escala', job.scale, (v) => { job.scale = v; }, kind.scales.map((id) => [id, jobs.scales[id].name]), 'scale'),
        select('Turno', job.shift, (v) => { job.shift = v; }, fixedShift.map((id) => [id, `${jobs.shifts[id].name} (${shiftHours({ ...job, shift: id }, ui.data)})`]), 'shift'),
        select('Modalidade', job.mode, (v) => { job.mode = v; }, Object.entries(jobs.modes).map(([id, m]) => [id, m.name]), 'mode'),
        job.scale === '6x1' ? select('Dia da folga', job.offset, (v) => { job.offset = Number(v); }, WEEKDAYS.map((w, i) => [i, w]), 'offset') : null));
      parts.push(el('p', { class: 'muted' }, `${jobs.scales[job.scale].desc} ${jobs.shifts[job.shift].desc} ${jobs.modes[job.mode].desc}`));
      if (job.scale === 'custom') parts.push(el('fieldset', { class: 'days' }, el('legend', {}, 'Dias de folga'), WEEKDAYS.map((w, i) => check(w, job.offDays.includes(i), (on) => { job.offDays = on ? [...job.offDays, i] : job.offDays.filter((d) => d !== i); }))));
      const list = Object.entries(jobs.benefits).filter(([id, b]) => (kind.benefits === true || kind.benefits.includes(id)) && !(b.remote && job.mode === 'presencial'));
      parts.push(el('fieldset', { class: 'benefits' }, el('legend', {}, 'Benefícios'), list.map(([id, b]) => el('div', {}, check(`${b.name}${b.cents ? ` (${formatMoney(b.cents)})` : ''}`, !!job.benefits[id], (on) => { if (on) job.benefits[id] = b.cents ?? true; else delete job.benefits[id]; }), el('small', {}, b.desc)))));
      parts.push(el('p', { class: 'muted' }, 'São regras de jogo, não um cálculo trabalhista.'));
      parts.push(button('Sortear condições', () => { job.scale = pickOne(kind.scales); job.shift = pickOne(['matutino', 'vespertino', 'comercial', 'noturno']); job.mode = pickOne(Object.keys(jobs.modes)); job.offset = Math.floor(Math.random() * 7); job.benefits = {}; for (const [id, b] of list) if (Math.random() < 0.45) job.benefits[id] = b.cents ?? true; draw(); }, { ico: 'dice', cls: 'small' }));
    }
    parts.push(box);
    return el('section', { class: 'work-section' }, parts);
  }

  function draw(focus) {
    setVoice(pick.gender);
    body.replaceChildren(...[
      el('section', {}, el('p', { class: 'mode-tag' }, icon('star', 20), 'Desafio de 30 dias'), el('p', { class: 'muted' }, 'Salário inicial fixo, três objetivos sorteados e nota de D a S. Aumento, só conquistando no jogo. O mês acaba no dia 30, e não tem segunda chance.'), el('h2', {}, 'Quem é você'),
        el('label', { class: 'field' }, 'Nome', el('input', { type: 'text', maxLength: 16, value: pick.name, placeholder: 'Como te chamam?', autocomplete: 'off', data: { id: 'name' }, onInput: (e) => { pick.name = e.target.value; summary(); } })),
        el('h3', {}, 'Gênero'), cards(pick.gender, (id) => { pick.gender = id; Object.assign(pick.look, fitLook(pick.look, shown())); if (!pick.allLooks && id !== 'nd' && id !== 'nb') Object.assign(pick.look, { ...randomLook(id, dice), skin: pick.look.skin, hairColor: pick.look.hairColor }); }, Object.entries(GENDERS).map(([id, name]) => [id, name, GENDER_HINT[id]]), 'gender'),
        el('h3', {}, 'Visual'), Object.keys(LOOK_LABELS).map(cycle),
        ['mulher', 'homem'].includes(pick.gender) ? check('Mostrar as opções de todos os gêneros', pick.allLooks, (on) => { pick.allLooks = on; Object.assign(pick.look, fitLook(pick.look, shown())); }) : null,
        button('Sortear visual', () => { Object.assign(pick.look, randomLook(shown(), dice)); draw(); }, { ico: 'dice', cls: 'small' })),
      workSection(),
      socialSection(social, cards),
      el('section', { data: { part: 'personality' } }, el('h2', {}, 'Personalidade'), cards(pick.personality, (id) => { pick.personality = id; }, Object.entries(config.personalities).map(([id, p]) => [id, p.name, p.good.startsWith('+') ? p.good : `+ ${p.good}`, `- ${p.bad}`]), 'personality')),
      el('section', {}, el('h2', {}, 'Moradia'), cards(pick.housing, (id) => { pick.housing = id; }, Object.entries(config.housing).filter(([, h]) => h.start).map(([id, h]) => [id, h.name, h.desc]), 'housing'),
        check('Estudar na faculdade, com aulas e avaliações', pick.study, (on) => { pick.study = on; }), check('Começar com plano na academia', pick.gym, (on) => { pick.gym = on; })),
      el('section', {}, el('h2', {}, 'Dificuldade'), cards(pick.difficulty, (id) => { pick.difficulty = id; }, Object.entries(config.difficulties).map(([id, d]) => [id, `${d.name}: ${d.tag}`, d.desc]), 'difficulty'),
        el('details', {}, el('summary', {}, 'Repetir uma partida com seed'), el('label', { class: 'field' }, 'Seed (opcional)', el('input', { type: 'text', maxLength: 40, value: pick.seed, placeholder: 'Deixe vazio para sortear', onInput: (e) => { pick.seed = e.target.value; } })))),
      el('div', { class: 'creator-go' }, button('Voltar', () => ui.menu(), { cls: 'ghost' }), button('Começar o mês', start, { cls: 'primary', ico: 'play' })),
    ].filter(Boolean));
    summary();
    ui.dirty = true;
    if (focus) body.querySelector(focus)?.focus();
  }

  function start() {
    if (!pick.name.trim()) { ui.toast('Falta o seu nome.', 'bad'); const input = body.querySelector('[data-id="name"]'); input.focus(); input.scrollIntoView({ block: 'center' }); return; }
    try {
      const game = Game.create(ui.data, options());
      ui.saves.save(slot, game.state);
      ui.loading(() => ui.start(game.state, slot));
    } catch (e) { ui.toast(e.message, 'bad'); }
  }

  ui.screen('creator', el('aside', { class: 'preview-box' }, ui.previewCanvas, info), body);
  draw();
}
