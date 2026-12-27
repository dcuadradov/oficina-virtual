-- =============================================================================
-- Ciclo de llamadas: configuración, colas, motor de las 00:01 y salidas.
-- El ciclo nace apagado (llamadas_config.activo = false).
--
-- Idempotente. Ejecutar a mano en staging; producción cuando se publique.
-- Encender:
--   update public.llamadas_config set activo = true where id = 1;
-- Apagar:
--   update public.llamadas_config set activo = false where id = 1;
-- Correr el motor a mano:
--   select public.fn_llamadas_motor();
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- Configuración
-- ---------------------------------------------------------------------------

create table if not exists public.llamadas_config (
  id smallint primary key default 1 check (id = 1),
  activo boolean not null default false,
  zona text not null default 'America/Bogota',
  cupo integer not null default 17 check (cupo > 0),
  intentos_por_contacto smallint not null default 2 check (intentos_por_contacto > 0),
  hora_motor time not null default '00:01',
  dias_llamada smallint[] not null default '{1,2,3,4,5,6}',
  updated_at timestamptz not null default now()
);

insert into public.llamadas_config (id)
values (1)
on conflict (id) do nothing;

create table if not exists public.llamadas_ventana (
  id smallint primary key,
  orden smallint not null unique,
  nombre text not null,
  desde_min integer not null,
  hasta_min integer not null,
  etiqueta_cierra text not null,
  etiqueta_abre text
);

insert into public.llamadas_ventana (id, orden, nombre, desde_min, hasta_min, etiqueta_cierra, etiqueta_abre)
values
  (1, 1, 'Jornada mañana', 0, 690, '11:30 am', null),
  (2, 2, 'Jornada tarde', 690, 991, '4:30 pm', '11:30 am'),
  (3, 3, 'Jornada noche', 991, 1440, '11:59 pm', '4:31 pm')
on conflict (id) do update
set orden = excluded.orden,
    nombre = excluded.nombre,
    desde_min = excluded.desde_min,
    hasta_min = excluded.hasta_min,
    etiqueta_cierra = excluded.etiqueta_cierra,
    etiqueta_abre = excluded.etiqueta_abre;

create table if not exists public.llamadas_cadencia (
  dia smallint primary key,
  contactos smallint not null check (contactos > 0)
);

insert into public.llamadas_cadencia (dia, contactos)
values (1, 3), (2, 2), (3, 2), (5, 1), (7, 1), (10, 1), (15, 1)
on conflict (dia) do update set contactos = excluded.contactos;

create table if not exists public.llamadas_cadencia_ventana (
  dia smallint not null references public.llamadas_cadencia (dia) on delete cascade,
  ventana_id smallint not null references public.llamadas_ventana (id),
  orden smallint not null,
  primary key (dia, ventana_id)
);

insert into public.llamadas_cadencia_ventana (dia, ventana_id, orden)
values
  (1, 1, 1), (1, 2, 2), (1, 3, 3),
  (2, 1, 1), (2, 2, 2),
  (3, 1, 1), (3, 3, 2),
  (5, 2, 1),
  (7, 3, 1),
  (10, 1, 1),
  (15, 3, 1)
on conflict (dia, ventana_id) do update set orden = excluded.orden;

create table if not exists public.llamadas_regla_nuevo (
  ventana_id smallint primary key references public.llamadas_ventana (id),
  contactos smallint not null check (contactos > 0)
);

insert into public.llamadas_regla_nuevo (ventana_id, contactos)
values (1, 3), (2, 2), (3, 1)
on conflict (ventana_id) do update set contactos = excluded.contactos;

create table if not exists public.llamadas_regla_nuevo_ventana (
  ventana_llegada smallint not null references public.llamadas_regla_nuevo (ventana_id) on delete cascade,
  ventana_id smallint not null references public.llamadas_ventana (id),
  orden smallint not null,
  primary key (ventana_llegada, ventana_id)
);

insert into public.llamadas_regla_nuevo_ventana (ventana_llegada, ventana_id, orden)
values
  (1, 1, 1), (1, 2, 2), (1, 3, 3),
  (2, 2, 1), (2, 3, 2),
  (3, 3, 1)
on conflict (ventana_llegada, ventana_id) do update set orden = excluded.orden;

create table if not exists public.llamadas_fase (
  fase_nombre text primary key,
  uso text not null check (uso in ('relleno', 'cierre', 'numero_errado'))
);

