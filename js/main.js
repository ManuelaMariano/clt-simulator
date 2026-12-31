/** Ponto de entrada: carrega os dados, prepara os serviços e abre o menu. */
import { loadData } from './dataLoader.js';
import { SaveSystem } from './saveSystem.js';
import { Sound } from './audio.js';
import { UI } from './ui.js';

/** Alguns navegadores bloqueiam o LocalStorage; nesse caso o jogo roda só na memória. */
function safeStorage() {
  try { localStorage.setItem('sobrou-mes:teste', '1'); localStorage.removeItem('sobrou-mes:teste'); return localStorage; }
  catch { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), temporary: true }; }
}

async function main() {
  const root = document.getElementById('app');
  try {
    const data = await loadData();
    const storage = safeStorage();
    const saves = new SaveSystem(data, storage);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const settings = saves.readJson('settings', { sfx: 60, music: 30, motion: !calm, bigText: false });
    settings.tips ??= true;
    const sound = new Sound(settings);
    const ui = new UI({ root, data, saves, settings, sound, achievements: saves.readJson('achievements', {}) });
    addEventListener('pointerdown', () => sound.unlock());
    // Clique duplo: a tela muda no primeiro clique, e o segundo não pode acertar o que apareceu no lugar
    let lastClick = 0;
    addEventListener('click', (e) => {
      const now = performance.now();
      if (e.detail > 1 && now - lastClick < 350 && !e.target.closest('.keys, .cycle, .pair')) { e.preventDefault(); e.stopPropagation(); return; }
      lastClick = now;
    }, true);
    addEventListener('keydown', (e) => {
      sound.unlock();
      if (ui.current !== 'game' || (ui.busy && !ui.playing) || document.querySelector('dialog[open]') || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (ui.tour) return;
      const key = e.key.toLowerCase();
      if (key === 'c') ui.togglePhone();
      if (key === 'p') ui.autopilot();
      if (key === 'e') ui.moodAlbum();
      const open = { m: 'mapa', j: 'missoes', i: 'mochila', v: 'voce', h: 'agora', l: 'lista' }[key];
      if (open) ui.open(open);
      const move = { arrowup: [-0.7, -0.7], w: [-0.7, -0.7], arrowdown: [0.7, 0.7], s: [0.7, 0.7], arrowleft: [-0.7, 0.7], a: [-0.7, 0.7], arrowright: [0.7, -0.7], d: [0.7, -0.7] }[key];
      if (move && !ui.phoneOpen) { e.preventDefault(); ui.step(...move); }
      if (key === 'escape') { if (ui.phoneOpen) ui.togglePhone(false); else ui.pause(); }
    });
    ui.loading(() => ui.menu());
    if (storage.temporary) ui.toast('Este navegador não permite salvar. Exporte a partida antes de fechar.', 'bad');
  } catch (error) {
    console.error(error);
    const p = document.createElement('p');
    p.className = 'fatal';
    p.textContent = location.protocol === 'file:' ? 'Abrindo direto do arquivo, o navegador bloqueia os dados do jogo. Use clt-simulator-jogar.html ou siga o README para abrir com um servidor local.' : `Não consegui carregar o jogo. Recarregue a página. (${error.message})`;
    root.replaceChildren(p);
  }
}
main();
