/** Criação do personagem: aparência, vida profissional e, no modo Minha realidade, a vida financeira inteira. */
import { el, button, effectChips } from './dom.js';
import { icon, LOOKS } from './art.js';
import { hiCanvas } from './person.js';
import { Game } from './gameEngine.js';
import { formatMoney } from './economy.js';
import { challengeSalary, jobPressure, neededKnowledge } from './gameState.js';
import { WEEKDAYS, hasBoss, isWorkday } from './calendar.js';
import { describeJob, shiftHours } from './career.js';
import { socialOptions, socialPick, socialSection } from './peopleEditor.js';

export const MODE_INFO = {
  desafio: ['Modo Desafio', 'Salário inicial fixo, 30 dias, três objetivos e nota de D a S. Aumento, só conquistando no jogo.', 'star'],
  vida: ['Modo Vida Adulta', 'Você escolhe ou sorteia o salário. Sem data para acabar, com carreira, férias e compras grandes.', 'calendar'],
  realidade: ['Minha realidade', 'Seu salário, sua escala e suas contas de verdade, tudo editável. Não vale nota nem conquista.', 'home'],
};
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
const reais = (cents) => String(Math.round(cents / 100));
const toCents = (text, max = 1e6) => Math.round(Math.min(max, Math.max(0, Number(String(text).replace(',', '.')) || 0)) * 100);
const pressureText = (p) => (p < 0.25 ? 'Leve' : p < 0.45 ? 'Moderada' : p < 0.7 ? 'Alta' : 'Muito alta');

