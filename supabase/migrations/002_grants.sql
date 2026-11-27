-- Los proyectos nuevos de Supabase no dan permisos automáticos sobre tablas nuevas.
-- Solo el equipo con sesión (authenticated) puede leer y escribir; el público (anon) no.
grant select, insert, update, delete on public.clients to authenticated;
grant select, insert on public.messages to authenticated;
grant usage, select on all sequences in schema public to authenticated;
