-- ============================================================================
-- Autenticación y Control de Roles (RBAC) para Sistema ESFM - DGFM Bolivia
-- Ejecutar en el SQL Editor de Supabase
-- ============================================================================

create table if not exists public.perfiles_usuarios (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  nombre_completo text not null default '',
  rol text not null default 'veedor' check (rol in ('administrador', 'veedor')),
  modulos_permitidos text[] not null default array[
    'dashboard',
    'balance',
    'resumen_depto',
    'inscritos',
    'convocatorias',
    'uie',
    'mapa'
  ]::text[],
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.perfiles_usuarios enable row level security;

-- Función auxiliar para evitar recursión en RLS
create or replace function public.es_administrador(uid uuid)
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1
    from public.perfiles_usuarios
    where id = uid
      and rol = 'administrador'
      and activo = true
  );
$$;

-- Cada usuario puede leer su propio perfil; el administrador puede leer todos
drop policy if exists "Lectura de perfil propio o admin" on public.perfiles_usuarios;
create policy "Lectura de perfil propio o admin"
on public.perfiles_usuarios
for select
to authenticated
using (auth.uid() = id or public.es_administrador(auth.uid()));

-- Solo el administrador puede insertar/actualizar/eliminar perfiles
drop policy if exists "Gestion de perfiles solo admin" on public.perfiles_usuarios;
create policy "Gestion de perfiles solo admin"
on public.perfiles_usuarios
for all
to authenticated
using (public.es_administrador(auth.uid()))
with check (public.es_administrador(auth.uid()));

-- Trigger automático: todo usuario nuevo creado en Auth nace como 'veedor'
create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.perfiles_usuarios (id, email, nombre_completo, rol)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'nombre_completo', ''),
    'veedor'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user_profile();

-- Ejemplo para promover un usuario existente a Administrador:
-- update public.perfiles_usuarios
-- set rol = 'administrador'
-- where email = 'admin@minedu.gob.bo';

-- Ejemplo para restringir un Veedor a solo ciertos módulos de los 7 botones:
-- update public.perfiles_usuarios
-- set rol = 'veedor',
--     modulos_permitidos = array['dashboard', 'resumen_depto', 'inscritos', 'uie', 'mapa']
-- where email = 'veedor@minedu.gob.bo';
