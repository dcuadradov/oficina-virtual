-- Cupo de seguimiento regular: 17 por comercial, no 17 de toda la oficina.
-- Cada madrugada, por comercial: primero los del Día 0 anterior, después
-- Gestionando hasta completar el cupo. Los nuevos de hoy no gastan cupo.
--
-- Pegar después de 2026-12-28_ciclo_llamadas_refactor.sql.
-- Idempotente. Staging primero; producción cuando se publique.

begin;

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

notify pgrst, 'reload schema';

commit;
