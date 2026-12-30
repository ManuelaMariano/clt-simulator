/** Painel de relógio e emoções, janela de detalhes e álbum. Só lê a partida: as regras ficam em moods.js e calendar.js. */
import { el, button, effectChips } from './dom.js';
import { icon } from './art.js';
import { ATTR_NAMES } from './gameState.js';
import { clockOf } from './calendar.js';
import { TONE_NAMES, phraseOf } from './moods.js';
import { careFor } from './moodCare.js';

/** Quantas emoções cabem no painel. O resto fica atrás do botão de mais. */
export const PANEL_MAX = 4;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const toneText = (m) => (m.kind === 'debuff' ? `${TONE_NAMES[m.tone]}, intensidade ${m.level} de 3` : m.kind === 'buff' ? `Bônus, intensidade ${m.level} de 3` : 'Neutro, sem bônus e sem penalidade');
const leftText = (n) => `Dura mais ${plural(n, 'período', 'períodos')}, se nada mudar antes.`;

function clockPanel(state) {
  const c = clockOf(state);
  return el('div', { class: `clock ${c.icon}`, role: 'group', 'aria-label': `${c.time}, ${c.period.toLowerCase()} de ${c.weekday.toLowerCase()}, ${c.day} de ${c.month}, ano ${c.year}` },
    el('span', { class: 'clock-ico' }, icon(c.icon, 36)),
    el('div', { class: 'clock-text' },
      el('div', { class: 'clock-now' }, el('b', { class: 'clock-time' }, c.time), el('span', { class: 'clock-period' }, c.period)),
      el('strong', { class: 'clock-week' }, c.weekday), el('span', { class: 'clock-date' }, `${c.day} de ${c.month} • Ano ${c.year}`)));
}

/** Botão com o ícone, a intensidade em traços e uma seta que diz se ajuda ou atrapalha. */
function badge(ui, m, { fresh, named }) {
  return el('button', { type: 'button', class: `mood ${m.tone} ${m.kind} ${fresh ? 'fresh' : ''} ${named ? 'named' : ''}`, title: m.name, data: { mood: m.id, key: `mood-${m.id}` }, 'aria-label': `${m.name}. ${toneText(m)}. Ver detalhes`, onClick: () => moodDialog(ui, m.id) },
    icon(`mood_${m.id}`, 30), el('i', { class: 'pips', 'aria-hidden': 'true' }, [1, 2, 3].map((n) => el('b', { class: n <= m.level ? 'on' : '' }))), el('i', { class: 'side', 'aria-hidden': 'true' }), named ? el('span', {}, m.name) : null);
}

/** Relógio e emoções, no canto de cima. `ui.felt` guarda o que já estava lá para destacar só o que é novo. */
export function vitals(ui) {
  const { state } = ui.game;
  const list = ui.game.moods();
  const before = ui.felt?.seed === state.seed ? ui.felt.ids : list.map((m) => m.id);
  ui.felt = { seed: state.seed, ids: list.map((m) => m.id) };
  const extra = list.length - PANEL_MAX;
  return el('div', { class: 'vitals' }, clockPanel(state),
    el('div', { class: 'moods', role: 'group', 'aria-label': 'Emoções' }, list.slice(0, PANEL_MAX).map((m, i) => badge(ui, m, { fresh: !before.includes(m.id), named: !i })),
      el('button', { type: 'button', class: 'mood more', data: { key: 'mood-more' }, title: 'Todas as emoções', 'aria-label': extra > 0 ? `Ver todas as emoções, mais ${extra}` : 'Ver todas as emoções', onClick: () => albumDialog(ui) }, extra > 0 ? `+${extra}` : '...')));
}

function valueRow(state, m) {
  if (!m.attr) return null;
  const v = state.attrs[m.attr];
  return el('div', { class: 'mood-value' }, el('span', {}, ATTR_NAMES[m.attr]), el('b', {}, `${v}/100`), el('div', { class: 'meter' }, el('i', { style: `width:${v}%` })));
}

