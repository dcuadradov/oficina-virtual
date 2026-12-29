import { aplicarBusquedaAQuery } from '../../busquedaLeads';
import { parseInformeDates } from '../Informe/informeFiltros';
import {
  aplicarPlanFechaAQuery,
  fusionarLeadsPorCardId,
} from '../../matriculaHistorial';
import { recolectarFilasLeads, resolverFechaGestion } from '../../fetchMatriculaHistorial';
import { excluirLeadsEnCiclo, leadTieneTelefono, ordenarLeadsLista } from './listasLlamadas';

const FASES_EMDI = ['340832804', '339756097', '341769991'];
const PAGINA = 1000;

async function idsPorCategoria(supabase, categoria) {
  if (!categoria) return null;
  const { data, error } = await supabase
    .from('comentarios')
    .select('lead_id')
    .eq('categoria', categoria);
  if (error) throw error;
  return [...new Set((data || []).map((fila) => fila.lead_id).filter(Boolean))];
}

async function idsEnCicloAbierto(supabase) {
  const ids = new Set();
  let from = 0;
  while (true) {
    const { data, error } = await supabase
      .from('llamadas_ciclo')
      .select('lead_id')
      .neq('estado', 'terminado')
      .range(from, from + PAGINA - 1);
    if (error) throw error;
    const batch = data || [];
    batch.forEach((fila) => {
      if (fila.lead_id) ids.add(fila.lead_id);
    });
    if (batch.length < PAGINA) break;
    from += PAGINA;
  }
  return ids;
}

async function idsConSeguimiento(supabase) {
  const ids = new Set();
  let from = 0;
  while (true) {
    const { data, error } = await supabase
      .from('comentarios')
      .select('lead_id')
      .range(from, from + PAGINA - 1);
    if (error) throw error;
    const batch = data || [];
    batch.forEach((fila) => {
      if (fila.lead_id) ids.add(fila.lead_id);
    });
    if (batch.length < PAGINA) break;
    from += PAGINA;
  }
  return ids;
}

export async function buscarLeadsParaLista(supabase, {
  filtros,
  userEmail,
  puedeVerTodos = false,
  monthConfigs = {},
} = {}) {
  const comercial = filtros?.comercial || '';
  const { fechaInicio, fechaFin, rangos } = parseInformeDates({
    selectedDia: filtros?.selectedDia || null,
    selectedPeriodo: filtros?.selectedPeriodo || null,
    selectedMes: filtros?.selectedMes || null,
    monthConfigs,
  });

  let cardIdsCategoria = null;
  if (filtros?.categoria) {
    cardIdsCategoria = await idsPorCategoria(supabase, filtros.categoria);
    if (!cardIdsCategoria.length) return [];
  }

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

    if (puedeVerTodos && comercial) q = q.eq('comercial_email', comercial);
    else if (!puedeVerTodos && userEmail) q = q.eq('comercial_email', userEmail);

    q = aplicarPlanFechaAQuery(q, plan, { matriculaIds, rama });
    if (filtros?.etapas?.length) q = q.in('etapa_funnel', filtros.etapas);
    q = aplicarBusquedaAQuery(q, filtros?.busqueda);
    if (cardIdsCategoria) q = q.in('card_id', cardIdsCategoria);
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

    return q;
  };

  const { rows } = await recolectarFilasLeads(
    buildQuery,
    plan,
    matriculaIds,
    '*',
  );

  let leads = fusionarLeadsPorCardId(rows).filter(leadTieneTelefono);

  if (leads.length > 0) {
    const enCiclo = await idsEnCicloAbierto(supabase);
    leads = excluirLeadsEnCiclo(leads, enCiclo);
  }

  if (filtros?.soloSinSeguimiento && leads.length > 0) {
    const conSeg = await idsConSeguimiento(supabase);
    leads = leads.filter((lead) => !conSeg.has(lead.card_id));
  }

  return ordenarLeadsLista(leads);
}

export async function cargarCatalogosLista(supabase) {
  const [
    { data: categorias },
    { data: tags },
    { data: fuentes },
    { data: paises },
    { data: referidos },
  ] = await Promise.all([
    supabase.from('config_categorias').select('*').eq('modulo', 'comercial').eq('estado', true).order('posicion', { ascending: true }),
    supabase.from('leads').select('label').not('label', 'is', null).neq('label', ''),
    supabase.from('leads').select('fuente_dato').not('fuente_dato', 'is', null).neq('fuente_dato', ''),
    supabase.from('leads').select('pais').not('pais', 'is', null).neq('pais', ''),
    supabase.from('leads').select('referido_por').not('referido_por', 'is', null).neq('referido_por', ''),
  ]);

  const unicos = (filas, campo) => [...new Set((filas || []).map((fila) => fila[campo]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));

  return {
    categorias: categorias || [],
    tags: unicos(tags, 'label'),
    fuentes: unicos(fuentes, 'fuente_dato'),
    paises: unicos(paises, 'pais'),
    referidos: unicos(referidos, 'referido_por'),
  };
}
