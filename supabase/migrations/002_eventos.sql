-- Registro de eventos do Detetive de Dados: uma linha por tentativa (caso, revisão ou nivelamento).
-- Sincroniza por união: o jogo só insere; um id repetido é ignorado. Nada é alterado nem apagado pelo jogo.
-- id = instante (ISO) + "|" + id do caso, estável entre aparelhos.
create table if not exists public.eventos (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  data jsonb not null,
  at timestamptz not null,
  primary key (user_id, id)
);

create index if not exists eventos_user_at on public.eventos (user_id, at desc);

alter table public.eventos enable row level security;

-- Só o dono lê e insere. Sem políticas de update e delete: com RLS ligada, ninguém altera nem apaga pela API.
create policy "dono lê eventos" on public.eventos for select to authenticated using (auth.uid() = user_id);
create policy "dono insere eventos" on public.eventos for insert to authenticated with check (auth.uid() = user_id);

grant select, insert on public.eventos to authenticated;
