/**
 * "O que fazer agora?": lê a partida e sugere até três passos, do mais urgente ao mais leve. Só aponta; quem decide é o jogador.
 * Cada sugestão já passou pelas mesmas regras da ação, então nunca manda fazer algo impossível.
 */
import { absoluteDay } from './calendar.js';
import { LIMITS } from './gameState.js';
import { durationText, hhmm } from './time.js';
import { formatMoney } from './economy.js';
import { missionsOf } from './missions.js';

const MAX = 3;
const FREE_TIME = ['caminhar', 'ler', 'filme', 'videogame', 'serie', 'nada'];

export function advise(game) {
  const { state: s, data } = game;
  if (s.finished) return [];
  if (s.pending.length) return [{ id: 'evento', title: 'Decidir o que está na tela', why: 'Tem uma situação esperando a sua resposta.', go: { event: true } }];
  if (s.shift) return [{ id: 'expediente', title: 'Continuar o expediente', why: `Você sai às ${hhmm(s.shift.to)}. Escolha o ritmo e use as pausas.`, go: { shift: true } }];
  const list = [];
  const next = game.nextUp();
  const free = next ? next.leave - s.minute : 1500 - s.minute;
  // Só entra o que dá para fazer agora e cabe antes do próximo compromisso
  const row = (id, minutes) => { const r = game.describe(id, minutes); return r?.ok && (!r.conflicts.some((c) => !c.light)) ? r : null; };
  const act = (weight, ids, title, why) => {
    for (const id of ids) {
      const r = row(id);
      if (!r) continue;
      list.push({ weight, id, title: title ?? r.act.name, why: why(r), go: { place: [r.act.place].flat()[0], act: id } });
      return true;
    }
    return false;
  };
  const cost = (r) => (r.effects.moneyCents < 0 ? `, ${formatMoney(-r.effects.moneyCents)}` : '');
  const time = (r) => `${durationText(r.minutes + r.travel)}${cost(r)}`;

  if (next && !next.light && free <= 90) {
    const soon = free <= 0 ? 'já é hora de sair' : `saia até as ${hhmm(next.leave)}`;
    if (next.type === 'trabalho' && row('trabalhar')) list.push({ weight: 100, id: 'trabalhar', title: 'Ir para o trabalho', why: `Seu turno começa às ${hhmm(next.from)}: ${soon}.`, go: { place: next.place, act: 'trabalhar' } });
    else list.push({ weight: 95, id: 'espera', title: `Não perder: ${next.title}`, why: `É às ${hhmm(next.from)}, e ${soon}. Se quiser, espere descansando.`, go: { wait: Math.max(s.minute + 5, next.from - 15) } });
  }
  const bill = s.bills.filter((b) => !b.paid && absoluteDay(b.month, b.day) <= absoluteDay(s.month, s.day)).sort((a, b) => b.cents - a.cents)[0];
  if (bill) {
    if (s.moneyCents >= bill.cents) list.push({ weight: 90, id: 'conta', title: `Pagar ${bill.name.toLowerCase()}`, why: `${formatMoney(bill.cents)}. ${absoluteDay(bill.month, bill.day) < absoluteDay(s.month, s.day) ? 'Já venceu.' : 'Vence hoje, e o atraso custa 10% de multa.'}`, go: { app: 'banco' } });
    else list.push({ weight: 86, id: 'renda', title: 'Levantar dinheiro para a conta', why: `Faltam ${formatMoney(bill.cents - s.moneyCents)} para pagar ${bill.name.toLowerCase()}. Um bico ajuda.`, go: { app: 'trampos', view: { tab: 'bicos' } } });
  }
  if (s.attrs.hunger >= 55) act(60 + s.attrs.hunger / 3, ['cozinhar', 'comunitario', 'lanche', 'delivery'], null, (r) => `Sua fome está em ${s.attrs.hunger}. ${time(r)}.`);
  if (s.minute >= 1320 || (s.minute >= 1200 && s.attrs.energy <= LIMITS.energyLow)) act(84, ['dormir'], 'Dormir', (r) => `São ${hhmm(s.minute)}. Deitando agora, você dorme ${durationText(r.minutes)}.`);
  else if (s.attrs.energy <= LIMITS.energyLow) act(80, ['cochilar', 'nada', 'cafe'], null, (r) => `Sua energia está em ${s.attrs.energy}. ${time(r)}.`);
  if (s.attrs.stress >= 60) act(66 + (s.attrs.stress - 60) / 2, ['caminhar', 'banho_longo', 'filme', 'nada'], null, (r) => `Seu estresse está em ${s.attrs.stress}. ${time(r)}.`);
  if (s.attrs.happiness <= 40) act(62, FREE_TIME, null, (r) => `Sua felicidade está em ${s.attrs.happiness}. ${time(r)}.`);
  if (next?.type === 'trabalho' && next.place === 'escritorio' && !s.limits.day.banho) act(58, ['banho'], 'Tomar banho antes de sair', () => 'Quem chega arrumado causa boa impressão no trabalho.');
  if (s.attrs.social <= 35 && (s.limits.day.conversas ?? 0) < 3) list.push({ weight: 56, id: 'zap', title: 'Chamar alguém no ZapZap', why: `Sua vida social está em ${s.attrs.social}. Um papo leva 10 minutos e é de graça.`, go: { app: 'zap' } });

  for (const m of missionsOf(s, data)) {
    if (m.state !== 'aberta' || list.some((x) => x.id === m.go?.act || (m.type === 'conta' && ['conta', 'renda'].includes(x.id)) || (m.type === 'trabalho'))) continue;
    if (m.type === 'conta') { const b = s.bills.find((x) => m.id.endsWith(x.id)); if (b && s.moneyCents < b.cents) continue; }
    if (['aula', 'prova', 'convite'].includes(m.type) && m.at - s.minute > 120) continue;
    const r = m.go?.act ? row(m.go.act) : true;
    if (!r) continue;
    list.push({ weight: 50 + (m.at !== null ? 6 : 0), id: m.go?.act ?? m.id, title: m.title, why: `Está na sua rotina de hoje. ${m.text}`, go: m.go });
  }
  if (list.length < MAX) act(10, FREE_TIME.filter((id) => !list.some((x) => x.id === id)), null, (r) => `Você tem tempo livre. ${time(r)}.`);
  // O dia pode estar livre de verdade: a sugestão é fazer o que der vontade
  if (!list.length) { const until = Math.min(next ? Math.max(next.leave, s.minute + 30) : 1320, s.minute + 120); list.push({ weight: 1, id: 'livre', title: 'Tempo livre', why: `Nada marcado agora. Escolha um lugar e faça o que der vontade, ou espere até as ${hhmm(until)}.`, go: { wait: until } }); }
  const seen = new Set();
  return list.sort((a, b) => b.weight - a.weight).filter((x) => !seen.has(x.id) && seen.add(x.id)).slice(0, MAX);
}
