# AuroraOS com cara de computador antigo de escritório (tema Clássico)

Pedido de quem joga: "a interface atual do AuroraOS está muito moderna". Este documento registra a pesquisa sobre o
gênero de jogos que usam um sistema operacional fictício como interface, o que dá o "ar de antigo" aos computadores
corporativos dos anos 1990 e início dos 2000, e as decisões do tema novo **Clássico**, que passa a ser o padrão.

## 1. O gênero: jogos com sistema operacional próprio

Um recorte que a imprensa já trata como gênero ("screenlife", "desktop detective"): o jogo inteiro acontece num
computador fictício, e investigar é abrir janelas, ler e-mails, procurar em bancos de dados e cruzar arquivos.
Exemplos citados nas fontes (só como referência de gênero; nada deles é copiado):

- **Investigação em computador de época** — um PC herdado ou apreendido, com boot imitando uma máquina de meados dos
  anos 1990, pastas, correio e programas que escondem a história (ex.: *Desktop Explorer*, *OVERWRITE*, este último
  num "sistema de governo" dos anos 1990 com efeito de CRT opcional).
- **Banco de dados de detetive** — a interface é um terminal de pesquisa num PC "de delegacia"; um dos autores descreve
  o visual como uma mistura de vários sistemas de época, e críticos notam que a limitação do programa (sem índice,
  sem ordenar por data) faz parte do jogo. Usabilidade: críticas a texto de baixo contraste.
- **Simuladores "hacker" e de trabalho em terminal** — o sistema fictício é a própria mecânica (linha de comando,
  janelas de conexão, logs).
- **Internet/sistema fictício como mundo** — um "SO" quase completo dentro do jogo, com papel de parede, ícones,
  barra de tarefas e programas próprios.

O que esses jogos têm em comum, e que serve ao Detetive de Dados:

1. **Diegese**: a interface é um objeto do mundo (o computador do banco), não um menu de jogo. Toda ação é "usar o
   computador": abrir o Correio, rodar consulta no Terminal, procurar no Portal.
2. **Época sinaliza papel**: um PC de escritório datado diz "você é funcionário nessa instituição", com o tédio e a
   rotina de um sistema corporativo — combina com o expediente e a carreira no banco.
3. **Limitação como textura** (com cuidado): a aparência é antiga, mas a usabilidade não pode piorar. O jogo é para
   aprender; contraste e legibilidade ficam no padrão AA (a crítica de baixo contraste do gênero é exatamente o que
   evitamos).

## 2. O que dá o ar de antigo a um computador corporativo de época

Elementos recorrentes das interfaces gráficas de escritório dos anos 1990 e começo dos 2000:

- **Bordas chanfradas em relevo (bevel)**: a convenção é uma luz vinda de cima à esquerda; a borda de cima e da
  esquerda fica clara (brilho) e a de baixo e da direita fica escura (sombra). Invertendo as cores, o elemento parece
  afundado (campo de texto, botão apertado). Bibliotecas da época passaram a pôr relevo em quase tudo.
- **Face cinza** das janelas, botões e barras; campos de texto brancos e afundados.
- **Barra de título** de cor sólida ou degradê horizontal, texto claro em negrito, botões **quadrados** em relevo
  (minimizar, maximizar, fechar). Janela de trás com barra cinza.
- **Cantos retos**, sem sombra difusa, sem transparência nem desfoque.
- **Fonte bitmap** ou sem serifa pequena (11–13 px), ícones de **pixel em 32×32** (16×16 nas barras).
- **Paleta limitada**: cinza de janela, azul-marinho de seleção, mesa lisa em azul-petróleo/verde.
- **Barra de tarefas** cinza embaixo, botão de menu de programas à esquerda, botões dos programas abertos
  (apertado = afundado), **bandeja** afundada à direita com o relógio.
- **Logon na rede** corporativa: janela de diálogo pequena no meio da mesa, faixa com a marca da empresa, campos de
  usuário e domínio.
- **Papel de parede** liso com a marca da empresa; barras de rolagem largas e cinza; foco do teclado em pontilhado.
- Cursores e sons de época: opcionais (não usados aqui).

## 3. Regras de originalidade

