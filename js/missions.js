/**
 * Missões do dia: as obrigações que já existem na sua agenda, dois ou três objetivos opcionais e, de vez em quando, uma oportunidade.
 * As obrigações não inventam castigo: quem cobra a falta, a multa e o furo são as regras de sempre. Aqui só se conta o que aconteceu.
 * `state.missions` guarda o que foi sorteado hoje. O andamento sai da partida, e o prêmio é pago uma vez só.
 */
import { absoluteDay, isWorkday, examOn, examsOf } from './calendar.js';
import { commitmentsOf, openAt } from './routine.js';
import { DAY_MINUTES, hhmm } from './time.js';
import { hashSeed, random } from './rng.js';
import { applyEffects, resolveEffects } from './effects.js';
import { meetsConditions } from './events.js';
import { checkActivity } from './activities.js';
import { formatMoney } from './economy.js';
import { isKnown } from './people.js';

export const startMissions = () => ({ items: [], seen: {}, done: 0, missed: 0 });
const today = (s) => absoluteDay(s.month, s.day);

/** Quanto foi gasto hoje sem contar boletos: é o que o jogador controla no dia. */
const loose = (s) => s.stats.spentCents - ['contas', 'moradia', 'juros'].reduce((t, k) => t + (s.stats.byCategory[k] ?? 0), 0);
const applied = (s) => s.market.applications.filter((a) => !a.id.startsWith('convite-')).length;
/** Ponto de partida de cada missão, para medir só o que foi feito depois dela. */
const baseOf = (s) => ({ loose: loose(s), reserve: s.reserveCents, applied: applied(s), missed: s.stats.invites.missed, lates: s.stats.counters.lates ?? 0, gigs: s.life.gigs ?? 0 });

const PRIORITY = { obrigacao: 0, especial: 1, opcional: 2 };
const LATE = 2;
const MAX_DUTIES = 4;

/** Obrigações de hoje, lidas da agenda e das contas. */
function duties(state, data) {
  const list = commitmentsOf(state, data).map((c) => ({ id: `${c.type}:${c.id}`, type: c.type, ref: c.id, at: c.from }));
  if (!list.some((m) => m.type === 'trabalho') && isWorkday(state, data)) list.push({ id: 'trabalho:flex', type: 'trabalho', ref: 'flex', at: null });
  for (const b of state.bills) {
    const gap = absoluteDay(b.month, b.day) - today(state);
    if (!b.paid && gap <= 1 && gap > -LATE) list.push({ id: `conta:${b.id}`, type: 'conta', ref: b.id, at: null });
  }
  // Prova e trabalho na frente da aula, que é a mais leve
  const weight = { prova: 0, trabalho: 1, conta: 2, convite: 3, aula: 4 };
  return list.sort((a, b) => weight[a.type] - weight[b.type]).slice(0, MAX_DUTIES);
}

/** Ainda dá para cumprir hoje? Testa a atividade nas horas livres, com as mesmas regras de quem vai fazer. */
function possible(state, data, def) {
  const { goal } = def;
  if (def.min && state.moneyCents < def.min) return false;
  if (goal.meet && !data.npcs.some((n) => n.meet && n.meet.place !== 'escritorio' && !isKnown(state, n.id))) return false;
  if (!goal.act && !goal.all) return true;
  const busy = commitmentsOf(state, data).filter((c) => !c.light);
  const works = (id) => {
    const act = data.activities.find((a) => a.id === id);
    if (!act) return false;
    for (let minute = Math.max(state.minute, 540); minute + 90 <= Math.min(goal.before ?? DAY_MINUTES, DAY_MINUTES); minute += 60) {
      if (busy.some((c) => minute < c.to + 30 && minute + 90 > c.leave)) continue;
      if (!openAt(data, [act.place].flat()[0], minute)) continue;
      const trial = { ...state, minute, pending: [], shift: null, attrs: { ...state.attrs, energy: Math.max(60, state.attrs.energy) } };
      if (checkActivity(trial, data, act).ok) return true;
    }
    return false;
  };
  return goal.all ? goal.all.every(works) : goal.act.some(works);
}

