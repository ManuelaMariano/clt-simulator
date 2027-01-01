/** Retrospectiva do mês: o fim da partida. Só mostra o que `retrospective` calculou. */
import { avatar, el, svg, button } from './dom.js';
import { icon, VIEW } from './art.js';
import { drawScene } from './scenes.js';
import { hiCanvas } from './person.js';
import { ATTRIBUTES, ATTR_NAMES, BAD_WHEN_HIGH } from './gameState.js';
import { formatMoney } from './economy.js';
import { OBJECTIVES, S_LIFE } from './objectives.js';
import { canShare, downloadImage, resultImage, shareImage, yearImage } from './shareImage.js';
import { MONTHS, monthOfYear } from './calendar.js';
import { compareMonths, monthName, traitChanges, yearBook } from './yearbook.js';
import { dreamsOf } from './dreams.js';
import { shownTraits } from './traits.js';
import { paginate } from './pager.js';

const CATEGORY = { moradia: 'Moradia', contas: 'Contas', alimentacao: 'Alimentação', lazer: 'Lazer', compras: 'Compras', transporte: 'Transporte', saude: 'Saúde', casa: 'Casa', faculdade: 'Faculdade', familia: 'Família', juros: 'Juros e multas', negocio: 'Negócio', faltas: 'Faltas', outros: 'Outros' };
const FILE = 'clt-simulator-resultado.png';
const stat = (value, label, cls = '') => el('div', { class: 'stat' }, el('b', { class: cls }, value), el('small', {}, label));
const count = (n, one, many) => stat(n, n === 1 ? one : many);

