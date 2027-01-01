/**
 * Treino do tutorial: uma cópia da partida, com as mesmas telas e as mesmas regras.
 * Nada do que acontece aqui volta para a partida de verdade: nem dinheiro, nem tempo, nem sorteio, nem conquista.
 */
import { Game } from './gameEngine.js';
import { absoluteDay } from './calendar.js';
import { setClock } from './time.js';

export const TRAINING_BILL = 'treino-luz';
export const TRAINING_FRIEND = 'rafa';
/** Sorteio fixo em que o amigo aceita o convite. A partida real usa o sorteio dela. */
const LUCKY = 63;
/** Convite de exemplo: só para olhar o que ele mostra. */
export const TRAINING_INVITE = 'c_churras_rafa';
/** O que dá para fazer no treino. O resto pertence à partida. */
const ALLOWED = new Set(['constructor', 'perform', 'payBill', 'payAllDue', 'interact', 'set', 'noteHelp', 'clearSummary', 'activities', 'retrospective', 'person', 'about', 'setFamily', 'contacts', 'say', 'npcActions', 'invitePreview', 'currentEvent', 'behaviors', 'moods', 'moodEffects', 'inviteOptions', 'guestOptions', 'describe', 'agenda', 'nextUp', 'shift', 'travelTo', 'go', 'missions', 'stories', 'phase', 'advice', 'present', 'nextSeen', 'faceActions', 'routines', 'routinePreview']);

export function trainingState(real) {
  const s = structuredClone(real);
  const today = absoluteDay(s.month, s.day);
  const bill = (id, name, cents, ahead) => { const abs = today + ahead; return { id, kind: 'outras', name, cents, baseCents: cents, month: Math.ceil(abs / 30), day: ((abs - 1) % 30) + 1, paid: false, late: false }; };
  Object.assign(s, {
    minute: 540, period: 0, shift: null, duty: { ask: null, notice: false, out: true }, sleepDebt: 0, moneyCents: 60000, autoPay: false, finished: false, summary: null, place: 'quarto', portions: 0,
    pending: [], scheduled: [], notifications: [], gigs: [], debts: [], deliveries: [], ledger: [], eventsToday: 999, posted: true,
    bills: [bill(TRAINING_BILL, 'Luz de mentirinha', 8990, 1), bill('treino-net', 'Internet de mentirinha', 9900, 6), bill('treino-casa', 'Aluguel de mentirinha', 95000, 9)],
    rng: LUCKY, wallets: { ...s.wallets, va: 0, vr: 0 }, limits: { ...s.limits, day: {}, week: {} }, chat: { ...s.chat, inbox: [] },
    // Fome na conta para o passo das emoções, e o resto bem o bastante para aparecer um bônus depois de comer
    attrs: { ...s.attrs, energy: 80, hunger: 64, stress: 30, happiness: 80, health: 80, social: 40 },
    moods: { until: {}, seen: [] }, invites: { inbox: [{ id: TRAINING_INVITE, on: s.day > 28 ? today : today + 2, at: 1200, cheap: false, tried: false, moved: false }], plans: [], seen: {}, last: today },
    study: { ...s.study, active: false },
    card: { ...s.card, charges: [] },
    help: { ...s.help, bank: true, apps: ['banco', 'zap', 'fome', 'loja', 'trampos', 'calendario', 'academia', 'faculdade', 'socialapp', 'calculadora', 'vida'] },
    // Sem expediente: o treino não ensina ninguém a faltar
    job: { ...s.job, vacation: { from: today, to: today + 5 } },
  });
  s.market = { ...s.market, interview: null, applications: [] };
  Object.assign(s.npcs[TRAINING_FRIEND], { affinity: 70, lastTalk: -99, lastInvite: -99, history: [] });
  return s;
}

export class TrainingGame extends Game {
  constructor(data, real) {
    super(data, trainingState(real));
    for (const name of Object.getOwnPropertyNames(Game.prototype)) if (!ALLOWED.has(name)) this[name] = () => ({ ok: false, reason: 'Isso fica para a partida de verdade.' });
    // No treino ninguém novo aparece: o passo a passo fala só com quem você já conhece
    this.strangers = () => [];
  }
  /** Passa a cena para a tarde, quando dá para convidar alguém. */
  toAfternoon() { this.state = { ...this.state, minute: Math.max(900, this.state.minute), rng: LUCKY }; setClock(this.state, this.state.minute); }
}
