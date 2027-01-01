/**
 * Bonequinhos em pixel art: um esqueleto simples, girado em oito direções e pintado pixel a pixel.
 * Tudo aqui é cálculo puro (dá para testar sem navegador); quem leva para a tela é drawPerson, em art.js.
 * Medidas em pixels finos: cada pixel do cenário vale 2 x 2 deles.
 */
import { LOOKS, outfitOf, shade } from './look.js';
import { LIMITS } from './gameState.js';

export const FINE = 2;
/** Tamanho do quadro de um personagem e onde ficam os pés dentro dele. */
export const FRAME = { w: 76, h: 104, x: 38, y: 90 };
/** Direções em ordem: para a câmera e girando para a direita da tela. */
export const DIRS = ['S', 'SE', 'L', 'NE', 'N', 'NO', 'O', 'SO'];
export const WALK_FRAMES = 8;
/** Distância, em quadrados do cômodo, de uma passada completa. O pé acompanha o chão. */
export const STRIDE = 1.35;

export function hiCanvas(w, h, props = {}) {
  const c = document.createElement('canvas');
  c.width = w * FINE; c.height = h * FINE;
  for (const [k, v] of Object.entries(props)) if (k === 'class') c.className = v; else c.setAttribute(k, v);
  const ctx = c.getContext('2d');
  ctx.scale(FINE, FINE);
  ctx.imageSmoothingEnabled = false;
  return c;
}

/** Direção (0 a 7) de quem anda (dx, dy) em quadrados do cômodo. */
export function dirOf(dx, dy, fallback = 0) {
  if (Math.hypot(dx, dy) < 1e-4) return fallback;
  // Em pixels da tela, com o chão visto de cima
  const sx = dx - dy, sy = dx + dy;
  return (Math.round(Math.atan2(sx, sy) / (Math.PI / 4)) + 8) % 8;
}

/** Do mais urgente ao mais leve: só um estado aparece por vez. */
export const MOODS = ['doente', 'fome', 'sono', 'estressado', 'cansado', 'triste', 'confuso', 'apaixonado', 'motivado', 'feliz', 'normal'];
export function moodOf(a) {
  if (a.health < LIMITS.healthLow) return 'doente';
  if (a.hunger > LIMITS.hungry) return 'fome';
  if (a.energy < LIMITS.energyOut) return 'sono';
  if (a.stress > LIMITS.stressed) return 'estressado';
  if (a.energy <= LIMITS.energyLow) return 'cansado';
  if (a.happiness <= LIMITS.sad) return 'triste';
  return a.happiness >= 65 ? 'feliz' : 'normal';
}

// ---------- Corpos: ombro, cintura, quadril, perna, tronco e grossura dos membros
const BODIES = [
  { sh: 8, wa: 6.6, hip: 6.6, leg: 11.5, torso: 17, arm: 2.5, thigh: 3.5, depth: 5 },
  { sh: 8.6, wa: 8.8, hip: 8.6, leg: 11, torso: 17, arm: 2.9, thigh: 4.1, depth: 7 },
  { sh: 10, wa: 7.4, hip: 7, leg: 11.8, torso: 18, arm: 3.3, thigh: 3.9, depth: 6 },
  { sh: 7.8, wa: 7, hip: 7.2, leg: 9.4, torso: 15.5, arm: 2.6, thigh: 3.6, depth: 5.4 },
  { sh: 7.4, wa: 5.8, hip: 6, leg: 13, torso: 18, arm: 2.2, thigh: 3, depth: 4.5 },
  { sh: 7.4, wa: 5.7, hip: 7.9, leg: 11.8, torso: 17, arm: 2.2, thigh: 3.9, depth: 5 },
  { sh: 8.3, wa: 7.7, hip: 9.4, leg: 11, torso: 17, arm: 2.8, thigh: 4.5, depth: 6.6 },
  { sh: 8.4, wa: 8.9, hip: 8.9, leg: 9, torso: 15.5, arm: 3, thigh: 4.3, depth: 7.2 },
  { sh: 7, wa: 5.3, hip: 5.5, leg: 11.6, torso: 17, arm: 2, thigh: 2.8, depth: 4.2 },
];
const HEAD = { rx: 9.6, ry: 10 };
const INK = '#1b1033';

// ---------- Poses: ângulos em radianos. Braço e perna: frente positiva.
const TAU = Math.PI * 2;
const stand = { legs: [[0.02, 0.04, 0.05], [0.02, 0.04, 0.05]], arms: [[0.05, 0.16, 0.2], [0.05, 0.16, 0.2]], lean: 0, nod: 0 };
/**
 * Cada pose devolve pernas [coxa, joelho, abertura] e braços [ombro, abertura, cotovelo] (direito, esquerdo).
 * `frames` é quantos quadros ela tem, e `ms`, quanto dura cada um.
 */
