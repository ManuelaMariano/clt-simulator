/**
 * O que um objeto do cenário lembra agora. A mesma cama, geladeira ou computador diz outra coisa conforme o dia, as contas e o humor,
 * e às vezes oferece um atalho. Só lê a partida: a frase não muda nada, e o atalho abre uma tela que já existe.
 */
import { absoluteDay, examOn, isWorkday, monthOfYear, weekdayOf } from './calendar.js';
import { formatMoney, openBills } from './economy.js';
import { has as hasTrait } from './traits.js';

/** Cada linha é [vale agora?, frase, atalho]. A primeira que vale é a que aparece, então a ordem é da mais urgente à mais leve. */
const THOUGHTS = {
  Cama: (c) => [
    [c.a.energy <= 25, 'O travesseiro está chamando pelo nome completo.'],
    [c.exam, 'Dormir ou revisar a matéria? A cama já votou.', { app: 'faculdade', label: 'Ver a prova', ico: 'book' }],
    [c.late, `Você deita e o boleto de ${c.late && formatMoney(c.late.cents)} deita junto.`, { app: 'banco', label: 'Resolver a conta atrasada', ico: 'banco' }],
    [c.a.stress >= 75, 'Deitar é fácil. Desligar a cabeça é que vem sem manual.'],
    [c.night && c.workTomorrow, 'Amanhã tem trabalho. O despertador já está rindo.'],
    [c.night && c.dow === 6, 'Domingo à noite. O colchão está normal, o peso é da segunda.'],
    [!c.night && hasTrait(c.s, 'preguicoso'), 'Vocês dois têm uma relação séria.'],
    [c.night && !c.workTomorrow, 'Amanhã não tem despertador. Leia essa frase de novo.'],
    [!c.night, 'Arrumada desde ontem. Recorde pessoal.'],
  ],
  Geladeira: (c) => [
    [c.s.portions <= 0 && c.s.moneyCents < 2000, 'Uma mostarda, um limão e a esperança. A família costuma ajudar uma vez por mês.', { app: 'banco', label: 'Ver ajuda e dinheiro', ico: 'banco' }],
    [c.s.portions <= 0, 'Você abre, olha, fecha. Abre de novo para conferir. Continua vazia.', { app: 'fome', label: 'Pedir comida', ico: 'food' }],
    [c.a.hunger >= 60, `Tem ${c.s.portions} porção(ões). Sua barriga já escolheu.`],
    [c.month === 12, 'Um pote de sorvete. Dentro, feijão. É dezembro, mas não é milagre.'],
    [c.s.portions >= 5, 'Cheia. Você se sente uma pessoa que tem um plano.'],
    [true, 'Um pote sem etiqueta observa você.'],
  ],
  Computador: (c) => [
    [c.call, 'Tem resposta de vaga na tela. Respire e abra.', { app: 'trampos', label: 'Abrir o TrampoJá', ico: 'trampos' }],
    [!c.s.job.active, 'Doze abas de vaga abertas. Uma é de receita de bolo.', { app: 'trampos', label: 'Procurar vaga', ico: 'trampos' }],
    [c.exam, 'O material da prova está em uma pasta chamada "depois".', { app: 'faculdade', label: 'Ver a prova', ico: 'book' }],
    [c.due, `"${c.due?.name}" vence logo. O computador lembra, você também.`, { app: 'banco', label: 'Abrir o banco', ico: 'banco' }],
    [c.life && !c.s.vida.dreams.length, 'Área de trabalho: 48 ícones e nenhum plano. Quer escolher um sonho?', { app: 'vida', view: { at: 'sonhos' }, label: 'Escolher um sonho', ico: 'star' }],
    [c.night, 'O brilho da tela é a única luz acesa da rua.'],
    [true, 'Atualização pendente desde março.'],
  ],
  'Guarda-roupa': (c) => [
    [c.a.social <= 30, 'Tem roupa de sair com etiqueta. Está na hora de apresentar as duas.', { app: 'zap', label: 'Chamar alguém', ico: 'chat' }],
    [[6, 7].includes(c.month), 'O casaco voltou a ser protagonista.'],
    [[12, 1, 2].includes(c.month), 'Trinta e quatro graus e uma gaveta inteira de moletom.'],
    [true, 'Nada para vestir, dizem trinta e uma peças.'],
  ],
  TV: (c) => [
    [c.late, 'Passa um comercial de empréstimo. Ele olha nos seus olhos.', { app: 'banco', label: 'Ver as contas', ico: 'banco' }],
    [c.a.stress >= 65, 'Um episódio. Só um. Os dois sabem que é mentira.'],
    [c.dow === 6 && !c.night, 'Domingo na TV é um estado de espírito.'],
    [true, 'Você demora mais escolhendo do que assistindo.'],
  ],
  Sofá: (c) => [
    [c.a.energy <= 30, 'Você senta "só cinco minutos". O sofá aceita o desafio.'],
    [c.s.vida.pets.length > 0, `${c.s.vida.pets[0]?.name} já ocupou o melhor lugar.`],
    [true, 'Tem uma moeda entre as almofadas. Ela mora aqui há mais tempo que você.'],
  ],
  'Sua mesa': (c) => [
    [c.s.job.active && c.s.job.warnings > 0, 'Hoje a mesa está arrumada demais. É medo.'],
    [c.s.job.burnout >= 60, 'Você leu o mesmo e-mail quatro vezes. Ele também está cansado.'],
    [c.life && c.s.job.active && c.tenure >= 180, 'O seu copo já tem lugar fixo. Você também.'],
    [c.dow === 4, 'Sexta. O teclado parece mais leve depois das quatro.'],
    [true, 'Um post-it diz "urgente". Não diz o quê.'],
  ],
};

export function thoughtOf(state, data, name) {
  if (!THOUGHTS[name] || state.finished) return null;
  const now = absoluteDay(state.month, state.day), bills = openBills(state);
  const c = {
    s: state, a: state.attrs, life: state.vida.on, dow: weekdayOf(state.month, state.day), month: monthOfYear(state.month), night: state.minute >= 1140 || state.minute < 300,
    exam: state.study.active && (examOn(state, data) || examOn(state, data, state.day + 1)), late: bills.find((b) => b.late), due: bills.find((b) => !b.late && absoluteDay(b.month, b.day) - now <= 3),
    workTomorrow: state.day < 30 && isWorkday(state, data, state.day + 1), call: state.market.applications.some((x) => ['entrevista', 'proposta'].includes(x.status)), tenure: now - state.job.startAbs,
  };
  const [, text, go = null] = THOUGHTS[name](c).find(([on]) => on);
  return { text, go };
}
export const THINKING = Object.keys(THOUGHTS);