/** Monta as missões do dia. O sorteio usa a seed e o dia, sem mexer na sorte da partida. */
export function dailyMissions(state, data) {
  const dice = { rng: hashSeed(`${state.seed}:missoes:${today(state)}`) };
  const seen = { ...state.missions.seen };
  const must = duties(state, data);
  const fits = (d) => today(state) - (seen[d.id] ?? -99) >= (d.special ? 8 : 3) && meetsConditions(state, data, d.when)
    && (!d.exam || examsOf(state, data).some(([day]) => day - state.day > 0 && day - state.day <= d.exam)) && possible(state, data, d);
  const draw = (pool, n) => {
    const out = [];
    while (out.length < n && pool.length) {
      let roll = random(dice) * pool.reduce((t, d) => t + d.weight, 0);
      const [d] = pool.splice(Math.max(0, pool.findIndex((x) => (roll -= x.weight) < 0)), 1);
      if (out.some((o) => o.category === d.category)) continue;
      if (fits(d)) out.push(d);
    }
    return out;
  };
  const special = random(dice) < (state.day === 1 ? 0 : 0.35) ? draw(data.missions.filter((d) => d.special), 1) : [];
  const extra = draw(data.missions.filter((d) => !d.special && !special.some((x) => x.goal.act?.some((a) => d.goal.act?.includes(a)))), must.length + special.length >= 4 ? 2 : 3);
  for (const d of [...special, ...extra]) seen[d.id] = today(state);
  const base = baseOf(state);
  return {
    ...state.missions, seen,
    items: [...must.map((m) => ({ ...m, kind: 'obrigacao', state: 'aberta', base })), ...special.map((d) => ({ id: d.id, type: 'modelo', ref: d.id, at: null, kind: 'especial', state: 'aberta', base })), ...extra.map((d) => ({ id: d.id, type: 'modelo', ref: d.id, at: null, kind: 'opcional', state: 'aberta', base }))],
  };
}

/** Quanto do objetivo já foi feito: [feito, total]. */
function progress(state, m, goal) {
  const { day } = state.limits;
  if (goal.act) return [Math.min(1, goal.act.reduce((t, id) => t + (day[id] ?? 0), 0)), 1];
  if (goal.all) return [goal.all.filter((id) => day[id] || (id === 'banho' && day.banho_longo)).length, goal.all.length];
  if (goal.study) return [Math.min(goal.study, day.min_estudo ?? 0), goal.study];
  if (goal.talk) return [Math.min(goal.talk, day.conversas ?? 0), goal.talk];
  if (goal.meet) return [day.conhecer ? 1 : 0, 1];
  if (goal.flag) return [day[goal.flag] ? 1 : 0, 1];
  if (goal.gig) return [Math.min(1, (state.life.gigs ?? 0) - m.base.gigs), 1];
  if (goal.apply) return [Math.max(0, Math.min(1, applied(state) - m.base.applied)), 1];
  if (goal.reserve) return [Math.min(goal.reserve, Math.max(0, state.reserveCents - m.base.reserve)), goal.reserve];
  if (goal.attr) return [state.attrs[goal.attr[0]] <= goal.attr[1] ? 1 : 0, 1];
  if (goal.onTime) return [day.trabalhar && !state.shift && (state.stats.counters.lates ?? 0) === m.base.lates ? 1 : 0, 1];
  return [0, 1];
}
/** Missões que só se resolvem na hora de dormir. */
const atNight = (goal) => goal.bed || goal.spendMax;

/** Situação de uma missão agora: 'aberta', 'feita' ou 'perdida'. */
function verdict(state, data, m, ending) {
  if (m.type === 'trabalho') return state.limits.day.trabalhar && !state.shift ? 'feita' : state.duty.out || ending ? 'perdida' : 'aberta';
  if (m.type === 'prova') { const grade = state.stats.exams[m.ref]; return grade === undefined ? (ending ? 'perdida' : 'aberta') : grade > 0 ? 'feita' : 'perdida'; }
  if (m.type === 'aula') return state.limits.day.aula ? 'feita' : ending || state.minute > m.at + 60 ? 'perdida' : 'aberta';
  if (m.type === 'conta') { const b = state.bills.find((x) => x.id === m.ref); return !b || b.paid ? 'feita' : ending ? (absoluteDay(b.month, b.day) > today(state) ? 'adiada' : 'perdida') : 'aberta'; }
  if (m.type === 'convite') { if (state.invites.plans.some((p) => p.id === m.ref)) return ending ? 'perdida' : 'aberta'; return state.stats.invites.missed > m.base.missed ? 'perdida' : 'feita'; }
  const def = data.missions.find((d) => d.id === m.ref);
  const { goal } = def;
  if (atNight(goal)) { if (goal.spendMax && loose(state) - m.base.loose > goal.spendMax) return 'perdida'; return ending ? (goal.bed && state.minute > goal.bed ? 'perdida' : 'feita') : 'aberta'; }
  const [have, want] = progress(state, m, goal);
  // Conta a hora em que foi feito: quem começou antes do prazo chegou a tempo
  if (have >= want) return 'feita';
  return ending || (goal.before && state.minute >= goal.before) || (goal.onTime && state.duty.out) ? 'perdida' : 'aberta';
}

const rewardOf = (state, data, m) => (m.type === 'modelo' ? resolveEffects(state, data, data.missions.find((d) => d.id === m.ref).reward, []) : m.type === 'conta' || m.type === 'convite' ? { xp: 1 } : { xp: 2, happiness: 1 });

