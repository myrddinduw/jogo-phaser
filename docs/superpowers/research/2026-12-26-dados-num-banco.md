# Como funciona a área de dados de um banco: pesquisa para o "Detetive de Dados" (Banco Aurora)

Data da pesquisa: 26/12/2026. Notação usada:
- **[fonte]**: link conferido. Quase sempre li só o **resumo do buscador**, porque a rede desta sessão bloqueou a abertura das páginas (veja a seção 0).
- **(conhecimento geral, não conferido)**: prática de mercado amplamente conhecida, sem fonte aberta nesta pesquisa.
- Os materiais de fornecedores (Databricks, AWS, NTT DATA, Informatica, IBM) são marketing. Os números que eles dão são declarados pela empresa e ninguém os verificou de forma independente.

Todos os dados do jogo continuam sintéticos. Nada aqui usa dados pessoais.

---

## 0. Limitações (o que não consegui abrir)

A busca (WebSearch) funcionou. Já a leitura direta das páginas (WebFetch) falhou com "host não permitido" em: `www.ey.com`, `building.nubank.com`, `www.databricks.com`, `normativos.bcb.gov.br`, `www.nttdata.com`. Por isso, as normas do Banco Central e os blogs foram citados **a partir dos trechos que o buscador devolveu, sem ler o texto integral**. Antes de copiar números de artigos ou prazos exatos para o jogo, vale conferir no site do BCB.

---

## 1. Arquitetura de dados típica de um banco grande

