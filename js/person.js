/** Resolução dos personagens: cada pixel do cenário vale 2 x 2 pixels do desenho. */
export const FINE = 2;
export function hiCanvas(w, h, props = {}) {
  const c = document.createElement('canvas');
  c.width = w * FINE; c.height = h * FINE;
  for (const [k, v] of Object.entries(props)) if (k === 'class') c.className = v; else c.setAttribute(k, v);
  c.getContext('2d').scale(FINE, FINE);
  return c;
}