- Nada de copiar jogo ou sistema real específico: nenhum nome, logo, ícone, som, cor exata de marca ou layout
  identificável. Exemplos concretos do que foi evitado:
  - o cinza de face e o azul-petróleo de mesa são **próprios** (`#d9d5cb`, `#21646a`), não os valores de nenhum
    sistema conhecido;
  - o menu Iniciar **não** tem a faixa vertical com o nome do sistema na lateral: tem um cabeçalho horizontal com o
    logo do Banco Aurora, "AuroraOS" e o nome do crachá;
  - nenhum ícone imita um ícone real: os 19 ícones são desenhados à mão numa grade 16×16 em `src/os/icones.tsx`;
  - o logon é "Logon na rede · Banco Aurora", rede `AURORA-CENTRAL`, sem Ctrl+Alt+Del nem tela de boas-vindas
    copiada.
- Marca: **AuroraOS** e o logo do Banco Aurora (sol nascendo sobre a água, em pixel).
- Assets de terceiros só com licença livre: a única é a fonte **Pixelify Sans** (SIL OFL 1.1), registrada em
  `public/assets/CREDITS.md` e `public/licencas/OFL-PixelifySans.txt`.

## 4. Decisões do tema Clássico

| Elemento | O que foi feito | Por quê |
|---|---|---|
| Tema padrão | `TEMA_PADRAO = 'classico'`: perfil novo e quem nunca escolheu tema abrem no Clássico. Perfil antigo com `tema: 'corporativo'` sem `temaEscolhido` (o Corporativo era o padrão de fábrica) também vira Clássico; trocar no Meu crachá grava `temaEscolhido: true`. Corporativo e Retrô continuam escolhíveis. | O pedido é que o computador pareça antigo para todo mundo; quem escolheu de propósito mantém a escolha. |
| Paleta | Face `#d9d5cb` (cinza-quente), campos `#fbfaf6`, texto `#121212`, seleção/destaque azul-marinho `#1b3a78`, título em degradê `#1b3a78 → #3f64a3`, janela de trás `#5e5a53 → #6c6860`, mesa `#21646a`. Todos os pares de texto ≥ 4,5:1 (teste). | Paleta curta de época, original, com contraste AA. |
| Relevo | Variáveis de relevo (`--os-relevo-claro/escuro/sombra`) e três sombras internas prontas: saltado (botões, janela), afundado (campos, bandeja, botão apertado) e raso. Feito com `box-shadow: inset` de 1 px, sem desfoque. | Bevel clássico de luz em cima à esquerda, sem sombra difusa. |
| Janelas | Moldura grossa em relevo, cantos retos em tudo (`border-radius: 0`), barra de título de 38 px em degradê com nome em fonte de pixel, botões quadrados de 32 px em relevo (afundam quando apertados ou no encaixe ativo). | Cara de janela antiga mantendo alvo de toque ≥ 32 px. |
| Botões das telas do site | Dentro das janelas, os botões sem classe `os-` viram botões de face cinza em relevo; o principal fica azul-marinho; opção escolhida fica afundada com contorno azul. | As telas reaproveitadas entram sem mudança no código, só com CSS do tema. |
| Barra de tarefas | Cinza com filete claro em cima; botão **Iniciar** (logo de pixel + "Iniciar" em fonte de pixel); botões dos apps abertos em relevo (o focado fica afundado, o minimizado em itálico); Sessão de hoje; botão "Mostrar a área de trabalho"; **bandeja afundada** com selo, expediente (barra de progresso em blocos) e relógio. Altura continua 44 px. | Elementos de época; a geometria das janelas e os e2e não mudam. |
| Menu Iniciar | Novo nos três temas: cabeçalho (logo, "AuroraOS", nome do crachá · Diretoria de Dados), os apps de `appsDaMesa` com ícone, separador e "Sessão de hoje", "Mostrar a área de trabalho", "Encerrar o expediente" (volta ao crachá). Setas, Home/End, Esc (devolve o foco ao botão), toque fora fecha. Lógica pura em `menuIniciar.ts`. | Um menu de programas é a marca do desktop da época; no Clássico os itens têm ícones de 32 px e altura de 40 px. |
| Ícones | 19 ícones de pixel 16×16 desenhados em grade (letras = tintas do tema), mostrados a 16 px (barras) e 32 px (mesa, menu) com `shape-rendering: crispEdges`. Só no Clássico; Corporativo e Retrô ficam com os de traço. | Ícones pixelados de época, sem nenhuma cor fixa fora do tema. |
| Tipografia | Pixelify Sans (OFL, 7 KB por peso, empacotada) só nos títulos: barras de título, botão Iniciar, cabeçalho do menu, logon, marca d'água. O texto corrido continua em Inter a 13 px. | Uma fonte de pixel em texto longo cansa; nos títulos ela dá a época sem custar leitura. |
| Logon | Janela de diálogo no meio da mesa: barra de título "Logon na rede · Banco Aurora", faixa azul-petróleo com o logo e "AuroraOS · Estação de trabalho · Diretoria de Dados", crachá afundado à esquerda, campo do nome, linha "Rede AURORA-CENTRAL" e o botão "Entrar no expediente →". | "Logon na rede do banco" de época, com o crachá que já é a identidade do jogo. |
| Mesa | Azul-petróleo liso; ícones sem fundo, nome em branco, nome selecionado com fundo azul e pontilhado; marca d'água "BANCO AURORA · AuroraOS · rede corporativa" com o logo de pixel em branco translúcido. | Papel de parede de banco, sem degradê moderno. |
| Foco e rolagem | Foco em pontilhado de 2 px; barras de rolagem largas (16 px) de face cinza em relevo. | Detalhes de época; o foco segue visível. |
| Não usados | Tela de inicialização, sons, cursores próprios, efeito CRT. | Atrasariam a entrada (e os e2e) e não ajudam a aprender; ficam como ideia futura, opcional. |

