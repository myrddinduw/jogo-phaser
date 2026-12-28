/**
 * Painéis (#/paineis e a janela `paineis` do AuroraOS): cada área do Banco Aurora pede um painel; você escolhe a
 * medida, a dimensão, o gráfico e, quando cabe, a ordenação, o eixo no zero e a contagem ao lado. Ao entregar, o jogo
 * critica e mostra lado a lado a escolha recomendada e um exemplo que engana. Séries prontas (dadosPaineis.ts): sem
 * DuckDB, sem .wasm, roda no celular por toque. Só o contador de pedidos feitos fica no aparelho.
 */
import { useState } from 'react';
import {
  armazenamento, controlesQueCabem, criticar, escolhaInicial, FONTE_POWER_BI, lerPedidosFeitos, marcarPedidoFeito, ORDENACOES,
  PEDIDOS, ROTULO_GRAFICO, TEXTO_DO_VEREDITO, type Comentario, type Escolha, type Pedido,
} from '../../paineis/paineis';
import { GraficoPainel } from './GraficoPainel';
import { TEXTO_DOS_PAINEIS } from './SecaoDosPaineis';
import './paineis.css';

const ROTULO_NIVEL: Record<Comentario['nivel'], string> = { grave: 'Grave', aviso: 'Atenção', dica: 'Dica' };

function Grupo<T extends string>({ nome, opcoes, valor, onEscolher }: { nome: string; opcoes: { id: T; rotulo: string }[]; valor: T; onEscolher: (v: T) => void }) {
  return (
    <fieldset className="paineis-grupo">
      <legend>{nome}</legend>
      <div className="options paineis-opcoes" role="radiogroup" aria-label={nome}>
        {opcoes.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={valor === o.id}
            className={`option paineis-opcao${valor === o.id ? ' selected' : ''}`} onClick={() => onEscolher(o.id)}>{o.rotulo}</button>
        ))}
      </div>
    </fieldset>
  );
}

function Comentarios({ lista }: { lista: Comentario[] }) {
  return (
    <ul className="paineis-comentarios">
      {lista.map((c) => <li key={c.regra} className={`paineis-comentario paineis-${c.nivel}`} data-regra={c.regra}><strong>{ROTULO_NIVEL[c.nivel]}:</strong> {c.texto}</li>)}
    </ul>
  );
}

function Montagem({ pedido, escolha, mudar }: { pedido: Pedido; escolha: Escolha; mudar: (e: Partial<Escolha>) => void }) {
  const cabe = controlesQueCabem(pedido, escolha);
  return (
    <div className="paineis-montagem">
      <Grupo nome="Medida" opcoes={pedido.medidas.map((m) => ({ id: m.id, rotulo: m.rotulo }))} valor={escolha.medida} onEscolher={(medida) => mudar({ medida })} />
      <Grupo nome="Dimensão" opcoes={pedido.dimensoes.map((d) => ({ id: d.id, rotulo: d.rotulo }))} valor={escolha.dimensao} onEscolher={(dimensao) => mudar({ dimensao })} />
      <Grupo nome="Tipo de gráfico" opcoes={pedido.graficos.map((g) => ({ id: g, rotulo: ROTULO_GRAFICO[g] }))} valor={escolha.grafico} onEscolher={(grafico) => mudar({ grafico })} />
      {cabe.ordenacao && <Grupo nome="Ordenação" opcoes={[...ORDENACOES]} valor={escolha.ordenacao} onEscolher={(ordenacao) => mudar({ ordenacao })} />}
      {(cabe.eixoZero || cabe.contagem) && (
        <div className="paineis-marcas">
          {cabe.eixoZero && <label className="paineis-marca"><input type="checkbox" checked={escolha.eixoZero} onChange={(ev) => mudar({ eixoZero: ev.target.checked })} /> Eixo começa no zero</label>}
          {cabe.contagem && <label className="paineis-marca"><input type="checkbox" checked={escolha.mostrarContagem} onChange={(ev) => mudar({ mostrarContagem: ev.target.checked })} /> Mostrar a contagem ao lado</label>}
        </div>
      )}
    </div>
  );
}

const mesma = (a: Escolha, b: Escolha) => (Object.keys(a) as (keyof Escolha)[]).every((k) => a[k] === b[k]);

