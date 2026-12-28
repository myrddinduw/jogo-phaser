# Detetive de Dados no computador do banco (AuroraOS) — desenho

Data: 26/12/2026. Branch: `computador-banco`. Base: `main` em ae561a7 (Distritos 1–3 e Trilha de Seleção).

## 1. Intenção

Pedido do usuário (palavras dele, resumidas): "uma guinada diferente": a partir da base que já existe, um jogo
**para Ubuntu e Windows** com uma interface **como se fosse o computador de um banco**, para parecer mais real.
Referências de **gênero**: Database Detective e outros jogos com interface própria de computador. Ele pediu também um
**clima mais realista no trabalho com os dados**: "no início será mais fácil, como se eu fosse um estagiário e eles me
dessem um banco de treinamento, depois vai iniciando o realismo de ter que puxar de um servidor os dados", tratar os
dados etc., e "pesquise mais a fundo como funciona um banco". Decisão dele: **manter o celular** como está hoje.

Por quê (leitura nossa, a corrigir): o objetivo dele é chegar a cientista de dados pleno num banco e disputar estágios
em jan–mar/2027. Um ambiente que imita a rotina real (chamados, ambientes, acesso a dados, qualidade, conciliação)
ensina o que a entrevista e o primeiro emprego cobram e deixa o estudo diário mais imersivo.

## 2. Objetivos, não objetivos e antiobjetivos

**Objetivos**
- App instalável para **Ubuntu (22.04+) e Windows (10/11 x64)** que roda **sem internet**.
- Interface diegética "AuroraOS": login com crachá, área de trabalho, janelas, correio, terminal SQL, arquivos,
  manual, agenda, Intranet RH, prédio, relatório do expediente, portal de dados, pipeline, servidor.
- **Todo o conteúdo atual** (D1–D3, cartões, nivelamento, revisão, Trilha de Seleção) jogável dentro do AuroraOS, com
  as mesmas regras de estrelas, domínio e revisão.
- **Progressão de carreira** com realismo crescente (seção 6), começando como estágio com banco de treinamento.
- **Missões de dados** novas, que usam o que o jogador já sabe de SQL para pedir acesso, validar uma carga e
  conciliar (seção 7).

**Não objetivos (agora)**
- Mudar o celular ou o link web (continuam com o mapa e o modo leve).
- macOS (não pedido). Lojas de aplicativo (Steam, Microsoft Store).
- Python/pandas, estatística e ML dentro do jogo: entram em projetos futuros (seção 6, fases 3–6).

**Antiobjetivos (seria fracasso mesmo funcionando)**
- Copiar telas, nomes, casos, arte ou textos do Database Detective ou de qualquer outro jogo. Só o gênero.
- A metáfora de computador esconder o que fazer agora: a "Sessão de hoje" e a próxima tarefa ficam sempre a um clique.
- Realismo que vira burocracia chata: cada mecânica nova ensina algo cobrado em vaga ou entrevista.
- Cronômetro que pressiona: o relógio do expediente mede a sessão diária, não cobra tempo (o Perfil continua mandando).
- Dados pessoais reais: tudo continua sintético.
- Fatos bancários ou regulatórios inventados: o que vira fato no jogo precisa de fonte conferida (seção 9).

## 3. Restrições

- Mesma base de código (React 19 + Vite 8 + TS + DuckDB-WASM eh + CodeMirror + Phaser). O AuroraOS é outra "casca"
  sobre o mesmo motor, conteúdo e progresso. Uma correção de caso vale para celular e computador.
- Regras do CLAUDE.md continuam valendo (você neutro, pt-BR, números com vírgula nos textos, Aurora só cresce com
  tabelas novas, anti-decoreba, opções embaralhadas, sem segredos no repositório).
- Sincronização automática só com Supabase (conta e chaves do usuário). Sem isso, exportar/importar progresso.
- Instalador de Windows não sai deste contêiner (o wine falha aqui): sai do GitHub Actions num runner Windows.

## 4. Abordagens consideradas

| | Electron (escolhida) | Tauri 2 | Só site em tela cheia |
|---|---|---|---|
| Motor | Chromium embutido, o mesmo dos nossos testes | WebKitGTK no Linux, WebView2 no Windows | o navegador da pessoa |
| Medido aqui | AppImage 135,6 MB, .deb 108,4 MB; abre em ~0,3 s; 1ª consulta 0,9 s; offline ok | .deb 8,6 MB; 1ª consulta 4,5 s; memória maior; varia por distribuição | — |
| Trade-off | pesado no disco | leve, mas motor diferente por sistema e mais lento no DuckDB | não é "jogo instalado" |

