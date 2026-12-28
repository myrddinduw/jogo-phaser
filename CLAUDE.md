# Detetive de Dados

Jogo web para aprender SQL → Python → ciência de dados até o nível pleno, com casos de um banco fictício
(Banco Aurora). Design: `docs/superpowers/specs/2026-12-20-detetive-de-dados-design.md`.
Quem mantém o projeto trabalha em sessões na nuvem e continua pelo celular: responda em **português**.

## Comandos
- `npm run dev` — servidor de desenvolvimento (porta 5173)
- `npm test` — testes (Vitest): lógica, motor SQL e **todo o conteúdo** (roda cada consulta oficial no DuckDB)
- `npm run typecheck` · `npm run build`
- `npm run e2e` — build + testes de ponta a ponta no Chromium (computador e celular): `tests/e2e/smoke.cjs` (casos do D1, do D2 e do D3: d2-14 e d3-15 em duas etapas, Câmara trancada e aberta no
  mapa, d3-02 com duas mini-tabelas no celular, trava do produto acidental; missões de dados: Portal fechado e "Missão
  não encontrada" sem progresso, seção da Home, m-02 inteira no computador e "Próxima missão →", última decisão do
  m-04 revelada, m-01 só de escolha no celular sem `.wasm`; trilha expressa: seção da Home, `#/expressa`, x-01 resolvido
  fora da revisão e a trilha com 📌 no celular sem `.wasm`; revisão de código: seção da Home, `#/revisao-codigo` sem
  colidir com `#/revisao`, r-04 com linha certa marcada e comentário errado (2 ★) e r-06 inteiro no celular sem `.wasm`; modo Seleção: ligar, Dia 1 de 14 com 4 itens, pausar e
  retomar, a questão da Sala de Testes feita, o widget do AuroraOS e o celular; Central de Modelos: seção da Home, as 5
  etapas no computador e a etapa 1 por toque no celular sem `.wasm`; Observatório: seção da Home, os 4 experimentos e o
  toque no celular sem `.wasm`; Simulado de entrevista técnica em `tests/e2e/simuladoTecnico.cjs`, com o relógio do
  Playwright (`page.clock`): SQL certo na base B, case errado, pausa que congela o relógio, tempo esgotado, relatório,
  histórico no progresso e o seguinte sem repetir; no celular, as SQL viram escolhas, sem `.wasm`; Painéis: seção da Home,
  recomendada do pedido 1, eixo cortado do pedido 3, contador local e o cartão do pedido 4 por toque no celular sem `.wasm`) e
  `tests/e2e/trilha.cjs` (Trilha de Seleção: Centro com as três salas e o Simulado de entrevista técnica, simulado, case com SQL, história STAR, cartão técnico, modo leve) e
  `tests/e2e/os.cjs` (AuroraOS: casca, atalhos, ponte de rotas (com `#/revisao-codigo` e r-01 resolvido no Correio), menu Iniciar, alvos de toque do Clássico e o expediente completo em 1280×720 e 1920×1080 nos três
  temas — d1-01 no Correio e "Próximo caso →", Terminal, Arquivos, Manual, Agenda, RH, Prédio, Central de Modelos, Observatório, Painéis, Relatório, crachá
  exportando e importando, promoção que abre o Portal, e a missão de ponta a ponta: "Chamado aberto" da Sessão de hoje →
  Pipeline, Portal → "Ver pedido de acesso pendente" → m-01 resolvida → leitura, Correio (Chamados do Portal) → m-02 no Pipeline,
  fechar e reabrir por `#/missao/m-02` na mesma etapa, Servidor com consulta em `controle_cargas`, Terminal com as
  tabelas de camada — com auditoria de texto cortado, contraste AA e link fora da ponte em cada janela, maximizada e em
  meia tela; antes da promoção a mesa não tem Portal, Pipeline nem Servidor; `SHOTS=<pasta>` salva as telas,
  `COMBOS=classico-1280x720` roda só uma combinação)
- `bash scripts/screenshot.sh [pasta]` — screenshots de computador, celular e do AuroraOS (1280×720 e 1920×1080, três temas, com o menu Iniciar;
  Portal, Pipeline no meio do m-02 e Servidor em 1280×720)
- `npm run desktop` — empacota o app desktop (Electron) a partir do build: `scripts/desktop.sh` (padrão AppImage e .deb;
  `bash scripts/desktop.sh --win nsis zip` no Windows); saída em `desktop/release/` (`linux-unpacked/` é o que a fumaça usa).
  Instala `desktop/node_modules` com `npm ci --prefix desktop` se faltar
- `npm run desktop:fumaca` — fumaça do app empacotado sob `xvfb-run` (Playwright `_electron`): endurecimento (origem
  `app://detetive/`, CSP, sem Node no renderer, só o DuckDB "eh", nada de rede, só `https:` sai para o navegador) e o fluxo
  do AuroraOS (login, d1-01 no Correio, "Copiar código" chega à área de transferência com `DD1.`, segunda abertura com o
  mesmo crachá e, com a fase 3 semeada, `#/missao/m-01` no Pipeline com a etapa 1 certa; lê `content/missoes` com o
  pacote `yaml` da raiz). Num contêiner que roda como root: `DETETIVE_SEM_SANDBOX=1 npm run desktop:fumaca` (acrescenta
  `--no-sandbox`). Telas em `desktop/shots/`. O pacote publicado sai com o fuse `enableNodeCliInspectArguments`
  desligado (`--inspect` não abre o processo principal); como o Playwright precisa do inspect, a fumaça confere o fuse
  desligado no binário de `EXE`, copia a pasta para `desktop/release/fumaca-inspect/` e liga o fuse só na cópia
  (`desktop/fuses.cjs`, com o `@electron/fuses` que vem com o electron-builder), apagada no fim
- O smoke do e2e roda sobre `scripts/servidor-netlify.cjs` (serve `dist/` com os cabeçalhos dos `[[headers]]` do
  `netlify.toml`, CSP inclusa, numa porta livre; o `smoke.cjs` trata mensagem "Content Security Policy" no console como
  erro). A Trilha, o AuroraOS e os screenshots sobem o `vite preview` na 4173 por `scripts/preview.sh` (PID do próprio vite, derrubado no
  fim, também em falha ou Ctrl+C). Se a 4173 já estiver ocupada, param com aviso e não derrubam o outro processo
- No `npm run e2e` o smoke roda sozinho (mede tempos); a Trilha roda junto com o `os.cjs`, e as 6 combinações do
  AuroraOS rodam 2 de cada vez (`E2E_PARALELO=1` volta ao sequencial). `PREVIEW_PORTA=<n>` troca a porta do preview e
  exporta `E2E_BASE`. Vitest em dois projetos (`vite.config.ts`): "banco" (arquivos que importam `tests/node/duckNode`,
  cada um isolado; `bancoDaSemente` cria o banco uma vez por arquivo e o `run` guarda resultados até o próximo `exec`)
  e "logica" (o resto, `isolate: false`)
- CI: `.github/workflows/desktop.yml` (push na `main` e em `computador-banco`, e manual) testa, empacota no Ubuntu (AppImage, .deb) e no
  Windows (NSIS, .zip), roda a fumaça nos dois e guarda pacotes e telas como artifacts; sem segredos, sem assinar, sem
  publicar release (`--publish never`). No Ubuntu 24.04 a fumaça desliga `kernel.apparmor_restrict_unprivileged_userns`
