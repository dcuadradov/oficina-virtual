import { partesZona } from './llamadasVentanas.js';

export const MINUTO_FIN_JORNADA = 20 * 60;

export function etiquetaEstadoFila(estadoOContacto, estados = {}) {
  const estado = typeof estadoOContacto === 'string'
    ? estadoOContacto
    : estadoOContacto?.estado;
  if (!estado) return estados.pendiente || 'Pendiente';
  if (estado === 'segundo') return estados.segundo || 'Falta el segundo intento';
  return estados[estado] || estado;
}

export function minutosLlegada(llegadaAt, zona) {
  if (!llegadaAt) return null;
  const fecha = new Date(llegadaAt);
  if (Number.isNaN(fecha.getTime())) return null;
  return partesZona(fecha, zona).minutos;
}

export function esFueraDeJornada({ ciclo, contacto, zona, finJornadaMin = MINUTO_FIN_JORNADA } = {}) {
  if (!contacto?.es_llegada) return false;
  if (Number(contacto.intentos || 0) > 0) return false;
  const minutos = minutosLlegada(ciclo?.llegada_at, zona);
  return minutos != null && minutos >= finJornadaMin;
}

export function estadoSiVentanaCerrada(estado, ventanaCerrada, extra = {}) {
  if (!ventanaCerrada || (estado !== 'pendiente' && estado !== 'segundo')) return estado;
  if (esFueraDeJornada(extra)) return 'fuera_de_jornada';
  return 'no_llamado';
}

export function faltaContactar(fila) {
  return fila.estado === 'pendiente' || fila.estado === 'segundo';
}

export function coincideBusqueda(fila, texto) {
  const q = String(texto || '').trim().toLowerCase();
  if (!q) return true;
  const digitos = q.replace(/\D/g, '');
  const telefono = String(fila.telefono || '').replace(/\D/g, '');
  const pareceTelefono = digitos.length >= 3 && !/[a-záéíóúñ]/i.test(q);
  return String(fila.nombre || '').toLowerCase().includes(q)
    || (pareceTelefono && telefono.includes(digitos));
}

export function filaVisible(fila, { busqueda, estadoFiltro }) {
  if (!coincideBusqueda(fila, busqueda)) return false;
  if (estadoFiltro === 'pendientes') return faltaContactar(fila);
  if (estadoFiltro !== 'todos' && fila.estado !== estadoFiltro) return false;
  return true;
}

export function contactoDeVentana(contactos, { leadId, fecha, ventanaId, esLlegada }) {
  return (contactos || []).find((item) => (
    item.lead_id === leadId
    && item.fecha === fecha
    && item.ventana_id === ventanaId
    && Boolean(item.es_llegada) === Boolean(esLlegada)
  )) || null;
}

export function armarFilasCola({
  leads,
  ciclos,
  contactos,
  fecha,
  ventanaId,
  comercial,
  ventanaCerrada = false,
  zona,
  finJornadaMin = MINUTO_FIN_JORNADA,
}) {
  const porLead = Object.fromEntries((leads || []).map((lead) => [lead.card_id, lead]));

  return (ciclos || [])
    .filter((ciclo) => {
      if (comercial && ciclo.comercial_email !== comercial) return false;
      if (ciclo.estado === 'nuevo') return ciclo.fecha_llegada === fecha;
      return ciclo.estado === 'en_seguimiento';
    })
    .map((ciclo) => {
      const lead = porLead[ciclo.lead_id];
      const esNuevo = ciclo.estado === 'nuevo';
      const contacto = contactoDeVentana(contactos, {
        leadId: ciclo.lead_id,
        fecha,
        ventanaId,
        esLlegada: esNuevo,
      });
      if (!lead || !contacto) return null;
      return {
        card_id: lead.card_id,
        nombre: lead.nombre || 'Sin nombre',
        telefono: lead.telefono || '',
        comercial_email: lead.comercial_email || ciclo.comercial_email || '',
        estado: estadoSiVentanaCerrada(contacto.estado, ventanaCerrada, {
          ciclo,
          contacto,
          zona,
          finJornadaMin,
        }),
        contacto,
        ciclo,
        lead,
        esNuevo,
      };
    })
    .filter(Boolean)
    .sort((a, b) => {
      if (a.esNuevo !== b.esNuevo) return a.esNuevo ? -1 : 1;
      if (a.esNuevo) {
        return String(a.ciclo.llegada_at || '').localeCompare(String(b.ciclo.llegada_at || ''));
      }
      const dia = (a.ciclo.dia_actual || 0) - (b.ciclo.dia_actual || 0);
      if (dia !== 0) return dia;
      return String(a.ciclo.fecha_entrada || '').localeCompare(String(b.ciclo.fecha_entrada || ''));
    });
}

export function historialDesdeContactos(contactos) {
  const grupos = [];
  const llegada = (contactos || []).filter((item) => item.es_llegada);
  if (llegada.length > 0) {
    grupos.push({
      clave: 'llegada',
      etiqueta: 'Día 0',
      fecha: llegada[0].fecha,
      contactos: llegada.sort((a, b) => a.orden - b.orden),
    });
  }

  const dias = [...new Set((contactos || []).filter((item) => !item.es_llegada).map((item) => item.dia))]
    .sort((a, b) => a - b);

  dias.forEach((dia) => {
    const delDia = contactos.filter((item) => !item.es_llegada && item.dia === dia)
      .sort((a, b) => a.orden - b.orden);
    grupos.push({
      clave: `dia-${dia}`,
      etiqueta: `Día ${dia}`,
      fecha: delDia[0]?.fecha,
      contactos: delDia,
    });
  });

  return grupos;
}
