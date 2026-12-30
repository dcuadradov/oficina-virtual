import { supabase } from '../../../../supabaseClient';
import { armarFilasCola, faltaContactar } from './colasLlamadas';
import { partesBogota, ventanaPorMinutos } from './llamadasVentanas';

export async function asegurarNuevosHoy() {
  const { error } = await supabase.rpc('fn_llamadas_asegurar_nuevos_hoy');
  if (error) throw error;
}

export async function cargarNuevosPendientes({
  comercial = '',
  puedeVerTodos = false,
  userEmail = '',
  zona,
  finJornadaMin,
} = {}) {
  const ahora = partesBogota();
  const ventana = ventanaPorMinutos(ahora.minutos);
  let ciclosQuery = supabase
    .from('llamadas_ciclo')
    .select('*')
    .eq('estado', 'nuevo')
    .eq('fecha_llegada', ahora.fecha);
  const comercialCola = comercial || (!puedeVerTodos && userEmail ? userEmail : '');
  if (comercialCola) ciclosQuery = ciclosQuery.eq('comercial_email', comercialCola);

  const { data: ciclos, error } = await ciclosQuery;
  if (error) throw error;
  const ids = (ciclos || []).map((fila) => fila.lead_id);
  if (ids.length === 0) return [];

  const [{ data: leads }, { data: contactos }] = await Promise.all([
    supabase.from('leads').select('*').in('card_id', ids),
    supabase.from('llamadas_contacto').select('*').in('lead_id', ids).eq('fecha', ahora.fecha),
  ]);

  return armarFilasCola({
    leads: leads || [],
    ciclos: ciclos || [],
    contactos: contactos || [],
    fecha: ahora.fecha,
    ventanaId: ventana.id,
    comercial: comercialCola,
    ventanaCerrada: false,
    zona,
    finJornadaMin,
  }).filter((fila) => fila.esNuevo && faltaContactar(fila));
}
