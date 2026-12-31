/** Carrega os JSON. A versão de arquivo único já traz tudo em window.__CLT_SIMULATOR__. */
const FILES = ['config', 'jobs', 'activities', 'events', 'chats', 'invites', 'moods', 'gigs', 'items', 'npcs', 'achievements', 'interviews', 'help', 'stories', 'missions', 'talks', 'calendar', 'courses', 'traits', 'lives', 'trips', 'dreams'];

export async function loadData(base = 'data/') {
  if (globalThis.__CLT_SIMULATOR__) return globalThis.__CLT_SIMULATOR__;
  const parts = await Promise.all(FILES.map(async (name) => {
    const res = await fetch(`${base}${name}.json`);
    if (!res.ok) throw new Error(`Não foi possível carregar ${name}.json (${res.status}).`);
    return [name, await res.json()];
  }));
  return Object.fromEntries(parts);
}