Electron porque o DuckDB e o mapa já são testados no Chromium e o comportamento fica igual no Ubuntu e no Windows.
Medidas no spike de 26/12 (Electron 45.8.2, electron-builder 26.18.0; Tauri 2.13.1, WebKitGTK 2.52.6).

## 5. O AuroraOS (o que quem joga vê)

Fotos dos protótipos (descartáveis, com conteúdo real do jogo): `docs/superpowers/specs/img/auroraos/`.

| Foto | Tela | Reaproveita |
|---|---|---|
| 01, 02 | Boot curto e login com crachá | nivelamento, progresso salvo |
| 03 / 04 | Área de trabalho, tema **Corporativo** (padrão) / **Terminal retrô** (opcional) | Sessão de hoje da Home |
| 05 | Correio interno: cada caso é um e-mail da área (`area` do YAML) | CaseScreen (história, pergunta, estrelas) |
| 06, 07 | Terminal SQL com resultado em grade e erro | SqlEditor, runner, mensagens |
| 08, 09 | Arquivos (tabelas e dicionário de dados) e Manual do Analista | esquema do Aurora, cartões de conceito |
| 10 | Agenda de revisões | repetição espaçada |
| 11 | Intranet RH | Trilha de Seleção inteira |
| 12 | Prédio: distritos como andares (trancado, aberto, 🏅) | desbloqueio, districts.ts |
| 13 | Relatório de fim do expediente | tela "Sessão de hoje concluída" |
| 14, 15, 16 | Portal de Dados, Pipeline, Servidor de dados | missões novas (seção 7) |

Regras de interface (saíram dos riscos vistos nos protótipos):
- Janelas abrem **maximizadas ou encaixadas** (metade/terço da tela) e acompanham o tamanho da tela; arrastar livre é
  opcional. Atalhos: alternar janela, encaixar à esquerda/direita, maximizar, fechar.
- A ação principal de cada janela fica na barra de ferramentas da janela, nunca abaixo da área visível (1280×720).
- Terminal com divisor arrastável entre editor e resultado e modo "só editor"; resultado com rolagem horizontal e
  primeira coluna fixa.
- "Sessão de hoje" é um widget fixo e reabre com um clique; notificações levam direto ao item.
- Teclado e leitor de tela: foco visível, ordem de tabulação dentro da janela ativa, `role="dialog"` nas janelas,
  `aria-live` nos resultados; contraste AA nos dois temas.
- Fontes Inter e JetBrains Mono (licença OFL) dentro do pacote; ligaduras desligadas no código.
- Estilos do AuroraOS isolados (prefixo ou CSS Modules) para não colidir com as telas reaproveitadas.

Telas com números ilustrativos nos protótipos (contagens da caixa, chamado CH-0412, 1.640 linhas do pipeline, cota de
50 consultas) são texto provisório: na construção saem dos dados ou do conteúdo.

## 6. Progressão de carreira (realismo crescente)

Base: pesquisa de 26/12 (seção 9). Cargo sem flexão de gênero.

| Fase | Cargo | Ambiente de dados | Conteúdo | Projeto |
|---|---|---|---|---|
| 1 | Estágio em Dados | **Banco de treinamento** pronto e limpo (selo TREINAMENTO) | D1, D2 | 5 (este) |
| 2 | Estágio em Dados | **Homologação**: cópia com chaves que nem sempre batem; revisão de código por pessoa sênior | D3 | 5 (este) |
| 3 | Analista de Dados Júnior | **Portal de Dados**: data lake com camadas bruta/tratada/analítica, catálogo, pedido de acesso (LGPD, mínimo necessário) | missões de dados (seção 7); depois Planilhas/Power BI e pandas | 5 (abertura) e seguintes |
| 4 | Analista de Dados Júnior | Ingestão e tratamento: arquivos crus, regras de qualidade, incidente, conciliação no fechamento do mês | pandas, estatística | futuro |
| 5 | Analista de Dados Pleno | **Produção somente leitura**, auditoria e linhagem, aprovação para produção | estatística, ML de crédito | futuro |
| 6 | Cientista de Dados Pleno | Modelo em produção monitorado (drift, limiar com custo), dossiê de PLD | ML de fraude | futuro |

Promoções: uma conversa de "promoção" ao fim das fases 2, 4 e 6, com perguntas no estilo de entrevista (reaproveita os
cartões técnicos e a Sala de Entrevista). A primeira promoção (fim da fase 2) acontece quando o D3 está dominado e o
chefe d3-18 resolvido, e é ela que abre o Portal de Dados.

