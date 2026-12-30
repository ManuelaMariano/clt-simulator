/** Os 12 cenários: chão, paredes, móveis clicáveis, moradores e luz do dia. */
import { Iso, VIEW, drawDog, drawPerson, project, shade } from './art.js';
import { hasBoss } from './calendar.js';
import { personOf, say } from './people.js';

const N = VIEW.size;
const WALL = 62;
const NIGHT_WINDOW = ['#8fd3ff', '#ffb36b', '#1d1747'];

// ---------- Peças reutilizáveis
const P = {
  floor(g, [a, b], checker = true) { for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) g.top(i, j, 0, 1, 1, checker ? ((i + j) % 2 ? a : b) : i % 2 ? a : b); },
  walls(g, l, r) {
    g.faceY(0, 0, N, 0, WALL, r); g.faceX(0, 0, N, 0, WALL, l);
    g.faceY(0, 0, N, 0, 5, shade(r, 0.7)); g.faceX(0, 0, N, 0, 5, shade(l, 0.7));
    g.faceY(0, 0, N, WALL - 3, WALL, shade(r, 1.2)); g.faceX(0, 0, N, WALL - 3, WALL, shade(l, 1.2));
  },
  windowY(g, x0, x1, s) { const sky = NIGHT_WINDOW[s.period]; g.faceY(0, x0 - 0.15, x1 + 0.15, 24, 53, '#fff8e7'); g.faceY(0, x0, x1, 26, 51, sky); if (s.period === 2) { g.faceY(0, x0 + 0.4, x0 + 0.55, 44, 46, '#fff'); g.faceY(0, x1 - 0.8, x1 - 0.65, 38, 40, '#ffe9a8'); } else g.faceY(0, x0 + 0.3, x0 + 1.1, 40, 44, 'rgba(255,255,255,.75)'); g.faceY(0, x0, x1, 26, 32, s.period === 2 ? '#120d33' : '#4aa56a'); g.faceY(0, (x0 + x1) / 2 - 0.06, (x0 + x1) / 2 + 0.06, 26, 51, '#fff8e7'); },
  frame(g, y0, y1, z0, z1, c, c2) { g.faceX(0, y0, y1, z0, z1, '#fff8e7'); g.faceX(0, y0 + 0.12, y1 - 0.12, z0 + 2, z1 - 2, c); g.faceX(0, y0 + 0.4, y1 - 0.4, z0 + 5, z0 + 10, c2); },
  rug(g, x, y, w, d, a, b) { g.top(x, y, 0, w, d, a); g.top(x + 0.35, y + 0.35, 0, w - 0.7, d - 0.7, b); g.top(x + 0.7, y + 0.7, 0, w - 1.4, d - 1.4, a); },
  table(g, x, y, w, d, h, c) { for (const [a, b] of [[0, 0], [w - 0.25, 0], [0, d - 0.25], [w - 0.25, d - 0.25]]) g.box(x + a, y + b, 0, 0.25, 0.25, h - 3, shade(c, 0.7)); g.box(x, y, h - 3, w, d, 3, c); },
  chair(g, x, y, c) { g.box(x + 0.1, y + 0.1, 0, 0.8, 0.8, 9, shade(c, 0.75)); g.box(x, y, 9, 1, 1, 2, c); g.box(x, y, 11, 1, 0.22, 13, c); },
  plant(g, x, y, big = 1) { g.box(x, y, 0, 0.7, 0.7, 7, '#c8693a'); const [px, py] = project(x + 0.35, y + 0.35, 7); const { ctx } = g; for (const [a, b, w, h, c] of [[-2, -10, 4, 10, '#18794e'], [-7, -14, 6, 6, '#2ec27e'], [1, -16, 6, 7, '#2ec27e'], [-4, -20, 6, 7, '#37d98f'], [3, -9, 5, 5, '#18794e']]) { ctx.fillStyle = c; ctx.fillRect(px + a * big, py + b * big, w * big, h * big); } },
  computer(g, x, y, z, t, on = '#5ed0fa') { g.box(x + 0.45, y + 0.3, z, 0.5, 0.4, 3, '#444a5e'); g.box(x, y + 0.2, z + 3, 1.4, 0.25, 12, '#2b2f3f'); g.faceY(y + 0.46, x + 0.12, x + 1.28, z + 5, z + 13, on); g.faceY(y + 0.46, x + 0.25, x + 0.6 + (Math.floor(t / 400) % 3) * 0.2, z + 10, z + 11, '#fff'); g.faceY(y + 0.46, x + 0.25, x + 1.1, z + 7, z + 8, '#ffffffaa'); g.top(x + 0.1, y + 0.8, z, 1.2, 0.45, '#d8d3ea'); },
  shelf(g, x, y, w, d, h, c, goods) { g.box(x, y, 0, w, d, h, c); const cols = Math.round(w * 2.4); for (let r = 0; r < Math.floor(h / 13); r++) { g.faceY(y + d + 0.01, x + 0.12, x + w - 0.12, 3 + r * 13, 12 + r * 13, shade(c, 0.45)); for (let i = 0; i < cols; i++) { const a = x + 0.18 + (i * (w - 0.36)) / cols; g.faceY(y + d + 0.02, a, a + (w - 0.36) / cols - 0.08, 3 + r * 13, 9 + r * 13 + ((i * 7 + r) % 3), goods[(i + r * 2) % goods.length]); } } },
  lamp(g, x, y, s) { g.box(x + 0.2, y + 0.2, 0, 0.5, 0.5, 2, '#6c6485'); g.box(x + 0.38, y + 0.38, 2, 0.14, 0.14, 26, '#6c6485'); g.box(x, y, 27, 0.9, 0.9, 9, s.period === 2 ? '#ffe9a8' : '#ffc93c'); },
  tree(g, x, y) { const { ctx } = g; const [a, b] = project(x, y); ctx.fillStyle = 'rgba(20,8,40,.25)'; ctx.fillRect(a - 14, b - 2, 28, 5); ctx.fillStyle = '#6b4226'; ctx.fillRect(a - 3, b - 24, 6, 25); ctx.fillStyle = '#4e2f1a'; ctx.fillRect(a + 1, b - 24, 2, 25); for (const [dx, dy, w, h, c] of [[-18, -48, 36, 22, '#18794e'], [-14, -58, 28, 14, '#219a62'], [-10, -54, 16, 10, '#2ec27e'], [-15, -42, 9, 6, '#2ec27e'], [6, -50, 8, 5, '#37d98f'], [2, -36, 12, 6, '#12603d']]) { ctx.fillStyle = c; ctx.fillRect(a + dx, b + dy, w, h); } for (const [dx, dy] of [[-9, -45], [5, -41], [9, -55], [-3, -56]]) { ctx.fillStyle = '#ffc93c'; ctx.fillRect(a + dx, b + dy, 2, 2); } },
};

