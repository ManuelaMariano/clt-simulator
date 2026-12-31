/** Central de ajuda: perguntas curtas, busca sem acento e atalhos. Abrir a ajuda nunca muda a partida. */
import { el, button } from './dom.js';
import { icon } from './art.js';

export const fold = (text) => String(text).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const SMALL = new Set(['a', 'o', 'as', 'os', 'de', 'do', 'da', 'e', 'eu', 'um', 'uma', 'pra', 'para', 'que', 'meu', 'meus', 'minha', 'minhas', 'como', 'no', 'na', 'me']);

/** Perguntas que combinam com a busca, das mais parecidas para as menos. Sem busca, devolve todas. */
export function searchHelp(help, query, cat = '') {
  const items = help.items.filter((i) => !cat || i.cat === cat);
  const all = fold(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const words = all.filter((w) => !SMALL.has(w));
  const terms = words.length ? words : all;
  if (!terms.length) return items;
  // Plural e conjugação simples: "boletos" acha "boleto"
  const stem = (w) => (w.length > 4 ? w.replace(/(s|r)$/, '') : w);
  return items.map((i) => {
    const q = fold(i.q), k = fold(`${i.keys} ${help.categories[i.cat][0]}`), a = fold(i.a.join(' '));
    const score = terms.reduce((t, w) => { const s = stem(w); const p = q.includes(s) ? 4 : k.includes(s) ? 3 : a.includes(s) ? 1 : 0; return p ? t + p : t - 3; }, 0);
    return { i, score };
  }).filter((r) => r.score > 0).sort((x, y) => y.score - x.score).map((r) => r.i);
}

export function helpDialog(ui, { onTutorial = null } = {}) {
  const { help } = ui.data;
  const inGame = ui.current === 'game' && ui.game;
  let cat = '';
  let query = '';
  return ui.dialog((close) => {
    const list = el('div', { class: 'faq' });
    const status = el('p', { class: 'muted', role: 'status' });
    const cats = el('div', { class: 'faq-cats', role: 'group', 'aria-label': 'Categorias' });
    const draw = () => {
      const found = searchHelp(help, query, cat);
      status.textContent = found.length ? `${found.length} ${found.length === 1 ? 'resposta' : 'respostas'}` : 'Nada por aqui. Tente outra palavra, como "boleto" ou "convite".';
      cats.replaceChildren(...[['', ['Tudo', 'help']], ...Object.entries(help.categories)].map(([id, [name, ico]]) => el('button', { type: 'button', class: `faq-cat ${cat === id ? 'on' : ''}`, 'aria-pressed': String(cat === id), data: { cat: id }, onClick: () => { cat = id; draw(); cats.querySelector(`[data-cat="${id}"]`).focus(); } }, icon(ico, 16), name)));
      list.replaceChildren(...found.map((i) => el('details', { data: { faq: i.id }, open: !!query && found.length <= 2 }, el('summary', {}, i.q), el('ol', {}, i.a.map((t) => el('li', {}, t))),
        inGame && i.go ? button(i.go.label, () => { close(); ui.goHelp(i.go); }, { cls: 'small', ico: i.go.place ? 'map' : 'phone' }) : null)));
    };
    draw();
    return [el('h2', {}, 'Como jogar'),
      el('label', { class: 'field faq-search' }, 'O que você quer saber?', el('input', { type: 'search', placeholder: 'Ex.: onde pago meus boletos?', autocomplete: 'off', data: { id: 'faq' }, onInput: (e) => { query = e.target.value; draw(); } })),
      cats, status, list, el('p', { class: 'muted' }, 'Pelo teclado: setas ou WASD andam, Tab navega e Enter confirma. C celular, M mapa, J missões, I mochila, V você, H o que fazer agora, L lista do lugar, E emoções, P automático e Esc pausa.'),
      el('div', { class: 'modal-actions' }, onTutorial ? button('Refazer tutorial', () => { close(); onTutorial(); }, { cls: 'ghost' }) : null, button('Entendi', () => close(), { cls: 'primary' }))];
  }, { cls: 'wide help-modal' });
}
