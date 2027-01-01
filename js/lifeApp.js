/** Minha Vida: o aplicativo que reúne o que passa de um mês para o outro. Só mostra e chama o motor; nenhuma regra mora aqui. */
import { avatar, el, button, effectChips } from './dom.js';
import { icon } from './art.js';
import { MONTHS, monthOfYear, yearOf } from './calendar.js';
import { formatMoney } from './economy.js';
import { MAX_DREAMS, dreamView, dreamsOf } from './dreams.js';
import { AREAS, fameOf, fameText, heardRumors } from './fame.js';
import { billsAt } from './gameState.js';
import { HOMES, moveBlock, moveCost } from './home.js';
import { waiting } from './later.js';
import { DECOR, PETS, PLAN_MAX, plannable, tripBlock, tripCents } from './lifeActions.js';
import { forPerson, newsOf, profileOf } from './npcLife.js';
import { LEVEL_NAMES, shownTraits } from './traits.js';
import { CREDITS, courseOf } from './study.js';
import { birthdayOf } from './seasons.js';
import { isKnown } from './people.js';
import { patrimonyOf } from './wealth.js';
import { companyOf } from './company.js';
import { lifeHints } from './today.js';

/** Data de um dia corrido: "12 de março" e, do segundo ano em diante, o ano. */
export const dateText = (on) => { const month = Math.floor((on - 1) / 30) + 1; return `${((on - 1) % 30) + 1} de ${MONTHS[monthOfYear(month) - 1].toLowerCase()}${month > 12 ? `, ano ${yearOf(month)}` : ''}`; };
const meter = (n, cls = '') => el('div', { class: `meter ${cls}` }, el('i', { style: `width:${Math.max(0, Math.min(100, n))}%` }));
const p = (text, cls = 'muted') => el('p', { class: cls }, text);
/** Lista de lembretes do dia. Também aparece em "O que fazer agora?". */
export function hintList(ui, onGo) {
  const list = lifeHints(ui.game.state, ui.data);
  return list.map((h) => el('button', { type: 'button', class: 'way hint', data: { hint: h.id }, disabled: !h.go, onClick: () => onGo(h.go) }, el('span', { class: 'hint-line' }, icon(h.ico, 18), ui.game.say(h.text))));
}

const SECTIONS = [
  ['sonhos', 'Meus sonhos', 'star'], ['jeito', 'Personalidade', 'question'], ['aberto', 'O que ainda volta', 'clock'], ['linha', 'Linha do tempo', 'book'], ['boatos', 'O que falam de você', 'chat'], ['pessoas', 'A vida dos outros', 'heart'],
  ['moradia', 'Moradia', 'home'], ['casa', 'Enfeites e bichos', 'party'], ['cursos', 'Cursos e faculdade', 'faculdade'], ['viagens', 'Viagens', 'map'], ['rotina', 'Minha rotina', 'calendar'],
];
const NEEDS_LIFE = ['sonhos', 'moradia', 'casa', 'cursos', 'viagens', 'rotina'];

