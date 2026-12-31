/** As duas telas que abrem e fecham o dia: o resumo ao acordar e a retrospectiva antes de dormir. */
import { avatar, el, button, effectChips } from './dom.js';
import { icon } from './art.js';
import { WEEKDAYS, absoluteDay, agendaOf, clockOf, weekdayOf } from './calendar.js';
import { formatMoney } from './economy.js';
import { ATTRIBUTES, ATTR_NAMES, BAD_WHEN_HIGH } from './gameState.js';
import { durationText, hhmm } from './time.js';
import { missionRow } from './hud.js';
import { isKnown } from './people.js';
import { lifeHints } from './today.js';
import { LEVEL_NAMES } from './traits.js';

const two = (n) => String(n).padStart(2, '0');

/** Resumo do dia ao acordar: o que é obrigação, o que é escolha e o que é chance. */
export function dayBrief(ui) {
  const { game, data } = ui, s = game.state;
  const list = game.missions(), [mood] = game.moods(), phase = game.phase();
  const today = absoluteDay(s.month, s.day), hints = lifeHints(s, data).slice(0, 2);
  const bills = s.bills.filter((b) => !b.paid && absoluteDay(b.month, b.day) - today <= 3).sort((a, b) => absoluteDay(a.month, a.day) - absoluteDay(b.month, b.day));
  const news = s.notifications.filter((n) => n.app === 'mapa').map((n) => n.text);
  const when = (b) => { const d = absoluteDay(b.month, b.day) - today; return d < 0 ? 'atrasada' : d === 0 ? 'vence hoje' : d === 1 ? 'vence amanhã' : `vence em ${d} dias`; };
  const block = (kind, title) => { const own = list.filter((m) => m.kind === kind); return own.length ? [el('h3', {}, title), own.map((m) => missionRow(ui, m))] : null; };
  ui.sound.play('day');
  return ui.dialog((close) => [
    el('header', { class: 'day-head' }, el('small', {}, `${phase.name} · acordou às ${hhmm(s.minute)}`), el('h2', {}, clockOf(s).weekday, el('span', {}, s.vida.on ? `${s.day} de ${clockOf(s).month.toLowerCase()}` : `Dia ${two(s.day)}/${data.config.days}`))),
    el('div', { class: 'sum' }, el('div', {}, el('small', {}, 'Saldo'), el('b', { class: s.moneyCents < 0 ? 'neg' : '' }, formatMoney(s.moneyCents))), el('div', {}, el('small', {}, 'Energia'), el('b', { class: s.attrs.energy < 40 ? 'neg' : 'pos' }, String(s.attrs.energy))), el('div', { class: 'sum-mood' }, el('small', {}, 'Humor'), el('b', {}, icon(`mood_${mood.id}`, 22), mood.name))),
    el('div', { class: 'missions' }, block('obrigacao', 'Obrigações'), block('especial', 'Oportunidade especial'), block('opcional', 'Objetivos opcionais')),
    bills.length ? [el('h3', {}, 'Contas chegando'), el('ul', { class: 'plain' }, bills.slice(0, 3).map((b) => el('li', {}, `${b.name}, ${formatMoney(b.cents)}: `, el('b', { class: absoluteDay(b.month, b.day) <= today ? 'neg' : '' }, when(b)))))] : null,
    news.length ? el('p', { class: 'warn light' }, icon('star', 18), news.join(' ')) : null,
    hints.length ? [el('h3', {}, 'Hoje na sua vida'), el('ul', { class: 'plain hints' }, hints.map((h) => el('li', {}, icon(h.ico, 16), ' ', game.say(h.text))))] : null,
    button('Começar o dia', () => close(), { cls: 'primary wide', autofocus: true, ico: 'play', data: { confirm: 'dia' } })], { cls: 'day', dismiss: true });
}

/** Uma frase para o dia, tirada do que mais pesou nele. */
function headline(sum, last) {
  const done = sum.missions?.filter((m) => m.state === 'feita').length ?? 0, lost = sum.missions?.filter((m) => m.state === 'perdida').length ?? 0;
  const { attrs } = sum;
  if (done >= 4 && !lost) return 'Tudo o que dava para fazer, foi feito. Até o universo estranhou.';
  if (lost >= 3) return last ? 'O último dia ganhou de você. O mês inteiro é outra conta.' : 'O dia ganhou de você. Amanhã tem revanche.';
  if (attrs.stress >= 15) return 'Você deitou, mas a cabeça continuou no expediente.';
  if (attrs.happiness >= 8) return 'Um dia bom. Desses que a gente nem fotografa.';
  if (sum.spentCents > sum.incomeCents + 15000) return 'A carteira pediu para ficar em casa amanhã.';
  if (attrs.energy <= -30) return 'Foi muita coisa para uma bateria só.';
  return done ? 'Um passo de cada vez, e alguns boletos no meio.' : 'Um dia comum. Eles também contam.';
}