export const POSES = {
  parado: { frames: 2, ms: 900, at: (p) => ({ ...stand, breath: p ? 1 : 0 }) },
  andar: { frames: WALK_FRAMES, ms: 90, at: (p) => {
    const leg = (q) => [0.62 * Math.sin(TAU * q), 0.12 + 0.95 * Math.max(0, Math.cos(TAU * q)), 0.02];
    const arm = (q) => [-0.55 * Math.sin(TAU * q), 0.14, 0.45];
    return { legs: [leg(p), leg(p + 0.5)], arms: [arm(p), arm(p + 0.5)], lean: 0.06, sway: Math.sin(TAU * p), nod: 0 };
  } },
  sentar: { frames: 2, ms: 1000, sit: true, at: (p) => ({ arms: [[0.55, 0.12, 0.6], [0.55, 0.12, 0.6]], breath: p ? 1 : 0 }) },
  digitar: { frames: 4, ms: 150, sit: true, at: (p) => { const k = Math.round(p * 4); return { arms: [[0.75 + (k % 2) * 0.12, 0.1, 0.75], [0.75 + ((k + 1) % 2) * 0.12, 0.1, 0.75]], nod: 0.6, lean: 0.08 }; } },
  escrever: { frames: 4, ms: 240, sit: true, prop: 'lapis', at: (p) => ({ arms: [[0.75, 0.02 + 0.14 * Math.sin(TAU * p), 0.6], [0.7, 0.25, 0.7]], nod: 1.6, lean: 0.12 }) },
  ler: { frames: 2, ms: 1300, sit: true, prop: 'livro', at: () => ({ arms: [[0.55, -0.1, 1.2], [0.55, -0.1, 1.2]], nod: 1.6 }) },
  folhear: { frames: 2, ms: 1300, prop: 'livro', at: () => ({ ...stand, arms: [[0.55, -0.1, 1.2], [0.55, -0.1, 1.2]], nod: 1.6 }) },
  pesos: { frames: 4, ms: 230, prop: 'halteres', at: (p) => { const k = [0, 0.5, 1, 0.5][Math.round(p * 4) % 4]; return { ...stand, legs: [[0, 0.05, 0.16], [0, 0.05, 0.16]], arms: [[0.1 + k * 0.25, 0.2, 0.3 + k * 1.9], [0.1 + (1 - k) * 0.25, 0.2, 0.3 + (1 - k) * 1.9]] }; } },
  esteira: { frames: WALK_FRAMES, ms: 70, at: (p) => POSES.andar.at(p) },
  cozinhar: { frames: 4, ms: 190, prop: 'colher', at: (p) => ({ ...stand, arms: [[0.9 + 0.12 * Math.sin(TAU * p), 0.12 + 0.18 * Math.cos(TAU * p), 0.55], [0.7, 0.2, 0.6]], nod: 0.9 }) },
  cesta: { frames: 4, ms: 320, prop: 'cesta', at: (p) => ({ ...stand, arms: [[0.9 + 0.75 * Math.max(0, Math.sin(TAU * p)), 0.1, 0.25], [0.35, 0.22, 1.1]] }) },
  sacolas: { frames: 2, ms: 500, prop: 'sacolas', at: (p) => ({ ...stand, arms: [[0.05, 0.3, 0.12], [0.05, 0.3, 0.12]], breath: p ? 1 : 0 }) },
  conversar: { frames: 4, ms: 330, prop: 'copo', at: (p) => ({ ...stand, arms: [[0.35 + 0.4 * Math.max(0, Math.sin(TAU * p)), 0.3, 1.1], [0.4, 0.12, 1.35]], nod: Math.sin(TAU * p) > 0.5 ? 0.8 : 0 }) },
  brindar: { frames: 4, ms: 420, sit: true, prop: 'copo', at: (p) => ({ arms: [[0.5 + 0.35 * Math.max(0, Math.sin(TAU * p)), 0.15, 1.15], [0.6, 0.15, 0.7]], nod: 0 }) },
  dancar: { frames: 8, ms: 110, at: (p) => { const s = Math.sin(TAU * p); return { legs: [[0.1 + 0.35 * Math.max(0, s), 0.2 + 0.7 * Math.max(0, s), 0.14], [0.1 + 0.35 * Math.max(0, -s), 0.2 + 0.7 * Math.max(0, -s), 0.14]], arms: [[1.9 + 0.6 * s, 0.45, 0.7], [1.9 - 0.6 * s, 0.45, 0.7]], sway: 1.6 * s, lean: 0 }; } },
  celular: { frames: 2, ms: 1100, prop: 'celular', at: (p) => ({ ...stand, arms: [[0.55, 0.02, 1.35], [0.05, 0.16, 0.2]], nod: 1.8, breath: p ? 1 : 0 }) },
  vestir: { frames: 4, ms: 260, at: (p) => { const k = [0, 1, 1, 0][Math.round(p * 4) % 4]; return { ...stand, arms: [[0.5 + k * 1.5, 0.3, 0.7], [0.5 + k * 1.5, 0.3, 0.7]] }; } },
  banho: { frames: 4, ms: 220, at: (p) => ({ ...stand, arms: [[2.5, 0.2 + 0.2 * Math.sin(TAU * p), 1.1], [2.5, 0.2 - 0.2 * Math.sin(TAU * p), 1.1]] }) },
  escovar: { frames: 4, ms: 150, prop: 'lapis', at: (p) => ({ ...stand, arms: [[0.7, 0.05 + 0.12 * Math.sin(TAU * p), 1.7], [0.05, 0.16, 0.2]], nod: 0.4 }) },
  comemorar: { frames: 4, ms: 130, at: (p) => { const up = [0, 1, 1, 0][Math.round(p * 4) % 4]; return { ...stand, legs: [[0.15, 0.3 + up * 0.5, 0.16], [0.15, 0.3 + up * 0.5, 0.16]], arms: [[2.6 + up * 0.25, 0.45, 0.25], [2.6 + up * 0.25, 0.45, 0.25]], jump: up * 5 }; } },
  dormir: { frames: 2, ms: 1200, headOnly: true, at: (p) => ({ ...stand, breath: p ? 1 : 0 }) },
};

// ---------- Pintura
const rgb = new Map();
const num = (hex) => { let v = rgb.get(hex); if (v === undefined) { v = parseInt(hex.slice(1), 16); rgb.set(hex, v); } return v; };

class Raster {
  constructor() {
    const n = FRAME.w * FRAME.h;
    this.px = new Int32Array(n).fill(-1);
    this.tmp = new Int32Array(n).fill(-1);
    this.hex = new Array(n);
    this.th = new Array(n);
  }
  set(x, y, hex) { x = Math.round(x) + FRAME.x; y = Math.round(y) + FRAME.y; if (x < 1 || y < 1 || x >= FRAME.w - 1 || y >= FRAME.h - 1) return; const i = y * FRAME.w + x; this.tmp[i] = 1; this.th[i] = hex; }
  /** Detalhe de roupa: só pinta onde a peça já existe, para nada vazar do corpo. */
  inside(x, y, w, h, hex) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = Math.round(x) + i + FRAME.x, b = Math.round(y) + j + FRAME.y; if (this.tmp[b * FRAME.w + a] >= 0) this.th[b * FRAME.w + a] = hex; } }
  rect(x, y, w, h, hex) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(Math.round(x) + i, Math.round(y) + j, hex); }
  tone(hex, l, soft = 1) { return l > 0.5 ? shade(hex, 1 + 0.22 * soft) : l < -0.42 ? shade(hex, 1 - 0.26 * soft) : hex; }
  ellipse(cx, cy, rx, ry, hex, { flat = false } = {}) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const nx = (x - cx) / rx, ny = (y - cy) / ry;
      if (nx * nx + ny * ny <= 1) this.set(x, y, flat ? hex : this.tone(hex, -(nx * 0.62 + ny * 0.75)));
    }
  }
  /** Membro: um segmento com grossura, claro do lado da luz. */
  limb([x0, y0], [x1, y1], r0, r1, hex) {
    const dx = x1 - x0, dy = y1 - y0, len = dx * dx + dy * dy || 1e-6, m = Math.max(r0, r1) + 1;
    for (let y = Math.floor(Math.min(y0, y1) - m); y <= Math.max(y0, y1) + m; y++) for (let x = Math.floor(Math.min(x0, x1) - m); x <= Math.max(x0, x1) + m; x++) {
      const t = Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / len));
      const r = r0 + (r1 - r0) * t, ox = x - (x0 + dx * t), oy = y - (y0 + dy * t);
      if (ox * ox + oy * oy <= r * r) this.set(x, y, this.tone(hex, -(ox / r) * 0.85 - (oy / r) * 0.25));
    }
  }
  /** Junta a peça ao desenho. Onde ela passa na frente de outra, a borda escurece para separar as duas. */
  commit(edge = true) {
    const { w, h } = FRAME;
    const { px, tmp, hex, th } = this;
    if (edge) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (tmp[i] < 0) continue;
      for (const j of [i - 1, i + 1, i + w, i - w]) if (tmp[j] < 0 && px[j] >= 0) { th[i] = { edge: th[i].edge ?? th[i] }; break; }
    }
    for (let i = 0; i < tmp.length; i++) if (tmp[i] >= 0) { px[i] = 1; hex[i] = th[i].edge ? shade(th[i].edge, 0.55) : th[i]; tmp[i] = -1; }
  }
  /** Contorno escuro só por fora, puxado para a cor de cada parte. */
  finish() {
    const { w, h } = FRAME;
    const out = new Uint8ClampedArray(w * h * 4);
    const put = (i, v) => { out[i * 4] = v >> 16; out[i * 4 + 1] = (v >> 8) & 255; out[i * 4 + 2] = v & 255; out[i * 4 + 3] = 255; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (this.px[i] >= 0) { put(i, num(this.hex[i])); continue; }
      if ((x && this.px[i - 1] >= 0) || (x < w - 1 && this.px[i + 1] >= 0) || (y && this.px[i - w] >= 0) || (y < h - 1 && this.px[i + w] >= 0)) put(i, num(INK));
    }
    return out;
  }
}

