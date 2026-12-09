-- StudyFlow - tabelas, indices e politicas de seguranca da sincronizacao (Etapa 5).
--
-- Rode este arquivo inteiro no SQL Editor do Supabase. Ele pode ser rodado de
-- novo sem estragar nada (tudo e "if not exists" ou "create or replace").
--
-- Tres decisoes que explicam o resto do arquivo:
--
-- 1. As datas sao `bigint` (epoch em milissegundos), iguaizinhas as do aparelho.
--    Converter para `timestamptz` obrigaria a traduzir fuso e precisao nas duas
--    pontas, e e exatamente ai que esse tipo de bug nasce.
--
-- 2. Nao existe chave estrangeira entre as tabelas de dados (uma aula nao
--    aponta para `subjects`). Numa sincronizacao, os registros chegam na ordem
--    que a rede permitir: uma aula pode chegar antes da materia dela, e com
--    chave estrangeira o envio inteiro falharia. A unica chave estrangeira e
--    `user_id`, para apagar a conta levar os dados junto.
--
-- 3. `server_updated_at` e carimbado pelo **servidor** a cada gravacao, e e so
--    por ele que o aparelho pergunta "o que mudou desde a ultima vez?". O
--    relogio do celular pode estar errado; o do servidor e a referencia.

-- ---------------------------------------------------------------- materias

create table if not exists public.subjects (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  color text not null,
  icon text,
  sort_order integer not null default 0,
  archived_at bigint,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  server_updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ aulas

create table if not exists public.lessons (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_id uuid not null,
  title text not null,
  sort_order integer not null default 0,
  completed_at bigint,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  server_updated_at timestamptz not null default now()
);

-- --------------------------------------------------------------- sessoes

create table if not exists public.sessions (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_id uuid,
  -- [{ "start": 1764800000000, "end": 1764803600000 }, ...]
  segments jsonb not null default '[]'::jsonb,
  source text not null check (source in ('timer', 'manual')),
  note text,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  server_updated_at timestamptz not null default now()
);

-- ------------------------------------------------------- questoes resolvidas

create table if not exists public.question_logs (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid,
  subject_id uuid,
  total_questions integer not null check (total_questions >= 0),
  correct_questions integer check (correct_questions >= 0),
  is_correct_required boolean not null default false,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  server_updated_at timestamptz not null default now(),
  constraint question_logs_correct_within_total check (
    correct_questions is null or correct_questions <= total_questions
  )
);

-- ------------------------------------------------------ revisoes espacadas

create table if not exists public.scheduled_reviews (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Vazio num plano escrito a mao sem materia ("estudo livre").
  subject_id uuid,
  lesson_id uuid,
  title text not null,
  scheduled_for bigint not null,
  -- Hora de comecar, "HH:mm". Vazio = tarefa do dia, sem hora marcada.
  start_time text,
  estimated_minutes integer not null check (estimated_minutes > 0),
  status text not null check (status in ('pending', 'completed', 'skipped')),
  target_retention double precision not null,
  stability double precision not null,
  difficulty double precision not null,
  -- Quem marcou: o FSRS ou a propria pessoa, pelo plano de um dia.
  source text not null default 'fsrs' check (source in ('fsrs', 'manual')),
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  server_updated_at timestamptz not null default now()
);

-- Colunas acrescentadas depois da primeira versao do arquivo: quem rodou o
-- schema antes delas existirem ganha as duas aqui, sem perder nada.
alter table public.scheduled_reviews
  add column if not exists start_time text,
  add column if not exists source text not null default 'fsrs';

-- Idem para os cartoes, que ganharam a multipla escolha e a suspensao depois.
alter table public.cards
  add column if not exists kind text not null default 'basic',
  add column if not exists choices jsonb not null default '[]'::jsonb,
  add column if not exists correct_choice_id text,
  add column if not exists shuffle_choices boolean not null default true,
  add column if not exists explanation text not null default '',
  add column if not exists suspended_at bigint;

-- Idem para os baralhos, que chegaram depois dos cartoes.
alter table public.cards
  add column if not exists deck_id uuid,
  add column if not exists pair_id uuid;

alter table public.scheduled_reviews alter column subject_id drop not null;

-- O `add column` nao traz a restricao de valores; numa tabela criada agora ela
-- ja existe com este nome, e ai o bloco nao faz nada.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'scheduled_reviews_source_check'
  ) then
    alter table public.scheduled_reviews
      add constraint scheduled_reviews_source_check check (source in ('fsrs', 'manual'));
  end if;
end $$;


-- ---------------------------------------------------------------- baralhos
--
-- O baralho e o grupo de cartoes que se revisa junto, e e ele que liga os
-- cartoes a uma materia: a tabela `cards` **nao** tem materia. O limite de
-- cartoes novos por dia e por baralho.

