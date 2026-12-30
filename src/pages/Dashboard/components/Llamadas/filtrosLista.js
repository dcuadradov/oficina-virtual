import { ETAPA_MATRICULA } from '../../matriculaHistorial.js';
import { opcionesCampo, valorFacetado } from '../Informe/informeFiltros.js';

// Filtros de Crear lista sobre los leads que ya están en memoria.

const DIA_MS = 24 * 60 * 60 * 1000;
const FASES_EMDI = new Set(['340832804', '339756097', '341769991']);

const COLUMNA_DE_MENU = {
  etapas: 'etapa_funnel',
  tags: 'label',
  fuentes: 'fuente_dato',
  paises: 'pais',
  referidos: 'referido_por',
};
const MENUS = Object.keys(COLUMNA_DE_MENU);

const whatsAppAbierto = (lead, ahora) => lead.instantes.whatsapp >= ahora - DIA_MS;
const enEmdi = (lead) => FASES_EMDI.has(String(lead.fase_id_pipefy));
const emdiActivo = (lead, ahora) => lead.instantes.recordatorio >= ahora;

export const BOTONES_LISTA = [
  { campo: 'filtroHot', valor: true, texto: 'Hot', cumple: (lead) => lead.is_hot === true },
  { campo: 'filtroWhatsApp', valor: 'abierta', texto: 'WhatsApp abierto', cumple: whatsAppAbierto },
  { campo: 'filtroWhatsApp', valor: 'cerrada', texto: 'WhatsApp cerrado', cumple: (lead, ahora) => !whatsAppAbierto(lead, ahora) },
  { campo: 'filtroEmdi', valor: 'activo', texto: 'Emdi activo', cumple: (lead, ahora) => enEmdi(lead) && emdiActivo(lead, ahora) },
  { campo: 'filtroEmdi', valor: 'inactivo', texto: 'Emdi inactivo', cumple: (lead, ahora) => enEmdi(lead) && !emdiActivo(lead, ahora) },
  { campo: 'filtroGestionWA', valor: 'respond', texto: 'Gestión WA Respond', cumple: (lead) => !lead.gestion_whatsapp_personal },
  { campo: 'filtroGestionWA', valor: 'personal', texto: 'WA Business', cumple: (lead) => lead.gestion_whatsapp_personal === true },
];

// Safari no lee "2026-08-01 05:00:00+00", y una fecha sin zona es UTC.
export function aInstante(valor) {
  if (!valor) return NaN;
  let texto = String(valor).trim().replace(' ', 'T');
  if (texto.includes('T')) {
    if (/[+-]\d{2}$/.test(texto)) texto += ':00';
    else if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(texto)) texto += 'Z';
  }
  return Date.parse(texto);
}

// Las fechas se leen una vez al cargar, no en cada cambio de filtro.
export function prepararLead(lead) {
  return {
    ...lead,
    instantes: {
      creado: aInstante(lead.created_at),
      actualizado: aInstante(lead.updated_at),
      whatsapp: aInstante(lead.timestamp_ultimo_mensaje_whatsapp),
      recordatorio: aInstante(lead.fecha_recordatorio_automatico),
    },
  };
}

const limites = (rangos) => rangos.map((rango) => [aInstante(rango.fechaInicio), aInstante(rango.fechaFin)]);
const dentro = (instante, tramos) => tramos.some(([inicio, fin]) => instante >= inicio && instante <= fin);

function criterioFecha(filtros, rangos, idsMatricula) {
  if (!rangos.length) return null;
  const tramos = limites(rangos);
  if (filtros.dateFilterField !== 'updated_at') return (lead) => dentro(lead.instantes.creado, tramos);
  // Como en Gestión: la matrícula cuenta el día que entró a esa etapa, no su última actualización.
  return (lead) => (lead.etapa_funnel === ETAPA_MATRICULA
    ? idsMatricula.has(lead.card_id)
    : Boolean(lead.etapa_funnel) && dentro(lead.instantes.actualizado, tramos));
}

function criteriosActivos(filtros, { rangos, idsMatricula, ahora }) {
  const criterios = [
    ['fecha', criterioFecha(filtros, rangos, idsMatricula)],
  ];
  for (const menu of MENUS) {
    const elegidos = new Set(filtros[menu] || []);
    const columna = COLUMNA_DE_MENU[menu];
    criterios.push([menu, elegidos.size ? (lead) => elegidos.has(valorFacetado(lead[columna])) : null]);
  }
  for (const boton of BOTONES_LISTA) {
    if (filtros[boton.campo] === boton.valor) criterios.push([boton.campo, (lead) => boton.cumple(lead, ahora)]);
  }
  return criterios.filter(([, cumple]) => cumple);
}

const sumar = (conteo, clave) => conteo.set(clave, (conteo.get(clave) || 0) + 1);

/**
 * Los leads que cumplen todo y, para cada opción, cuántos quedarían.
 * Un filtro no recorta sus propias opciones: si lo hiciera, no se podría marcar
 * otra. Por eso un lead que falla en un solo filtro todavía cuenta en ese.
 *
 * `opcionesFecha` son los meses y periodos del menú, con sus rangos. Solo se
 * cuentan por fecha de creación; por actualización habría que leer el historial.
 */
export function filtrarLista(leads, filtros, {
  rangos = [],
  idsMatricula = new Set(),
  opcionesFecha = [],
  ahora = Date.now(),
} = {}) {
  const criterios = criteriosActivos(filtros, { rangos, idsMatricula, ahora });
  const conteoMenus = Object.fromEntries(MENUS.map((menu) => [menu, new Map()]));
  const botones = BOTONES_LISTA.map(() => 0);
  const fechas = filtros.dateFilterField === 'updated_at' ? null : new Map();
  const tramosFecha = fechas ? opcionesFecha.map(({ valor, rangos: suyos }) => [valor, limites(suyos)]) : [];
  const elegidos = [];

  for (const lead of leads) {
    let falla = null;
    let fallas = 0;
    for (const [clave, cumple] of criterios) {
      if (cumple(lead)) continue;
      falla = clave;
      fallas += 1;
      if (fallas > 1) break;
    }
    if (fallas > 1) continue;
    if (!fallas) elegidos.push(lead);
    const cuentaEn = (clave) => !fallas || falla === clave;

    for (const menu of MENUS) {
      const valor = cuentaEn(menu) ? valorFacetado(lead[COLUMNA_DE_MENU[menu]]) : null;
      if (valor) sumar(conteoMenus[menu], valor);
    }
    BOTONES_LISTA.forEach((boton, i) => {
      if (cuentaEn(boton.campo) && boton.cumple(lead, ahora)) botones[i] += 1;
    });
    if (cuentaEn('fecha')) {
      for (const [valor, tramos] of tramosFecha) {
        if (dentro(lead.instantes.creado, tramos)) sumar(fechas, valor);
      }
    }
  }

  const opciones = Object.fromEntries(MENUS.map((menu) => [
    menu,
    opcionesCampo([...conteoMenus[menu]].map(([value, count]) => ({ value, count })), filtros[menu]),
  ]));
  return { leads: elegidos, opciones, botones, fechas };
}
