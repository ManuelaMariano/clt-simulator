/** Cores e opções de aparência. Só dados: servem à criação, aos personagens e aos cenários. */

// ---------- Cores
const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const cache = new Map();
/** Clareia (f > 1) ou escurece (f < 1) uma cor. */
export function shade(hex, f) {
  const key = hex + f;
  if (!cache.has(key)) cache.set(key, `#${toRgb(hex).map((c) => Math.max(0, Math.min(255, Math.round(f > 1 ? c + (255 - c) * (f - 1) : c * f))).toString(16).padStart(2, '0')).join('')}`);
  return cache.get(key);
}

// ---------- Personagens
export const LOOKS = {
  skin: ['#ffdbb8', '#f1bd8c', '#d1915d', '#a5683c', '#7a4a2a', '#51301d'],
  hairColor: ['#1f1720', '#4b2e1e', '#8a5a2b', '#d9a441', '#c0392b', '#b8b8c5', '#9b5de5', '#2ec4b6'],
  hair: ['Curto', 'Topete', 'Coque', 'Longo liso', 'Black power', 'Cacheado', 'Moicano', 'Careca', 'Rabo de cavalo', 'Chanel', 'Tranças', 'Degradê'],
  outfit: ['Camiseta e jeans', 'Regata', 'Moletom', 'Social', 'Vestido', 'Jardineira', 'Camisa do time', 'Look de academia', 'Blusa e saia', 'Camisa xadrez'],
  body: ['Médio', 'Cheio', 'Forte', 'Baixo', 'Alto e magro', 'Curvilíneo', 'Curvilíneo e cheio'],
  acc: ['Nenhum', 'Óculos', 'Boné', 'Fone', 'Brinco', 'Óculos escuros', 'Laço'],
  face: ['Natural', 'Barba', 'Barba por fazer', 'Bigode', 'Cavanhaque', 'Batom', 'Cílios', 'Batom e cílios', 'Sardas'],
};
/** O que combina com cada gênero, na ordem em que aparece. Quem não está aqui vê a lista inteira. */
const STYLES = {
  mulher: { hair: [3, 9, 8, 5, 10, 2, 4, 0], body: [5, 6, 3, 4, 0, 1], outfit: [0, 8, 4, 5, 1, 2, 3, 9, 6, 7], acc: [0, 4, 6, 1, 5, 3, 2], face: [0, 7, 5, 6, 8] },
  homem: { hair: [0, 11, 1, 5, 4, 6, 2, 7], body: [0, 2, 1, 3, 4], outfit: [0, 9, 1, 2, 3, 6, 7, 5], acc: [0, 2, 1, 5, 3, 4], face: [0, 1, 2, 3, 4, 8] },
};
export const LOOK_KEYS = Object.keys(LOOKS);
export const optionsFor = (gender, key) => STYLES[gender]?.[key] ?? LOOKS[key].map((_, i) => i);
/** Adapta um visual ao gênero: mantém o que já combina e troca só o resto pela primeira opção. */
export const fitLook = (look, gender) => Object.fromEntries(LOOK_KEYS.map((k) => { const list = optionsFor(gender, k); return [k, list.includes(look[k] ?? 0) ? look[k] ?? 0 : list[0]]; }));
/** Visual sorteado dentro das opções do gênero. `dice(n)` devolve de 0 a n - 1. */
export const randomLook = (gender, dice) => Object.fromEntries(LOOK_KEYS.map((k) => { const list = optionsFor(gender, k); return [k, list[dice(list.length)]]; }));
/** Roupas, na mesma ordem de LOOKS.outfit. sleeve: sem, curta ou longa. short: perna de fora a partir do joelho. */
export const OUTFITS = [
  { id: 'camiseta', top: '#9b5de5', bottom: '#3f63ad', shoe: '#fff8e7', sleeve: 'curta' },
  { id: 'regata', top: '#ffc93c', bottom: '#7a5f45', shoe: '#ef6f6c', sleeve: 'sem', short: true },
  { id: 'moletom', top: '#2ec27e', bottom: '#3c3c5c', shoe: '#fff8e7', sleeve: 'longa' },
  { id: 'social', top: '#e8ecf5', bottom: '#3a3a5a', shoe: '#5a3a28', sleeve: 'longa' },
  { id: 'vestido', top: '#ef476f', bottom: '#ef476f', shoe: '#ffc93c', sleeve: 'sem', skirt: true, legs: 'pele' },
  { id: 'jardineira', top: '#fff1d6', bottom: '#3a66c4', shoe: '#ff8a3d', sleeve: 'curta' },
  { id: 'time', top: '#f7d93b', bottom: '#2459b3', shoe: '#38304f', sleeve: 'curta', short: true, sock: true },
  { id: 'treino', top: '#1fb6c9', bottom: '#38304f', shoe: '#ff5d8f', sleeve: 'sem' },
  { id: 'saia', top: '#fff1d6', bottom: '#5b3a9e', shoe: '#ef476f', sleeve: 'curta', skirt: true, legs: 'pele' },
  { id: 'xadrez', top: '#c8473f', bottom: '#2f4a7d', shoe: '#5a3a28', sleeve: 'longa' },
];
