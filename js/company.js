/** Tipos de empresa. Saem do número da vaga, então não ocupam o save. Quem começou a partida empregado está em uma empresa comum. */
export const COMPANIES = {
  comum: { name: 'Empresa comum', text: 'Café passado às 8h e reunião que podia ser um e-mail.' },
  startup: { name: 'Startup', text: 'Aprende muito, descansa pouco. Tem pufe.', xp: 2, stress: 3 },
  familiar: { name: 'Empresa familiar', text: 'Clima bom, cargo alto só para quem tem o sobrenome.', stress: -2, xp: -1 },
  multi: { name: 'Multinacional', text: 'Processo para tudo, inclusive para pedir caneta.', xp: 1, stress: 1 },
  publica: { name: 'Repartição', text: 'Estável, calma e com um carimbo para cada sentimento.', stress: -3, xp: -2, stability: 1 },
  agencia: { name: 'Agência', text: 'Criativa, barulhenta e sempre "para ontem".', xp: 1, stress: 2, happiness: 1 },
};
const IDS = Object.keys(COMPANIES).slice(1);
export const companyId = (job) => (job.number === null || job.kind !== 'clt' ? 'comum' : IDS[job.number % IDS.length]);
export const companyOf = (job) => COMPANIES[companyId(job)];
