# Detetive de Dados: pacote de aprofundamento (20/12/2026)

Recebido da outra conversa em 20/12/2026 e salvo aqui sem alterações. Parte 1: prompts por etapa. Parte 2: pesquisa e plano aprofundado.

---

# Detetive de Dados: prompts melhorados por etapa de construção

Para a sessão "Claude code game setup" (repo myrddinduw/jogo-phaser, branch `detetive-projeto-1`). Escritos em 20/12/2026 depois de ler o design, o plano do Projeto 1 e o código das Tasks 1 a 4.

## Prompt 0: como usar este pacote (ler primeiro)

```
Este pacote é a análise aprofundada do plano que foi pedida ("analisar e aprofundar todo o plano antes de
construir"). A pesquisa já está feita e resumida no documento anexo; não refaça a pesquisa.

1. Salve este pacote inteiro em docs/superpowers/specs/2026-12-20-detetive-aprofundamento.md e faça commit.
2. Não desfaça nem refaça as Tasks já concluídas. Aplique as emendas abaixo por cima delas, na ordem dos prompts,
   cada uma com teste primeiro (TDD), como você já vem fazendo.
3. Atualize o plano docs/superpowers/plans/2026-12-20-detetive-de-dados-projeto-1.md: acrescente as emendas
   nas Tasks correspondentes (marcadas "Emenda 20/12") e uma Task 2b "Emendas no gerador e no motor".
4. Atualize o design (seção 5.1 e uma nova seção "Roteiro aprofundado") com o conteúdo da seção 6 do anexo.
5. Continue a construção até o fim do Projeto 1, sem parar para pedir aprovação. Pare só no que é da pessoa:
   criar contas (Supabase, hospedagem), senhas e chaves.
6. Regras que valem para tudo:
   - Textos da interface falam com quem joga por "você" (sem flexão de gênero: nada de "a jogadora"/"o jogador"
     na tela). Português do Brasil.
   - Quem joga já tem SQL e Python em nível intermediário e cursa Estatística. Sessões curtas e focadas:
     cada caso de 5 a 15 min, cada item do celular de 1 a 3 min, nada de animação que atrase o exercício.
   - Toda afirmação técnica nos casos (sintaxe, função, métrica) conferida na documentação oficial ou num teste.
7. Direção nova, pedida pela pessoa em 20/12: além do banco, o jogo deve preparar para as seleções de
   estágio em que ela está (Vivo, Banco ABC, Votorantim, NCS, Movida, Porto, FGC, Just Solutions e outras;
   entrevistas de janeiro a março de 2027). Elas cobram teste de raciocínio cronometrado (sequências,
   matrizes, porcentagem, tabelas, lógica condicional), estudo de caso, entrevista comportamental e técnica
   (SQL, Excel, Power BI, estatística). Por isso: (a) o Distrito 1 ganha enigmas no formato desses testes e um
   modo cronometrado (Prompts 6 e 10); (b) o Projeto 2 passa a ser a Trilha de Seleção (Prompt 13), antes do
   Distrito 2. Registre essa ordem no plano e no design.
8. No fim, informe o que foi feito, o que ficou pendente e o que depende da pessoa.
```

## Prompt 1 (Task 2b): emendas no gerador e no motor já construídos

```
Objetivo: fechar cinco buracos no que já existe (src/data/aurora.ts, src/engine/*).

A. Gerador do Banco Aurora (src/data/aurora.ts), anomalias que o Distrito 1 consegue achar só com WHERE.
   Plante, com quantidades exatas e em clientes diferentes dos já anômalos (renda negativa, nascimento futuro)
   e que não sejam copiados pelos duplicados:
   - 5 clientes com segmento fora do domínio: 'Varejo', 'VAREJO', 'alta renda', 'Alta_Renda', 'privado'.
   - 4 clientes com cidade suja: ' São Paulo', 'SAO PAULO', 'Curitiba ' e 'rio de janeiro' (com a UF certa).
   - 3 clientes com UF que não bate com a cidade (ex.: Curitiba/SP).
   - Garanta pelo menos 3 contas do tipo 'poupanca' com saldo negativo em qualquer semente (poupança não fica negativa).
   Mantenha o esquema igual (a semente muda valores, nunca colunas). Testes: contagens exatas nas sementes 1 e 2;
   os duplicados continuam sem copiar nenhuma anomalia.

B. Segurança do DuckDB (vale no Node dos testes e no navegador). Depois de carregar o Aurora, rode:
   SET enable_external_access = false;
   SET autoinstall_known_extensions = false;
   SET autoload_known_extensions = false;
   SET lock_configuration = true;
   (Confira os nomes na documentação "Securing DuckDB" da versão instalada; se algum não existir no WASM,
   registre no plano e siga com os que existem.)
   Teste: SELECT * FROM read_csv('https://example.com/x.csv') é recusado com mensagem educativa
   ("Aqui não dá para ler arquivos ou endereços de fora do Banco Aurora."), e SET threads = 1 falha.

C. Resultado determinístico. Crie em tests/content.test.ts (ou num utilitário de teste) a checagem
   "resultado estável": carregue o Aurora com as linhas de cada tabela inseridas em ordem embaralhada
   (mesma semente de dados, outra ordem física) e exija que cada consulta oficial dê o mesmo resultado
   (mesma sequência quando correcao.ordem = true; mesmo conjunto quando false). Isso pega ORDER BY com
   empate e LIMIT sem desempate.

D. Diagnóstico da correção (src/engine/compare.ts) sem entregar a resposta. Mantenha as mensagens atuais e
   devolva também:
   - extras: até 5 linhas do resultado de quem joga que não estão no esperado (são dela, não revelam nada)
     e o total de extras: "3 linhas do seu resultado não deveriam estar aí."
   - faltando: só a contagem: "Faltam 2 linhas."
   - colunaSuspeita: quando o número de linhas bate mas há diferença, o índice da primeira coluna cujos
     valores (como conjunto) diferem: "A 2ª coluna tem valores diferentes do esperado."
   Mude o tipo Verdict para { ok, problemas, extras?: { total, amostra }, faltando?: number, colunaSuspeita?: number }.
   Testes para cada caso, incluindo NULL × 'NULL' e 10.50 × 10.5.

E. Aviso de portabilidade (src/engine/portability.ts): portabilityNotes(sql): string[] detecta, fora de
   strings e comentários, sintaxe própria do DuckDB e devolve o equivalente portátil, sem bloquear:
   QUALIFY → "use subconsulta/CTE com ROW_NUMBER()"; GROUP BY ALL → "liste as colunas"; ILIKE →
   "LOWER(col) LIKE"; '::' → "CAST(x AS tipo)"; COLUMNS( → "liste as colunas"; LIMIT → nota curta
   "em SQL Server é TOP; no padrão, FETCH FIRST n ROWS ONLY" (só na primeira vez que aparecer no caso).
   Testes com cada padrão e com o padrão dentro de uma string (não deve avisar).

Pronto quando: npm test e npm run typecheck passam; commit "Emendas: anomalias do D1, segurança do DuckDB,
resultado estável, diagnóstico e portabilidade".
```

## Prompt 2 (Task 4, emenda): formato de caso para ensinar, não só corrigir

