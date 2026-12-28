/** Painéis (ideia 13): ponto único de importação da lógica pura. */
export * from './tipos';
export { escolhaInicial, FONTE_POWER_BI, GRAFICOS, PEDIDOS, pedidoPorId, ROTULO_GRAFICO } from './pedidos';
export {
  controlesQueCabem, corteDoEixo, criticar, descricaoDoPainel, dimensaoDe, fmtValor, MAX_FATIAS, MAX_ITENS, medidaDe, MIN_GRUPO,
  ORDENACOES, REGRAS, serieDe, serieOrdenada, TEXTO_DO_VEREDITO, textosDosPaineis, type Contexto,
} from './critica';
export { armazenamento, CHAVE_PAINEIS_FEITOS, IDS_DOS_PEDIDOS, lerPedidosFeitos, marcarPedidoFeito } from './feitos';