## 5. Garantias

- Cores só por `variaveisDoTema` (14 variáveis novas: texto da mesa, títulos ativo/inativo, relevo e tintas dos
  ícones); `CORES_FIXAS` ganhou a substituta do Clássico para cada cor fixa do site.
- `tests/os/temas.test.ts` (três temas, contraste, relevo), `tests/os/perfil.test.ts` (padrão e migração),
  `tests/os/menuIniciar.test.ts`, `tests/os/icones.test.ts` (grade 16×16, tintas do tema) e `tests/os/fontes.test.ts`
  (Pixelify Sans empacotada, licença).
- `tests/e2e/os.cjs`: o fluxo principal roda no Clássico; menu Iniciar (teclado, abrir app, tocar fora, encerrar
  expediente), alvos ≥ 32 px, perfil antigo → Clássico, e o expediente completo nas seis combinações (três temas ×
  1280×720 e 1920×1080) com auditoria de texto cortado e contraste AA. O site e o celular não baixam a fonte nova
  (o e2e confere `pixelify` junto com Inter e JetBrains Mono).

## Fontes

- [15 games with their own simulated operating systems — PC Gamer](https://pcgamer.com/15-games-with-their-own-simulated-operating-systems)
- [Desktop Explorer is a mystery/horror game about the last time when computers were good — PC Gamer](https://www.pcgamer.com/games/puzzle/desktop-explorer-is-a-mystery-horror-game-about-the-last-time-when-computers-were-good/)
- [Game review: investigate a haunted 90s PC in Desktop Explorer — GeekWire](https://geekwire.com/2026/game-review-investigate-a-haunted-90s-pc-in-seattle-made-mystery-adventure-desktop-explorer/)
- [OVERWRITE — itch.io](https://papycyclopede.itch.io/overwrite)
- [Hypnospace Outlaw review — PC Gamer](https://pcgamer.com/hypnospace-outlaw-review)
- [Operating an Operating System — Giant Bomb](https://giantbomb.com/wiki/Concepts/Operating_an_Operating_System)
- [Her Story: The Basics — Kairos](https://kairos.technorhetoric.net/21.2/reviews/karabinus-batti/basics.html)
- [The nature of art, computers and limits in Her Story — PopMatters](https://popmatters.com/196149-the-nature-of-art-computers-and-limits-in-her-story-2495499374.html)
- [Applying Usability Heuristics to Her Story — Medium](https://medium.com/super-jump/applying-usability-heuristics-to-her-story-ac76f7864511)
- [Traditional User-Interface Graphics](https://peteroupc.github.io/classic-wallpaper/docs/uielements.html)
- [The Old New Thing, 28 jul. 2004 — Microsoft DevBlogs](https://devblogs.microsoft.com/oldnewthing/20040728-00/?p=38313)
- [A glimpse into the history of Windows design — Microsoft Design](https://microsoft.design/articles/a-glimpse-into-the-history-of-windows-design/)
- [Exaggerated border contrast for classic button effect — Anthony Hobday](https://anthonyhobday.com/sideprojects/visualtechniques/techniques/borders/exaggerated-border-contrast-for-classic-button-effect)
- [Bevels in CSS3 — Lea Verou](https://lea.verou.me/2009/07/bevels-in-css3/)
- [Pixelify Sans — Fontsource](https://fontsource.org/fonts/pixelify-sans/about) e [repositório do projeto](https://github.com/eifetx/Pixelify-Sans)
