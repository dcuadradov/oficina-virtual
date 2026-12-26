-- El lead sale del ciclo cuando el comercial lo saca a mano,
-- por número errado, al cumplir el día 15 o si se reasigna fuera de la lista.
-- Contestó, WhatsApp y la fase ya no lo sacan solos.
-- Un lead puede entrar al ciclo aunque esté en una fase de cierre.
-- fn_llamadas_fase_cierre deja de usarse y se elimina.
--
-- Idempotente. Staging primero; prod después.

begin;

insert into public.llamadas_causa (codigo, texto, cierra)
values ('manual', 'Salió del ciclo', true)
on conflict (codigo) do update set texto = excluded.texto, cierra = excluded.cierra;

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
  p_comentario_id uuid default null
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
      and public.fn_llamadas_comercial_en_ciclo(l.comercial_email)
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

create or replace function public.fn_llamadas_trg_lead_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.comercial_email is distinct from old.comercial_email then
    update public.llamadas_ciclo
    set comercial_email = new.comercial_email,
        updated_at = now()
    where lead_id = new.card_id;

    if exists (
      select 1 from public.llamadas_ciclo c
      where c.lead_id = new.card_id
        and c.estado <> 'terminado'
    ) and not public.fn_llamadas_comercial_en_ciclo(new.comercial_email) then
      perform public.fn_llamadas_salir(new.card_id, 'reasignado');
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.fn_llamadas_sacar_manual(p_lead_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.email() is not null and not public.fn_llamadas_puede_ver_lead(p_lead_id) then
    raise exception 'No autorizado';
  end if;

  if not exists (
    select 1
    from public.llamadas_ciclo c
    where c.lead_id = p_lead_id
      and c.estado <> 'terminado'
  ) then
    return;
  end if;

  perform public.fn_llamadas_salir(p_lead_id, 'manual');
end;
$$;

drop function if exists public.fn_llamadas_fase_cierre(text, text);

revoke all on function public.fn_llamadas_sacar_manual(text) from public;
grant execute on function public.fn_llamadas_sacar_manual(text) to authenticated;

comment on function public.fn_llamadas_sacar_manual(text) is
  'Saca al lead del ciclo de llamadas por decisión del comercial. No reabre el ciclo.';

notify pgrst, 'reload schema';

commit;