```
Amplie src/content/schema.ts (YAML em snake_case, como já está) com campos opcionais, todos validados:
- area: atendimento | cadastro | marketing | produtos | transacoes | cartoes | cobranca | fraude | credito |
  risco | engenharia | regulacao (obrigatório a partir do Distrito 2; opcional no 1 com padrão 'atendimento').
- dificuldade: 1 | 2 | 3 (padrão 1). minutos: número estimado (padrão 8).
- reflexao: pergunta curta de autoexplicação mostrada depois do acerto ("Por que = NULL não funciona?").
  Resposta livre, não corrigida, guardada no registro de eventos.
- pedir_confianca: boolean (padrão true para prever-saida e logica). Antes de entregar, "Quão certa está a
  sua resposta? Chute / Acho que sim / Tenho certeza".
- variantes (prever-saida e logica): lista de { consulta?, tabela?, pergunta?, opcoes, resposta } usada nas
  revisões. Cada variante validada como o caso principal.
- etapas (investigacao, para os próximos distritos): lista de { pergunta, consulta_oficial, correcao? };
  o caso só resolve quando todas as etapas passam. Só o formato e a validação agora; a tela pode ficar
  para o Projeto 2, mas registre isso no plano.

Cartões de conceito: content/conceitos/d1.yaml com um cartão por conceito do distrito:
{ id, titulo, resumo (até 4 frases), exemplo_resolvido: { consulta, tabela_mini, resultado, comentario },
  exemplo_lacuna: { consulta_com_lacuna, opcoes, resposta }, armadilha: frase curta }.
Os 6 conceitos do D1: select-colunas, where-filtros, ordenacao-limite, null-logica, operadores-logicos,
qualidade-dados. O cartão aparece antes do primeiro caso que usa o conceito (PRIMM: ver, prever, depois fazer)
e fica sempre acessível pelo botão "Conceito".

Testes de conteúdo a acrescentar (além dos que o plano já tem):
- cada conceito citado em casos tem cartão; cada cartão tem exemplo que roda (tabela_mini temporária) e
  produz `resultado`;
- cada variante de prever-saida roda e produz o texto da opção certa;
- "resultado estável" do Prompt 1C para toda consulta oficial;
- nomes de mini-tabelas não colidem com tabelas do Aurora (prefixo ou sufixo _mini);
- nenhuma consulta oficial usa sintaxe que portabilityNotes marca, salvo se o caso tiver
  `permite_duckdb: true` e a explicação citar a diferença.
```

## Prompt 3 (Task 5, emenda): progresso que ensina

```
Em src/progress/model.ts, mantendo as regras do plano (domínio = 3 acertos sem dica em casos diferentes;
revisão em 1, 3, 7, 14, 30 dias):

1. Revisão com variação. recordReview recebe qual variante foi usada. Regra de escolha (função pura
   pickReviewVariant(caso, step)): investigação e dados-sujos revisados rodam na base B (semente 2) e com
   anti-decoreba ligado; prever-saida e logica usam a variante de índice step % (variantes.length + 1),
   onde 0 é o item original. Teste: nunca repete o mesmo item em duas revisões seguidas quando há variante.
2. Fila intercalada. dueReviews devolve a fila ordenada de modo que dois itens seguidos não sejam do mesmo
   conceito quando houver outra opção (teste com 6 itens de 3 conceitos).
3. Registro de eventos. Acrescente a Progress um array events (máx. 5.000, descarta os mais antigos):
   { at, caseId, tipo, conceitos, modo: 'caso'|'revisao'|'nivelamento', correto, dicas, segundos,
     confianca?: 0|1|2, variante?, reflexao? }.
   Função exportEventsCsv(p): string (cabeçalho em português, separador vírgula, datas ISO).
   Esses dados serão analisados por quem joga nos Distritos 9 e 10.
4. Calibração. calibration(p) devolve, para cada nível de confiança, quantas respostas e a taxa de acerto.

Testes para cada item com datas fixas.
```

## Prompt 4 (Task 6, emenda): sincronização sem conflito com o roteador

```
1. Supabase com fluxo PKCE: createClient(url, anonKey, { auth: { flowType: 'pkce', detectSessionInUrl: true,
   persistSession: true } }). O padrão do supabase-js é o fluxo implícito, que devolve o token no "#" e colide
   com o roteador por hash; com PKCE o retorno vem como ?code= na query. Confira isso na documentação da
   versão instalada (2.120.x) antes de codar.
2. parseRoute ignora a query (?code=…) e o roteador não reescreve o hash enquanto a sessão está sendo trocada.
   Depois do login, limpe a query com history.replaceState e volte para a rota onde a pessoa estava (guarde a
   rota em sessionStorage antes de pedir o link). Teste unitário do parseRoute com '?code=abc#/caso/d1-03'.
3. Migração: além de progresso, crie a tabela eventos(user_id uuid references auth.users, id text,
   data jsonb, at timestamptz, primary key(user_id, id)) com RLS "só o dono" (select/insert; sem update e
   delete). Sincronize os eventos por união (id = at + caseId); nunca apague evento remoto.
4. Mesclagem: além de "mais recente vence" por item, a revisão de um caso nunca regride um passo já
   concluído em outro aparelho quando os dois têm a mesma data de atualização (teste).
5. docs/SETUP-CONTAS.md: no passo do Supabase, inclua liberar a URL do site publicado em
   Authentication > URL Configuration (Site URL e Redirect URLs) e testar o link mágico no celular.
```

## Prompt 5 (Task 7, emenda): tela de investigação

```
Além do que o plano descreve:
1. DuckDB no worker assíncrono, carregado só quando um caso precisa. Cada execução tem tempo máximo de
   10 s; botão Cancelar usa AsyncDuckDBConnection.cancelSent() (confira a API na versão instalada).
   Ao estourar o tempo: "A consulta demorou demais. Será que faltou um filtro ou um JOIN gerou linhas demais?"
2. Resultado exibido até 500 linhas, com o total ("mostrando 500 de 6.123 linhas").
3. Ao entregar e errar, mostre o diagnóstico do Prompt 1D: problemas, amostra das linhas extras, contagem
   das que faltam, coluna suspeita. Nunca mostre linhas do resultado esperado.
4. Mostre as notas de portabilidade (Prompt 1E) num aviso discreto abaixo do editor.
5. PRIMM no fluxo: na primeira vez que um conceito aparece, o cartão de conceito abre antes do caso
   (exemplo resolvido, depois o exemplo com lacuna para prever). Botão "Conceito" sempre disponível.
6. Depois do acerto: estrelas, explicação oficial, alternativa, nota de portabilidade se houver, e a
   pergunta de reflexão (campo de uma linha, "Pular" permitido). Salve no registro de eventos com o tempo gasto.
7. Painel de tabelas: nome, colunas e tipos do Aurora, com 5 linhas de exemplo por tabela (consulta pronta).
8. Atalhos: Ctrl/Cmd+Enter executa; Ctrl/Cmd+Shift+Enter entrega.

Teste de ponta a ponta (Playwright, entra na Task 13): consulta com produto cartesiano é cancelada pelo tempo
máximo e a tela continua usável; read_csv de URL mostra a mensagem educativa.
```

## Prompt 6 (Task 8, emenda): desafios de escolha e peças

```
1. prever-saida e logica pedem a confiança antes de confirmar (quando pedir_confianca), e mostram depois:
   "Você disse 'Tenho certeza' e errou: vale rever este ponto." Grave no evento.
2. As opções erradas de prever-saida devem ser erros plausíveis (o resultado de um erro clássico: esquecer o
   NULL, ignorar o desempate, AND/OR trocado), não aleatórias. Cada opção errada pode ter um campo
   `por_que` mostrado depois da resposta.
3. montar-pecas: as peças vêm embaralhadas com distratores (sintaxe errada parecida, cláusula fora de ordem).
   Ao errar, diga só quantas peças estão no lugar certo.
4. achar-erro no modo leve: tocar na linha; depois do acerto mostra a linha corrigida e a explicação.
5. Modo cronometrado para logica e prever-saida: o caso pode ter `tempo_limite` (segundos). Com ele, um
   cronômetro visível; ao estourar, conta como erro e mostra a explicação. O formato deve servir para os
   simulados da Trilha de Seleção (Prompt 13), então deixe o cronômetro como componente reutilizável.
```

## Prompt 7 (Task 9, emenda): início, revisão e modo leve