/** Fundo de rua para cenários externos: céu, casas coladas no morro, prédios e fios. */
export function drawSkyline(ctx, period, t, width = 320, base = 128, offset = 0) {
  const sky = [['#7cc9ff', '#bfe8ff', '#fff1c9'], ['#ff8f5a', '#ffb36b', '#ffd98f'], ['#130d38', '#251a5e', '#3d2a86']][period];
  sky.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(0, (base / 3) * i, width, base / 3 + 1); });
  if (period === 2) { ctx.fillStyle = '#fff8e7'; for (let i = 0; i < 40; i++) if ((Math.floor(t / 700) + i) % 9) ctx.fillRect((i * 83) % width, (i * 37) % (base * 0.55), 1, 1); for (const [mx, my, mw] of [[4, 0, 6], [2, 1, 6], [1, 2, 5], [0, 4, 5], [0, 6, 5], [0, 8, 5], [1, 10, 6], [2, 11, 10], [4, 12, 6]]) ctx.fillRect(width - 54 + mx, 13 + my, mw, 2); }
  else { ctx.fillStyle = period ? '#fff1c9' : '#ffe27a'; ctx.fillRect(width - 58, period ? 50 : 16, 20, 16); ctx.fillRect(width - 56, period ? 48 : 14, 16, 20); ctx.fillStyle = 'rgba(255,255,255,.8)'; for (let i = 0; i < 3; i++) { const x = ((i * 130 + t / 90) % (width + 60)) - 40; ctx.fillRect(x, 18 + i * 13, 30, 6); ctx.fillRect(x + 6, 14 + i * 13, 16, 5); } }
  // Prédios ao longe
  const dim = [1, 0.85, 0.45][period];
  for (let i = -1; i < width / 26 + 1; i++) { const h = 34 + ((i * 53 + 200) % 38); const x = i * 26 - (offset * 0.3) % 26; ctx.fillStyle = shade('#8f9ccf', dim); ctx.fillRect(x, base - h, 23, h); ctx.fillStyle = period === 2 ? '#ffd76b' : shade('#c9d2f2', dim); for (let a = 0; a < 3; a++) for (let b = 0; b < h / 9 - 1; b++) if ((a * 5 + b * 3 + i * 7 + 70) % 4) ctx.fillRect(x + 4 + a * 6, base - h + 5 + b * 9, 3, 4); }
  // Casinhas coloridas
  const colors = ['#ef6f6c', '#ffc93c', '#5fc9a0', '#6fa8ff', '#c58bf2', '#ff9f5a'];
  for (let i = -1; i < width / 30 + 2; i++) { const k = (i + Math.floor(offset / 30) + 600); const x = i * 30 - (offset % 30); const h = 22 + (k * 17) % 16; const c = shade(colors[k % 6], dim); ctx.fillStyle = c; ctx.fillRect(x, base - h, 30, h); ctx.fillStyle = shade(c, 0.75); ctx.fillRect(x + 27, base - h, 3, h); ctx.fillStyle = shade('#b5562f', dim); ctx.fillRect(x - 1, base - h - 3, 32, 4); ctx.fillStyle = period === 2 ? '#ffd76b' : shade('#38406b', 1); ctx.fillRect(x + 5, base - h + 7, 7, 7); ctx.fillStyle = shade('#6b4226', dim); ctx.fillRect(x + 17, base - 14, 7, 14); if (k % 3 === 0) { ctx.fillStyle = shade('#3a86ff', dim); ctx.fillRect(x + 8, base - h - 11, 12, 8); } }
}

const person = (look, x, y, o = {}) => ({ look, x, y, ...o });
const obj = (name, x, y, w, d, h, draw, acts = []) => ({ name, x, y, w, d, h, draw, acts });
const seat = (npc, x, y, o) => ({ npc, x, y, ...o });
const has = (s, id) => s.items.includes(id);

