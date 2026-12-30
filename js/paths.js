/** Caminhos dentro de um cômodo: desvia de móveis e de gente. Cálculo puro, em quadrados do cômodo. */
const STEP = 0.5;
const SIZE = 10;
const N = SIZE / STEP - 1;
/** Folga do corpo ao redor dos móveis. */
export const BODY = 0.22;

const point = (i, j) => [(i + 1) * STEP, (j + 1) * STEP];
export const blocked = (solids, x, y, pad = BODY) => x < 0.3 || y < 0.3 || x > SIZE - 0.3 || y > SIZE - 0.3 || solids.some((s) => x > s.x - pad && x < s.x + s.w + pad && y > s.y - pad && y < s.y + s.d + pad);

function clear(solids, [x0, y0], [x1, y1]) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.12));
  for (let k = 0; k <= n; k++) if (blocked(solids, x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n)) return false;
  return true;
}

/** Ponto livre mais perto de (x, y). */
export function nearestFree(solids, x, y) {
  if (!blocked(solids, x, y)) return [x, y];
  let best = null, dist = Infinity;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const [a, b] = point(i, j); const d = Math.hypot(a - x, b - y); if (d < dist && !blocked(solids, a, b)) { best = [a, b]; dist = d; } }
  return best ?? [x, y];
}

/** Lista de pontos de (x0, y0) até o ponto livre mais perto do destino. Vazia se não houver como chegar. */
export function findPath(solids, from, to) {
  const goal = nearestFree(solids, ...to);
  const start = nearestFree(solids, ...from);
  const lead = Math.hypot(start[0] - from[0], start[1] - from[1]) > 0.01 ? [start] : [];
  if (clear(solids, start, goal)) return [...lead, goal];
  const cell = ([x, y]) => { let best = null, d0 = Infinity; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const p = point(i, j); const d = Math.hypot(p[0] - x, p[1] - y); if (d < d0 && !blocked(solids, ...p) && clear(solids, [x, y], p)) { d0 = d; best = i * N + j; } } return best; };
  const a = cell(start), b = cell(goal);
  if (a === null || b === null) return [];
  const cost = new Map([[a, 0]]), prev = new Map(), open = new Set([a]);
  const [gx, gy] = point(Math.floor(b / N), b % N);
  const guess = (n) => { const [x, y] = point(Math.floor(n / N), n % N); return Math.hypot(x - gx, y - gy); };
  while (open.size) {
    let n = null, f = Infinity;
    for (const o of open) { const v = cost.get(o) + guess(o); if (v < f) { f = v; n = o; } }
    if (n === b) break;
    open.delete(n);
    const i = Math.floor(n / N), j = n % N;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const ni = i + di, nj = j + dj;
      if ((!di && !dj) || ni < 0 || nj < 0 || ni >= N || nj >= N || !clear(solids, point(i, j), point(ni, nj))) continue;
      const m = ni * N + nj, c = cost.get(n) + Math.hypot(di, dj) * STEP;
      if (c < (cost.get(m) ?? Infinity)) { cost.set(m, c); prev.set(m, n); open.add(m); }
    }
  }
  if (!prev.has(b) && a !== b) return [];
  const cells = [];
  for (let n = b; n !== undefined; n = prev.get(n)) cells.unshift(point(Math.floor(n / N), n % N));
  // Corta as esquinas desnecessárias, para andar em linha reta sempre que der
  const full = [start, ...cells, goal], out = [];
  let at = 0;
  while (at < full.length - 1) { let k = full.length - 1; while (k > at + 1 && !clear(solids, full[at], full[k])) k -= 1; out.push(full[k]); at = k; }
  return [...lead, ...out];
}

/**
 * Ordem de desenho do cômodo. Caixa A vem antes de B quando está inteira atrás dela em um dos eixos.
 * Uma pessoa é um ponto: dentro da caixa (sentada, por exemplo), aparece na frente.
 */
export function drawOrder(items) {
  const behind = (a, b) => {
    const ax = a.x + (a.w ?? 0), ay = a.y + (a.d ?? 0), bx = b.x + (b.w ?? 0), by = b.y + (b.d ?? 0);
    const ab = ax <= b.x || ay <= b.y, ba = bx <= a.x || by <= a.y;
    // Lado a lado na tela: qualquer ordem serve, e obrigar uma criaria ciclos
    if (ab || ba) return ab && !ba;
    return !!a.w && !b.w;
  };
  const left = items.map((it, i) => ({ it, i }));
  const out = [];
  while (left.length) {
    const free = left.filter((a) => !left.some((b) => b !== a && behind(b.it, a.it)));
    const pool = free.length ? free : left;
    pool.sort((a, b) => (a.it.x + (a.it.w ?? 0) / 2 + a.it.y + (a.it.d ?? 0) / 2) - (b.it.x + (b.it.w ?? 0) / 2 + b.it.y + (b.it.d ?? 0) / 2) || a.i - b.i);
    out.push(pool[0].it);
    left.splice(left.indexOf(pool[0]), 1);
  }
  return out;
}
