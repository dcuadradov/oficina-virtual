-- Refactor del ciclo: una sola cola, Día 0, dos intentos con el último
-- seguimiento, Fuera de jornada, Contestó sin sacar al lead y cupo 17
-- por comercial.
--
-- Idempotente. Staging primero; producción cuando se publique.
-- El portal nuevo y este SQL tienen que entrar juntos.

begin;

alter table public.llamadas_config
  add column if not exists fin_jornada_comercial time not null default '20:00';

insert into public.llamadas_estado_contacto (codigo, texto, orden)
values ('fuera_de_jornada', 'Fuera de jornada', 7)
on conflict (codigo) do update set texto = excluded.texto, orden = excluded.orden;

do $$
declare
  r record;
begin
  for r in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.llamadas_contacto'::regclass
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%estado%'
  loop
    execute format('alter table public.llamadas_contacto drop constraint %I', r.conname);
  end loop;
end;
$$;

alter table public.llamadas_contacto
  add constraint llamadas_contacto_estado_check
  check (estado in (
    'pendiente', 'segundo', 'llamado', 'no_llamado',
    'contesto', 'numero_errado', 'fuera_de_jornada'
  ));

create or replace function public.fn_llamadas_es_fuera_jornada(
  p_lead_id text,
  p_es_llegada boolean,
  p_intentos smallint
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_cfg public.llamadas_config%rowtype;
  v_ciclo public.llamadas_ciclo%rowtype;
  v_local timestamp;
  v_min integer;
  v_fin integer;
begin
  if p_es_llegada is not true or coalesce(p_intentos, 0) > 0 then
    return false;
  end if;

  select * into v_cfg from public.llamadas_config where id = 1;
  select * into v_ciclo from public.llamadas_ciclo where lead_id = p_lead_id;
  if not found or v_ciclo.llegada_at is null then
    return false;
  end if;

  v_local := timezone(v_cfg.zona, v_ciclo.llegada_at);
  v_min := extract(hour from v_local)::int * 60 + extract(minute from v_local)::int;
  v_fin := extract(hour from v_cfg.fin_jornada_comercial)::int * 60
        + extract(minute from v_cfg.fin_jornada_comercial)::int;
  return v_min >= v_fin;
end;
$$;

create or replace function public.fn_llamadas_cerrar_contacto(p_id bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_contacto public.llamadas_contacto%rowtype;
begin
  select * into v_contacto from public.llamadas_contacto where id = p_id;
  if not found or v_contacto.estado not in ('pendiente', 'segundo') then
    return;
  end if;

  update public.llamadas_contacto
  set estado = case
    when public.fn_llamadas_es_fuera_jornada(v_contacto.lead_id, v_contacto.es_llegada, v_contacto.intentos)
      then 'fuera_de_jornada'
    else 'no_llamado'
  end
  where id = p_id;
end;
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
  v_n integer := 0;
  r record;
begin
  v_hoy := public.fn_llamadas_hoy();
  v_min := extract(hour from public.fn_llamadas_ahora())::int * 60
        + extract(minute from public.fn_llamadas_ahora())::int;

  for r in
    select c.id
    from public.llamadas_contacto c
    where c.fecha = v_hoy
      and c.estado in ('pendiente', 'segundo')
      and c.ventana_id in (
        select v.id
        from public.llamadas_ventana v
        where v.hasta_min <= v_min
      )
  loop
    perform public.fn_llamadas_cerrar_contacto(r.id);
    v_n := v_n + 1;
  end loop;
  return v_n;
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
  if not public.fn_llamadas_comercial_en_ciclo(v_lead.comercial_email) then
    return null;
  end if;
  if v_lead.telefono is null or btrim(v_lead.telefono) = '' then
    return null;
  end if;
  if v_lead.seguimiento_llamadas is not null then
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

  update public.leads
  set seguimiento_llamadas = 'en_seguimiento'
  where card_id = v_lead.card_id
    and seguimiento_llamadas is null;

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
      and public.fn_llamadas_comercial_en_ciclo(l.comercial_email)
  loop
    if public.fn_llamadas_abrir_nuevo(r.card_id) is not null then
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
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
    and estado in ('pendiente', 'segundo', 'contesto')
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

  if v_contacto.estado = 'contesto' then
    if p_comentario_id is not null then
      update public.llamadas_contacto
      set comentario_id = coalesce(p_comentario_id, comentario_id)
      where id = v_contacto.id;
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
        comentario_id = coalesce(p_comentario_id, comentario_id)
    where id = v_contacto.id;
  else
    update public.llamadas_contacto
    set estado = 'llamado',
        intentos = v_intentos,
        comentario_id = coalesce(p_comentario_id, comentario_id)
    where id = v_contacto.id;
  end if;

  if p_resultado = 'lnc' then
    update public.llamadas_nuevo_dia
    set tuvo_lnc = true
    where lead_id = p_lead_id;
  end if;
end;
$$;

create or replace function public.fn_llamadas_motor()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg public.llamadas_config%rowtype;
  v_hoy date;
  v_cupo integer;
  v_entraron integer;
  v_total integer := 0;
  v_ultimo_dia smallint;
  v_comercial text;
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

  v_cupo := v_cfg.cupo;
  select max(dia) into v_ultimo_dia from public.llamadas_cadencia;

  perform public.fn_llamadas_cerrar_vencidas();

  for r in
    select c.id
    from public.llamadas_contacto c
    where c.fecha < v_hoy
      and c.estado in ('pendiente', 'segundo')
  loop
    perform public.fn_llamadas_cerrar_contacto(r.id);
  end loop;

  for r in
    select c.*
    from public.llamadas_ciclo c
    where c.estado = 'en_seguimiento'
  loop
    if not public.fn_llamadas_comercial_en_ciclo(r.comercial_email) then
      perform public.fn_llamadas_salir(r.lead_id, 'reasignado');
    else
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
    end if;
  end loop;

  for v_comercial in
    select lower(btrim(c.email))
    from public.llamadas_comercial c
    where btrim(c.email) <> ''
    union
    select distinct lower(btrim(l.comercial_email))
    from public.leads l
    where not exists (select 1 from public.llamadas_comercial)
      and l.comercial_email is not null
      and btrim(l.comercial_email) <> ''
  loop
    select count(*)
      into v_entraron
    from public.llamadas_ciclo c
    join public.leads l on l.card_id = c.lead_id
    where c.fecha_entrada = v_hoy
      and c.dia_actual = 1
      and lower(btrim(coalesce(l.comercial_email, c.comercial_email, ''))) = v_comercial;

    for r in
      select c.lead_id, c.id, l.comercial_email
      from public.llamadas_ciclo c
      join public.leads l on l.card_id = c.lead_id
      where c.estado = 'nuevo'
        and c.fecha_llegada < v_hoy
        and l.telefono is not null
        and btrim(l.telefono) <> ''
        and lower(btrim(coalesce(l.comercial_email, ''))) = v_comercial
        and public.fn_llamadas_comercial_en_ciclo(l.comercial_email)
      order by c.fecha_llegada, c.llegada_at, c.lead_id
    loop
      exit when v_entraron >= v_cupo;
      update public.llamadas_ciclo
      set estado = 'en_seguimiento',
          comercial_email = r.comercial_email,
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
      v_total := v_total + 1;
    end loop;

    if v_entraron < v_cupo then
      for r in
        select l.card_id, l.comercial_email
        from public.leads l
        where l.seguimiento_llamadas is null
          and l.telefono is not null
          and btrim(l.telefono) <> ''
          and lower(btrim(coalesce(l.comercial_email, ''))) = v_comercial
          and public.fn_llamadas_comercial_en_ciclo(l.comercial_email)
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
        ) desc, l.card_id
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
        v_total := v_total + 1;
      end loop;
    end if;
  end loop;

  perform public.fn_llamadas_asegurar_nuevos_hoy();
  return v_total;
end;
$$;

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

update public.leads l
set seguimiento_llamadas = 'en_seguimiento'
where l.seguimiento_llamadas is null
  and exists (
    select 1
    from public.llamadas_ciclo c
    where c.lead_id = l.card_id
      and c.estado in ('nuevo', 'en_seguimiento')
  );

revoke all on function public.fn_llamadas_registrar_intento(text, text, text) from public;
grant execute on function public.fn_llamadas_registrar_intento(text, text, text) to authenticated;
grant execute on function public.fn_llamadas_asegurar_nuevos_hoy() to authenticated;

notify pgrst, 'reload schema';

commit;
