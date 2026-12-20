export type Route =
  | { name: 'inicio' }
  | { name: 'caso'; id: string }
  | { name: 'revisao' }
  | { name: 'nivelamento' }
  | { name: 'perfil' };

const SIMPLE = ['revisao', 'nivelamento', 'perfil'] as const;

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'caso' && parts[1]) return { name: 'caso', id: decodeURIComponent(parts[1]) };
  const simple = SIMPLE.find((s) => s === parts[0]);
  if (simple && parts.length === 1) return { name: simple };
  return { name: 'inicio' };
}

export function routeToHash(r: Route): string {
  if (r.name === 'caso') return `#/caso/${encodeURIComponent(r.id)}`;
  if (r.name === 'inicio') return '#/';
  return `#/${r.name}`;
}
