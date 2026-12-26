export function etiquetaEstadoFila(estadoOContacto, estados = {}) {
  const estado = typeof estadoOContacto === 'string'
    ? estadoOContacto
    : estadoOContacto?.estado;
  if (!estado) return estados.pendiente || 'Pendiente';
  if (estado === 'segundo') return estados.segundo || 'Falta el segundo intento';
  return estados[estado] || estado;
}

export function estadoSiVentanaCerrada(estado, ventanaCerrada) {
  if (ventanaCerrada && (estado === 'pendiente' || estado === 'segundo')) return 'no_llamado';
  return estado;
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

export function filaVisible(fila, { cola, busqueda, estadoFiltro }) {
  if (fila.cola !== cola) return false;
  if (!coincideBusqueda(fila, busqueda)) return false;
  if (estadoFiltro === 'pendientes') return faltaContactar(fila);
  if (estadoFiltro !== 'todos' && fila.estado !== estadoFiltro) return false;
  return true;
}

export function contactoDeVentana(contactos, { leadId, fecha, ventanaId, cola }) {
  return (contactos || []).find((item) => (
    item.lead_id === leadId
    && item.fecha === fecha
    && item.ventana_id === ventanaId
    && (cola === 'nuevos' ? item.es_llegada : !item.es_llegada)
  )) || null;
}

export function armarFilasCola({
  leads,
  ciclos,
  contactos,
  nuevosDia,
  cola,
  fecha,
  ventanaId,
  comercial,
  ventanaCerrada = false,
}) {
  const porLead = Object.fromEntries((leads || []).map((lead) => [lead.card_id, lead]));
  const nuevoPorLead = Object.fromEntries((nuevosDia || []).map((fila) => [fila.lead_id, fila]));

  return (ciclos || [])
    .filter((ciclo) => {
      if (comercial && ciclo.comercial_email !== comercial) return false;
      if (cola === 'nuevos') {
        const nuevo = nuevoPorLead[ciclo.lead_id];
        return ciclo.estado === 'nuevo'
          && ciclo.fecha_llegada === fecha
          && nuevo
          && !nuevo.ya_intentado;
      }
      return ciclo.estado === 'en_seguimiento';
    })
    .map((ciclo) => {
      const lead = porLead[ciclo.lead_id];
      const contacto = contactoDeVentana(contactos, {
        leadId: ciclo.lead_id,
        fecha,
        ventanaId,
        cola,
      });
      if (!lead || !contacto) return null;
      return {
        card_id: lead.card_id,
        nombre: lead.nombre || 'Sin nombre',
        telefono: lead.telefono || '',
        comercial_email: lead.comercial_email || ciclo.comercial_email || '',
        cola,
        estado: estadoSiVentanaCerrada(contacto.estado, ventanaCerrada),
        contacto,
        ciclo,
        lead,
        esNuevo: cola === 'nuevos',
      };
    })
    .filter(Boolean)
    .sort((a, b) => {
      if (cola === 'nuevos') {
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
      etiqueta: 'Llegada',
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
