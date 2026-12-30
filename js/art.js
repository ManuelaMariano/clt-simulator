/** Pixel art original, toda desenhada por código: ícones, personagens e blocos isométricos. */

// ---------- Cores
const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const cache = new Map();
/** Clareia (f > 1) ou escurece (f < 1) uma cor. */
export function shade(hex, f) {
  const key = hex + f;
  if (!cache.has(key)) cache.set(key, `#${toRgb(hex).map((c) => Math.max(0, Math.min(255, Math.round(f > 1 ? c + (255 - c) * (f - 1) : c * f))).toString(16).padStart(2, '0')).join('')}`);
  return cache.get(key);
}

// ---------- Ícones (grade de 10 x 10; cada letra é uma cor)
const INK = { K: '#1b1033', W: '#fff8e7', Y: '#ffc93c', O: '#ff8a3d', R: '#ef476f', P: '#9b5de5', B: '#3a86ff', C: '#5ed0fa', G: '#2ec27e', D: '#18794e', N: '#8d5524', S: '#b9b3cc', V: '#5b3a9e' };
const ICONS = {
  energy: '....KKKK..|...KYYYK..|..KYYYK...|.KYYYKKK..|.KYYYYYYK.|..KKKYYYK.|...KYYYK..|..KYYYK...|..KYKK....|..KK......',
  happiness: '..KKKKKK..|.KYYYYYYK.|KYYYYYYYYK|KYKYYYYKYK|KYKYYYYKYK|KYYYYYYYYK|KYKYYYYKYK|KYYKKKKYYK|.KYYYYYYK.|..KKKKKK..',
  health: '..........|.KKK..KKK.|KRRRKKRRRK|KRWRRRRRRK|KRRRRRRRRK|KRRRRRRRRK|.KRRRRRRK.|..KRRRRK..|...KRRK...|....KK....',
  hunger: '..KK......|.KOOK.....|KOYYOK....|KOYYYOK...|.KOYYYOK..|..KOYYYOK.|...KOYYOKK|....KOOKWK|.....KKWWK|.......KK.',
  stress: '...KK.KK..|..KRRKRRK.|.KRRRRRRRK|KKKKKKKKKK|KWWWWWWWWK|KWKKWWKKWK|KWWWWWWWWK|KWWWKKWWWK|KWWKWWKWWK|.KKKKKKKK.',
  knowledge: '..........|KKKKKKKKKK|KBBBKKBBBK|KBWWKKWWBK|KBWWKKWWBK|KBWWKKWWBK|KBWWKKWWBK|KBBBKKBBBK|KKKKKKKKKK|....KK....',
  reputation: '....KK....|...KYYK...|...KYYK...|KKKKYYKKKK|KYYYYYYYYK|.KYYYYYYK.|..KYYYYK..|.KYYYYYYK.|.KYYKKYYK.|.KKK..KKK.',
  social: '..KK..KK..|.KPPKKCCK.|.KPPKKCCK.|..KK..KK..|.KPPKKCCK.|KPPPPCCCCK|KPPPPCCCCK|KPPPPCCCCK|KKKKKKKKKK|..........',
  money: '..KKKKKK..|.KGGGGGGK.|KGGWWWWGGK|KGWGGGGGGK|KGGWWWGGGK|KGGGGGWGGK|KGWWWWGGGK|KGGGGGGGGK|.KGGGGGGK.|..KKKKKK..',
  banco: '....KK....|..KKYYKK..|KKYYYYYYKK|KKKKKKKKKK|.KWK.KWK..|.KWK.KWK..|.KWK.KWK..|.KWK.KWK..|KKKKKKKKKK|KYYYYYYYYK',
  zap: '.KKKKKKKK.|KGGGGGGGGK|KGWWWWWWGK|KGGGGGGGGK|KGWWWWGGGK|KGGGGGGGGK|KGGGGGGGGK|.KKGGKKKK.|..KGK.....|..KK......',
  fome: '..KKKKKK..|.KOOOOOOK.|KOWOOWOOOK|KOOOOOOWOK|KKKKKKKKKK|KGGGGGGGGK|KNNNNNNNNK|KKKKKKKKKK|KOOOOOOOOK|.KKKKKKKK.',
  loja: '..KKKKKK..|.KK....KK.|.K......K.|KKKKKKKKKK|KPPPPPPPPK|KPPYPPYPPK|KPPPPPPPPK|KPPYYYYPPK|KPPPPPPPPK|KKKKKKKKKK',
  trampos: '...KKKK...|...K..K...|KKKKKKKKKK|KNNNNNNNNK|KNNNYYNNNK|KKKKYYKKKK|KNNNNNNNNK|KNNNNNNNNK|KNNNNNNNNK|KKKKKKKKKK',
  calendario: '.K.K..K.K.|KKKKKKKKKK|KRRRRRRRRK|KKKKKKKKKK|KWWWWWWWWK|KWKWKWKWWK|KWWWWWWWWK|KWKWKWRWWK|KWWWWWWWWK|KKKKKKKKKK',
  academia: '..........|.KK....KK.|KBBK..KBBK|KBBKKKKBBK|KBBSSSSBBK|KBBSSSSBBK|KBBKKKKBBK|KBBK..KBBK|.KK....KK.|..........',
  faculdade: '....KK....|..KKVVKK..|KKVVVVVVKK|KVVVVVVVVK|KKVVVVVVKK|..KKVVKK.K|..KVKKVK.K|..KVVVVK.K|...KKKK.YK|.........K',
  socialapp: '..KKKKKK..|.KPPPPPPK.|KPPWWWWPPK|KPWPPPPWPK|KPWPRRPWPK|KPWPRRPWPK|KPWPPPPWPK|KPPWWWWPPK|.KPPPPPPK.|..KKKKKK..',
  calculadora: '.KKKKKKKK.|.KCCCCCCK.|.KCCCCCCK.|.KKKKKKKK.|.KWKWKWKK.|.KKKKKKKK.|.KWKWKWKK.|.KKKKKKKK.|.KWKYYYKK.|.KKKKKKKK.',
  food: '..........|...K.K.K..|..K.K.K...|KKKKKKKKKK|KRRRRRRRRK|KWWWWWWWWK|.KWWWWWWK.|.KWWWWWWK.|..KKKKKK..|..........',
  work: '...KKKK...|...K..K...|KKKKKKKKKK|KNNNNNNNNK|KNNNYYNNNK|KKKKYYKKKK|KNNNNNNNNK|KNNNNNNNNK|KNNNNNNNNK|KKKKKKKKKK',
  card: '..........|KKKKKKKKKK|KPPPPPPPPK|KKKKKKKKKK|KKKKKKKKKK|KPPPPPPPPK|KPYYPPWWPK|KPPPPPPPPK|KKKKKKKKKK|..........',
  bus: '.KKKKKKKK.|KBBBBBBBBK|KBCCKCCKBK|KBCCKCCKBK|KBBBBBBBBK|KYBBBBBBRK|KBBBBBBBBK|KKKKKKKKKK|.KSK..KSK.|..K....K..',
  party: '...KKKK...|..KPCPCK..|.KCPCPCPK.|KPCPWPCPCK|KCPCPCPCPK|KPCPCPCPCK|.KCPCPCPK.|..KPCPCK..|...KKKK...|....KK....',
  star: '....KK....|...KYYK...|...KYYK...|KKKKYYKKKK|KYYYYYYYYK|.KYYYYYYK.|..KYYYYK..|.KYYYYYYK.|.KYYKKYYK.|.KKK..KKK.',
  chat: '.KKKKKKKK.|KGGGGGGGGK|KGWWWWWWGK|KGGGGGGGGK|KGWWWWGGGK|KGGGGGGGGK|KGGGGGGGGK|.KKGGKKKK.|..KGK.....|..KK......',
  book: '..........|KKKKKKKKKK|KBBBKKBBBK|KBWWKKWWBK|KBWWKKWWBK|KBWWKKWWBK|KBWWKKWWBK|KBBBKKBBBK|KKKKKKKKKK|....KK....',
  cart: '..........|KK........|.KKKKKKKKK|..KYYYYYYK|..KYYYYYK.|..KYYYYYK.|..KKKKKK..|...K...K..|..KSK.KSK.|...K...K..',
  sun: '....KK....|.K..KK..K.|..KKYYKK..|..KYYYYK..|KKYYYYYYKK|KKYYYYYYKK|..KYYYYK..|..KKYYKK..|.K..KK..K.|....KK....',
  moon: '...KKKK...|..KWWKK...|.KWWK.....|KWWWK.....|KWWWK.....|KWWWWK...K|KWWWWWKKWK|.KWWWWWWK.|..KKWWKK..|....KK....',
  calendar: '.K.K..K.K.|KKKKKKKKKK|KRRRRRRRRK|KKKKKKKKKK|KWWWWWWWWK|KWKWKWKWWK|KWWWWWWWWK|KWKWKWRWWK|KWWWWWWWWK|KKKKKKKKKK',
  heart: '..........|.KKK..KKK.|KRRRKKRRRK|KRWRRRRRRK|KRRRRRRRRK|KRRRRRRRRK|.KRRRRRRK.|..KRRRRK..|...KRRK...|....KK....',
  home: '....KK....|...KRRK...|..KRRRRK..|.KRRRRRRK.|KKKKKKKKKK|.KWWWWWWK.|.KWCWNNWK.|.KWCWNNWK.|.KWWWNNWK.|.KKKKKKKK.',
  dice: '.KKKKKKKK.|KWWWWWWWWK|KWKKWWKKWK|KWKKWWKKWK|KWWWWWWWWK|KWWWWWWWWK|KWKKWWKKWK|KWKKWWKKWK|KWWWWWWWWK|.KKKKKKKK.',
  lock: '...KKKK...|..KSSSSK..|..KS..SK..|..KS..SK..|.KKKKKKKK.|.KYYYYYYK.|.KYYKKYYK.|.KYYKKYYK.|.KYYYYYYK.|.KKKKKKKK.',
  phone: '..KKKKKK..|..KVVVVK..|..KCCCCK..|..KCCCCK..|..KCCCCK..|..KCCCCK..|..KCCCCK..|..KVVVVK..|..KVWWVK..|..KKKKKK..',
  map: 'KKKKKKKKKK|KGGGYKCCCK|KGGYYKCCCK|KGYYGKCRCK|KYYGGKCCCK|KYGGGKYCCK|KGGGGKYYCK|KGGGGKGYYK|KGGGGKGGYK|KKKKKKKKKK',
  gear: '...KKKK...|.KKSSSSKK.|.KSSSSSSK.|KKSSKKSSKK|KSSK..KSSK|KSSK..KSSK|KKSSKKSSKK|.KSSSSSSK.|.KKSSSSKK.|...KKKK...',
  play: '.KK.......|.KGKK.....|.KGGGKK...|.KGGGGGKK.|.KGGGGGGGK|.KGGGGGGGK|.KGGGGGKK.|.KGGGKK...|.KGKK.....|.KK.......',
};
ICONS.night = ICONS.moon;
Object.assign(ICONS, {
  check: '..........|........KK|.......KGK|......KGGK|KK...KGGK.|KGK.KGGK..|KGGKGGK...|.KGGGK....|..KGK.....|...K......',
  clock: '..KKKKKK..|.KWWWWWWK.|KWWWKKWWWK|KWWWKKWWWK|KWWWKKWWWK|KWWWKKKKWK|KWWWWWWWWK|KWWWWWWWWK|.KWWWWWWK.|..KKKKKK..',
  help: '..KKKKKK..|.KBBBBBBK.|KBBWWWWBBK|KBWWBBWWBK|KBBBBBWWBK|KBBBWWWBBK|KBBBBBBBBK|KBBBWWBBBK|.KBBBBBBK.|..KKKKKK..',
});