insert into public.llamadas_fase (fase_nombre, uso)
values
  ('Gestionando', 'relleno'),
  ('Agendado', 'cierre'),
  ('Confirmar fecha del Pitch', 'cierre'),
  ('Pitch', 'cierre'),
  ('Pitch reprogramado', 'cierre'),
  ('Matrícula', 'cierre'),
  ('¡Nueva matrícula!', 'cierre'),
  ('Descartado', 'cierre'),
  ('No se matriculó', 'cierre'),
  ('Matrícula caída', 'cierre'),
  ('Dejó de contestar', 'cierre'),
  ('MINDTAP', 'cierre'),
  ('Datos de contacto errados', 'cierre')
on conflict (fase_nombre) do update set uso = excluded.uso;

alter table public.llamadas_config
  add column if not exists fase_numero_errado text not null default 'Datos de contacto errados';

create table if not exists public.llamadas_causa (
  codigo text primary key,
  texto text not null,
  cierra boolean not null default true
);

insert into public.llamadas_causa (codigo, texto, cierra)
values
  ('contacto', 'Se puso en contacto', true),
  ('ciclo_cumplido', 'Se terminó el ciclo', true),
  ('numero_errado', 'Número errado', true),
  ('whatsapp', 'Escribió por WhatsApp', true),
  ('fase_cierre', 'Salió del funnel', true)
on conflict (codigo) do update set texto = excluded.texto, cierra = excluded.cierra;

create table if not exists public.llamadas_estado_contacto (
  codigo text primary key,
  texto text not null,
  orden smallint not null
);

insert into public.llamadas_estado_contacto (codigo, texto, orden)
values
  ('pendiente', 'Pendiente', 1),
  ('segundo', 'Falta el segundo intento', 2),
  ('llamado', 'Ya se llamó', 3),
  ('no_llamado', 'No se llamó', 4),
  ('contesto', 'Contestó', 5),
  ('numero_errado', 'Número errado', 6)
on conflict (codigo) do update set texto = excluded.texto, orden = excluded.orden;

-- ---------------------------------------------------------------------------
-- Operación
-- ---------------------------------------------------------------------------

alter table public.leads
  add column if not exists seguimiento_llamadas text;

alter table public.leads
  drop constraint if exists leads_seguimiento_llamadas_check;

alter table public.leads
  add constraint leads_seguimiento_llamadas_check
  check (
    seguimiento_llamadas is null
    or seguimiento_llamadas in ('en_seguimiento', 'terminado')
  );

create table if not exists public.llamadas_ciclo (
  id bigint generated always as identity primary key,
  lead_id text not null unique,
  comercial_email text,
  estado text not null check (estado in ('nuevo', 'en_seguimiento', 'terminado')),
  causa text references public.llamadas_causa (codigo),
  fecha_llegada date,
  ventana_llegada smallint references public.llamadas_ventana (id),
  llegada_at timestamptz,
  fecha_entrada date,
  dia_actual smallint,
  fecha_dia_actual date,
  terminado_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists llamadas_ciclo_estado_idx
  on public.llamadas_ciclo (estado, comercial_email);

create table if not exists public.llamadas_contacto (
  id bigint generated always as identity primary key,
  ciclo_id bigint not null references public.llamadas_ciclo (id) on delete cascade,
  lead_id text not null,
  dia smallint,
  es_llegada boolean not null default false,
  ventana_id smallint not null references public.llamadas_ventana (id),
  orden smallint not null,
  fecha date not null,
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'segundo', 'llamado', 'no_llamado', 'contesto', 'numero_errado')),
  intentos smallint not null default 0,
  comentario_id text,
  created_at timestamptz not null default now(),
  unique (ciclo_id, es_llegada, dia, ventana_id)
);

create index if not exists llamadas_contacto_lead_fecha_idx
  on public.llamadas_contacto (lead_id, fecha, ventana_id);

