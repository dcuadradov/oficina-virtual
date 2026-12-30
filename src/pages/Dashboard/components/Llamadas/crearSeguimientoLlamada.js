import { supabase } from '../../../../supabaseClient';
import { camposCanal } from '../../canalSiglas';
import { textoDeResultado } from '../../telnyx/resultadoLlamada';

const WEBHOOK = 'https://api.mdenglish.us/webhook/crear_seguimiento_portal_a_respond';

function autor() {
  return {
    email: localStorage.getItem('user_email') || 'unknown',
    nombre: localStorage.getItem('user_name') || 'Usuario',
  };
}

async function avisarRespond(comentario, lead) {
  const quien = autor();
  try {
    await fetch(WEBHOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: comentario.id,
        lead_id: comentario.lead_id,
        texto: comentario.texto,
        autor_email: quien.email,
        autor_nombre: quien.nombre,
        origen: 'Seguimiento',
        fase: lead?.fase_nombre_pipefy || null,
        etapa_funnel: lead?.etapa_funnel || null,
        categoria: comentario.categoria,
        llamada: comentario.llamada,
        mensaje: comentario.mensaje,
        correo: comentario.correo,
        created_at: comentario.created_at,
        lead_nombre: lead?.nombre,
        lead_telefono: lead?.telefono,
        respond_io_url: lead?.respond_io_url || null,
      }),
    });
  } catch (error) {
    console.error('Error enviando webhook seguimiento:', error);
  }
}

export const ORIGEN_LISTA_LLAMADAS = 'Lista llamadas';

export async function crearSeguimientoLlamada({
  lead,
  sigla,
  resultado,
  comentarioIdPrevio = null,
  unificarComentario = false,
  origen = 'Seguimiento',
}) {
  if (!lead?.card_id) throw new Error('Falta el lead');
  const quien = autor();
  const detalle = textoDeResultado(resultado);
  const payload = {
    lead_id: lead.card_id,
    texto: detalle || null,
    autor_email: quien.email,
    origen: origen || 'Seguimiento',
    fase: lead.fase_nombre_pipefy || null,
    etapa_funnel: lead.etapa_funnel || null,
    categoria: sigla === 'LNE.' ? 'Número errado' : 'No contestó',
    ...camposCanal(sigla, null, null),
  };

  if (unificarComentario && comentarioIdPrevio) {
    const { data, error } = await supabase
      .from('comentarios')
      .update({
        created_at: new Date().toISOString(),
        texto: payload.texto,
        categoria: payload.categoria,
        llamada: payload.llamada,
        origen: payload.origen,
      })
      .eq('id', comentarioIdPrevio)
      .select()
      .maybeSingle();
    if (error) throw error;
    if (data) {
      avisarRespond(data, lead);
      return data;
    }
  }

  const { data, error } = await supabase
    .from('comentarios')
    .insert([payload])
    .select()
    .single();
  if (error) throw error;
  avisarRespond(data, lead);
  return data;
}