- `bash scripts/build-artifact.sh` — build para publicar como página do claude.ai (só o DuckDB "eh", com o `.wasm` em gzip,
  descompactado no navegador, para caber no limite de 32 MiB por arquivo)

## Estrutura
- `src/app/` — roteador por hash (`#/caso/d1-03`, `#/nivelamento/2`), App, modo leve (`useMobile`)
- `src/data/` — gerador do Banco Aurora (semente 1 = treino, 2 = conferência anti-decoreba): `agencias`, `clientes`,
  `contas`, `cartoes`, `transacoes` e, do Distrito 2, `campanhas` (8, nomes fixos) e `ofertas` (uma por cliente e
  campanha, com `segmento` limpo, `canal`, `aceita` e `valor_contratado`; Simpson plantado na campanha 5, campanha
  pequena na 6) e, do Distrito 3, `estabelecimentos` (34; dois "Posto Estrela", ids 11 e 14, em `ESTAB_HOMONIMOS`),
  `cartoes_transacoes` (compras no crédito, com estabelecimento NULL, cartões órfãos e cobranças em duplicidade
  plantados) e `liquidacoes` (parcelas de cada compra, com parcela faltando, compra só cancelada e liquidação sem
  compra plantadas). A ampliação só acrescenta tabelas e linhas no fim (`plantarD2`, `plantarD3`, sorteio próprio;
  o teste do hash das 7 tabelas antigas em `tests/aurora.test.ts` protege): nenhum número antigo muda; quem mexe em
  `aurora.ts` roda a suíte inteira. Das missões (`plantarMissoes`, depois das 10 do D1–D3, com outro hash de proteção):
  9 tabelas com prefixo de camada — `tratada_clientes_contato`, `analitica_clientes_segmento`, `bruta_pix_carga`
  (cópias, datas em 2025-12-16 e contas inexistentes plantadas), `analitica_pix_diario`, `controle_cargas` (2 lotes
  `nao_executada` em `DATA_CARGA_PIX` = 2024-12-16), `bruta_recebimentos`, `bruta_razao_cartoes`, `tratada_parcelas`
  (centavos do arredondamento), `tratada_estornos` (chegam no dia seguinte)
- `src/data/camadas.ts` — `CAMADAS` (prefixos `bruta_` bronze, `tratada_` prata, `analitica_` ouro, `controle_` sem
  medalhão; o `resumo` aparece no Portal, sem flexão) e `camadaDaTabela` (sem prefixo = banco de treinamento). Nada de
  esquema com ponto: guarda, runner e portabilidade não mudam. Tabela de camada só aparece no painel dos casos e no
  Terminal para quem já abriu as missões; nos Arquivos fica trancada no grupo "Portal de Dados" (`rotuloDoAndar(4)`)
- `src/engine/` — guarda (só SELECT/WITH), execução (DuckDB-WASM, tudo vira texto) e comparação de resultados.
  Trava de linhas (`LIMITE_RESULTADO = 100000` em `runner.ts`): o resultado é guardado com `LIMIT 100001` e, se
  passar, quem joga vê "Sua consulta gerou N linhas. Um JOIN sem a condição completa multiplica linhas: confira o
  ON." (um `FROM a, b` sem WHERE no Aurora passa de 1,7 milhão de linhas). Mensagens de JOIN: coluna ambígua pede o
  apelido; JOIN sem ON pede o ON. `portability.ts` avisa USING, NATURAL, SEMI/ANTI, FULL, ASOF e POSITIONAL
- `src/content/` — formato dos casos (`schema.ts`) e carregamento dos YAML. Os YAML de `content/` são lidos no build
  (`pluginYaml.ts`, import com `?dados`): o navegador recebe JSON e só valida (`validarCase`, `validarMissao`, …); a
  biblioteca `yaml` não entra no site. Os `parse…(texto)` ficam para os testes
- `src/progress/` — progresso, estrelas, revisão espaçada, domínio, sync com Supabase (opcional; incremental pelas
  marcas de `marcasSync.ts`: eventos só a partir do último `at` visto, envio só do que mudou depois do último envio,
  completo uma vez por dia e depois de importar; progresso da nuvem paginado); `validacao.ts` descarta itens
  malformados no carregamento local, na importação e na nuvem; duas abas mesclam antes de gravar (`gravarComMescla`);
  `ErroDoApp` (raiz do App) oferece exportar e recomeçar; `missoes.ts`
  (`resumoDasMissoes`, `proximaMissao`; no celular, missão com SQL fica "📌 para o computador"). Missão (`ehIdDeMissao`,
  id `m-NN`) grava registro e estrelas, mas nunca entra na revisão espaçada (`recordResult`, `migrarRevisoes`), no
  domínio nem na Sessão de hoje como item
- `src/ui/` — telas React; `src/map/` — mapa da cidade (Phaser, carregado sob demanda). Um distrito abre quando
  todos os conceitos dos casos do anterior estão dominados e o chefe dele foi resolvido (`isDistrictUnlocked`).
  Dominar = 3 casos do conceito com acerto limpo ou o nivelamento; caso resolvido com dica, erro além do tolerado,
  chute ou resposta revelada não muda de registro, mas passa a contar quando você acerta a revisão dele sem "Chute"
  (`revisaoLimpaEm` no registro, só para o domínio: as estrelas não mudam). O prédio trancado que já tem casos mostra,
  ao toque, o que falta (`avisosDoMapa`/`textoComoAbrir` em `src/progress/desbloqueio.ts`: os conceitos que faltam
  pelo título do cartão e o Nivelamento do distrito anterior). O Phaser escuta toques na janela inteira: a entrada fica desligada com o mapa
  desmontado (`mapaJogo.ts`)
- Modo Seleção (`src/progress/planoSelecao.ts`, painel na `SessaoDeHoje`, que o widget do AuroraOS reaproveita): plano
  opcional de 14 dias; cada dia sorteia e guarda em `Progress.planoSelecao.dias` 1 `apt:<categoria>` (1 questão,
  `#/selecao/treino/<cat>/selecao`), 1 `tec:<cartão>` (vencido ou novo), 1 caso do D1–D3 já resolvido (revisão em
  variante; antes de vencer, `filaComAntecipada` na Revisão) e 1 `star:<pergunta>` (`#/selecao/entrevista/treinar/<id>`).
  Revisão vencida primeiro, nada repete em 3 dias seguidos, categoria sem item cai para Sala de Testes/Entrevista; no
  celular o caso vira um que roda nele ou fica 📌. "Dia N" = dias em que a sessão abriu com o plano ligado (pausar não
  perde nada). Mescla `mergePlano` (união dos dias; linha `selecao` na nuvem, enviada sempre); `resumoDoPlano` no fim
