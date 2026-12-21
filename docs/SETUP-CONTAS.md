# O que falta você fazer (contas)

O jogo já funciona sem nada disto: o progresso fica salvo no aparelho. Estes passos ligam a
**sincronização entre computador e celular** e colocam o jogo num **endereço para abrir no celular**.

## 1. Supabase (sincronização do progresso) — ~10 minutos

1. Crie uma conta em supabase.com e um **novo projeto** (plano gratuito). Guarde a senha do banco num lugar seguro;
   ela não é usada pelo jogo.
2. No projeto, abra **SQL Editor → New query**, cole todo o conteúdo de `supabase/migrations/001_progresso.sql`
   e clique em **Run**. Isso cria a tabela `progresso` com a regra "cada pessoa só vê o próprio progresso".
   Depois faça o mesmo com `supabase/migrations/002_eventos.sql` (nova query, colar, **Run**). Ela cria a tabela
   `eventos` (o histórico de tentativas, que você poderá exportar em CSV) com a regra "cada pessoa só lê e acrescenta
   os próprios eventos; ninguém altera nem apaga". Rode as duas, nessa ordem.
3. Em **Project Settings → API** (ou **API Keys**), copie:
   - a **Project URL** (algo como `https://xxxx.supabase.co`) → vira `VITE_SUPABASE_URL`;
   - a **chave pública** (*publishable* ou *anon*) → vira `VITE_SUPABASE_ANON_KEY`.
   Nunca use a chave *secret* / *service_role* no jogo.
4. Depois do passo 2 da hospedagem (abaixo), volte em **Authentication → URL Configuration**:
   - **Site URL**: o endereço publicado, por exemplo `https://seu-site.netlify.app`;
   - **Redirect URLs** (botão **Add URL**): `https://seu-site.netlify.app/**` e, para testar no computador,
     `http://localhost:5173/**`. Salve.
   O link de login do e-mail só pode levar para um endereço dessa lista; fora dela, o Supabase manda para a Site URL.
   O jogo usa o fluxo PKCE: o link volta com `?code=...` no endereço, o jogo troca esse código pela sessão,
   limpa o endereço e devolve você para a tela onde estava.
5. Teste no celular: abra o site publicado, vá em **Perfil → Receber link de acesso**, abra o e-mail **no mesmo
   celular e no mesmo navegador** e confira que o Perfil mostra o seu e-mail e "sincronizado". Se o link abrir em
   outro navegador (por exemplo, dentro do app de e-mail), copie o link e cole no navegador onde o jogo está.

## 2. Netlify (endereço para abrir no celular) — ~5 minutos

1. Crie uma conta em netlify.com entrando com o GitHub.
2. **Add new project → Import an existing project → GitHub** e escolha o repositório `jogo-phaser`
   (autorize o acesso a ele quando o Netlify pedir). Branch: `main`. O resto já vem do `netlify.toml`.
3. Em **Site configuration → Environment variables**, cadastre `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`
   com os valores do Supabase e mande publicar de novo (**Deploys → Trigger deploy**).
4. Abra o endereço no celular e use **Adicionar à tela inicial** no navegador para ter um atalho.

## 3. Usar

No jogo, vá em **Perfil → Receber link de acesso**, digite seu e-mail e abra o link **no mesmo aparelho**.
Faça isso uma vez no computador e uma vez no celular: a partir daí o progresso sincroniza sozinho.

## Para as sessões na nuvem do Claude Code

Se quiser que o Claude teste a sincronização na nuvem, me peça para adicionar o endereço do seu projeto
Supabase (`xxxx.supabase.co`) à rede do ambiente `jogo-phaser` e as duas variáveis acima ao ambiente.
