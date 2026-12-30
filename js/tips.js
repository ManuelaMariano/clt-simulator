/** Dicas de contexto: uma por vez, com intervalo, e só quando a situação pede. Escolher uma dica nunca muda a partida. */
import { absoluteDay, hasBoss } from './calendar.js';
import { availableLimit } from './economy.js';
import { EX, contactsOf } from './people.js';
import { npcActions } from './relationships.js';
import { expectedGrade } from './gameEngine.js';

/** Dias entre uma dica e outra, e dias até a mesma dica poder voltar. */
export const TIP_GAP = 2;
export const TIP_REPEAT = 8;

/**
 * Conta perto de vencer não entra aqui: a faixa de aviso da partida já mostra o caminho até o banco.
 * Cada regra devolve { text, go } quando vale para agora, ou nada. A ordem é a prioridade.
 */
const RULES = {
  fome: (s) => s.attrs.hunger >= 70 && { text: s.portions > 0 ? 'A fome já está roubando sua energia. Tem comida em casa, é só cozinhar.' : 'A fome já está roubando sua energia. Seis porções no mercado rendem mais que um delivery.', go: s.portions > 0 ? { place: 'cozinha', label: 'Ir à Cozinha' } : { place: 'supermercado', label: 'Ir ao Supermercado' } },
  energia: (s) => s.attrs.energy <= 15 && s.period < 2 && { text: 'Você está no modo economia de energia. Um cochilo já ajuda.', go: { place: 'quarto', label: 'Ir ao Quarto' } },
  emprego: (s) => !hasBoss(s) && !s.job.active && !s.market.applications.some((a) => ['enviada', 'entrevista', 'resultado', 'proposta'].includes(a.status)) && absoluteDay(s.month, s.day) >= 2 && { text: 'Nenhuma candidatura em andamento. Dá para tentar até quatro vagas ao mesmo tempo.', go: { app: 'trampos', label: 'Ver vagas' } },
  credito: (s) => s.card.limitCents > 0 && availableLimit(s) < s.card.limitCents * 0.2 && { text: 'Seu limite está quase no fim. Vale ver o que já está na fatura antes da próxima compra.', go: { app: 'banco', view: 'cartao', label: 'Ver o cartão' } },
  notas: (s, data) => {
    if (!s.study.active) return null;
    const next = Object.entries(data.config.exams).find(([d, e]) => Number(d) > s.day && Number(d) - s.day <= 5 && s.stats.exams[e.id] === undefined);
    return next && expectedGrade(s, next[1].id) < 6 && { text: `${next[1].name} é no dia ${next[0]}, e hoje você ficaria abaixo da média. Uma sessão de estudo já muda isso.`, go: { place: 'quarto', label: 'Estudar no Quarto' } };
  },
  social: (s, data) => {
    if (s.attrs.social > 35) return null;
    const free = contactsOf(s, data).filter((n) => n.id !== 'chefe' && n.id !== EX).map((n) => ({ n, acts: npcActions(s, data, n) }));
    const best = free.find((f) => f.acts.some((a) => a.id === 'invite' && a.ok)) ?? free.find((f) => f.acts.some((a) => a.id === 'talk' && a.ok));
    if (!best) return null;
    const invite = best.acts.some((a) => a.id === 'invite' && a.ok);
    return { text: invite ? `Vida social em baixa. ${best.n.name} está livre: que tal chamar para sair?` : `Vida social em baixa. Mande um oi para ${best.n.name}: não gasta tempo nem dinheiro.`, go: { app: 'zap', view: { npc: best.n.id }, label: `Falar com ${best.n.name}` } };
  },
};

export function tipNow(state, data, id) { const t = RULES[id]?.(state, data); return t ? { id, ...t } : null; }

/** A dica da vez, ou null. Respeita o intervalo geral e o de cada dica. */
export function pickTip(state, data) {
  if (state.finished || state.pending.length || state.summary || state.period > 2) return null;
  const today = absoluteDay(state.month, state.day);
  if (state.help.last && today - state.help.last < TIP_GAP) return null;
  for (const id of Object.keys(RULES)) {
    if (state.help.seen[id] && today - state.help.seen[id] < TIP_REPEAT) continue;
    const tip = tipNow(state, data, id);
    if (tip) return tip;
  }
  return null;
}