export const PLACES = {
  quarto: { name: 'Quarto', icon: 'home', home: true, spawn: [6, 7], floor: ['#c98d5a', '#b97d4d'], walls: ['#7a4fc0', '#8d62d6'],
    back: (g, s) => { P.windowY(g, 5.4, 8.2, s); if (has(s, 'poster')) P.frame(g, 5.6, 7.4, 26, 52, '#ef476f', '#ffc93c'); if (has(s, 'luzes')) for (let i = 0; i < 20; i++) { g.faceY(0, i / 2, i / 2 + 0.2, 55, 57, ['#ff5d8f', '#ffc93c', '#5ed0fa'][(i + Math.floor(performance.now() / 500)) % 3]); g.faceX(0, i / 2, i / 2 + 0.2, 55, 57, ['#5ed0fa', '#ff5d8f', '#ffc93c'][(i + Math.floor(performance.now() / 500)) % 3]); } if (has(s, 'ar')) { g.faceY(0, 1.4, 3.8, 48, 57, '#f4f6ff'); g.faceY(0, 1.6, 3.6, 49, 51, '#aab4d4'); } P.rug(g, 4.6, 4.6, 4, 3.6, '#ffc93c', '#ff8a3d'); },
    objects: [
      obj('Cama', 0.4, 0.5, 3, 4.6, 16, (g, s) => { const good = has(s, 'cama'); const c = good ? '#3a86ff' : '#2ec27e'; g.box(0.4, 0.5, 0, 3, 4.6, 7, good ? '#6b4226' : '#a06a3f'); g.box(0.5, 0.7, 7, 2.8, 4.3, 5, '#fff8e7'); g.box(0.5, 2, 9, 2.8, 3, 5, c); g.top(0.9, 2.4, 14, 0.8, 0.8, shade(c, 1.3)); g.top(2, 3.6, 14, 0.8, 0.8, shade(c, 1.3)); g.box(0.8, 0.8, 12, 2.2, 1, 3, '#ffffff'); if (good) g.box(0.4, 0.3, 0, 3, 0.3, 24, '#6b4226'); }, ['dormir', 'cochilar']),
      obj('Escrivaninha', 5.2, 0.4, 3, 1.5, 32, (g, s, t) => { P.table(g, 5.2, 0.4, 3, 1.5, 17, '#a06a3f'); if (has(s, 'computador')) P.computer(g, 5.6, 0.4, 17, t); else { g.box(5.6, 0.7, 17, 1.1, 0.8, 2, '#444a5e'); g.box(5.6, 0.6, 19, 1.1, 0.15, 8, '#444a5e'); g.faceY(0.76, 5.7, 6.6, 20, 26, '#7fd1ff'); } g.box(7.3, 0.6, 17, 0.6, 0.9, 3, '#ef476f'); g.box(7.3, 0.6, 20, 0.6, 0.9, 2, '#3a86ff'); P.chair(g, 6.2, 2.1, '#5b3a9e'); }, ['trabalhar', 'projeto', 'estudar', 'freelance']),
      obj('Guarda-roupa', 0.3, 6.4, 1.5, 2.6, 46, (g, s) => { g.box(0.3, 6.4, 0, 1.5, 2.6, 46, '#8a5a2b'); g.faceX(1.81, 6.6, 7.6, 4, 42, '#a87238'); g.faceX(1.81, 7.8, 8.8, 4, 42, '#a87238'); g.faceX(1.83, 7.35, 7.5, 20, 25, '#ffc93c'); g.faceX(1.83, 7.9, 8.05, 20, 25, '#ffc93c'); if (has(s, 'roupas')) { g.faceX(1.84, 6.8, 7.4, 16, 38, '#e8ecf5'); g.faceX(1.85, 7.05, 7.15, 20, 36, '#ef476f'); } }),
    ] },
  cozinha: { name: 'Cozinha', icon: 'food', home: true, spawn: [6, 6], floor: ['#f4efe1', '#5fb8a8'], walls: ['#f2b84b', '#ffd06b'],
    back: (g, s) => { g.faceY(0, 0, N, 20, 34, '#fff8e7'); for (let i = 0; i < 20; i++) g.faceY(0, i / 2, i / 2 + 0.06, 20, 34, '#d9cfb5'); P.windowY(g, 6.6, 8.8, s); g.box(2.6, 0, 40, 3.4, 0.9, 14, '#8d62d6'); g.faceY(0.91, 4.25, 4.35, 41, 53, '#5b3a9e'); },
    objects: [
      obj('Geladeira', 0.3, 0.3, 1.8, 1.6, 50, (g, s) => { const n = has(s, 'geladeira'); const c = n ? '#cfd6e6' : '#f4f1e6'; g.box(0.3, 0.3, 0, 1.8, 1.6, n ? 50 : 42, c); g.faceY(1.91, 0.4, 2, n ? 32 : 28, n ? 33 : 29, shade(c, 0.6)); g.faceY(1.92, 0.5, 0.65, 14, 26, '#6c6485'); g.faceY(1.92, 1, 1.25, 34, 38, '#ef476f'); g.faceY(1.92, 1.4, 1.7, 33, 36, '#ffc93c'); }, ['delivery']),
      obj('Fogão e pia', 2.4, 0.3, 6.4, 1.6, 30, (g, s, t) => { g.box(2.4, 0.3, 0, 2, 1.6, 20, '#e8ecf5'); g.faceY(1.91, 2.6, 4.2, 3, 14, '#38406b'); for (const [a, b] of [[2.6, 0.5], [3.5, 0.5], [2.6, 1.2], [3.5, 1.2]]) g.top(a, b, 20.5, 0.6, 0.45, '#38406b'); g.box(2.65, 1.05, 20, 0.7, 0.6, 5, '#ef476f'); const [px, py] = project(3, 1.3, 27); g.ctx.fillStyle = 'rgba(255,255,255,.55)'; const k = Math.floor(t / 260) % 5; g.ctx.fillRect(px - 1, py - k * 2, 2, 3); g.ctx.fillRect(px + 2, py - 4 - k * 2, 2, 2); g.box(4.4, 0.3, 0, 4.4, 1.6, 20, '#8d62d6'); g.box(4.4, 0.3, 20, 4.4, 1.6, 2, '#e8ecf5'); g.top(5, 0.6, 22, 1.4, 0.9, '#aab4d4'); g.box(5.6, 0.45, 22, 0.15, 0.15, 7, '#6c6485'); for (const x of [5.5, 7]) g.faceY(1.92, x, x + 0.1, 4, 18, '#5b3a9e'); if (has(s, 'airfryer')) { g.box(7.4, 0.6, 22, 1, 0.9, 11, '#2b2f3f'); g.faceY(1.51, 7.6, 8.2, 24, 28, '#ff8a3d'); } }, ['cozinhar', 'faxina']),
      obj('Mesa', 3.4, 5.2, 2.6, 2.2, 20, (g) => { P.chair(g, 4.1, 4, '#ef476f'); P.table(g, 3.4, 5.2, 2.6, 2.2, 15, '#c98d5a'); g.top(3.4, 5.2, 15.2, 2.6, 2.2, '#ef6f6c'); for (let i = 0; i < 3; i++) g.top(3.6 + i * 0.85, 5.2, 15.3, 0.3, 2.2, '#fff8e7'); g.box(4.3, 5.9, 15, 0.5, 0.5, 7, '#6b4226'); g.box(5.2, 6.4, 15, 0.4, 0.4, 3, '#fff'); }, ['jantar_mae', 'cozinhar']),
    ], people: [seat('mae', 7.4, 6.4, { when: (s) => s.housing === 'pais' })] },
  sala: { name: 'Sala', icon: 'happiness', home: true, spawn: [6.6, 6.6], floor: ['#a9794c', '#9b6c41'], walls: ['#2f9e8f', '#3bb8a7'],
    back: (g, s) => { P.windowY(g, 1, 3.4, s); P.frame(g, 2.2, 4, 28, 50, '#ffc93c', '#2ec27e'); P.frame(g, 4.8, 6, 32, 48, '#5ed0fa', '#3a86ff'); if (has(s, 'viagem')) { P.frame(g, 6.6, 8.6, 26, 50, '#5ed0fa', '#ffc93c'); } P.rug(g, 3.2, 3.4, 4.4, 3.4, '#ef476f', '#ffc93c'); },
    objects: [
      obj('TV', 4.6, 0.3, 4, 1.2, 40, (g, s, t) => { g.box(4.6, 0.3, 0, 4, 1.2, 11, '#6b4226'); g.box(5, 0.5, 11, 3.2, 0.25, 24, '#1b1033'); const c = ['#5ed0fa', '#ff8a3d', '#9b5de5', '#2ec27e'][Math.floor(t / 900) % 4]; g.faceY(0.76, 5.15, 8.05, 13, 33, c); g.faceY(0.77, 5.5 + (Math.floor(t / 300) % 4) * 0.4, 6.2 + (Math.floor(t / 300) % 4) * 0.4, 15, 24, '#fff8e7'); if (has(s, 'videogame')) { g.box(7.4, 0.8, 11, 0.9, 0.6, 3, '#fff'); g.faceY(1.41, 7.6, 7.75, 12, 13, '#2ec27e'); } }, ['serie', 'videogame']),
      obj('Sofá', 3.2, 6.8, 4.2, 1.8, 20, (g) => { g.box(3.2, 6.8, 0, 4.2, 1.8, 10, '#5b3a9e'); g.box(3.2, 6.8, 10, 0.6, 1.8, 6, '#6f48bd'); g.box(6.8, 6.8, 10, 0.6, 1.8, 6, '#6f48bd'); g.box(3.2, 8.3, 0, 4.2, 0.5, 20, '#6f48bd'); g.box(4, 7, 10, 1.3, 1.2, 2, '#8d62d6'); g.box(5.4, 7, 10, 1.3, 1.2, 2, '#8d62d6'); }, ['nada', 'chamar_amigos']),
      obj('Cantinho verde', 0.4, 0.6, 1, 1, 30, (g, s) => { if (has(s, 'planta')) P.plant(g, 0.5, 0.8, 1.3); else g.box(0.5, 0.8, 0, 0.8, 0.8, 4, '#c8693a'); }),
      obj('Ventilador', 0.4, 7.4, 1, 1, 36, (g, s, t) => { if (!has(s, 'ventilador')) return P.lamp(g, 0.5, 7.6, s); g.box(0.6, 7.6, 0, 0.7, 0.7, 2, '#38406b'); g.box(0.88, 7.88, 2, 0.14, 0.14, 22, '#38406b'); const [a, b] = project(0.95, 7.95, 30); g.ctx.fillStyle = '#38406b'; g.ctx.fillRect(a - 8, b - 8, 16, 16); g.ctx.fillStyle = '#5ed0fa'; const k = Math.floor(t / 70) % 2; if (k) { g.ctx.fillRect(a - 6, b - 2, 12, 4); } else g.ctx.fillRect(a - 2, b - 6, 4, 12); }),
    ], people: [seat('rafa', 1.8, 4.6, { when: (s) => s.housing === 'dividir' })] },
  escritorio: { name: 'Escritório', icon: 'work', spawn: [6.4, 7], floor: ['#7f8bb0', '#76819f'], walls: ['#dfe4f3', '#eef1fa'],
    back: (g, s) => { P.windowY(g, 0.6, 3.6, s); P.windowY(g, 4.4, 7.4, s); P.frame(g, 1.4, 4.6, 26, 50, '#fff8e7', '#ef476f'); g.faceX(0.01, 1.8, 2.6, 38, 45, '#2ec27e'); g.faceX(0.01, 2.9, 4, 38, 45, '#ffc93c'); g.faceX(0.02, 6, 7, 38, 48, '#fff'); g.faceX(0.03, 6.45, 6.55, 42, 47, '#1b1033'); },
    objects: [
      obj('Sua mesa', 4.4, 3.4, 3, 1.5, 32, (g, s, t) => { P.table(g, 4.4, 3.4, 3, 1.5, 17, '#d8b48a'); P.computer(g, 4.7, 3.4, 17, t, '#9b5de5'); g.box(6.6, 3.8, 17, 0.4, 0.4, 5, '#ef476f'); g.box(6.4, 3.5, 17, 0.8, 0.25, 2, '#fff'); P.chair(g, 5.2, 5.2, '#3a86ff'); }, ['trabalhar', 'hora_extra', 'cobrir_folga', 'atender', 'abrir', 'curriculo', 'divulgar']),
      obj('Estoque', 0.3, 0.4, 3.4, 1.1, 42, (g) => P.shelf(g, 0.3, 0.4, 3.4, 1.1, 42, '#8a94b8', ['#d8a566', '#c98d5a', '#ef6f6c', '#e0b27a']), ['repor']),
      obj('Café da firma', 8.2, 0.4, 1.4, 1.2, 34, (g, s, t) => { g.box(8.2, 0.4, 0, 1.4, 1.2, 16, '#8a5a2b'); g.box(8.5, 0.6, 16, 0.8, 0.7, 13, '#2b2f3f'); g.faceY(1.31, 8.7, 9.1, 18, 23, '#6b4226'); if (Math.floor(t / 500) % 2) g.faceY(1.32, 8.6, 8.7, 26, 27, '#ef476f'); }),
      obj('Mesa do chefe', 1, 6.2, 1.4, 2.4, 28, (g) => { g.box(1, 6.2, 0, 1.4, 2.4, 17, '#6b4226'); g.box(1.3, 7.2, 17, 0.5, 0.8, 9, '#2b2f3f'); g.faceX(1.81, 7.3, 7.9, 19, 25, '#5ed0fa'); }),
    ], people: [seat('duda', 8, 4.2, { when: hasBoss }), seat('chefe', 0.7, 5.8, { flip: true, when: hasBoss }), person({ skin: 4, hair: 0, hairColor: 5, outfit: 6, acc: 2 }, 8, 4.2, { when: (s) => !hasBoss(s) })], when: (s) => s.period < 2 },
  faculdade: { name: 'Faculdade', icon: 'faculdade', spawn: [7.6, 7.6], floor: ['#c9b79a', '#bfab8c'], walls: ['#c25a4a', '#d56a58'],
    back: (g, s, t) => { g.faceY(0, 2, 8, 18, 50, '#8a5a2b'); g.faceY(0, 2.2, 7.8, 20, 48, '#1f6b4c'); const w = Math.floor(t / 1200) % 4; for (let i = 0; i <= w; i++) g.faceY(0, 2.7, 4.4 + ((i * 7) % 3), 42 - i * 6, 43 - i * 6, '#eaf7ee'); g.faceY(0, 5.9, 7.2, 27, 28, '#ffc93c'); P.frame(g, 6.6, 8.2, 28, 48, '#5b3a9e', '#ffc93c'); },
    objects: [
      obj('Carteiras', 3, 3.6, 5, 3.6, 20, (g) => { for (const [x, y] of [[3, 3.6], [5, 3.6], [7, 3.6], [3, 5.8], [5, 5.8], [7, 5.8]]) { P.table(g, x, y, 1.1, 0.8, 13, '#e0b27a'); g.top(x + 0.2, y + 0.15, 13.3, 0.5, 0.4, '#fff'); P.chair(g, x + 0.1, y + 0.95, '#3a86ff'); } }, ['aula']),
      obj('Biblioteca', 0.3, 0.6, 1.2, 5, 48, (g) => { g.box(0.3, 0.6, 0, 1.2, 5, 48, '#8a5a2b'); for (let r = 0; r < 3; r++) { g.faceX(1.51, 0.8, 5.4, 3 + r * 15, 15 + r * 15, '#4e2f1a'); for (let i = 0; i < 12; i++) g.faceX(1.52, 0.9 + i * 0.37, 1.18 + i * 0.37, 3 + r * 15, 11 + r * 15 + ((i * 5 + r) % 4), ['#ef476f', '#3a86ff', '#ffc93c', '#2ec27e', '#9b5de5'][(i * 3 + r) % 5]); } }, ['biblioteca']),
    ], people: [seat('kaue', 5.4, 7.9)] },
  academia: { name: 'Academia', icon: 'academia', spawn: [6.6, 7.4], floor: ['#3c3f57', '#34374d'], walls: ['#1fb6c9', '#26cbe0'],
    back: (g, s) => { g.faceY(0, 1, 6, 12, 48, '#dff7fb'); g.faceY(0, 1.3, 1.6, 14, 46, '#fff'); g.faceY(0, 2, 2.2, 14, 46, '#fff'); g.faceX(0, 2, 6, 34, 46, '#1b1033'); g.faceX(0.01, 2.4, 5.6, 38, 42, '#ffc93c'); P.windowY(g, 7, 9, s); },
    objects: [
      obj('Halteres', 0.6, 0.4, 5, 1.1, 22, (g) => { g.box(0.6, 0.4, 0, 5, 1.1, 8, '#6c6485'); for (let i = 0; i < 6; i++) { const c = ['#ef476f', '#ffc93c', '#2ec27e', '#3a86ff', '#9b5de5', '#ff8a3d'][i]; g.box(0.8 + i * 0.8, 0.5, 8, 0.25, 0.8, 7, c); g.box(1.12 + i * 0.8, 0.5, 8, 0.25, 0.8, 7, c); } }, ['treinar']),
      obj('Esteira', 6.4, 2.4, 1.4, 3.2, 30, (g, s, t) => { g.box(6.4, 2.4, 0, 1.4, 3.2, 5, '#2b2f3f'); for (let i = 0; i < 5; i++) g.top(6.55, 2.6 + ((i * 0.6 + t / 400) % 2.9), 5.2, 1.1, 0.12, '#6c6485'); g.box(6.4, 2.4, 5, 0.15, 0.15, 22, '#8a94b8'); g.box(7.65, 2.4, 5, 0.15, 0.15, 22, '#8a94b8'); g.box(6.4, 2.3, 24, 1.4, 0.3, 6, '#1b1033'); g.faceY(2.61, 6.7, 7.5, 25, 29, '#2ec27e'); }, ['treinar']),
      obj('Supino', 2, 4.6, 1.6, 3, 26, (g) => { g.box(2.4, 4.8, 0, 0.8, 2.8, 9, '#ef476f'); g.box(1.9, 4.6, 0, 0.2, 0.2, 22, '#8a94b8'); g.box(3.5, 4.6, 0, 0.2, 0.2, 22, '#8a94b8'); g.box(1.3, 4.65, 21, 3, 0.12, 2, '#d8d3ea'); g.box(1.2, 4.3, 16, 0.3, 0.8, 12, '#1b1033'); g.box(4.1, 4.3, 16, 0.3, 0.8, 12, '#1b1033'); }, ['treinar']),
    ], people: [person({ skin: 4, hair: 7, hairColor: 0, outfit: 1, acc: 0 }, 4.8, 3.2)] },
  supermercado: { name: 'Supermercado', icon: 'cart', spawn: [6.6, 7.8], floor: ['#fdfaf0', '#e9e4d3'], walls: ['#ef6f6c', '#f7837f'],
    back: (g) => { g.faceY(0, 1, 9, 40, 56, '#ffc93c'); g.faceY(0, 1.3, 3.4, 44, 52, '#ef476f'); g.faceY(0, 4, 8.6, 46, 50, '#1b1033'); g.faceX(0, 2, 8, 42, 54, '#fff8e7'); g.faceX(0.01, 2.4, 5, 45, 51, '#2ec27e'); },
    objects: [
      obj('Prateleiras', 1, 0.5, 7, 1.1, 40, (g) => P.shelf(g, 1, 0.5, 7, 1.1, 40, '#aab4d4', ['#ef476f', '#ffc93c', '#2ec27e', '#3a86ff', '#ff8a3d', '#9b5de5']), ['mercado']),
      obj('Feirinha', 1.4, 4, 4.4, 1.6, 20, (g) => { g.box(1.4, 4, 0, 4.4, 1.6, 12, '#a06a3f'); const c = ['#ef476f', '#2ec27e', '#ff8a3d', '#ffc93c']; for (let i = 0; i < 4; i++) { g.box(1.5 + i * 1.08, 4.1, 12, 1, 1.4, 2, '#6b4226'); for (let k = 0; k < 6; k++) g.box(1.6 + i * 1.08 + (k % 3) * 0.28, 4.25 + Math.floor(k / 3) * 0.6, 14, 0.24, 0.45, 3, c[i]); } }, ['mercado']),
      obj('Caixa', 7.2, 3.8, 1.3, 3, 26, (g) => { g.box(7.2, 3.8, 0, 1.3, 3, 14, '#3a86ff'); g.top(7.35, 4.8, 14.3, 1, 1.8, '#1b1033'); g.box(7.5, 4, 14, 0.7, 0.4, 9, '#2b2f3f'); g.faceY(4.41, 7.6, 8.1, 17, 22, '#2ec27e'); }),
    ], people: [person({ skin: 2, hair: 8, hairColor: 1, outfit: 6, acc: 0 }, 9.2, 5.2)] },
  shopping: { name: 'Shopping', icon: 'loja', spawn: [6.2, 7.6], floor: ['#f7eefc', '#e3d2f2'], walls: ['#ffd8e4', '#ffe6ee'],
    back: (g, s, t) => { g.faceY(0, 0.8, 5, 0, 46, '#5b3a9e'); g.faceY(0, 1.1, 4.7, 4, 36, '#c9ecff'); g.faceY(0, 1.1, 4.7, 38, 44, '#ffc93c'); for (const [x, c] of [[1.6, '#ef476f'], [2.8, '#2ec27e'], [3.9, '#ff8a3d']]) { g.faceY(0.01, x, x + 0.7, 14, 28, c); g.faceY(0.01, x + 0.25, x + 0.45, 28, 32, '#d1915d'); } g.faceX(0, 1.4, 6, 0, 48, '#1b1033'); g.faceX(0.01, 1.8, 5.6, 28, 44, ['#ef476f', '#3a86ff'][Math.floor(t / 1500) % 2]); g.faceX(0.02, 2.4, 5, 34, 38, '#fff8e7'); g.faceX(0.02, 2.8, 4.6, 0, 22, '#5b3a9e'); },
    objects: [
      obj('Loja de roupas', 1.2, 0.6, 3.6, 1, 26, (g) => { g.box(1.2, 1.2, 0, 0.12, 0.12, 22, '#6c6485'); g.box(4.6, 1.2, 0, 0.12, 0.12, 22, '#6c6485'); g.box(1.2, 1.2, 21, 3.5, 0.12, 2, '#6c6485'); ['#9b5de5', '#ffc93c', '#2ec27e', '#ef476f', '#3a86ff', '#ff8a3d'].forEach((c, i) => g.box(1.5 + i * 0.52, 1, 8, 0.2, 0.55, 13, c)); }, ['compras']),
      obj('Cinema', 0.5, 6.4, 1.2, 2.2, 26, (g) => { g.box(0.5, 6.4, 0, 1.2, 2.2, 15, '#ef476f'); g.faceX(1.71, 6.6, 8.4, 4, 11, '#ffc93c'); g.box(0.7, 6.8, 15, 0.7, 0.8, 8, '#fff8e7'); g.box(0.7, 6.8, 23, 0.7, 0.8, 3, '#ffe27a'); }, ['cinema']),
      obj('Banco do shopping', 6.4, 3.4, 2.6, 1, 12, (g) => { g.box(6.4, 3.4, 0, 2.6, 1, 8, '#c98d5a'); P.plant(g, 8.4, 1.4, 1.2); P.plant(g, 5.7, 1.4, 1.2); }),
    ], people: [seat('bia', 7.6, 5.2), person({ skin: 0, hair: 3, hairColor: 3, outfit: 4, acc: 5 }, 3.6, 4.4)] },
  barzinho: { name: 'Barzinho', icon: 'food', outdoor: true, spawn: [7.4, 7.6], floor: ['#d9cdb8', '#8f8674'], back: (g, s, t) => { g.faceY(0, 0, 6.6, 0, 58, '#ffc93c'); g.faceY(0, 0, 6.6, 46, 58, '#ef476f'); for (let i = 0; i < 7; i++) g.faceY(0, i, i + 0.5, 40, 46, i % 2 ? '#fff8e7' : '#ef476f'); g.faceY(0.01, 1.4, 5.2, 49, 55, '#fff8e7'); g.faceY(0.02, 1.8, 4.8, 51, 53, '#1b1033'); g.faceY(0.01, 0.6, 6, 14, 38, '#6b4226'); for (let i = 0; i < 12; i++) g.faceY(0.02, 0.9 + i * 0.42, 1.1 + i * 0.42, 28, 36, ['#2ec27e', '#8a5a2b', '#5ed0fa'][i % 3]); },
    objects: [
      obj('Balcão', 0.4, 0.7, 5.8, 1, 18, (g) => { g.box(0.4, 0.7, 0, 5.8, 1, 16, '#8a5a2b'); g.box(0.4, 0.7, 16, 5.8, 1, 2, '#e0b27a'); g.box(4.8, 0.9, 18, 1, 0.6, 9, '#d8e4f5'); g.faceY(1.51, 4.95, 5.65, 20, 25, '#ff8a3d'); }, ['uma_so']),
      obj('Mesa na calçada', 2.8, 4.4, 2, 2, 24, (g) => { P.chair(g, 3.3, 3.2, '#ffc93c'); P.chair(g, 1.7, 4.9, '#ffc93c'); P.table(g, 2.8, 4.4, 2, 2, 15, '#ffc93c'); g.box(3.3, 4.9, 15, 0.35, 0.35, 11, '#8a5a2b'); g.box(3.9, 5.2, 15, 0.3, 0.3, 5, '#ffe27a'); g.box(3.3, 5.7, 15, 0.3, 0.3, 5, '#ffe27a'); g.box(4, 4.6, 15, 0.6, 0.45, 2, '#ff8a3d'); }, ['role']),
    ], people: [seat('rafa', 2.2, 5.8, { sit: true }), seat('bia', 5.6, 4.6)] },
  balada: { name: 'Balada', icon: 'party', spawn: [7, 7.4], floor: ['#3b1e6e', '#2a1452'], walls: ['#1f0f40', '#271350'],
    back: (g, s, t) => { const k = Math.floor(t / 350); const c = ['#ef476f', '#ffc93c', '#2ec27e', '#3a86ff', '#9b5de5', '#5ed0fa']; for (let i = 2; i < 8; i++) for (let j = 2; j < 8; j++) g.top(i, j, 0, 0.94, 0.94, c[(i * 3 + j * 5 + k) % 6]); g.faceY(0, 2, 8, 20, 48, '#0f0726'); for (let i = 0; i < 12; i++) { const h = 6 + ((i * 7 + k * 5) % 20); g.faceY(0.01, 2.3 + i * 0.46, 2.6 + i * 0.46, 22, 22 + h, c[i % 6]); } },
    objects: [
      obj('DJ', 3.6, 0.5, 2.8, 1.2, 40, (g, s, t) => { drawPerson(g.ctx, ...project(5, 0.7, 4), { skin: 3, hair: 6, hairColor: 6, outfit: 7, acc: 3 }, { t: t * 2, mood: 'feliz', shadow: false }); g.box(3.6, 0.9, 0, 2.8, 1, 18, '#5b3a9e'); g.faceY(1.91, 3.8, 6.2, 4, 14, '#ef476f'); g.box(3.9, 1, 18, 0.8, 0.7, 2, '#1b1033'); g.box(5.3, 1, 18, 0.8, 0.7, 2, '#1b1033'); }, ['balada']),
      obj('Caixa de som', 0.6, 0.6, 1.4, 1.2, 38, (g, s, t) => { const b = Math.floor(t / 180) % 2; g.box(0.6, 0.6, 0, 1.4, 1.2, 38, '#1b1033'); g.faceY(1.81, 0.8 - b * 0.05, 1.8 + b * 0.05, 5, 17, '#6c6485'); g.faceY(1.82, 1.1, 1.5, 9, 13, '#ef476f'); g.faceY(1.81, 0.95, 1.65, 22, 31, '#6c6485'); }, ['balada']),
    ], people: [seat('bia', 3.4, 5.2, { dance: true }), person({ skin: 5, hair: 4, hairColor: 7, outfit: 4, acc: 4 }, 6.2, 3.8, { dance: true }), person({ skin: 0, hair: 1, hairColor: 6, outfit: 3, acc: 5 }, 2.6, 3.2, { dance: true })], neon: true },
  ponto: { name: 'Ponto de ônibus', icon: 'bus', outdoor: true, spawn: [5, 5.4], floor: ['#c4bdaf', '#b5ad9e'],
    back: (g, s, t) => { for (let i = 0; i < N; i++) for (let j = 7; j < N; j++) g.top(i, j, 0, 1, 1, '#4a4a5e'); g.top(0, 6.85, 0, N, 0.25, '#efe9da'); for (let i = 0; i < 5; i++) g.top(i * 2 + 0.3, 8.4, 0, 1, 0.2, '#ffc93c'); },
    objects: [
      obj('Abrigo', 2, 0.8, 4.6, 2, 46, (g, s) => { g.box(2, 0.8, 0, 0.2, 0.2, 40, '#3a86ff'); g.box(6.4, 0.8, 0, 0.2, 0.2, 40, '#3a86ff'); g.faceY(0.9, 2.2, 6.4, 10, 38, 'rgba(190,230,255,.55)'); g.box(2.8, 1.2, 0, 3, 0.7, 9, '#a06a3f'); g.box(1.8, 0.6, 40, 5, 2, 3, '#2459b3'); g.faceY(0.92, 2.6, 4, 16, 34, s.period === 2 ? '#ffe9a8' : '#fff8e7'); g.faceY(0.93, 2.8, 3.8, 24, 32, '#ef476f'); }, ['observar', 'visitar_mae']),
      obj('Seu carro', 0.4, 4.6, 3, 1.5, 22, (g, s) => { const c = has(s, 'carro') ? '#ef476f' : null; if (c) { g.box(0.4, 4.6, 3, 3, 1.5, 9, c); g.box(1, 4.7, 12, 1.7, 1.3, 8, shade(c, 0.9)); g.faceY(6.01, 1.1, 1.8, 13, 19, '#bfe8ff'); g.faceY(6.01, 1.9, 2.6, 13, 19, '#bfe8ff'); for (const x of [0.8, 2.5]) g.faceY(6.12, x, x + 0.6, 0, 7, '#1b1033'); g.faceX(3.41, 4.7, 5, 7, 10, '#ffe27a'); } else if (has(s, 'moto')) { g.box(0.8, 5, 4, 1.7, 0.4, 5, '#3a86ff'); g.box(0.9, 5, 9, 0.8, 0.4, 3, '#1b1033'); g.box(2.3, 4.8, 9, 0.12, 0.8, 6, '#b9b3cc'); for (const x of [0.6, 2.2]) g.faceY(5.42, x, x + 0.6, 0, 7, '#1b1033'); } }),
      obj('Placa', 8, 1.6, 0.6, 0.6, 44, (g) => { g.box(8.2, 1.8, 0, 0.15, 0.15, 34, '#6c6485'); g.box(7.8, 1.75, 30, 1, 0.2, 14, '#2459b3'); g.faceY(1.96, 8, 8.6, 34, 40, '#fff8e7'); }),
      obj('Ônibus', 2.5, 7.4, 5, 1.6, 36, (g, s, t) => { const k = (t / 1000) % 16; if (k > 9) return; const x = k < 3 ? 16 - k * 4.2 : k < 6 ? 3.4 : 3.4 - (k - 6) * 5; if (x > 9.9 || x < -4.9) return; const ctx = g.ctx; const a = Math.max(-0.0, x), b = Math.min(N, x + 5); if (b <= a) return; g.box(a, 7.5, 4, b - a, 1.6, 28, '#ffc93c'); g.faceY(9.11, a, b, 8, 12, '#2ec27e'); for (let i = 0; i < 5; i++) { const q = x + 0.3 + i * 0.95; if (q >= a && q + 0.7 <= b) g.faceY(9.12, q, q + 0.7, 17, 28, s.period === 2 ? '#ffe9a8' : '#bfe8ff'); } for (const w of [0.8, 3.7]) { const q = x + w; if (q > a && q + 0.6 < b) { const [px, py] = project(q + 0.3, 9.12, 3); ctx.fillStyle = '#1b1033'; ctx.fillRect(px - 4, py - 4, 8, 8); ctx.fillStyle = '#b9b3cc'; ctx.fillRect(px - 1, py - 1, 3, 3); } } }),
    ], people: [person({ skin: 1, hair: 2, hairColor: 5, outfit: 4, acc: 1 }, 3.4, 3.2), person({ skin: 5, hair: 0, hairColor: 0, outfit: 3, acc: 3 }, 7.2, 3.8)] },
  praca: { name: 'Praça', icon: 'sun', outdoor: true, spawn: [5, 7.4], floor: ['#69c26d', '#5fb563'],
    back: (g, s, t) => { for (let i = 0; i < N; i++) { g.top(i, 4.4, 0, 1, 1.5, i % 2 ? '#e5dcc6' : '#d8ceb5'); g.top(4.4, i, 0, 1.5, 1, i % 2 ? '#d8ceb5' : '#e5dcc6'); } for (let i = 0; i < 18; i++) g.top((i * 3.7) % 4, 6.2 + ((i * 1.3) % 3.4), 0, 0.14, 0.14, ['#ffc93c', '#ff9aa8', '#fff'][i % 3]); },
    objects: [
      obj('Fonte', 4, 4, 2.2, 2.2, 24, (g, s, t) => { g.box(4, 4, 0, 2.2, 2.2, 6, '#b9b3cc'); g.top(4.2, 4.2, 6.2, 1.8, 1.8, '#5ed0fa'); g.box(4.9, 4.9, 6, 0.4, 0.4, 10, '#d8d3ea'); const [x, y] = project(5.1, 5.1, 18); g.ctx.fillStyle = '#e6f8ff'; for (let i = 0; i < 6; i++) { const k = (t / 90 + i * 3) % 12; g.ctx.fillRect(x - 1 + (i - 2.5) * k * 0.35, y - 5 + k * k * 0.13, 2, 2); } }, ['caminhar']),
      obj('Barraca de pastel', 0.5, 0.6, 2.6, 1.8, 40, (g) => { g.box(0.5, 0.6, 0, 2.6, 1.8, 15, '#ef476f'); g.box(0.5, 0.6, 15, 0.12, 0.12, 20, '#fff'); g.box(2.98, 0.6, 15, 0.12, 0.12, 20, '#fff'); for (let i = 0; i < 6; i++) g.box(0.3 + i * 0.5, 0.4, 34 , 0.5, 2.3, 4, i % 2 ? '#fff8e7' : '#ffc93c'); g.box(1, 1.2, 15, 0.8, 0.6, 3, '#ffc93c'); g.faceY(2.41, 0.9, 2.7, 5, 11, '#fff8e7'); }, ['pastel', 'comunitario']),
      obj('Banco {luna:do}', 6.8, 2.2, 2.4, 0.9, 16, (g) => { g.box(6.9, 2.4, 0, 0.2, 0.6, 7, '#6c6485'); g.box(8.9, 2.4, 0, 0.2, 0.6, 7, '#6c6485'); g.box(6.8, 2.2, 7, 2.4, 0.9, 2, '#a06a3f'); g.box(6.8, 2.1, 9, 2.4, 0.15, 9, '#a06a3f'); }, ['luna']),
      obj('Bicicletário', 7.2, 6.8, 2, 1.4, 18, (g, s) => { g.box(7.2, 6.8, 0, 2, 0.1, 6, '#b9b3cc'); if (!has(s, 'bicicleta')) return; const [x, y] = project(8.2, 7.6, 5); const c = g.ctx; c.fillStyle = '#1b1033'; for (const d of [-10, 6]) { c.fillRect(x + d, y - 4, 8, 1); c.fillRect(x + d, y + 3, 8, 1); c.fillRect(x + d - 1, y - 3, 1, 6); c.fillRect(x + d + 8, y - 3, 1, 6); } c.fillStyle = '#ef476f'; c.fillRect(x - 6, y - 7, 14, 2); c.fillRect(x - 6, y - 7, 2, 7); c.fillRect(x + 8, y - 11, 2, 11); c.fillStyle = '#1b1033'; c.fillRect(x - 9, y - 10, 6, 2); c.fillRect(x + 6, y - 12, 6, 2); }),
      obj('Árvore', 1.2, 7.6, 1, 1, 56, (g) => P.tree(g, 1.7, 8.2)),
      obj('Árvore', 8.4, 0.4, 1, 1, 56, (g) => P.tree(g, 8.9, 0.9)),
    ], people: [seat('luna', 8, 3.2, { sit: true, when: (s) => s.period >= 1 })], dog: [3.2, 6.6] },
};