```
1. "Sessão de hoje" com tempo-alvo de 15 a 20 minutos: até 3 revisões vencidas (fila intercalada) +
   1 caso novo + 1 enigma de lógica. Mostra quanto falta ("faltam 2 itens") e termina com um resumo curto
   (acertos, conceito que mais errou, próxima revisão).
2. Perfil: painel simples de evolução (casos por dia na última semana, acerto por conceito, calibração da
   confiança) e botão "Exportar meu histórico (CSV)".
3. Modo leve: além do plano, a revisão no celular usa só variantes leves; casos de investigação vencidos
   aparecem como "para o computador" sem contar como atraso.
```

## Prompt 8 (Task 10, emenda): nivelamento mais forte

```
content/nivelamento/d1.yaml com 10 itens (pelo menos 1 por conceito, 2 para null-logica e operadores-logicos),
misturando prever-saída, achar o erro (qual linha) e lógica. Um conceito só vira dominado no nivelamento se
todos os seus itens estiverem certos E a confiança não for "Chute" em nenhum deles.
Deixe o formato pronto para nivelamento de vários distritos (arquivo por distrito, a tela pergunta "Quer
testar se já domina o Distrito N?") e registre no plano que os próximos distritos terão o seu.
Itens sugeridos (confira cada resposta rodando no DuckDB):
- NULL AND FALSE / NULL OR TRUE / NOT NULL → FALSE, TRUE, NULL.
- WHERE email = NULL devolve quantas linhas numa tabela com 2 e-mails nulos? → 0.
- Precedência: a OR b AND c é lido como? → a OR (b AND c).
- BETWEEN 10 AND 20 inclui o 10 e o 20? → sim, os dois.
- ORDER BY renda DESC LIMIT 2 com empate no 2º lugar: o resultado é garantido? → não, falta desempate.
- NOT IN ('varejo') sobre uma linha com segmento NULL: a linha aparece? → não.
- Qual linha está errada (achar o erro) numa consulta de 4 linhas com "WHERE uf = SP" sem aspas → linha 3.
- Wason com 4 registros de transação → o de valor alto e o "não autorizada".
- LIKE 'Ana%' pega 'ana maria'? → não (diferencia maiúsculas no padrão SQL e no DuckDB).
- SELECT DISTINCT cidade, uf devolve uma linha por cidade? → não necessariamente (cidade suja ou UF errada).
```

## Prompt 9 (Task 11, emenda): mapa da cidade

```
districts.ts com os 13 distritos e, para cada um, área do banco e chefe (texto curto), conforme a seção 6 do
anexo. Mudança: o chefe "dois saques no mesmo dia em cidades diferentes" passa para o Distrito 2
(precisa de GROUP BY/HAVING); o chefe do Distrito 1 é "O cadastro fantasma". Atualize o teste do mapa.
```

## Prompt 10 (Task 12, emenda): conteúdo completo do Distrito 1

```
Escreva os 15 casos abaixo em content/d1/ (um arquivo por caso, campos do schema atual + os novos do Prompt 2).
História contínua: você acabou de chegar à Agência Central do Banco Aurora como detetive de dados; a gerente
Rita passa os pedidos. Tom leve e direto; história de 2 a 4 frases. Toda consulta oficial roda nas bases A e B,
devolve ao menos 1 linha (salvo indicação) e passa no teste de resultado estável. Ajuste números do texto
ao que as bases realmente devolvem (nunca escreva um total na história sem conferir). Distribuição exigida:
6 investigação, 2 prever-saida, 2 achar-erro, 2 dados-sujos, 2 logica, 1 montar-pecas.

d1-01 | investigacao | select-colunas, where-filtros | "Os clientes private"
  Pergunta: nome, cidade e segmento dos clientes do segmento private.
  Oficial: SELECT nome, cidade, segmento FROM clientes WHERE segmento = 'private'
  Dicas: (1) a tabela é clientes; (2) filtre com WHERE pela coluna segmento; (3) SELECT nome, cidade, segmento FROM clientes WHERE … = '…'
  Reflexão: "Por que o texto 'private' vai entre aspas simples?"

d1-02 | investigacao | ordenacao-limite, where-filtros, select-colunas | "Quem atender primeiro"
  Pergunta: os 10 clientes alta_renda de maior renda: id, nome, renda_mensal, da maior para a menor; em
  empate, menor id primeiro. correcao.ordem = true.
  Oficial: SELECT id, nome, renda_mensal FROM clientes WHERE segmento = 'alta_renda'
           ORDER BY renda_mensal DESC, id LIMIT 10
  Explicação deve citar o empate (clientes duplicados têm a mesma renda) e por que o desempate importa.

d1-03 | prever-saida | null-logica | "O telefone que não existe"
  tabela: clientes_mini(id, nome, telefone) = (1,'Ana','(11) 91111-1111'), (2,'Bruno',NULL), (3,'Carla','(21) 92222-2222')
  consulta: SELECT nome FROM clientes_mini WHERE telefone <> '(11) 91111-1111'
  opcoes: ["Carla", "Bruno | Carla", "Ana | Bruno | Carla", "(nenhuma linha)"], resposta 0
  por_que da opção 1: "NULL <> texto é desconhecido, não verdadeiro; o WHERE só deixa passar o verdadeiro."
  Variante: mesma tabela com WHERE NOT (telefone = '(11) 91111-1111') → "Carla".

d1-04 | investigacao | null-logica, operadores-logicos, select-colunas | "Sem como avisar"
  Pergunta: id e nome de quem não tem telefone ou não tem e-mail, ordenado por id.
  Oficial: SELECT id, nome FROM clientes WHERE telefone IS NULL OR email IS NULL ORDER BY id (ordem: true)

d1-05 | logica | null-logica, operadores-logicos | "Verdadeiro, falso ou talvez"
  Pergunta: quanto valem, nesta ordem, NULL AND FALSE, NULL OR TRUE e NOT NULL?
  opcoes: ["FALSE, TRUE, NULL", "NULL, NULL, NULL", "FALSE, TRUE, TRUE", "NULL, TRUE, FALSE"], resposta 0
  Confira rodando SELECT NULL AND FALSE, NULL OR TRUE, NOT NULL no DuckDB num teste.
  Variante: NULL AND TRUE, NULL OR FALSE, NULL = NULL → NULL, NULL, NULL.

d1-06 | achar-erro | operadores-logicos | "A campanha que fugiu de São Paulo"
  História: a campanha era só para clientes de SP dos segmentos varejo ou alta_renda, mas foi para o Brasil todo.
  consulta_errada (linha 2 é a do erro):
    SELECT id, nome FROM clientes
    WHERE segmento = 'varejo' OR segmento = 'alta_renda' AND uf = 'SP'
  linha_do_erro: 2
  Oficial: SELECT id, nome FROM clientes WHERE (segmento = 'varejo' OR segmento = 'alta_renda') AND uf = 'SP'
  Alternativa: segmento IN ('varejo', 'alta_renda') AND uf = 'SP'.

d1-07 | dados-sujos | qualidade-dados, operadores-logicos | "Cadastros impossíveis"
  Pergunta: id e nome dos clientes com renda negativa ou data de nascimento depois de 01/01/2025.
  Oficial: SELECT id, nome FROM clientes WHERE renda_mensal < 0 OR data_nascimento > DATE '2025-01-01'
  (data fixa, nunca CURRENT_DATE, para o resultado não mudar com o tempo).

d1-08 | investigacao | where-filtros, ordenacao-limite, select-colunas | "Dinheiro parado"
  Pergunta: contas bloqueadas com saldo positivo: id, cliente_id, saldo, do maior saldo para o menor (empate: id).
  Oficial: SELECT id, cliente_id, saldo FROM contas WHERE status = 'bloqueada' AND saldo > 0
           ORDER BY saldo DESC, id (ordem: true)

d1-09 | prever-saida | ordenacao-limite | "Quem vem primeiro na fila"
  tabela: saques_mini(id, cidade, valor) = (1,'Recife',300), (2,'Curitiba',500), (3,'Recife',500), (4,'Curitiba',100)
  consulta: SELECT id FROM saques_mini ORDER BY cidade, valor DESC LIMIT 3
  opcoes: ["2 | 4 | 3", "2 | 3 | 1", "3 | 2 | 1", "4 | 2 | 1"], resposta 0
  Variante: ORDER BY valor DESC, cidade LIMIT 2 → "2 | 3".

d1-10 | logica | operadores-logicos | "As quatro fichas"
  Regra do banco: "toda transação acima de R$ 10.000 precisa estar autorizada". Quatro fichas mostram só um lado:
  "R$ 15.000", "R$ 2.000", "autorizada: sim", "autorizada: não". Quais fichas você precisa virar para checar a regra?
  opcoes: ["Só a de R$ 15.000", "R$ 15.000 e 'autorizada: sim'", "R$ 15.000 e 'autorizada: não'", "As quatro"], resposta 2
  Explicação: procurar o contraexemplo (valor alto E não autorizada), como num WHERE valor > 10000 AND NOT autorizada.

d1-11 | dados-sujos | qualidade-dados, where-filtros | "Segmentos que não existem"
  Pergunta: id, nome e segmento de quem tem segmento fora de varejo, alta_renda e private, por id.
  Oficial: SELECT id, nome, segmento FROM clientes WHERE segmento NOT IN ('varejo', 'alta_renda', 'private') ORDER BY id
  (depende das anomalias do Prompt 1A). Explicação cita a armadilha de NOT IN com NULL (volta no D3).

d1-12 | achar-erro | null-logica | "O filtro que não vê ninguém"
  consulta_errada:
    SELECT id, nome
    FROM clientes
    WHERE email = NULL
  linha_do_erro: 3. Oficial: SELECT id, nome FROM clientes WHERE email IS NULL

d1-13 | montar-pecas | select-colunas, ordenacao-limite, where-filtros | "Os cinco do Rio"
  Pergunta: nome e renda dos 5 clientes de maior renda do RJ (empate: id).
  pecas: ["SELECT", "nome, renda_mensal", "FROM clientes", "WHERE uf = 'RJ'", "WHERE uf == 'RJ'",
          "ORDER BY renda_mensal DESC, id", "LIMIT 5", "HAVING uf = 'RJ'"]
  resposta_pecas: [0, 1, 2, 3, 5, 6]
  Oficial: SELECT nome, renda_mensal FROM clientes WHERE uf = 'RJ' ORDER BY renda_mensal DESC, id LIMIT 5 (ordem: true)

d1-14 | investigacao | where-filtros, operadores-logicos, select-colunas | "PIX grandes no 1º trimestre"
  Pergunta: id, conta_id, data e valor dos PIX feitos pela internet acima de R$ 2.500 entre 01/01 e 31/03/2024.
  Oficial: SELECT id, conta_id, data_transacao, valor FROM transacoes
           WHERE tipo = 'pix' AND canal = 'internet' AND valor > 2500
             AND data_transacao BETWEEN DATE '2024-01-01' AND DATE '2024-03-31'
  Explicação: BETWEEN inclui as pontas; com data e hora (D4) isso muda.

d1-15 | investigacao | chefe: true | anti_decoreba: true | todos os 6 conceitos | "O cadastro fantasma"
  História: a auditoria quer a lista de cadastros para revisar: sem nenhum contato (sem telefone E sem e-mail),
  renda negativa, nascimento depois de 01/01/2025 ou segmento inválido. id e nome, por id.
  Oficial: SELECT id, nome FROM clientes
           WHERE (telefone IS NULL AND email IS NULL)
              OR renda_mensal < 0
              OR data_nascimento > DATE '2025-01-01'
              OR segmento NOT IN ('varejo', 'alta_renda', 'private')
           ORDER BY id (ordem: true)

Formato de teste de seleção: os dois casos de lógica (d1-05 e d1-10) ganham `tempo_limite: 90` e cada um
mais 2 variantes no estilo dos testes de estágio (uma sequência numérica e uma questão de porcentagem ou
leitura de tabela ligadas ao Banco Aurora, ex.: "a taxa de clientes sem e-mail subiu de 8% para 10%:
quanto isso é em pontos percentuais e em porcentagem?" → 2 p.p. e 25%).

Cobertura (teste "cada conceito em ≥3 casos" deve passar): select-colunas 01,02,04,08,13,14; where-filtros
01,02,08,11,13,14; ordenacao-limite 02,08,09,13; null-logica 03,04,05,12,15; operadores-logicos 04,05,06,07,10,14,15;
qualidade-dados 07,11,15.
Cada caso tem 3 dicas (direção → conceito → esqueleto), explicação, alternativa quando houver, reflexão.
```