create table if not exists public.llamadas_nuevo_dia (
  lead_id text primary key,
  ciclo_id bigint not null references public.llamadas_ciclo (id) on delete cascade,
  fecha date not null,
  ya_intentado boolean not null default false,
  tuvo_lnc boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.fn_llamadas_cfg()
returns public.llamadas_config
language sql
stable
security definer
set search_path = public
as $$
  select * from public.llamadas_config where id = 1;
$$;

create or replace function public.fn_llamadas_ahora()
returns timestamp
language sql
stable
security definer
set search_path = public
as $$
  select timezone((select zona from public.llamadas_config where id = 1), now());
$$;

create or replace function public.fn_llamadas_hoy()
returns date
language sql
stable
security definer
set search_path = public
as $$
  select (public.fn_llamadas_ahora())::date;
$$;

create or replace function public.fn_llamadas_es_habil(p_fecha date)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    extract(isodow from p_fecha)::smallint = any (
      coalesce(
        (select c.dias_llamada from public.llamadas_config c where c.id = 1),
        '{}'::smallint[]
      )
    );
$$;

create or replace function public.fn_llamadas_siguiente_habil(p_fecha date)
returns date
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_fecha date := p_fecha;
  v_i integer := 0;
begin
  while v_i < 21 loop
    if public.fn_llamadas_es_habil(v_fecha) then
      return v_fecha;
    end if;
    v_fecha := v_fecha + 1;
    v_i := v_i + 1;
  end loop;
  return p_fecha;
end;
$$;

create or replace function public.fn_llamadas_dias_habiles_inclusive(p_desde date, p_hasta date)
returns integer
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_fecha date := p_desde;
  v_n integer := 0;
begin
  if p_desde is null or p_hasta is null or p_hasta < p_desde then
    return 0;
  end if;
  while v_fecha <= p_hasta loop
    if public.fn_llamadas_es_habil(v_fecha) then
      v_n := v_n + 1;
    end if;
    v_fecha := v_fecha + 1;
  end loop;
  return v_n;
end;
$$;

create or replace function public.fn_llamadas_ventana_en(p_minutos integer)
returns smallint
language sql
stable
security definer
set search_path = public
as $$
  select v.id
  from public.llamadas_ventana v
  where p_minutos >= v.desde_min
    and p_minutos < v.hasta_min
  order by v.orden
  limit 1;
$$;

create or replace function public.fn_llamadas_cerrar_vencidas()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hoy date;
  v_min integer;
  v_n integer;
begin
  v_hoy := public.fn_llamadas_hoy();
  v_min := extract(hour from public.fn_llamadas_ahora())::int * 60
        + extract(minute from public.fn_llamadas_ahora())::int;

  update public.llamadas_contacto
  set estado = 'no_llamado'
  where fecha = v_hoy
    and estado in ('pendiente', 'segundo')
    and ventana_id in (
      select v.id
      from public.llamadas_ventana v
      where v.hasta_min <= v_min
    );

  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

create or replace function public.fn_llamadas_fase_cierre(p_fase text, p_etapa text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.llamadas_fase f
    where f.uso = 'cierre'
      and (
        f.fase_nombre = p_fase
        or f.fase_nombre = p_etapa
      )
  );
$$;

create or replace function public.fn_llamadas_puede_ver_lead(p_lead_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.leads l
    join public.usuarios u on u.email = auth.email()
    where l.card_id = p_lead_id
      and (
        u.puede_ver_todos is true
        or l.comercial_email = u.email
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- Apertura, contactos y salida
-- ---------------------------------------------------------------------------

create or replace function public.fn_llamadas_crear_contactos_llegada(p_ciclo_id bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ciclo public.llamadas_ciclo%rowtype;
  r record;
begin
  select * into v_ciclo from public.llamadas_ciclo where id = p_ciclo_id;
  if not found or v_ciclo.ventana_llegada is null or v_ciclo.fecha_llegada is null then
    return;
  end if;

  for r in
    select rv.ventana_id, rv.orden
    from public.llamadas_regla_nuevo_ventana rv
    where rv.ventana_llegada = v_ciclo.ventana_llegada
    order by rv.orden
  loop
    insert into public.llamadas_contacto (
      ciclo_id, lead_id, dia, es_llegada, ventana_id, orden, fecha, estado
    )
    values (
      v_ciclo.id, v_ciclo.lead_id, 0, true, r.ventana_id, r.orden, v_ciclo.fecha_llegada, 'pendiente'
    )
    on conflict (ciclo_id, es_llegada, dia, ventana_id) do nothing;
  end loop;
end;
$$;

create or replace function public.fn_llamadas_crear_contactos_dia(p_ciclo_id bigint, p_fecha date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ciclo public.llamadas_ciclo%rowtype;
  r record;
begin
  select * into v_ciclo from public.llamadas_ciclo where id = p_ciclo_id;
  if not found or v_ciclo.dia_actual is null then
    return;
  end if;

  for r in
    select cv.ventana_id, cv.orden
    from public.llamadas_cadencia_ventana cv
    where cv.dia = v_ciclo.dia_actual
    order by cv.orden
  loop
    insert into public.llamadas_contacto (
      ciclo_id, lead_id, dia, es_llegada, ventana_id, orden, fecha, estado
    )
    values (
      v_ciclo.id, v_ciclo.lead_id, v_ciclo.dia_actual, false, r.ventana_id, r.orden, p_fecha, 'pendiente'
    )
    on conflict (ciclo_id, es_llegada, dia, ventana_id) do nothing;
  end loop;
end;
$$;

create or replace function public.fn_llamadas_abrir_nuevo(p_lead_id text)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg public.llamadas_config%rowtype;
  v_lead public.leads%rowtype;
  v_ahora timestamp;
  v_hoy date;
  v_ventana smallint;
  v_ciclo_id bigint;
begin
  select * into v_cfg from public.llamadas_config where id = 1;
  if v_cfg.activo is not true then
    return null;
  end if;

  select * into v_lead from public.leads where card_id = p_lead_id;
  if not found then
    return null;
  end if;
  if v_lead.telefono is null or btrim(v_lead.telefono) = '' then
    return null;
  end if;
  if v_lead.seguimiento_llamadas is not null then
    return null;
  end if;
  if public.fn_llamadas_fase_cierre(v_lead.fase_nombre_pipefy, v_lead.etapa_funnel) then
    return null;
  end if;

  v_ahora := timezone(v_cfg.zona, coalesce(v_lead.created_at, now()));
  v_hoy := public.fn_llamadas_hoy();
  if v_ahora::date <> v_hoy then
    return null;
  end if;
  if not public.fn_llamadas_es_habil(v_hoy) then
    return null;
  end if;

  v_ventana := public.fn_llamadas_ventana_en(
    extract(hour from v_ahora)::int * 60 + extract(minute from v_ahora)::int
  );

  insert into public.llamadas_ciclo (
    lead_id, comercial_email, estado, fecha_llegada, ventana_llegada, llegada_at
  )
  values (
    v_lead.card_id, v_lead.comercial_email, 'nuevo', v_hoy, v_ventana, v_lead.created_at
  )
  on conflict (lead_id) do update
    set comercial_email = excluded.comercial_email,
        updated_at = now()
  returning id into v_ciclo_id;

  insert into public.llamadas_nuevo_dia (lead_id, ciclo_id, fecha)
  values (v_lead.card_id, v_ciclo_id, v_hoy)
  on conflict (lead_id) do nothing;

  perform public.fn_llamadas_crear_contactos_llegada(v_ciclo_id);
  return v_ciclo_id;
end;
$$;

create or replace function public.fn_llamadas_asegurar_nuevos_hoy()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg public.llamadas_config%rowtype;
  v_hoy date;
  v_n integer := 0;
  r record;
begin
  select * into v_cfg from public.llamadas_config where id = 1;
  if v_cfg.activo is not true then
    return 0;
  end if;
  v_hoy := public.fn_llamadas_hoy();
  if not public.fn_llamadas_es_habil(v_hoy) then
    return 0;
  end if;

  perform public.fn_llamadas_cerrar_vencidas();

  for r in
    select l.card_id
    from public.leads l
    where l.telefono is not null
      and btrim(l.telefono) <> ''
      and l.seguimiento_llamadas is null
      and (timezone(v_cfg.zona, l.created_at))::date = v_hoy
      and not public.fn_llamadas_fase_cierre(l.fase_nombre_pipefy, l.etapa_funnel)
  loop
    if public.fn_llamadas_abrir_nuevo(r.card_id) is not null then
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end;
$$;

create or replace function public.fn_llamadas_salir(p_lead_id text, p_causa text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_causa public.llamadas_causa%rowtype;
begin
  select * into v_causa from public.llamadas_causa where codigo = p_causa;
  if not found then
    raise exception 'Causa de salida desconocida: %', p_causa;
  end if;

  update public.llamadas_ciclo
  set estado = 'terminado',
      causa = p_causa,
      terminado_at = now(),
      updated_at = now()
  where lead_id = p_lead_id
    and estado <> 'terminado';

  update public.llamadas_contacto
  set estado = 'no_llamado'
  where lead_id = p_lead_id
    and estado in ('pendiente', 'segundo');

  update public.leads
  set seguimiento_llamadas = 'terminado'
  where card_id = p_lead_id
    and (seguimiento_llamadas is distinct from 'terminado');
end;
$$;

create or replace function public.fn_llamadas_ya_intente(p_lead_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.fn_llamadas_puede_ver_lead(p_lead_id) then
    raise exception 'No autorizado';
  end if;

  update public.llamadas_nuevo_dia
  set ya_intentado = true
  where lead_id = p_lead_id
    and fecha = public.fn_llamadas_hoy();
end;
$$;

create or replace function public.fn_llamadas_registrar_intento(
  p_lead_id text,
  p_resultado text,
  p_comentario_id text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg public.llamadas_config%rowtype;
  v_hoy date;
  v_min integer;
  v_ventana smallint;
  v_contacto public.llamadas_contacto%rowtype;
  v_intentos smallint;
begin
  if auth.email() is not null and not public.fn_llamadas_puede_ver_lead(p_lead_id) then
    raise exception 'No autorizado';
  end if;

  select * into v_cfg from public.llamadas_config where id = 1;
  v_hoy := public.fn_llamadas_hoy();
  v_min := extract(hour from public.fn_llamadas_ahora())::int * 60
        + extract(minute from public.fn_llamadas_ahora())::int;
  v_ventana := public.fn_llamadas_ventana_en(v_min);

  select *
    into v_contacto
  from public.llamadas_contacto
  where lead_id = p_lead_id
    and fecha = v_hoy
    and ventana_id = v_ventana
    and estado in ('pendiente', 'segundo')
  order by es_llegada desc, orden
  limit 1;

  if not found then
    if p_resultado = 'lnc' then
      update public.llamadas_nuevo_dia
      set tuvo_lnc = true
      where lead_id = p_lead_id;
    end if;
    return;
  end if;

  v_intentos := v_contacto.intentos + 1;

  if p_resultado = 'contesto' then
    update public.llamadas_contacto
    set estado = 'contesto',
        intentos = v_intentos,
        comentario_id = coalesce(p_comentario_id, comentario_id)
    where id = v_contacto.id;
    perform public.fn_llamadas_salir(p_lead_id, 'contacto');
    return;
  end if;

  if p_resultado = 'numero_errado' then
    update public.llamadas_contacto
    set estado = 'numero_errado',
        intentos = v_intentos,
        comentario_id = coalesce(p_comentario_id, comentario_id)
    where id = v_contacto.id;
    perform public.fn_llamadas_salir(p_lead_id, 'numero_errado');
    return;
  end if;

  if v_intentos < v_cfg.intentos_por_contacto then
    update public.llamadas_contacto
    set estado = 'segundo',
        intentos = v_intentos,
        comentario_id = coalesce(comentario_id, p_comentario_id)
    where id = v_contacto.id;
  else
    update public.llamadas_contacto
    set estado = 'llamado',
        intentos = v_intentos,
        comentario_id = coalesce(comentario_id, p_comentario_id)
    where id = v_contacto.id;
  end if;

  if p_resultado = 'lnc' then
    update public.llamadas_nuevo_dia
    set tuvo_lnc = true
    where lead_id = p_lead_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Motor
-- ---------------------------------------------------------------------------

create or replace function public.fn_llamadas_motor()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg public.llamadas_config%rowtype;
  v_hoy date;
  v_ayer date;
  v_cupo integer;
  v_entraron integer := 0;
  v_ultimo_dia smallint;
  r record;
  v_dia integer;
begin
  select * into v_cfg from public.llamadas_config where id = 1;
  if v_cfg.activo is not true then
    return 0;
  end if;

  v_hoy := public.fn_llamadas_hoy();
  if not public.fn_llamadas_es_habil(v_hoy) then
    return 0;
  end if;

  v_ayer := v_hoy - 1;
  v_cupo := v_cfg.cupo;
  select max(dia) into v_ultimo_dia from public.llamadas_cadencia;

  perform public.fn_llamadas_cerrar_vencidas();

  update public.llamadas_contacto
  set estado = 'no_llamado'
  where fecha < v_hoy
    and estado in ('pendiente', 'segundo');

  for r in
    select c.*
    from public.llamadas_ciclo c
    where c.estado = 'en_seguimiento'
  loop
    v_dia := public.fn_llamadas_dias_habiles_inclusive(r.fecha_entrada, v_hoy);
    if v_dia > v_ultimo_dia then
      perform public.fn_llamadas_salir(r.lead_id, 'ciclo_cumplido');
    else
      update public.llamadas_ciclo
      set dia_actual = v_dia,
          fecha_dia_actual = v_hoy,
          updated_at = now()
      where id = r.id;
      perform public.fn_llamadas_crear_contactos_dia(r.id, v_hoy);
    end if;
  end loop;

  for r in
    select c.lead_id, c.id
    from public.llamadas_ciclo c
    join public.llamadas_nuevo_dia n on n.ciclo_id = c.id
    join public.leads l on l.card_id = c.lead_id
    where c.estado = 'nuevo'
      and c.fecha_llegada < v_hoy
      and n.tuvo_lnc is true
      and l.seguimiento_llamadas is null
      and l.telefono is not null
      and btrim(l.telefono) <> ''
      and not public.fn_llamadas_fase_cierre(l.fase_nombre_pipefy, l.etapa_funnel)
    order by c.fecha_llegada, c.llegada_at, c.lead_id
  loop
    exit when v_entraron >= v_cupo;
    update public.llamadas_ciclo
    set estado = 'en_seguimiento',
        fecha_entrada = v_hoy,
        dia_actual = 1,
        fecha_dia_actual = v_hoy,
        updated_at = now()
    where id = r.id;
    update public.leads
    set seguimiento_llamadas = 'en_seguimiento'
    where card_id = r.lead_id;
    perform public.fn_llamadas_crear_contactos_dia(r.id, v_hoy);
    v_entraron := v_entraron + 1;
  end loop;

  if v_entraron < v_cupo then
    for r in
      select l.card_id, l.comercial_email
      from public.leads l
      where l.seguimiento_llamadas is null
        and l.telefono is not null
        and btrim(l.telefono) <> ''
        and exists (
          select 1
          from public.llamadas_fase f
          where f.uso = 'relleno'
            and (f.fase_nombre = l.fase_nombre_pipefy or f.fase_nombre = l.etapa_funnel)
        )
        and not exists (
          select 1 from public.llamadas_ciclo c where c.lead_id = l.card_id
        )
      order by coalesce(
        (
          select max(cm.created_at)
          from public.comentarios cm
          where cm.lead_id = l.card_id
        ),
        l.created_at
      ) asc, l.card_id
    loop
      exit when v_entraron >= v_cupo;
      insert into public.llamadas_ciclo (
        lead_id, comercial_email, estado, fecha_entrada, dia_actual, fecha_dia_actual
      )
      values (
        r.card_id, r.comercial_email, 'en_seguimiento', v_hoy, 1, v_hoy
      );
      update public.leads
      set seguimiento_llamadas = 'en_seguimiento'
      where card_id = r.card_id;
      perform public.fn_llamadas_crear_contactos_dia(
        (select id from public.llamadas_ciclo where lead_id = r.card_id),
        v_hoy
      );
      v_entraron := v_entraron + 1;
    end loop;
  end if;

  perform public.fn_llamadas_asegurar_nuevos_hoy();
  return v_entraron;
end;
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create or replace function public.fn_llamadas_trg_lead_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.fn_llamadas_abrir_nuevo(new.card_id);
  return new;
end;
$$;

drop trigger if exists trg_llamadas_lead_insert on public.leads;
create trigger trg_llamadas_lead_insert
after insert on public.leads
for each row
execute function public.fn_llamadas_trg_lead_insert();

create or replace function public.fn_llamadas_trg_lead_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.timestamp_ultimo_mensaje_whatsapp is distinct from old.timestamp_ultimo_mensaje_whatsapp
     and new.seguimiento_llamadas = 'en_seguimiento' then
    perform public.fn_llamadas_salir(new.card_id, 'whatsapp');
  end if;

  if (new.fase_nombre_pipefy is distinct from old.fase_nombre_pipefy
      or new.etapa_funnel is distinct from old.etapa_funnel)
     and public.fn_llamadas_fase_cierre(new.fase_nombre_pipefy, new.etapa_funnel)
     and exists (
       select 1 from public.llamadas_ciclo c
       where c.lead_id = new.card_id
         and c.estado <> 'terminado'
     ) then
    perform public.fn_llamadas_salir(new.card_id, 'fase_cierre');
  end if;

  if new.comercial_email is distinct from old.comercial_email then
    update public.llamadas_ciclo
    set comercial_email = new.comercial_email,
        updated_at = now()
    where lead_id = new.card_id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_llamadas_lead_update on public.leads;
create trigger trg_llamadas_lead_update
after update on public.leads
for each row
execute function public.fn_llamadas_trg_lead_update();

create or replace function public.fn_llamadas_trg_comentario()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sigla text;
begin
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

drop trigger if exists trg_llamadas_comentario on public.comentarios;
create trigger trg_llamadas_comentario
after insert on public.comentarios
for each row
execute function public.fn_llamadas_trg_comentario();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.llamadas_config enable row level security;
alter table public.llamadas_ventana enable row level security;
alter table public.llamadas_cadencia enable row level security;
alter table public.llamadas_cadencia_ventana enable row level security;
alter table public.llamadas_regla_nuevo enable row level security;
alter table public.llamadas_regla_nuevo_ventana enable row level security;
alter table public.llamadas_fase enable row level security;
alter table public.llamadas_causa enable row level security;
alter table public.llamadas_estado_contacto enable row level security;
alter table public.llamadas_ciclo enable row level security;
alter table public.llamadas_contacto enable row level security;
alter table public.llamadas_nuevo_dia enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array[
    'llamadas_config',
    'llamadas_ventana',
    'llamadas_cadencia',
    'llamadas_cadencia_ventana',
    'llamadas_regla_nuevo',
    'llamadas_regla_nuevo_ventana',
    'llamadas_fase',
    'llamadas_causa',
    'llamadas_estado_contacto'
  ]
  loop
    execute format('drop policy if exists %I on public.%I', 'Select ' || t || ' autenticado', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (true)',
      'Select ' || t || ' autenticado',
      t
    );
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end;
$$;

drop policy if exists "Select llamadas_ciclo propio" on public.llamadas_ciclo;
create policy "Select llamadas_ciclo propio"
  on public.llamadas_ciclo for select to authenticated
  using (public.fn_llamadas_puede_ver_lead(lead_id));

drop policy if exists "Select llamadas_contacto propio" on public.llamadas_contacto;
create policy "Select llamadas_contacto propio"
  on public.llamadas_contacto for select to authenticated
  using (public.fn_llamadas_puede_ver_lead(lead_id));

drop policy if exists "Select llamadas_nuevo_dia propio" on public.llamadas_nuevo_dia;
create policy "Select llamadas_nuevo_dia propio"
  on public.llamadas_nuevo_dia for select to authenticated
  using (public.fn_llamadas_puede_ver_lead(lead_id));

grant select on public.llamadas_ciclo to authenticated;
grant select on public.llamadas_contacto to authenticated;
grant select on public.llamadas_nuevo_dia to authenticated;

grant execute on function public.fn_llamadas_asegurar_nuevos_hoy() to authenticated;
grant execute on function public.fn_llamadas_ya_intente(text) to authenticated;
grant execute on function public.fn_llamadas_registrar_intento(text, text, text) to authenticated;
grant execute on function public.fn_llamadas_salir(text, text) to authenticated;
grant execute on function public.fn_llamadas_hoy() to authenticated;
grant execute on function public.fn_llamadas_cfg() to authenticated;

-- ---------------------------------------------------------------------------
-- Cron 00:01 America/Bogota = 05:01 UTC
-- ---------------------------------------------------------------------------

do $$
begin
  create extension if not exists pg_cron with schema pg_catalog;
exception
  when others then
    raise notice 'pg_cron no disponible: %', sqlerrm;
end;
$$;

do $$
declare
  v_jobid bigint;
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'Sin pg_cron: correr fn_llamadas_motor a mano.';
    return;
  end if;

  select j.jobid into v_jobid
  from cron.job j
  where j.jobname = 'llamadas-motor-001';

  if v_jobid is not null then
    perform cron.unschedule(v_jobid);
  end if;

  perform cron.schedule(
    'llamadas-motor-001',
    '1 5 * * *',
    $cron$ select public.fn_llamadas_motor(); $cron$
  );
exception
  when others then
    raise notice 'No se pudo programar el motor de llamadas: %', sqlerrm;
end;
$$;

notify pgrst, 'reload schema';

commit;