- `src/aptidao/` — Sala de Testes (Trilha de Seleção): geradores de questões de raciocínio, simulado, treino e revisão `apt:`
- Simulado de entrevista técnica (ideia 15; `#/selecao/entrevista-tecnica`, cartão no Centro de Seleção, tela em
  `src/ui/selecao/tecnica/`): opcional, 30 min, o cronômetro só existe nele (como no simulado da Sala de Testes). Lógica
  pura em `src/selecao/simuladoTecnico.ts` (o instante vem sempre de fora: relógio injetável): `fontesDoSimulado` +
  `montarSimuladoTecnico` (semente; 2 SQL de casos do D1–D3 resolvidos sem etapas, na base B, ou da trilha expressa; 1
  estatística = cartão `tec:` de estatística ou questão `apt:` de métricas; 1 case curto = etapa pedido/estrutura da Sala
  de Cases; nada repete o último simulado quando há alternativa; no celular as SQL viram prever a saída/lógica pelas
  variantes), estado no sessionStorage (`detetive.simuladoTecnico.v1`), pausa que congela o relógio, tempo esgotado =
  não respondido (não é erro), `relatorioTecnico` e `registrarSimuladoTecnico` (eventos no modo de cada tipo; só os
  errados vão para a revisão: `apt:`/`tec:`/caso do D1–D3 voltam amanhã por `agendarRevisaoDoItem`, trilha expressa e
  cases ficam fora). Histórico em `Progress.simuladosTecnicos` (`src/selecao/historicoTecnico.ts`, módulo folha):
  união por id, uma linha `simt:<id>` por simulado na nuvem, validado no carregamento, na importação e na nuvem
- `src/selecao/` — Sala de Cases (`cases.ts`, `casesUi.ts`), Sala de Entrevista (`entrevista.ts`, `entrevistaUi.ts`) e
  resumo do Centro de Seleção (`centro.ts`); `src/data/setores/` — bases fictícias de cada setor dos cases
- `src/ui/selecao/` — telas da Trilha (`#/selecao`), todas carregadas sob demanda: Centro, `testes/`, `cases/`,
  `entrevista/` e `revisao/` (itens `apt:` e `tec:` na Revisão)
- `content/d<N>/*.yaml` — casos; `content/conceitos/d<N>.yaml` — cartões de conceito; `content/nivelamento/d<N>.yaml` — nivelamento
- `content/expressa/*.yaml` — Trilha expressa de entrevista (`allExpressa`, `expressaById`, `parseExpressa` em
  `src/content/expressa.ts`; ids `x-NN`, fora de `allCases()`): janelas, CTE e datas para teste técnico; seção na Home e
  lista em `#/expressa` (`src/ui/expressa/`), cada caso na `CaseScreen` em `#/caso/x-NN`; não abre andar, não entra na
  revisão espaçada (`recordResult`/`migrarRevisoes`) e não tem janela no AuroraOS (nem link no Centro de Seleção, que
  também abre na Intranet RH). Cartões em `content/conceitos/expressa.yaml`, cada um no andar em que o conceito vai
  morar (`distrito` por cartão): para os casos x-NN contarem no domínio do D4–D6, some `allExpressa()` aos casos
- `content/revisao/*.yaml` — Revisão de código de colega (tipo `revisar`, ids `r-NN`, fora de `allCases()`:
  `allRevisaoCodigo`, `revisaoCodigoById`, `parseRevisaoCodigo` e `aplicarTrocas` em `src/content/revisaoCodigo.ts`;
  formato em `src/content/schema.ts`, `RevisaoCodigo`/`LinhaComProblema`). Seção na Home e lista em `#/revisao-codigo`
  (`src/ui/revisaoCodigo/`; não confundir com `#/revisao`, a revisão espaçada), cada caso na `CaseScreen` em
  `#/caso/r-NN` com o `RevisarChallenge` (regras em `correcao.ts`); joga no celular (tocar na linha), não roda SQL na
  tela, não abre andar, não entra na revisão espaçada nem no domínio. No AuroraOS, `#/revisao-codigo` abre o Correio na
  pasta "Revisão de código" (`src/os/correio/revisaoDeCodigo.ts`) e `#/caso/r-NN` abre o pedido nela
- `src/observatorio/` — Observatório (`#/observatorio`, seção da Home, janela `observatorio` do AuroraOS na mesa desde o
  começo; tela em `src/ui/observatorio/`, carregada sob demanda): estatística por simulação em JS puro, sem DuckDB.
  4 experimentos prever → simular → explicar (`experimentos.ts`): falsos positivos com p < 0,05 (controle de tamanho
  da amostra), lei dos grandes números (n = 20, 200, 2.000), teorema central do limite e teste A/B nas `ofertas`
  (permutação × teste z de duas proporções). Simulações com semente (`criarRng`) em `simulacao.ts`, normal em
  `normal.ts`; contagens das campanhas guardadas em `dadosAB.ts` (o celular não gera o banco) e conferidas contra o
  gerador em `tests/observatorio.test.ts`. Gráficos SVG próprios com `<title>`, `<desc>` e legenda com os números.
  Nada vai para o progresso
- Caderno (ideia 10, só SQL por enquanto; `#/caderno`, seção na Home, janela `caderno` na mesa desde o começo): lógica pura
  em `src/caderno/` — `modelo.ts` (células `texto` e `codigo` com `linguagem`, hoje só `'sql'`; o Python entra em `LINGUAGENS`
  com o Pyodide; criar, mover, duplicar, apagar, editar), `serializacao.ts` (`.json` com `formato: detetive-caderno`,
  importação que descarta célula malformada e conta; `.md` com as consultas e os resultados em tabela), `markdown.ts`
  (markdown simples lido para árvore; a tela desenha com elementos React, HTML cru vira texto), `grafico.ts` (2 colunas,
  uma numérica, até 60 linhas: barras, ou linhas com rótulo de data/mês/número), `guardados.ts` (só no aparelho,
  `detetive.cadernos.v1`, fora do progresso e da nuvem) e `guiados.ts` (`content/cadernos/*.yaml`, validação estrita;
  `missao: m-NN` opcional deixa pronto o formato "a missão final de cada fase vira um caderno"). Tela em `src/ui/caderno/`
  (`Caderno.tsx` com o `SqlEditor` e o mesmo `getBrowserRunner(1)` do Terminal; Ctrl+Enter executa a célula); no modo
  leve `CadernoScreen` só mostra 📌 para o computador, sem editor nem `.wasm`. Números do guiado "Fechamento do D3" em
  `tests/cadernoGuiado.test.ts` (semente 1); lógica em `tests/caderno.test.ts`
- `content/missoes/*.yaml` — missões de dados (`allMissoes`, `missaoById`; fora de `allCases()`); telas em
  `src/ui/missoes/` (`#/missoes`, `#/missao/<id>`; decisões puras em `telaDeMissao.ts`, inclusive
  `estadoDaTelaDeMissao`, que o Pipeline também usa)
- Central de Modelos de crédito (ideia 14; `#/modelos`, seção na Home, janela `modelos` na mesa do AuroraOS): lógica
  pura em `src/modelos/` — `metricas.ts` (matriz de confusão com positivo = mau e recusa abaixo do limiar, precisão,
  recall, perda com custo, limiar ótimo, ROC, AUC por Mann-Whitney, KS, PSI; fontes no cabeçalho), `score.ts` (carteira
  SINTÉTICA com semente: 2.000 clientes, ~8% de maus, 4 variáveis candidatas, uma que vaza, e a safra nova) e
  `central.ts` (as 5 etapas previsão → ação → explicação, leituras em regra de bolso, etapas feitas só no aparelho em
  `detetive.modelos.etapas`); telas em `src/ui/modelos/` (gráficos em SVG próprio, role="img" com os números),
  carregadas sob demanda, sem DuckDB. Testes: `tests/modelos.test.ts` (casos feitos à mão) e `tests/centralModelos.test.ts`
