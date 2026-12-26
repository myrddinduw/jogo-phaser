/** `#/missao/<id>`: a missão na tela de caso, ou o que falta para abrir o Portal, ou "Missão não encontrada". */
import { allCases, allMissoes } from '../../content/index';
import { useProgress } from '../../progress/useProgress';
import { routeToHash } from '../../app/router';
import { CaseScreen } from '../CaseScreen';
import { PortalFechado } from './MissoesScreen';
import { estadoDaTelaDeMissao } from './telaDeMissao';

export default function MissaoScreen({ id, light }: { id: string; light: boolean }) {
  const { progress } = useProgress();
  const estado = estadoDaTelaDeMissao(id, progress, allCases(), allMissoes());
  if (estado.tipo === 'missao') return <CaseScreen key={id} id={id} light={light} />;
  if (estado.tipo === 'desconhecida') {
    return (
      <section className="district missoes">
        <h2>Missão não encontrada.</h2>
        <p className="muted">Confira o link ou escolha um chamado na lista.</p>
        <p><a className="button" href={routeToHash({ name: 'missoes' })}>Ver as missões</a> <a href="#/">Voltar ao início</a></p>
      </section>
    );
  }
  return (
    <section className="district missoes trancado">
      <h2>🔒 Missões de dados</h2>
      <p className="muted">Esta missão faz parte do Portal de Dados, que ainda está fechado.</p>
      <PortalFechado texto={estado.texto} fracao={estado.fracao} />
      <p><a href="#/">Voltar ao início</a></p>
    </section>
  );
}