export function showEnding(ui) {
  const s = ui.game.state;
  const r = ui.game.retrospective();
  const say = (t) => ui.game.say(t);
  ui.sound.play(r.victory ? 'achievement' : 'bad');
  const art = hiCanvas(VIEW.w, VIEW.h, { class: 'end-art', 'aria-hidden': 'true' });
  drawScene(art.getContext('2d'), r.victory ? 'praca' : 'quarto', { ...s, period: r.victory ? 0 : 2 }, ui.data, { x: 6, y: 6.6, dir: 0, pose: r.victory ? 'comemorar' : null }, 900, r.victory ? 'feliz' : 'triste', true);
  const exams = Object.values(r.exams);
  const tales = ui.game.stories().done.filter((t) => t.month === s.month), going = s.vida.on || s.stories.active.length ? ui.game.stories().open : [];
  const book = monthOfYear(s.month) === 12 ? yearBook(s) : null;
  const mood = ui.data.moods.find((m) => m.id === r.mood);
  const moment = (title, m, none) => el('div', { class: 'moment' }, el('h3', {}, title), m ? [el('strong', {}, `Dia ${m.day}: ${say(m.title)}`), el('p', {}, say(m.choice)), el('small', {}, m.cents < 0 ? `Custou ${formatMoney(-m.cents)}` : m.cents > 0 ? `Rendeu ${formatMoney(m.cents)}` : `Poupou ${formatMoney(m.saved)}`)] : el('p', { class: 'muted' }, none));

  /** Gera a imagem com o botão travado, para um clique duplo não baixar duas. */
  const withImage = (fn, draw = () => resultImage(s, ui.data, r)) => async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    try { const text = await fn(await draw()); if (text) ui.toast(text); } catch (err) { ui.toast(err.message, 'bad'); }
    b.disabled = false;
  };
  const share = async (canvas) => {
    const done = await shareImage(canvas, FILE, `Terminei o mês no CLT Simulator: "${r.title}", ${r.score.total} pontos.`);
    if (done !== 'sem-suporte') return '';
    await downloadImage(canvas, FILE);
    return 'Este navegador não compartilha imagens. Baixei para você postar.';
  };

  const parts = [el('section', { class: `end-hero ${r.victory ? 'win' : 'lose'}` }, art, el('div', {}, el('p', { class: 'event-tag' }, `Fim de ${s.vida.on ? monthName(s.month).toLowerCase() : 'mês'}: ${r.victory ? 'no azul' : 'no vermelho'}`), el('h1', {}, r.title), el('p', {}, r.text), button('Continuar minha história', () => ui.continueLife(), { cls: 'primary', ico: 'play', data: { go: 'continuar' } }))),
    book ? yearSection(ui, book, withImage) : null,
    el('section', { class: 'score' }, el('div', { class: `rank ${r.score.rank}`, role: 'img', 'aria-label': `Classificação ${r.score.rank}` }, r.score.rank), el('div', {}, el('h2', {}, `${r.score.total} pontos de 1.000`), el('p', { class: 'rank-title' }, r.rankTitle), r.score.heldBack ? el('p', { class: 'neg' }, `Tinha pontos para nota S, mas ela pede ${S_LIFE.happiness} de felicidade e ${S_LIFE.social} de vida social no dia 30.`) : null, el('div', { class: 'chips' }, Object.entries(r.score.parts).map(([k, v]) => el('span', { class: 'chip' }, `${k[0].toUpperCase()}${k.slice(1)}: ${v}`))),
      el('ul', { class: 'plain checks' }, s.objectives.map((id) => { const ok = r.score.done.includes(id); return el('li', { class: ok ? 'pos' : 'neg' }, `${ok ? '✓' : '✗'} ${OBJECTIVES[id].text}`); })))),
    el('section', {}, el('h2', {}, 'Seu dinheiro'), el('div', { class: 'stats' }, stat(formatMoney(r.incomeCents), 'recebidos'), stat(formatMoney(r.spentCents), 'gastos'), stat(formatMoney(r.leftCents), 'sobraram na conta e na reserva'), stat(formatMoney(r.debtCents), 'em dívidas e contas abertas', r.debtCents ? 'neg' : ''),
      stat(`${r.billsPaid} de ${r.billsTotal}`, 'contas pagas'), count(r.lateBills, 'conta atrasou', 'contas atrasaram'), stat(formatMoney(r.leisureCents), 'em lazer'), stat(formatMoney(r.impulseCents), 'em compras por impulso'))),
    monthSection(ui),
    el('section', { class: 'two' }, moment('Melhor decisão financeira', r.money.best, 'Nenhuma se destacou. O dinheiro só passou.'), moment('Pior decisão financeira', r.money.worst, 'Nenhuma! Guarde esta tela para a posteridade.')),
    el('section', { class: 'charts' }, el('figure', {}, el('figcaption', {}, 'Seu dinheiro dia a dia (conta e reserva)'), lineChart(r.history)), el('figure', {}, el('figcaption', {}, r.categories.length ? `Para onde foi: ${CATEGORY[r.categories[0][0]] ?? 'Outros'} liderou` : 'Você não gastou nada. Como?'), barChart(r.categories))),
    el('section', {}, el('h2', {}, 'Sua vida'), el('div', { class: 'stats' }, count(r.workedDays, 'dia trabalhado', 'dias trabalhados'), count(r.absences, 'falta', 'faltas'), stat(`${r.studyHours} h`, 'de estudo'), stat(exams.length ? (exams.reduce((a, b) => a + b, 0) / exams.length).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '--', 'média na faculdade'),
      count(r.roles, 'rolê', 'rolês'), count(r.newPeople, 'pessoa nova na sua vida', 'pessoas novas na sua vida'), count(r.invites.received, 'convite recebido', 'convites recebidos'), stat(`${r.invites.accepted} e ${r.invites.refused}`, 'convites aceitos e recusados'), count(r.invites.missed, 'furo ou convite perdido', 'furos ou convites perdidos'))),
    tales.length ? el('section', {}, el('h2', {}, `Histórias que você viveu (${tales.length})`), el('ul', { class: 'plain tales' }, tales.map((t) => el('li', {}, el('strong', {}, `${t.title}: ${t.ending?.title ?? 'ficou em aberto'}`), t.ending?.text ? el('p', {}, t.ending.text) : null)))) : null,
    going.length ? el('section', {}, el('h2', {}, 'Ainda em aberto'), el('ul', { class: 'plain tales' }, going.map((t) => el('li', {}, el('strong', {}, t.title), el('p', {}, `${t.hook} Continua no mês que vem, se você seguir.`))))) : null,
    el('section', { class: 'two' }, el('div', {}, el('h2', {}, 'O que você mais sentiu'), mood ? el('div', { class: 'top-mood' }, icon(`mood_${mood.id}`, 60), el('div', {}, el('strong', {}, mood.name), el('small', {}, `Em ${r.moodDays} de ${ui.data.config.days} dias`), el('small', {}, `Você viveu ${r.moodsSeen} das ${ui.data.moods.length} emoções.`))) : el('p', { class: 'muted' }, 'Esta partida começou antes das emoções existirem.')),
      el('div', {}, el('h2', {}, 'Quem mudou com você'), r.bonds.length ? el('ul', { class: 'plain bonds' }, r.bonds.slice(0, 6).map((b) => { const p = ui.game.person(b.id); const d = b.to - b.from; return el('li', {}, avatar(p.look, 40), el('span', { class: 'grow' }, p.name, r.par === b.id ? el('small', {}, ` (${r.bond.toLowerCase()})`) : null), el('span', {}, `${b.from} → ${b.to}`), el('b', { class: d < 0 ? 'neg' : 'pos' }, `${d > 0 ? '+' : ''}${d}`)); })) : el('p', { class: 'muted' }, 'Ninguém se aproximou nem se afastou.'))),
    el('section', { class: 'two' }, el('div', {}, el('h2', {}, 'Decisões que pesaram'), r.decisions.length ? el('ul', { class: 'plain' }, r.decisions.map((d) => el('li', {}, el('strong', {}, `Dia ${d.day}: ${say(d.title)}. `), say(`${d.choice}: ${d.result}`)))) : el('p', {}, 'Um mês sem grandes emoções.')),
      el('div', {}, el('h2', {}, 'Você mudou'), el('ul', { class: 'plain evo' }, ATTRIBUTES.map((k) => { const d = r.attrs[k] - r.startAttrs[k]; const good = BAD_WHEN_HIGH.has(k) ? d <= 0 : d >= 0; return el('li', {}, icon(k, 18), ` ${ATTR_NAMES[k]}: ${r.startAttrs[k]} → ${r.attrs[k]} `, el('b', { class: good ? 'pos' : 'neg' }, `${d > 0 ? '+' : ''}${d}`)); })))),
    el('section', {}, el('h2', {}, `Conquistas desta partida (${r.unlocked.length})`), el('div', { class: 'trophies' }, r.unlocked.map((id) => { const a = ui.data.achievements.find((x) => x.id === id); return el('div', { class: `trophy on ${a.rarity}` }, icon(a.icon, 30), el('div', {}, el('strong', {}, a.name), el('span', {}, a.desc))); }))),
    el('section', {}, el('h2', {}, 'E agora?'), el('p', {}, s.vida.on ? 'O mês que vem começa com tudo do jeito que está: dinheiro, dívidas, pessoas e promessas.' : 'Você sobreviveu ao mês. Se continuar, tudo fica: emprego, contas, amizades e o que você deixou pendente.'),
      el('div', { class: 'end-go' }, button('Continuar minha história', () => ui.continueLife(), { cls: 'primary big-choice', ico: 'play' }), button('Começar uma nova vida', () => ui.playAgain(), { cls: 'big-choice', ico: 'star', data: { go: 'nova' } }), button('Voltar ao menu', () => ui.menu(), { cls: 'ghost big-choice', ico: 'home', data: { go: 'menu' } }))),
    el('div', { class: 'end-go' }, button('Baixar imagem', withImage(async (c) => { await downloadImage(c, FILE); return 'Imagem pronta para postar.'; }), { ico: 'star' }),
      canShare() ? button('Compartilhar', withImage(share), { ico: 'socialapp' }) : null, button('Todas as conquistas', () => ui.achievementsDialog(), { ico: 'reputation' }), s.months.length > 1 ? button('Histórico', () => ui.historyDialog(), { ico: 'book' }) : null)];
  // Em tela grande tudo fica numa página só. No celular, cada assunto é uma aba e nada depende de rolar até o fim.
  const [hero, year, score, money, month, moments, charts, life, tales_, going_, bonds, changes, trophies, next, share_] = parts;
  const TABS = [['Resumo', [hero, score]], ['Ano', [year]], ['Mês', [month]], ['Dinheiro', [money, moments, charts]], ['Vida', [life, changes]], ['Gente', [bonds, tales_, going_]], ['Mais', [next, share_, trophies]]].map(([name, list]) => [name, list.filter(Boolean)]).filter(([, list]) => list.length);
  const body = el('div', { class: 'end-body' }), pages = {};
  let tab = 0;
  function draw(focus = false) {
    const box = body.parentElement, { small } = ui;
    box.classList.toggle('tabbed', small);
    for (const n of [bar, foot]) n.hidden = !small;
    for (const n of box.querySelectorAll('.off-page')) n.classList.remove('off-page');
    if (!small) { body.replaceChildren(...parts.filter(Boolean)); body.classList.remove('paged'); return; }
    body.replaceChildren(...TABS[tab][1]);
    [...bar.children].forEach((b, n) => { b.setAttribute('aria-selected', String(n === tab)); b.tabIndex = n === tab ? 0 : -1; });
    paginate(body, { store: pages, key: tab });
    if (focus) bar.children[tab].focus({ preventScroll: true });
  }
  const bar = el('div', { class: 'tabs', role: 'tablist', onKeydown: (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { tab = (tab + d + TABS.length) % TABS.length; draw(true); } } },
    TABS.map(([name], n) => el('button', { type: 'button', role: 'tab', onClick: () => { tab = n; ui.sound.play('click'); draw(true); } }, name)));
  const foot = el('div', { class: 'end-foot' }, button('Continuar minha história', () => ui.continueLife(), { cls: 'primary', ico: 'play', data: { go: 'continuar' } }));
  ui.screen('end', bar, body, foot);
  ui.refit = () => { if (body.isConnected) draw(); };
  draw();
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

