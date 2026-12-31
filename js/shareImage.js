/** Cartão de resultado em PNG, gerado no próprio aparelho. */
import { VIEW, drawIcon, drawPerson } from './art.js';
import { hiCanvas } from './person.js';
import { drawScene } from './scenes.js';
import { formatMoney } from './economy.js';
import { jobTitle } from './career.js';
import { voice } from './dom.js';

function wrap(ctx, text, width) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) { const next = line ? `${line} ${word}` : word; if (ctx.measureText(next).width > width && line) { lines.push(line); line = word; } else line = next; }
  return [...lines, line];
}

const TEXT = '"Atkinson Hyperlegible", sans-serif', TITLE = '"Jersey 15", monospace';

/** Cartão de 1080 x 1350, o formato de postagem em pé. Nada sai do aparelho. */
export async function resultImage(state, data, r) {
  await document.fonts?.ready;
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const box = (color, x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const write = (text, x, y, font, color, align = 'center') => { ctx.textAlign = align; ctx.font = font; ctx.fillStyle = color; ctx.fillText(voice(text), x, y); };
  box('#1b1033', 0, 0, 1080, 1350);
  box('#ffc93c', 0, 0, 1080, 14);
  write('CLT SIMULATOR', 540, 104, `400 104px ${TITLE}`, '#ffc93c');

  const room = hiCanvas(VIEW.w, VIEW.h);
  drawScene(room.getContext('2d'), r.victory ? 'praca' : 'quarto', { ...state, period: r.victory ? 0 : 2 }, data, null, 900, 'normal', true);
  ctx.drawImage(room, 60, 134, 960, 642);
  const person = hiCanvas(36, 50);
  drawPerson(person.getContext('2d'), 18, 46, state.look, { t: 900, mood: r.victory ? 'feliz' : 'triste', pose: r.victory ? 'comemorar' : null });
  ctx.drawImage(person, 378, 330, 324, 450);

  // Classificação, por cima do canto do cenário
  box('#120a28', 60, 134, 236, 236);
  box('#ffc93c', 60, 134, 224, 224);
  write(r.score.rank, 172, 324, `400 230px ${TITLE}`, '#120a28');
  box('#120a28', 60, 370, 224, 56);
  write(`${r.score.total} de 1.000`, 172, 411, `400 42px ${TITLE}`, '#ffc93c');

  box('#2a1a4e', 60, 776, 960, 492);
  box(r.victory ? '#2ec27e' : '#ef476f', 60, 776, 960, 10);
  ctx.font = `400 68px ${TITLE}`;
  const title = wrap(ctx, voice(r.title), 880);
  title.forEach((l, i) => write(l, 540, 850 + i * 58, `400 68px ${TITLE}`, '#fff8e7'));
  let y = 850 + title.length * 58;
  write(`${r.rankTitle} · ${state.name}, ${jobTitle(state, data)}`, 540, y - 6, `30px ${TEXT}`, '#cfc3ea');
  y += 62;
  const mood = data.moods.find((m) => m.id === r.mood);
  [[formatMoney(r.leftCents), 'sobraram'], [formatMoney(r.debtCents), 'em dívidas e contas'], [`${r.billsPaid}/${r.billsTotal}`, 'contas pagas'], [String(r.workedDays), 'dias de trabalho'], [String(r.roles), r.roles === 1 ? 'rolê' : 'rolês'], [`${r.unlocked.length}`, r.unlocked.length === 1 ? 'conquista' : 'conquistas']].forEach(([big, small], i) => {
    const x = 220 + (i % 3) * 320, top = y + Math.floor(i / 3) * 112;
    write(big, x, top, `400 ${big.length > 11 ? 46 : 58}px ${TITLE}`, '#ffc93c');
    write(small, x, top + 34, `25px ${TEXT}`, '#cfc3ea');
  });
  if (mood) {
    const text = `Emoção do mês: ${mood.name.toLowerCase()}`;
    ctx.font = `400 40px ${TITLE}`;
    const w = ctx.measureText(text).width;
    drawIcon(ctx, `mood_${mood.id}`, Math.round(540 - w / 2 - 40), y + 186, 4);
    write(text, 566, y + 224, `400 40px ${TITLE}`, '#fff8e7');
  }
  write('Cansado, Liso e Tentando.', 540, 1318, `28px ${TEXT}`, '#cfc3ea');
  return canvas;
}

const toBlob = async (canvas) => {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('O navegador não conseguiu gerar a imagem.');
  return blob;
};
export const canShare = () => typeof navigator.share === 'function' && typeof navigator.canShare === 'function';
/** Abre o menu de compartilhar do próprio aparelho. Devolve "ok", "cancelado" ou "sem-suporte". */
export async function shareImage(canvas, name, text) {
  const file = new File([await toBlob(canvas)], name, { type: 'image/png' });
  if (!canShare() || !navigator.canShare({ files: [file] })) return 'sem-suporte';
  try { await navigator.share({ files: [file], text }); return 'ok'; } catch (e) { return e.name === 'AbortError' ? 'cancelado' : 'sem-suporte'; }
}
export const downloadImage = async (canvas, name) => downloadBlob(await toBlob(canvas), name);
export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
