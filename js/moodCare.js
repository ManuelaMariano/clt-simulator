/**
 * O que ajuda em cada emoção, com o que dá para fazer agora. Só aponta o caminho: nada aqui executa, gasta ou confirma.
 * As listas ficam em `care`, em data/moods.json: ids de atividades ou os atalhos abaixo.
 */
import { placeOf } from './activities.js';
import { hasBoss } from './calendar.js';
import { checkGig } from './career.js';
import { formatMoney, openBills } from './economy.js';
import { EX, contactsOf } from './people.js';
import { strangersAt } from './meet.js';
import { npcActions } from './relationships.js';
import { placeName } from './scenes.js';

const MAX = 4;

/** Contato em melhor condição para uma ação, ou o motivo de ninguém poder agora. */
function contact(game, action, label) {
  const { state: s, data } = game;
  const rows = contactsOf(s, data).filter((n) => n.id !== EX && (n.id !== 'chefe' || !hasBoss(s)))
    .map((n) => ({ n, a: npcActions(s, data, n).find((a) => a.id === action) })).filter((r) => r.a).sort((x, y) => y.a.ok - x.a.ok || s.npcs[y.n.id].affinity - s.npcs[x.n.id].affinity);
  const [best] = rows;
  if (!best) return null;
  return { label: label(best.n.name), sub: 'ZapZap', ok: best.a.ok, reason: best.a.reason, go: { app: 'zap', view: { npc: best.n.id } } };
}

const SHORTCUTS = {
  talk: (game) => contact(game, 'talk', (name) => `Mandar um oi para ${name}`),
  invite: (game) => {
    const [item] = game.state.invites.inbox;
    if (item) return { label: 'Responder um convite', sub: 'ZapZap', ok: true, go: { app: 'zap', view: { invite: item.id } } };
    return contact(game, 'invite', (name) => `Chamar ${name} para sair`);
  },
  conhecer: ({ state: s, data }) => {
    const done = s.limits.day.conhecer;
    const spots = ['praca', 'academia', 'faculdade', 'supermercado', 'barzinho', 'ponto', 'shopping', 'balada', 'escritorio'];
    const place = spots.find((p) => strangersAt(s, data, p).length);
    return place ? { label: 'Conhecer alguém', sub: `${placeName(s, place)}, na hora`, ok: !done, reason: 'Você já se apresentou para alguém hoje.', go: { place } } : null;
  },
  pagar: ({ state: s }) => {
    const [bill] = openBills(s);
    if (!bill) return null;
    return { label: `Pagar ${bill.name}`, sub: `Banco, ${formatMoney(bill.cents)}`, ok: s.moneyCents >= bill.cents, reason: `Faltam ${formatMoney(bill.cents - s.moneyCents)} no saldo.`, go: { bill: bill.id } };
  },
  reserva: ({ state: s }) => ({ label: 'Guardar na reserva', sub: 'Banco, na hora', ok: s.moneyCents >= 5000, reason: 'Precisa de R$ 50,00 no saldo.', go: { app: 'banco' } }),
  bico: ({ state: s, data }) => {
    if (!s.gigs.length) return null;
    const reason = checkGig(s, data, data.gigs.find((g) => g.id === s.gigs[0]));
    return { label: 'Fazer um bico', sub: 'TrampoJá, 1 período', ok: !reason, reason, go: { app: 'trampos', view: { tab: 'bicos' } } };
  },
  vagas: ({ state: s }) => (hasBoss(s) ? null : { label: 'Procurar vagas', sub: 'TrampoJá, na hora', ok: true, go: { app: 'trampos', view: { tab: 'vagas' } } }),
  familia: ({ state: s, data }) => {
    const { familyHelpBelowCents: below } = data.config;
    if (s.moneyCents >= below) return null;
    return { label: 'Pedir ajuda à família', sub: 'Banco, na hora', ok: s.market.helpMonth !== s.month, reason: 'Eles já ajudaram neste mês.', go: { app: 'banco' } };
  },
};

function activity(game, row) {
  const { state: s, data } = game;
  const place = placeOf(s, row.act);
  const cents = row.act.job ? 0 : -(row.effects.moneyCents ?? 0);
  const cost = cents > 0 ? `, ${formatMoney(cents)}` : '';
  const time = row.periods ? `${row.periods} período${row.periods > 1 ? 's' : ''}` : 'na hora';
  return { label: game.say(row.act.name), sub: `${placeName(s, place)}, ${time}${cost}`, ok: row.ok, reason: row.reason, go: { place, act: row.act.id } };
}

/** Até quatro caminhos para cuidar de uma emoção. Os que dão para agora vêm primeiro. */
export function careFor(game, mood) {
  const rows = new Map(game.activities().map((r) => [r.act.id, r]));
  return mood.care.map((id) => (SHORTCUTS[id] ? SHORTCUTS[id](game) : rows.has(id) ? activity(game, rows.get(id)) : null))
    .filter(Boolean).sort((a, b) => b.ok - a.ok).slice(0, MAX);
}
