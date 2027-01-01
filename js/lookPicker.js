/** Escolha do visual: abas por parte do corpo e uma miniatura desenhada para cada opção. Serve à criação, à troca de visual e à edição das pessoas. */
import { avatar, el } from './dom.js';
import { drawPerson } from './art.js';
import { hiCanvas } from './person.js';
import { LOOKS, optionsFor } from './look.js';

export const LOOK_LABELS = {
  skin: 'Tom de pele', hair: 'Cabelo', hairColor: 'Cor do cabelo', face: 'Rosto', eyes: 'Cor dos olhos', body: 'Corpo', outfit: 'Roupa', topColor: 'Cor de cima', bottomColor: 'Cor de baixo', shoeColor: 'Cor do calçado', acc: 'Acessório',
};
const TABS = [['cabelo', 'Cabelo', ['hair', 'hairColor']], ['rosto', 'Rosto', ['face', 'skin', 'eyes']], ['roupa', 'Roupa', ['outfit', 'topColor', 'bottomColor', 'shoeColor']], ['acessorio', 'Extras', ['acc']], ['corpo', 'Corpo', ['body']]];
const isColor = (key) => key === 'eyes' || key === 'skin' || key.endsWith('Color');

/** Corpo inteiro em miniatura, para roupa e tipo de corpo. */
function figure(look) {
  const c = hiCanvas(26, 48, { class: 'figure', 'aria-hidden': 'true' });
  drawPerson(c.getContext('2d'), 13, 44, look, { t: 900, shadow: false });
  return c;
}

/**
 * @param look    alterado no lugar
 * @param gender  decide quais opções aparecem
 * @param state   guarda a aba aberta: { tab }
 * @param change  chamado depois de cada escolha
 */
export function lookPicker(look, { gender, state = {}, change = () => {} }) {
  const box = el('div', { class: 'look-picker' });
  const draw = (focus) => {
    const [id, , keys] = TABS.find(([t]) => t === state.tab) ?? TABS[0];
    box.replaceChildren(
      el('div', { class: 'tabs look-tabs', role: 'tablist' }, TABS.map(([t, label]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(t === id), data: { look: t }, onClick: () => { state.tab = t; draw(`[data-look="${t}"]`); } }, label))),
      ...keys.flatMap((key) => {
        const now = look[key] ?? 0, names = LOOKS[key];
        const pick = (i) => { look[key] = i; change(key); draw(`[data-opt="${key}-${i}"]`); };
        return [el('p', { class: 'look-label' }, LOOK_LABELS[key], isColor(key) ? null : el('b', {}, names[now])),
          el('div', { class: `options ${isColor(key) ? 'colors' : ['outfit', 'body'].includes(key) ? 'figures' : 'heads'}`, role: 'radiogroup', 'aria-label': LOOK_LABELS[key] }, optionsFor(gender, key).map((i) => {
            const name = names[i], plain = isColor(key);
            const shown = plain ? (name.startsWith('#') ? el('i', { style: `background:${name}` }) : el('i', { class: 'own' }, '↺')) : ['outfit', 'body'].includes(key) ? figure({ ...look, [key]: i }) : avatar({ ...look, [key]: i }, 44);
            return el('button', { type: 'button', role: 'radio', 'aria-checked': String(i === now), 'aria-label': plain ? (name.startsWith('#') ? `${LOOK_LABELS[key]} ${i + 1}` : 'Cor da própria roupa') : name, title: plain ? LOOK_LABELS[key] : name, class: `opt ${i === now ? 'on' : ''}`, data: { opt: `${key}-${i}` }, onClick: () => pick(i) }, shown);
          }))];
      }));
    if (focus) box.querySelector(focus)?.focus({ preventScroll: true });
    box.dispatchEvent(new CustomEvent('redraw', { bubbles: true }));
  };
  draw();
  return box;
}
