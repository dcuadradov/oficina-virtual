-- El ciclo de llamadas salta solo los días fuera de llamadas_config.dias_llamada.
-- Por defecto eso es el domingo. Los festivos quedan como día de llamada.
-- Idempotente. Ejecutar a mano en staging; producción cuando se publique.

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