/** Retrospectiva do dia: dinheiro, atributos, missões, pessoas, decisões e uma pista do que vem. */
export function daySummary(ui, sum) {
  const { game, data } = ui, s = game.state;
  const left = data.config.days - sum.day;
  const missions = sum.missions ?? [], people = (sum.people ?? []).filter((p) => p.amount && isKnown(s, p.id));
  const changes = ATTRIBUTES.filter((k) => sum.attrs[k]);
  const soon = left ? agendaOf(s, data, s.day).filter((a) => !a.paid && !['aula'].includes(a.type)).map((a) => game.say(a.text)) : [];
  const open = game.stories().open;
  ui.sound.play('day');
  return ui.dialog((close) => [
    el('header', { class: 'day-head' }, el('small', {}, left ? `Faltam ${left} ${left === 1 ? 'dia' : 'dias'}` : 'O mês acabou'), el('h2', {}, `Dia ${two(sum.day)} concluído`), el('p', {}, headline(sum, left <= 0))),
    el('div', { class: 'sum' }, el('div', {}, el('small', {}, 'Entrou'), el('b', { class: 'pos' }, formatMoney(sum.incomeCents))), el('div', {}, el('small', {}, 'Saiu'), el('b', { class: 'neg' }, formatMoney(sum.spentCents))), el('div', {}, el('small', {}, 'Saldo'), el('b', {}, formatMoney(sum.balanceCents)))),
    missions.length ? el('ul', { class: 'plain results' }, missions.map((m) => el('li', { class: m.state }, icon(m.state === 'feita' ? 'check' : m.state === 'adiada' ? 'clock' : 'lock', 16), el('span', {}, game.say(m.title)), m.kind === 'obrigacao' && m.state === 'perdida' ? el('small', { class: 'neg' }, 'não cumprida') : null))) : null,
    sum.decisions?.length ? [el('h3', {}, 'O que você decidiu'), el('ul', { class: 'plain' }, sum.decisions.map((d) => el('li', {}, el('strong', {}, `${game.say(d.title)}: `), game.say(d.choice))))] : null,
    people.length ? [el('h3', {}, 'Quem mudou com você'), el('div', { class: 'people-row' }, people.slice(0, 5).map((p) => { const n = game.person(p.id); return el('span', { class: 'person-chip' }, avatar(n.look, 34), el('span', {}, n.name, el('b', { class: p.amount > 0 ? 'pos' : 'neg' }, ` ${p.amount > 0 ? '+' : ''}${p.amount}`))); }))] : null,
    changes.length ? [el('h3', {}, 'Como você acordou'), el('div', { class: 'evo-grid' }, changes.map((k) => { const v = sum.attrs[k], good = BAD_WHEN_HIGH.has(k) ? v < 0 : v > 0; return el('span', { class: good ? 'pos' : 'neg' }, icon(k, 16), `${ATTR_NAMES[k]} ${v > 0 ? '+' : ''}${v}`); }))] : null,
    sum.traits?.length ? [el('h3', {}, 'Seu jeito mudou'), el('ul', { class: 'plain' }, sum.traits.map((t) => el('li', {}, el('strong', {}, data.traits.find((x) => x.id === t.id).name), `: ${t.to > t.from ? LEVEL_NAMES[t.to] : t.to ? 'diminuiu um pouco' : 'ficou para trás'}`)))] : null,
    sum.slept ? el('p', { class: 'muted' }, `Deitou às ${hhmm(sum.bed)} e dormiu ${durationText(sum.slept)}.`) : null,
    sum.notes.length ? el('ul', { class: 'plain notes' }, sum.notes.map((n) => el('li', {}, game.say(n)))) : null,
    left ? el('p', { class: 'teaser' }, icon('star', 18), soon.length ? `${WEEKDAYS[weekdayOf(s.month, s.day)]}: ${soon.slice(0, 3).join(', ')}.` : open.length ? `Amanhã está livre, mas "${open[0].title}" ainda não terminou.` : 'Amanhã está em branco. Por enquanto.') : null,
    button(left ? 'Próximo dia' : 'Ver como foi o mês', () => close(), { cls: 'primary wide', autofocus: true, data: { confirm: 'fim' } })], { cls: 'day', dismiss: true });
}