/** Ícone como elemento <canvas>, nítido em qualquer tamanho. */
export function icon(name, size = 20) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 10;
  canvas.className = 'px-icon';
  canvas.style.width = canvas.style.height = `${size}px`;
  canvas.setAttribute('aria-hidden', 'true');
  drawIcon(canvas.getContext('2d'), name, 0, 0);
  return canvas;
}
export function drawIcon(ctx, name, x, y, scale = 1) {
  (ICONS[name] ?? ICONS.star).split('|').forEach((row, j) => [...row].forEach((c, i) => {
    if (c === '.') return;
    ctx.fillStyle = INK[c];
    ctx.fillRect(x + i * scale, y + j * scale, scale, scale);
  }));
}

const GLYPHS = {
  C: ['.####', '##...', '##...', '##...', '##...', '##...', '.####'], L: ['##...', '##...', '##...', '##...', '##...', '##...', '#####'], T: ['######', '..##..', '..##..', '..##..', '..##..', '..##..', '..##..'],
  S: ['.####', '##...', '##...', '.###.', '...##', '...##', '####.'], I: ['##', '##', '##', '##', '##', '##', '##'], M: ['##...##', '###.###', '#######', '##.#.##', '##...##', '##...##', '##...##'],
  U: ['##.##', '##.##', '##.##', '##.##', '##.##', '##.##', '.###.'], A: ['.###.', '##.##', '##.##', '#####', '##.##', '##.##', '##.##'], O: ['.###.', '##.##', '##.##', '##.##', '##.##', '##.##', '.###.'], R: ['####.', '##.##', '##.##', '####.', '####.', '##.##', '##.##'],
};
export const LOGO = { w: 68, h: 38 };
/** Logo animada: cada letra pula na sua vez. */
export function drawLogo(ctx, t) {
  ctx.clearRect(0, 0, LOGO.w, LOGO.h);
  const word = (text, x0, y0, order, size, face, side) => {
    let x = x0;
    [...text].forEach((ch, i) => {
      const wave = (t / 1000 - (order + i) * 0.12) % 3.6;
      const y = y0 - (wave > 0 && wave < 0.36 ? Math.round(Math.sin((wave / 0.36) * Math.PI) * 2) : 0);
      const cells = GLYPHS[ch].flatMap((row, j) => [...row].map((c, n) => (c === '#' ? [x + n * size, y + j * size] : null))).filter(Boolean);
      ctx.fillStyle = INK.K; for (const [a, b] of cells) ctx.fillRect(a - 1, b - 1, size + 2, size + 4);
      ctx.fillStyle = side; for (const [a, b] of cells) ctx.fillRect(a, b + size, size, 2);
      ctx.fillStyle = face; for (const [a, b] of cells) ctx.fillRect(a, b, size, size);
      x += GLYPHS[ch][0].length * size + (size === 1 ? 2 : 4);
    });
  };
  word('CLT', 14, 4, 0, 2, '#ffc93c', '#c8593a');
  word('SIMULATOR', 4, 26, 3, 1, '#fff8e7', '#9b5de5');
}

