-- Listas personalizadas de Llamadas.
-- Pegar en el SQL editor de staging y, después, en prod.
-- No toca el ciclo: las listas registran sus propios intentos.
-- Quien sigue en el ciclo no entra a una lista personalizada.
-- Cada lista tiene nombre y queda de un comercial.
-- Caducar cierra la lista en curso aunque falten leads. Volver a llamar arranca de cero.

begin;

create table if not exists public.llamadas_lista (
  id bigint generated always as identity primary key,
  creado_por text not null,
  comercial_email text,
  filtros jsonb not null default '{}'::jsonb,
  estado text not null default 'activa'
    check (estado in ('activa', 'terminada')),
  pasada_actual integer not null default 1,
  cantidad integer not null default 0,
  nombre text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  terminada_at timestamptz
);

alter table public.llamadas_lista
  add column if not exists nombre text;

create unique index if not exists llamadas_lista_activa_por_dueno
  on public.llamadas_lista (creado_por)
  where estado = 'activa';

create index if not exists llamadas_lista_dueno_created_idx
  on public.llamadas_lista (creado_por, created_at desc);

create table if not exists public.llamadas_lista_pasada (
  id bigint generated always as identity primary key,
  lista_id bigint not null references public.llamadas_lista (id) on delete cascade,
  numero integer not null,
  estado text not null default 'activa'
    check (estado in ('activa', 'terminada')),
  created_at timestamptz not null default now(),
  terminada_at timestamptz,
  unique (lista_id, numero)
);

create table if not exists public.llamadas_lista_lead (
  id bigint generated always as identity primary key,
  lista_id bigint not null references public.llamadas_lista (id) on delete cascade,
  pasada_id bigint not null references public.llamadas_lista_pasada (id) on delete cascade,
  lead_id text not null,
  orden integer not null,
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'segundo', 'llamado', 'contesto', 'numero_errado')),
  intentos smallint not null default 0,
  comentario_id text,
  created_at timestamptz not null default now(),
  unique (pasada_id, lead_id)
);

create index if not exists llamadas_lista_lead_pasada_idx
  on public.llamadas_lista_lead (pasada_id, orden);

create or replace function public.fn_llamadas_lista_puede_ver(p_lista_id bigint)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.llamadas_lista l
    join public.usuarios u on u.email = auth.email()
    where l.id = p_lista_id
      and (
        u.puede_ver_todos is true
        or l.creado_por = u.email
        or l.comercial_email = u.email
      )
  );
$$;