export function showCreator(ui, slot, mode) {
  const { config, jobs } = ui.data;
  const real = mode === 'realidade';
  const locked = mode === 'desafio';
  const pick = {
    mode, name: '', personality: pickOne(Object.keys(config.personalities)), difficulty: 'normal', housing: 'dividir', gym: false, study: true, studyPeriod: null, seed: '', age: '',
    look: { skin: Math.floor(Math.random() * 6), hair: Math.floor(Math.random() * 9), hairColor: Math.floor(Math.random() * 6), outfit: Math.floor(Math.random() * 8), acc: Math.floor(Math.random() * 6), body: Math.floor(Math.random() * 5) },
    job: { kind: 'clt', title: '', salary: '200000', customSalary: 200000, scale: '5x2', shift: 'comercial', mode: 'presencial', offset: 6, offDays: [6], benefits: { vt: true, va: jobs.benefits.va.cents } },
    custom: { moneyCents: 50000, cardLimitCents: 80000, debtCents: 0, transport: 'onibus', bills: { aluguel: 60000, agua: 5000, energia: 12000, internet: 9000, celular: 4000, academia: 0, transporte: 20000, outras: 0 } },
  };
  const social = socialPick(ui.data);
  let randomSalary = pickOne(jobs.salaryBands);
  const salaryCents = () => (locked ? challengeSalary(ui.data, pick.job.kind) ?? 0 : real || pick.job.salary === 'custom' ? pick.job.customSalary : pick.job.salary === 'random' ? randomSalary : Number(pick.job.salary));
  const options = () => ({ ...pick, name: pick.name.trim() || 'Você', age: pick.age ? Number(pick.age) : null, studyPeriod: pick.studyPeriod ?? undefined, job: { ...pick.job, salaryCents: salaryCents() }, custom: real ? pick.custom : undefined, social: socialOptions(ui.data, social) });

  ui.preview = { look: pick.look };
  ui.previewCanvas = hiCanvas(44, 50, { class: 'preview', role: 'img', 'aria-label': 'Prévia do personagem' });
  const info = el('div', { class: 'preview-info' });
  const body = el('div', { class: 'creator-body' });

  const cards = (value, set, list, key) => el('div', { class: 'cards', role: 'radiogroup' }, list.map(([id, title, ...lines]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(value === id), class: `card ${value === id ? 'on' : ''}`, data: { id: `${key}-${id}` }, onClick: () => { set(id); ui.sound.play('click'); draw(`[data-id="${key}-${id}"]`); } }, el('strong', {}, title), lines.filter(Boolean).map((l) => el('small', {}, l)))));
  const select = (label, value, set, list, id) => el('label', { class: 'field' }, label, el('select', { data: { id }, onChange: (e) => { set(e.target.value); draw(`[data-id="${id}"]`); } }, list.map(([v, t]) => el('option', { value: v, selected: String(v) === String(value) }, t))));
  const money = (label, cents, set, max = 1e6) => el('label', { class: 'field money' }, label, el('span', {}, 'R$', el('input', { type: 'number', min: 0, max, step: 1, inputMode: 'decimal', value: reais(cents), onInput: (e) => { set(toCents(e.target.value, max)); summary(); } })));
  const check = (label, checked, set) => el('label', { class: 'check' }, el('input', { type: 'checkbox', checked, onChange: (e) => { set(e.target.checked); draw(); } }), label);
  const cycle = (key, label, names) => {
    const move = (d) => { const n = names.length; pick.look[key] = (pick.look[key] + d + n) % n; ui.sound.play('click'); draw(`[data-id="${key}${d}"]`); };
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

  /** No Desafio, a renda inicial só aparece: quem decide é a configuração do jogo. */
  function lockedPay(id, kind) {
    const cents = challengeSalary(ui.data, id);
    return el('div', { class: 'locked-pay', data: { id: 'locked-pay' } }, icon(cents === null ? 'dice' : 'lock', 30), el('div', {},
      el('small', {}, cents === null ? 'Renda inicial' : 'Salário inicial do Desafio'),
      el('b', {}, cents !== null ? `${formatMoney(cents)} por mês` : kind.self ? 'Renda variável' : 'Sem salário por enquanto'),
      el('span', {}, cents !== null ? 'Queria escolher o próprio salário? A gente também. Aumento, promoção e emprego melhor você conquista jogando.' : kind.self ? 'Depende da clientela, da sua experiência e de quantos dias você trabalha.' : 'Bicos, ajuda da família e vagas do TrampoJá seguram as pontas até aparecer um emprego.')));
  }

  function workSection() {
    const { job } = pick;
    const kind = jobs.kinds[job.kind];
    const parts = [el('h2', {}, 'Sua vida profissional'), cards(job.kind, (id) => { job.kind = id; const k = jobs.kinds[id]; if (k.boss) { if (!k.scales.includes(job.scale) && !real) job.scale = k.scales[0]; if (id !== 'clt' && !real) { job.salary = 'custom'; job.customSalary = k.salaryCents; if (job.shift === 'comercial') job.shift = 'vespertino'; } } }, Object.entries(jobs.kinds).map(([id, k]) => [id, k.name, k.desc, `+ ${k.good}`, `- ${k.bad}`]), 'kind')];
    parts.push(el('label', { class: 'field' }, 'Sua profissão (opcional, só para a história)', el('input', { type: 'text', maxLength: 30, value: job.title, placeholder: 'Ex.: confeiteira, eletricista, astronauta', onInput: (e) => { job.title = e.target.value; summary(); } })));
    if (locked) parts.push(lockedPay(job.kind, kind));
    if (kind.boss) {
      const [min, max] = kind.salaryRange;
      const bands = jobs.salaryBands.filter((b) => b >= min && b <= max);
      const allowed = real ? Object.keys(jobs.scales) : kind.scales;
      const fixedShift = job.scale === 'flex' ? ['flexivel'] : job.scale === '12x36' ? ['comercial', 'noturno'] : job.scale === 'meio' ? ['matutino', 'vespertino', 'noturno'] : ['matutino', 'vespertino', 'comercial', 'noturno'];
      if (!fixedShift.includes(job.shift)) [job.shift] = fixedShift;
      parts.push(el('div', { class: 'grid-fields' },
        locked ? null : real ? money('Salário', job.customSalary, (c) => { job.customSalary = c; }, 50000) : select('Salário', job.salary, (v) => { job.salary = v; if (v === 'random') randomSalary = pickOne(bands.length ? bands : [kind.salaryCents]); }, [...bands.map((b) => [b, formatMoney(b)]), ['custom', 'Outro valor'], ['random', 'Sortear']], 'salary'),
        !real && !locked && job.salary === 'custom' ? money(`Valor (de ${formatMoney(min)} a ${formatMoney(max)})`, job.customSalary, (c) => { job.customSalary = c; }, max / 100) : null,
        select('Escala', job.scale, (v) => { job.scale = v; }, allowed.map((id) => [id, jobs.scales[id].name]), 'scale'),
        select('Turno', job.shift, (v) => { job.shift = v; }, fixedShift.map((id) => [id, `${jobs.shifts[id].name} (${shiftHours({ ...job, shift: id }, ui.data)})`]), 'shift'),
        select('Modalidade', job.mode, (v) => { job.mode = v; }, Object.entries(jobs.modes).map(([id, m]) => [id, m.name]), 'mode'),
        job.scale === '6x1' ? select('Dia da folga', job.offset, (v) => { job.offset = Number(v); }, WEEKDAYS.map((w, i) => [i, w]), 'offset') : null));
      parts.push(el('p', { class: 'muted' }, `${jobs.scales[job.scale].desc} ${jobs.shifts[job.shift].desc} ${jobs.modes[job.mode].desc}`));
      if (job.scale === 'custom') parts.push(el('fieldset', { class: 'days' }, el('legend', {}, 'Dias de folga'), WEEKDAYS.map((w, i) => check(w, job.offDays.includes(i), (on) => { job.offDays = on ? [...job.offDays, i] : job.offDays.filter((d) => d !== i); }))));
      const list = Object.entries(jobs.benefits).filter(([id, b]) => (real || kind.benefits === true || kind.benefits.includes(id)) && !(b.remote && job.mode === 'presencial'));
      parts.push(el('fieldset', { class: 'benefits' }, el('legend', {}, 'Benefícios'), list.map(([id, b]) => el('div', {}, check(`${b.name}${b.cents && !real ? ` (${formatMoney(b.cents)})` : ''}`, !!job.benefits[id], (on) => { if (on) job.benefits[id] = b.cents ?? true; else delete job.benefits[id]; }), el('small', {}, b.desc), real && b.cents && job.benefits[id] ? money('Valor por mês', job.benefits[id], (c) => { job.benefits[id] = Math.max(100, c); }, 3000) : null))));
      parts.push(el('p', { class: 'muted' }, 'Férias valem para todos, a cada 12 meses de casa. O décimo terceiro é da CLT. São regras de jogo, não um cálculo trabalhista.'));
      parts.push(button('Sortear condições', () => { job.salary = 'random'; randomSalary = pickOne(bands.length ? bands : [kind.salaryCents]); if (real) job.customSalary = randomSalary; job.scale = pickOne(kind.scales); job.shift = pickOne(['matutino', 'vespertino', 'comercial', 'noturno']); job.mode = pickOne(Object.keys(jobs.modes)); job.offset = Math.floor(Math.random() * 7); job.benefits = {}; for (const [id, b] of list) if (Math.random() < 0.45) job.benefits[id] = b.cents ?? true; draw(); }, { ico: 'dice', cls: 'small' }));
    }
    parts.push(box);
    return el('section', { class: 'work-section' }, parts);
  }

  function realitySection() {
    const { custom } = pick;
    const bill = (id, label) => money(label, custom.bills[id], (c) => { custom.bills[id] = c; });
    return el('section', {}, el('h2', {}, 'Suas contas e sua rotina'), el('p', { class: 'muted' }, 'Tudo fica só neste aparelho.'),
      el('div', { class: 'grid-fields' }, el('label', { class: 'field' }, 'Idade', el('input', { type: 'number', min: 14, max: 99, value: pick.age, placeholder: 'Opcional', onInput: (e) => { pick.age = e.target.value; } })),
        money('Saldo no banco', custom.moneyCents, (c) => { custom.moneyCents = c; }), money('Limite do cartão', custom.cardLimitCents, (c) => { custom.cardLimitCents = c; }), money('Dívidas', custom.debtCents, (c) => { custom.debtCents = c; }),
        select('Como você se locomove', custom.transport, (v) => { custom.transport = v; }, [['onibus', 'Transporte público'], ['carro', 'Carro ou moto'], ['bicicleta', 'Bicicleta'], ['ape', 'A pé']], 'transport'),
        pick.study ? select('Horário da faculdade', pick.studyPeriod ?? 'auto', (v) => { pick.studyPeriod = v === 'auto' ? null : Number(v); }, [['auto', 'O que não brigar com o trabalho'], [0, 'Manhã'], [1, 'Tarde'], [2, 'Noite']], 'study') : null),
      el('h3', {}, 'Despesas por mês'), el('div', { class: 'grid-fields' }, bill('aluguel', 'Moradia'), bill('agua', 'Água'), bill('energia', 'Energia'), bill('internet', 'Internet'), bill('celular', 'Celular'), bill('transporte', 'Transporte'), pick.gym ? bill('academia', 'Academia') : null, bill('outras', 'Outras')));
  }

  function draw(focus) {
    body.replaceChildren(...[
      el('section', {}, el('p', { class: 'mode-tag' }, icon(MODE_INFO[mode][2], 20), MODE_INFO[mode][0]), el('p', { class: 'muted' }, MODE_INFO[mode][1]), el('h2', {}, 'Quem é você'),
        el('label', { class: 'field' }, 'Nome', el('input', { type: 'text', maxLength: 16, value: pick.name, placeholder: 'Como te chamam?', autocomplete: 'off', data: { id: 'name' }, onInput: (e) => { pick.name = e.target.value; summary(); } })),
        cycle('skin', 'Tom de pele', LOOKS.skin), cycle('hair', 'Cabelo', LOOKS.hair), cycle('hairColor', 'Cor do cabelo', LOOKS.hairColor), cycle('body', 'Corpo', LOOKS.body), cycle('outfit', 'Roupa', LOOKS.outfit), cycle('acc', 'Acessório', LOOKS.acc),
        button('Sortear visual', () => { for (const [k, n] of Object.entries({ skin: 6, hair: 9, hairColor: 8, outfit: 8, acc: 6, body: 5 })) pick.look[k] = Math.floor(Math.random() * n); draw(); }, { ico: 'dice', cls: 'small' })),
      workSection(),
      real ? realitySection() : null,
      socialSection(ui, social, { cards, draw, skip: () => body.querySelector('[data-part="personality"]').scrollIntoView({ block: 'start', behavior: ui.still ? 'auto' : 'smooth' }) }),
      el('section', { data: { part: 'personality' } }, el('h2', {}, 'Personalidade'), cards(pick.personality, (id) => { pick.personality = id; }, Object.entries(config.personalities).map(([id, p]) => [id, p.name, p.good.startsWith('+') ? p.good : `+ ${p.good}`, `- ${p.bad}`]), 'personality')),
      el('section', {}, el('h2', {}, 'Moradia'), cards(pick.housing, (id) => { pick.housing = id; }, Object.entries(config.housing).map(([id, h]) => [id, h.name, h.desc]), 'housing'),
        check('Estudar na faculdade, com aulas e avaliações', pick.study, (on) => { pick.study = on; }), check('Começar com plano na academia', pick.gym, (on) => { pick.gym = on; if (on && !pick.custom.bills.academia) pick.custom.bills.academia = 10000; })),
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
