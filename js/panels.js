/** Painéis de consulta: missões, histórias, agenda, sugestões, necessidades, mochila, visual e a ficha do personagem. */
import { avatar, el, button, effectChips } from './dom.js';
import { icon } from './art.js';
import { ATTRIBUTES, ATTR_NAMES } from './gameState.js';
import { WEEKDAYS, agendaOf, weekdayOf } from './calendar.js';
import { formatMoney } from './economy.js';
import { durationText, hhmm } from './time.js';
import { LOOKS } from './look.js';
import { LOOK_LABELS, nextLook } from './peopleEditor.js';
import { hiCanvas } from './person.js';
import { drawPerson } from './art.js';
import { jobTitle } from './career.js';
import { careFor } from './moodCare.js';
import { moodDialog } from './moodPanel.js';
import { OBJECTIVES } from './objectives.js';
import { head } from './sheets.js';
import { isBad, missionRow } from './hud.js';
import { hintList } from './lifeApp.js';
import { monthName } from './yearbook.js';
import { shownTraits } from './traits.js';

const NEED = {
  energy: ['Cai a cada hora acordado e em tudo que cansa. Abaixo de 15, nada pesado sai do papel.', ['dormir', 'cochilar', 'nada', 'cafe']],
  happiness: ['Cai um pouco a cada noite. Lazer, gente boa e pequenas vitórias seguram.', ['caminhar', 'filme', 'serie', 'talk', 'videogame']],
  health: ['Sente falta de sono, comida e movimento.', ['treinar', 'caminhar', 'cozinhar', 'dormir']],
  hunger: ['Sobe com as horas. Acima de 70, rouba energia e saúde.', ['cozinhar', 'comunitario', 'lanche', 'delivery', 'pastel']],
  stress: ['Sobe com trabalho, conta e imprevisto. Em 100, é burnout.', ['banho_longo', 'caminhar', 'filme', 'treinar', 'nada']],
  knowledge: ['Melhora as notas, a produtividade e as vagas que você alcança.', ['estudar', 'biblioteca', 'aula', 'ler']],
  reputation: ['É como te veem no trabalho e na cidade. Abre propostas e promoções.', ['trabalhar', 'hora_extra', 'mutirao', 'monitoria']],
  social: ['Cai quando você some. Abaixo de 25, a solidão dói.', ['talk', 'invite', 'conhecer', 'uma_so', 'observar']],
};

/** Uma necessidade: o que ela faz, como está e até quatro caminhos para cuidar. */
export function needSheet(ui, key) {
  const { game } = ui, v = game.state.attrs[key];
  const [text, care] = NEED[key];
  const list = careFor(game, { care });
  return ui.sheet((close) => [head(ATTR_NAMES[key], key, close, `${v} de 100${isBad(key, v) ? '. Precisa de cuidado' : ''}`), el('div', { class: `bar big ${isBad(key, v) ? 'low' : ''}` }, el('i', { style: `width:${v}%` })), el('p', {}, text),
    el('h3', {}, 'O que ajuda agora'), list.length ? el('div', { class: 'ways' }, list.map((c) => el('button', { type: 'button', class: 'way', disabled: !c.ok, onClick: () => { close(); ui.goHelp(c.go); } }, el('strong', {}, c.label), el('small', {}, c.ok ? c.sub : c.reason)))) : el('p', { class: 'muted' }, 'Nada disponível agora. Descanse e tente mais tarde.')]);
}

const hints = (ui, close) => { const list = hintList(ui, (go) => close(go)); return list.length ? [el('h3', {}, 'Hoje na sua vida'), el('div', { class: 'ways' }, list)] : null; };
/** "O que fazer agora?": até três sugestões. Tocar leva até lá e não faz nada sozinho. */
export async function adviceSheet(ui) {
  const list = ui.game.advice();
  ui.read = 'agora';
  const go = await ui.sheet((close) => [head('O que fazer agora?', 'help', close, `${hhmm(ui.game.state.minute)} · sugestões para este momento`),
    el('div', { class: 'ways' }, list.map((a, i) => el('button', { type: 'button', class: `way ${i ? '' : 'top'}`, data: { advice: a.id }, onClick: () => close(a.go) }, el('strong', {}, a.title), el('small', {}, a.why)))), hints(ui, close), el('p', { class: 'muted' }, 'São só sugestões. A vida é sua, o boleto também.')]);
  if (go && !ui.tour) await ui.follow(go);
}