## Prompt 11 (Task 13, emenda): ponta a ponta e publicação

```
Além do plano:
1. E2E também cobre: consulta pesada cancelada pelo tempo; read_csv de URL recusado; erro de entrega mostra
   diagnóstico sem linhas do esperado; reflexão salva; exportar CSV baixa um arquivo com cabeçalho certo;
   rota #/caso/d1-03 continua certa com ?code=abc na URL.
2. Lighthouse/inspeção simples no modo leve (390×844): nenhum .wasm baixado, tempo até interagir curto.
3. CLAUDE.md: como criar um caso (campos, testes que precisam passar, como conferir números da história),
   como criar cartão de conceito e nivelamento.
4. Ao final, liste para a pessoa, em linguagem simples, só o que depende dela: criar conta e projeto no
   Supabase, rodar as migrações, colar URL e chave anon (pública) nas variáveis, liberar a URL do site no
   Supabase, criar conta na hospedagem e conectar o repositório.
```

## Prompt 12: depois do Projeto 1 (modelo para cada distrito seguinte)

```
Projeto N (Distrito N: <nome>). Use o roteiro aprofundado (seção 6 do anexo) como lista de conceitos.
1. Antes de escrever casos, pesquise na documentação oficial (DuckDB para SQL; pandas, NumPy, scikit-learn e a
   lista de pacotes do Pyodide instalado para Python/ML) e anote no spec do distrito o que foi conferido.
2. Amplie o Banco Aurora só com o que o distrito precisa (o esquema só cresce): D2 campanhas/ofertas; D3
   cartoes_transacoes e estabelecimentos; D4 emprestimos, parcelas, pagamentos e transacoes.data_hora
   TIMESTAMP; D5 alertas_fraude; D6 safras e atrasos mensais; D12 base de modelagem com alvo e janela.
   Plante padrões que os casos vão achar e teste as quantidades nas sementes 1 e 2.
3. 12 a 20 casos, todos os tipos, chefe com anti-decoreba, cada conceito em ≥3 casos, cartões de conceito,
   nivelamento do distrito, variantes para revisão. A partir do Distrito 3, 2 ou 3 "casos espelho" em pandas
   quando o Pyodide estiver integrado.
4. Enigmas de lógica do distrito escolhidos na tabela de enigmas do anexo (Bayes/taxa-base no D5,
   Simpson no D2 e D10, sobrevivência no D12, Fermi em qualquer um).
5. Mesmo ciclo: spec curto → plano → TDD → testes de conteúdo → E2E → commit e push.
```

## Prompt 13: Projeto 2, Trilha de Seleção (vem antes do Distrito 2)

