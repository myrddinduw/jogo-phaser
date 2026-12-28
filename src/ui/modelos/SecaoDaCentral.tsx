/** Seção da Home: o que é a Central de Modelos, quantas etapas você fez neste aparelho e o botão para abrir. */
import { useState } from 'react';
import { routeToHash } from '../../app/router';
import { armazenamento, ETAPAS_DA_CENTRAL, lerEtapasFeitas, NOME_DA_CENTRAL, TEXTO_DA_CENTRAL } from '../../modelos/central';

export function SecaoDaCentral() {
  const [feitas] = useState(() => lerEtapasFeitas(armazenamento()).length);
  return (
    <section className="district modelos-secao" id="modelos">
      <h2>📈 {NOME_DA_CENTRAL}</h2>
      <p className="muted">{TEXTO_DA_CENTRAL}</p>
      <p className="muted">{feitas} de {ETAPAS_DA_CENTRAL.length} etapas feitas · funciona no celular, por toque</p>
      <a className="button" href={routeToHash({ name: 'modelos' })}>Abrir a Central de Modelos</a>
    </section>
  );
}