/** O que mudou de um mês para o outro. Só aparece quando existe mais de um mês para comparar. */
function monthSection(ui) {
  const s = ui.game.state, cmp = compareMonths(s), dreams = dreamsOf(s, ui.data), last = s.months.at(-1);
  if (!s.vida.on || !last) return null;
  const show = (r, v) => (r.unit === 'cents' ? formatMoney(v) : String(v));
  const traits = traitChanges(ui.data, s.vida.traitStart, last.traits), top = last.top && ui.game.person(last.top);
  return el('section', { class: 'month-view' }, el('h2', {}, 'Este mês e o anterior'),
    cmp ? el('table', { class: 'compare' }, el('thead', {}, el('tr', {}, ['', MONTHS[monthOfYear(cmp.from) - 1], MONTHS[monthOfYear(cmp.to) - 1]].map((t) => el('th', { scope: 'col' }, t)))),
      el('tbody', {}, cmp.rows.map((r) => el('tr', {}, el('td', {}, r.name), el('td', {}, show(r, r.from)), el('td', { class: r.diff === 0 ? '' : (r.diff > 0) === r.up ? 'pos' : 'neg' }, show(r, r.to)))))) : null,
    el('ul', { class: 'plain facts' }, [
      top ? `Quem mais esteve no seu mês: ${top.name}.` : null, last.best ? `Momento do mês: ${ui.game.say(last.best)}` : null, last.study === 'dp' ? 'A faculdade não contou este mês: a média ficou abaixo de 6.' : last.study === 'passou' ? `Faculdade: mês aprovado, ${s.vida.credits} até aqui.` : last.study === 'formou' ? 'Você se formou neste mês.' : null,
      ...traits.map((t) => `Seu jeito: ${t.text.toLowerCase()}.`), ...dreams.map((d) => `Sonho "${d.name}": ${d.percent}%.`),
    ].filter(Boolean).map((t) => el('li', {}, t))));
}

