/** Quem está na vida do jogador: a vida amorosa e a família, na criação, e nome e aparência de cada pessoa. */
import { avatar, el, button } from './dom.js';
import { icon } from './art.js';
import { fitLook } from './look.js';
import { lookPicker } from './lookPicker.js';
import { GENDERS, KIN, LOVE, NAME_MAX, RELATIVES, START_FAMILY, TREATS, cleanName, hasPartner, originalOf } from './people.js';

/**
 * Campos de uma pessoa. `draft` é alterado no lugar. Trocar o gênero ajusta o visual às opções dele.
 * Nada aqui mexe na partida: quem salva é quem abriu o editor.
 */
function personFields(draft, id) {
  const face = el('div', { class: 'person-face' }), looks = el('div', {}), state = {};
  const paint = () => face.replaceChildren(avatar(draft.look, 84));
  const options = () => looks.replaceChildren(lookPicker(draft.look, { gender: draft.gender, state, change: paint }));
  const select = (label, key, list, then) => el('label', { class: 'field' }, label, el('select', { data: { id: `${id}-${key}` }, onChange: (e) => { draft[key] = e.target.value; then?.(); } }, Object.entries(list).map(([v, t]) => el('option', { value: v, selected: draft[key] === v }, t))));
  paint(); options();
  return [el('div', { class: 'person-edit' }, face, el('div', { class: 'grid-fields grow' },
    el('label', { class: 'field' }, 'Nome', el('input', { type: 'text', maxLength: NAME_MAX, value: draft.name, autocomplete: 'off', data: { id: `${id}-name` }, onInput: (e) => { draft.name = e.target.value; } })),
    select('Como tratar', 'treat', TREATS), select('Gênero', 'gender', GENDERS, () => { draft.look = fitLook(draft.look, draft.gender); options(); paint(); }))), looks];
}

const draftOf = (person) => ({ name: person.name, treat: person.treat, gender: person.gender, look: { body: 0, face: 0, ...person.look } });
/** Abre o editor e devolve o rascunho, 'reset' ou null. */
async function editDialog(ui, id, person, note) {
  const draft = draftOf(person);
  const answer = await ui.dialog((close) => [el('h2', {}, `Editar ${person.name}`), el('p', { class: 'muted' }, note), personFields(draft, id),
    el('div', { class: 'modal-actions' }, button('Voltar', () => close(null), { cls: 'ghost' }), button('Como era', () => close('reset'), { cls: 'ghost' }), button('Salvar', () => close('save'), { cls: 'primary' }))], { cls: 'wide' });
  return answer === 'save' ? draft : answer;
}

/** Janela de edição durante a partida. Afinidade, personalidade e histórico não mudam. */
export async function editPerson(ui, id) {
  const base = originalOf(ui.game.state, ui.data, id);
  const draft = await editDialog(ui, id, ui.game.person(id), 'Muda só o nome, o tratamento e a aparência. O que vocês viveram continua igual.');
  if (!draft) return;
  if (draft !== 'reset' && !cleanName(draft.name)) ui.toast(`Sem nome não dá. Continua ${base.name}.`);
  ui.game.personalize(id, draft === 'reset' ? {} : draft);
  ui.render();
}

/** Ficha de quem é a pessoa, em linhas curtas. */
export const aboutBlock = (about) => el('div', { class: 'about' }, el('p', {}, about.about), el('p', { class: 'muted' }, `${about.closeness}.`), el('dl', {}, about.lines.map((l) => el('div', {}, el('dt', {}, l.title), el('dd', {}, l.text)))));

const kin = (person) => { const t = KIN[person.id][person.treat]; return t.charAt(0).toUpperCase() + t.slice(1); };
/** Uma linha por parente: retrato, nome, parentesco, se existe na história e o botão de editar. */
function familyRows({ list, person, toggle, edit }) {
  const row = (id) => {
    const p = person(id), on = id === 'mae' || list.includes(id);
    return el('div', { class: `relative ${on ? 'on' : ''}` }, avatar(p.look, 46), el('div', { class: 'grow' }, el('strong', {}, p.name), el('small', {}, kin(p))),
      on ? el('button', { type: 'button', class: 'square pen', 'aria-label': `Editar ${p.name}`, title: 'Nome e aparência', data: { id: `edit-${id}` }, onClick: () => edit(id) }, icon('gear', 20)) : null,
      id === 'mae' ? el('span', { class: 'always' }, 'Sempre') : el('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': String(on), 'aria-label': `${p.name}, ${kin(p).toLowerCase()}, faz parte da família`, data: { id: `has-${id}` }, onClick: () => toggle(id) }, on ? 'Tem' : 'Não tem'));
  };
  return el('div', { class: 'relatives' }, ['mae', ...RELATIVES].map(row));
}

