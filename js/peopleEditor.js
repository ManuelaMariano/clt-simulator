/** Personalização de quem está na vida do jogador: na criação ("Minha vida social") e, durante a partida, pelo ZapZap. */
import { avatar, el, button } from './dom.js';
import { icon, LOOKS } from './art.js';
import { AFFINITY_RANGE, EX, FRIENDS, GENDERS, LOVE, LOVE_AFFINITY, NAME_MAX, PARTNER, TREATS, cleanName, cleanPerson, hasPartner, personOf, say } from './people.js';

const LOOK_LABELS = { skin: 'Tom de pele', hair: 'Cabelo', hairColor: 'Cor do cabelo', body: 'Corpo', outfit: 'Roupa', acc: 'Acessório' };
const NAMES = { ela: ['Marina', 'Jéssica', 'Tainá', 'Camila', 'Letícia', 'Bruna', 'Ingrid', 'Aline'], ele: ['Diego', 'Caio', 'Thiago', 'Murilo', 'Wesley', 'João', 'Renan', 'Igor'], elu: ['Ariel', 'Noah', 'Sol', 'Cris', 'Alê', 'Gael', 'Rô', 'Dani'] };
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
const dice = (n) => Math.floor(Math.random() * n);

/**
 * Campos de uma pessoa. `draft` é alterado no lugar; `changed` é chamado a cada mudança.
 * Nada aqui mexe na partida: quem salva é quem abriu o editor.
 */
export function personFields(draft, { id, changed, affinity = null }) {
  const face = el('div', { class: 'person-face' });
  const paint = () => face.replaceChildren(avatar(draft.look, 84));
  const cycle = (key) => {
    const names = LOOKS[key];
    const value = names[0].startsWith('#') ? el('i', { class: 'swatch' }) : el('b', {});
    const show = () => { if (value.tagName === 'I') value.style.background = names[draft.look[key]]; else value.textContent = names[draft.look[key]]; };
    const move = (d) => { draft.look[key] = (draft.look[key] + d + names.length) % names.length; show(); paint(); changed(); };
    show();
    return el('div', { class: 'cycle' }, el('span', {}, LOOK_LABELS[key]), el('button', { type: 'button', 'aria-label': `${LOOK_LABELS[key]}: anterior`, onClick: () => move(-1) }, '‹'), value, el('button', { type: 'button', 'aria-label': `${LOOK_LABELS[key]}: próximo`, onClick: () => move(1) }, '›'));
  };
  const select = (label, key, list) => el('label', { class: 'field' }, label, el('select', { data: { id: `${id}-${key}` }, onChange: (e) => { draft[key] = e.target.value; changed(); } }, Object.entries(list).map(([v, t]) => el('option', { value: v, selected: draft[key] === v }, t))));
  paint();
  return el('div', { class: 'person-edit' }, face, el('div', { class: 'grow' },
    el('div', { class: 'grid-fields' },
      el('label', { class: 'field' }, 'Nome', el('input', { type: 'text', maxLength: NAME_MAX, value: draft.name, autocomplete: 'off', data: { id: `${id}-name` }, onInput: (e) => { draft.name = e.target.value; changed(); } })),
      select('Como tratar', 'treat', TREATS), select('Gênero', 'gender', GENDERS),
      affinity ? el('label', { class: 'field' }, affinity.label, el('output', {}, `${affinity.get()} de 100`), el('input', { type: 'range', min: AFFINITY_RANGE[0], max: AFFINITY_RANGE[1], step: 5, value: affinity.get(), data: { id: `${id}-affinity` }, onInput: (e) => { affinity.set(Number(e.target.value)); e.target.previousElementSibling.textContent = `${affinity.get()} de 100`; changed(); } })) : null),
    Object.keys(LOOK_LABELS).map(cycle)));
}

const draftOf = (person) => ({ name: person.name, treat: person.treat, gender: person.gender, look: { body: 0, ...person.look } });

/** Janela de edição durante a partida. Afinidade, personalidade e histórico não mudam. */
export async function editPerson(ui, id) {
  const base = ui.data.npcs.find((n) => n.id === id);
  const draft = draftOf(ui.game.person(id));
  const answer = await ui.dialog((close) => [el('h2', {}, `Editar ${ui.game.person(id).name}`), el('p', { class: 'muted' }, 'Muda só o nome, o tratamento e a aparência. Afinidade, histórico e jeito de ser continuam iguais.'),
    personFields(draft, { id, changed: () => {} }),
    el('div', { class: 'modal-actions' }, button('Voltar', () => close(null), { cls: 'ghost' }), button('Como era no jogo', () => close('reset'), { cls: 'ghost' }), button('Salvar', () => close('save'), { cls: 'primary' }))], { cls: 'wide' });
  if (!answer) return;
  if (answer === 'save' && !cleanName(draft.name)) ui.toast(`Sem nome não dá. Continua ${base.name}.`);
  ui.game.personalize(id, answer === 'reset' ? {} : draft);
  ui.render();
}

/** Estado inicial da seção da criação: ninguém começa com ex nem com romance sem pedir. */
export const socialPick = (data) => ({ love: 'solteiro', ex: false, affinity: {}, drafts: Object.fromEntries(data.npcs.map((n) => [n.id, draftOf(n)])) });

/** O que a criação entrega ao motor. */
export const socialOptions = (data, pick) => ({ love: pick.love, ex: pick.ex, affinity: pick.affinity, people: Object.fromEntries(data.npcs.map((n) => [n.id, cleanPerson(pick.drafts[n.id], n)])) });