/** Pinta um quadro. Devolve RGBA de FRAME.w x FRAME.h. */
export function paintPerson(look, { dir = 0, pose = 'parado', frame = 0, mood = 'normal', blink = false, seat = 16 } = {}) {
  const def = POSES[pose] ?? POSES.parado;
  const p = def.at((frame % def.frames) / def.frames);
  const body = BODIES[look.body] ?? BODIES[0];
  const skin = LOOKS.skin[look.skin] ?? LOOKS.skin[1];
  const hair = LOOKS.hairColor[look.hairColor] ?? LOOKS.hairColor[0];
  const fit = outfitOf(look);
  const yaw = dir * (Math.PI / 4), sin = Math.sin(yaw), cos = Math.cos(yaw);
  const R = new Raster();
  const slump = ['cansado', 'sono', 'triste', 'doente', 'fome'].includes(mood) && !def.sit ? 1 : 0;
  const lean = (p.lean ?? 0) + slump * 0.07;
  /** (direita, frente, altura) para a tela; a profundidade serve para a ordem de pintura. */
  const at = (r, f, u) => [f * sin - r * cos, -u + (f * cos + r * sin) * 0.5];
  const deep = (r, f) => f * cos + r * sin;

  // Quadril: em pé, a altura sai do pé mais baixo; sentado, sai do assento
  const L = body.leg;
  const legs = def.sit ? null : p.legs.map(([t, k, open], i) => {
    const side = i ? -1 : 1;
    const knee = [side * (body.hip * 0.52 + Math.sin(open) * L), Math.sin(t) * L, -Math.cos(t) * L];
    const s = t - k;
    return { side, knee, foot: [knee[0] + side * Math.sin(open) * L * 0.5, knee[1] + Math.sin(s) * L, knee[2] - Math.cos(s) * L], flat: Math.max(0, k - 0.2) };
  });
  const hipZ = def.headOnly ? 0 : def.sit ? seat + 2 : -Math.min(legs[0].foot[2], legs[1].foot[2]) + 1.5 + (p.jump ?? 0);
  const breath = p.breath ? 0.6 : 0;
  const sway = p.sway ?? 0;
  const top = hipZ + body.torso - slump;
  const chest = (u) => lean * (u - hipZ);

  // ---------- Peças, cada uma com sua profundidade
  const parts = [];
  const add = (d, draw, edge = true) => parts.push({ d, draw, edge });
  const shoe = fit.shoe, bare = fit.legs === 'pele';
  const legColor = bare ? skin : fit.bottom;
  const drawLeg = (hip, knee, foot, side) => {
    // Sentado de costas para a câmera, a canela fica atrás do assento
    if (def.sit && cos < -0.1) { R.limb(at(...hip), at(...knee), body.thigh, body.thigh * 0.86, legColor); return; }
    const near = deep(hip[0], hip[1]) >= -0.01 ? 1 : 0.86;
    const c = shade(legColor, near), low = fit.short ? shade(skin, near) : c;
    const K = at(...knee), F = at(foot[0], foot[1], foot[2] + 1.5);
    R.limb(K, F, body.thigh * 0.82, body.thigh * 0.62, low);
    if (fit.sock) R.limb([(K[0] + F[0] * 2) / 3, (K[1] + F[1] * 2) / 3], F, body.thigh * 0.72, body.thigh * 0.66, '#fff8e7');
    R.limb(at(...hip), K, body.thigh, body.thigh * 0.86, c);
    const toe = at(foot[0] + side * 0.4, foot[1] + 3.6, foot[2] + 1);
    const heel = at(foot[0], foot[1] - 0.6, foot[2] + 1.2);
    R.limb(heel, toe, 2.5, 2.2, shoe);
    R.limb([heel[0], heel[1] + 1.6], [toe[0], toe[1] + 1.4], 0.8, 0.8, shade(shoe, 0.5));
  };
  if (!def.headOnly) {
    if (def.sit) for (const side of [1, -1]) {
      const hip = [side * body.hip * 0.5, 0, seat + 2], knee = [side * body.hip * 0.62, L, seat + 1.5], foot = [side * body.hip * 0.62, L + 0.5, 0];
      const d = deep(knee[0], knee[1]);
      add(d > 1 ? 4 + side * sin : -4 + side * sin, () => drawLeg(hip, knee, foot, side));
    } else for (const g of legs) add(-6 + deep(g.side * 2, g.knee[1] * 0.3), () => drawLeg([g.side * body.hip * 0.5 + sway * 0.5, 0, hipZ], [g.knee[0], g.knee[1], hipZ + g.knee[2]], [g.foot[0], g.foot[1], hipZ + g.foot[2] - 1.5], g.side));

    // Tronco
    const girth = (front, side) => Math.hypot(front * cos, side * sin);
    add(0, () => {
      const from = hipZ - (def.sit ? 1 : 2), to = top;
      const skirt = fit.skirt ? (def.sit ? 4 : 11) : 0;
      for (let u = from - skirt; u <= to; u += 0.5) {
        const t = Math.max(0, (u - from) / (to - from));
        let half = t > 0.62 ? girth(body.wa + (body.sh - body.wa) * ((t - 0.62) / 0.38), body.depth) : girth(body.hip + (body.wa - body.hip) * (t / 0.62), body.depth);
        if (u < from) half = girth(body.hip + (from - u) * 0.42, body.depth + (from - u) * 0.34);
        // Ombros arredondados
        if (t > 0.86) half *= Math.sqrt(Math.max(0.12, 1 - ((t - 0.86) / 0.16) ** 2));
        const [cx, cy] = at(sway * (1 - t) * 0.6, chest(u), u);
        const belt = fit.id === 'saia' ? u < hipZ + 3 : !fit.skirt && u < hipZ + 1.5;
        for (let x = -Math.round(half); x <= Math.round(half); x++) R.set(cx + x, cy, R.tone(belt ? fit.bottom : fit.top, -x / half * 0.8 + (t - 0.5) * 0.35));
      }
      const front = cos > 0.1, wide = Math.abs(cos) > 0.3;
      const F = (r, u) => at(r, chest(u) + body.depth * 0.9, u);
      const line = (r, u0, u1, w, c) => { for (let u = u0; u <= u1; u += 0.5) { const [x, y] = F(r, u); R.inside(x - Math.floor(w / 2), y, w, 1, c); } };
      if (fit.id === 'social' && cos > -0.1) { line(0, hipZ + 4, top - 2, 2, '#ef476f'); line(-2.4, top - 3, top - 1, 2, '#c5cbe0'); line(2.4, top - 3, top - 1, 2, '#c5cbe0'); }
      if (fit.id === 'moletom') { if (front) { line(0, hipZ + 3, hipZ + 7, wide ? 9 : 6, shade(fit.top, 0.78)); line(-1.5, top - 6, top - 2, 1, '#fff8e7'); line(1.5, top - 6, top - 2, 1, '#fff8e7'); } }
      if (fit.id === 'jardineira') { const b = fit.bottom; if (front) { line(0, hipZ, hipZ + 9, wide ? 10 : 7, b); line(0, hipZ + 4, hipZ + 7, 4, shade(b, 0.75)); } else line(0, hipZ, hipZ + 5, 9, b); line(-4, hipZ + 8, top - 1, 2, b); line(4, hipZ + 8, top - 1, 2, b); if (front) { line(-4, hipZ + 9, hipZ + 9.5, 2, '#ffc93c'); line(4, hipZ + 9, hipZ + 9.5, 2, '#ffc93c'); } }
      if (fit.id === 'time') { line(0, top - 2, top - 1, 7, '#2ec27e'); if (Math.abs(cos) > 0.9) { const [nx0, ny0] = at(0, Math.sign(cos) * body.depth, hipZ + 9); for (const [x, y] of [[-3, 0], [-3, 1], [-3, 2], [-3, 3], [0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2], [0, 3], [1, 3], [2, 3]]) R.inside(nx0 + x, ny0 + y, 1, 1, '#2459b3'); } }
      if (fit.id === 'treino') for (const u of [hipZ + 8, hipZ + 8.6]) for (let x = -body.wa; x <= body.wa; x++) { const [cx, cy] = at(0, chest(u), u); if (Math.abs(x) <= girth(body.wa, body.depth)) R.inside(cx + x, cy, 1, 1, '#ffc93c'); }
      if (fit.id === 'vestido') for (let x = -body.wa; x <= body.wa; x++) { const [cx, cy] = at(0, 0, hipZ + 3); if (Math.abs(x) <= girth(body.wa, body.depth)) R.inside(cx + x, cy, 1, 1, shade(fit.top, 0.7)); }
      if (fit.id === 'saia' && front) line(0, top - 5, top - 3, 3, '#ef476f');
      if (fit.id === 'xadrez') { for (let u = hipZ + 3; u < top; u += 4) for (let x = -10; x <= 10; x++) { const [cx, cy] = at(0, chest(u), u); R.inside(cx + x, cy, 1, 1, '#7a2230'); } for (const r of [-4.5, 4.5]) line(r, hipZ + 2, top - 1, 1, '#ffc93c'); if (front) line(0, hipZ + 2, top - 1, 1, '#7a2230'); }
      if (fit.id === 'camiseta' && front) line(0, hipZ + 7, hipZ + 9, 4, shade(fit.top, 1.35));
      const row = (u, c) => { for (let x = -12; x <= 12; x++) { const [cx, cy] = at(0, chest(u), u); R.inside(cx + x, cy, 1, 1, c); } };
      if (fit.id === 'florida') { for (let u = hipZ + 3, k = 0; u < top - 1; u += 3, k++) for (const r of [-5, 0, 5]) { const [x, y] = F(r + (k % 2 ? 2.5 : 0), u); R.inside(x, y, 2, 2, ['#ffc93c', '#ff8fb8', '#fff8e7'][(k + r + 6) % 3]); } if (front) line(0, hipZ + 2, top - 1, 1, shade(fit.top, 0.7)); }
      if (fit.id === 'jaqueta') { if (front) { line(0, hipZ + 1, top - 1, wide ? 5 : 3, '#fff8e7'); line(-3, hipZ + 1, top - 1, 1, '#c5cbe0'); line(3, hipZ + 1, top - 1, 1, '#c5cbe0'); } row(hipZ + 2, shade(fit.top, 0.7)); }
      if (fit.id === 'uniforme' && front) { line(0, top - 5, top - 1, 1, '#fff8e7'); line(-2, top - 2, top - 1, 2, '#fff8e7'); line(2, top - 2, top - 1, 2, '#fff8e7'); line(3.6, top - 7, top - 5, 3, '#ffc93c'); }
      if (fit.id === 'pijama') { for (let u = hipZ + 3, k = 0; u < top - 1; u += 4, k++) for (const r of [-4, 1, 6]) { const [x, y] = F(r - (k % 2 ? 2 : 0), u); R.inside(x, y, 1, 1, '#fff8e7'); } if (front) for (const u of [hipZ + 4, hipZ + 8, hipZ + 12]) line(0, u, u + 0.5, 1, '#ff5d8f'); }
      if (fit.id === 'terno' && front) { line(0, hipZ + 7, top - 1, wide ? 5 : 3, '#fff8e7'); line(0, hipZ + 7, top - 2, 2, '#9c3347'); line(0, hipZ + 2, hipZ + 6, 1, shade(fit.top, 0.65)); line(-3, hipZ + 8, top - 1, 1, shade(fit.top, 0.7)); line(3, hipZ + 8, top - 1, 1, shade(fit.top, 0.7)); }
      if (fit.id === 'listrada') for (let u = hipZ + 3; u < top - 1; u += 4) { row(u, '#2459b3'); row(u + 1, '#2459b3'); }
      if (fit.id === 'macacao') { row(hipZ + 2, shade(fit.top, 0.6)); row(hipZ + 2.6, shade(fit.top, 0.6)); if (front) { line(0, hipZ + 3, top - 1, 1, shade(fit.top, 0.65)); line(-3.6, hipZ + 8, hipZ + 10.5, 3, shade(fit.top, 0.78)); } }
      // Gola e pescoço
      const [nx, ny] = at(0, chest(top) + 0.5, top);
      if (front && !['social', 'moletom', 'terno', 'uniforme'].includes(fit.id)) R.ellipse(nx, ny + 1, fit.sleeve === 'sem' ? 4 : 3.2, 2, shade(skin, 0.86), { flat: true });
      R.rect(nx - 2, ny - 2, 5, 3, shade(skin, 0.8));
    });
    if (fit.id === 'moletom') add(cos > 0 ? -0.5 : 0.6, () => { const [x, y] = at(0, chest(top) - 4, top - 1); R.ellipse(x, y, 6.5, 3.4, shade(fit.top, 0.85)); });
    p.arms.forEach(([a, open, bend], i) => {
      const side = i ? -1 : 1;
      const S = [side * (body.sh - body.arm * 0.6), chest(top - 3), top - 3.4 - slump];
      const U = 7.6, W = 7.4, out = Math.sin(open), flat = Math.cos(open);
      const E = [S[0] + side * out * U, S[1] + Math.sin(a) * flat * U, S[2] - Math.cos(a) * flat * U];
      const w = a + bend;
      const H = [E[0] + side * out * W * 0.5 - side * (bend > 1 ? 1.5 : 0), E[1] + Math.sin(w) * W, E[2] - Math.cos(w) * W];
      const mid = deep((S[0] + H[0]) / 2, (E[1] + H[1]) / 2 - S[1]);
      const high = H[2] > top + 2;
      add(mid < -2.2 ? -2 : high && mid > 0 ? 9 : 3 + mid * 0.1, () => {
        const near = deep(S[0], 0) >= -2 ? 1 : 0.86;
        const sk = shade(skin, near), cloth = shade(fit.sleeveColor ?? fit.top, near);
        const s = at(...S), e = at(...E), h = at(...H);
        R.limb(e, h, body.arm * 0.88, body.arm * 0.72, fit.sleeve === 'longa' ? cloth : sk);
        R.limb(s, e, body.arm, body.arm * 0.9, fit.sleeve === 'sem' ? sk : cloth);
        if (fit.sleeve === 'curta') { const q = [e[0] * 0.7 + s[0] * 0.3, e[1] * 0.7 + s[1] * 0.3]; R.limb(q, e, body.arm * 0.92, body.arm * 0.9, sk); }
        R.ellipse(h[0], h[1], 2.3, 2.3, sk);
      });
      add(mid < -2.2 ? -1.9 : high && mid > 0 ? 9.1 : 3.2 + mid * 0.1, () => drawProp(R, def.prop, i, at(...H), { dir, cos, sin }));
    });
  }

  // ---------- Cabeça
  const nod = (p.nod ?? 0) + slump * (mood === 'triste' ? 1.5 : 0.8);
  const [hx, hy0] = def.headOnly ? [0, -HEAD.ry] : at(sway * 0.3, chest(top) + 0.8 + nod * 0.4, top + HEAD.ry + 0.4 - nod * 0.7 - breath * 0);
  const hy = Math.round(hy0 + breath);
  const cx = Math.round(hx);
  head(R, add, { look, skin: mood === 'doente' ? mixHex(skin, '#9fce8a', look.skin > 3 ? 0.16 : 0.28) : skin, hair, cx, hy, yaw, sin, cos, nod, mood, blink: blink || def.headOnly, dir, wave: pose === 'andar' ? Math.sin(TAU * (frame / 8) * 2) : 0 });
  parts.sort((a, b) => a.d - b.d).forEach((o) => { o.draw(); R.commit(o.edge); });
  return R.finish();
}

