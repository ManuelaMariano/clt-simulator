/** Espia: a rede do bairro. Mostra as novidades reais dos outros e deixa contar as suas. As regras ficam em feed.js. */
import { avatar, el, button } from './dom.js';
import { icon } from './art.js';
import { TONES, postable, timeline } from './feed.js';
import { isKnown } from './people.js';
import { POSTS } from './gameEngine.js';
import { dateText } from './lifeApp.js';

const PAGE = 12;
export function renderFeed(ph) {
  const { s, ui } = ph, say = (t) => ui.game.say(t), list = timeline(s), n = ph.view?.n ?? PAGE;
  const post = (x) => {
    const mine = x.who === 'eu', who = mine ? null : ui.game.person(x.who);
    return el('article', { class: `post ${x.tone === 'ruim' ? 'sad' : ''}`, data: { post: x.id } }, el('header', {}, avatar(mine ? s.look : who.look, 36), el('div', { class: 'grow' }, el('strong', {}, mine ? s.name : who.name), el('small', {}, dateText(x.on)))), el('p', {}, say(x.post)),
      mine ? el('small', {}, `${x.likes} curtidas${x.fans?.length ? `, incluindo ${x.fans.map((id) => ui.game.person(id).name).join(' e ')}` : ''}`) : isKnown(s, x.who) ? el('div', { class: 'post-acts' },
        x.liked ? el('span', { class: 'tag' }, icon('heart', 14), ' Curtiu') : button('Curtir', () => ui.run(() => ui.game.life('like', x.id), { quiet: true }), { cls: 'small', ico: 'heart' }),
        x.replied ? el('p', { class: 'mine' }, `Você: ${x.replied}`) : ph.view?.reply === x.id ? el('div', { class: 'replies' }, TONES.map((t) => el('button', { type: 'button', class: 'reply', data: { tone: t.id }, onClick: () => ui.run(() => ui.game.life('comment', x.id, t.id), { quiet: true, sfx: 'phone', then: () => { ph.view = n > PAGE ? { n } : null; ui.renderPhone(); } }) }, el('span', {}, (x.tone === 'ruim' ? t.ruim : t.bom)[0]), el('small', {}, t.name)))) : button('Comentar', () => { ph.view = { reply: x.id, n }; ui.renderPhone(); }, { cls: 'small' }),
        button('Mensagem', () => ph.open('zap', { npc: x.who }), { cls: 'small ghost' })) : null);
  };
  const moments = postable(s);
  return [s.posted ? el('p', { class: 'muted' }, 'Você já publicou hoje. Mantenha o mistério.') : el('details', { class: 'explain', open: !!ph.view?.write }, el('summary', {}, 'Publicar alguma coisa'),
    moments.length ? [el('small', {}, 'Do que você viveu nos últimos dias:'), moments.map((c) => ph.act(say(c.text), () => ui.game.life('share', c.on, c.text), { cls: 'small wide', sfx: 'phone', showText: true }))] : null, el('small', {}, 'Ou qualquer coisa:'), POSTS.map((x) => ph.act(x.text, () => ui.game.post(x.id), { cls: 'small wide ghost', sfx: 'phone', showText: true }))),
  list.length ? list.slice(0, n).map(post) : el('p', { class: 'result' }, 'Ninguém contou nada ainda. Quando a vida dos seus amigos andar, aparece aqui.'), list.length > n ? button('Ver mais antigas', () => { ph.view = { n: n + PAGE }; ui.renderPhone(); }, { cls: 'small wide' }) : null];
}