```
Contexto: quem joga está em seleções de estágio em dados (Vivo, Banco ABC, Votorantim Cimentos, NCS, Movida,
Porto, FGC, Just Solutions, Argus Media e outras), com testes e entrevistas de janeiro a março de 2027. Essas
seleções cobram: teste de raciocínio cronometrado (eliminatório em várias), estudo de caso, entrevista
comportamental e entrevista técnica de estágio. Objetivo do Projeto 2: treinar exatamente isso, dentro do
mesmo jogo (mapa: um prédio novo "Centro de Seleção", aberto desde o início, fora da ordem dos distritos).

Faça o ciclo de sempre: spec curto → plano → TDD → conteúdo testado → E2E → commit e push.

1. Sala de Testes (raciocínio)
   - Geradores determinísticos por semente (testáveis), uma categoria por arquivo em src/aptidao/:
     sequencias-numericas (aritmética, geométrica, intercalada, diferenças de 2ª ordem, Fibonacci-like),
     matrizes (grade 3×3 de figuras em SVG com regras de forma, cor, quantidade e rotação; achar a que falta;
     estilo raciocínio fluido), porcentagem (aumento/desconto em cadeia, p.p. × %, regra de três, juros
     simples e compostos curtos), tabelas-e-graficos (ler uma tabela ou gráfico de barras e responder),
     logica-condicional (se-então, contrapositiva, negação de "todo" e "algum", Wason), deducao
     (eliminação com 3 a 4 pistas), velocidade (comparar listas de códigos/valores, achar a diferença).
   - Cada gerador devolve { enunciado, opcoes (4 ou 5, com distratores de erros típicos), resposta,
     explicacao, dificuldade }. Testes: a resposta é sempre uma das opções, não há opções repetidas, a
     explicação confere com a resposta, e 1.000 sementes geram itens válidos.
   - Simulado: 10 min (12 questões) e 20 min (25 questões), dificuldade crescente, pode pular e voltar,
     cronômetro visível. Resultado: nota geral e por categoria, tempo médio por questão, e as erradas vão para a
     revisão espaçada (com item novo do mesmo tipo, nunca o mesmo).
   - Treino livre por categoria e "treino do ponto fraco" (a categoria com pior acerto nos últimos 7 dias).

2. Sala de Cases (estudo de caso)
   - Formato de caso em etapas (o campo `etapas` do Prompt 2), em content/cases/: 1) entender o pedido
     (múltipla escolha: qual é a pergunta de negócio), 2) estruturar (escolher a árvore de hipóteses certa),
     3) estimar (resposta numérica com faixa aceita, estilo Fermi), 4) consultar dados (SQL no Aurora ou numa
     base pequena do setor, carregada só para o case), 5) escolher 2 a 3 indicadores, 6) escrever a
     recomendação em até 3 frases, com autoavaliação por lista (respondeu a pergunta? tem número? tem
     próximo passo? tem risco?).
   - 8 cases iniciais, um por setor das vagas: telecom (churn de planos), banco (inadimplência por canal),
     seguros (sinistros fora do padrão), logística/locação de carros (ocupação da frota), varejo/beleza
     (queda de vendas de uma loja), indústria/cimento (inteligência de mercado: participação por região),
     energia (consumo e inadimplência), BI (montar um painel: escolher gráficos e indicadores).
   - Dados sintéticos por semente, como o Aurora; toda resposta numérica conferida por teste.

3. Sala de Entrevista
   - Banco de histórias STAR (situação, tarefa, ação, resultado) que quem joga preenche, com modelos e
     perguntas-guia; sugestões de temas: um projeto com dados públicos, um hackathon, a rotina de back-office
     com relatórios e fechamento diário, um erro que virou aprendizado. Guardado no progresso (sincroniza).
   - Perguntas comportamentais sorteadas (conte sobre você, por que dados, um conflito, um erro, prazo
     apertado, trabalho em equipe, por que esta empresa), cronômetro de 2 min, a história sugerida do banco,
     e autoavaliação por critérios (tem resultado com número? ficou em até 2 min? respondeu o que foi perguntado?).
   - Cartões de perguntas técnicas de estágio com revisão espaçada: SQL (WHERE × HAVING, tipos de JOIN,
     COUNT(*) × COUNT(col), NULL), Excel (PROCV × PROCX × ÍNDICE+CORRESP, SOMASES, tabela dinâmica,
     referência absoluta), Power BI (medida × coluna calculada, CALCULATE, relacionamento 1:N, filtro de
     contexto), estatística (média × mediana, desvio-padrão, correlação × causalidade, teste A/B, valor-p),
     Python (lista × dicionário, groupby e merge no pandas). Confira cada resposta na documentação oficial
     (Microsoft para Excel e DAX).
   - Modo inglês opcional: as mesmas perguntas em inglês, para Argus, Bloomberg e Amazon.

4. Início do jogo: "Sessão de hoje" pode incluir 1 item da Trilha de Seleção por dia (5 a 10 min), e o perfil
   mostra a evolução por categoria de raciocínio (acerto e tempo por semana).

Pronto quando: simulado de 10 min jogável no computador e no celular, 8 cases completos e testados, banco de
histórias e cartões técnicos funcionando com revisão, tudo sincronizando, testes e E2E passando.
Depois do Projeto 2: Distrito 2 (GROUP BY), Distrito 3 (JOINs), um distrito curto de Planilhas e Power BI
(prever o resultado de fórmulas e de medidas DAX em tabelas pequenas, com a equivalência em SQL) e então o
resto do roteiro.
```

---

# Detetive de Dados: pesquisa e plano aprofundado

Data: 20/12/2026. Base: o design aprovado (`docs/superpowers/specs/2026-12-20-detetive-de-dados-design.md`), o plano do Projeto 1 (`docs/superpowers/plans/2026-12-20-detetive-de-dados-projeto-1.md`) e o código que a sessão do jogo já escreveu (Tasks 1 a 4 em andamento no branch `detetive-projeto-1`).

Quem joga: já tem SQL e Python (pandas, matplotlib) em nível intermediário e cursa Estatística. Objetivo: trabalhar como cientista de dados numa instituição financeira, em todas as áreas (fraude, crédito, risco, cobrança, marketing, atendimento). Sessões de estudo curtas e focadas funcionam melhor.

---

## 1. O que o mercado pede (vagas reais, lidas em 20/12/2026)

**PagBank, Cientista de Dados Pleno** (crédito e cobrança):
- Construir modelos preditivos de ponta a ponta: criar o alvo (target), as variáveis, e colocar em produção.
- Modelar probabilidade de inadimplência; modelos de fraude em transações; modelos de PLD (prevenção à lavagem de dinheiro); estratégia de cobrança.
- Python, R e SQL; estatística forte; Random Forest, XGBoost, LightGBM; regressão.
- "Construção de base de alvo em contexto de risco", engenharia de variáveis, feature store.
- Spark; noções de nuvem (AWS, Azure ou GCP); GitHub; noções de LLMs e de prompt.
- Apresentações executivas para público técnico e não técnico.

**Itaú Unibanco, Cientista de Dados III** (IA generativa):
- Python (pandas, scikit-learn, PyTorch ou TensorFlow), SQL, Git, Azure/AWS.
- NLP, embeddings, RAG, avaliação de modelos, testes A/B, análises exploratórias e modelagem estatística.

Leitura: o núcleo comum é **SQL analítico + Python/pandas + estatística + modelos de classificação para risco**, com saber **montar o alvo sem vazamento**, **avaliar e monitorar** o modelo e **explicar para o negócio**. IA generativa aparece como diferencial nas vagas mais altas.

## 2. Mapa de competências para cientista de dados em banco (júnior até pleno)

### 2.1 SQL analítico
- SELECT, WHERE, ORDER BY, LIMIT; lógica de três valores com NULL; precedência AND/OR; IN, BETWEEN (inclusivo), LIKE.
- Agregações, GROUP BY, HAVING, CASE, COUNT(*) × COUNT(coluna) × COUNT(DISTINCT).
- JOINs (inner, left, anti-join com LEFT JOIN … IS NULL e NOT EXISTS), cardinalidade, explosão de linhas, NOT IN com NULL.
- Datas (truncar mês, diferença de dias, safra), textos (TRIM, UPPER, normalizar), deduplicação.
- Subconsultas, CTEs encadeadas, EXISTS.
- Funções de janela: ROW_NUMBER, RANK, LAG/LEAD, somas móveis, percentis, "primeira/última ocorrência por cliente".
- Desempenho e modelagem: plano de execução, índices, normalização, esquema estrela, granularidade de tabela, tabelas de fatos e dimensões.

### 2.2 Python
- Lógica: tipos, condições, laços, funções, listas, dicionários, compreensões, exceções, mutabilidade (o "argumento padrão mutável").
- pandas: filtrar, agrupar, `merge` (com `validate=` para pegar explosão de linhas), `pivot_table`, datas, `groupby().transform`, janelas (`rolling`, `shift`), valores ausentes.
- NumPy, vetorização; visualização (matplotlib/seaborn).