function mixHex(a, b, k) { const x = num(a), y = num(b); const c = (s) => Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k); return `#${((c(16) << 16) | (c(8) << 8) | c(0)).toString(16).padStart(6, '0')}`; }

function head(R, add, { look, skin, hair, cx, hy, yaw, sin, cos, nod, mood, blink, wave }) {
  const { rx, ry } = HEAD;
  /** Ponto da cabeça: ângulo em volta (0 = rosto) e altura de -1 a 1. */
  const on = (around, u, k = 1) => { const r = Math.sqrt(Math.max(0, 1 - u * u)) * k; return [cx + Math.sin(yaw + around) * r * rx, hy - u * ry * k + nod * 0.4 * Math.cos(yaw), Math.cos(yaw + around) * r]; };
  const hat = { 2: 'boné', 8: 'gorro', 10: 'palha' }[look.acc], cap = !!hat;
  const style = look.hair;
  const back = cos < -0.3;
  const HB = 10;

  const facial = style === 7 ? '#3a2a24' : shade(hair, 0.9);

  // Volume atrás da cabeça
  // O barbão passa do queixo
  if (look.face === 10 && cos > -0.2) add(HB + 1.9, () => { const [bx, by] = on(0, -0.9); for (let y = 0; y <= 5; y++) for (let x = -Math.round(6 - y); x <= 6 - y; x++) R.set(bx + x, by + y, R.tone(facial, (x + y * 2 + 30) % 3 ? 0 : -0.5)); });
  const behind = (f, draw) => add(-cos * f > 0 ? HB + 3 : HB - 3, draw);
  if ([3, 9, 13, 14].includes(style)) {
    const bob = style === 9, wavy = style === 13;
    // Atrás, a cortina inteira; de frente, ela passa por trás dos ombros e sobram duas mechas
    const curtain = (bx, w, from, to) => { for (let y = from; y <= to; y++) { const h = (wavy && y > -2 ? Math.sin(y * 0.9) * 1.1 : 0) + w * (y < -2 ? Math.sqrt(Math.max(0.1, 1 - ((y + 2) / 9) ** 2)) : y > to - 3 ? 1 - (y - to + 3) * 0.09 : 1); for (let x = -Math.round(h); x <= Math.round(h); x++) R.set(bx + x, hy + y, R.tone(hair, -x / h * 0.8 + ((x + 40) % 4 === 0 ? 0.35 : 0))); } };
    add(back ? HB + 3 : -3, () => curtain(cx - sin * (back ? 2.5 : 3), back ? 9.2 : (bob ? 10.2 : 9.4) - Math.abs(sin) * 1.6, -8, bob ? 8 : 18));
    if (!back) for (const s of [1, -1]) { const [lx, , d] = on(s * -Math.PI * 0.56, 0, 0.95); if (d > -0.5) add(HB + (d > 0 ? 1.8 : -1), () => curtain(lx, (bob ? 2.8 : 2.4) + Math.abs(sin) * 1.4, -3, bob ? 7 : 14)); }
  }
  if (style === 8) behind(1, () => { const [bx, by] = on(Math.PI, 0.35, 1.05); R.limb([bx, by], [bx - sin * 3 + wave * 1.2, by + 13], 3.4, 1.8, hair); R.rect(bx - 2, by - 1, 4, 2, '#ef476f'); });
  if (style === 10) for (const s of [1, -1]) { const [bx, by, d] = on(s * -Math.PI * 0.6, -0.2, 1); add(HB + (d > -0.2 ? 1.8 : back ? 3 : -3), () => { for (let i = 0; i < 6; i++) R.ellipse(bx + s * -cos * 0.8 + wave * 0.15 * i, by + 1 + i * 2.7, 2.7 - i * 0.18, 2, i % 2 ? shade(hair, 0.86) : hair); R.rect(bx - 1 + wave * 0.9, by + 16, 3, 2, '#ffc93c'); }); }
  if (style === 15) for (const k of back ? [-3, -2, -1, 0, 1, 2, 3] : [-3, -2, 2, 3]) add(back ? HB + 3 : HB - 3, () => { const x0 = cx + k * 3 - sin * 2; for (let y = -4; y <= 13 - Math.abs(k); y++) R.rect(x0 - 1 + Math.round(wave * 0.06 * (y + 4)), hy + y, 2, 1, (y + k + 20) % 3 ? hair : shade(hair, 0.68)); R.rect(x0 - 1 + Math.round(wave), hy + 12 - Math.abs(k), 2, 1, '#ffc93c'); });
  if (style === 12 && !cap) for (const s of [1, -1]) { const [bx, by, d] = on(s * -Math.PI * 0.5, 0.78, 1.12); add(HB + (d > 0.05 ? 2.6 : back && d > -0.4 ? 3 : -1), () => { R.ellipse(bx, by - 2, 4.6, 4.4, hair); R.rect(bx - 1, by - 3, 2, 1, shade(hair, 1.3)); }); }
  if (style === 16 && !cap) add(back ? HB + 3 : HB + 2.3, () => { const [bx, by] = on(Math.PI, 0.95, 1.08); R.limb([bx, by - 1], [bx - sin * 2, by - 5], 2.2, 3, hair); R.rect(bx - 2, by - 1, 4, 2, '#ef476f'); });
  if (style === 2 && !cap) add(back ? HB + 3 : HB - 2, () => { const [bx, by] = on(Math.PI, 0.86, 1.12); R.ellipse(bx, by - 2, 5, 4.6, hair); });
  if (style === 4) add(HB - 1, () => { for (const [ax, ay, r] of [[0, -4, 13], [-8, -1, 7], [8, -1, 7], [-5, -10, 7], [5, -10, 7]]) R.ellipse(cx + ax - sin * 2, hy + ay, r, r * 0.92, hair); fluff(R, cx - sin * 2, hy - 4, 13, hair); });
  if (style === 5) add(HB - 1, () => { for (let i = 0; i < 11; i++) { const a = Math.PI * (0.95 + (i / 10) * 1.1) ; R.ellipse(cx - sin * 1.5 + Math.cos(a) * 10, hy - 1 + Math.sin(a) * 9.5, 4, 4, hair); } for (const s of [-1, 1]) for (const y of [2, 7]) R.ellipse(cx + s * 9.4 - sin * 1.5, hy + y, 3.4, 3.6, hair); });

  // Cabeça, orelhas e cabelo colado ao crânio
  for (const s of [1, -1]) { const [ex, ey, d] = on(s * -Math.PI / 2, -0.12); if (d > -0.35 && ![3, 4, 5, 9, 13, 14].includes(style)) add(HB + (d > 0.2 ? 1.5 : -0.5), () => { R.ellipse(ex, ey, 1.8, 2.6, shade(skin, 0.88), { flat: true }); }); }
  add(HB, () => {
    for (let y = -Math.ceil(ry); y <= ry; y++) for (let x = -Math.ceil(rx); x <= rx; x++) {
      const ny = y / ry;
      // Queixo mais fino que a testa
      const width = ny > 0.15 ? 1 - 0.3 * ((ny - 0.15) / 0.85) ** 2 : 1;
      const nx = x / (rx * width);
      if (nx * nx + ny * ny > 1.02) continue;
      const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, nx * nx + ny * ny)));
      const f = nz * cos + nx * sin, u = -ny;
      const light = -(nx * 0.62 + ny * 0.62);
      // Linha do cabelo: alta na testa, desce nas laterais e na nuca
      const line = f > 0.45 ? 0.46 : f > -0.15 ? 0.46 - ((0.45 - f) / 0.6) * 0.5 : -0.04 - Math.min(1, (-0.15 - f) / 0.5) * 0.5;
      const cut = { 0: 0, 1: 0.04, 2: 0.02, 3: -0.08, 4: 0.02, 5: -0.04, 8: 0, 9: -0.1, 10: 0, 11: 0.02, 12: 0, 13: -0.06, 14: -0.2, 15: 0, 16: 0.02, 17: 0.02 }[style];
      const covered = cut !== undefined && u > line + cut + (style === 0 && f > 0.4 ? (((x + 20) % 5) - 2) * 0.03 : 0);
      const across = nx * cos - nz * sin;
      if (covered && style === 11 && u < 0.5 && f < 0.5) R.set(cx + x, hy + y, mixHex(skin, hair, 0.3 + Math.max(0, u) * 0.8));
      else if (beard(look.face, u, f, across)) R.set(cx + x, hy + y, look.face === 2 ? mixHex(skin, facial, 0.3) : R.tone(facial, light * 0.6, 0.6));
      else if (covered) { const strand = style === 5 || style === 4 ? ((x * 3 + y * 5 + 90) % 7 === 0 ? -0.6 : 0) : ((x + Math.floor(y / 3) + 60) % 5 === 0 ? 0.32 : 0); R.set(cx + x, hy + y, R.tone(hair, light + strand)); }
      else if (style === 6 && u > line - 0.05) R.set(cx + x, hy + y, mixHex(skin, hair, 0.22));
      else R.set(cx + x, hy + y, R.tone(skin, light * 0.86, 0.7));
    }
  });
  add(HB + 2, () => face(R, on, { skin, mood, blink, look, hair }), false);
  if (style === 1 && !cap) add(HB + 2.4, () => { for (const [a, u, r] of [[-0.75, 0.72, 3], [-0.35, 0.78, 4], [0.1, 0.84, 4.6], [0.5, 0.78, 3.6], [0.1, 1, 5]]) { const [x, y] = on(a, u, 1.06); R.ellipse(x + sin * 0.5, y - 1.4, r, 3.2, hair); } });
  if (style === 11 && !cap) add(HB + 2.2, () => { for (let x = -7; x <= 7; x++) for (let y = -13; y <= -7; y++) if (Math.abs(x) + Math.max(0, -11 - y) * 1.5 <= 7.5) R.set(cx + x - sin, hy + y, R.tone(hair, -x / 9 - (y + 10) / 8 + ((x * 3 + y * 5 + 90) % 4 === 0 ? -0.4 : 0))); });
  if (style === 6 && !cap) add(HB + 2.4, () => { for (let i = 0; i <= 10; i++) { const a = 0.62 + (i / 10) * 1.9; const f = Math.cos(a), u = Math.sin(a); const x = cx + f * sin * rx, y = hy - u * ry; if (f * cos + u * 0.9 < -0.1 && cos > 0) continue; R.ellipse(x, y - 3, 2.6, 4.2 - Math.abs(i - 5) * 0.2, hair); } });
  if (style === 17 && !cap) add(HB + 2.4, () => { for (let i = -3; i <= 3; i++) { const bx = cx + i * 2.9 - sin; R.limb([bx, hy - 9 + Math.abs(i) * 0.9], [bx + i * 0.9 + sin * 2, hy - 16 + Math.abs(i) * 1.5], 2.4, 0.8, i % 2 ? shade(hair, 1.12) : hair); } });
  if (style === 7) add(HB + 2.4, () => { R.rect(cx - 4, hy - 8, 3, 1, shade(skin, 1.45)); R.set(cx - 5, hy - 7, shade(skin, 1.45)); }, false);

  // Acessórios
  if (hat === 'gorro') add(HB + 4, () => {
    for (let y = -14; y <= -4; y++) { const h = 10.8 * Math.sqrt(Math.max(0, 1 - ((y + 4) / 11) ** 2)); for (let x = -Math.round(h); x <= Math.round(h); x++) R.set(cx + x, hy + y, R.tone(y > -8 ? '#fff1d6' : '#ef476f', (y > -8 && (x + 40) % 3 === 0 ? -0.6 : 0) - (x / 11) * 0.7)); }
    R.ellipse(cx, hy - 16, 2.8, 2.6, '#fff1d6');
  });
  if (hat === 'palha') add(HB + 4, () => {
    const [bx, by] = [cx + sin * 1.5, hy - 5 + cos * 1.5]; R.ellipse(bx, by, 15, 4, '#e0b25a'); R.ellipse(bx, by - 0.6, 13, 2.6, '#f2cd7c');
    for (let y = -15; y <= -6; y++) { const h = y < -13 ? 6.5 : 8.6; for (let x = -Math.round(h); x <= Math.round(h); x++) R.set(cx + x, hy + y, y > -9 ? '#9c3347' : R.tone('#f2cd7c', -(x / 9) * 0.8 + ((x + y * 2 + 60) % 4 === 0 ? -0.4 : 0))); }
  });
  if ([7, 9].includes(look.acc)) add(HB + 3.3, () => { const band = look.acc === 9, c = band ? '#ef476f' : '#ffc93c', grow = style === 4 ? 1.3 : 1.07; for (let i = 0; i <= 60; i++) { const a = (i / 60) * TAU, [x, y, d] = band ? on(a, 0.42, grow) : [cx - Math.cos(a) * cos * rx * grow + sin * 1.5, hy - Math.max(0, Math.sin(a)) * ry * grow + (Math.sin(a) < 0 ? 99 : 0), 1]; if (d > -0.1 && y < hy + 6) R.rect(x - 1, y - 1, 2, band ? 3 : 2, band && i % 5 === 0 ? '#fff8e7' : c); } if (band && cos < 0.3) { const [x, y] = on(Math.PI, 0.42, grow); R.limb([x, y], [x - 3 - wave, y + 6], 1.6, 1, c); } });
  if (look.acc === 11) add(HB + 4, () => { const [bx, by, d] = on(0.95, 0.5, 1.1); if (d < -0.4) return; for (const [a, b] of [[0, -2], [2, 0], [0, 2], [-2, 0]]) R.ellipse(bx + a, by + b, 1.7, 1.7, '#ff8fb8'); R.rect(bx - 1, by - 1, 2, 2, '#ffc93c'); });
  if (hat === 'boné') add(HB + 4, () => {
    for (let y = -13; y <= -3; y++) { const h = 10.6 * Math.sqrt(Math.max(0, 1 - ((y + 3) / 10.5) ** 2)); for (let x = -Math.round(h); x <= Math.round(h); x++) R.set(cx + x, hy + y, R.tone('#3a86ff', -(x / 11) * 0.8 - (y + 6) / 12)); }
    if (cos > -0.5) { const [bx, by] = [cx + sin * 8, hy - 3 + cos * 2.5]; R.ellipse(bx, by, 6.5 + Math.abs(cos) * 2.4, 2.2, '#2459b3'); }
    if (cos > 0.2) { const [lx, ly] = [cx + sin * 6, hy - 8]; R.rect(lx - 2, ly, 4, 3, '#fff8e7'); }
    if (cos < -0.5) R.rect(cx - 2, hy - 4, 4, 2, skin);
  });
  if (look.acc === 3) {
    add(HB + 3.4, () => { for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI; const r = Math.cos(a), u = Math.sin(a); const grow = style === 4 ? 1.35 : 1.1; const x = cx - r * cos * rx * 1.06, y = hy - u * ry * grow; R.rect(x - 1, y, 2, 2, '#38304f'); } });
    for (const s of [1, -1]) { const [ex, ey, d] = on(s * -Math.PI / 2, -0.12, 1.08); if (d > -0.5) add(HB + (d > -0.05 ? 3.6 : -0.4), () => { R.ellipse(ex, ey, 2 + Math.abs(sin) * 1.6, 4, '#ef476f'); }); }
  }
  if (look.acc === 6) add(HB + 4, () => { const [bx, by, d] = on(0.62, 0.8, 1.1); if (d < -0.6) return; const c = '#ff5d8f'; R.ellipse(bx - 3, by, 3, 2.6, c); R.ellipse(bx + 3, by, 3, 2.6, c); R.rect(bx - 1, by - 1, 2, 3, shade(c, 0.7)); });
  if (look.acc === 4) for (const s of [1, -1]) { const [ex, ey, d] = on(s * -Math.PI / 2, -0.42, 1.02); if (d > -0.3) add(HB + 3.6, () => { R.rect(ex - 1, ey, 2, 3, '#ffc93c'); R.set(ex - 1, ey, '#fff1b8'); }, false); }
}

