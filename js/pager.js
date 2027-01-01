/**
 * Páginas no lugar de rolagem. Recebe uma caixa de altura fixa, mede o que cabe e divide o conteúdo em telas com "anterior" e "próxima".
 * Nada é cortado: se a caixa for baixa demais para uma tela útil, ela volta a rolar.
 */
import { el } from './dom.js';

const NAV = 44, MIN = 96;
/** Altura útil de uma caixa, sem a borda interna. */
const inner = (box) => { const c = getComputedStyle(box); return box.clientHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom); };

/**
 * Lista o que pode mudar de página, em ordem. Um bloco maior que a página (um extrato, uma lista) é aberto e os itens dele entram no lugar.
 * `up` guarda os blocos de fora, que só aparecem nas páginas em que têm algum item.
 */
function units(nodes, room, up = []) {
  return nodes.flatMap((node) => {
    const h = node.getBoundingClientRect().height;
    return h > room && node.children.length > 1 && !node.matches('canvas, svg, button, tr') ? units([...node.children], room, [...up, node]) : [{ node, up }];
  });
}
/** Divide em páginas pela posição de cada item na tela. Um título nunca fica sozinho no fim da página. */
function split(list, room) {
  const rows = [];
  for (const unit of list) {
    const r = unit.node.getBoundingClientRect(), last = rows.at(-1);
    if (!r.height) { if (last) last.units.push(unit); continue; }
    if (last && r.top < last.bottom - 1) { last.units.push(unit); last.bottom = Math.max(last.bottom, r.bottom); } else rows.push({ units: [unit], top: r.top, bottom: r.bottom, head: /^H[1-4]$/.test(unit.node.tagName) });
  }
  const pages = [];
  let page = null;
  rows.forEach((row, i) => {
    const end = row.head && rows[i + 1] ? Math.min(rows[i + 1].bottom, row.bottom + room / 2) : row.bottom;
    if (!page || end - page.top > room) { page = { top: row.top, units: [] }; pages.push(page); }
    page.units.push(...row.units);
  });
  return pages.map((p) => p.units);
}

/**
 * @param box    caixa com altura definida pelo CSS
 * @param pin    seletor do que fica fixo no topo em todas as páginas, como as abas
 * @param store  objeto que lembra a página aberta de cada `key`
 * @param focus  nó que precisa estar à vista, se houver
 */
export function paginate(box, { pin = null, store = {}, key = 'p', focus = null } = {}) {
  box.querySelector(':scope > .pager')?.remove();
  box.classList.remove('paged');
  for (const n of box.querySelectorAll('.off-page')) n.classList.remove('off-page');
  const room = inner(box);
  if (box.scrollHeight <= box.clientHeight + 2 || room < MIN + NAV) return 1;
  box.scrollTop = 0;
  const fixed = pin ? [...box.children].filter((n) => n.matches(pin)) : [], nodes = [...box.children].filter((n) => !fixed.includes(n));
  if (!nodes.length) return 1;
  const used = fixed.length ? fixed.reduce((t, n) => t + n.offsetHeight, 0) + 12 : 0, free = room - NAV - used;
  const pages = split(units(nodes, free), free);
  if (pages.length < 2) return 1;
  box.classList.add('paged');
  const everyone = pages.flat();
  const label = el('span', { 'aria-live': 'polite' });
  const arrow = (d, text, sign) => el('button', { type: 'button', 'aria-label': text, data: { page: d > 0 ? 'next' : 'prev' }, onClick: () => show(now + d) }, sign);
  const prev = arrow(-1, 'Página anterior', '‹'), next = arrow(1, 'Próxima página', '›');
  const at = (node) => pages.findIndex((p) => p.some((u) => u.node === node || u.node.contains(node)));
  const wanted = focus ? at(focus) : -1;
  let now = 0;
  function show(n) {
    now = Math.min(pages.length - 1, Math.max(0, n));
    store[key] = now;
    for (const u of everyone) for (const n of [u.node, ...u.up]) n.classList.add('off-page');
    for (const u of pages[now]) for (const n of [u.node, ...u.up]) n.classList.remove('off-page');
    label.textContent = `${now + 1} de ${pages.length}`;
    prev.disabled = now === 0; next.disabled = now === pages.length - 1;
  }
  box.append(el('nav', { class: 'pager', 'aria-label': 'Páginas' }, prev, label, next));
  show(wanted >= 0 ? wanted : store[key] ?? 0);
  box.pageTo = (node) => { const n = at(node); if (n >= 0 && n !== now) show(n); };
  return pages.length;
}
/** Traz para a tela a página em que um nó está. Devolve se havia uma página a trocar. */
export function reveal(node) { const box = node?.closest('.paged'); box?.pageTo?.(node); return !!box; }