### 2.3 Estatística e probabilidade
- Distribuições, média × mediana em renda (assimetria), variância, percentis.
- Probabilidade condicional, Bayes e **taxa-base** (fraude rara: 99% de acurácia pode ser inútil).
- Amostragem, viés de seleção e de sobrevivência (só vemos o desempenho de quem foi aprovado: "inferência de rejeitados").
- Testes de hipótese, valor-p, intervalos de confiança, poder, testes A/B e armadilhas (espiar resultados, múltiplas comparações).
- Paradoxo de Simpson (taxa de aprovação por segmento × geral).

### 2.4 Modelos e métricas de risco
- Regressão logística (base dos scorecards), árvores, Random Forest, boosting (XGBoost/LightGBM).
- Construção do alvo: janela de observação e janela de desempenho; "mau" = atraso acima de N dias em M meses; **vazamento de dados** (usar informação do futuro).
- Divisão treino/validação/teste **fora do tempo** (out-of-time), não só aleatória.
- Métricas:
  - **AUC** e **Gini = 2 × AUC − 1**.
  - **KS**: maior distância entre as distribuições acumuladas de bons e maus.
  - **PSI** (estabilidade da população): soma de (P − Q) × ln(P/Q) por faixa. Regra de bolso usada no mercado: < 0,10 estável; 0,10 a 0,25 atenção; ≥ 0,25 mudança forte. Cuidado: a regra não tem justificativa estatística, depende do tamanho da amostra e do número de faixas, e faixa vazia deixa o PSI infinito (arXiv 2303.01227).
  - **IV/WoE** (seleção e agrupamento de variáveis em scorecard), lift, curva de ganhos, calibração.
  - Matriz de confusão **com custo** (fraude: custo de bloquear cliente bom × custo da fraude que passou); escolha do ponto de corte pelo custo.
- Desbalanceamento (fraude), monitoramento e drift, backtest, explicabilidade (SHAP, códigos de motivo de recusa).
- Perda esperada = **PD × LGD × EAD**.

### 2.5 Indicadores e vocabulário de negócio
- Crédito/risco: inadimplência, over30/over60/over90, **safra (vintage)**, **rolagem (roll rate)** entre faixas de atraso, taxa de aprovação, limite, concentração.
- Cobrança: faixas de atraso, recuperação, priorização de quem contatar.
- Fraude: chargeback, regras × modelos, falsos positivos, padrões (saques em cidades distantes no mesmo dia, testes de cartão com valores pequenos).
- Marketing: churn, LTV, CAC, conversão, segmentação, campanhas, uplift.
- Atendimento: volume, tempo, motivo de contato, reclamação.
- PLD/FT: estruturação (vários valores logo abaixo de um limite), movimentação incompatível com a renda.

### 2.6 Regulação (noções que caem em entrevista)
- **LGPD, art. 20**: o titular pode pedir revisão de decisões tomadas só com base em tratamento automatizado (por exemplo, perfil de crédito) e informações sobre critérios e procedimentos. Daí a importância de modelos explicáveis.
- **Resolução CMN 4.966/2021**: em vigor desde 1º/01/2025 na maior parte das regras; alinha as normas brasileiras ao IFRS 9 e muda a provisão para **perda esperada em três estágios**, com cenários macroeconômicos. Os critérios exatos de cada estágio e de "ativo com problema de recuperação de crédito" devem ser conferidos no texto da resolução antes de virarem caso no jogo.
- Dados sensíveis, anonimização, mínimo necessário.

### 2.7 Ferramentas e trabalho
- Git e GitHub, notebooks, reprodutibilidade, documentação.
- Noções de Spark (as vagas pedem) e de nuvem.
- Comunicar resultado: uma frase de conclusão, um gráfico certo, a recomendação e o risco.

## 3. Como ensinar para fixar (ciência do aprendizado)

- **Dunlosky e colegas (2013)**, revisão de 10 técnicas: **alta utilidade** para testes de prática (tentar lembrar/resolver) e prática distribuída (espaçada); **utilidade moderada** para interrogação elaborativa ("por que isso é verdade?"), autoexplicação e prática intercalada; **baixa** para releitura, grifar e resumir. Consequência para o jogo: quase todo minuto deve ser resolver algo; explicação curta só depois de tentar; revisões espaçadas e misturadas.
- **PRIMM** (Sue Sentance, 2017): Prever, Rodar, Investigar, Modificar, Criar. Cada conceito novo deve passar por essas 5 etapas: prever a saída de uma consulta pronta, rodar e comparar, investigar (rastrear linha a linha, explicar), modificar a consulta para outro caso, criar uma do zero.
- **Problemas de Parsons** (montar peças): Hou, Ericson e Wang (2023) acharam o mesmo nível no pós-teste e mais eficiência na prática do que escrever do zero. Bons para celular e para quem está travado; não substituem escrever código.
- **Exemplos resolvidos e esmaecidos** (princípio clássico): primeiro um exemplo completo comentado, depois o mesmo com lacunas, depois do zero.
- **Variação para não decorar**: rever um caso igual ensina a resposta, não o conceito. A revisão deve trazer uma variação (outra base, outro parâmetro, outra mini-tabela).
- **Calibração**: pedir "quão confiante você está?" antes de entregar uma previsão treina perceber o que não se sabe.
- **Erros clássicos ensinados de propósito** (achar o erro): `= NULL`, AND/OR sem parênteses, NOT IN com NULL, JOIN que duplica, BETWEEN com data e hora, LIMIT sem ORDER BY, empate no ORDER BY, média de médias, contar linhas em vez de clientes, divisão inteira.

## 4. Enigmas de raciocínio que treinam o trabalho real

| Tipo de enigma | O que treina | Exemplo de banco |
|---|---|---|
| Tarefa de Wason (quais cartas virar) | Testar uma regra procurando o contraexemplo | "Toda transação acima de R$ 10 mil precisa de autorização. Quais registros conferir?" |
| Tabela-verdade com NULL | Lógica de três valores | `NULL AND FALSE`, `NULL OR TRUE`, `NOT NULL` |
| Cavaleiros e trapaceiros | Dedução, consistência, De Morgan | Três atendentes, um mente sobre quem liberou o limite |
| Dedução por eliminação (estilo "zebra") | Cruzar restrições, como num JOIN | Qual agência, qual dia, qual canal |
| Taxa-base / Bayes | Probabilidade condicional | Alerta de fraude com 99% de acerto e fraude em 1 a cada 1.000 transações |
| Paradoxo de Simpson | Agregação engana | Agência A aprova mais em cada segmento e menos no total |
| Viés de sobrevivência | De onde vêm os dados | Modelo treinado só com quem foi aprovado |
| Estimativa de Fermi | Ordem de grandeza, checagem de sanidade | Quantos PIX por dia uma agência média processa? |
| Prever a saída | Ler código de cabeça | Consulta + mini-tabela com NULL e empate |
| Achar o erro | Depuração, desconfiar do resultado | A consulta "certa" que devolve 0 linhas |
| Sequências e invariantes | Padrões, laços | Saldo após uma série de lançamentos |

## 5. Lacunas concretas no design e no plano atual

Prioridade alta (afeta o que já está sendo construído):