const REWARD = 'Se cumprir';
export async function missionSheet(ui, id) {
  const m = ui.game.missions().find((x) => x.id === id);
  if (!m) return;
  const kind = { obrigacao: 'Obrigação', especial: 'Oportunidade de hoje', opcional: 'Objetivo opcional' }[m.kind];
  const unit = (n) => (m.unit === 'min' ? durationText(n) : m.unit === 'cents' ? formatMoney(n) : n);
  const go = await ui.sheet((close) => [head(m.title, m.kind === 'especial' ? 'star' : m.kind === 'obrigacao' ? 'clock' : 'check', close, `${kind} · ${m.state === 'aberta' ? m.due : { feita: 'Feita', perdida: 'Não deu', adiada: 'Fica para amanhã' }[m.state]}`), el('p', {}, m.text),
    m.want ? el('div', { class: 'progress' }, el('div', { class: 'meter' }, el('i', { style: `width:${(m.have / m.want) * 100}%` })), el('small', {}, `${unit(m.have)} de ${unit(m.want)}`)) : null,
    el('h3', {}, 'Como fazer'), el('p', {}, m.how), el('div', { class: 'sides' }, el('div', { class: 'side-good' }, el('small', {}, REWARD), effectChips(m.reward)), el('div', { class: 'side-bad' }, el('small', {}, 'Se não cumprir'), el('p', {}, m.fail))),
    m.state === 'aberta' && m.go ? button('Ir até lá', () => close(m.go), { cls: 'primary wide', autofocus: true, data: { confirm: 'ir' } }) : null, m.state === 'aberta' ? el('p', { class: 'muted center' }, 'O botão só leva você. Nada é feito ou gasto sem confirmar.') : null]);
  if (go) await ui.follow(go);
}

/** Missões, histórias e agenda em abas. */
export function missionsSheet(ui, tab = 'hoje') {
  const { game, data } = ui;
  return ui.sheet((close, box) => {
    const body = el('div', {});
    const tabs = [['hoje', 'Hoje'], ['historias', 'Histórias'], ['mes', 'O mês']];
    const nav = el('div', { class: 'tabs', role: 'tablist' });
    const draw = () => {
      const s = game.state, phase = game.phase();
      nav.replaceChildren(...tabs.map(([id, t]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(id === tab), data: { tab: id }, onClick: () => { tab = id; draw(); } }, t)));
      if (tab === 'hoje') {
        const list = game.missions();
        const block = (kind, title) => { const own = list.filter((m) => m.kind === kind); return own.length ? [el('h3', {}, title), own.map((m) => missionRow(ui, m))] : null; };
        body.replaceChildren(el('div', { class: 'missions' }, block('obrigacao', 'Obrigações'), block('especial', 'Oportunidade especial'), block('opcional', 'Objetivos opcionais'), list.length ? null : el('p', { class: 'muted' }, 'Nada marcado para hoje.')));
      } else if (tab === 'historias') {
        const log = game.stories();
        body.replaceChildren(...[log.open.length ? el('h3', {}, 'Em andamento') : null, ...log.open.map((x) => el('div', { class: 'story open' }, el('strong', {}, x.title), el('small', {}, x.hook))), log.done.length ? el('h3', {}, 'Encerradas') : null,
          ...[...log.done].reverse().slice(0, 20).map((x) => el('div', { class: `story ${x.ending.good ? 'good' : ''}` }, el('small', {}, `${x.title} · dia ${x.day}${s.vida.on ? ` · ${monthName(x.month)}` : ''}`), el('strong', {}, x.ending.title), el('p', {}, x.ending.text))), !log.open.length && !log.done.length ? el('p', { class: 'muted' }, 'Nenhuma história começou ainda. Elas aparecem conforme você vive o mês.') : null].filter(Boolean));
      } else {
        body.replaceChildren(el('p', { class: 'phase' }, el('strong', {}, `Semana de ${phase.name.toLowerCase()}`), el('small', {}, phase.text)), el('h3', {}, 'Objetivos do desafio'), el('ul', { class: 'plain' }, s.objectives.map((id) => el('li', {}, OBJECTIVES[id].text))),
          el('h3', {}, 'O que o mês lembra'), s.memory.length ? el('ul', { class: 'plain' }, s.memory.slice(-8).reverse().map((m) => el('li', {}, el('small', {}, `Dia ${((m.day - 1) % 30) + 1}`), ` ${cap(game.say(m.text))}.`))) : el('p', { class: 'muted' }, 'Suas escolhas importantes ficam registradas aqui, e algumas voltam.'));
      }
    };
    draw();
    return [head('Missões e histórias', 'check', close, game.state.vida.on ? `${game.state.day} de ${monthName(game.state.month).toLowerCase()}` : `Dia ${game.state.day} de ${data.config.days}`), nav, body];
  }, { cls: 'wide' });
}
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** Hoje e os próximos dias. */
export function agendaSheet(ui) {
  const { game, data } = ui, s = game.state;
  const today = game.agenda();
  const days = [1, 2, 3, 4].map((d) => s.day + d).filter((d) => d <= data.config.days);
  return ui.sheet((close) => [head('Agenda', 'calendar', close, `Agora são ${hhmm(s.minute)}`), el('h3', {}, 'Hoje'),
    today.length ? el('div', { class: 'lines' }, today.map((c) => el('div', { class: 'line still' }, el('b', { class: 'when' }, hhmm(c.from)), el('span', { class: 'grow' }, el('strong', {}, game.say(c.title)), el('small', {}, `até as ${hhmm(c.to)}${c.leave < c.from ? ` · saia às ${hhmm(c.leave)}` : ''}`))))) : el('p', { class: 'muted' }, 'Nada marcado. O dia é seu.'),
    days.map((d) => { const list = agendaOf(s, data, d); return [el('h3', {}, `${WEEKDAYS[weekdayOf(s.month, d)]}, dia ${d}`), list.length ? el('ul', { class: 'plain' }, list.map((a) => el('li', {}, game.say(a.text)))) : el('p', { class: 'muted' }, 'Livre.')]; }),
    button('Abrir o calendário', () => { close(); ui.goHelp({ app: 'calendario' }); }, { cls: 'wide', ico: 'calendario' })]);
}

