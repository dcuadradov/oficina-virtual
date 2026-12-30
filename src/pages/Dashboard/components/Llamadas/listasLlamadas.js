import { comoLista } from '../../../../utils/fechaSeleccion.js';
import { etiquetaMeses } from '../Informe/informeFiltros.js';

const FILTROS_LISTA_VACIOS = {
  comercial: '',
  dateFilterField: 'created_at',
  selectedDia: null,
  filtroHot: null,
  filtroWhatsApp: null,
  filtroEmdi: null,
  filtroGestionWA: null,
};

export function filtrosListaVacios(comercial = '') {
  return {
    ...FILTROS_LISTA_VACIOS,
    comercial: comercial || '',
    selectedMes: [],
    selectedPeriodo: [],
    etapas: [],
    tags: [],
    fuentes: [],
    paises: [],
    referidos: [],
  };
}

export function comercialDeLista({ puedeVerTodos = false, comercial = '', userEmail = '' } = {}) {
  if (puedeVerTodos) return String(comercial || '').trim();
  return String(userEmail || '').trim();
}

export function leadTieneTelefono(lead) {
  return Boolean(String(lead?.telefono || '').trim());
}

export function leadEnCicloAbierto(ciclo) {
  return Boolean(ciclo?.estado && ciclo.estado !== 'terminado');
}

export function excluirLeadsEnCiclo(leads, idsEnCiclo) {
  const ids = idsEnCiclo instanceof Set ? idsEnCiclo : new Set(idsEnCiclo || []);
  return (leads || []).filter((lead) => !ids.has(lead?.card_id));
}

export function ordenarLeadsLista(leads) {
  return [...(leads || [])].sort((a, b) => {
    const fa = a?.created_at || a?.fecha_entrada || '';
    const fb = b?.created_at || b?.fecha_entrada || '';
    if (fa !== fb) return String(fa).localeCompare(String(fb));
    return String(a?.card_id || '').localeCompare(String(b?.card_id || ''));
  });
}

export function faltaContactarLista(fila) {
  return fila?.estado === 'pendiente' || fila?.estado === 'segundo';
}

export function estadoTrasIntentoLista({
  estado,
  intentos = 0,
  resultado,
  maxIntentos = 2,
} = {}) {
  if (estado === 'llamado' || estado === 'contesto' || estado === 'numero_errado') {
    return { estado, intentos: intentos || 0 };
  }
  const siguientes = (intentos || 0) + 1;
  if (resultado === 'contesto') return { estado: 'contesto', intentos: siguientes };
  if (resultado === 'numero_errado') return { estado: 'numero_errado', intentos: siguientes };
  if (siguientes < maxIntentos) return { estado: 'segundo', intentos: siguientes };
  return { estado: 'llamado', intentos: siguientes };
}

export function aplicarFilaLista(filas, cambio) {
  if (!cambio?.lead_id && !cambio?.leadId) return filas || [];
  const leadId = String(cambio.lead_id || cambio.leadId);
  return (filas || []).map((fila) => {
    if (String(fila.lead_id) !== leadId) return fila;
    return {
      ...fila,
      estado: cambio.estado ?? fila.estado,
      intentos: cambio.intentos ?? fila.intentos,
      comentario_id: cambio.comentario_id ?? cambio.comentarioId ?? fila.comentario_id,
    };
  });
}

export function aplicarCambioLista(filas, cambio, maxIntentos = 2) {
  if (!cambio) return filas || [];
  if (cambio.fila) return aplicarFilaLista(filas, cambio.fila);
  const actual = (filas || []).find((fila) => String(fila.lead_id) === String(cambio.leadId));
  if (!actual) return filas || [];
  const siguiente = estadoTrasIntentoLista({
    estado: actual.estado,
    intentos: actual.intentos,
    resultado: cambio.resultado,
    maxIntentos,
  });
  return aplicarFilaLista(filas, {
    leadId: cambio.leadId,
    comentarioId: cambio.comentarioId,
    ...siguiente,
  });
}

export function filaListaVisible(fila, { busqueda = '', estadoFiltro = 'todos', coincideBusqueda } = {}) {
  const visibleBusqueda = coincideBusqueda
    ? coincideBusqueda({
      nombre: fila?.lead?.nombre,
      telefono: fila?.lead?.telefono,
    }, busqueda)
    : true;
  if (!visibleBusqueda) return false;
  if (estadoFiltro === 'pendientes') return faltaContactarLista(fila);
  if (estadoFiltro === 'no_llamado' || estadoFiltro === 'fuera_de_jornada') return false;
  if (estadoFiltro !== 'todos' && fila?.estado !== estadoFiltro) return false;
  return true;
}

export function listaTerminada(filas) {
  return (filas || []).length > 0 && (filas || []).every((fila) => !faltaContactarLista(fila));
}

export function resumenLista(filas) {
  const total = (filas || []).length;
  const faltan = (filas || []).filter(faltaContactarLista).length;
  const hechos = total - faltan;
  return { total, faltan, hechos };
}

export function puedeCrearLista({ listaActiva } = {}) {
  return !listaActiva;
}

export function colaLeadsVisible(colaVista, listaActiva) {
  if (colaVista === 'lista' && listaActiva) return 'lista';
  return 'regular';
}