- Painéis (ideia 13; `#/paineis`, seção na Home, janela `paineis` na mesa do AuroraOS): montar o painel de 8 pedidos no
  estilo BI (medida, dimensão, gráfico e, quando cabe, ordenação, eixo no zero e contagem ao lado) e ler a crítica, com a
  escolha recomendada ao lado de um exemplo que engana. Lógica pura em `src/paineis/` — `pedidos.ts` (pedidos, recomendada e
  `armadilha` de cada um), `critica.ts` (`REGRAS`, uma por armadilha: eixo cortado, pizza com fatias demais, média sem
  contagem, linha em categoria, soma de taxas, dois eixos…; `criticar` dá o veredito) e `feitos.ts` (contador só no
  aparelho, `detetive.paineis.feitos`); séries do Banco Aurora (semente 1) prontas em `dadosPaineis.ts`, geradas por
  `calculo.ts` e conferidas em `tests/paineisDados.test.ts` (`GERAR_PAINEIS=1` reescreve). Telas em `src/ui/paineis/`
  (SVG próprio com `<title>`/`<desc>`), carregadas sob demanda, sem DuckDB. Testes: `tests/paineis.test.ts`
- `content/cases/*.yaml` — cases da Sala de Cases; `content/entrevista/*.yaml` — modelos STAR, perguntas comportamentais
  e cartões técnicos
- `tests/node/duckNode.ts` — DuckDB em Node para testes
- `src/os/` — AuroraOS, o computador do banco (carregado só por `import()` a partir do `App.tsx`; o site e o celular
  nunca baixam o pacote nem as fontes dele). Abre em `#/os` no navegador (rota de teste; `#/site` volta) e sempre no app
  instalado (`escolherCasca` em `src/app/casca.ts`). Casca: `AuroraOS.tsx` (crachá → mesa), `Login`, `Mesa`,
  `BarraDeTarefas` (botão Iniciar com o menu dos apps da mesa, `menuIniciar.ts`; "Encerrar o expediente" volta ao crachá), `Moldura` (janela com encaixe só por CSS: máximo, meia tela à esquerda/direita; limite de erro
  por janela), `WidgetSessao` (Sessão de hoje por cima das janelas; some ao tocar numa janela). Lógica pura em
  `janelas/` (gerenciador, atalhos Ctrl+F4/F6/F7/F8/F10 e F6 — o resto das teclas fica com o editor), `temas.ts`
  (Clássico — o padrão, computador de escritório de época com relevo, ícones de pixel de `icones.tsx` e Pixelify Sans nos
  títulos, ver `docs/superpowers/specs/2026-12-28-aurora-os-visual-antigo.md` —, Corporativo e Retrô; `CORES_FIXAS`),
  `perfil.ts` (nome e tema só no aparelho, `detetive.os.perfil`; "corporativo" sem `temaEscolhido` é o padrão antigo e
  abre no Clássico), `apps.ts`
  (títulos e ícones; `soComMissoes` e `appsDaMesa`) e `registro.ts` (`import.meta.glob('./apps/*.tsx')`)
- Portal de Dados, Pipeline e Servidor (janelas `portal`, `pipeline`, `servidor`, só na mesa com as missões abertas; antes,
  o link direto mostra o que falta): Portal (`src/os/portal/`) = catálogo por camada (`CATALOGO`, `acessoDaTabela`:
  confidencial com missão não resolvida mostra "Ver pedido de acesso pendente" → Pipeline) e "Chamados das áreas"; Pipeline
  (`src/os/pipeline/`) = esteira das etapas (`esteiraDaMissao`, lida da etapa guardada no aparelho por `ouvirEtapas`) com
  a `CaseScreen` embaixo — a missão só é jogada aqui; Correio (pasta "Chamados do Portal") e Portal só levam até ela;
  Servidor (`src/os/servidor/`) = Terminal com o selo do ambiente, rascunho próprio e tabelas por camada; antes de
  executar, `erroDePermissao` (`permissao.ts`, tabelas da consulta por `tabelasCitadas` de `src/engine/tabelasCitadas.ts`,
  sem strings nem comentários) recusa tabela confidencial com o pedido ainda sem resposta (`acessoDaTabela` =
  'solicitar'): "Sem permissão de leitura em <tabela>. O acesso depende do pedido no Portal de Dados." O Terminal comum
  não confere acesso (as tabelas de camada só aparecem nele com as missões abertas)
- Manual do Analista (`src/os/manual/`): cartões de conceito por andar e o glossário do banco (`glossario.ts`: verbetes
  de até duas frases, sem norma e sem algarismo na definição, `tests/os/glossario.test.ts`), com a mesma busca
- Janela nova = `src/os/apps/<tipo>.tsx` com `export default` recebendo `PropsConteudoJanela` (`params`, `abrir`,
  `fechar`, `ativa`), o tipo em `TIPOS_JANELA` (`janelas/tipos.ts`) e em `APPS`; CSS próprio com classes `os-<tipo>-…` e
  só as variáveis de `variaveisDoTema` (nada de cor fixa). `tests/os/integracao.test.ts` exige um arquivo por tipo e
  proíbe `src/os` de importar o mapa (`CityMap`, `CityScene`) ou o Phaser: o Prédio substitui o mapa. As telas do site
  entram sem mudança (`light={false}`); o corpo da janela já dá a margem (Correio e Terminal ocupam o corpo todo)
- Ponte de rotas (`ponteDeRotas.ts`, `usePonteDeRotas.ts`): os links `#/…` das telas do site viram janelas
  (`#/caso/<id>` → Correio, `#/revisao` → Agenda, `#/revisao-codigo` → Correio na pasta "Revisão de código", `#/selecao/…` → Intranet RH, `#/nivelamento/<n>`, `#/perfil` →
  Meu crachá, `#/missao/<id>` → Pipeline, `#/missoes` → Portal) e o hash volta para `#/os` com `replaceState`, para o
  mesmo link funcionar de novo (a linha "📨 Chamado aberto" da Sessão de hoje abre o Pipeline assim). `#/` (início do
  site: "Voltar ao início", "← Sessão de hoje") clicado dentro de uma janela fecha a janela e mostra a Sessão de hoje;
  `#/` pelo Voltar do navegador só mostra a Sessão de hoje, e o Voltar entre duas entradas `#/os` (só `popstate`, sem
  `hashchange`) também (`acaoDaPonte(hash, comeco, 'popstate')`). O `window.scrollTo(0, 0)` das telas do site vira topo do corpo
  da janela ativa (`rolagem.ts`, áreas com `data-rolagem-principal`)
