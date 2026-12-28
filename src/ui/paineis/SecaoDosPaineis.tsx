/** Seção dos Painéis na Home. Arquivo leve: a tela, os pedidos e as séries só carregam ao abrir #/paineis. */
import { useState } from 'react';
import { routeToHash } from '../../app/router';
import { armazenamento, IDS_DOS_PEDIDOS, lerPedidosFeitos } from '../../paineis/feitos';

export const TEXTO_DOS_PAINEIS = 'Cada área do Banco Aurora pede um painel, como num Power BI: você escolhe a medida, a dimensão e o tipo de gráfico, entrega e o jogo critica. Depois, a escolha recomendada aparece ao lado de um exemplo que engana: eixo cortado, pizza de 12 fatias, média sem contagem, soma de taxas.';

export function SecaoDosPaineis() {
  const [feitos] = useState(() => lerPedidosFeitos(armazenamento()).length);
  return (
    <section className="district paineis-secao" id="paineis">
      <h2>🧩 Painéis</h2>
      <p className="muted">{TEXTO_DOS_PAINEIS}</p>
      <p className="muted">{feitos} de {IDS_DOS_PEDIDOS.length} pedidos feitos · funciona no celular, por toque</p>
      <a className="button" href={routeToHash({ name: 'paineis' })}>Abrir os Painéis</a>
    </section>
  );
}