O ambiente aparece sempre na barra de tarefas (TREINAMENTO, HOMOLOGAÇÃO, PRODUÇÃO · LEITURA; o Portal de Dados é aplicativo, não ambiente). Nas fases 1–2 o
selo é narrativa: os dados e as respostas dos casos continuam os de hoje (nada de mascarar nomes que os casos usam).

Encaixe com os distritos que já estão planejados em `src/map/districts.ts` (D4 Arquivo Morto: datas, textos e
qualidade; D5 subconsultas/CTE; D6 janelas; D7 Sala de Máquinas…): as fases não substituem distritos. Os distritos
continuam sendo o conteúdo, na ordem de hoje, e cada fase agrupa alguns: fase 1 = D1–D2; fase 2 = D3; fase 3 =
missões de dados + D4–D5 + Planilhas/Power BI; fase 4 = D6–D7 + pandas; fases 5–6 = estatística e ML. O D4 abre
como hoje (D3 dominado + d3-18), junto com o Portal.

**Estado de carreira** (decisão nossa): fase e cargo **não** são um campo novo do progresso. São calculados a partir do
progresso que já existe (distritos dominados e chefes resolvidos), então celular, computador, `mergeProgress` e o
código `DD1.` ficam iguais sem migração. O único dado novo é "já viu a conversa de promoção N" (um conjunto de ids,
juntado por união), para a conversa não se repetir.

**Promoção** (decisão nossa): é uma cerimônia, não um portão. Abre quando a fase anterior está completa, mostra o que
a pessoa domina e propõe 3 a 5 perguntas de entrevista (cartões técnicos e STAR já existentes), que entram na revisão
espaçada; não dá para "reprovar" e ficar sem o Portal (antiobjetivo de burocracia). No celular, as missões abrem pela
mesma regra (D3 dominado + d3-18), sem depender da conversa.

**Revisão de código por pessoa sênior** (fase 2) é ambientação neste projeto: a resposta do correio, depois do acerto,
traz o comentário da pessoa sênior escrito no próprio YAML do caso (a `explicacao` já faz esse papel). Uma revisão
automática da consulta do jogador fica para depois.

## 7. Missões de dados (novas, Projeto 5)

Missões curtas que trazem o "puxar e tratar dados" já com o SQL dos distritos 1–3. Ficam no Portal de Dados, que abre
com a primeira promoção. Primeira leva (4 a 6 missões), todas com consulta oficial e testes nas sementes 1 e 2:
- **Pedido de acesso**: escolher a camada e as colunas certas para uma demanda (ex.: Marketing pede CPF aberto para
  campanha; certo: negar o CPF e usar id ou agregado). Ensina mínimo necessário (LGPD art. 6º) e camadas.
- **Validar a carga do dia**: a carga parou na validação; achar duplicados (GROUP BY/HAVING), datas impossíveis e
  linhas órfãs (anti-join) e decidir a regra (remover cópia idêntica, manter a mais recente, quarentena).
- **Painel que caiu**: o painel de Pix "caiu 40%"; provar com a data de carga que foi a carga da madrugada que não
  rodou, não uma queda real.
- **Conciliação**: a soma da área de trabalho não bate com o razão por centavos; achar a causa (arredondamento de
  parcelas, estorno no dia seguinte).
- **Coluna renomeada**: a tabela de origem trocou `valor` por `valor_bruto` e a consulta tratada quebrou.

Dados: tabelas novas no Aurora, só acrescentadas, com sorteio próprio, como o D2/D3. As camadas aparecem no nome da
tabela, com prefixo (`bruta_liquidacoes`, `controle_cargas`), não como esquemas com ponto: a guarda, o runner e os
testes de portabilidade não mudam.

Formato (decisão nossa): as missões são uma **trilha própria** ("Missões de dados", `content/missoes/`), não um
distrito: não têm nivelamento, chefe nem a regra de 3 casos por conceito; usam os cartões de conceito que já existem.
Cada missão é um caso com `etapas`, e uma etapa pode ser de **SQL** (como hoje) ou de **escolha** (opções + resposta +
`por_que`, embaralhadas como as outras): é assim que entram "escolher a camada e as colunas" e "decidir a regra da
carga". Isso é a única mudança de formato (`schema.ts`, `etapas.ts`, testes de conteúdo). O Pipeline (foto 15) é a
apresentação dessas etapas no AuroraOS, não um simulador com estado próprio. Campos de apresentação: remetente,
ambiente e número do chamado. Na web e no celular as missões aparecem numa seção própria, no modo completo (as etapas
de escolha funcionam também no modo leve).