create or replace function public.fn_llamadas_lista_cerrar_si_completa(p_lista_id bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pasada public.llamadas_lista_pasada%rowtype;
begin
  select p.*
    into v_pasada
  from public.llamadas_lista l
  join public.llamadas_lista_pasada p
    on p.lista_id = l.id
   and p.numero = l.pasada_actual
  where l.id = p_lista_id;

  if not found then
    return;
  end if;

  if exists (
    select 1
    from public.llamadas_lista_lead
    where pasada_id = v_pasada.id
      and estado in ('pendiente', 'segundo')
  ) then
    return;
  end if;

  update public.llamadas_lista_pasada
  set estado = 'terminada',
      terminada_at = coalesce(terminada_at, now())
  where id = v_pasada.id;

  update public.llamadas_lista
  set estado = 'terminada',
      terminada_at = coalesce(terminada_at, now()),
      updated_at = now()
  where id = p_lista_id;
end;
$$;

create or replace function public.fn_llamadas_lista_caducar(p_lista_id bigint)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := auth.email();
  v_lista public.llamadas_lista%rowtype;
  v_puede_todos boolean := false;
  v_pasada_id bigint;
begin
  if v_email is null then
    raise exception 'No autorizado';
  end if;

  if not public.fn_llamadas_lista_puede_ver(p_lista_id) then
    raise exception 'No autorizado';
  end if;

  select * into v_lista from public.llamadas_lista where id = p_lista_id;
  if not found then
    raise exception 'Lista no encontrada';
  end if;

  select coalesce(u.puede_ver_todos, false)
    into v_puede_todos
  from public.usuarios u
  where u.email = v_email;

  if v_lista.creado_por <> v_email and not v_puede_todos then
    raise exception 'No autorizado';
  end if;

  if v_lista.estado <> 'activa' then
    return v_lista.id;
  end if;

  select p.id
    into v_pasada_id
  from public.llamadas_lista_pasada p
  where p.lista_id = p_lista_id
    and p.numero = v_lista.pasada_actual;

  if v_pasada_id is not null then
    update public.llamadas_lista_pasada
    set estado = 'terminada',
        terminada_at = coalesce(terminada_at, now())
    where id = v_pasada_id;
  end if;

  update public.llamadas_lista
  set estado = 'terminada',
      terminada_at = coalesce(terminada_at, now()),
      updated_at = now()
  where id = p_lista_id;

  return p_lista_id;
end;
$$;

drop function if exists public.fn_llamadas_lista_generar(text, jsonb, text[]);
drop function if exists public.fn_llamadas_lista_generar(text, jsonb, text[], text);

create function public.fn_llamadas_lista_generar(
  p_comercial_email text,
  p_filtros jsonb,
  p_lead_ids text[],
  p_nombre text
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := auth.email();
  v_dueno text;
  v_puede_todos boolean := false;
  v_lista_id bigint;
  v_pasada_id bigint;
  v_lead_id text;
  v_orden integer := 0;
  v_tel text;
  v_lead_comercial text;
  v_nombre text := btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g'));
begin
  if v_email is null then
    raise exception 'No autorizado';
  end if;

  if v_nombre = '' then
    raise exception 'La lista necesita un nombre';
  end if;

  if char_length(v_nombre) > 80 then
    raise exception 'El nombre de la lista es demasiado largo';
  end if;

  if p_lead_ids is null or array_length(p_lead_ids, 1) is null then
    raise exception 'La lista no tiene leads';
  end if;

  select coalesce(u.puede_ver_todos, false)
    into v_puede_todos
  from public.usuarios u
  where u.email = v_email;

  if v_puede_todos then
    v_dueno := nullif(btrim(coalesce(p_comercial_email, '')), '');
    if v_dueno is null then
      raise exception 'Elige el comercial de la lista';
    end if;
  else
    v_dueno := v_email;
  end if;

  if exists (
    select 1 from public.llamadas_lista
    where creado_por = v_dueno and estado = 'activa'
  ) then
    raise exception 'Ya hay una lista personalizada en curso';
  end if;

  insert into public.llamadas_lista (creado_por, comercial_email, filtros, estado, pasada_actual, nombre)
  values (v_dueno, v_dueno, coalesce(p_filtros, '{}'::jsonb), 'activa', 1, v_nombre)
  returning id into v_lista_id;

  insert into public.llamadas_lista_pasada (lista_id, numero, estado)
  values (v_lista_id, 1, 'activa')
  returning id into v_pasada_id;

  foreach v_lead_id in array p_lead_ids loop
    if not public.fn_llamadas_puede_ver_lead(v_lead_id) then
      raise exception 'No autorizado';
    end if;

    select telefono, comercial_email
      into v_tel, v_lead_comercial
    from public.leads
    where card_id = v_lead_id;

    if v_tel is null or btrim(v_tel) = '' then
      continue;
    end if;

    if v_lead_comercial is distinct from v_dueno then
      continue;
    end if;

    if exists (
      select 1 from public.llamadas_ciclo c
      where c.lead_id = v_lead_id
        and c.estado <> 'terminado'
    ) then
      continue;
    end if;

    v_orden := v_orden + 1;
    insert into public.llamadas_lista_lead (lista_id, pasada_id, lead_id, orden)
    values (v_lista_id, v_pasada_id, v_lead_id, v_orden);
  end loop;

  if v_orden = 0 then
    raise exception 'La lista no tiene leads con teléfono fuera del ciclo';
  end if;

  update public.llamadas_lista
  set cantidad = v_orden,
      updated_at = now()
  where id = v_lista_id;

  return v_lista_id;
end;
$$;

drop function if exists public.fn_llamadas_lista_registrar_intento(bigint, text, text, text);

create function public.fn_llamadas_lista_registrar_intento(
  p_lista_id bigint,
  p_lead_id text,
  p_resultado text,
  p_comentario_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg public.llamadas_config%rowtype;
  v_fila public.llamadas_lista_lead%rowtype;
  v_intentos smallint;
  v_lista_estado text;
begin
  if auth.email() is not null and not public.fn_llamadas_lista_puede_ver(p_lista_id) then
    raise exception 'No autorizado';
  end if;

  select * into v_cfg from public.llamadas_config where id = 1;

  select ll.*
    into v_fila
  from public.llamadas_lista l
  join public.llamadas_lista_pasada p
    on p.lista_id = l.id
   and p.numero = l.pasada_actual
  join public.llamadas_lista_lead ll
    on ll.pasada_id = p.id
  where l.id = p_lista_id
    and l.estado = 'activa'
    and ll.lead_id = p_lead_id;

  if not found then
    return null;
  end if;

  if v_fila.estado in ('llamado', 'contesto', 'numero_errado') then
    if p_comentario_id is not null then
      update public.llamadas_lista_lead
      set comentario_id = coalesce(p_comentario_id, comentario_id)
      where id = v_fila.id;
    end if;
    perform public.fn_llamadas_lista_cerrar_si_completa(p_lista_id);
  else
    v_intentos := v_fila.intentos + 1;

    if p_resultado = 'contesto' then
      update public.llamadas_lista_lead
      set estado = 'contesto',
          intentos = v_intentos,
          comentario_id = coalesce(p_comentario_id, comentario_id)
      where id = v_fila.id;
    elsif p_resultado = 'numero_errado' then
      update public.llamadas_lista_lead
      set estado = 'numero_errado',
          intentos = v_intentos,
          comentario_id = coalesce(p_comentario_id, comentario_id)
      where id = v_fila.id;
    elsif v_intentos < coalesce(v_cfg.intentos_por_contacto, 2) then
      update public.llamadas_lista_lead
      set estado = 'segundo',
          intentos = v_intentos,
          comentario_id = coalesce(p_comentario_id, comentario_id)
      where id = v_fila.id;
    else
      update public.llamadas_lista_lead
      set estado = 'llamado',
          intentos = v_intentos,
          comentario_id = coalesce(p_comentario_id, comentario_id)
      where id = v_fila.id;
    end if;

    update public.llamadas_lista
    set updated_at = now()
    where id = p_lista_id;

    perform public.fn_llamadas_lista_cerrar_si_completa(p_lista_id);
  end if;

  select * into v_fila
  from public.llamadas_lista_lead
  where id = v_fila.id;

  select estado into v_lista_estado
  from public.llamadas_lista
  where id = p_lista_id;

  return jsonb_build_object(
    'id', v_fila.id,
    'lista_id', v_fila.lista_id,
    'pasada_id', v_fila.pasada_id,
    'lead_id', v_fila.lead_id,
    'orden', v_fila.orden,
    'estado', v_fila.estado,
    'intentos', v_fila.intentos,
    'comentario_id', v_fila.comentario_id,
    'lista_estado', v_lista_estado
  );
end;
$$;

create or replace function public.fn_llamadas_lista_reactivar(p_lista_id bigint)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := auth.email();
  v_lista public.llamadas_lista%rowtype;
  v_puede_todos boolean := false;
  v_pasada_id bigint;
  v_numero integer;
  v_cantidad integer := 0;
begin
  if v_email is null then
    raise exception 'No autorizado';
  end if;

  if not public.fn_llamadas_lista_puede_ver(p_lista_id) then
    raise exception 'No autorizado';
  end if;

  select * into v_lista from public.llamadas_lista where id = p_lista_id;
  if not found then
    raise exception 'Lista no encontrada';
  end if;

  select coalesce(u.puede_ver_todos, false)
    into v_puede_todos
  from public.usuarios u
  where u.email = v_email;

  if v_lista.creado_por <> v_email and not v_puede_todos then
    raise exception 'No autorizado';
  end if;

  if v_lista.estado = 'activa' then
    return v_lista.id;
  end if;

  if exists (
    select 1 from public.llamadas_lista
    where creado_por = v_lista.creado_por and estado = 'activa'
  ) then
    raise exception 'Ya hay una lista personalizada en curso';
  end if;

  v_numero := v_lista.pasada_actual + 1;

  insert into public.llamadas_lista_pasada (lista_id, numero, estado)
  values (p_lista_id, v_numero, 'activa')
  returning id into v_pasada_id;

  insert into public.llamadas_lista_lead (lista_id, pasada_id, lead_id, orden)
  select p_lista_id, v_pasada_id, lead_id, orden
  from public.llamadas_lista_lead
  where lista_id = p_lista_id
    and pasada_id = (
      select id from public.llamadas_lista_pasada
      where lista_id = p_lista_id and numero = v_lista.pasada_actual
    )
    and not exists (
      select 1 from public.llamadas_ciclo c
      where c.lead_id = llamadas_lista_lead.lead_id
        and c.estado <> 'terminado'
    )
  order by orden;

  get diagnostics v_cantidad = row_count;

  if v_cantidad = 0 then
    raise exception 'La lista no tiene leads fuera del ciclo';
  end if;

  update public.llamadas_lista
  set estado = 'activa',
      pasada_actual = v_numero,
      cantidad = v_cantidad,
      terminada_at = null,
      updated_at = now()
  where id = p_lista_id;

  return p_lista_id;
end;
$$;

alter table public.llamadas_lista enable row level security;
alter table public.llamadas_lista_pasada enable row level security;
alter table public.llamadas_lista_lead enable row level security;

drop policy if exists "Select llamadas_lista propia" on public.llamadas_lista;
create policy "Select llamadas_lista propia"
  on public.llamadas_lista for select to authenticated
  using (public.fn_llamadas_lista_puede_ver(id));

drop policy if exists "Select llamadas_lista_pasada propia" on public.llamadas_lista_pasada;
create policy "Select llamadas_lista_pasada propia"
  on public.llamadas_lista_pasada for select to authenticated
  using (public.fn_llamadas_lista_puede_ver(lista_id));

drop policy if exists "Select llamadas_lista_lead propia" on public.llamadas_lista_lead;
create policy "Select llamadas_lista_lead propia"
  on public.llamadas_lista_lead for select to authenticated
  using (public.fn_llamadas_lista_puede_ver(lista_id));

grant select on public.llamadas_lista to authenticated;
grant select on public.llamadas_lista_pasada to authenticated;
grant select on public.llamadas_lista_lead to authenticated;

grant execute on function public.fn_llamadas_lista_puede_ver(bigint) to authenticated;
grant execute on function public.fn_llamadas_lista_generar(text, jsonb, text[], text) to authenticated;
grant execute on function public.fn_llamadas_lista_registrar_intento(bigint, text, text, text) to authenticated;
grant execute on function public.fn_llamadas_lista_reactivar(bigint) to authenticated;
grant execute on function public.fn_llamadas_lista_caducar(bigint) to authenticated;
grant execute on function public.fn_llamadas_lista_cerrar_si_completa(bigint) to authenticated;

alter table public.llamadas_lista replica identity full;
alter table public.llamadas_lista_pasada replica identity full;
alter table public.llamadas_lista_lead replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'llamadas_lista'
  ) then
    alter publication supabase_realtime add table public.llamadas_lista;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'llamadas_lista_pasada'
  ) then
    alter publication supabase_realtime add table public.llamadas_lista_pasada;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'llamadas_lista_lead'
  ) then
    alter publication supabase_realtime add table public.llamadas_lista_lead;
  end if;
end $$;

-- El seguimiento de una lista no mueve el contacto del ciclo.
create or replace function public.fn_llamadas_trg_comentario()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sigla text;
begin
  if coalesce(new.origen, '') = 'Lista llamadas' then
    return new;
  end if;

  v_sigla := upper(btrim(coalesce(new.llamada, '')));
  if v_sigla = '' then
    return new;
  end if;

  if v_sigla in ('LC.', 'LA.') then
    if exists (
      select 1 from public.llamadas_ciclo c
      where c.lead_id = new.lead_id
        and c.estado <> 'terminado'
    ) then
      perform public.fn_llamadas_registrar_intento(new.lead_id, 'contesto', new.id::text);
    end if;
  elsif v_sigla = 'LNE.' then
    if exists (
      select 1 from public.llamadas_ciclo c
      where c.lead_id = new.lead_id
        and c.estado <> 'terminado'
    ) then
      perform public.fn_llamadas_registrar_intento(new.lead_id, 'numero_errado', new.id::text);
    end if;
  elsif v_sigla = 'LNC.' then
    update public.llamadas_nuevo_dia
    set tuvo_lnc = true
    where lead_id = new.lead_id;
  end if;

  return new;
end;
$$;

notify pgrst, 'reload schema';

commit;
