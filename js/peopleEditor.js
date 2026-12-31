/** Quem está na vida do jogador: a vida amorosa, na criação, e nome e aparência de cada pessoa, pelo ZapZap. */
import { avatar, el, button } from './dom.js';
import { icon } from './art.js';
import { LOOKS, fitLook, optionsFor } from './look.js';
import { GENDERS, LOVE, NAME_MAX, hasPartner, TREATS, cleanName, originalOf } from './people.js';

export const LOOK_LABELS = { skin: 'Tom de pele', hair: 'Cabelo', hairColor: 'Cor do cabelo', face: 'Rosto', body: 'Corpo', outfit: 'Roupa', acc: 'Acessório' };
/** Próxima opção de uma parte do visual, dentro do que combina com o gênero. */
export const nextLook = (gender, key, now, d) => { const list = optionsFor(gender, key); const at = list.indexOf(now); return at < 0 ? list[0] : list[(at + d + list.length) % list.length]; };

/**
 * Campos de uma pessoa. `draft` é alterado no lugar. Trocar o gênero ajusta o visual às opções dele.
 * Nada aqui mexe na partida: quem salva é quem abriu o editor.
 */
function personFields(draft, id) {
  const face = el('div', { class: 'person-face' });
  const paint = () => face.replaceChildren(avatar(draft.look, 88));
  const shows = [];
  const cycle = (key) => {
    const names = LOOKS[key];
    const value = names[0].startsWith('#') ? el('i', { class: 'swatch' }) : el('b', {});
    const show = () => { if (value.tagName === 'I') value.style.background = names[draft.look[key]]; else value.textContent = names[draft.look[key]]; };
    const move = (d) => { draft.look[key] = nextLook(draft.gender, key, draft.look[key], d); show(); paint(); };
    show(); shows.push(show);
    return el('div', { class: 'cycle' }, el('span', {}, LOOK_LABELS[key]), el('button', { type: 'button', 'aria-label': `${LOOK_LABELS[key]}: anterior`, onClick: () => move(-1) }, '‹'), value, el('button', { type: 'button', 'aria-label': `${LOOK_LABELS[key]}: próximo`, onClick: () => move(1) }, '›'));
  };
  const select = (label, key, list, then) => el('label', { class: 'field' }, label, el('select', { data: { id: `${id}-${key}` }, onChange: (e) => { draft[key] = e.target.value; then?.(); } }, Object.entries(list).map(([v, t]) => el('option', { value: v, selected: draft[key] === v }, t))));
  paint();
  return el('div', { class: 'person-edit' }, face, el('div', { class: 'grow' },
    el('div', { class: 'grid-fields' },
      el('label', { class: 'field' }, 'Nome', el('input', { type: 'text', maxLength: NAME_MAX, value: draft.name, autocomplete: 'off', data: { id: `${id}-name` }, onInput: (e) => { draft.name = e.target.value; } })),
      select('Como tratar', 'treat', TREATS), select('Gênero', 'gender', GENDERS, () => { draft.look = fitLook(draft.look, draft.gender); shows.forEach((f) => f()); paint(); })),
    Object.keys(LOOK_LABELS).map(cycle)));
}

const draftOf = (person) => ({ name: person.name, treat: person.treat, gender: person.gender, look: { body: 0, face: 0, ...person.look } });

/** Janela de edição durante a partida. Afinidade, personalidade e histórico não mudam. */
export async function editPerson(ui, id) {
  const base = originalOf(ui.game.state, ui.data, id);
  const draft = draftOf(ui.game.person(id));
  const answer = await ui.dialog((close) => [el('h2', {}, `Editar ${ui.game.person(id).name}`), el('p', { class: 'muted' }, 'Muda só o nome, o tratamento e a aparência. Afinidade, histórico e jeito de ser continuam iguais.'),
    personFields(draft, id),
    el('div', { class: 'modal-actions' }, button('Voltar', () => close(null), { cls: 'ghost' }), button('Como era no jogo', () => close('reset'), { cls: 'ghost' }), button('Salvar', () => close('save'), { cls: 'primary' }))], { cls: 'wide' });
  if (!answer) return;
  if (answer === 'save' && !cleanName(draft.name)) ui.toast(`Sem nome não dá. Continua ${base.name}.`);
  ui.game.personalize(id, answer === 'reset' ? {} : draft);
  ui.render();
}

/** Estado inicial da seção da criação: ninguém começa com ex nem com romance sem pedir. */
export const socialPick = () => ({ love: 'solteiro', ex: false, partner: null });

/** Seção "Seu coração" da criação. Nome e aparência das pessoas ficam para o ZapZap, durante a partida. `cards` é o seletor padrão da tela. */
export function socialSection(pick, cards) {
  return el('section', { class: 'social-section' }, el('h2', {}, 'Seu coração'),
    cards(pick.love, (id) => { pick.love = id; }, Object.entries(LOVE).map(([id, name]) => [id, name, { solteiro: 'Conheça gente e decida: amizade, ficar ou namorar.', namorando: 'Com convites, planos e boletos a dois.', ficando: 'Ninguém definiu nada ainda.', casado: 'Rotina, carinho e louça na pia.', complicado: 'Nem você sabe explicar.', sem_interesse: 'Nenhuma paquera aparece. Amizades continuam.' }[id]]), 'love'),
    hasPartner(pick.love) ? [el('h3', {}, 'Com quem?'), cards(pick.partner ?? 'tanto', (id) => { pick.partner = id === 'tanto' ? null : id; }, [['tanto', 'Surpresa', 'O jogo sorteia alguém da cidade.'], ['mulher', 'Uma mulher'], ['homem', 'Um homem'], ['nb', 'Uma pessoa não binária']], 'partner')] : null,
    el('h3', {}, 'Você tem ex?'), cards(pick.ex ? 'sim' : 'nao', (id) => { pick.ex = id === 'sim'; }, [['nao', 'Não', 'Nenhum contato, mensagem ou evento de ex.'], ['sim', 'Sim', 'Pode mandar "oi sumido(a)" às 2h da manhã.']], 'ex'),
    el('p', { class: 'muted' }, icon('chat', 14), ' Você começa com alguns amigos e conhece gente nova pela cidade, diferente a cada partida. Com quem ficar ou namorar, você decide durante o jogo. No ZapZap, dá para mudar o nome e a aparência de cada pessoa.'));
}