**Servidor de dados** (foto 16), neste projeto: é o Terminal com o selo do ambiente e a lista de tabelas por camada.
Sem cota de consultas e sem medir bytes lidos (contrariaria o antiobjetivo de pressão e exigiria mudar o motor); o
limite que existe é o de hoje (trava de linhas e tempo da consulta). "Produção somente leitura" de verdade fica para a
fase 5.

## 8. Plataforma, distribuição e progresso

- **Empacotamento**: Electron com protocolo próprio `app://`, `contextIsolation`, `sandbox`, sem `nodeIntegration`,
  CSP por cabeçalho (`script-src 'self' 'wasm-unsafe-eval'`), links externos no navegador do sistema, corretor
  ortográfico desligado (baixava dicionário da rede), fuses do Electron (sem RunAsNode, integridade do asar).
  Só o DuckDB "eh" no pacote. Spike que passou: `scratchpad/desktop-spike/electron/` (copiar para o repositório na
  construção, não depender do scratchpad).
- **Qual casca abre**: o app instalado abre o AuroraOS; o site e o celular abrem a interface atual. O AuroraOS também
  fica acessível no site por uma rota própria só para teste e e2e (não anunciada).
- **Pacotes**: `.deb` e AppImage (Ubuntu), instalador NSIS e `.zip` portátil (Windows), gerados no GitHub Actions
  (runners ubuntu e windows). Sem assinatura no começo: o Windows mostra o aviso do SmartScreen ("Mais informações →
  Executar assim mesmo") — informação não conferida em documentação.
- **Atualização automática** (electron-updater com GitHub Releases): só com repositório **público** ou um repositório
  público só para os releases. Decisão do usuário (seção 10).
- **Progresso entre celular e computador**: exportar/importar em arquivo `.json` ou código `DD1.` (gzip + base64url)
  no Perfil, nas duas versões; importar junta com `mergeProgress` (nada se perde, importar duas vezes não muda nada).
  Protótipo com 4 testes no spike. QR só para progresso pequeno (passa do limite com ~120 casos).
- **Supabase no app instalado**: fica para quando o usuário criar a conta. O login de hoje (link mágico com retorno
  para `location.origin`) não volta para `app://`; nessa hora entra o login por código de 6 dígitos e a origem do
  Supabase na CSP. Neste projeto, o app instalado usa exportar/importar; o site continua sincronizando como hoje.
- Referências guardadas no repositório: spike em `docs/superpowers/spikes/2026-12-26-desktop/` e pesquisa em
  `docs/superpowers/research/2026-12-26-dados-num-banco.md`.

## 9. Fontes e o que ainda precisa de conferência

Pesquisas de 26/12 em `scratchpad/pesquisa-banco/relatorio.md` (e a enviada pela outra sessão). A rede bloqueou
bcb.gov.br (normativos), databricks.com, nubank, nttdata e ey.com: várias citações vêm do resumo do buscador.
Regra: nenhum número de norma, prazo ou artigo entra num caso sem conferência no texto oficial; até lá, o jogo usa
cenários plausíveis sem citar norma. Rotina de estágio em dados num banco brasileiro: sem relato público achado,
tratada como cenário plausível.

## 10. Decisões

Do usuário (já tomadas): versão instalada para Ubuntu e Windows; referência só de gênero; manter o celular; começar
como estágio com banco de treinamento e ganhar realismo de dados com o tempo.

Nossas (marcadas para revisão dele):
- Electron (seção 4). Tema Corporativo padrão, Retrô opcional.
- Cargo inicial "Estágio em Dados"; promoções no fim das fases 2, 4 e 6.
- Portal de Dados abre com a primeira promoção (D3 dominado + d3-18), para a promoção ter efeito concreto.
- Exportar/importar progresso como caminho sem Supabase; Supabase no app instalado só quando houver conta.
- Fases agrupam distritos (não os substituem); estado de carreira calculado do progresso; promoção sem reprovação.
- Missões como trilha própria com etapas de SQL ou de escolha; camadas por prefixo de tabela; sem cota no Servidor.
- Revisão de código da fase 2 como ambientação. No app instalado, o Prédio substitui o mapa Phaser.

Pendentes do usuário (não bloqueiam o começo da construção):
1. Repositório público (ou um só para releases) para atualização automática — ou atualizar baixando à mão.
2. Assinatura de código no Windows (conta/certificado) — sem ela, aviso do SmartScreen.
3. Supabase para sincronizar sozinho.

## 11. Fica para quem constrói

Organização dos arquivos do AuroraOS e do gerenciador de janelas; animação do boot; sons (desligados por padrão);
ícone do app; textos de e-mail de cada caso (curtos, a partir da história do YAML); ordem exata das missões; como o
e2e dirige o app empacotado (Playwright `_electron`, como no spike).