// ---------- Personagens
export const LOOKS = {
  skin: ['#ffdbb8', '#f1bd8c', '#d1915d', '#a5683c', '#7a4a2a', '#51301d'],
  hairColor: ['#1f1720', '#4b2e1e', '#8a5a2b', '#d9a441', '#c0392b', '#b8b8c5', '#9b5de5', '#2ec4b6'],
  hair: ['Curto', 'Topete', 'Coque', 'Longo liso', 'Black power', 'Cacheado', 'Moicano', 'Careca', 'Rabo de cavalo'],
  outfit: ['Camiseta e jeans', 'Regata', 'Moletom', 'Social', 'Vestido', 'Jardineira', 'Camisa do time', 'Look de academia'],
  body: ['Médio', 'Cheio', 'Forte', 'Baixo', 'Alto e magro'],
  acc: ['Nenhum', 'Óculos', 'Boné', 'Fone', 'Brinco', 'Óculos escuros'],
};
const OUTFITS = [['#9b5de5', '#33508f'], ['#ffc93c', '#5a4632'], ['#2ec27e', '#2c2c44'], ['#e8ecf5', '#2c2c44'], ['#ef476f', '#ef476f'], ['#ff8a3d', '#3a66c4'], ['#f7e34b', '#2459b3'], ['#1fb6c9', '#1b1033']];