### 1.1 Sistemas de origem
- **Core banking** (contas, depósitos, saldos), **cartões** (autorizador, faturas), **crédito** (originação, contratos, parcelas), **canais** (app, internet banking, agências, ATM), **antifraude** (motor de regras e de score em tempo real), CRM, contabilidade e tesouraria. Nos bancos grandes, muitos desses sistemas ainda rodam em mainframe, com arquivos posicionais e processamento noturno em lote (batch) (conhecimento geral, não conferido).
- Banco do Brasil: um caso da IBM descreve o uso do Db2 Analytics Accelerator com um repositório único para vários produtos, que deu uma "visão 360°" do cliente. Isso sugere legado mainframe/Db2 [IBM](https://www.ibm.com/case-studies/banco-do-brasil).
- Nubank: o banco de produção era o Datomic, com cerca de 190 microsserviços, segundo apresentação de 2018 [SlideShare](https://www.slideshare.net/AndreLannoyTavares/data-infra-and-data-access-in-nubank). Os dados nascem num banco OLTP (transacional) e são copiados para o data lake [SE Daily, 2020](https://softwareengineeringdaily.com/2020/02/06/nubank-data-engineering-with-sujith-nair/).

### 1.2 Ingestão: batch, CDC e streaming
- **Batch**: extração diária (D-1) de arquivos ou tabelas. **CDC** (change data capture): captura as alterações no log do banco de origem. **Streaming**: eventos via Kafka (conhecimento geral, não conferido).
- Itaú, área de Investment Services: arquitetura orientada a eventos com Kafka como "backbone" entre sistemas e camadas do data mesh, tabelas em Open Table Format e AWS Step Functions. O fornecedor diz que dados transacionais chegam ao mesh em menos de 10 minutos e que mais de 3.100 tabelas foram "democratizadas" [NTT DATA](https://www.nttdata.com/insights/case-studies/itau-boosts-data-democratization-for-investment-services).
- Bradesco: um "ingestion manager" leva os dados até a plataforma Databricks [Qiita, relato da palestra DAIS 2024](https://qiita.com/KCbogard/items/b6d4fdbc52b124735b88).
- Santander: na migração para a nuvem, a ingestão legada e a nova rodaram **em paralelo**, com a virada feita em ondas [Databricks DAIS](https://www.databricks.com/dataaisummit/session/santanders-move-cloud-how-one-worlds-largest-banks-rearchitected-its).

### 1.3 Data lake / lakehouse e camadas
- **Arquitetura medalhão**: bronze (bruto), prata (limpo/conformado) e ouro (agregado, pronto para negócio) [Databricks docs](https://docs.databricks.com/lakehouse/medallion.html); [DataCamp PT](https://www.datacamp.com/pt/blog/what-is-medallion-architecture). Muitos bancos dão outros nomes às mesmas camadas, como "raw/trusted/refined" ou "SOR/SOT/SPEC" (conhecimento geral, não conferido).
- **Bradesco** (DAIS 2024): cerca de 5 PB de dados, cerca de 7.500 usuários e mais de 11.000 jobs ativos distribuídos entre Lake, SAS e Teradata. A arquitetura-alvo é um data mesh por domínio de negócio, com Unity Catalog e Lakehouse Monitoring. Cloudera/Hadoop, Teradata e SAS aparecem no cenário "as is" [slides Databricks](https://microsites.databricks.com/sites/default/files/dais/2024/D241427B_Data%20+%20AI%20Summit%202024%20-%20Datamesh_Final_1717812246150001gc0p.pdf). O Teradata foi migrado para o Azure [Teradata](https://www.teradata.com/events/possible/sessions/banco-bradesco).
- **Santander**: saiu do Hadoop on-premises para a nuvem, migrando cerca de 16 PB e mais de 70 aplicações [Databricks DAIS](https://www.databricks.com/dataaisummit/session/santanders-move-cloud-how-one-worlds-largest-banks-rearchitected-its). Criou um "data marketplace" self-service no Azure [Informatica](https://www.informatica.com/customer-success-stories/santander.html).
- **Itaú**: data mesh com quatro pilares (propriedade por domínio, dado como produto, plataforma self-service e governança federada) [NTT DATA](https://dam.nttdata.com/api/public/content/CasoDeEstudo_itau). A AWS é a nuvem estratégica desde 2020. O SageMaker Studio tinha mais de 3.200 usuários, cerca de 350 deles cientistas de dados, em abr/2023 [AWS](https://aws.amazon.com/pt/solutions/case-studies/itau-ml-case-study/).
- **Nubank**: S3 + Spark. "Todas as versões dos dados ficam no Data Lake automaticamente" [Nubank blog](https://building.nubank.com/how-nubank-uses-spark-to-process-data/). Migrou de BigQuery para Databricks SQL em 12 meses, com 17 mil usuários e 40 milhões de consultas por mês [DAIS](https://www.databricks.com/dataaisummit/session/how-nubank-migrated-databricks-sql-reducing-costs-40-and-doubling).
- **Banco do Brasil**: plataforma OdisseIA, com cerca de 5 bilhões de registros por dia [Celent via busca](https://investalk.bb.com.br/noticias/mercado/bbbbas3-e-eleito-o-banco-mais-inovador-do-mundo-por-consultoria-americana); 500 soluções de big data/IA em 10 anos [Baguete](https://www.baguete.com.br/noticias/banco-do-brasil-10-anos-de-investimentos-em-ia-e-big-data).
- **Inter e BTG**: não encontrei fonte pública sobre a arquitetura de dados deles. O Inter unifica dados de 103 fontes no Salesforce, mas isso é CRM, não lake [Salesforce](https://www.salesforce.com/br/customer-stories/inter/).

### 1.4 Data warehouse e data marts
- O DW corporativo legado costuma ser Teradata, Oracle ou Db2, e os **data marts** são recortes por área (risco, marketing, cobrança) (conhecimento geral, não conferido). O caso Bradesco confirma Teradata e SAS como legado convivendo com o lake (slides acima). A tendência é migrar DW e marts para tabelas "ouro" no lakehouse.

### 1.5 Catálogo, linhagem e acesso
- Catálogo e controle de acesso: o Nubank traduziu seu modelo próprio de controle de acesso ao lake para o Unity Catalog [DAIS 2025](https://www.databricks.com/dataaisummit/session/translating-nubanks-data-lake-access-control-model-databricks-unity). No Bradesco, o Unity Catalog é a "porta de entrada" do consumidor (Qiita, acima).
- No Banco do Brasil, o modelo de maturidade em governança tem eixos de qualidade, **metadados (linhagem, catálogo/glossário)** e cultura. O escritório de governança de dados foi criado em 2021 [gov.br](https://www.gov.br/governodigital/pt-br/governanca-de-dados/bb-indice-de-maturidade.pdf).
- **Solicitação de acesso**: o fluxo típico é pedir acesso a uma tabela ou "produto de dado" num portal, com justificativa e finalidade, aprovação do dono do dado (e às vezes do gestor e de segurança), prazo de validade e recertificação periódica. Tabelas com dado pessoal exigem um nível extra (conhecimento geral, não conferido).

### 1.6 Ambientes
- Desenvolvimento → homologação (HML/QA) → produção, com dados mascarados ou sintéticos fora de produção e deploy por pipeline com aprovação (conhecimento geral, não conferido).
- No Nubank, o blog diz que não há um "portão de aprovação pesado" entre engenheiro e produção, e quem constrói o pipeline continua dono dele [Nubank blog](https://building.nubank.com/a-day-in-the-life-of-an-analytics-engineer-at-nubank/). Bancos tradicionais tendem a ter gestão de mudanças (GMUD/CAB) mais formal (conhecimento geral, não conferido).
- A Res. CMN 4.893/2021 exige política de segurança cibernética e regras para contratar nuvem, além de registro e análise de **incidentes relevantes** [texto via ANCORD](https://www.ancord.org.br/wp-content/uploads/2021/03/Resolucao-CMN-n-4.893-de-26_2_2021.pdf). Ela foi alterada ou complementada em 2025 (Res. CMN 5.274) [Legisweb](https://www.legisweb.com.br/legislacao/?id=488277).

### 1.7 LGPD: mascaramento e anonimização
- **Anonimização** (art. 5º, XI da LGPD): uso de meios técnicos razoáveis para que o dado perca a possibilidade de associação a um indivíduo. O dado anonimizado não é dado pessoal (art. 12). **Pseudonimização** (art. 13): o dado só pode ser reassociado com uma informação adicional mantida separadamente pelo controlador, ou seja, é reversível [Lei 13.709](https://legis.senado.leg.br/norma/27457334/publicacao/27457731); [UFRGS](https://www.ufrgs.br/proprivacidade/?p=6792); [ANPD, estudo preliminar](https://www.gov.br/anpd/pt-br/assuntos/regulacao/agenda-regulatoria-1/cp-estudo-preliminar_anonimizacao_e_pseudon.pdf/@@display-file/file).
- Na prática, quem analisa vê o CPF como hash ou token, o nome mascarado, a data de nascimento como faixa etária e o CEP truncado. Ver o dado aberto exige finalidade justificada e aprovação (conhecimento geral, não conferido).

### 1.8 Governança e qualidade de dados
- **Resolução Conjunta nº 18/2025** (28/11/2025): exige uma **política de qualidade das informações enviadas ao BCB**, um diretor responsável e testes de qualidade, incluindo **conciliações com os sistemas internos antes do envio**. Começou a valer em 1º/1/2026, com prazo de adaptação até 31/12/2026 [Legisweb](https://www.legisweb.com.br/legislacao/?id=487039); [PwC](https://www.pwc.com.br/pt/estudos/setores-atividade/financeiro/2026/resolucao-conjunta-n-18-2025.html); [Finsiders](https://finsidersbrasil.com.br/regulamentacao/resolucao-conjunta-no-18-prazo-vira-o-maior-risco-da-qualidade-de-dados/); [Chambers](https://chambers.com/articles/resolução-conjunta-nº-18-política-de-qualidade-das-informações-ao-banco-central-do-brasil). Como a pessoa entra em jan–mar/2027, logo depois desse prazo, o tema deve estar muito presente no mercado.
- **BCBS 239** (Basileia, 2013): 14 princípios de agregação e reporte de dados de risco, entre eles exatidão, completude, tempestividade e adaptabilidade. A linhagem aparece como peça-chave para comprovar qualidade [BIS](https://www.bis.org/publ/bcbs239.pdf); [Wikipedia](https://en.wikipedia.org/wiki/BCBS_239).
- **Papéis**: **dono do dado** (data owner, da área de negócio, que aprova acesso e define as regras), **data steward** (cuida das definições, do glossário e das regras de qualidade), **custodiante** (TI/engenharia) e escritório de governança (conhecimento geral, não conferido). As regras de qualidade mais comuns são completude (% de nulos), unicidade (chave duplicada), validade (domínio, formato de CPF), consistência entre sistemas, tempestividade (a carga chegou até as 6h?) e conciliação com a contabilidade (conhecimento geral, não conferido).

---

## 2. Dia a dia e carreira

### 2.1 O que se vê em fontes
- No Nubank, o dia começa com uma daily da squad (engenharia, cientistas de dados, analistas de negócio e analytics engineers). O trabalho inclui ajustar pipelines Spark (particionamento, shuffle, leituras desnecessárias) porque isso afeta o custo. A **revisão de código** avalia schema, governança, performance e aderência aos **contratos de dados** da squad [Nubank blog](https://building.nubank.com/a-day-in-the-life-of-an-analytics-engineer-at-nubank/). O analytics engineer (ex-analista de dados) é a ponte entre a infraestrutura de dados e a squad [Nubank](https://building.nubank.com/analytics-engineer-at-nubank/).
- Vagas de **cientista de dados pleno** em banco e crédito pedem Python, SQL, pandas, PySpark, scikit-learn, modelos de crédito (application e behaviour score), **monitoramento de modelos em produção**, MLOps (MLflow, versionamento, testes), nuvem AWS/Azure e Databricks. Conhecer os dados do **SCR** do Bacen aparece como diferencial [Banco PAN](https://job-boards.greenhouse.io/bancopan/jobs/5602677004); [Serasa Experian](https://jobs.experian.com/job/cientista-de-dados-pleno-in-sao-paulo-brazil-jid-5153); [Indeed, agregado](https://br.indeed.com/q-data-science-vagas.html).
- O SAS continua no legado (Bradesco: jobs em SAS, nos slides acima). O Itaú usa SageMaker para os cientistas de dados (AWS, acima). Não encontrei fonte que descreva a troca de SAS por Python no Itaú.

### 2.2 Tarefas por nível (conhecimento geral, não conferido, salvo onde indicado)
| Nível | Recebe | Ferramentas |
|---|---|---|
| Estagiário | consultas ad hoc simples, atualizar relatórios e planilhas recorrentes, conferir números, documentar tabelas | SQL, Excel, Power BI |
| Júnior | relatórios e painéis próprios, chamados com SLA, análises descritivas, regras de qualidade, automatizar planilhas com Python | SQL, Python/pandas, Power BI/Tableau, Git |
| Pleno | dono de análises e pipelines de ponta a ponta, modelos (crédito, fraude, churn), feature engineering em PySpark, monitoramento (PSI, KS, AUC), conversas diretas com a área de negócio | PySpark/Databricks, MLflow, Airflow, Git/CI ([vagas acima](https://jobs.experian.com/job/cientista-de-dados-pleno-in-sao-paulo-brazil-jid-5153)) |
| Sênior | desenho de soluções, revisão de código e de modelos dos colegas, interface com validação de modelos, auditoria e regulador, mentoria | idem, mais arquitetura |

### 2.3 Entrevista de estágio ou júnior
- Relatos de candidatos (datas variadas): **testes online de lógica e SQL**, às vezes Python/pandas, um **case ou desafio técnico** e entrevistas comportamental e técnica. Para cientista no Itaú, um relato cita uma prova de até 3 horas (ML, estatística, combinatória, SQL) e uma sabatina técnica. O Bradesco tem processos com testes online, entrevistas e painel de negócios. Programas de estágio do Itaú citaram Excel, Python, Power BI e SQL [Glassdoor Itaú](https://www.glassdoor.sg/Interview/Itaú-Unibanco-Interview-E10999-RVW101272712.htm); [Glassdoor Bradesco](https://static.glassdoor.com.ar/Interview/Banco-Bradesco-Interview-Questions-E10997_P12.htm); [ABES](https://abes.org.br/itau-unibanco-abre-100-vagas-para-profissionais-de-dados/); [Serasa, estágio em dados](https://www.serasaexperian.com.br/carreiras/blog-carreiras/estagio-em-dados/). Relatos individuais servem de indício, não de regra.
- Tópicos prováveis: JOINs, GROUP BY/HAVING, NULL, funções de janela, leitura e correção de código, estatística básica (média vs. mediana, viés), explicar um gráfico para um gestor (conhecimento geral, não conferido).

---

## 3. Áreas de negócio e seus problemas de dados

| Área | Problemas de dados típicos | O que foi conferido |
|---|---|---|
| **Crédito (concessão)** | score de aplicação e de comportamento, política de corte, PD/LGD/EAD, safras (vintage), inadimplência acima de 90 dias | Abordagens IRB: a básica estima a PD internamente; a avançada estima PD, LGD e EAD e precisa de autorização do BCB (Res. BCB 303/2023, que substituiu a Circ. 3.648) [Normas Brasil](https://www.normasbrasil.com.br/norma/resolucao-303-2023_443348.html); [Circ. 3.648](https://bcb.gov.br/htms/Normativ/CIRCULAR3648.pdf). **Res. CMN 4.966/2021**: perda esperada em 3 estágios no estilo IFRS 9, em vigor desde jan/2025 [KPMG](https://kpmg.com/br/pt/insights/2025/09/resolucao-4966.html); [Capital Aberto](https://www.capitalaberto.com.br/regulacao/2024/10/bancoes-em-reta-final-para-alinhar-normas-locais-ao-padrao-ifrs-9) |
| **Cobrança** | priorizar quem contatar, propensão a pagar, roll rate entre faixas de atraso, efetividade de acordos | conhecimento geral, não conferido |
| **Fraude** | regras e modelos em tempo real, classes muito desbalanceadas, rótulo que chega com atraso (contestação), falso positivo × atrito para o cliente | conhecimento geral, não conferido |
| **PLD/FT** | monitorar transações, montar dossiê, comunicar ao **COAF** | Circ. BCB 3.978/2020: até 45 dias para monitoramento e seleção, mais até 45 dias para análise. A comunicação ao COAF vem logo após a decisão (há divergência entre fontes sobre o prazo exato). Novas comunicações (câmbio em espécie, cripto em carteira autocustodiada, a partir de US$ 10 mil) têm transição em jan/2027 [Circ. 3.978](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/50905/Circ_3978_v6_P.pdf); [GlobalSuite](https://www.globalsuitesolutions.com/pt/circular-bcb-3978-pld-ft/); [Voto BC 115/2026](https://normativos.bcb.gov.br/Votos/BCB/2026115/Voto_do_BC_115_2026.pdf) |
| **Risco de mercado e liquidez** | VaR, sensibilidade a juros, testes de estresse, LCR/NSFR | Res. CMN 4.557/2017 (gestão integrada de riscos, CRO obrigatório, segmentos S1–S4) [BCB](https://www.bcb.gov.br/content/financialstability/Brazilian_Prudential_Financial_Regulation_Docs/ResolutionCMN4557.pdf); [GlobalSuite](https://www.globalsuitesolutions.com/pt/resolucao-cmn-4557-gerenciamento-de-riscos/). LCR: Res. CMN 4.401/2015 (ativo acima de R$ 100 bi) e Circ. 3.749. Abaixo do mínimo, a instituição manda relatório diário ao BCB [Normas Brasil](https://www.normasbrasil.com.br/norma/resolucao-4401-2015_478944.html) |
| **Tesouraria** | posição de caixa, funding, ALM, marcação a mercado | conhecimento geral, não conferido |
| **Cartões** | autorização, limite, faturamento, rotativo, cashback/programa de pontos | conhecimento geral, não conferido |
| **Investimentos** | suitability (perfil do investidor), captação líquida, churn de carteira | conhecimento geral, não conferido |
| **Ouvidoria/SAC** | classificar reclamações (texto), causa-raiz, prazo | Ouvidoria: resposta em até **10 dias úteis**, prorrogáveis uma vez (Res. CMN 4.860/2020, art. 6º §2º) [Legisweb](https://www.legisweb.com.br/legislacao/?id=403176); [relatório BV](https://www.bv.com.br/documents/d/portal/relatorio-ouvidoria-2s24-1) |
| **Marketing/CRM** | segmentação, propensão, campanhas, teste A/B, churn | conhecimento geral, não conferido |
| **Compliance** | trilhas de auditoria, controles, conformidade com a LGPD | LGPD (seção 1.7) |
| **Contabilidade/regulatório** | fechamento, conciliação, documentos ao BCB | **Doc. 4010** (balancete COSIF): mensal, até o dia 18 do mês seguinte, em XML via STA [BCB leiaute](https://www.bcb.gov.br/content/estabilidadefinanceira/cosif_leiautes/Leiaute_4010_xmlV1.pdf). **SCR / Doc. 3040**: dados de risco de crédito por operação, envio mensal. O 3042 faz correções e o 3044 registra eventos [Manual 3040](https://www.bcb.gov.br/content/estabilidadefinanceira/Leiaute_de_documentos/scrdoc3040/ManualEnvio3040.pdf); [Instruções](https://www.bcb.gov.br/content/estabilidadefinanceira/Leiaute_de_documentos/scrdoc3040/SCR_InstrucoesDePreenchimento_Doc3040.pdf). A IN BCB 733/2026 muda o leiaute do 3040 a partir da data-base nov/2026 (só vi o trecho) [Legisweb](https://www.legisweb.com.br/legislacao/?id=495270). Os balancetes são dados abertos [BCB dados abertos](https://dadosabertos.bcb.gov.br/dataset/ifs-balancetes), uma boa fonte **pública e agregada** para o jogo |
| **Open Finance** | receber e enviar dados de clientes de outras instituições com consentimento | Res. Conjunta nº 1/2020. Consentimento é uma manifestação livre, informada, prévia e inequívoca, para finalidades determinadas [BCB](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf). A fase 1 tratou de produtos, serviços e canais [Sicredi](https://www.sicredi.com.br/site/blog/open-finance/entenda-o-compartilhamento-de-dados-do-open-finance/). Regras de parcerias endurecidas em 2026 [Capital Aberto](https://capitalaberto.com.br/regulacao/2026/10/bc-endurece-regras-de-parcerias-no-open-finance) |

---

## 4. Rotina realista que vira mecânica de jogo

| Rotina real | Base | Mecânica |
|---|---|---|
| **Chamados/tickets com SLA** | conhecimento geral, não conferido | fila de chamados com prioridade e prazo em "dias do jogo"; atrasar custa reputação |
| **Fechamento do mês** | prazo do 4010 até o dia 18 [BCB](https://www.bcb.gov.br/content/estabilidadefinanceira/cosif_leiautes/Leiaute_4010_xmlV1.pdf) | "semana de fechamento": mais chamados, prazo apertado, números precisam bater |
| **Conciliação** | RC 18 exige conciliar com os sistemas internos antes de enviar ao BCB [Legisweb](https://www.legisweb.com.br/legislacao/?id=487039) | minijogo: somar o lake vs. o razão contábil e achar a diferença (duplicata, fuso, estorno) |
| **Incidente de qualidade** | BCBS 239 / RC 18 (acima) | alerta "carga de cartões veio com 30% de nulos": investigar, abrir incidente, comunicar o dono do dado |
| **Auditoria** | trilha exigida pelas normas de risco, PLD e cibersegurança (acima) | auditor pede "de onde veio esse número?": o jogador mostra a linhagem (consulta + tabela de origem) |
| **Revisão de código** | Nubank: revisão olha schema, governança e performance [blog](https://building.nubank.com/a-day-in-the-life-of-an-analytics-engineer-at-nubank/) | um NPC sênior comenta o SQL do jogador; o jogador também revisa o SQL de um colega e acha o bug |
| **Aprovação para produção** | GMUD/CAB em bancos tradicionais (conhecimento geral, não conferido) | checklist: testes, revisão, janela de deploy, plano de rollback |
| **Pedido de acesso** | seção 1.5 | formulário com finalidade; pedir dado pessoal sem justificativa é negado |
| **Reunião com o negócio** | daily e squads multifuncionais [Nubank](https://building.nubank.com/a-day-in-the-life-of-an-analytics-engineer-at-nubank/) | diálogo em que o gestor pede "a inadimplência", o jogador precisa perguntar "qual definição? 30 ou 90 dias? qual safra?" |

---

## 5. Proposta de progressão: 6 fases de carreira

Cada fase aumenta o realismo do ambiente de dados. Os distritos existentes (D1 WHERE/NULL, D2 GROUP BY, D3 JOINs, depois planilhas/Power BI, Python/pandas, estatística, ML) entram como o "conteúdo" de cada fase.

### Fase 1: Estagiário, banco de treinamento (D1, D2)
- **Ambiente**: o `aurora_treino` (SQLite/Postgres sintético), pronto e limpo, com poucas tabelas (clientes, contas, transações). Tudo liberado.
- **Mecânica nova**: chamados simples com SLA generoso, mentor NPC, glossário de termos bancários.
- **Ensina**: SELECT, WHERE, NULL (`IS NULL` vs `= NULL`), GROUP BY, COUNT/SUM.
- **Caso**: "A gerente da agência 0412 quer saber quantos clientes não têm e-mail cadastrado." Armadilha: e-mail vazio `''` × `NULL`.

### Fase 2: Estagiário avançado, réplica de homologação (D3, planilhas/Power BI)
- **Ambiente**: réplica HML com **dados mascarados** (CPF em hash, nome "C****") e várias tabelas com chaves que nem sempre batem.
- **Mecânica nova**: dicionário de dados incompleto (o jogador descobre o significado das colunas), entrega em planilha e painel, primeira **revisão de código** por um sênior.
- **Ensina**: INNER/LEFT JOIN, duplicação por JOIN 1:N, painel básico, explicar o número.
- **Caso**: "O painel de cartões mostra faturamento 2× maior que a contabilidade." Causa: JOIN com a tabela de parcelas multiplicou as linhas.

### Fase 3: Analista júnior, pedido de acesso ao lake (Python/pandas)
- **Ambiente**: o data lake do Aurora com camadas **bronze/prata/ouro** e um catálogo. O jogador só lê o que pediu.
- **Mecânica nova**: **formulário de acesso** (finalidade, tabelas, prazo; o dono do dado aprova ou nega, e a LGPD conta), catálogo com dono e data steward, cota de custo das consultas.
- **Ensina**: ler o catálogo, escolher a camada certa (ouro para relatório, prata para análise), pandas para limpar e juntar.
- **Caso**: "Marketing pede a lista de clientes com CPF aberto para uma campanha." Resposta certa: negar e propor ID pseudonimizado ou agregado. Pedir só as colunas necessárias rende bônus.

### Fase 4: Analista júnior/pleno, ingestão e tratamento (pandas, estatística)
- **Ambiente**: o jogador recebe arquivos crus (posicional do "mainframe", CSV com encoding errado, eventos atrasados do CDC) e monta o fluxo bronze → prata.
- **Mecânica nova**: **regras de qualidade** (completude, unicidade, validade, tempestividade), **incidente de qualidade**, **conciliação** com o razão contábil na semana de **fechamento do mês**, pipeline agendado no estilo Airflow (DAG simplificada).
- **Ensina**: tipos e datas, deduplicação, tratamento de nulos e outliers, estatística descritiva, distribuição.
- **Caso**: "Dia 15, fechamento. O total de saldos da prata está R$ 1,2 mi abaixo do balancete." Causa: estornos do dia 31 chegaram no D+1 pelo CDC, e a carga filtrou pela data de processamento em vez da data contábil.

### Fase 5: Analista pleno, produção somente leitura e auditoria (estatística, ML de crédito)
- **Ambiente**: as tabelas de produção (sintéticas) são **somente leitura**. Qualquer mudança passa por **aprovação para produção** (testes, revisão, janela, rollback).
- **Mecânica nova**: **auditoria** pede a linhagem de um número regulatório (inspirado no SCR/3040 e na RC 18), reuniões com a área de crédito, primeiro modelo de **PD** (regressão logística), definição de alvo (atraso acima de 90 dias em 12 meses), safras, KS/AUC.
- **Ensina**: amostragem fora do tempo (out-of-time), vazamento de informação (leakage), métricas, explicar o modelo para o negócio e para o auditor.
- **Caso**: "O modelo de crédito tem AUC 0,98 no teste." Causa: a variável `dias_em_atraso_atual` vaza o alvo. O jogador precisa achar e remover.

### Fase 6: Cientista de dados pleno, modelo em produção monitorado (ML de fraude, MLOps)
- **Ambiente**: um modelo de **fraude** e o de PD rodando em "produção", com painéis de monitoramento.
- **Mecânica nova**: alertas de **drift** (PSI), queda de desempenho, rótulo de fraude que chega com atraso, trade-off entre falso positivo e atrito do cliente, comitê de modelos, casos de PLD que viram dossiê com prazo (inspirado na Circ. 3.978).
- **Ensina**: classes desbalanceadas, precisão/recall, escolha de limiar com custo, monitoramento, re-treino, documentação.
- **Caso**: "Desde a campanha de Pix por aproximação, a taxa de bloqueio subiu 3× e a ouvidoria lotou (prazo de 10 dias úteis)." O jogador detecta o drift na feature `canal`, ajusta o limiar com a matriz de custo e documenta para o comitê.

**Promoções** (estagiário → júnior → pleno) acontecem ao fim das fases 2, 4 e 6, em uma "entrevista" com perguntas como as das seções 2.3 e 5. Isso serve também de treino para a seleção de jan–mar/2027.

---

## Resumo (até 15 linhas)
1. Bancos grandes no Brasil convivem com legado (mainframe, Teradata, SAS, Hadoop) e migram para lakehouse/data mesh na nuvem: Bradesco (cerca de 5 PB, Unity Catalog), Santander (cerca de 16 PB migrados), Itaú (data mesh + Kafka, SageMaker), Nubank (S3/Spark → Databricks, 17 mil usuários). Quase tudo vem de material de fornecedor.
2. Não achei fontes públicas sobre a arquitetura de Inter e BTG. A do BB aparece só de forma parcial (governança, OdisseIA).
3. Camadas bronze/prata/ouro, catálogo, linhagem, pedido de acesso com dono do dado e mascaramento LGPD (anonimização irreversível × pseudonimização reversível) são o padrão.
4. Novidade regulatória forte: a **Resolução Conjunta 18/2025** (qualidade dos dados enviados ao BCB, com conciliação obrigatória) tem prazo em 31/12/2026, logo antes da janela de estágio. Vale citar em entrevista.
5. Normas conferidas por resumo: 4.557 (riscos), 4.966 (perda esperada), Res. BCB 303 (IRB PD/LGD/EAD), 3.978 (PLD/COAF), 4.401 (LCR), 4.860 (ouvidoria, 10 dias úteis), 4.893 (cyber), docs 3040 (SCR) e 4010 (COSIF), Open Finance (RC 1/2020).
6. As vagas de pleno pedem SQL, Python, PySpark/Databricks, modelos de crédito, monitoramento e MLOps. O estágio cobra SQL, lógica, Excel/Power BI e um case.
7. Rotinas que viram mecânica: chamados com SLA, fechamento e conciliação, incidentes de qualidade, auditoria/linhagem, revisão de código, aprovação para produção, pedido de acesso e reuniões de definição de métrica.
8. Progressão proposta em 6 fases: treino → HML mascarada → acesso ao lake → ingestão/tratamento → produção somente leitura + auditoria + PD → modelo de fraude monitorado.
9. Limitação: a rede bloqueou a abertura de bcb.gov.br (normativos), databricks.com, nubank, nttdata e ey.com. As citações vêm de resumos de busca, então confira artigos e prazos no texto oficial antes de usar no jogo.
