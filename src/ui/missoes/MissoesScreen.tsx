/** Missões de dados no site e no celular: a lista (`#/missoes` e a seção da Home) e o aviso de Portal fechado. */
import { allCases, allMissoes } from '../../content/index';
import { ROTULO_AMBIENTE } from '../../content/schema';
import { comoAbrirMissoes } from '../../progress/carreira';
import { resumoDasMissoes } from '../../progress/missoes';
import type { Progress } from '../../progress/model';
import { useProgress } from '../../progress/useProgress';
import { routeToHash } from '../../app/router';
import { Stars } from '../Stars';

/** "Para abrir o Portal de Dados: …" com a barra do caminho. */
export function PortalFechado({ texto, fracao }: { texto: string; fracao: number }) {
  return (
    <div className="como-abrir missoes-trancadas">
      <p>{texto}</p>
      <span className="bar" role="img" aria-label={`${Math.round(fracao * 100)}% do caminho`}><span style={{ width: `${fracao * 100}%` }} /></span>
    </div>
  );
}

/** Os chamados em ordem: título, chamado, remetente, ambiente e estrelas; no celular, as de SQL ficam com 📌. */
export function ListaDeMissoes({ progress, light }: { progress: Progress; light: boolean }) {
  const lista = resumoDasMissoes(progress, allMissoes(), light);
  if (lista.length === 0) return <p className="muted">Nenhum chamado aberto no momento.</p>;
  return (
    <ol className="case-list missoes-lista">
      {lista.map((m) => (
        <li key={m.id}>
          <a href={routeToHash({ name: 'missao', id: m.id })} className={m.paraComputador ? 'desk' : undefined}>
            <span className="case-title">{m.titulo}</span>
            <span className="muted">{m.chamado} · {m.remetente} · {ROTULO_AMBIENTE[m.ambiente]}{m.paraComputador ? ' · 📌 para o computador' : ''}</span>
            <Stars n={m.estrelas} />
          </a>
        </li>
      ))}
    </ol>
  );
}

export const TEXTO_MISSOES = 'Chamados das áreas do banco: pedidos de acesso, painéis com problema e cargas para validar, com as tabelas do Portal de Dados.';

export default function MissoesScreen({ light }: { light: boolean }) {
  const { progress } = useProgress();
  const como = comoAbrirMissoes(progress, allCases());
  return (
    <section className="district missoes">
      <h2>{como.aberto ? '📨' : '🔒'} Missões de dados</h2>
      <p className="muted">{TEXTO_MISSOES}</p>
      {como.aberto ? <ListaDeMissoes progress={progress} light={light} /> : <PortalFechado texto={como.texto} fracao={como.fracao} />}
      {light && como.aberto && <p className="muted">Versão leve: as missões só de escolha jogam aqui; as com 📌 pedem consultas no computador.</p>}
      <p><a href="#/">Voltar ao início</a></p>
    </section>
  );
}
