-- Progresso do Detetive de Dados: uma linha por pessoa e item (caso, revisão ou nivelamento).
create table if not exists public.progresso (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

alter table public.progresso enable row level security;

create policy "dono lê" on public.progresso for select using (auth.uid() = user_id);
create policy "dono insere" on public.progresso for insert with check (auth.uid() = user_id);
create policy "dono atualiza" on public.progresso for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "dono apaga" on public.progresso for delete using (auth.uid() = user_id);