/** Quem faz parte da família, durante a partida. */
export function familySheet(ui) {
  const { game } = ui;
  return ui.dialog((close) => {
    const body = el('div', {});
    const draw = (focus) => {
      const list = game.state.social.family;
      body.replaceChildren(familyRows({ list, person: (id) => game.person(id), toggle: (id) => { game.setFamily(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]); ui.sound.play('click'); draw(`[data-id="has-${id}"]`); }, edit: async (id) => { await editPerson(ui, id); draw(`[data-id="edit-${id}"]`); } }));
      if (focus) body.querySelector(focus)?.focus();
    };
    draw();
    return [el('h2', {}, 'Sua família'), el('p', { class: 'muted' }, 'Quem sai deixa de aparecer em mensagens, eventos e lugares. Se voltar, vocês continuam de onde pararam.'), body, el('div', { class: 'modal-actions' }, button('Pronto', () => close(true), { cls: 'primary' }))];
  }, { cls: 'wide' }).then(() => ui.render());
}

/** Estado inicial da seção da criação: ninguém começa com ex nem com romance sem pedir. */
export const socialPick = () => ({ love: 'solteiro', ex: false, partner: null, family: [...START_FAMILY], people: {} });

/** Seção "Seu coração" da criação. Nome e aparência das pessoas ficam para o ZapZap, durante a partida. `cards` é o seletor padrão da tela. */
export function socialSection(pick, cards) {
  return el('section', { class: 'social-section' }, el('h2', {}, 'Seu coração'),
    cards(pick.love, (id) => { pick.love = id; }, Object.entries(LOVE).map(([id, name]) => [id, name, { solteiro: 'Conheça gente e decida: amizade, ficar ou namorar.', namorando: 'Com convites, planos e boletos a dois.', ficando: 'Ninguém definiu nada ainda.', casado: 'Rotina, carinho e louça na pia.', complicado: 'Nem você sabe explicar.', sem_interesse: 'Nenhuma paquera aparece. Amizades continuam.' }[id]]), 'love'),
    hasPartner(pick.love) ? [el('h3', {}, 'Com quem?'), cards(pick.partner ?? 'tanto', (id) => { pick.partner = id === 'tanto' ? null : id; }, [['tanto', 'Surpresa', 'O jogo sorteia alguém da cidade.'], ['mulher', 'Uma mulher'], ['homem', 'Um homem'], ['nb', 'Uma pessoa não binária']], 'partner')] : null,
    el('h3', {}, 'Você tem ex?'), cards(pick.ex ? 'sim' : 'nao', (id) => { pick.ex = id === 'sim'; }, [['nao', 'Não', 'Nenhum contato, mensagem ou evento de ex.'], ['sim', 'Sim', 'Pode mandar "oi sumido(a)" às 2h da manhã.']], 'ex'),
    el('p', { class: 'muted' }, icon('chat', 14), ' Você começa com alguns amigos e conhece gente nova pela cidade, diferente a cada partida. Com quem ficar ou namorar, você decide durante o jogo. No ZapZap, dá para mudar o nome e a aparência de cada pessoa.'));
}

/** A família nasce com o seu tom de pele. Quem quiser outra história edita pessoa por pessoa. */
const bornAs = (npc, pick, look) => ({ ...npc, ...pick.people[npc.id], look: pick.people[npc.id]?.look ?? { ...npc.look, skin: look.skin } });
export const familyPeople = (data, pick, look) => Object.fromEntries(data.npcs.filter((n) => n.id === 'mae' || pick.family.includes(n.id)).map((n) => [n.id, bornAs(n, pick, look)]));
/** Seção "Sua família" da criação. */
export function familySection(ui, pick, look, draw) {
  const person = (id) => bornAs(ui.data.npcs.find((n) => n.id === id), pick, look);
  return el('section', { class: 'family-section' }, el('h2', {}, 'Sua família'), el('p', { class: 'muted' }, 'Família é quem cuida. Escolha quem faz parte da sua: essas pessoas mandam mensagem, convidam, aparecem e pedem ajuda com o celular.'),
    familyRows({ list: pick.family, person,
      toggle: (id) => { pick.family = pick.family.includes(id) ? pick.family.filter((x) => x !== id) : [...pick.family, id]; ui.sound.play('click'); draw(`[data-id="has-${id}"]`); },
      edit: async (id) => { const draft = await editDialog(ui, id, person(id), 'O que você mudar aqui vale desde o primeiro dia.'); if (!draft) return; if (draft === 'reset') delete pick.people[id]; else pick.people[id] = { ...draft, name: cleanName(draft.name, person(id).name) }; draw(`[data-id="edit-${id}"]`); } }));
}