- Carreira (`src/progress/carreira.ts`): fase, cargo e selo do ambiente são **calculados** do progresso
  (`estadoDaCarreira`). Selos = ambientes reais: TREINAMENTO (fase 1, sandbox), HOMOLOGAÇÃO (2) e PRODUÇÃO · LEITURA
  (3 a 6). `passagem` de cada fase (`passagemDaFase`, no Meu crachá): a fase 3 é a **efetivação** (sai do estágio,
  conversa `promocao-1`), a 5 a promoção a Pleno, a 6 **mudança de trilha** (Analista → Cientista), sem conversa;
  textos sem lei nem prazo; o único dado novo no progresso é `promocoesVistas` (união na mescla e na importação). Concluir a
  conversa de promoção (`concluirPromocao`) marca a promoção vista e põe as perguntas técnicas na revisão (`tec:…`).
  Desbloqueio único das missões: `missoesAbertas(p, cases)` = fase ≥ 3 (D3 dominado + d3-18 resolvido), no site, no
  celular e no AuroraOS, **sem depender da conversa de promoção**; `comoAbrirMissoes` dá o texto do que falta ("Para
  abrir o Portal de Dados: …"), usado em links diretos, na Home (seção trancada só com o D3 aberto) e nas janelas
- Transferência de progresso (`src/progress/transferencia.ts`, tela `TransferenciaProgresso` no Perfil do site e no
  Meu crachá): arquivo `.json` ou código `DD1.` (gzip + base64url), importado por mescla (nada regride)
- Portfólio exportável (E5, `src/progress/portfolio.ts`, botão `ExportarPortfolio` no Perfil do site e no Relatório do
  AuroraOS): HTML estático sem JS nem rede (CSP `default-src 'none'`), com o aviso de dados sintéticos no topo, o que
  foi resolvido (consulta aceita guardada só no aparelho em `detetive.consultas.v1`, `consultasGuardadas.ts`; sem ela, a
  oficial como "Solução de referência"), `resumosEscritos` e os conceitos dominados; o nome só vem do crachá do aparelho
- `desktop/` — app Electron: `main.cjs` (protocolo `app://detetive/` servindo `desktop/web/`, CSP por cabeçalho,
  `contextIsolation`, `sandbox`, permissões negadas exceto escrever na área de transferência, instância única),
  `preload.cjs` (só `window.detetiveDesktop = { plataforma, versao }`), `seguranca.cjs` (CSP, caminhos, links e
  permissões, testado em `tests/desktop.test.ts`), `teste-fumaca.cjs` e `package.json` (versões fixas, fuses)

## Como criar um caso
1. Copie um YAML parecido em `content/d<N>/` (nome `NN-titulo-curto.yaml`; tipos: investigacao, prever-saida,
   achar-erro, dados-sujos, logica, montar-pecas; `revisar` só em `content/revisao`, ver abaixo). O formato completo e as mensagens de erro estão em
   `src/content/schema.ts` (`parseCase`).
2. Campos de todo caso: `id` (`d<N>-NN`), `distrito`, `ordem`, `titulo`, `tipo`, `conceitos` (ids de cartões de
   conceito), `historia`, `pergunta`, `dicas` (sempre 3: direção → conceito → esqueleto), `explicacao`.
   Opcionais: `pistas`, `alternativa`, `chefe: true`, `reflexao` (pergunta de autoexplicação depois do acerto;
   todo caso do D1 tem), `dificuldade` (1–3), `minutos`, `area` (obrigatória do Distrito 2 em diante; lista em
   `AREAS`), `permite_duckdb: true` (sintaxe só do DuckDB; a `explicacao` precisa citar a diferença).
   `resumo_modelo` (só nos chefes d1-15, d2-18, d3-18 e nas missões m-02 e m-05, que o exigem): até 3 frases — o
   que achou, quanto, o que recomenda —, mostrado depois que quem joga escreve o "Resumo para a gestão" opcional
   (`src/ui/ResumoParaGestao.tsx`, lógica em `src/ui/resumoGestao.ts`; o texto fica em `Progress.resumos`, mescla pelo
   mais recente por item, `resumosEscritos(p)` em `src/progress/resumos.ts`); cada número dele com uma consulta em
   `tests/resumoModelo.test.ts`.
3. Campos por tipo:
   - investigacao / dados-sujos: `consulta_oficial`; `correcao` (`ordem`, `tolerancia`, `nomes_colunas`,
     `anti_decoreba`); `permite_vazio: true` se o resultado certo pode ser vazio; `sem_diff: true` (no caso ou na
     etapa) desliga a amostra de até 3 linhas que sobram/faltam mostrada no erro (`amostraNoErro` em
     `src/engine/compare.ts`; só na semente 1 e com a oficial acima de 3 linhas) — obrigatório quando a oficial tem 4 a 6
     linhas, senão duas entregas erradas mostrariam a resposta (`tests/semDiff.test.ts` confere); investigacao pode ter `etapas`
     (cada uma com `pergunta`, `consulta_oficial`, `correcao`): a tela mostra uma etapa por vez, corrige pela
     consulta dela e só libera a seguinte depois do acerto (`src/ui/etapas.ts`); o caso resolve na última, dicas e
     erros contam no caso todo e a tolerância de entregas erradas é um total de 2 por etapa, somado no caso (no
     d2-14, 4 erros na etapa 1 e nenhum na 2 ainda valem 3 ★). A `pergunta` do caso fica como resumo (a tela mostra a das etapas) e o
     `anti_decoreba` do caso vale em todas as etapas.
   - achar-erro: `consulta_errada`, `linha_do_erro` (1 = primeira) e `consulta_oficial`.
   - prever-saida: `tabela` (nome terminado em `_mini`), `consulta`, `opcoes`, `resposta` (índice, 0 = primeira).
     Com JOIN, a segunda tabela vai em `tabela_2` (também `_mini`, nome diferente da `tabela`); a tela mostra as
     duas, uma abaixo da outra no celular. A variante herda `tabela`/`tabela_2` do caso ou traz as suas.
   - logica: `opcoes`, `resposta`; `tempo_limite` (segundos; no D1 os de lógica têm 90).
   - prever-saida e logica: `por_que` (explicação de cada opção errada, pela posição), `variantes` (usadas na
     revisão; em logica cada variante tem a própria `pergunta`), `pedir_confianca` (padrão true nesses tipos).
   - montar-pecas: `pecas`, `resposta_pecas` e `consulta_oficial`.
4. Testes que precisam passar (`npm test`, ~1 min): `tests/schema.test.ts` (formato), `tests/content.test.ts`
   (consulta oficial roda nas bases A e B e dá resultado estável com outra ordem física das linhas, então ORDER BY
   com LIMIT precisa de desempate; a consulta errada dá resultado diferente; a opção certa de prever-saida e de cada
   variante é a saída real no DuckDB; as peças formam a consulta oficial; nenhuma sintaxe não portável sem
   `permite_duckdb`; cada conceito do distrito em pelo menos 3 casos e com cartão; mini-tabelas em `_mini`).
   Anti-decoreba: a cópia "decorada" troca o WHERE por ids (sem GROUP BY) ou é o resultado da base A escrito como
   VALUES (com GROUP BY); ela tem de passar na A e falhar na B.
   Distrito 2: consultas oficiais com uma tabela só (sem JOIN, subconsulta nem CTE; `ofertas` já traz `segmento`
   para dispensar o JOIN), `area` em todo caso; o teste `describe('Distrito 2')` confere a distribuição, a ordem e
   isso. Os números das histórias de cada lote ficam em arquivo próprio: `tests/d2-lote1.test.ts` (d2-01 a 06),
   `tests/d2-lote2.test.ts` (07 a 12) e `tests/d2-lote3.test.ts` (13 a 18, Simpson e o chefe), nas sementes 1 e 2.
   Distrito 3 (JOINs): consultas oficiais com JOIN explícito e `ON` (nada de vírgula no FROM, `USING`, `NATURAL`,
   `RIGHT`, `FULL`, `SEMI`/`ANTI`, `ASOF`, `POSITIONAL`, `SELECT *`, subconsulta ou CTE; a única subconsulta é a
   `consulta_errada` do d3-12, o NOT IN com NULL), todas as colunas com o apelido da tabela, `area` em todo caso; o
   teste `describe('Distrito 3')` confere isso, a distribuição, a ordem e as 2 etapas do d3-15. Números por lote em
   `tests/d3-lote1.test.ts` (d3-01 a 06), `tests/d3-lote2.test.ts` (07 a 12) e `tests/d3-lote3.test.ts` (13 a 18,
   com o chefe da conciliação). Notas de JOIN: a correção compara colunas por posição, então resultado com dois `id`
   (self-join) funciona sem `nomes_colunas`; a cópia decorada de consulta com JOIN usa sempre o caminho VALUES, e
   por isso `anti_decoreba` também vale em JOIN sem GROUP BY (basta o resultado mudar entre as sementes).
5. Números da história e da explicação ("são 19 clientes private") precisam bater com a base de treino
   (semente 1). Confira com o DuckDB em Node, num teste em `tests/content.test.ts` (fica como proteção se o
   gerador mudar):
   ```ts
   const A = await createNodeRunner(1); // de './node/duckNode'; semente 2 = base B
   const r = await A.run("SELECT count(*) AS n FROM clientes WHERE segmento = 'private'");
   expect(r.rows[0][0]).toBe('19'); // os valores voltam como texto
   ```
   Se o caso usa um padrão plantado nos dados, confira também a base B, onde as quantidades mudam.

## Como criar uma missão de dados
1. Um YAML por missão em `content/missoes/` (nome `NN-titulo-curto.yaml`, `NN` = número do id e da `ordem`). Formato
   em `src/content/schema.ts` (`parseMissao` = `parseCase` mais as regras abaixo); copie uma missão parecida.
2. Campos: os de um caso `investigacao` com `id` `m-NN`, `distrito: 0`, `area` escrita no YAML e `etapas` (2 ou mais),
   mais `remetente` (área ou equipe, nunca pessoa com nome, ex.: "Produtos · Pix"), `ambiente` (`producao` =
   produção somente leitura, ou `homologacao`; selo de `ROTULO_AMBIENTE`; o valor antigo `portal` ainda é lido como
   `producao` — o Portal de Dados é aplicativo, não ambiente) e `chamado` (`CH-NNNN`, único). Sem nivelamento, sem chefe, sem a regra
   de 3 casos por conceito; conceitos só de cartões que já existem.
3. Etapas: sem `tipo` (ou `tipo: sql`) é a etapa de consulta de sempre (`pergunta`, `consulta_oficial`, `correcao`);
   `tipo: escolha` (só em missão) tem `pergunta`, `opcoes` (≥ 2, distintas), `resposta`, `por_que` de cada opção errada
   e `explicacao`. Toda etapa tem `titulo` (até 24 caracteres; vira o cartão do Pipeline). Errar duas vezes uma escolha
   revela a resposta, conta como erro e a missão segue; na última etapa a revelação encerra a missão (1 ★). Tolerância
   de erros: 2 por etapa SQL, 0 por escolha; o erro de escolha conta à parte e não come a sobra das etapas SQL
   (`errosToleradosDaEntrega`; no m-02, errar a decisão uma vez dá 2 ★). Missão só de escolha joga inteira no celular.
4. SQL = o dos distritos 1–3: sem subconsulta, CTE, `SELECT *`, vírgula no FROM, USING, NATURAL, RIGHT, FULL,
   SEMI/ANTI; JOIN com `ON` e apelidos; `ORDER BY` com desempate; `correcao.anti_decoreba: true` (vale em todas as
   etapas). Tabelas de camada (prefixos de `CAMADAS`); tabela nova entra em `plantarMissoes` (só no fim), no
   `DICIONARIO` dos Arquivos e no `CATALOGO` do Portal.
5. Texto: "você", sem flexão de gênero, vírgula decimal, nenhuma norma, artigo, resolução ou prazo (pode citar "LGPD"
   pelo nome e descrever a prática).
6. Testes: `tests/missoes.test.ts` (formato, SQL nas sementes 1 e 2 e com a base embaralhada, cópia decorada de
   `tests/node/decoreba.ts` passa na A e falha na B, só SQL dos distritos 1–3, sem norma, sem flexão, tabelas citadas
   existem); cada número de história, pergunta, pista, opção e explicação com uma linha em
   `tests/missoes-lote1.test.ts` (m-01 a m-03) ou `tests/missoes-lote2.test.ts` (m-04 e m-05, que também fixa a lista
   de missões), conferido na semente 1, e o padrão plantado nas sementes 1 e 2; as escolhas entram em
   `tests/embaralhamento.test.ts`. Nos e2e (`smoke.cjs`, `os.cjs`) as respostas vêm dos YAML: consultas digitadas e
   opções tocadas pelo texto.

## Como criar um caso da trilha expressa
1. Um YAML em `content/expressa/` (nome `NN-titulo-curto.yaml`), formato de caso `investigacao` com `id` `x-NN`,
   `distrito: 0`, `ordem` = NN e `area` escrita; `parseExpressa` recusa o resto. Só aqui a consulta oficial pode ter
   CTE, subconsulta e função de janela; continuam proibidos `SELECT *`, vírgula no FROM, USING, NATURAL, RIGHT, FULL,
   SEMI/ANTI, ASOF, POSITIONAL, QUALIFY e LIMIT (top N por grupo é com ROW_NUMBER), e todo JOIN tem `ON` e apelidos.
2. Só tabelas do banco de treinamento (nada de camada), `ORDER BY` com desempate, `anti_decoreba: true` (a cópia
   decorada de consulta com WITH vai pelo caminho VALUES), `sem_diff` com 4 a 6 linhas, 3 dicas, `reflexao` e uma
   explicação que ensina; o dialeto (Oracle, SQL Server, PostgreSQL) só nos casos em que a sintaxe muda.
3. Testes: `tests/expressa.test.ts` (formato, regras de SQL, sementes 1 e 2, base embaralhada, texto, progresso,
   rota e telas; fixa a lista dos casos com dialeto) e os números de cada texto em `tests/expressa-lote1.test.ts`
   (x-01 a x-04) ou `tests/expressa-lote2.test.ts` (x-05 a x-08, que também fixa a lista), com o padrão nas sementes 1 e 2.

## Como criar um caso de revisão de código
1. Um YAML em `content/revisao/` (nome `NN-titulo-curto.yaml`), com `id` `r-NN`, `distrito: 0`, `ordem` = NN, `tipo: revisar`,
   `area` escrita, `titulo`, `conceitos` (cartões que existem), `historia`, `pergunta` (o que a consulta de colega
   queria responder), 3 `dicas`, `explicacao` que ensina e `reflexao`. `tabela` (`_mini`) opcional, mostrada na tela e
   criada como TEMP TABLE nos testes (o r-06 usa uma com data e hora: o Banco Aurora só tem DATE).
2. Campos do tipo: `colega` ("colega do/da/de <área>", nunca nome de pessoa), `consulta_colega` (sem linha em branco:
   cada linha é tocável), `consulta_corrigida` (aparece depois do acerto) e `linhas_com_problema` (1 a 3, em ordem), cada
   uma com `linha` (1 = primeira), `troca` (a linha corrigida; `""` apaga), `opcoes` (3 ou 4 comentários de revisão),
   `resposta` e `por_que` de **cada** opção errada. `parseRevisaoCodigo` recusa o resto com a mensagem do campo.
3. Correção (`src/ui/revisaoCodigo/correcao.ts`): linha com problema marcada vale e não volta a contar; linha certa
   marcada conta como um erro e fica riscada; a mensagem diz quantas faltam. Depois, o comentário de cada linha: errado
   conta como erro e mostra o `por_que`; na 2ª escolha errada da mesma linha o certo aparece e a revisão segue.
   Tolerância 0, como nas escolhas (`errosToleradosDoDesafio`): as estrelas seguem `stars` (1–2 erros: −1 ★; 3+: −2 ★).
4. SQL: CTE e subconsulta valem (como na trilha expressa); a consulta de colega pode ter o erro que ensina (até `//`).
5. Testes: `tests/revisaoCodigo.test.ts` (formato e mensagens, os 6 casos e os 7 erros, texto sem norma e sem flexão,
   correção, progresso, rota, ponte e Correio) e `tests/revisaoCodigo-sql.test.ts` (as duas consultas rodam nas sementes
   1 e 2 e dão resultados diferentes; trocar **só** uma linha marcada muda o resultado; trocar todas dá o da corrigida;
   cada número do texto em `NUMEROS`, conferido na semente 1, ou com motivo em `SEM_DADO`); os comentários entram em
   `tests/embaralhamento.test.ts` (semente `r-NN:L<linha>`, `idDoComentario`). Nos e2e, linhas e comentários vêm dos YAML.

## Como criar um cartão de conceito
1. Os cartões ficam em `content/conceitos/d<N>.yaml` (`distrito` + lista `cartoes`; um cartão pode trazer o próprio
   `distrito`, como em `expressa.yaml`); formato comentado em
   `src/content/concepts.ts`. O `id` do cartão é o mesmo texto usado em `conceitos` dos casos.
2. Campos: `titulo`, `resumo` (no máximo 4 frases), `exemplo_resolvido` (`consulta`, `tabela_mini` com nome em
   `_mini`, `resultado` no mesmo texto das opções de prever-saida, como `"1, Ana | 2, NULL"`, e `comentario`;
   cartão de JOIN traz também `tabela_mini_2`),
   `exemplo_lacuna` (`consulta_com_lacuna` com exatamente uma lacuna `___`, `opcoes`, `resposta`) e `armadilha`.
3. O cartão abre sozinho antes do primeiro caso que usa o conceito (botão "Entendi, ir para o caso") e depois fica
   no botão "📘 Conceito". Se o nivelamento marcou o conceito como dominado, ou se você toca "Tentar sem o cartão", ele
   fica adiado e abre sozinho no primeiro erro ou na dica 2 (`conceptToShow`, `deferredConcepts`, `cardOnStruggle` em
   `src/ui/logic.ts`). `npm test` (`tests/concepts.test.ts` e `tests/content.test.ts`) roda o exemplo resolvido
   e a lacuna preenchida com a opção certa no DuckDB e exige cartão para todo conceito citado nos casos.

## Como criar o nivelamento de um distrito
1. Um arquivo por distrito: `content/nivelamento/d<N>.yaml` com `distrito`, `nome` e `itens` (formato em
   `src/content/schema.ts`, `parsePlacement`).
2. Cada item tem `id` único, `tipo` (prever-saida, achar-erro ou logica), `conceitos`, `pergunta` e `explicacao`.
   prever-saida: `tabela` (`_mini`, e `tabela_2` nos itens de JOIN) + `consulta` + `opcoes` + `resposta`; logica: `opcoes` + `resposta`;
   achar-erro: `consulta_errada`, `linha_do_erro` e `consulta_certa` (as linhas viram as opções).
3. Cubra cada conceito do distrito (2 ou mais itens nos conceitos mais traiçoeiros). Um conceito só vira dominado
   com todos os seus itens certos e nenhum com confiança "Chute".
4. `tests/placement.test.ts` confere o formato e roda cada resposta no DuckDB; acrescente lá os testes do novo
   distrito seguindo os do Distrito 1 e do 2 (os conceitos exigidos vêm de `casesOfDistrict(n)`).
5. Rota: `#/nivelamento` é o D1 e `#/nivelamento/<n>` o distrito n; a Home mostra o link "Nivelamento do distrito"
   em cada distrito aberto que tem nivelamento.

## Como criar um case da Sala de Cases
1. Um YAML por case em `content/cases/` (nome `NN-setor-assunto.yaml`; a lista segue a ordem dos nomes). O formato
   completo e as mensagens de erro estão em `src/selecao/cases.ts` (`parseSelecaoCase`); copie um case parecido.
2. Campos: `id`, `setor` (um de `SETORES`: telecom, banco, seguros, locacao, varejo, cimento, energia, bi), `titulo`,
   `empresa` (fictícia; o teste recusa nomes reais do setor), `contexto` (2 a 4 frases), `base` (`aurora` ou o próprio
   setor) e `etapas`, sempre 6 e nesta ordem: `pedido` → `estrutura` → `estimativa` → `sql` → `indicadores` →
   `recomendacao` (só no setor bi a 4ª é `grafico`, com `itens` de escolha e `consulta_apoio` opcional).
   - pedido / estrutura: `pergunta`, `opcoes`, `resposta` (índice) e `por_que` de **cada** opção errada.
   - estimativa: `pergunta`, `unidade`, `faixa: [min, max]` (aceita as bordas), `referencia` (dentro da faixa), `raciocinio`.
   - sql: `pergunta`, `consulta_oficial`, `correcao` (como nos casos; `anti_decoreba: true` é exigido), `dicas`, `explicacao`.
   - indicadores: `opcoes`, `certos` (2 ou 3 índices), `aceitaveis` (podem completar a escolha) e `por_que` das demais.
   - recomendacao: `pergunta` e `exemplo` (até 3 frases); os critérios da autoavaliação são fixos (`CRITERIOS_RECOMENDACAO`).
3. As tabelas de cada setor vêm de `src/data/setores/<setor>.ts` (gerador com semente: 1 = treino, 2 = conferência),
   registradas em `src/data/setores/index.ts` com o prefixo do setor (`PREFIXOS`: `tel_`, `ban_`, `seg_`, …). A consulta
   oficial só pode citar tabelas da própria base (no banco, o Aurora entra junto). Padrão que o case investiga fica
   plantado no gerador e comentado no cabeçalho dele. Setor novo: `SETORES`, gerador, `PREFIXOS` e
   `tests/setores.test.ts` (no máximo 2.000 linhas por tabela, determinístico, muda com a semente).
4. Testes que precisam passar: `tests/cases.test.ts` (formato; hoje exige exatamente 8 cases, um por setor, então
   atualize esse teste ao acrescentar um case; consulta oficial roda nas sementes 1 e 2 com pelo menos 1 linha, estável
   com a base embaralhada e sem sintaxe só do DuckDB; anti-decoreba: valores copiados da base A falham na B) e
   `tests/setores.test.ts`. Todo número citado no contexto, nas perguntas, na explicação SQL e no exemplo de
   recomendação precisa de uma linha em `NUMEROS` de `tests/cases.test.ts` (com a consulta que o confere na base A ou o
   motivo de não ser dado); o padrão plantado ganha um teste em "padrões plantados", conferido nas sementes 1 e 2.

## Como criar um cartão técnico e uma pergunta de entrevista
1. O conteúdo fica em `content/entrevista/`: `tecnicas.yaml` (cartões técnicos), `comportamentais.yaml` (perguntas do
   treino de 2 minutos) e `modelos-star.yaml` (modelos de história). O formato está no cabeçalho de
   `src/selecao/entrevista.ts` (`parseTecnicas`, `parseComportamentais`, `parseModelosStar`).
2. Cartão técnico (lista `cartoes`): `id` único (vira `tec:<id>` na revisão espaçada, então não renomeie um cartão já
   publicado), `area` (sql, excel, powerbi, estatistica, python, ml, credito), `pergunta` e `resposta` com `pt` e `en` (resposta de
   2 a 4 frases), `exemplo`, `armadilha`, `fonte` (`nome` e `url` https da documentação oficial) e `conferido`.
   - `resultado` (saída do exemplo no texto de `serializeRows`, como `"A, 60 | C, 70"`) é obrigatório nos cartões de
     SQL, que precisam de `conferido: true`; o exemplo roda sozinho (`WITH t(a, b) AS (VALUES …)`) e sem sintaxe só do DuckDB.
   - `conferido: true` só com `resultado` que o teste confere. Excel e Power BI ficam com `conferido: false` (a rede da
     nuvem não alcança a documentação da Microsoft) e a tela avisa para conferir pelo link da fonte.
   - ML e crédito: exemplo com contas (sem SQL) pode ter `conferido: true` com `conferido_por: calculo`; cada número do
     exemplo entra em `CONTAS` de `tests/entrevistaContas.test.ts` (dado do enunciado ou conta refeita em TypeScript, que
     precisa aparecer no exemplo exatamente como calculada). Faixas de mercado (PSI, IV) aparecem como regra de bolso.
3. Pergunta comportamental (lista `perguntas`): `id`, `pt`, `en` (diferente do `pt`), `temas` (ids de modelos de
   `modelos-star.yaml`, para sugerir uma história) e `dica` (o que quem entrevista quer ouvir).
4. Inglês: o texto `en` é obrigatório no arquivo (o formato recusa sem ele); opcional é só para quem joga, que escolhe
   Português ou English no topo da Sala de Entrevista.
5. `tests/entrevista.test.ts` confere o formato, a quantidade por área (5 ou mais; crédito, 4 ou mais), os domínios das fontes, os temas
   pedidos e roda cada exemplo com `resultado` no DuckDB.

## Como criar um gerador de raciocínio
1. Cada categoria da Sala de Testes tem um gerador em `src/aptidao/<categoria>.ts` que exporta
   `export const gerar: Gerador = (seed, dificuldade) => Questao` (tipos em `src/aptidao/types.ts`). Mesma semente e
   dificuldade (1, 2 ou 3) = mesma questão: use `criarRng` e os sorteios de `src/aptidao/comum.ts`, nunca `Math.random`.
2. O `id` da questão é `categoria:semente:dificuldade`; `montar()` (em `comum.ts`) já o preenche, junta a certa com os
   distratores (erros típicos, do mais provável para o menos, com `reserva` se coincidirem), embaralha e deixa 4 ou 5
   opções distintas. A `explicacao` precisa citar o texto da opção certa. Apoio visual opcional: `tabela`, `grafico`
   ou SVG gerado pelo próprio código (`figuraSvg`/`opcoesSvg`, como em `matrizes.ts`). Números no formato pt-BR (`fmtNum`).
3. Registre em `GERADORES` (`src/aptidao/index.ts`). Categoria nova: também em `CategoriaAptidao` (`types.ts`),
   `CATEGORIAS` e `ROTULOS` (`categorias.ts`) e `CATEGORIAS_ROTA` (`src/app/router.ts`; um teste exige as duas listas
   iguais). O simulado mistura todas as categorias de `CATEGORIAS`.
4. Testes: acrescente a categoria em `SEIS` e `CARGA` de `tests/aptidao.test.ts` (1.000 sementes × 3 dificuldades geram
   questões válidas, determinismo, posição da certa variando, dificuldade 3 mais difícil que a 1 pelo critério da
   categoria) e casos conhecidos com as funções puras do gerador (como `seqAritmetica`). Matrizes têm testes próprios em
   `tests/matrizes.test.ts`.

## Ordem das opções
- As opções de escolha (casos prever-saida e logica com as variantes, comentários da revisão de código, lacunas dos cartões, nivelamento, pedido,
  estrutura, gráfico e indicadores dos cases) são embaralhadas na tela com semente fixa por item
  (`ordemDasOpcoes` em `src/ui/logic.ts`); `resposta` continua sendo o índice no YAML. `tests/embaralhamento.test.ts`
  exige no máximo 50% das respostas certas na mesma posição exibida em cada conjunto: se um item novo desequilibrar,
  troque a ordem das opções no YAML. Nos e2e, toque nas opções pelo texto, nunca pela posição.

## Regras
- Lógica nova com teste antes (TDD). Conteúdo novo sempre passa no `npm test`.
- Cor fixa nova no CSS de `src/ui/` precisa de substituta nos três temas do AuroraOS em `CORES_FIXAS` (`src/os/temas.ts`);
  `tests/os/temas.test.ts` falha até ela entrar. O e2e do AuroraOS audita o contraste das telas reaproveitadas
- Tudo precisa funcionar com toque. O modo leve não pode baixar nenhum `.wasm` nem carregar DuckDB, Phaser ou o editor, e precisa ficar
  interativo em até 3 s no servidor local (o e2e confere e imprime o tempo).
- Antes de dizer que algo está pronto: `npm test && npm run build && npm run e2e` (mexeu em `desktop/` ou no AuroraOS:
  também `npm run desktop && npm run desktop:fumaca`).
- Sessão na nuvem é efêmera: commit e push ao fim de cada etapa.
- Sem segredos no repositório. `VITE_SUPABASE_*` são públicas; a proteção é a RLS (`supabase/migrations/`) e os
  limites de `003_limites.sql` (`data` até 64 KiB no progresso e 16 KiB nos eventos, medidos em
  `octet_length(data::text)`; até 5000 linhas de progresso por pessoa, por gatilho). Os números ficam também em
  `src/progress/limites.ts`: o app corta histórias STAR e reflexão e deixa fora do envio, com aviso, item que não caiba
  (`tamanhoNoBanco` calcula o mesmo tamanho do Postgres; `tests/limitesNuvem.test.ts`). Mudou um limite: mude os dois
- Site no Netlify com cabeçalhos de segurança (`netlify.toml`): CSP = a do app desktop (`desktop/seguranca.cjs`) mais
  `https://*.supabase.co` no `connect-src` (`'wasm-unsafe-eval'` para o DuckDB, worker só do site, fontes locais),
  `frame-ancestors 'none'`/`X-Frame-Options: DENY`, `nosniff` e `Referrer-Policy`. Recurso novo de outra origem
  (fonte, imagem, API) precisa entrar na CSP; `tests/netlify.test.ts` e o smoke do e2e conferem
- Dados 100% sintéticos. Assets só originais ou com licença livre (`public/assets/CREDITS.md`).