/** O que você tem: comida, vales, coisas da casa e o que está a caminho. */
export function bagSheet(ui) {
  const { game, data } = ui, s = game.state;
  const row = (ico, title, sub) => el('div', { class: 'line still' }, icon(ico, 30), el('span', { class: 'grow' }, el('strong', {}, title), el('small', {}, sub)));
  const own = data.items.filter((i) => s.items.includes(i.id));
  return ui.sheet((close) => [head('Mochila e despensa', 'cart', close, 'O que você tem e o que está chegando'), el('div', { class: 'lines' },
    row('food', `${s.portions} ${s.portions === 1 ? 'porção' : 'porções'} de comida`, s.portions ? 'Cada prato ou marmita usa uma.' : 'A geladeira está vazia. O mercado resolve.'),
    s.job.active && (s.wallets.va || s.job.benefits?.va) ? row('card', `Vale-alimentação: ${formatMoney(s.wallets.va)}`, 'Só passa no mercado.') : null, s.job.active && (s.wallets.vr || s.job.benefits?.vr) ? row('card', `Vale-refeição: ${formatMoney(s.wallets.vr)}`, 'Vale em almoço, delivery e pastel.') : null,
    s.job.kind && !s.job.active ? null : s.self.stock ? row('cart', `Estoque: ${s.self.stock}`, 'Para abrir o negócio.') : null, row('academia', s.gym ? 'Plano da academia ativo' : 'Sem plano na academia', s.gym ? 'Aproveite: ele é cobrado de qualquer jeito.' : 'Dá para contratar no aplicativo.')),
    el('h3', {}, 'Suas coisas'), own.length ? el('div', { class: 'lines' }, own.map((i) => row('loja', i.name, i.desc))) : el('p', { class: 'muted' }, 'Nada comprado ainda. O Carrinho Cheio agradece a preferência.'),
    s.deliveries.length ? [el('h3', {}, 'A caminho'), el('div', { class: 'lines' }, s.deliveries.map((d) => row('bus', data.items.find((i) => i.id === d.item).name, `Chega no dia ${((d.arrives - 1) % 30) + 1}`)))] : null,
    button('Ver a loja', () => { close(); ui.goHelp({ app: 'loja' }); }, { cls: 'wide', ico: 'loja' })]);
}