/** Onde nasce o pelo do rosto. u: altura (-1 é o queixo), f: quanto olha para a frente, across: distância do meio do rosto. */
function beard(kind, u, f, across) {
  if (!((kind >= 1 && kind <= 4) || kind === 10) || f < 0) return false;
  const side = Math.abs(across);
  const lips = side < 0.3 && u < -0.5 && u > -0.72;
  const stache = side < 0.36 && u <= -0.4 && u >= -0.5;
  if (kind === 3) return stache;
  if (kind === 4) return side < 0.3 && u < -0.72;
  if (kind === 10) return !lips && (stache || u < -0.34 || (side > 0.55 && u < 0.1));
  return !lips && (stache || u < -0.5 || (side > 0.62 && u < 0));
}

function fluff(R, cx, cy, r, hair) { for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; if (Math.sin(a) > 0.55) continue; R.ellipse(cx + Math.cos(a) * (r + 1), cy + Math.sin(a) * r * 0.95, 2.4, 2.4, hair); } }

function face(R, on, { skin, mood, blink, look, hair }) {
  const eyes = [-0.42, 0.42].map((a) => on(a, -0.1)).map(([x, y, d]) => ({ x: Math.round(x), y: Math.round(y), d }));
  const [mx, my, md] = on(0, -0.58);
  const [nx, ny, nd] = on(0, -0.28);
  const brow = look.hair === 7 ? shade(skin, 0.5) : shade(hair, 0.75);
  const seen = eyes.filter((e) => e.d > 0.2);
  const dark = shade(skin, 0.72);
  const look2 = Math.sign(Math.round((nx - (eyes[0].x + eyes[1].x) / 2) * 2));
  const half = ['cansado', 'sono'].includes(mood);
  const glasses = look.acc === 5;
  const lashes = [6, 7, 12].includes(look.face), lips = [5, 7, 12].includes(look.face), iris = look.eyes ? LOOKS.eyes[look.eyes] : null;
  eyes.forEach((e, i) => {
    if (e.d <= 0.2) return;
    const narrow = e.d < 0.62;
    const w = narrow ? 2 : 4, x = e.x - (narrow ? 1 + look2 : 2), y = e.y - 1;
    if (!glasses) {
      if (blink || mood === 'sono') R.rect(x, y + 1, w, 1, INK);
      else {
        R.rect(x, y, w, half ? 2 : 4, '#ffffff');
        if (half) R.rect(x, y - 1, w, 1, dark);
        const px = narrow ? x + (look2 > 0 ? 1 : 0) : x + 1 + (look2 > 0 ? 1 : look2 < 0 ? -1 : 0);
        R.rect(px, y, narrow ? 1 : 2, half ? 2 : 4, INK);
        if (iris && !half) R.rect(px, y + 1, narrow ? 1 : 2, 2, iris);
        if (!half) R.set(px, y, narrow ? INK : '#8f86b8');
        // Coração no lugar da pupila, e brilho extra em quem acordou para vencer
        if (mood === 'apaixonado' && !narrow) { R.rect(x, y, 4, 4, '#ffffff'); R.rect(x, y, 4, 2, '#ef476f'); R.rect(x + 1, y + 2, 2, 1, '#ef476f'); R.set(x + 1, y, '#ff8fb8'); }
        if (mood === 'motivado' && !narrow) R.rect(px, y, 2, 1, '#ffc93c');
      }
      if (lashes) { const out = i ? x + w : x - 1; R.rect(x, y - (half || mood === 'sono' ? 0 : 1), w, 1, INK); R.set(out, y - 1, INK); R.set(out, y, INK); }
      if (half || mood === 'doente') R.rect(x, y + (half ? 2 : 4), w, 1, shade(skin, 0.7));
    }
    // Sobrancelhas: é nelas que a emoção aparece primeiro
    const by = y - 3, inner = i ? 0 : w - 1, outer = i ? w - 1 : 0;
    const slope = ['estressado', 'motivado'].includes(mood) ? 1 : ['triste', 'doente', 'fome'].includes(mood) ? -1 : 0;
    for (let k = 0; k < w; k++) { const t = Math.abs(k - outer) / Math.max(1, Math.abs(inner - outer)); R.rect(x + k, by + (slope > 0 ? Math.round(t) : slope < 0 ? 1 - Math.round(t) : ['feliz', 'apaixonado'].includes(mood) || (mood === 'confuso' && i) ? -1 : mood === 'confuso' ? 1 : 0), 1, 1, brow); }
  });
  if (!seen.length) return;
  // De perfil, o nariz aparece no contorno
  if (Math.abs(nd) < 0.3) R.rect(look2 > 0 ? nx : nx - 1, ny - 1, 2, 3, skin);
  else if (nd > 0.1) R.rect(nx - (nd > 0.8 ? 1 : 0), ny, nd > 0.8 ? 2 : 1, 1, dark);
  if (md > 0.15) {
    // Em pele escura, a boca ganha um tom de vinho para não sumir
    const INK = lips ? (look.skin > 3 ? '#ff5d8f' : '#c2255c') : look.skin > 3 ? '#e08a94' : '#1b1033';
    const w = md > 0.6 ? 1 : 0, x = Math.round(mx), y = Math.round(my);
    if (mood === 'feliz') { R.rect(x - 2 - w, y - 1, 4 + w * 2, 1, INK); R.rect(x - 1 - w, y, 2 + w * 2, 1, '#ffffff'); R.rect(x - 1, y + 1, 2 + w, 1, '#c43a5b'); }
    else if (mood === 'motivado') { R.rect(x - 2 - w, y - 1, 4 + w * 2, 2, INK); R.rect(x - 1 - w, y - 1, 2 + w * 2, 1, '#ffffff'); }
    else if (mood === 'apaixonado') { R.rect(x - 1 - w, y, 2 + w * 2, 1, INK); R.set(x - 2 - w, y - 1, INK); R.set(x + 1 + w, y - 1, INK); }
    else if (mood === 'confuso') { R.rect(x - 1 - w, y, 2, 1, INK); R.rect(x + 1 - w, y - 1, 1 + w, 1, INK); }
    else if (mood === 'triste' || mood === 'doente') { R.rect(x - 1 - w, y, 2 + w * 2, 1, INK); R.set(x - 2 - w, y + 1, INK); R.set(x + 1 + w, y + 1, INK); }
    else if (mood === 'estressado') { R.rect(x - 2 - w, y - 1, 4 + w * 2, 3, INK); for (let k = -1 - w; k < 1 + w; k++) R.set(x + k, y, k % 2 ? '#ffffff' : '#cfc3ea'); }
    else if (mood === 'fome') { for (let k = -2 - w; k < 2 + w; k++) R.set(x + k, y + (Math.abs(k) % 2), INK); }
    else if (mood === 'sono') R.rect(x - 1, y - 1, 2, 2, '#7a2f45');
    else if (mood === 'cansado') R.rect(x - 1 - w, y, 2 + w, 1, INK);
    else { R.rect(x - 1 - w, y, 2 + w * 2, 1, INK); R.set(x + 1 + w, y - 1, INK); }
    if (lips && ['normal', 'apaixonado', 'cansado'].includes(mood)) R.rect(x - w, y + 1, 1 + w, 1, INK);
  }
  if ([8, 12].includes(look.face)) for (const a of [-0.75, -0.55, 0.55, 0.75]) { const [fx, fy, d] = on(a, Math.abs(a) > 0.6 ? -0.3 : -0.38); if (d > 0.3) R.set(fx, fy, shade(skin, 0.7)); }
  if (look.face === 11) { const [x, y, d] = on(0.5, -0.55); if (d > 0.3) R.set(x, y, shade(skin, 0.4)); }
  for (const s of [-1, 1]) {
    const [bx, by, d] = on(s * 0.78, -0.42);
    if (d > 0.35 && look.face === 9) R.rect(bx - 2, by, 4, 2, mixHex(skin, '#ff5d7a', 0.55));
    if (d > 0.35 && ['feliz', 'normal', 'apaixonado', 'motivado'].includes(mood)) R.rect(bx - 1, by, 2, mood === 'apaixonado' ? 2 : 1, mixHex(skin, '#ff5d7a', mood === 'normal' ? 0.25 : 0.5));
    if (d > 0.35 && mood === 'triste' && s < 0) { R.rect(bx, by - 3, 1, 3, '#7fd1ff'); }
  }
  if ([1, 12].includes(look.acc) || glasses) {
    const c = glasses ? '#1b1033' : look.acc === 12 ? '#ef476f' : '#5b3a9e';
    const ys = eyes[0].y - 2;
    for (const e of seen) {
      const w = e.d < 0.62 ? 4 : 6, x = e.x - w / 2;
      if (glasses) { R.rect(x, ys, w, 5, c); R.rect(x + 1, ys + 1, Math.min(2, w - 2), 1, '#5ed0fa'); }
      else { R.rect(x, ys, w, 1, c); R.rect(x, ys + 5, w, 1, c); R.rect(x - (w === 6 ? 0 : 0), ys, 1, 6, c); R.rect(x + w - 1, ys, 1, 6, c); }
    }
    if (seen.length === 2) { const a = Math.min(seen[0].x, seen[1].x), b = Math.max(seen[0].x, seen[1].x); R.rect(a + 2, ys + 1, Math.max(1, b - a - 4), 1, c); }
  }
}

