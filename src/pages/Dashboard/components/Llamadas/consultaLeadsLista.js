import { aplicarBusquedaAQuery } from '../../busquedaLeads';
import { parseInformeDates } from '../Informe/informeFiltros';
import {
  aplicarPlanFechaAQuery,
  fusionarLeadsPorCardId,
} from '../../matriculaHistorial';
import { recolectarFilasLeads, resolverFechaGestion } from '../../fetchMatriculaHistorial';
import { excluirLeadsEnCiclo, leadTieneTelefono, ordenarLeadsLista } from './listasLlamadas';
import {
  crearMemoriaLista,
  idsEnCicloAbierto,
  idsPorCategoria,
  leadsSinSeguimiento,
  leerTodo,
} from './lecturasLista';

const FASES_EMDI = ['340832804', '339756097', '341769991'];
// Lo único que usan el conteo y la lista: el id, el teléfono y el orden.
const COLUMNAS_LEAD = 'card_id, telefono, created_at';

export async function buscarLeadsParaLista(supabase, {
  filtros,
  userEmail,
  puedeVerTodos = false,
  monthConfigs = {},
  memoria = crearMemoriaLista(),
  signal,
} = {}) {
  const comercial = puedeVerTodos ? (filtros?.comercial || '') : (userEmail || '');
  if (!comercial) return [];
  const { fechaInicio, fechaFin, rangos } = parseInformeDates({
    selectedDia: filtros?.selectedDia || null,
    selectedPeriodo: filtros?.selectedPeriodo || null,
    selectedMes: filtros?.selectedMes || null,
    monthConfigs,
  });

  // El ciclo y la categoría no dependen de los leads: se piden a la vez.
  const lecturaCiclo = idsEnCicloAbierto(supabase, memoria);
  const lecturaCategoria = filtros?.categoria
    ? idsPorCategoria(supabase, filtros.categoria, memoria)
    : null;

  const { plan, matriculaIds } = await resolverFechaGestion(supabase, {
    dateFilterField: filtros?.dateFilterField || 'created_at',
    fechaInicio,
    fechaFin,
    rangos,
    activeEtapas: filtros?.etapas || [],
  });

  const buildQuery = (selectCols, rama = 'unica') => {
    let q = supabase
      .from('leads')
      .select(selectCols)
      .or('etapa_funnel.neq.No mostrar,etapa_funnel.is.null');

    q = q.eq('comercial_email', comercial);

    q = aplicarPlanFechaAQuery(q, plan, { matriculaIds, rama });
    if (filtros?.etapas?.length) q = q.in('etapa_funnel', filtros.etapas);
    q = aplicarBusquedaAQuery(q, filtros?.busqueda);
    if (filtros?.tags?.length) q = q.in('label', filtros.tags);
    if (filtros?.fuentes?.length) q = q.in('fuente_dato', filtros.fuentes);
    if (filtros?.paises?.length) q = q.in('pais', filtros.paises);
    if (filtros?.referido) q = q.eq('referido_por', filtros.referido);

    if (filtros?.filtroWhatsApp === 'abierta') {
      const hace24Horas = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      q = q.not('timestamp_ultimo_mensaje_whatsapp', 'is', null)
        .gte('timestamp_ultimo_mensaje_whatsapp', hace24Horas);
    } else if (filtros?.filtroWhatsApp === 'cerrada') {
      const hace24Horas = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      q = q.or(`timestamp_ultimo_mensaje_whatsapp.is.null,timestamp_ultimo_mensaje_whatsapp.lt.${hace24Horas}`);
    }

    if (filtros?.filtroHot) q = q.eq('is_hot', true);

    if (filtros?.filtroEmdi === 'activo') {
      q = q.in('fase_id_pipefy', FASES_EMDI).gte('fecha_recordatorio_automatico', new Date().toISOString());
    } else if (filtros?.filtroEmdi === 'inactivo') {
      q = q.in('fase_id_pipefy', FASES_EMDI).or(`fecha_recordatorio_automatico.is.null,fecha_recordatorio_automatico.lt.${new Date().toISOString()}`);
    }

    if (filtros?.filtroGestionWA === 'respond') {
      q = q.or('gestion_whatsapp_personal.is.null,gestion_whatsapp_personal.eq.false');
    } else if (filtros?.filtroGestionWA === 'personal') {
      q = q.eq('gestion_whatsapp_personal', true);
    }

    return q.order('card_id').abortSignal(signal);
  };

  const [{ rows }, enCiclo, conCategoria] = await Promise.all([
    recolectarFilasLeads(buildQuery, plan, matriculaIds, COLUMNAS_LEAD, {
      cancelled: () => Boolean(signal?.aborted),
    }),
    lecturaCiclo,
    lecturaCategoria,
  ]);
  if (signal?.aborted) return [];

  let leads = excluirLeadsEnCiclo(fusionarLeadsPorCardId(rows).filter(leadTieneTelefono), enCiclo);
  if (conCategoria) leads = leads.filter((lead) => conCategoria.has(lead.card_id));
  if (filtros?.soloSinSeguimiento) {
    leads = await leadsSinSeguimiento(supabase, leads, { memoria, signal });
  }

  return ordenarLeadsLista(leads);
}

export async function cargarCatalogosLista(supabase) {
  const [{ data: categorias }, filas] = await Promise.all([
    supabase.from('config_categorias').select('*').eq('modulo', 'comercial').eq('estado', true).order('posicion', { ascending: true }),
    // Pocas a la vez, para no quitarle turno al conteo de leads.
    leerTodo((opciones) => supabase
      .from('leads')
      .select('label, fuente_dato, pais, referido_por', opciones)
      .order('card_id'), { enParalelo: 3 }).catch(() => []),
  ]);

  const unicos = (campo) => [...new Set(filas.map((fila) => fila[campo]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));

  return {
    categorias: categorias || [],
    tags: unicos('label'),
    fuentes: unicos('fuente_dato'),
    paises: unicos('pais'),
    referidos: unicos('referido_por'),
  };
}