create table if not exists public.decks (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  color text not null,
  -- Emoji mostrado na lista. Vazio = so a cor.
  icon text not null default '',
  -- Vazio = baralho solto, sem materia.
  subject_id uuid,
  new_per_day integer not null default 20,
  -- `order` e palavra reservada no SQL.
  sort_order integer not null default 0,
  -- Idioma do botao de ouvir ("en-US"). Vazio = baralho sem voz.
  language text,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  server_updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------- cartoes
--
-- Os campos do FSRS tem os mesmos nomes do aparelho (e da biblioteca
-- `ts-fsrs`), entao a linha e o registro sao a mesma coisa escrita duas vezes,
-- sem traducao no caminho. As datas sao `bigint` de milissegundos, como todas
-- as outras aqui.

create table if not exists public.cards (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Baralho a que o cartao pertence. Todo cartao pertence a exatamente um.
  deck_id uuid,
  -- Coluna da versao anterior aos baralhos, hoje sem uso: a materia do cartao
  -- e a materia do baralho dele. Ela fica aqui por nao valer o risco de um
  -- `drop column` num arquivo que e rodado de novo a cada mudanca.
  subject_id uuid,
  front text not null,
  back text not null,
  -- Quando o cartao volta a aparecer.
  due bigint not null,
  stability double precision not null default 0,
  difficulty double precision not null default 0,
  elapsed_days integer not null default 0,
  scheduled_days integer not null default 0,
  learning_steps integer not null default 0,
  reps integer not null default 0 check (reps >= 0),
  lapses integer not null default 0 check (lapses >= 0),
  -- 0 novo, 1 aprendendo, 2 revisao, 3 reaprendendo.
  state smallint not null default 0 check (state between 0 and 3),
  last_review bigint,
  -- 'basic' = frente e verso; 'choice' = multipla escolha.
  kind text not null default 'basic',
  -- Lista de { "id": "a", "text": "..." }. Vazia no cartao de frente e verso.
  choices jsonb not null default '[]'::jsonb,
  correct_choice_id text,
  shuffle_choices boolean not null default true,
  explanation text not null default '',
  -- Cartao fora das revisoes ate ser reativado. Nao e exclusao.
  suspended_at bigint,
  -- Liga os dois cartoes de um par invertido (frente<->verso).
  pair_id uuid,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  server_updated_at timestamptz not null default now()
);

-- ------------------------------------------------- historico de respostas
--
-- Tabela **so de acrescentar**: o app nunca atualiza nem apaga uma linha daqui.
-- Por isso `updated_at` e sempre igual a `created_at` e `deleted_at` fica
-- sempre vazio - as colunas existem para esta tabela viajar pelo mesmo caminho
-- de sincronizacao de todas as outras. Os campos de estado sao os do cartao
-- **antes** daquela resposta.

create table if not exists public.review_logs (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  card_id uuid not null,
  -- 1 errei, 2 dificil, 3 bom, 4 facil.
  rating smallint not null check (rating between 1 and 4),
  reviewed_at bigint not null,
  state smallint not null check (state between 0 and 3),
  due bigint not null,
  stability double precision not null,
  difficulty double precision not null,
  elapsed_days integer not null default 0,
  scheduled_days integer not null default 0,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  server_updated_at timestamptz not null default now()
);

-- Achar rapido as respostas de um cartao (e as de um dia, na conta de quantos
-- cartoes novos entraram hoje).
create index if not exists cards_deck_id_idx on public.cards (user_id, deck_id);
create index if not exists review_logs_card_id_idx on public.review_logs (user_id, card_id);
create index if not exists review_logs_reviewed_at_idx on public.review_logs (user_id, reviewed_at);

-- ------------------------------------------------- carimbo do servidor

create or replace function public.touch_server_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.server_updated_at = now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'subjects', 'lessons', 'sessions', 'question_logs', 'scheduled_reviews',
    'decks', 'cards', 'review_logs'
  ]
  loop
    execute format('drop trigger if exists touch_server_updated_at on public.%I', t);
    execute format(
      'create trigger touch_server_updated_at before insert or update on public.%I
         for each row execute function public.touch_server_updated_at()',
      t
    );

    -- O indice que a busca "o que mudou desde a ultima vez?" usa.
    execute format(
      'create index if not exists %I on public.%I (user_id, server_updated_at)',
      t || '_user_server_updated_at_idx',
      t
    );

    -- Seguranca por linha: ligada em todas as tabelas, sem excecao.
    execute format('alter table public.%I enable row level security', t);

    execute format('drop policy if exists "%s_select_own" on public.%I', t, t);
    execute format(
      'create policy "%s_select_own" on public.%I for select using (user_id = auth.uid())',
      t, t
    );

    execute format('drop policy if exists "%s_insert_own" on public.%I', t, t);
    execute format(
      'create policy "%s_insert_own" on public.%I for insert with check (user_id = auth.uid())',
      t, t
    );

    execute format('drop policy if exists "%s_update_own" on public.%I', t, t);
    execute format(
      'create policy "%s_update_own" on public.%I for update
         using (user_id = auth.uid()) with check (user_id = auth.uid())',
      t, t
    );

    execute format('drop policy if exists "%s_delete_own" on public.%I', t, t);
    execute format(
      'create policy "%s_delete_own" on public.%I for delete using (user_id = auth.uid())',
      t, t
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------- excluir conta
--
-- Apagar a propria conta precisa de permissao de administrador, que o app
-- nunca tem (a chave do app e a publica). Entao quem apaga e esta funcao, que
-- roda com os poderes do dono do banco (`security definer`) e so sabe apagar
-- **o usuario que esta chamando** - o `auth.uid()` vem do token, nao de um
-- parametro, e por isso nao da para pedir a exclusao da conta de outra pessoa.
-- Os dados vao embora junto, pelo `on delete cascade` do `user_id`.

create or replace function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'sem sessao';
  end if;

  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_account() from public;
revoke all on function public.delete_account() from anon;
grant execute on function public.delete_account() to authenticated;