function drawProp(R, prop, hand, [x, y], { cos }) {
  if (!prop) return;
  const r = (c, a, b, w, h) => R.rect(x + a, y + b, w, h, c);
  if (prop === 'halteres') { r('#8a94b8', -5, 0, 10, 2); r('#38304f', -7, -2, 3, 6); r('#38304f', 4, -2, 3, 6); r('#6c6485', -7, -2, 1, 6); }
  if (prop === 'sacolas') { const c = hand ? '#ffc93c' : '#ef476f'; r('#fff8e7', -2, 0, 1, 3); r('#fff8e7', 2, 0, 1, 3); r(c, -5, 3, 10, 11); r(shade(c, 0.75), 3, 3, 2, 11); r('#fff8e7', -2, 7, 4, 3); }
  if (prop === 'livro' && hand === 1) { const c = '#ef476f'; const [cx2] = [0]; if (cos >= 0) { r(c, -2 + cx2, -5, 12, 9); r(shade(c, 0.75), 3, -5, 2, 9); } else { r(c, -2, -5, 12, 9); r('#fff8e7', -1, -4, 5, 6); r('#fff8e7', 5, -4, 4, 6); } }
  if (prop === 'cesta' && hand === 1) { r('#b9b3cc', -6, 0, 1, 4); r('#b9b3cc', 5, 0, 1, 4); r('#ef476f', -8, 4, 16, 8); r('#b52f52', -8, 7, 16, 1); r('#b52f52', -8, 10, 16, 1); r('#2ec27e', -5, 1, 4, 3); r('#ffc93c', 0, 1, 4, 3); }
  if (hand) return;
  if (prop === 'celular') { r(INK, -2, -6, 5, 8); r('#5ed0fa', -1, -5, 3, 5); }
  if (prop === 'colher') { r('#c98d5a', 0, -7, 2, 9); r('#e0b27a', -1, 2, 4, 3); }
  if (prop === 'lapis') { r('#ffc93c', 0, -5, 1, 5); r(INK, 0, 0, 1, 1); }
  if (prop === 'copo') { r('#ffe27a', -2, -5, 5, 6); r('#ffffff', -2, -6, 5, 1); r('#e0a92f', 2, -5, 1, 6); }
}