export function listaActivaDe(listas, { puedeVerTodos = false, comercial = '', userEmail = '' } = {}) {
  const activas = (listas || []).filter((lista) => lista.estado === 'activa');
  if (puedeVerTodos && comercial) {
    return activas.find((lista) => lista.creado_por === comercial || lista.comercial_email === comercial) || null;
  }
  if (!puedeVerTodos && userEmail) {
    return activas.find((lista) => lista.creado_por === userEmail) || null;
  }
  return activas.find((lista) => lista.creado_por === userEmail) || null;
}

export function duenoListaVista({ puedeVerTodos = false, comercial = '', userEmail = '' } = {}) {
  if (puedeVerTodos && comercial) return comercial;
  return userEmail || '';
}

export function puedeVolverALlamar({ lista, listaActiva } = {}) {
  return Boolean(lista && lista.estado === 'terminada' && !listaActiva);
}

export function puedeCaducarLista({ lista, modoListaActivo = false } = {}) {
  return Boolean(lista && lista.estado === 'activa' && !modoListaActivo);
}

export function filaListaParaModo(fila) {
  return {
    ...fila.lead,
    card_id: fila.lead_id || fila.lead?.card_id,
    nombre: fila.lead?.nombre,
    telefono: fila.lead?.telefono,
    estado: fila.estado,
    contacto: {
      intentos: fila.intentos || 0,
      comentario_id: fila.comentario_id || null,
    },
  };
}

export function etiquetaEstadoLista(estado) {
  if (estado === 'segundo') return 'Falta el segundo intento';
  if (estado === 'llamado') return 'Ya se llamó';
  if (estado === 'contesto') return 'Contestó';
  if (estado === 'numero_errado') return 'Número errado';
  return 'Pendiente';
}

export const NOMBRE_LISTA_MAX = 80;

export function nombreListaLimpio(nombre) {
  return String(nombre || '').trim().replace(/\s+/g, ' ');
}

export function nombreListaValido(nombre) {
  const limpio = nombreListaLimpio(nombre);
  return limpio.length > 0 && limpio.length <= NOMBRE_LISTA_MAX;
}

// Por qué no se puede generar todavía, en el orden del modal. Vacío: ya se puede.
export function motivoNoGenerar({ nombre, comercial, cargando = false, total = 0, hayError = false } = {}) {
  if (!nombreListaValido(nombre)) return 'Debes ponerle un nombre a esta lista';
  if (!comercial) return 'Elige el comercial de la lista';
  if (cargando) return 'Buscando los leads…';
  if (!total) {
    return hayError
      ? 'No se pudieron buscar los leads. Cierra y vuelve a abrir Crear lista'
      : 'Ningún lead cumple estos filtros';
  }
  return '';
}

export function tituloLista(lista) {
  return nombreListaLimpio(lista?.nombre) || 'Lista sin nombre';
}

export function etiquetaUsosLista(pasadaActual) {
  const veces = Number(pasadaActual) > 0 ? Number(pasadaActual) : 1;
  return veces === 1 ? 'Usada 1 vez' : `Usada ${veces} veces`;
}

// También resume listas de antes: un solo mes, periodo o referido como texto, y
// los filtros de categoría y sin seguimiento, que ya no se ofrecen.
export function resumenFiltrosLista(filtros = {}) {
  const partes = [];
  const meses = comoLista(filtros.selectedMes);
  const periodos = comoLista(filtros.selectedPeriodo);
  const referidos = comoLista(filtros.referidos || filtros.referido);
  if (filtros.busqueda) partes.push(`Búsqueda: ${filtros.busqueda}`);
  if (filtros.comercial) partes.push(filtros.comercial);
  if (meses.length) partes.push(etiquetaMeses(meses) || `Mes ${meses.join(', ')}`);
  if (periodos.length) partes.push(`Periodo ${periodos.join(', ')}`);
  if (filtros.selectedDia) {
    const dia = typeof filtros.selectedDia === 'string'
      ? filtros.selectedDia
      : filtros.selectedDia.start;
    if (dia) partes.push(`Día ${dia}`);
  }
  if (filtros.etapas?.length) partes.push(`${filtros.etapas.length} etapa${filtros.etapas.length > 1 ? 's' : ''}`);
  if (filtros.tags?.length) partes.push(`Tags: ${filtros.tags.join(', ')}`);
  if (filtros.fuentes?.length) partes.push(`Fuentes: ${filtros.fuentes.join(', ')}`);
  if (filtros.paises?.length) partes.push(`País: ${filtros.paises.join(', ')}`);
  if (referidos.length) partes.push(`Referido: ${referidos.join(', ')}`);
  if (filtros.categoria) partes.push(`Categoría: ${filtros.categoria}`);
  if (filtros.filtroHot) partes.push('Hot');
  if (filtros.filtroWhatsApp === 'abierta') partes.push('WhatsApp abierto');
  if (filtros.filtroWhatsApp === 'cerrada') partes.push('WhatsApp cerrado');
  if (filtros.filtroEmdi === 'activo') partes.push('Emdi activo');
  if (filtros.filtroEmdi === 'inactivo') partes.push('Emdi inactivo');
  if (filtros.filtroGestionWA === 'respond') partes.push('Gestión WA Respond');
  if (filtros.filtroGestionWA === 'personal') partes.push('WA Business del comercial');
  if (filtros.soloSinSeguimiento) partes.push('Sin seguimiento');
  return partes.length ? partes.join(' · ') : 'Leads de este comercial con teléfono fuera del ciclo';
}
