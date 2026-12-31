/** Pequenos utilitários de tela. Todo texto entra como texto, nunca como HTML. */
import { drawPerson, icon } from './art.js';
import { hiCanvas } from './person.js';
import { ATTR_NAMES, BAD_WHEN_HIGH, JOB_STATS } from './gameState.js';
import { formatMoney } from './economy.js';

let gender = 'nd';
/** Com que gênero o jogo fala com o jogador. A tela troca "cansado(a)" pela forma certa; sem gênero definido, nada muda. */
export const setVoice = (value) => { gender = value; };
export function voice(text) {
  if (typeof text !== 'string' || !['mulher', 'homem'].includes(gender) || !text.includes('(a)')) return text;
  return text.replace(/(\p{L})\(a\)/gu, (_, last) => (gender === 'homem' ? last : last === 'o' ? 'a' : `${last}a`));
}
const SPOKEN = new Set(['title', 'placeholder', 'aria-label', 'alt']);

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, raw] of Object.entries(props ?? {})) {
    if (raw === undefined || raw === null || raw === false) continue;
    const v = SPOKEN.has(k) ? voice(raw) : raw;
    if (k === 'class') node.className = v;
    else if (k === 'style') node.style.cssText = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'data') Object.assign(node.dataset, v);
    else if (k in node && k !== 'list' && !k.startsWith('aria')) node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false).map(voice));
  return node;
}

/** Retrato de uma pessoa, com o mesmo desenho do cenário. */
export function avatar(look, size = 44, mood = 'normal') {
  const c = hiCanvas(22, 22, { class: 'avatar', style: `width:${size}px;height:${size}px`, 'aria-hidden': 'true' });
  drawPerson(c.getContext('2d'), 11, 39, look, { t: 900, shadow: false, mood });
  return c;
}

const SVG = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...children.flat(Infinity));
  return node;
}

export const button = (label, onClick, { cls = '', ico, ...props } = {}) =>
  el('button', { type: 'button', class: `btn ${cls}`, onClick, ...props }, ico ? icon(ico, 18) : null, el('span', {}, label));

const ORDER = ['moneyCents', 'energy', 'happiness', 'health', 'hunger', 'stress', 'knowledge', 'reputation', 'social', 'xp'];

let moodNames = {};
/** Nome e lado de cada emoção, para as etiquetas dizerem o que uma escolha provoca. */
export const setMoods = (moods) => { moodNames = Object.fromEntries(moods.map((m) => [m.id, m])); };

/** Etiquetas de efeito: verde é bom para você, vermelho é ruim. */
export function effectChips(fx, names = {}) {
  const chips = [];
  for (const key of ORDER) {
    const v = fx?.[key];
    if (!v) continue;
    const good = BAD_WHEN_HIGH.has(key) ? v < 0 : v > 0;
    const text = key === 'moneyCents' ? `${v > 0 ? '+' : '-'}${formatMoney(Math.abs(v))}` : `${v > 0 ? '+' : ''}${v} ${key === 'xp' ? 'experiência' : ATTR_NAMES[key].toLowerCase()}`;
    chips.push(el('span', { class: `chip ${good ? 'good' : 'bad'}` }, icon(key === 'moneyCents' ? 'money' : key === 'xp' ? 'star' : key, 14), text));
  }
  const chip = (good, ico, text) => chips.push(el('span', { class: `chip ${good ? 'good' : 'bad'}` }, icon(ico, 14), text));
  if (fx?.range) chips.unshift(el('span', { class: 'chip good' }, icon('money', 14), `${formatMoney(fx.range[0])} a ${formatMoney(fx.range[1])}`));
  if (fx?.va) chip(false, 'cart', `-${formatMoney(-fx.va)} no vale-alimentação`);
  if (fx?.vr) chip(false, 'food', `-${formatMoney(-fx.vr)} no vale-refeição`);
  if (fx?.clients) chip(fx.clients > 0, 'social', `${fx.clients > 0 ? '+' : ''}${fx.clients} clientela`);
  if (fx?.salaryPct) chip(fx.salaryPct > 0, 'money', `${fx.salaryPct > 0 ? '+' : ''}${fx.salaryPct}% de salário`);
  if (fx?.warning) chip(false, 'stress', 'advertência');
  if (fx?.offer) chip(true, 'trampos', 'proposta no TrampoJá');
  for (const [key, v] of Object.entries(fx?.job ?? {})) if (v) chip(key === 'burnout' ? v < 0 : v > 0, 'work', `${v > 0 ? '+' : ''}${v} ${JOB_STATS[key].toLowerCase()}`);
  for (const [id, v] of Object.entries(fx?.affinity ?? {})) if (names[id]) chips.push(el('span', { class: `chip ${v > 0 ? 'good' : 'bad'}` }, icon('heart', 14), `${v > 0 ? '+' : ''}${v} ${names[id]}`));
  for (const id of [fx?.mood ?? []].flat()) if (moodNames[id]) chip(moodNames[id].kind !== 'debuff', `mood_${id}`, moodNames[id].name);
  if (fx?.counters?.portions) chips.push(el('span', { class: 'chip good' }, icon('food', 14), `+${fx.counters.portions} porções`));
  return el('div', { class: 'chips' }, chips.length ? chips : el('span', { class: 'chip' }, 'Sem efeito imediato'));
}