/**
 * Desenha uma pessoa de 16 x 30 com os pés em (x, y).
 * mood: feliz | normal | triste | cansado | estressado. walk: 0 parado, 1 andando.
 */
export function drawPerson(ctx, x, y, look, { t = 0, walk = 0, mood = 'normal', flip = false, sit = false, shadow = true } = {}) {
  const skin = LOOKS.skin[look.skin] ?? LOOKS.skin[1];
  const skinDark = shade(skin, 0.82);
  const hair = LOOKS.hairColor[look.hairColor] ?? LOOKS.hairColor[0];
  const hairLight = shade(hair, 1.18);
  const [top, bottom] = OUTFITS[look.outfit] ?? OUTFITS[0];
  const line = '#1b1033';
  const left = Math.round(x) - 8;
  const step = walk ? Math.floor(t / 130) % 4 : 0;
  const bob = walk ? (step % 2 ? 1 : 0) : Math.floor(t / 600) % 2;
  const baseY = Math.round(y);
  const r = (c, px, py, w, h) => { ctx.fillStyle = c; ctx.fillRect(flip ? left + 16 - px - w : left + px, py, w, h); };
  if (shadow) { ctx.fillStyle = 'rgba(20,8,40,.28)'; ctx.fillRect(left + 2, baseY - 1, 12, 2); ctx.fillRect(left + 4, baseY + 1, 8, 1); }

  // Pernas
  const legTop = baseY - 9 + (sit ? 3 : 0);
  const l1 = step === 1 ? -1 : 0, l2 = step === 3 ? -1 : 0;
  const dress = look.outfit === 4;
  if (!sit) {
    r(line, 3, legTop, 10, 9);
    r(dress ? skin : bottom, 4, legTop, 3, 7 + l1); r(dress ? skin : shade(bottom, 0.85), 9, legTop, 3, 7 + l2);
    r('#fff8e7', 3, baseY - 2 + l1, 4, 1); r(line, 3, baseY - 1 + l1, 4, 1); r('#fff8e7', 9, baseY - 2 + l2, 4, 1); r(line, 9, baseY - 1 + l2, 4, 1);
  } else { r(line, 2, legTop, 12, 5); r(dress ? skin : bottom, 3, legTop, 10, 4); }

  // Tronco e braços
  const by = legTop - 8 + bob;
  r(line, 2, by - 1, 12, 10);
  r(top, 3, by, 10, 8 + (dress ? 2 : 0));
  r(shade(top, 0.82), 11, by, 2, 8);
  if (dress) { r(line, 1, by + 7, 14, 4); r(top, 2, by + 7, 12, 3); }
  if (look.outfit === 3) { r('#ef476f', 7, by, 2, 6); r('#c5cbe0', 6, by, 1, 2); r('#c5cbe0', 9, by, 1, 2); }
  if (look.outfit === 2) { r(shade(top, 1.3), 6, by, 4, 1); r(shade(top, 0.7), 5, by + 4, 6, 3); }
  if (look.outfit === 5) { r('#fff8e7', 3, by, 10, 3); r(bottom, 5, by, 2, 3); r(bottom, 9, by, 2, 3); r(bottom, 4, by + 3, 8, 5); }
  if (look.outfit === 6) { r('#2ec27e', 3, by, 10, 1); r('#2459b3', 7, by + 3, 2, 3); }
  if (look.outfit === 7) { r('#ffc93c', 3, by + 3, 10, 1); }
  const bare = look.outfit === 1 || look.outfit === 7 || look.outfit === 4;
  const swing = walk ? (step === 1 ? 1 : step === 3 ? -1 : 0) : 0;
  for (const [px, s] of [[1, swing], [13, -swing]]) { r(line, px - (px === 1 ? 1 : 0), by, 3, 8); r(bare ? skin : px === 1 ? top : shade(top, 0.8), px, by + 1, 2, 5); r(px === 1 ? skin : skinDark, px, by + 5 + s, 2, 2); }

  // Cabeça
  const hy = by - 12;
  if (look.hair === 3) { r(line, 1, hy + 2, 14, 14); r(hair, 2, hy + 3, 12, 12); }
  if (look.hair === 5) { r(line, 0, hy + 1, 16, 11); r(hair, 1, hy + 2, 14, 9); }
  if (look.hair === 8) { r(line, 12, hy + 2, 5, 11); r(hair, 13, hy + 3, 3, 9); }
  r(line, 2, hy, 12, 12);
  r(skin, 3, hy + 1, 10, 10);
  r(skinDark, 3, hy + 10, 10, 1);
  r(skinDark, 7, by - 1, 2, 1);

  // Rosto
  const blink = t % 3400 < 130;
  const ey = hy + 5;
  if (blink || mood === 'cansado') { r(line, 5, ey + 1, 2, 1); r(line, 9, ey + 1, 2, 1); }
  else { r('#ffffff', 5, ey, 2, 2); r('#ffffff', 9, ey, 2, 2); r(line, 6, ey, 1, 2); r(line, 10, ey, 1, 2); }
  if (mood === 'cansado') { r(skinDark, 5, ey + 2, 2, 1); r(skinDark, 9, ey + 2, 2, 1); }
  if (mood === 'estressado') { r(line, 5, ey - 1, 1, 1); r(line, 6, ey - 1, 1, 1); r(line, 9, ey - 1, 2, 1); r('#ef476f', 13, hy, 2, 2); }
  if (mood === 'feliz') { r('#fff', 6, hy + 8, 4, 1); r(line, 6, hy + 9, 4, 1); r('#ff9aa8', 4, hy + 8, 1, 1); r('#ff9aa8', 11, hy + 8, 1, 1); }
  else if (mood === 'triste' || mood === 'estressado') { r(line, 7, hy + 8, 2, 1); r(line, 6, hy + 9, 1, 1); r(line, 9, hy + 9, 1, 1); }
  else r(line, 7, hy + 9, 2, 1);

  // Cabelo
  const cap = (h = 3) => { r(line, 2, hy - 1, 12, h + 1); r(hair, 3, hy, 10, h); r(hairLight, 4, hy, 4, 1); };
  switch (look.hair) {
    case 0: cap(3); r(hair, 3, hy + 3, 1, 3); r(hair, 12, hy + 3, 1, 3); break;
    case 1: cap(3); r(line, 5, hy - 4, 9, 4); r(hair, 6, hy - 3, 7, 4); r(hairLight, 7, hy - 3, 3, 1); break;
    case 2: cap(4); r(line, 5, hy - 6, 6, 6); r(hair, 6, hy - 5, 4, 5); r(hairLight, 6, hy - 5, 2, 1); break;
    case 3: cap(4); r(hair, 3, hy + 4, 1, 4); r(hair, 12, hy + 4, 1, 4); break;
    case 4: r(line, 0, hy - 6, 16, 11); r(line, 2, hy - 7, 12, 2); r(hair, 1, hy - 5, 14, 9); r(hair, 3, hy - 6, 10, 2); r(hairLight, 4, hy - 5, 5, 2); r(skin, 4, hy + 4, 8, 1); break;
    case 5: cap(4); r(line, 1, hy - 3, 14, 3); r(hair, 2, hy - 2, 12, 4); for (const px of [3, 7, 11]) r(hairLight, px, hy - 2, 2, 1); r(hair, 2, hy + 3, 2, 3); r(hair, 12, hy + 3, 2, 3); break;
    case 6: r(shade(skin, 0.9), 3, hy + 1, 10, 1); r(line, 5, hy - 6, 6, 8); r(hair, 6, hy - 5, 4, 7); r(hairLight, 6, hy - 5, 2, 2); break;
    case 7: r(shade(skin, 1.3), 5, hy + 1, 3, 1); break;
    case 8: cap(4); r('#ef476f', 13, hy + 2, 2, 1); break;
  }
  // Acessórios
  if (look.acc === 1) { const g = '#bfeaff', f = '#5b3a9e'; r(f, 4, ey - 1, 8, 1); r(g, 4, ey, 3, 3); r(g, 9, ey, 3, 3); r(f, 7, ey, 2, 1); if (blink || mood === 'cansado') { r(line, 4, ey + 1, 3, 1); r(line, 9, ey + 1, 3, 1); } else { r(line, 5, ey, 1, 2); r(line, 10, ey, 1, 2); } }
  if (look.acc === 5) { r(line, 4, ey - 1, 4, 3); r(line, 8, ey - 1, 4, 3); r('#5ed0fa', 5, ey - 1, 1, 1); r('#5ed0fa', 9, ey - 1, 1, 1); }
  if (look.acc === 2) { r(line, 1, hy - 3, 15, 5); r('#3a86ff', 3, hy - 2, 10, 3); r('#2459b3', 9, hy + 1, 7, 1); r('#fff8e7', 6, hy - 1, 3, 1); }
  if (look.acc === 3) { r(line, 2, hy - 2, 12, 1); r('#ef476f', 1, hy + 4, 2, 4); r('#ef476f', 13, hy + 4, 2, 4); r(line, 1, hy - 1, 1, 5); r(line, 14, hy - 1, 1, 5); }
  if (look.acc === 4) { r('#ffc93c', 2, hy + 8, 1, 2); r('#ffc93c', 13, hy + 8, 1, 2); }
}