1. **Segurança e travamento do DuckDB.** A guarda aceita só SELECT/WITH, mas um SELECT ainda pode ler da internet (`read_csv('https://…')`) ou travar o navegador (produto cartesiano de `transacoes` com ela mesma). A documentação do DuckDB recomenda, depois de carregar os dados, `SET enable_external_access = false`, `SET autoinstall_known_extensions = false`, `SET autoload_known_extensions = false` e `SET lock_configuration = true`, mais limite de memória e tempo controlado pela aplicação. No navegador: rodar no worker assíncrono, botão Cancelar com `AsyncDuckDBConnection.cancelSent()`, tempo máximo (ex.: 10 s) e limite de linhas exibidas (ex.: 500, avisando o total).
2. **Empates e resultado não determinístico.** `ORDER BY renda DESC LIMIT 10` com empate (os clientes duplicados copiam a renda) pode dar respostas diferentes. Falta um teste de conteúdo que rode cada consulta oficial com as linhas inseridas em outra ordem e exija o mesmo resultado; quando ordem importa, a consulta oficial deve desempatar (ex.: `, id`).
3. **Caso-chefe do Distrito 1 usa conceito que ainda não foi ensinado.** "Dois saques no mesmo dia em cidades diferentes" precisa de GROUP BY/HAVING ou JOIN. Proposta: esse vira o chefe do **Distrito 2** (`GROUP BY conta_id, data_transacao HAVING COUNT(DISTINCT cidade) > 1`), e o chefe do Distrito 1 vira "O cadastro fantasma" (junta NULL, lógica, filtros, ordenação e qualidade de dados).
4. **Dados sujos que o Distrito 1 consegue achar.** Hoje as anomalias plantadas são renda negativa, nascimento futuro, duplicados (precisam de GROUP BY) e saques (precisam de GROUP BY). Faltam anomalias detectáveis só com WHERE: segmento fora do domínio (`'Varejo'`, `'VAREJO'`, `'alta renda'`), cidade com espaço extra ou caixa diferente, UF que não bate com a cidade, poupança com saldo negativo garantida (hoje pode sair zero em alguma semente).
5. **Login do Supabase quebra com roteamento por hash.** O padrão do supabase-js é o fluxo implícito, que devolve o token no `#` da URL e colide com o roteador `#/…`. Usar `flowType: 'pkce'` (o retorno vem como `?code=` na query) com `detectSessionInUrl: true`, e o roteador deve ignorar a query.
6. **Revisão espaçada repete o mesmo caso.** Isso ensina a decorar a resposta. A revisão deve trazer variação: investigação revisada roda na base B (outra semente); prever-saída e lógica têm 2 ou 3 variantes cada.

Prioridade média:

7. **Mensagens de erro mais úteis sem entregar a resposta.** Hoje: "Há linhas diferentes do esperado". Melhor: "3 linhas do seu resultado não deveriam estar aí" + mostrar até 5 dessas linhas (são dela, não revelam a resposta) + "faltam 2 linhas" (só a contagem). Para colunas: "a 2ª coluna tem valores diferentes do esperado".
8. **Portabilidade do SQL.** O design promete SQL que vale em bancos reais, mas o DuckDB aceita sintaxe própria (`QUALIFY`, `GROUP BY ALL`, `COLUMNS(*)`, `ILIKE`, cast com `::`). Mostrar um aviso leve (não bloqueia) quando a consulta usar algo fora do padrão, com o equivalente portátil, e notas de diferenças (LIMIT × TOP × FETCH FIRST) nas explicações.
9. **Faltam peças de ensino no formato do caso.** O plano tem dicas e explicação, mas não tem: cartão de conceito com exemplo resolvido (antes do primeiro caso do conceito), área do banco do caso, dificuldade, tempo estimado, pergunta de autoexplicação depois de acertar, confiança antes de entregar, variantes, e casos em várias etapas (para investigações maiores dos distritos seguintes).

Prioridade baixa (pode ficar para o Projeto 2, mas convém decidir já):

10. **Nivelamento mais forte.** Como quem joga já tem SQL intermediário, o nivelamento deve permitir pular conceitos de vários distritos (não só do 1) e ter itens de escrever consulta, não só múltipla escolha.
11. **Python entra tarde demais.** No roteiro, Python só aparece no Distrito 8. As vagas pedem Python e SQL juntos, e a prática intercalada fixa mais. Proposta: a partir do Distrito 3, cada distrito de SQL ganha 2 ou 3 "casos espelho" em pandas (o mesmo problema resolvido em Python), quando o Pyodide estiver pronto.
12. **Registro de eventos para análise.** Guardar cada tentativa (caso, tipo, tempo, acertou, dicas, confiança) e permitir exportar CSV. No Distrito 9 (pandas) e 10 (estatística), quem joga analisa os próprios dados de aprendizado: estudo real, motivador e bom para portfólio.
13. **Esquema do Banco Aurora para os próximos distritos.** `transacoes` só tem data (sem hora); fraude e janelas vão precisar de `data_hora TIMESTAMP`. Faltam `emprestimos`, `parcelas`, `pagamentos`, `campanhas`, `ofertas`, `atendimentos`, `score_bureau`, `alertas_fraude`. Regra: o esquema só cresce (nunca remove coluna), e cada distrito declara as tabelas que usa.
14. **ML no navegador.** scikit-learn costuma estar entre os pacotes do Pyodide; XGBoost/LightGBM podem não estar. Conferir a lista de pacotes do Pyodide instalado antes de planejar o Distrito 12.

## 6. Roteiro aprofundado por distrito

Cada distrito: 12 a 20 casos, todos os tipos de desafio, um caso-chefe, e cada conceito em pelo menos 3 casos. Ordem PRIMM dentro de cada conceito.

**1. Agência Central (atendimento e cadastro).** Conceitos: `select-colunas`, `where-filtros`, `ordenacao-limite`, `null-logica`, `operadores-logicos`, `qualidade-dados`. Inclui IN, BETWEEN, LIKE, desempate no ORDER BY, AND/OR com parênteses, `IS NULL` × `= NULL`. Chefe: o cadastro fantasma.

**2. Tesouraria (marketing e produtos).** `agregacao`, `group-by`, `having`, `case-when`, `contagem-distinta`, `media-de-medias`. Armadilhas: COUNT(*) × COUNT(col), WHERE × HAVING, média de médias, divisão inteira. Negócio: taxa de conversão de campanha, ticket médio, segmentação por faixa de renda. Chefe: dois saques no mesmo dia em cidades diferentes.

**3. Câmara de Compensação (transações e cartões).** `inner-join`, `left-join`, `anti-join`, `cardinalidade`, `chaves`, `self-join`. Armadilhas: JOIN que duplica soma, NOT IN com NULL, filtro no WHERE que transforma LEFT em INNER. Negócio: clientes sem cartão, contas órfãs, conciliação. Chefe: conciliação de duas fontes que não batem.

**4. Arquivo Morto (cobrança).** `datas`, `textos`, `deduplicacao`, `padronizacao`, `faixas-de-atraso`. Negócio: dias de atraso, faixas 1–30/31–60/61–90/90+, duplicidade de cadastro, normalizar nomes e cidades. Chefe: fila de cobrança priorizada.

**5. Subsolo (fraude).** `subconsulta`, `cte`, `exists`, `consultas-encadeadas`, `regras-de-fraude`. Negócio: teste de cartão (vários valores pequenos), estruturação logo abaixo de limite (PLD), movimentação incompatível com a renda; enigma de taxa-base sobre alertas. Chefe: rede de contas laranja.

**6. Torre de Risco (crédito e risco).** `row-number`, `rank`, `lag-lead`, `janela-movel`, `safra`, `rolagem`, `over30-over90`, `percentis`. Negócio: curva de safra, matriz de rolagem, primeiro atraso por cliente, perda esperada PD × LGD × EAD (conceitual). Chefe: qual safra piorou e desde quando.

**7. Sala de Máquinas (engenharia de dados).** `plano-de-execucao`, `indices`, `normalizacao`, `esquema-estrela`, `granularidade`, `noções-de-spark`. Chefe: redesenhar a tabela de transações para o painel diário.

**8. Laboratório Python.** `tipos`, `condicoes`, `lacos`, `funcoes`, `listas-dicionarios`, `compreensoes`, `excecoes`, `mutabilidade`. Casos de banco: calcular parcela (Price), validar CPF fictício, simular saldo. Chefe: motor de regras de aprovação em Python.