function settle(state, data, ending) {
  const closed = [];
  for (const m of state.missions.items) {
    if (m.state !== 'aberta') continue;
    const now = verdict(state, data, m, ending);
    if (now === 'aberta') continue;
    m.state = now;
    if (now === 'feita') { state.missions.done += 1; applyEffects(state, data, rewardOf(state, data, m), { desc: `Missão: ${titleOf(state, data, m)}` }); }
    else if (now === 'perdida') state.missions.missed += 1;
    closed.push({ id: m.id, kind: m.kind, state: now, title: titleOf(state, data, m), reward: now === 'feita' ? rewardOf(state, data, m) : null });
  }
  return closed;
}
/** Confere as missões depois de uma ação. Devolve as que acabaram de se resolver. */
export const checkMissions = (state, data, sameDay = true) => (state.finished || !sameDay ? [] : settle(state, data, false));
/** Fecha o dia e devolve o placar para a retrospectiva. */
export function closeMissions(state, data) {
  settle(state, data, true);
  return state.missions.items.map((m) => ({ title: titleOf(state, data, m), kind: m.kind, state: m.state }));
}

const billOf = (state, m) => state.bills.find((b) => b.id === m.ref);
function titleOf(state, data, m) {
  if (m.type === 'trabalho') return m.at === null ? 'Fazer a jornada de hoje' : `Trabalhar às ${hhmm(m.at)}`;
  if (m.type === 'aula') return `Ir à aula às ${hhmm(m.at)}`;
  if (m.type === 'prova') return `${examOn(state, data)?.name ?? 'Avaliação'} às ${hhmm(m.at)}`;
  if (m.type === 'conta') { const b = billOf(state, m); return b ? `Pagar ${b.name.toLowerCase()} (${formatMoney(b.cents)})` : 'Pagar conta'; }
  if (m.type === 'convite') { const def = data.invites.find((i) => i.id === m.ref); return `${def.title} às ${hhmm(m.at)}`; }
  return data.missions.find((d) => d.id === m.ref).title;
}

const DUTY = {
  trabalho: { text: 'O salário vem daqui. Chegue até 10 minutos depois da hora.', how: 'Toque na porta e vá ao trabalho, ou use o botão abaixo.', fail: 'Faltar desconta o dia e pesa na estabilidade.', category: 'trabalho', go: { place: 'escritorio', act: 'trabalhar' } },
  aula: { text: 'Cada aula melhora a nota da próxima avaliação.', how: 'Vá até a faculdade um pouco antes da hora.', fail: 'Sem falta no trabalho e sem multa. Só a matéria fica para trás.', category: 'estudo', go: { place: 'faculdade', act: 'aula' } },
  prova: { text: 'Chegue com energia acima de 40 e estresse abaixo de 70.', how: 'Esteja livre no horário. O jogo chama você 30 minutos antes.', fail: 'Quem falta fica com zero.', category: 'estudo', go: { place: 'faculdade' } },
  conta: { text: 'Pague até o fim do dia do vencimento.', how: 'No app do banco, toque na conta e em pagar.', fail: 'Atrasar cobra 10% de multa e mais 1% por dia.', category: 'dinheiro', go: { app: 'banco' } },
  convite: { text: 'Você combinou. Esteja livre no horário.', how: 'O jogo chama você quando chegar a hora.', fail: 'Furar chateia quem convidou.', category: 'social', go: { app: 'zap' } },
};

/** As missões de hoje prontas para a tela. */
export function missionsOf(state, data) {
  return state.missions.items.map((m) => {
    const def = m.type === 'modelo' ? data.missions.find((d) => d.id === m.ref) : DUTY[m.type];
    const bill = m.type === 'conta' ? billOf(state, m) : null;
    const [have, want] = m.type === 'modelo' && !atNight(def.goal) ? progress(state, m, def.goal) : [m.state === 'feita' ? 1 : 0, 1];
    const due = bill ? (absoluteDay(bill.month, bill.day) > today(state) ? 'Vence amanhã' : absoluteDay(bill.month, bill.day) < today(state) ? 'Atrasada' : 'Vence hoje') : m.at !== null ? `Às ${hhmm(m.at)}` : def.goal?.before ? `Até as ${hhmm(def.goal.before)}` : 'Até o fim do dia';
    return {
      id: m.id, kind: m.kind, type: m.type, state: m.state, at: m.at, title: titleOf(state, data, m), text: def.text, how: def.how, category: def.category, due, go: def.go,
      reward: rewardOf(state, data, m), fail: def.fail ?? 'Nada de grave. Só a chance que passa.', have, want: want > 1 ? want : 0, unit: def.goal?.study ? 'min' : def.goal?.reserve ? 'cents' : '', priority: PRIORITY[m.kind],
    };
  }).sort((a, b) => a.priority - b.priority);
}
