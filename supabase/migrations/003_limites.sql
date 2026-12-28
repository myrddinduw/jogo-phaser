-- Limites de tamanho e de quantidade nas tabelas da sincronização (defesa contra abuso da chave pública: a RLS já
-- garante que cada pessoa só mexe nas próprias linhas; aqui ela também não consegue encher o banco).
-- Os números são os de src/progress/limites.ts (tests/limitesNuvem.test.ts confere) e o app nunca passa deles: corta
-- as histórias STAR e a reflexão, e deixa fora do envio, com aviso, qualquer item que não caiba.
--
-- Tamanho: medido no texto do jsonb (octet_length(data::text)), que não depende da compressão do TOAST e que o app
-- calcula igual (tamanhoNoBanco). O maior item real é uma história STAR: com os cortes do app, mesmo feita só de
-- caracteres de controle (6 bytes cada no texto), fica abaixo de 90% de 64 KiB; uma história comum, abaixo de 10%.
-- Eventos são pequenos (a reflexão vai até 500 caracteres): 16 KiB dá mais que o dobro do pior caso.
-- "not valid": linhas que já existam não são conferidas (a migração nunca falha por causa delas); toda linha nova
-- ou alterada é.
alter table public.progresso
  add constraint progresso_data_tamanho
  check (octet_length(data::text) <= 65536) not valid;

alter table public.eventos
  add constraint eventos_data_tamanho
  check (octet_length(data::text) <= 16384) not valid;

-- Quantidade: no máximo 5000 linhas de progresso por pessoa. O conteúdo inteiro (registro e revisão de cada caso,
-- missão, cartão técnico e categoria da Sala de Testes, mais nivelamento e promoções) dá menos de um quinto disso; o
-- resto fica para as histórias STAR. Gatilho por instrução, com a tabela de transição das linhas inseridas: uma
-- contagem por pessoa a cada envio (o upsert manda até centenas de linhas de uma vez), não uma por linha. Linha
-- atualizada não muda a contagem, então só o INSERT (também o do upsert) é conferido.
-- Os eventos ficam sem limite de linhas: o registro só cresce com o uso (a nuvem guarda todas as tentativas) e um
-- teto faria a sincronização de quem joga muito falhar para sempre; o tamanho de cada linha continua limitado.
create or replace function public.progresso_limite_linhas()
  returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.progresso p
    where p.user_id in (select n.user_id from novas n)
    group by p.user_id
    having count(*) > 5000
  ) then
    raise exception 'progresso: limite de 5000 itens por pessoa'
      using errcode = 'check_violation';
  end if;
  return null;
end;
$$;

create trigger progresso_limite_linhas
  after insert on public.progresso
  referencing new table as novas
  for each statement
  execute function public.progresso_limite_linhas();
