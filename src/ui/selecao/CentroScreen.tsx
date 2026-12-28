import { ROTULOS } from '../../aptidao';
import { tempoRestante } from '../../aptidao/simulado';
import { localDay } from '../../progress/model';
import { useProgress } from '../../progress/useProgress';
import { allSelecaoCases } from '../../selecao/cases';
import { resumoSelecao } from '../../selecao/centro';
import { carregarSimulado } from './testes/estadoSalvo';
import { carregarSimuladoTecnico } from './tecnica/estadoSalvo';
import { tempoRestanteTecnico } from '../../selecao/simuladoTecnico';
import { simuladosTecnicosRecentes } from '../../selecao/historicoTecnico';
import './centro.css';

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Centro de Seleção (#/selecao): as três salas da Trilha de Seleção, cada uma com um resumo. */
export default function CentroScreen() {
  const { progress } = useProgress();
  const hoje = localDay(new Date());
  const r = resumoSelecao(progress, hoje, allSelecaoCases());
  const salvo = carregarSimulado();
  const andamento = salvo && !salvo.entregue && tempoRestante(salvo, Date.now()) > 0 ? salvo : null;
  const tecnico = carregarSimuladoTecnico();
  const tecnicoAndamento = tecnico && !tecnico.entregue && tempoRestanteTecnico(tecnico, Date.now()) > 0;
  const ultimoTecnico = simuladosTecnicosRecentes(progress.simuladosTecnicos)[0];

  return (
    <section className="centro">
      <header>
        <h2>🏢 Centro de Seleção</h2>
        <p className="muted">Preparação para processos seletivos de estágio e trainee: testes de raciocínio, estudos de caso
          e entrevista. Um pouco por dia entra na sua Sessão de hoje.</p>
      </header>
      <ul className="centro-salas">
        <li>
          <a href="#/selecao/testes">
            <span className="centro-icone" aria-hidden="true">⏱️</span>
            <span className="centro-texto">
              <strong>Sala de Testes</strong>
              <span className="muted">Sequências, matrizes, porcentagem, tabelas, lógica, dedução, velocidade e métricas de modelo.</span>
              <span className="centro-resumo">
                <span>{andamento ? `Simulado de ${andamento.tipo} min em andamento: continue de onde parou.`
                  : r.pontoFraco ? `Ponto fraco da semana: ${ROTULOS[r.pontoFraco]}. Próximo passo: treinar essa categoria.`
                  : r.respostasSemana > 0 ? `${plural(r.respostasSemana, 'resposta', 'respostas')} na semana. Próximo passo: um simulado de 10 min.`
                  : 'Próximo passo: um simulado de 10 min para achar o seu ponto fraco.'}</span>
                {r.revisoesApt > 0 && <span>🔁 {plural(r.revisoesApt, 'revisão vence', 'revisões vencem')} hoje (na Revisão).</span>}
              </span>
            </span>
          </a>
        </li>
        <li>
          <a href="#/selecao/cases">
            <span className="centro-icone" aria-hidden="true">📊</span>
            <span className="centro-texto">
              <strong>Sala de Cases</strong>
              <span className="muted">Estudos de caso: entender o pedido, estimar, ir aos dados e recomendar.</span>
              <span className="centro-resumo">
                <span>Cases resolvidos: <strong>{r.casesResolvidos}/{r.casesTotal}</strong></span>
                <span className="bar" aria-hidden="true"><span style={{ width: `${(100 * r.casesResolvidos) / Math.max(1, r.casesTotal)}%` }} /></span>
              </span>
            </span>
          </a>
        </li>
        <li>
          <a href="#/selecao/entrevista">
            <span className="centro-icone" aria-hidden="true">🎤</span>
            <span className="centro-texto">
              <strong>Sala de Entrevista</strong>
              <span className="muted">Histórias no formato STAR, respostas de 2 minutos e cartões técnicos.</span>
              <span className="centro-resumo">
                <span>{plural(r.historias, 'história salva', 'histórias salvas')}</span>
                <span>{r.cartoesVencidos > 0
                  ? `🔁 ${plural(r.cartoesVencidos, 'cartão técnico vencido', 'cartões técnicos vencidos')} para revisar`
                  : `${plural(r.cartoesVistos, 'cartão técnico estudado', 'cartões técnicos estudados')}, nenhum vencido`}</span>
              </span>
            </span>
          </a>
        </li>
        <li>
          <a href="#/selecao/entrevista-tecnica">
            <span className="centro-icone" aria-hidden="true">🧑‍💻</span>
            <span className="centro-texto">
              <strong>Simulado de entrevista técnica</strong>
              <span className="muted">30 minutos, opcional: 2 questões de SQL, 1 conceito de estatística e 1 case curto, com relatório do que revisar.</span>
              <span className="centro-resumo">
                <span>{tecnicoAndamento ? 'Simulado em andamento: continue de onde parou.'
                  : ultimoTecnico ? `Último: ${ultimoTecnico.itens.filter((i) => i.resultado === 'certo').length} de ${ultimoTecnico.itens.length} certos.`
                  : 'Próximo passo: o primeiro simulado, quando você tiver 30 minutos livres.'}</span>
              </span>
            </span>
          </a>
        </li>
      </ul>
      <p><a href="#/">← Voltar ao início</a></p>
    </section>
  );
}