const YEAR_FILE = 'clt-simulator-meu-ano.png';
/** Retrospectiva do ano, com o cartão próprio para guardar. */
function yearSection(ui, b, withImage) {
  const s = ui.game.state, draw = () => yearImage(s, ui.data, b, ui.game), top = b.top && ui.game.person(b.top);
  const max = Math.max(1, ...b.series.map((x) => Math.abs(x.cents)));
  return el('section', { class: 'year-view' }, el('p', { class: 'event-tag' }, 'Retrospectiva do ano'), el('h2', {}, `Seu ano ${b.year}`),
    el('div', { class: 'stats' }, stat(formatMoney(b.patrimonyTo), `patrimônio, era ${formatMoney(b.patrimonyFrom)}`, b.patrimonyTo < 0 ? 'neg' : ''), stat(formatMoney(b.incomeCents), 'recebidos no ano'), stat(formatMoney(b.spentCents), 'gastos no ano'), count(b.workedDays, 'dia trabalhado', 'dias trabalhados'),
      count(b.roles, 'rolê', 'rolês'), count(b.delivery, 'pedido de delivery', 'pedidos de delivery'), count(b.met, 'pessoa nova', 'pessoas novas'), count(b.crises, 'crise superada', 'crises superadas')),
    el('ul', { class: 'plain facts' }, [`Melhor mês: ${monthName(b.best.month).toLowerCase()}, com ${b.best.score ?? 0} pontos.`, b.worst.month !== b.best.month ? `Mês mais difícil: ${monthName(b.worst.month).toLowerCase()}, com ${b.worst.score ?? 0} pontos.` : null, top ? `Quem mais esteve com você: ${top.name}.` : null,
      b.categories.length ? `Para onde foi o dinheiro: ${(CATEGORY[b.categories[0][0]] ?? 'Outros').toLowerCase()} liderou, com ${formatMoney(b.categories[0][1])}.` : null, b.salaryFrom && b.salaryTo ? `Salário: de ${formatMoney(b.salaryFrom)} para ${formatMoney(b.salaryTo)}.` : null,
      b.dreams.length ? `Sonhos realizados: ${b.dreams.map((id) => ui.data.dreams.find((d) => d.id === id).name.toLowerCase()).join(', ')}.` : null, shownTraits(s, ui.data).length ? `Seu jeito hoje: ${shownTraits(s, ui.data).slice(0, 3).map((t) => t.name.toLowerCase()).join(', ')}.` : null].filter(Boolean).map((t) => el('li', {}, t))),
    b.moments.length ? [el('h3', {}, 'O que marcou'), el('ol', { class: 'timeline' }, b.moments.map((c) => el('li', { class: 'big' }, el('small', {}, MONTHS[monthOfYear(Math.floor((c.on - 1) / 30) + 1) - 1]), ui.game.say(c.text))))] : null,
    el('h3', {}, 'Patrimônio mês a mês'), el('div', { class: 'bars' }, b.series.map((x) => el('div', { class: 'bar-row' }, el('span', {}, MONTHS[monthOfYear(x.month) - 1].slice(0, 3)), el('div', {}, el('i', { class: x.cents < 0 ? 'minus' : '', style: `width:${Math.max(2, (Math.abs(x.cents) / max) * 100)}%` })), el('b', {}, formatMoney(x.cents))))),
    el('div', { class: 'end-go' }, button('Baixar a imagem do ano', withImage(async (c) => { await downloadImage(c, YEAR_FILE); return 'Seu ano virou imagem.'; }, draw), { ico: 'star' }),
      canShare() ? button('Compartilhar o ano', withImage(async (c) => { if (await shareImage(c, YEAR_FILE, `Meu ano ${b.year} no CLT Simulator.`) !== 'sem-suporte') return ''; await downloadImage(c, YEAR_FILE); return 'Este navegador não compartilha imagens. Baixei para você postar.'; }, draw), { ico: 'socialapp' }) : null));
}