const VIEWS = {
  sonhos(ph) {
    const { ui, s, data } = ph, now = dreamsOf(s, data), rest = data.dreams.map((d) => dreamView(s, data, d.id)).filter((d) => !d.active && !d.done && !d.steps.every((x) => x.ok));
    const step = (x) => el('li', { class: x.ok ? 'pos' : '' }, `${x.ok ? '✓' : '○'} ${x.text}`, x.ok || x.goal === 1 ? null : el('small', { class: 'inline' }, ` (${x.now.toLocaleString('pt-BR')} de ${x.goal.toLocaleString('pt-BR')})`));
    const card = (d) => el('div', { class: 'block', data: { dream: d.id } }, el('strong', {}, icon(d.icon, 16), ' ', d.name), el('span', {}, d.text), d.active ? meter(d.percent) : null, el('ul', { class: 'plain checks' }, d.steps.map(step)), effectChips(d.reward),
      ph.act(d.active ? 'Deixar para depois' : 'Quero isso', () => ui.game.life('dream', d.id), { ok: d.active || now.length < MAX_DREAMS, reason: 'Três sonhos por vez.', cls: d.active ? 'small ghost' : 'small', quiet: true }));
    return [p(`Escolha até ${MAX_DREAMS}. Dá para trocar quando quiser, e o que você já conquistou conta.`), now.length ? [el('h3', {}, 'Em andamento'), now.map(card)] : null, el('h3', {}, 'Outros sonhos'), rest.map(card),
      s.vida.doneDreams.length ? [el('h3', {}, 'Realizados'), s.vida.doneDreams.map((d) => ph.row(data.dreams.find((x) => x.id === d.id).name, `Em ${dateText(d.on)}`, icon('check', 20)))] : null];
  },
  jeito(ph) {
    const list = shownTraits(ph.s, ph.data);
    return [p('Ninguém escolheu isso para você. Sai do que você faz todo dia, e muda se você mudar.'),
      list.length ? list.map((t) => el('div', { class: 'block', data: { trait: t.id } }, el('strong', {}, t.name, ' ', el('span', { class: 'tag' }, LEVEL_NAMES[t.level])), el('span', {}, t.text), meter(t.score / 10), el('small', {}, t.level > 1 ? t.effect : 'Ainda de leve: não muda nenhum número.')))
        : p('Ainda não dá para dizer quem você é. Uns dias de hábito resolvem.', 'result')];
  },
  aberto(ph) {
    const { s, data, ui } = ph, list = waiting(s), open = ui.game.stories().open;
    return [p('Escolhas que ainda podem voltar. O jogo não conta quando nem como.'), list.length ? list.map((x) => ph.row(ui.game.say(`Você escolheu: ${x.choice}`), ui.game.say(`Em ${x.from.startsWith('"') ? x.from : `"${x.from}"`}, ${dateText(x.made)}`), null)) : p('Nada pendente. Ou nada que você saiba.', 'result'),
      open.length ? [el('h3', {}, 'Histórias em andamento'), open.map((x) => ph.row(x.title, x.hook, null))] : null, data.config && s.scheduled.length ? p('E tem coisa marcada para os próximos dias.') : null];
  },
  linha(ph) {
    const { s, ui } = ph, list = [...s.vida.chronicle].reverse().slice(0, ph.view.n ?? 25);
    return [list.length ? el('ol', { class: 'timeline' }, list.map((c) => el('li', { class: c.big ? 'big' : '' }, el('small', {}, dateText(c.on)), ui.game.say(c.text)))) : p('Sua história começa agora. Por enquanto, só o começo.', 'result'),
      s.vida.chronicle.length > list.length ? button('Ver mais', () => { ph.view = { at: 'linha', n: (ph.view.n ?? 25) + 25 }; ui.renderPhone(); }, { cls: 'small wide' }) : null];
  },
  boatos(ph) {
    const { s, ui, data } = ph, list = heardRumors(s);
    return [Object.entries(AREAS).map(([id, name]) => { const n = fameOf(s, id); return el('div', { class: 'block', data: { area: id } }, el('strong', {}, `${name}: ${n}`), meter(n), el('small', {}, fameText(n))); }),
      el('h3', {}, 'Boatos que chegaram até você'), list.length ? list.map((r) => el('div', { class: 'block' }, el('strong', {}, ui.game.say(r.about === 'eu' ? `Estão dizendo que ${r.text}` : r.text)), el('small', {}, `Já sabem: ${r.knows.filter((id) => isKnown(s, id)).map((id) => ui.game.person(id).name).join(', ') || 'alguém que você não conhece'}`),
        r.about === 'eu' && r.bad ? el('div', { class: 'pair' }, [['explicar', 'Explicar'], ['desmentir', 'Desmentir'], ['desculpas', 'Pedir desculpa']].map(([way, t]) => ph.act(t, () => ui.game.life('rumor', r.id, way), { ok: !s.limits.day.boato && !!s.vida.on, reason: '', showText: true }))) : null)) : p('Silêncio. Ou o grupo sem você já existe.', 'result'),
      s.limits.day.boato ? p('Você já conversou sobre isso hoje.') : null, data.npcs.length ? p('Boato só anda entre pessoas que se conhecem. Quem é próximo de você conta o que ouviu.') : null];
  },
  pessoas(ph) {
    const { s, ui, data } = ph;
    return ui.game.contacts().map((n) => { const x = profileOf(s, data, n.id), news = newsOf(s, n.id, 60), b = birthdayOf(s, n.id); return el('div', { class: 'row person-row', data: { person: n.id } }, avatar(n.look), el('div', { class: 'grow' }, el('strong', {}, n.name), el('small', {}, ui.game.say(`${forPerson(x.job, n.id).replace(/^./, (c) => c.toUpperCase())}. Quer ${x.goal}. Gosta de ${x.likes.join(' e ')}.`)),
      s.vida.on ? el('small', {}, `${x.away ? `Está longe: ${x.away}. ` : ''}Aniversário: ${b.day} de ${MONTHS[b.month - 1].toLowerCase()}.${x.love ? ui.game.say(` Está com {${x.love}}.`) : ''}`) : null, news ? el('small', { class: 'news' }, ui.game.say(news.text)) : null)); });
  },
  moradia(ph) {
    const { s, ui, data } = ph;
    return [ph.row(data.config.housing[s.housing].name.replace(/^(Alugar|Comprar) uma? /, '').replace(/^./, (c) => c.toUpperCase()), 'Onde você mora hoje', icon('home', 24)), el('h3', {}, 'Mudar de casa'),
      HOMES.filter((id) => id !== s.housing).map((id) => { const h = data.config.housing[id], c = moveCost(s, data, id), at = billsAt(s, data, id), why = moveBlock(s, data, id), all = c.plan ? `Entrada de ${formatMoney(c.cents)} e ${c.plan.months} parcelas de ${formatMoney(c.monthly)}, mais ${formatMoney(at.rent)} de ${h.rentName.toLowerCase()}.` : `${c.cents ? `Mudança: ${formatMoney(c.cents)}. ` : ''}${h.rentName}: ${formatMoney(at.rent)} por mês.`, whole = `${all} Contas da casa, tudo somado: cerca de ${formatMoney(at.total)} por mês.`;
        return el('div', { class: 'block', data: { home: id } }, el('strong', {}, h.name), el('span', {}, h.desc), el('small', {}, whole), ph.act(h.buy ? 'Comprar' : 'Mudar', () => ui.game.life('move', id), { ok: !why, reason: why, confirm: `${h.name}? ${whole}`, showText: true, sfx: 'money' })); }),
      p('Os valores são os de hoje. O bairro acompanha o seu salário, e tudo tem reajuste uma vez por ano.')];
  },
  casa(ph) {
    const { s, ui } = ph;
    return [el('h3', { class: 'first' }, 'Cores da casa'), Object.entries(DECOR).map(([key, names]) => el('label', { class: 'field' }, key === 'parede' ? 'Parede' : 'Piso', el('select', { data: { decor: key }, onChange: (e) => ui.run(() => ui.game.life('decor', key, Number(e.target.value)), { quiet: true }) }, names.map((t, i) => el('option', { value: i, selected: (s.vida.decor[key] ?? 0) === i }, t))))),
      p('É só aparência, e muda na hora em todos os cômodos. O que você compra na loja também aparece na casa.'), el('h3', {}, 'Bichos'), s.vida.pets.map((x) => ph.row(x.name, `${PETS.find((t) => t.id === x.id).name} desde ${dateText(x.since)}`, icon('heart', 22))),
      PETS.filter((x) => !s.vida.pets.some((y) => y.id === x.id)).map((x) => el('div', { class: 'block', data: { pet: x.id } }, el('strong', {}, x.name), el('span', {}, x.text), el('small', {}, `${formatMoney(x.cents)} agora e ração todo mês. Anima você todo dia.`), ph.act('Adotar', () => ui.game.life('adopt', x.id), { ok: s.housing !== 'pais', reason: 'Na casa da sua mãe não pode.', confirm: `Adotar um ${x.name.toLowerCase()}? É um compromisso de verdade, com boleto.`, showText: true })))];
  },
  cursos(ph) {
    const { s, ui, data } = ph, busy = Object.values(s.vida.courses).some((n) => n >= 0);
    return [s.vida.degree ? ph.row('Diploma na parede', 'Você se formou', icon('check', 22)) : el('div', { class: 'block' }, el('strong', {}, s.study.active ? 'Faculdade em andamento' : 'Faculdade parada'), meter((s.vida.credits / CREDITS) * 100), el('small', {}, `${s.vida.credits} de ${CREDITS} meses aprovados para se formar. Mês com média abaixo de 6 não conta.`),
      ph.act(s.study.active ? 'Trancar' : 'Voltar a estudar', () => ui.game.life('study', !s.study.active), { cls: 'small ghost', confirm: s.study.active ? 'Trancar a faculdade? O que você já fez continua valendo.' : null, showText: true })),
    el('h3', {}, 'Cursos rápidos'), data.courses.map((c) => { const n = s.vida.courses[c.id]; return el('div', { class: 'block', data: { course: c.id } }, el('strong', {}, c.name), el('span', {}, c.text), el('small', {}, c.gives), n === -1 ? el('span', { class: 'tag' }, 'Concluído') : n >= 0 ? [meter((n / c.classes) * 100), el('small', {}, `${n} de ${c.classes} aulas. Faça em Faculdade, no mapa.`)]
      : ph.act(`Matricular por ${formatMoney(c.priceCents)}`, () => ui.game.life('course', c.id), { ok: !busy, reason: 'Termine o curso atual primeiro.', confirm: `${c.name}: ${c.classes} aulas por ${formatMoney(c.priceCents)}?`, showText: true, sfx: 'money' })); })];
  },
  viagens(ph) {
    const { s, ui, data } = ph;
    return [p('Viagem usa dias de verdade: só dá para ir com folga em todos eles. Feriado, fim de semana e férias ajudam.'), data.trips.map((t) => { const why = tripBlock(s, data, t); return el('div', { class: 'block', data: { trip: t.id } }, el('strong', {}, t.name, s.vida.places.includes(t.id) ? el('span', { class: 'tag' }, 'Já foi') : null), el('span', {}, t.text), el('small', {}, `${t.nights} noite${t.nights > 1 ? 's' : ''} · ${formatMoney(tripCents(s, t))}, à vista${t.course ? ` · pede ${courseOf(data, t.course).name.toLowerCase()}` : ''}`), effectChips(t.fx),
      ph.act('Fazer as malas', () => ui.game.travel(t.id), { ok: !why, reason: why, confirm: `${t.name}: ${t.nights} noite${t.nights > 1 ? 's' : ''} por ${formatMoney(tripCents(s, t))}?`, showText: true })); })];
  },
  rotina(ph) {
    const { s, ui, data } = ph, list = plannable(data), plan = s.vida.plan ?? { semana: [], fds: [] };
    const set = (key, i, id) => { const next = { ...plan, [key]: [...plan[key]] }; if (id) next[key][i] = id; else next[key].splice(i, 1); ui.run(() => ui.game.life('plan', next), { quiet: true }); };
    const block = (key, title) => [el('h3', {}, title), Array.from({ length: Math.min(PLAN_MAX, plan[key].length + 1) }, (_, i) => el('label', { class: 'field' }, `${i + 1}ª prioridade`, el('select', { data: { plan: `${key}-${i}` }, onChange: (e) => set(key, i, e.target.value) }, el('option', { value: '' }, 'Deixar livre'), list.map((a) => el('option', { value: a.id, selected: plan[key][i] === a.id }, ui.game.say(a.name))))))];
    return [p('O automático trabalha, come, toma banho e dorme sozinho. Aqui você diz o que ele tenta fazer no tempo livre, nesta ordem.'), block('semana', 'De segunda a sexta'), block('fds', 'Fim de semana'),
      s.vida.plan ? button('Apagar a rotina', () => ui.run(() => ui.game.life('plan', null), { quiet: true }), { cls: 'small ghost wide' }) : null, button('Ligar o automático', () => { ui.togglePhone(false); ui.autopilot(); }, { cls: 'small wide', ico: 'play' })];
  },
};

