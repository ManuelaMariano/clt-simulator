/**
 * "Hoje na sua vida": até quatro lembretes que dependem da partida, cada um com o caminho para resolver. Só lê o estado e nunca cobra:
 * o que aparece aqui é oportunidade ou aviso, e ignorar não custa nada.
 */
import { MONTHS, absoluteDay, monthOfYear } from './calendar.js';
import { formatMoney, openBills } from './economy.js';
import { dreamView, dreamsOf } from './dreams.js';
import { heardRumors } from './fame.js';
import { festivalsIn } from './seasons.js';
import { birthdaysToday } from './vida.js';
import { freshNews } from './npcLife.js';
import { isKnown } from './people.js';
import { currentCourse } from './study.js';
import { dealOf } from './wealth.js';
import { tripBlock } from './lifeActions.js';

export const MAX_HINTS = 4;
const near = (n) => (n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`);

export function lifeHints(state, data) {
  const s = state, now = absoluteDay(s.month, s.day), list = [];
  const add = (weight, id, ico, text, go) => list.push({ weight, id, ico, text, go });
  if (!s.vida.on || s.finished) return [];
  for (const a of s.market.applications) if (['entrevista', 'proposta'].includes(a.status)) add(100, 'vaga', 'trampos', `${a.status === 'entrevista' ? 'Entrevista' : 'Proposta'} esperando no TrampoJá. O prazo acaba ${near(Math.max(0, a.until - now))}.`, { app: 'trampos' });
  for (const id of birthdaysToday(s, data)) if (s.npcs[id].lastTalk !== now) add(92, `niver-${id}`, 'star', `{${id}} faz aniversário hoje.`, isKnown(s, id) ? { app: 'zap', view: { npc: id } } : null);
  const rumor = heardRumors(s).find((r) => r.about === 'eu' && r.bad);
  if (rumor && !s.limits.day.boato) add(84, 'boato', 'chat', 'Estão falando de você. Dá para esclarecer antes que cresça.', { app: 'vida', view: { at: 'boatos' } });
  const deal = dealOf(s);
  if (!deal.reason) add(88, 'acordo', 'banco', `O banco aceita juntar o que você deve em ${deal.months} vezes de ${formatMoney(deal.cents)}.`, { app: 'banco', view: 'futuro' });
  if (s.housing !== 'pais' && s.vida.movedMonth !== s.month && openBills(s).filter((b) => b.late).length >= 4) add(90, 'aperto', 'home', 'As contas desta casa estão ganhando de você. Dá para voltar a morar com a família e respirar.', { app: 'vida', view: { at: 'moradia' } });
  if (!s.job.active && !s.market.applications.length) add(80, 'emprego', 'work', 'Você está sem emprego e sem candidatura aberta.', { app: 'trampos' });
  for (const f of festivalsIn(data, s.month)) if (f.on >= s.day && f.on - s.day <= 4) add(60 - (f.on - s.day), `data-${f.id}`, 'calendario', `${f.name}: ${near(f.on - s.day)}.`, { app: 'calendario', view: { day: f.on } });
  for (const d of dreamsOf(s, data)) if (d.percent >= 75) add(70, `sonho-${d.id}`, 'star', `"${d.name}" está em ${d.percent}%. Falta: ${d.steps.find((x) => !x.ok)?.text.toLowerCase() ?? 'pouco'}.`, { app: 'vida', view: { at: 'sonhos' } });
  if (!s.vida.dreams.length && data.dreams.some((d) => !dreamView(s, data, d.id).done)) add(50, 'sonho', 'star', 'Você ainda não escolheu um sonho. Não é obrigatório, mas ajuda a saber para onde ir.', { app: 'vida', view: { at: 'sonhos' } });
  const course = currentCourse(s, data);
  if (course && course.classes - course.done <= 2) add(58, 'curso', 'book', `Faltam ${course.classes - course.done} aula(s) para terminar ${course.name}.`, { place: 'faculdade', act: 'curso' });
  // Alguém próximo com novidade recente que você ainda não comentou
  const fresh = Object.keys(s.npcs).filter((id) => isKnown(s, id) && s.npcs[id].affinity >= 40 && s.npcs[id].lastTalk < now - 2).map((id) => freshNews(s, id)).filter(Boolean);
  if (fresh.length) { const n = fresh.sort((a, b) => b.on - a.on)[0]; add(55, `nov-${n.who}`, 'heart', `{${n.who}} tem novidade. Vale um papo.`, { app: 'zap', view: { npc: n.who } }); }
  const cold = Object.keys(s.npcs).filter((id) => id !== 'chefe' && isKnown(s, id) && s.npcs[id].affinity >= 55 && now - Math.max(0, s.npcs[id].lastTalk) > 12).sort((a, b) => s.npcs[b].affinity - s.npcs[a].affinity)[0];
  if (cold) add(48, `saudade-${cold}`, 'heart', `Faz tempo que você não fala com {${cold}}.`, { app: 'zap', view: { npc: cold } });
  if (data.trips.some((t) => !s.vida.places.includes(t.id) && !tripBlock(s, data, t))) add(46, 'viagem', 'map', 'Você tem folga e dinheiro para uma viagem curta.', { app: 'vida', view: { at: 'viagens' } });
  if (s.day >= 28) add(40, 'mes', 'calendar', `${MONTHS[monthOfYear(s.month) - 1]} está acabando. A retrospectiva vem ${near(30 - s.day)}.`, { app: 'calendario' });
  return list.sort((a, b) => b.weight - a.weight).slice(0, MAX_HINTS);
}
