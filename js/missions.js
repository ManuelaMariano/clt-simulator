/**
 * A rotina do dia: só o que já está na sua agenda, como trabalho, aula, prova, conta e combinado. O resto do tempo é livre, sem lista e sem cobrança.
 * Nada aqui inventa castigo: quem cobra a falta, a multa e o furo são as regras de sempre. Aqui só se conta o que aconteceu.
 */
import { absoluteDay, isWorkday, examOn } from './calendar.js';
import { commitmentsOf } from './routine.js';
import { hhmm } from './time.js';
import { applyEffects } from './effects.js';
import { formatMoney } from './economy.js';

export const startMissions = () => ({ items: [], seen: {}, done: 0, missed: 0 });
const today = (s) => absoluteDay(s.month, s.day);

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

/** Monta a rotina do dia. */
export function dailyMissions(state, data) {
  const base = { missed: state.stats.invites.missed };
  return { ...state.missions, items: duties(state, data).map((m) => ({ ...m, kind: 'obrigacao', state: 'aberta', base })) };
}

/** Situação de um item agora: 'aberta', 'feita' ou 'perdida'. */
function verdict(state, data, m, ending) {
  if (m.type === 'trabalho') return state.limits.day.trabalhar && !state.shift ? 'feita' : state.duty.out || ending ? 'perdida' : 'aberta';
  if (m.type === 'prova') { const grade = state.stats.exams[m.ref]; return grade === undefined ? (ending ? 'perdida' : 'aberta') : grade > 0 ? 'feita' : 'perdida'; }
  if (m.type === 'aula') return state.limits.day.aula ? 'feita' : ending || state.minute > m.at + 60 ? 'perdida' : 'aberta';
  if (m.type === 'conta') { const b = state.bills.find((x) => x.id === m.ref); return !b || b.paid ? 'feita' : ending ? (absoluteDay(b.month, b.day) > today(state) ? 'adiada' : 'perdida') : 'aberta'; }
  if (state.invites.plans.some((p) => p.id === m.ref)) return ending ? 'perdida' : 'aberta';
  return state.stats.invites.missed > m.base.missed ? 'perdida' : 'feita';
}

const rewardOf = (m) => (m.type === 'conta' || m.type === 'convite' ? { xp: 1 } : { xp: 2, happiness: 1 });

function settle(state, data, ending) {
  const closed = [];
  for (const m of state.missions.items) {
    if (m.state !== 'aberta') continue;
    const now = verdict(state, data, m, ending);
    if (now === 'aberta') continue;
    m.state = now;
    if (now === 'feita') { state.missions.done += 1; applyEffects(state, data, rewardOf(m), { desc: `Rotina: ${titleOf(state, data, m)}` }); }
    else if (now === 'perdida') state.missions.missed += 1;
    closed.push({ id: m.id, kind: m.kind, state: now, title: titleOf(state, data, m), reward: now === 'feita' ? rewardOf(m) : null });
  }
  return closed;
}
/** Confere a rotina depois de uma ação. Devolve as que acabaram de se resolver. */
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
  return `${data.invites.find((i) => i.id === m.ref).title} às ${hhmm(m.at)}`;
}

const DUTY = {
  trabalho: { text: 'O salário vem daqui. Chegue até 10 minutos depois da hora.', how: 'Toque em Trabalho, nos lugares, ou use o botão abaixo.', fail: 'Faltar desconta o dia e pesa na estabilidade.', category: 'trabalho', go: { place: 'escritorio', act: 'trabalhar' } },
  aula: { text: 'Cada aula melhora a nota da próxima avaliação.', how: 'Vá até a faculdade um pouco antes da hora.', fail: 'Sem falta no trabalho e sem multa. Só a matéria fica para trás.', category: 'estudo', go: { place: 'faculdade', act: 'aula' } },
  prova: { text: 'Chegue com energia acima de 40 e estresse abaixo de 70.', how: 'Esteja livre no horário. O jogo chama você 30 minutos antes.', fail: 'Quem falta fica com zero.', category: 'estudo', go: { place: 'faculdade' } },
  conta: { text: 'Pague até o fim do dia do vencimento.', how: 'No app do banco, toque na conta e em pagar.', fail: 'Atrasar cobra 10% de multa e mais 1% por dia.', category: 'dinheiro', go: { app: 'banco' } },
  convite: { text: 'Você combinou. Esteja livre no horário.', how: 'O jogo chama você quando chegar a hora.', fail: 'Furar chateia quem convidou.', category: 'social', go: { app: 'zap' } },
};

/** A rotina de hoje pronta para a tela. */
export function missionsOf(state, data) {
  return state.missions.items.map((m) => {
    const def = DUTY[m.type], bill = m.type === 'conta' ? billOf(state, m) : null;
    const due = bill ? (absoluteDay(bill.month, bill.day) > today(state) ? 'Vence amanhã' : absoluteDay(bill.month, bill.day) < today(state) ? 'Atrasada' : 'Vence hoje') : m.at !== null ? `Às ${hhmm(m.at)}` : 'Até o fim do dia';
    return { id: m.id, kind: m.kind, type: m.type, state: m.state, at: m.at, title: titleOf(state, data, m), text: def.text, how: def.how, category: def.category, due, go: def.go, reward: rewardOf(m), fail: def.fail };
  });
}