function shuffle(data, pick) {
  pick.love = pickOne(Object.keys(LOVE));
  pick.ex = Math.random() < 0.5;
  pick.affinity = { [EX]: dice(9) * 5, [PARTNER]: LOVE_AFFINITY[pick.love] };
  const used = new Set();
  for (const id of [...FRIENDS, PARTNER, EX]) {
    const treat = pickOne(Object.keys(NAMES));
    const name = pickOne(NAMES[treat].filter((n) => !used.has(n)));
    used.add(name);
    pick.drafts[id] = { name, treat, gender: { ela: 'mulher', ele: 'homem', elu: 'nb' }[treat], look: Object.fromEntries(Object.keys(LOOK_LABELS).map((k) => [k, dice(LOOKS[k].length)])) };
  }
}

/** Seção "Minha vida social" da criação. `draw` redesenha a tela; `cards` é o seletor padrão dela. */
export function socialSection(ui, pick, { cards, draw, skip }) {
  const { data } = ui;
  const reset = () => { Object.assign(pick, socialPick(data)); };
  const partner = hasPartner(pick.love);
  const preview = el('div', { class: 'social-preview' });
  const people = () => [...(partner ? [PARTNER] : []), ...FRIENDS, ...(partner ? [] : [PARTNER]), ...(pick.ex ? [EX] : [])];
  const role = (id) => (id === EX ? 'Ex' : id === PARTNER ? { solteiro: 'Da praça', sem_interesse: 'Amizade da praça', namorando: 'Namoro', ficando: 'Ficante', casado: 'Casamento', complicado: 'É complicado' }[pick.love] : { rafa: 'Amizade', bia: 'Amizade', duda: 'Trabalho', kaue: 'Faculdade' }[id]);
  const paint = () => {
    const options = socialOptions(data, pick);
    const fake = { people: options.people, social: { love: pick.love, ex: pick.ex } };
    const text = [pick.ex ? 'Você e {theo:o} já tiveram uma história.' : 'Ninguém vai citar ex nenhum.', partner ? 'Hoje, você está com {luna:o}.' : pick.love === 'sem_interesse' ? 'Sem paquera: {luna:o} é só amizade.' : 'Sem compromisso por enquanto.', '{rafa:O} e {bia:o} já estão no grupo do rolê.'].map((t) => say(fake, data, t)).join(' ');
    preview.replaceChildren(el('strong', {}, 'Como vai ficar'), el('div', { class: 'faces' }, people().map((id) => { const p = personOf(fake, data, id); return el('div', {}, avatar(p.look, 56), el('b', {}, p.name), el('small', {}, role(id))); })), el('p', { class: 'muted' }, text));
  };
  const affinity = (id, label, fallback) => ({ label, get: () => pick.affinity[id] ?? fallback, set: (v) => { pick.affinity[id] = v; } });
  const editor = (id, title, more) => el('details', { class: 'person', data: { id: `person-${id}` }, open: pick.open === id, onToggle: (e) => { if (e.target.open) pick.open = id; else if (pick.open === id) pick.open = null; } }, el('summary', {}, title), personFields(pick.drafts[id], { id, changed: paint, ...more }));
  paint();
  return el('section', { class: 'social-section' }, el('h2', {}, 'Minha vida social'), el('p', { class: 'muted' }, 'Opcional. Dá para mudar nomes e aparências depois, no ZapZap.'),
    el('div', { class: 'quick' }, button('Pular', () => { reset(); draw(); skip(); }, { cls: 'small ghost' }), button('Usar os padrões', () => { reset(); draw('.social-section .quick button:nth-child(2)'); ui.toast('Padrões aplicados: solteiro(a), sem ex e com os amigos do jogo.'); }, { cls: 'small' }), button('Sortear', () => { shuffle(data, pick); draw('.social-section .quick button:nth-child(3)'); }, { cls: 'small', ico: 'dice' })),
    el('h3', {}, 'Seu coração'), cards(pick.love, (id) => { pick.love = id; delete pick.affinity[PARTNER]; }, Object.entries(LOVE).map(([id, name]) => [id, name, { solteiro: 'Pode rolar alguém na história, se você quiser.', namorando: 'Com convites, planos e boletos a dois.', ficando: 'Ninguém definiu nada ainda.', casado: 'Rotina, carinho e louça na pia.', complicado: 'Nem você sabe explicar.', sem_interesse: 'Nenhuma paquera aparece. Amizades continuam.' }[id]]), 'love'),
    partner ? editor(PARTNER, `Sua parceria: ${cleanName(pick.drafts[PARTNER].name, 'sem nome')}`, { affinity: affinity(PARTNER, 'Afinidade no começo', LOVE_AFFINITY[pick.love]) }) : null,
    el('h3', {}, 'Você tem ex?'), cards(pick.ex ? 'sim' : 'nao', (id) => { pick.ex = id === 'sim'; }, [['nao', 'Não', 'Nenhum contato, mensagem ou evento de ex.'], ['sim', 'Sim', 'Pode mandar "oi sumido" às 2h da manhã.']], 'ex'),
    pick.ex ? editor(EX, `Seu ex ou sua ex: ${cleanName(pick.drafts[EX].name, 'sem nome')}`, { affinity: affinity(EX, 'Afinidade no começo', data.npcs.find((n) => n.id === EX).affinity) }) : null,
    el('h3', {}, 'Seus amigos'), el('p', { class: 'muted' }, 'Mude nome e aparência. O jeito de cada um continua o mesmo.'), FRIENDS.map((id) => editor(id, `${cleanName(pick.drafts[id].name, data.npcs.find((n) => n.id === id).name)}: ${role(id).toLowerCase()}`)),
    partner ? null : editor(PARTNER, `${cleanName(pick.drafts[PARTNER].name, 'Luna')}: ${role(PARTNER).toLowerCase()}`), preview,
    el('p', { class: 'muted' }, icon('heart', 14), ' Nada aqui muda o salário nem a dificuldade.'));
}
