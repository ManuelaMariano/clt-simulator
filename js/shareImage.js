/** Cartão de resultado em PNG, gerado no próprio aparelho. */
import { VIEW, drawPerson } from './art.js';
import { drawScene } from './scenes.js';
import { formatMoney } from './economy.js';
import { jobTitle } from './career.js';

function wrap(ctx, text, width) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) { const next = line ? `${line} ${word}` : word; if (ctx.measureText(next).width > width && line) { lines.push(line); line = word; } else line = next; }
  return [...lines, line];
}

export async function resultImage(state, data, r) {
  await document.fonts?.ready;
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#1b1033'; ctx.fillRect(0, 0, 1080, 1350);
  ctx.fillStyle = '#ffc93c'; ctx.fillRect(0, 0, 1080, 16);
  const room = document.createElement('canvas');
  room.width = VIEW.w; room.height = VIEW.h;
  drawScene(room.getContext('2d'), r.victory ? 'praca' : 'quarto', { ...state, period: r.victory ? 0 : 2 }, data, null, 900, 'normal', true);
  ctx.drawImage(room, 0, 150, 1080, 722);
  const person = document.createElement('canvas');
  person.width = 28; person.height = 44;
  drawPerson(person.getContext('2d'), 14, 40, state.look, { t: 900, mood: r.victory ? 'feliz' : 'triste' });
  ctx.drawImage(person, 400, 450, 280, 440);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffc93c'; ctx.font = '400 110px "Jersey 15", monospace'; ctx.fillText('CLT SIMULATOR', 540, 110);
  ctx.fillStyle = '#2a1a4e'; ctx.fillRect(60, 850, 960, 420);
  ctx.fillStyle = r.victory ? '#2ec27e' : '#ef476f'; ctx.fillRect(60, 850, 960, 10);
  ctx.fillStyle = '#fff8e7'; ctx.font = '400 72px "Jersey 15", monospace';
  const title = wrap(ctx, r.title, 880);
  title.forEach((l, i) => ctx.fillText(l, 540, 930 + i * 60));
  let y = 930 + title.length * 60;
  ctx.font = '30px "Atkinson Hyperlegible", sans-serif'; ctx.fillStyle = '#cfc3ea';
  ctx.fillText(`${state.name} · ${jobTitle(state, data)} · mês ${state.month}`, 540, y);
  y += 70;
  [[formatMoney(r.netCents), 'saldo final, já com as dívidas'], [String(r.roles), r.roles === 1 ? 'rolê' : 'rolês'], [String(r.workedDays), 'dias de trabalho'], r.score ? [r.score.rank, `nota, com ${r.score.total} pontos`] : [String(state.unlocked.length), 'conquistas']].forEach(([big, small], i) => {
    const x = [250, 510, 700, 900][i];
    ctx.fillStyle = '#ffc93c'; ctx.font = `400 ${i ? 72 : 56}px "Jersey 15", monospace`; ctx.fillText(big, x, y + 30);
    ctx.fillStyle = '#cfc3ea'; ctx.font = '22px "Atkinson Hyperlegible", sans-serif'; wrap(ctx, small, 210).forEach((l, k) => ctx.fillText(l, x, y + 66 + k * 26));
  });
  ctx.fillStyle = '#cfc3ea'; ctx.font = '26px "Atkinson Hyperlegible", sans-serif'; ctx.fillText('Cansado, Liso e Tentando.', 540, 1318);
  return canvas;
}

export async function downloadImage(canvas, name) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('O navegador não conseguiu gerar a imagem.');
  downloadBlob(blob, name);
}
export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
