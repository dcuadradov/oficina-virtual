import { filaListaParaModo } from './listasLlamadas';

function faltaTabla(error) {
  const texto = `${error?.message || ''} ${error?.code || ''} ${error?.details || ''}`;
  return /llamadas_lista|schema cache|does not exist|42P01|p_nombre|column .*nombre/i.test(texto);
}

export function mensajeErrorLista(error) {
  if (faltaTabla(error)) {
    return 'Falta pegar en la base el SQL de listas personalizadas.';
  }
  return error?.message || 'No se pudo completar la acción de la lista.';
}

export async function cargarListas(supabase, { userEmail, puedeVerTodos = false, comercial = '' } = {}) {
  let query = supabase
    .from('llamadas_lista')
    .select('*')
    .order('created_at', { ascending: false });

  if (!puedeVerTodos && userEmail) query = query.eq('creado_por', userEmail);
  else if (puedeVerTodos && comercial) query = query.eq('comercial_email', comercial);

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function cargarFilaListaLead(supabase, lista, leadId) {
  if (!lista?.id || !leadId) return null;
  const { data: pasada, error: errorPasada } = await supabase
    .from('llamadas_lista_pasada')
    .select('id')
    .eq('lista_id', lista.id)
    .eq('numero', lista.pasada_actual)
    .maybeSingle();
  if (errorPasada) throw errorPasada;
  if (!pasada?.id) return null;

  const { data, error } = await supabase
    .from('llamadas_lista_lead')
    .select('*')
    .eq('pasada_id', pasada.id)
    .eq('lead_id', leadId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function cargarLeadsDeLista(supabase, lista) {
  if (!lista?.id) return [];
  const { data: pasadas, error: errorPasada } = await supabase
    .from('llamadas_lista_pasada')
    .select('*')
    .eq('lista_id', lista.id)
    .eq('numero', lista.pasada_actual)
    .maybeSingle();
  if (errorPasada) throw errorPasada;
  if (!pasadas?.id) return [];

  const { data: filas, error } = await supabase
    .from('llamadas_lista_lead')
    .select('*')
    .eq('pasada_id', pasadas.id)
    .order('orden', { ascending: true });
  if (error) throw error;

  const ids = (filas || []).map((fila) => fila.lead_id);
  if (ids.length === 0) return [];

  const { data: leads, error: errorLeads } = await supabase
    .from('leads')
    .select('*')
    .in('card_id', ids);
  if (errorLeads) throw errorLeads;

  const porId = Object.fromEntries((leads || []).map((lead) => [lead.card_id, lead]));
  return (filas || []).map((fila) => ({
    ...fila,
    lead: porId[fila.lead_id] || { card_id: fila.lead_id },
  }));
}

export async function generarLista(supabase, { comercialEmail, filtros, leadIds, nombre }) {
  const { data, error } = await supabase.rpc('fn_llamadas_lista_generar', {
    p_comercial_email: comercialEmail || '',
    p_filtros: filtros || {},
    p_lead_ids: leadIds,
    p_nombre: nombre || '',
  });
  if (error) throw error;
  return data;
}

export async function reactivarLista(supabase, listaId) {
  const { data, error } = await supabase.rpc('fn_llamadas_lista_reactivar', {
    p_lista_id: listaId,
  });
  if (error) throw error;
  return data;
}

export async function caducarLista(supabase, listaId) {
  const { data, error } = await supabase.rpc('fn_llamadas_lista_caducar', {
    p_lista_id: listaId,
  });
  if (error) throw error;
  return data;
}

export function colaDeLista(filas) {
  return (filas || [])
    .filter((fila) => fila.estado === 'pendiente' || fila.estado === 'segundo')
    .map(filaListaParaModo)
    .filter((fila) => fila.telefono);
}