/** O escritório muda de nome conforme a vida profissional. */
export function placeName(state, id) {
  if (id !== 'escritorio') return PLACES[id].name;
  return { empreendedor: 'Seu negócio', autonomo: 'Seu ponto', freelancer: 'Coworking' }[state.job.active ? state.job.kind : ''] ?? (state.job.active ? 'Trabalho' : 'Centro da cidade');
}

/** Desenha um cenário inteiro. `avatar` = { x, y, walking, flip } em coordenadas do cômodo. */
export function drawScene(ctx, placeId, state, data, avatar, t, mood, still = false) {
  const scene = PLACES[placeId];
  const g = new Iso(ctx);
  const time = still ? 900 : t;
  const s = state;
  const view = { ...s, period: Math.min(2, s.period) };
  ctx.fillStyle = scene.outdoor ? ['#3f7d5a', '#7a4a4e', '#1a1036'][view.period] : ['#5a3d8f', '#4a2f7c', '#1a1036'][view.period];
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Base do cômodo
  g.poly([[VIEW.ox - N * 12, VIEW.oy + N * 6], [VIEW.ox, VIEW.oy + N * 12], [VIEW.ox + N * 12, VIEW.oy + N * 6], [VIEW.ox + N * 12, VIEW.oy + N * 6 + 7], [VIEW.ox, VIEW.oy + N * 12 + 7], [VIEW.ox - N * 12, VIEW.oy + N * 6 + 7]], '#120a28');
  if (scene.walls) P.walls(g, ...scene.walls);
  if (scene.outdoor) drawSkyline(ctx, view.period, time, VIEW.w, 118);
  P.floor(g, scene.floor);
  scene.back?.(g, view, time);

  const list = scene.objects.map((o) => ({ depth: o.x + o.w * 0.5 + o.y + o.d * 0.5, draw: () => o.draw(g, view, time) }));
  for (const p of scene.people ?? []) {
    if (scene.when && !scene.when(view)) continue;
    if (p.when && !p.when(view)) continue;
    const look = p.look ?? personOf(s, data, p.npc).look;
    list.push({ depth: p.x + p.y, draw: () => { const [px, py] = project(p.x, p.y, p.dance ? Math.abs(Math.sin(time / 170 + p.x)) * 3 : 0); drawPerson(ctx, px, py, look, { t: time + p.x * 777, flip: p.flip, sit: p.sit, mood: p.dance ? 'feliz' : 'normal' }); } });
  }
  if (scene.dog) list.push({ depth: scene.dog[0] + scene.dog[1], draw: () => drawDog(ctx, ...project(...scene.dog).map((v, i) => v - (i ? 0 : 8)), time) });
  if (avatar) list.push({ depth: avatar.x + avatar.y + 0.01, draw: () => { const [px, py] = project(avatar.x, avatar.y); drawPerson(ctx, px, py, s.look, { t: time, walk: avatar.walking ? 1 : 0, flip: avatar.flip, mood }); } });
  list.sort((a, b) => a.depth - b.depth).forEach((o) => o.draw());

  // Luz: manhã clara, tarde dourada, noite azulada com pontos de luz
  if (scene.neon) { ctx.fillStyle = `rgba(${[[239, 71, 111], [58, 134, 255], [155, 93, 229]][Math.floor(time / 700) % 3]},.13)`; ctx.fillRect(0, 0, VIEW.w, VIEW.h); return; }
  if (view.period === 0) { ctx.fillStyle = 'rgba(255,240,190,.07)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h); }
  if (view.period === 1) { ctx.fillStyle = 'rgba(255,130,50,.15)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h); }
  if (view.period === 2) {
    ctx.fillStyle = scene.outdoor ? 'rgba(20,14,80,.3)' : 'rgba(24,14,84,.3)';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(VIEW.ox, 120, 4, VIEW.ox, 128, 110);
    glow.addColorStop(0, 'rgba(255,190,90,.26)');
    glow.addColorStop(1, 'rgba(255,160,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.globalCompositeOperation = 'source-over';
  }
}

/** Nome do objeto na tela, com os nomes desta partida. */
export const objectName = (state, data, o) => say(state, data, o.name);

/** Retângulo clicável de um objeto, em pixels da tela do jogo. */
export function hotspot(o) {
  const pts = [[o.x, o.y], [o.x + o.w, o.y], [o.x + o.w, o.y + o.d], [o.x, o.y + o.d]].flatMap(([x, y]) => [project(x, y, 0), project(x, y, o.h)]);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

/** Ponto livre na frente de um objeto, para onde o personagem caminha. */
export const standPoint = (o) => [Math.min(N - 0.5, o.x + o.w / 2 + 0.6), Math.min(N - 0.5, o.y + o.d + 0.7)];
