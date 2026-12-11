-- FiltroSmart — banco na nuvem (Supabase, gratuito)
-- Cole no SQL Editor do Supabase e rode uma vez.
create table if not exists declaracoes (
  id bigint primary key,
  marca_base text not null,
  codigo_base text not null,
  codigo_norm text not null,
  tipo text,
  descricao text,
  fonte text not null,
  linha text
);
create table if not exists membros (
  declaracao_id bigint not null references declaracoes(id) on delete cascade,
  marca text not null,
  codigo text not null,
  codigo_norm text not null,
  papel text not null default 'concorrente'
);
create table if not exists pedidos (
  id bigint generated always as identity primary key,
  codigo text not null,
  marca text, observacao text, contato text,
  criado_em timestamptz default now()
);
create index if not exists idx_membros_codigo on membros(codigo_norm);
create index if not exists idx_membros_decl on membros(declaracao_id);
create index if not exists idx_decl_fonte on declaracoes(fonte);

alter table declaracoes enable row level security;
alter table membros enable row level security;
alter table pedidos enable row level security;

-- Qualquer pessoa pode CONSULTAR (é o app público dos vendedores)
drop policy if exists "leitura publica" on declaracoes;
create policy "leitura publica" on declaracoes for select using (true);
drop policy if exists "leitura publica" on membros;
create policy "leitura publica" on membros for select using (true);
-- Qualquer pessoa pode PEDIR investigação; só admin logado altera a base
drop policy if exists "pedir investigacao" on pedidos;
create policy "pedir investigacao" on pedidos for insert with check (true);
drop policy if exists "admin escreve" on declaracoes;
create policy "admin escreve" on declaracoes for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
drop policy if exists "admin escreve" on membros;
create policy "admin escreve" on membros for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
drop policy if exists "admin le pedidos" on pedidos;
create policy "admin le pedidos" on pedidos for select using (auth.role() = 'authenticated');