export function renderLife(ph) {
  const { s, ui, data } = ph, at = ph.view?.at;
  if (at && VIEWS[at]) return [el('h3', { class: 'first' }, SECTIONS.find((x) => x[0] === at)[1]), !s.vida.on && NEEDS_LIFE.includes(at) ? p('Isto abre quando o primeiro mês acabar e você escolher continuar a história.', 'result') : VIEWS[at](ph)];
  const hints = hintList(ui, (go) => { if (go.app === 'vida') ph.open('vida', go.view); else ui.goHelp(go); });
  const parts = [
    el('div', { class: 'balance' }, el('small', {}, s.vida.on ? `${MONTHS[monthOfYear(s.month) - 1]}, ano ${yearOf(s.month)} · mês ${s.month} da sua vida adulta` : 'Primeiro mês'), el('b', {}, formatMoney(patrimonyOf(s, data))), el('small', {}, 'patrimônio, já sem as dívidas'), s.job.active && s.vida.on ? el('small', {}, `Trabalha em: ${companyOf(s.job).name.toLowerCase()}`) : null),
    s.vida.on ? [el('h3', {}, 'Hoje na sua vida'), hints.length ? el('div', { class: 'ways' }, hints) : p('Nada urgente. Um dia normal também é vida.')] : p('Sobreviva ao mês. Depois dele, sua história continua, e este aplicativo ganha sonhos, moradia, cursos e viagens.', 'result'),
    el('div', { class: 'life-grid' }, SECTIONS.map(([id, name, ico]) => el('button', { type: 'button', class: 'life-btn', data: { life: id }, onClick: () => ph.open('vida', { at: id }) }, icon(ico, 26), el('span', {}, name)))),
  ];
  // Em tela pequena, o menu vem antes das novidades para caber na primeira página
  return ui.small ? [parts[0], parts[2], parts[1]].flat() : parts;
}
