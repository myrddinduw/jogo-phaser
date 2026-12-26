import type { Progress } from '../progress/model';
import type { EstadoCarreira } from '../progress/carreira';

/** Textos da casca do AuroraOS que dependem de hora ou do progresso (funções puras, testadas). */

export function saudacao(now: Date): string {
  const h = now.getHours();
  return h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite';
}

const DIAS = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'];
const MESES = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
const dois = (n: number) => String(n).padStart(2, '0');

/** Relógio da barra de tarefas: hora e data locais (`iso` vai no atributo datetime). */
export function relogio(now: Date): { hora: string; data: string; iso: string } {
  const hora = `${dois(now.getHours())}:${dois(now.getMinutes())}`;
  return {
    hora,
    data: `${DIAS[now.getDay()]}, ${now.getDate()} ${MESES[now.getMonth()]}`,
    iso: `${now.getFullYear()}-${dois(now.getMonth() + 1)}-${dois(now.getDate())}T${hora}`,
  };
}

/** Quem ainda não tem registro de caso nem nivelamento vê o convite ao nivelamento no login. */
export function primeiraVez(p: Progress): boolean {
  return Object.keys(p.records).length === 0 && !p.placement;
}

export function tituloDoSelo(e: Pick<EstadoCarreira, 'fase' | 'cargo' | 'selo'>): string {
  return `Ambiente: ${e.selo} · Fase ${e.fase} · ${e.cargo}`;
}
