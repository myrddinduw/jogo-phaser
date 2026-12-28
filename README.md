# Detetive de Dados

Jogo para aprender análise de dados: SQL, estatística e o dia a dia de dados num banco fictício, o Banco Aurora. Os
dados são todos sintéticos (inventados pelo próprio jogo); nenhum dado real de pessoa ou de banco é usado.

O jogo roda de dois jeitos:

- **Programa instalado (Windows e Linux):** abre direto no AuroraOS, o "computador do banco", com janelas de Correio,
  Terminal, Arquivos, Portal de Dados e outras.
- **Navegador (computador ou celular):** a versão do site. No celular roda o modo leve, sem baixar o banco de dados.

## Instalar o programa

Os instaladores são gerados automaticamente pelo GitHub a cada atualização da `main`. O repositório é privado, então
é preciso entrar no GitHub com uma conta que tenha acesso a ele.

1. Abra a aba **Actions** do repositório e escolha o workflow **desktop**.
2. Clique na execução mais recente com o sinal verde (✓) no branch `main`.
3. No fim da página, em **Artifacts**, baixe:
   - **detetive-windows** para Windows;
   - **detetive-linux** para Linux.
4. O arquivo baixado é um `.zip`. Extraia antes de seguir.

Os artifacts ficam disponíveis por um tempo limitado (90 dias, o padrão do GitHub). Depois disso, baixe de uma
execução mais nova.

### Windows

Dentro de `detetive-windows` há duas opções:

- **`Detetive de Dados Setup 0.1.0.exe` (recomendado):** instalador. Dê dois cliques e siga as telas; dá para escolher
  a pasta de instalação. Ele cria o atalho no menu Iniciar.
- **`Detetive de Dados-0.1.0-win.zip`:** versão portátil, sem instalar. Extraia em qualquer pasta e abra
  `Detetive de Dados.exe`.

O programa ainda não tem assinatura digital, então o Windows mostra o aviso **"O Windows protegeu o computador"**
(SmartScreen). Para abrir mesmo assim, clique em **Mais informações** e depois em **Executar assim mesmo**.

Para desinstalar: **Configurações → Aplicativos → Aplicativos instalados → Detetive de Dados → Desinstalar**.

### Linux (Ubuntu, Debian e derivados)

Dentro de `detetive-linux` há duas opções.

**Pacote `.deb` (recomendado no Ubuntu e no Debian).** Instala como qualquer programa e aparece no menu de
aplicativos. Abra um terminal na pasta do arquivo e rode:

```bash
sudo apt install ./detetive-de-dados_0.1.0_amd64.deb
```

O `sudo` pede a senha do computador. Para desinstalar:

```bash
sudo apt remove detetive-de-dados
```

**AppImage (qualquer distribuição, sem instalar e sem senha).** É um arquivo só, que roda de onde estiver:

```bash
chmod +x "Detetive de Dados-0.1.0.AppImage"
./"Detetive de Dados-0.1.0.AppImage"
```

Se o AppImage não abrir e reclamar de FUSE, instale a biblioteca que ele usa (precisa de senha uma vez):

- Ubuntu 24.04 ou mais novo, Debian 13 ou mais novo: `sudo apt install libfuse2t64`
- Ubuntu 22.04: `sudo apt install libfuse2`

Não instale o pacote `fuse` no Ubuntu 22.04 ou mais novo: ele pode quebrar o sistema.

Se o AppImage abrir e fechar na hora com um erro de *sandbox*, use o `.deb`. Programas como o AppImageLauncher, que
criam o atalho do AppImage no menu, às vezes acrescentam `--no-sandbox` ao atalho. Isso funciona, mas desliga uma
proteção do programa, por isso o `.deb` é a opção mais segura.

## Levar o progresso de um aparelho para outro

O progresso fica guardado no próprio aparelho. Para levar do site para o programa instalado, ou de um computador para
outro:

1. No aparelho de origem, abra o **Perfil** e, em **Levar o progresso para outro aparelho**, clique em
   **📋 Copiar código** (ou baixe o arquivo `.json`).
2. No aparelho de destino, abra o **Perfil**, cole o código (ou escolha o arquivo) e clique em **Importar**.

Importar junta o progresso dos dois aparelhos; nada se perde.

## Rodar a partir do código

Para quem vai mexer no jogo. Precisa do Node.js 22.

```bash
npm ci
npm run dev        # site em http://localhost:5173 (no AuroraOS: http://localhost:5173/#/os)
npx vitest run     # testes
npm run e2e        # testes de ponta a ponta no navegador
npm run desktop    # gera o programa instalado para Linux em desktop/release/
```

Os detalhes da arquitetura, do conteúdo e de como criar casos e missões estão no [CLAUDE.md](CLAUDE.md).
