-- El ciclo puede limitarse a una lista de comerciales.
-- Si llamadas_comercial está vacía, entra todo el equipo, como hasta ahora.
-- Si tiene filas, solo esos emails abren nuevos, entran al motor y ven el ciclo.
--
-- Idempotente. Staging primero; prod después.
-- En prod, con el ciclo todavía apagado:
--   insert into public.llamadas_comercial (email) values
--     ('rosnely.navaja@mdenglish.us'),
--     ('kgaleano@mdenglish.us'),
--     ('linasalguedo@mdenglish.us'),
--     ('ventas@mdenglish.us')
--   on conflict (email) do nothing;

begin;

create table if not exists public.llamadas_comercial (
  email text primary key
);

alter table public.llamadas_comercial enable row level security;

drop policy if exists "Select llamadas_comercial autenticado" on public.llamadas_comercial;
create policy "Select llamadas_comercial autenticado"
  on public.llamadas_comercial for select to authenticated
  using (true);

grant select on public.llamadas_comercial to authenticated;

insert into public.llamadas_causa (codigo, texto, cierra)
values ('reasignado', 'Reasignado fuera del ciclo', true)
on conflict (codigo) do update set texto = excluded.texto, cierra = excluded.cierra;

create or replace function public.fn_llamadas_comercial_en_ciclo(p_email text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    not exists (select 1 from public.llamadas_comercial)
    or exists (
      select 1
      from public.llamadas_comercial c
      where lower(c.email) = lower(btrim(coalesce(p_email, '')))
    );
$$;

grant execute on function public.fn_llamadas_comercial_en_ciclo(text) to authenticated;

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
      and public.fn_llamadas_comercial_en_ciclo(l.comercial_email)
      and not public.fn_llamadas_fase_cierre(l.fase_nombre_pipefy, l.etapa_funnel)
  loop
    if public.fn_llamadas_abrir_nuevo(r.card_id) is not null then
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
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

notify pgrst, 'reload schema';

commit;
