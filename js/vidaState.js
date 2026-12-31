/** Formato inicial do Modo Vida em um save. Só dados: as regras ficam em vida.js e nos arquivos de cada assunto. */
export const startVida = () => ({
  on: false, later: [], seen: {}, recent: [], traits: {}, traitStart: {}, fame: { social: 50, familia: 60, cred: 50 }, rumors: [], people: {}, news: [],
  subs: [], loans: [], invest: { cdb: 0, acoes: 0 }, earned: 0, yields: {}, dreams: [], doneDreams: [], courses: {}, credits: 0, degree: false, pets: [],
  chronicle: [], movedMonth: 0, dealOn: 0, peak: 0, loveDays: 0, loveWho: '', calmDays: 0, places: [], plan: null, decor: {}, talks: {},
});
