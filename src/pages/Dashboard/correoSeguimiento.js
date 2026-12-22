import { formatEmail, joinForClipboard } from './copyContacts.js';

export const SIGLA_CORREO = 'CE.';
export const PREFIJO_CORREO = 'Se envió correo con el asunto ';

export function claveAsunto(asunto) {
  return String(asunto || '').trim().toLowerCase();
}

export function textoCorreoEnviado(asunto) {
  const limpio = String(asunto || '').trim();
  if (!limpio) return '';
  return `${PREFIJO_CORREO}"${limpio}"`;
}

export function textoCorreoVisible(texto) {
  const cuerpo = String(texto || '').trim();
  const coincidencia = cuerpo.match(/^Se envió correo con (?:el )?asunto\s+(.+)$/i);
  if (!coincidencia) return cuerpo;
  let asunto = coincidencia[1].trim();
  if (
    (asunto.startsWith('"') && asunto.endsWith('"'))
    || (asunto.startsWith("'") && asunto.endsWith("'"))
  ) {
    asunto = asunto.slice(1, -1).trim();
  }
  return textoCorreoEnviado(asunto) || cuerpo;
}

export function asuntoCorreoParaGuardar(correo, asunto) {
  if (!correo) return null;
  const limpio = String(asunto || '').trim();
  return limpio || null;
}

export function asuntosUnicos(asuntos) {
  const vistos = new Set();
  const unicos = [];
  for (const asunto of asuntos || []) {
    const limpio = String(asunto || '').trim();
    const clave = claveAsunto(limpio);
    if (!clave || vistos.has(clave)) continue;
    vistos.add(clave);
    unicos.push(limpio);
  }
  return unicos;
}

export function leadsQueYaRecibieron(comentarios, asunto) {
  const clave = claveAsunto(asunto);
  const ids = new Set();
  if (!clave) return ids;
  for (const comentario of comentarios || []) {
    if (String(comentario?.correo || '').toUpperCase() !== SIGLA_CORREO) continue;
    if (claveAsunto(comentario.asunto_correo) !== clave) continue;
    if (comentario.lead_id) ids.add(comentario.lead_id);
  }
  return ids;
}

export function partirLeadsPorAsunto(leads, idsYa) {
  const ya = idsYa instanceof Set ? idsYa : new Set(idsYa || []);
  const pendientes = [];
  const repetidos = [];
  for (const lead of leads || []) {
    if (!lead?.card_id || !formatEmail(lead.email)) continue;
    if (ya.has(lead.card_id)) repetidos.push(lead);
    else pendientes.push(lead);
  }
  return { pendientes, repetidos };
}

export function emailsDeLeads(leads) {
  const emails = [];
  const vistos = new Set();
  for (const lead of leads || []) {
    const email = formatEmail(lead?.email);
    if (!email) continue;
    const clave = email.toLowerCase();
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    emails.push(email);
  }
  return emails;
}

export function correosParaPortapapeles(leads) {
  return joinForClipboard(emailsDeLeads(leads));
}

export function textoAvisoCorreoExistente({
  totalFiltrados,
  leadsConCorreo,
  repetidos,
  pendientes,
  correosPendientes,
}) {
  const nTotal = Number(totalFiltrados) || 0;
  const nCorreo = Number(leadsConCorreo) || 0;
  const nRep = Number(repetidos) || 0;
  const nPend = Number(pendientes) || 0;
  const nMail = Number(correosPendientes) || 0;
  const filtro = nTotal === 1
    ? 'Tu búsqueda filtró 1 lead'
    : `Tu búsqueda filtró ${nTotal} leads`;
  const conCorreo = nTotal === nCorreo
    ? ''
    : (nCorreo === 1 ? '. 1 tiene correo' : `. ${nCorreo} tienen correo`);
  const ya = nRep === 1
    ? 'hay 1 al que ya le enviaste este correo'
    : `hay ${nRep} a los que ya les enviaste este correo`;
  if (nPend === 0) {
    return `${filtro}${conCorreo}, pero ${ya}. Todos los leads con correo de este filtro ya lo recibieron.`;
  }
  const excluir = nRep === 1 ? 'lo vamos a excluir' : 'los vamos a excluir';
  const seguimiento = nPend === 1
    ? 'se creará el seguimiento en 1 lead'
    : `se creará el seguimiento en ${nPend} leads`;
  const copia = nMail === nPend
    ? (nPend === 1 ? 'se copiará el correo' : 'se copiarán los correos')
    : (nMail === 1
      ? 'se copiará 1 correo único'
      : `se copiarán ${nMail} correos únicos`);
  const reenvio = nRep === 1 ? 'no se lo envíes nuevamente' : 'no se los envíes nuevamente';
  return `${filtro}${conCorreo}, pero ${ya}. Entonces, al seleccionar "Generar seguimiento", ${excluir} para que ${reenvio}. Es decir que ${copia} y ${seguimiento}.`;
}

export function comentariosDeCorreo(leads, asunto, autorEmail) {
  const texto = textoCorreoEnviado(asunto);
  const asuntoCorreo = asuntoCorreoParaGuardar(SIGLA_CORREO, asunto);
  if (!texto || !asuntoCorreo) return [];
  return (leads || []).map((lead) => ({
    lead_id: lead.card_id,
    texto,
    autor_email: autorEmail || 'unknown',
    origen: 'Seguimiento',
    fase: lead.fase || null,
    etapa_funnel: lead.etapa_funnel || null,
    categoria: 'Otro',
    llamada: null,
    mensaje: null,
    correo: SIGLA_CORREO,
    asunto_correo: asuntoCorreo,
  }));
}
