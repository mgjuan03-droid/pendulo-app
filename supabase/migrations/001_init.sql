-- Péndulo · Asistente de mensajes
-- Ejecutar una vez en Supabase: SQL Editor → New query → pegar todo → Run.

-- Clientes (una pestaña por cliente)
create table if not exists public.clients (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  created_by  uuid references auth.users(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Mensajes de cada chat
create table if not exists public.messages (
  id          bigint generated always as identity primary key,
  client_id   uuid not null references public.clients(id) on delete cascade,
  role        text not null check (role in ('user','assistant')),
  content     text not null check (char_length(content) <= 8000),
  author      uuid references auth.users(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);

create index if not exists messages_client_created_idx on public.messages (client_id, created_at);
create index if not exists clients_updated_idx on public.clients (updated_at desc);

-- Al llegar un mensaje, el cliente sube al inicio de la lista
create or replace function public.touch_client() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.clients set updated_at = now() where id = new.client_id;
  return new;
end $$;

drop trigger if exists messages_touch_client on public.messages;
create trigger messages_touch_client after insert on public.messages
for each row execute function public.touch_client();

-- Seguridad: solo usuarios con sesión (el equipo) pueden ver y escribir.
-- IMPORTANTE: desactiva los registros públicos en Authentication → Sign In / Providers
-- para que solo existan las cuentas que tú crees.
alter table public.clients  enable row level security;
alter table public.messages enable row level security;

drop policy if exists "equipo lee clientes" on public.clients;
drop policy if exists "equipo crea clientes" on public.clients;
drop policy if exists "equipo edita clientes" on public.clients;
drop policy if exists "equipo borra clientes" on public.clients;
create policy "equipo lee clientes"   on public.clients for select to authenticated using (true);
create policy "equipo crea clientes"  on public.clients for insert to authenticated with check (true);
create policy "equipo edita clientes" on public.clients for update to authenticated using (true) with check (true);
create policy "equipo borra clientes" on public.clients for delete to authenticated using (true);

drop policy if exists "equipo lee mensajes" on public.messages;
drop policy if exists "equipo crea mensajes" on public.messages;
create policy "equipo lee mensajes"  on public.messages for select to authenticated using (true);
create policy "equipo crea mensajes" on public.messages for insert to authenticated with check (true);

-- Tiempo real: todas ven los cambios al instante
do $$ begin
  alter publication supabase_realtime add table public.clients;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null; end $$;
