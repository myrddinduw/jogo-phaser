/** Seção do Observatório na Home. Arquivo leve: a tela e as simulações só carregam ao abrir #/observatorio. */
import { routeToHash } from '../../app/router';

export function SecaoDoObservatorio() {
  return (
    <section className="district observatorio" id="observatorio">
      <h2>🔭 Observatório</h2>
      <p className="muted">Estatística por simulação, antes da fórmula: falso positivo, tamanho da amostra, teorema central do limite e um teste A/B nas ofertas do Banco Aurora. Você prevê, simula e depois vê a conta.</p>
      <a className="button" href={routeToHash({ name: 'observatorio' })}>Abrir o Observatório</a>
    </section>
  );
}