function Contraste({ pedido }: { pedido: Pedido }) {
  const engana = criticar(pedido, pedido.armadilha.escolha).comentarios.filter((c) => c.regra === pedido.armadilha.regra);
  return (
    <div className="paineis-contraste">
      <section className="paineis-lado" aria-labelledby={`pn-rec-${pedido.id}`}>
        <h4 id={`pn-rec-${pedido.id}`}>✓ A escolha recomendada</h4>
        <GraficoPainel pedido={pedido} escolha={pedido.recomendado} id={`pn-rec-g-${pedido.id}`} />
        {pedido.explicacao.map((t) => <p key={t}>{t}</p>)}
      </section>
      <section className="paineis-lado" aria-labelledby={`pn-neg-${pedido.id}`}>
        <h4 id={`pn-neg-${pedido.id}`}>✗ O exemplo que engana</h4>
        <GraficoPainel pedido={pedido} escolha={pedido.armadilha.escolha} id={`pn-neg-g-${pedido.id}`} />
        <Comentarios lista={engana} />
      </section>
    </div>
  );
}

function TelaDoPedido({ pedido, aoEntregar, proximo }: { pedido: Pedido; aoEntregar: () => void; proximo: (() => void) | null }) {
  const [escolha, setEscolha] = useState<Escolha>(() => escolhaInicial(pedido));
  const [entregue, setEntregue] = useState<Escolha | null>(null);
  const critica = entregue && criticar(pedido, entregue);
  const entregar = () => { setEntregue(escolha); aoEntregar(); };
  return (
    <section className="district paineis-pedido" id="paineis-pedido" data-pedido={pedido.id} aria-labelledby="paineis-pedido-h">
      <p className="muted">Pedido {pedido.numero} de {PEDIDOS.length} · {pedido.area}</p>
      <h3 id="paineis-pedido-h">{pedido.titulo}</h3>
      <p className="paineis-pergunta">{pedido.pergunta}</p>
      <Montagem pedido={pedido} escolha={escolha} mudar={(e) => setEscolha((x) => ({ ...x, ...e }))} />
      <h4>Seu painel</h4>
      <GraficoPainel pedido={pedido} escolha={escolha} id={`pn-seu-${pedido.id}`} />
      {(!entregue || !mesma(entregue, escolha)) && (
        <button type="button" className="primary paineis-entregar" onClick={entregar}>{entregue ? 'Entregar de novo' : 'Entregar o painel'}</button>
      )}
      {critica && (
        <div className="paineis-critica" aria-live="polite">
          <p className={`paineis-veredito paineis-veredito-${critica.veredito}`}><strong>{TEXTO_DO_VEREDITO[critica.veredito]}</strong></p>
          {critica.comentarios.length > 0 ? <Comentarios lista={critica.comentarios} /> : <p>Nada a apontar: medida, dimensão e gráfico respondem à pergunta sem enganar o olho.</p>}
          <h4>Compare os dois painéis</h4>
          <Contraste pedido={pedido} />
          {proximo && <button type="button" className="paineis-proximo" onClick={proximo}>Próximo pedido →</button>}
        </div>
      )}
    </section>
  );
}

export default function PaineisScreen({ light }: { light: boolean }) {
  const [atual, setAtual] = useState(0);
  const [feitos, setFeitos] = useState(() => lerPedidosFeitos(armazenamento()));
  const pedido = PEDIDOS[atual];
  const irPara = (i: number) => {
    setAtual(i);
    document.getElementById('paineis-pedido')?.scrollIntoView?.({ block: 'start' });
  };
  return (
    <div className="paineis">
      <section className="district">
        <h2>🧩 Painéis</h2>
        <p className="muted">{TEXTO_DOS_PAINEIS}</p>
        <p className="muted paineis-contador">{feitos.length} de {PEDIDOS.length} pedidos feitos neste aparelho</p>
        {light && <p className="muted">Versão leve: os painéis usam números já calculados do Banco Aurora, sem baixar o banco.</p>}
        <div className="paineis-lista" role="group" aria-label="Pedidos">
          {PEDIDOS.map((p, i) => (
            <button key={p.id} type="button" className={`chip${i === atual ? ' on' : ''}`} aria-pressed={i === atual} onClick={() => irPara(i)}>
              {p.numero}. {p.titulo}{feitos.includes(p.id) ? ' ✓' : ''}
            </button>
          ))}
        </div>
      </section>
      <TelaDoPedido key={pedido.id} pedido={pedido}
        aoEntregar={() => setFeitos(marcarPedidoFeito(armazenamento(), pedido.id))}
        proximo={atual + 1 < PEDIDOS.length ? () => irPara(atual + 1) : null} />
      <p className="muted paineis-fontes">
        Fonte conferida em {FONTE_POWER_BI.conferida}: <a href={FONTE_POWER_BI.url} target="_blank" rel="noopener noreferrer">{FONTE_POWER_BI.nome}</a> —{' '}
        {FONTE_POWER_BI.resumo} As demais regras (eixo de barras no zero, contagem ao lado da média e da taxa, nada de somar
        taxas, cuidado com dois eixos, até 6 fatias e até 30 itens) são regras práticas. Dados 100% sintéticos.
      </p>
      <p><a href="#/">Voltar ao início</a></p>
    </div>
  );
}