/** Troca de visual, com a prévia ao lado. */
export async function lookSheet(ui) {
  const { game } = ui, look = { ...game.state.look };
  const canvas = hiCanvas(44, 50, { class: 'preview', role: 'img', 'aria-label': 'Prévia do visual' });
  const paint = () => { const c = canvas.getContext('2d'); c.clearRect(0, 0, 44, 50); drawPerson(c, 22, 45, look, { t: 900, mood: 'feliz', dir: 0 }); };
  const ok = await ui.sheet((close) => {
    const list = el('div', { class: 'grow' });
    const draw = () => { paint(); list.replaceChildren(...['outfit', 'acc', 'hair', 'hairColor', 'face'].map((key) => {
      const names = LOOKS[key], move = (d) => { look[key] = nextLook(game.state.gender, key, look[key], d); ui.sound.play('click'); draw(); };
      return el('div', { class: 'cycle' }, el('span', {}, LOOK_LABELS[key]), el('button', { type: 'button', 'aria-label': `${LOOK_LABELS[key]}: anterior`, onClick: () => move(-1) }, '‹'), names[0].startsWith('#') ? el('i', { class: 'swatch', style: `background:${names[look[key]]}` }) : el('b', {}, names[look[key]]), el('button', { type: 'button', 'aria-label': `${LOOK_LABELS[key]}: próximo`, onClick: () => move(1) }, '›'));
    })); };
    draw();
    return [head('Mudar o visual', 'star', close, 'É só aparência. Não gasta tempo nem dinheiro.'), el('div', { class: 'look-edit' }, canvas, list), button('Ficar com esse', () => close(true), { cls: 'primary wide' })];
  }, { cls: 'wide' });
  if (ok) { game.restyle(look); ui.render(); ui.toast('Visual novo. Os boletos são os mesmos.'); }
}

/** Ficha do personagem: quem é, como está e como anda o trabalho e os estudos. */
export function youSheet(ui) {
  const { game } = ui, s = game.state;
  const later = (fn) => (close) => { close(); fn(); };
  return ui.sheet((close) => [head(s.name, avatar(s.look, 60), close, s.age ? `${s.age} anos · ${jobTitle(s, ui.data)}` : jobTitle(s, ui.data)),
    el('div', { class: 'attrs full' }, ATTRIBUTES.map((k) => { const v = s.attrs[k]; return el('button', { type: 'button', class: `attr ${isBad(k, v) ? 'alert' : ''}`, onClick: () => later(() => needSheet(ui, k))(close) }, icon(k, 20), el('span', {}, ATTR_NAMES[k]), el('b', {}, String(v)), el('div', { class: `bar ${['hunger', 'stress'].includes(k) ? 'inv' : ''}` }, el('i', { style: `width:${v}%` }))); })),
    el('h3', {}, 'O que você sente'), el('div', { class: 'mood-list' }, game.moods().map((m) => el('button', { type: 'button', class: `mood-row ${m.tone}`, onClick: () => moodDialog(ui, m.id) }, icon(`mood_${m.id}`, 30), el('strong', {}, m.name)))),
    el('h3', {}, 'Vida'), el('ul', { class: 'plain' }, [
      s.job.active ? `Trabalho: ${jobTitle(s, ui.data)}, estabilidade ${s.job.stability ?? '--'}, ${s.job.warnings ?? 0} advertência(s)` : 'Sem emprego no momento',
      s.study.active ? 'Faculdade: matrícula ativa' : 'Sem faculdade neste mês', `Experiência: ${s.xp}`, s.sleepDebt >= 60 ? `Sono atrasado: ${durationText(s.sleepDebt)}` : 'Sono em dia', `Moradia: ${ui.data.config.housing[s.housing].name.toLowerCase()}`].map((t) => el('li', {}, t))),
    shownTraits(s, ui.data).length ? [el('h3', {}, 'Seu jeito'), el('div', { class: 'chips' }, shownTraits(s, ui.data).slice(0, 6).map((t) => el('span', { class: 'chip' }, t.name)))] : null,
    el('div', { class: 'modal-actions' }, button('Mudar o visual', () => later(() => lookSheet(ui))(close), { ico: 'star', cls: 'small' }), button('Álbum de emoções', () => later(() => ui.moodAlbum())(close), { ico: 'mood_alto_astral', cls: 'small' }))], { cls: 'wide' });
}
