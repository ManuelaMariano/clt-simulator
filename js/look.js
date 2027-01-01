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
  skin: ['#ffdbb8', '#f1bd8c', '#d1915d', '#a5683c', '#7a4a2a', '#51301d', '#ffe9da', '#e3a878', '#bd7a4a', '#3b2317'],
  hairColor: ['#1f1720', '#4b2e1e', '#8a5a2b', '#d9a441', '#c0392b', '#b8b8c5', '#9b5de5', '#2ec4b6', '#efe6cf', '#e0662f', '#3a6fd8', '#ff7fb6', '#3f9a58', '#7a2b42'],
  hair: ['Curto', 'Topete', 'Coque', 'Longo liso', 'Black power', 'Cacheado', 'Moicano', 'Careca', 'Rabo de cavalo', 'Chanel', 'Tranças', 'Degradê', 'Coques duplos', 'Ondulado', 'Longo com franja', 'Dreads', 'Samurai', 'Espetado'],
  outfit: ['Camiseta e jeans', 'Regata', 'Moletom', 'Social', 'Vestido', 'Jardineira', 'Camisa do time', 'Look de academia', 'Blusa e saia', 'Camisa xadrez', 'Camisa florida', 'Jaqueta', 'Uniforme', 'Pijama', 'Terno', 'Listrada', 'Macacão'],
  body: ['Médio', 'Cheio', 'Forte', 'Baixo', 'Alto e magro', 'Curvilíneo', 'Curvilíneo e cheio', 'Baixo e cheio', 'Magro'],
  acc: ['Nenhum', 'Óculos', 'Boné', 'Fone', 'Brinco', 'Óculos escuros', 'Laço', 'Tiara', 'Gorro', 'Bandana', 'Chapéu de palha', 'Flor', 'Óculos coloridos'],
  face: ['Natural', 'Barba', 'Barba por fazer', 'Bigode', 'Cavanhaque', 'Batom', 'Cílios', 'Batom e cílios', 'Sardas', 'Blush', 'Barbão', 'Pinta', 'Batom e sardas'],
  eyes: ['#1b1033', '#6b3f1d', '#2f8f4e', '#2f6fd0', '#b8862b', '#7d7f93'],
  topColor: ['Da roupa', '#9b5de5', '#ffc93c', '#2ec27e', '#3a86ff', '#ef476f', '#ff8a3d', '#1fb6c9', '#fff8e7', '#8b90a8', '#3a3150', '#8a5a3a', '#ff9ec4'],
  bottomColor: ['Da roupa', '#3f63ad', '#38304f', '#7a5f45', '#8b90a8', '#fff1d6', '#2f6b4a', '#9c3347', '#5b3a9e', '#d9a441'],
  shoeColor: ['Da roupa', '#fff8e7', '#38304f', '#ef476f', '#ffc93c', '#3a86ff', '#2ec27e', '#8a5a3a'],
};
/** Partes que entraram depois da primeira versão. Sem elas no save, valem 0. */
export const NEW_KEYS = ['body', 'face', 'eyes', 'topColor', 'bottomColor', 'shoeColor'];
/** O que combina com cada gênero, na ordem em que aparece. Quem não está aqui vê a lista inteira. */
const STYLES = {
  mulher: { hair: [3, 14, 13, 9, 8, 5, 10, 2, 12, 15, 4, 0], body: [5, 6, 3, 4, 0, 1, 7, 8], outfit: [0, 8, 4, 5, 1, 15, 2, 3, 14, 9, 10, 11, 16, 12, 6, 7, 13], acc: [0, 4, 6, 7, 11, 1, 5, 12, 3, 2, 8, 9, 10], face: [0, 7, 5, 6, 8, 9, 12, 11] },
  homem: { hair: [0, 11, 1, 17, 16, 13, 5, 15, 4, 6, 2, 7], body: [0, 2, 1, 3, 4, 7, 8], outfit: [0, 9, 1, 15, 2, 10, 11, 3, 14, 12, 6, 7, 5, 16, 13], acc: [0, 2, 1, 5, 12, 8, 9, 10, 3, 4], face: [0, 1, 2, 3, 4, 10, 8, 11] },
};
export const LOOK_KEYS = Object.keys(LOOKS);
export const optionsFor = (gender, key) => STYLES[gender]?.[key] ?? LOOKS[key].map((_, i) => i);
/** Adapta um visual ao gênero: mantém o que já combina e troca só o resto pela primeira opção. */
export const fitLook = (look, gender) => Object.fromEntries(LOOK_KEYS.map((k) => { const list = optionsFor(gender, k); return [k, list.includes(look[k] ?? 0) ? look[k] ?? 0 : list[0]]; }));
/** Visual sorteado dentro das opções do gênero. `dice(n)` devolve de 0 a n - 1. */
export const randomLook = (gender, dice) => Object.fromEntries(LOOK_KEYS.map((k) => { const list = optionsFor(gender, k); return [k, /Color$/.test(k) && k !== 'hairColor' && dice(3) ? 0 : k === 'eyes' && dice(2) ? 0 : list[dice(list.length)]]; }));
/** As opções de antes da versão 5.1, congeladas. Quem mora na cidade sai da seed com elas: mudar isto trocaria as pessoas de uma partida que já existe. */
const CLASSIC = {
  size: { skin: 6, hairColor: 8, hair: 12, outfit: 10, body: 7, acc: 7, face: 9 },
  mulher: { hair: [3, 9, 8, 5, 10, 2, 4, 0], body: [5, 6, 3, 4, 0, 1], outfit: [0, 8, 4, 5, 1, 2, 3, 9, 6, 7], acc: [0, 4, 6, 1, 5, 3, 2], face: [0, 7, 5, 6, 8] },
  homem: { hair: [0, 11, 1, 5, 4, 6, 2, 7], body: [0, 2, 1, 3, 4], outfit: [0, 9, 1, 2, 3, 6, 7, 5], acc: [0, 2, 1, 5, 3, 4], face: [0, 1, 2, 3, 4, 8] },
};
export const classicLook = (gender, dice) => Object.fromEntries(Object.entries(CLASSIC.size).map(([k, n]) => { const list = CLASSIC[gender]?.[k]; return [k, list ? list[dice(list.length)] : dice(n)]; }));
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
  { id: 'florida', top: '#1f9e8f', bottom: '#e9d8b4', shoe: '#8a5a3a', sleeve: 'curta', short: true },
  { id: 'jaqueta', top: '#3a3150', bottom: '#3f63ad', shoe: '#38304f', sleeve: 'longa' },
  { id: 'uniforme', top: '#2f6fb0', bottom: '#38405c', shoe: '#38304f', sleeve: 'curta' },
  { id: 'pijama', top: '#8fb8ff', bottom: '#8fb8ff', shoe: '#ff9ec4', sleeve: 'longa' },
  { id: 'terno', top: '#3b4264', bottom: '#3b4264', shoe: '#2b2338', sleeve: 'longa' },
  { id: 'listrada', top: '#fff8e7', bottom: '#3f63ad', shoe: '#ef476f', sleeve: 'curta' },
  { id: 'macacao', top: '#4f7f63', bottom: '#4f7f63', shoe: '#5a3a28', sleeve: 'curta' },
];
/** A roupa com as cores que a pessoa escolheu. Zero é a cor da própria peça. Vestido e macacão seguem a cor de cima. */
const fits = new Map();
export function outfitOf(look) {
  const key = `${look.outfit}.${look.topColor ?? 0}.${look.bottomColor ?? 0}.${look.shoeColor ?? 0}`;
  if (!fits.has(key)) {
    const base = OUTFITS[look.outfit] ?? OUTFITS[0], of = (k) => (look[k] ? LOOKS[k][look[k]] : null), top = of('topColor') ?? base.top;
    fits.set(key, { ...base, top, bottom: of('bottomColor') ?? (base.bottom === base.top ? top : base.bottom), shoe: of('shoeColor') ?? base.shoe });
  }
  return fits.get(key);
}