/** Vira-lata caramelo, patrimônio nacional. */
export function drawDog(ctx, x, y, t = 0, flip = false) {
  const r = (c, px, py, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x) + (flip ? 16 - px - w : px), Math.round(y) + py, w, h); };
  const k = '#1b1033', c = '#d08b45', d = '#a8692c', wag = Math.floor(t / 160) % 2;
  r(k, 1, -8, 11, 6); r(c, 2, -7, 9, 4); r(d, 2, -4, 9, 1);
  r(k, 0, -10 - wag, 2, 4); r(c, 1, -9 - wag, 1, 3);
  r(k, 2, -3, 3, 3); r(c, 3, -3, 1, 2); r(k, 8, -3, 3, 3); r(c, 9, -3, 1, 2);
  r(k, 9, -13, 7, 7); r(c, 10, -12, 5, 5); r(d, 9, -13, 2, 4); r(k, 13, -10, 1, 1); r('#fff8e7', 13, -9, 2, 1); r(k, 15, -9, 1, 1);
}

// ---------- Blocos isométricos
export const VIEW = { w: 320, h: 214, ox: 160, oy: 84, tx: 12, ty: 6, size: 10 };
/** Converte (x, y, altura) do cômodo para pixels da tela. */
export const project = (x, y, z = 0) => [VIEW.ox + (x - y) * VIEW.tx, VIEW.oy + (x + y) * VIEW.ty - z];