**9. Mesa de Análise (pandas e NumPy).** `filtrar`, `groupby`, `merge-validate`, `pivot`, `datas-pandas`, `rolling-shift`, `ausentes`, `vetorizacao`. Espelho de SQL em pandas. Chefe: analisar o próprio registro de estudo exportado do jogo.

**10. Observatório (estatística).** `distribuicoes`, `media-mediana`, `bayes-taxa-base`, `amostragem-vies`, `teste-hipotese`, `intervalo-confianca`, `ab-test`, `simpson`, `sobrevivencia`. Chefe: o teste A/B da campanha de cartão que "deu certo".

**11. Galeria (visualização e comunicação).** `escolha-do-grafico`, `eixos-e-escala`, `mensagem-em-uma-frase`, `painel`. Chefe: uma página de resultado para a diretoria.

**12. Central de Modelos (ML).** `alvo-e-janelas`, `vazamento`, `out-of-time`, `logistica`, `arvores-boosting`, `auc-gini`, `ks`, `psi`, `iv-woe`, `calibracao`, `corte-por-custo`, `desbalanceamento`, `explicabilidade`, `monitoramento`. Chefe: score de crédito do Banco Aurora com relatório de validação.

**13. Conselho (portfólio e regulação).** `git`, `reprodutibilidade`, `lgpd-art-20`, `perda-esperada-4966`, `pld`, `noções-de-llm`, `entrevista-tecnica`. Chefe: projeto de portfólio publicado no GitHub.

## 7. Versões conferidas no npm em 20/12/2026

@duckdb/duckdb-wasm 1.33.1-dev57.0 (tag latest; next = 1.33.1-dev136.0), phaser 4.3.0, vite 8.4.4, react 19.3.1, codemirror 6.0.2, @codemirror/lang-sql 6.10.0, @supabase/supabase-js 2.120.1, pyodide 314.0.8, yaml 2.9.1, vitest 5.1.2, @playwright/test 1.66.1.

## 8. Fontes

- Vaga PagBank Cientista de Dados Pl.: remoterocketship.com/br/empresa/pagbank/vagas/cientista-de-dados-pl-brasil-remoto-2/
- Vaga Itaú Cientista de Dados III: freehire.me/jobs/cientista-de-dados-iii-839227-itau-unibanco-bx52uel7
- PSI, fórmula e limites: arxiv.org/pdf/2303.01227
- Resolução CMN 4.966: KPMG (kpmg.com/br/pt/insights/2025/09/resolucao-4966.html) e PwC (pwc.com.br, "As novas exigências da Resolução CMN nº 4.966/21")
- LGPD art. 20 e revisão de decisões automatizadas: gov.br/participamaisbrasil (Tomada de subsídios IA e revisão de decisões automatizadas)
- Dunlosky et al. (2013), Psychological Science in the Public Interest
- PRIMM: futurelearn.com/info/blog/general/what-is-primm
- Parsons: Hou, Ericson e Wang (2023), par.nsf.gov/servlets/purl/10510493
- Segurança do DuckDB: duckdb.org/docs/2.0/operations_manual/securing_duckdb/overview
- AsyncDuckDBConnection.cancelSent: shell.duckdb.org/docs/classes/index.AsyncDuckDBConnection.html
- Supabase PKCE: supabase.com/docs/guides/auth/sessions/pkce-flow; padrão implícito no comentário de `flowType` em supabase-js `src/lib/types.ts`

---

## 9. As seleções de estágio em andamento (conferido em 20/12/2026) e o que elas cobram

Fontes: e-mails da Gupy e da Companhia de Estágios no Gmail dele, registros em /mnt/project-files/curriculo/ e notas das tarefas de candidatura.

| Processo | Onde está | Próximas etapas que o jogo pode treinar |
|---|---|---|
| Vivo Estágio 2027 (Trilha Start) | Teste MAPA (comportamental) aberto em 17/12, prazo de 10 dias corridos | Testes online até janeiro; painéis e entrevistas de janeiro a março |
| Banco ABC (People Analytics) | Teste de Raciocínio Fluído pendente (eliminatório) | Raciocínio fluido; entrevista comportamental com RH; entrevista com a área |
| Votorantim Cimentos (Inteligência de Mercado) | Avançou; formulário de conflito de interesses | Entrevista com RH; entrevista com gestor; vaga pede Excel e PowerPoint |
| NCS (Análise de Dados; Governança de Dados) | Inscrito | Teste de raciocínio lógico; estudo de caso; RH; gestor; Python e SQL básicos |
| Movida | Etapa 2, depois do Fit Cultural | Entrevistas |
| Porto e Porto Saúde, FGC (BI), Klabin, EDP, Just Solutions (BI), 3corações, RD Saúde, Radix, Sephora, Stellantis, Edge, Argus Media (Intern Data Scientist), Boticário | Inscrito, sem retorno novo no e-mail | Programas grandes costumam ter testes online de lógica, cases em painel e entrevistas; vagas de BI perguntam de SQL e Power BI; Argus e Bloomberg pedem inglês |
| Danone 2027 (Cia de Estágios) | Não passou em 03/12 | O e-mail cita critérios técnicos, curso, ano de formação, localidade e resultado dos testes |

O que essas seleções têm em comum, em ordem de peso:

1. **Teste de raciocínio cronometrado** (eliminatório em vários): sequências numéricas e visuais, matrizes (raciocínio fluido), porcentagens, leitura de tabelas e gráficos, lógica condicional e dedução, com tempo curto e dificuldade crescente. Treino recomendado: com cronômetro, por tipo de questão, pulando a que trava e analisando por que errou.
2. **Estudo de caso** (NCS, programas grandes com painel): entender um problema de negócio, estruturar, estimar, escolher indicadores, ler dados e recomendar em poucas frases.
3. **Entrevista comportamental** (RH em todos): histórias no formato situação, tarefa, ação, resultado.
4. **Entrevista técnica de estágio**: SQL básico a intermediário (filtros, GROUP BY, JOIN), Excel (PROCV/PROCX, SOMASES, tabela dinâmica), Power BI (medida × coluna calculada, CALCULATE, relacionamentos), estatística básica (média × mediana, correlação × causalidade, teste A/B), e por que dados.
5. **Inglês** técnico para Argus, Bloomberg e Amazon.

### Consequências para o jogo

- O Distrito 1 já ganha enigmas no formato de teste (sequência, porcentagem, tabela) e um modo cronometrado.
- O **Projeto 2** passa a ser a **Trilha de Seleção** (antes do Distrito 2), porque as entrevistas acontecem de janeiro a março de 2027:
  - **Sala de Testes:** gerador infinito de questões de raciocínio por categoria (sequências numéricas, matrizes de figuras geradas em SVG, porcentagem e regra de três, leitura de tabela e gráfico, lógica condicional, dedução), simulados cronometrados de 10 e 20 minutos, nota por categoria e revisão espaçada dos tipos que mais errou.
  - **Sala de Cases:** casos de negócio de vários setores das vagas dele (telecom, banco, seguros, logística, varejo, indústria), com etapas: estruturar o problema (múltipla escolha), estimar (resposta numérica com faixa aceita), consultar os dados (SQL no Aurora ou numa base do setor), escolher indicadores e escrever a recomendação em 3 frases (autoavaliação por lista de critérios).
  - **Sala de Entrevista:** banco de histórias no formato STAR montado por quem joga a partir de modelos (projeto com dados públicos, hackathon, rotina de back-office); perguntas comportamentais sorteadas, cronômetro de 2 minutos por resposta, autoavaliação por critérios; cartões de perguntas técnicas de estágio (SQL, Excel, Power BI, estatística, "por que dados") com revisão espaçada; perguntas em inglês opcionais.
- Depois da Trilha de Seleção: Distrito 2 (GROUP BY) e Distrito 3 (JOINs), os temas de SQL mais cobrados, e um **distrito curto de Planilhas e Power BI** (prever o resultado de fórmulas e de medidas DAX em tabelas pequenas, equivalência com SQL), antes de seguir o roteiro.