function effectsBlock(fx) {
  const has = (o) => Object.values(o).some(Boolean);
  const rows = [has(fx.period) && ['A cada período', effectChips(fx.period)], has(fx.night) && ['Na virada do dia', effectChips(fx.night)]].filter(Boolean);
  if (!rows.length && !fx.notes.length) return el('p', { class: 'muted' }, 'Por enquanto, não muda nenhum número. É um aviso.');
  return [rows.map(([when, chips]) => el('div', { class: 'mood-fx' }, el('small', {}, when), chips)), fx.notes.length ? el('ul', { class: 'plain' }, fx.notes.map((t) => el('li', {}, t))) : null];
}

/** Detalhes de uma emoção. "Ver atividades" abre os caminhos na mesma janela; tocar em um deles leva ao lugar e não faz nada sozinho. */
export function moodDialog(ui, id) {
  const { game } = ui;
  const m = game.moods().find((x) => x.id === id);
  if (!m) return null;
  ui.sound.play('click');
  ui.read = id;
  return ui.dialog((close) => {
    const ways = el('div', { class: 'ways', hidden: true });
    const see = button('Ver atividades', () => {
      const list = careFor(game, m);
      ways.hidden = false;
      see.hidden = true;
      ways.replaceChildren(el('h3', {}, 'O que dá para fazer'), ...(list.length ? list.map((c) => el('button', { type: 'button', class: 'way', disabled: !c.ok, onClick: () => { close(); ui.goHelp(c.go); } }, el('strong', {}, c.label), el('small', {}, c.sub), c.ok ? null : el('small', { class: 'why' }, c.reason))) : [el('p', { class: 'muted' }, 'Nada disponível agora. Descanse e tente de novo no próximo período.')]));
      (ways.querySelector('button:not(:disabled)') ?? last).focus();
      ways.scrollIntoView({ block: 'nearest' });
    }, { cls: 'primary', data: { care: m.id } });
    const last = button('Fechar', () => close(), { cls: 'ghost' });
    return [el('div', { class: `mood-head ${m.tone}` }, icon(`mood_${m.id}`, 60), el('div', {}, el('h2', {}, m.name), el('p', { class: 'mood-tone' }, toneText(m)))),
      el('p', { class: 'mood-phrase' }, phraseOf(game.state, m)), valueRow(game.state, m),
      el('h3', {}, 'O que faz com você'), effectsBlock(game.moodEffects(m.id)), m.tip ? el('p', { class: 'muted' }, m.tip) : null,
      el('h3', {}, m.kind === 'debuff' ? 'Como melhora' : 'Quando passa'), el('p', {}, m.ends), m.left ? el('p', { class: 'muted' }, leftText(m.left)) : null,
      ways, el('div', { class: 'modal-actions' }, last, see)];
  }, { cls: `mood-modal ${m.tone}` }).then(() => ui.tour?.check());
}

/** Tudo o que o personagem sente agora e a coleção do que já sentiu nesta partida. */
export function albumDialog(ui) {
  const { game, data } = ui;
  const now = game.moods();
  const seen = new Set([...game.state.moods.seen, ...now.map((m) => m.id)]);
  return ui.dialog((close) => [el('h2', {}, 'Suas emoções'), el('h3', {}, 'Agora'),
    el('div', { class: 'mood-list' }, now.map((m) => el('button', { type: 'button', class: `mood-row ${m.tone}`, data: { row: m.id }, onClick: () => moodDialog(ui, m.id) }, icon(`mood_${m.id}`, 36), el('span', {}, el('strong', {}, m.name), el('small', {}, toneText(m)))))),
    el('h3', {}, `Álbum: ${seen.size} de ${data.moods.length}`), el('p', { class: 'muted' }, 'Cada emoção que você vive nesta partida entra aqui.'),
    el('div', { class: 'album' }, data.moods.map((m) => { const has = seen.has(m.id); return el('div', { class: `album-item ${has ? '' : 'off'}`, title: has ? m.starts : 'Ainda não sentiu' }, icon(has ? `mood_${m.id}` : 'lock', 36), el('small', {}, has ? m.name : 'Ainda não')); })),
    button('Fechar', () => close(), { cls: 'ghost wide' })], { cls: 'wide' });
}