export class Iso {
  constructor(ctx) { this.ctx = ctx; }

  /** Preenche um polígono linha a linha, sem suavização: mantém o pixel nítido. */
  poly(points, color) {
    const { ctx } = this;
    ctx.fillStyle = color;
    let min = Infinity, max = -Infinity;
    for (const [, y] of points) { min = Math.min(min, y); max = Math.max(max, y); }
    for (let y = Math.floor(min); y < Math.ceil(max); y++) {
      const cy = y + 0.5, xs = [];
      for (let i = 0; i < points.length; i++) {
        const [x1, y1] = points[i], [x2, y2] = points[(i + 1) % points.length];
        if ((y1 <= cy && y2 > cy) || (y2 <= cy && y1 > cy)) xs.push(x1 + ((cy - y1) / (y2 - y1)) * (x2 - x1));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) { const a = Math.round(xs[i]), b = Math.round(xs[i + 1]); if (b > a) ctx.fillRect(a, y, b - a, 1); }
    }
  }
  top(x, y, z, w, d, c) { this.poly([project(x, y, z), project(x + w, y, z), project(x + w, y + d, z), project(x, y + d, z)], c); }
  /** Plano voltado para a esquerda (y constante). */
  faceY(y, x0, x1, z0, z1, c) { this.poly([project(x0, y, z1), project(x1, y, z1), project(x1, y, z0), project(x0, y, z0)], c); }
  /** Plano voltado para a direita (x constante). */
  faceX(x, y0, y1, z0, z1, c) { this.poly([project(x, y0, z1), project(x, y1, z1), project(x, y1, z0), project(x, y0, z0)], c); }
  box(x, y, z, w, d, h, c) {
    this.faceY(y + d, x, x + w, z, z + h, shade(c, 0.82));
    this.faceX(x + w, y, y + d, z, z + h, shade(c, 0.62));
    this.top(x, y, z + h, w, d, c);
    this.top(x, y, z + h, w, 0.12, shade(c, 1.25));
  }
}
