import { comoLista, normalizarDia } from '../../../../utils/fechaSeleccion.js';

const MESES_CORTO_ETIQUETA = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_LARGO_ETIQUETA = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

export function getCurrentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function addOneDay(isoDate) {
  const fecha = toFechaLocal(isoDate) || String(isoDate);
  const [year, month, day] = fecha.split('-').map(Number);
  const next = new Date(year, month - 1, day + 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
}

export function toMesKey(value) {
  if (value == null) return null;
  const match = String(value).trim().match(/^(\d{4})-(\d{2})/);
  return match ? `${match[1]}-${match[2]}` : null;
}

export function toFechaLocal(value) {
  if (value == null || value === '') return null;
  const match = String(value).trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

export function indexMonthConfigs(rowsOrMap) {
  const map = {};
  const rows = Array.isArray(rowsOrMap)
    ? rowsOrMap
    : Object.entries(rowsOrMap || {}).map(([key, val]) => {
      if (!val || typeof val !== 'object') return null;
      return { mes: val.mes || key, ...val };
    });
  for (const row of rows) {
    if (!row) continue;
    const key = toMesKey(row.mes);
    if (!key) continue;
    map[key] = {
      mes: key,
      fecha_inicio: toFechaLocal(row.fecha_inicio),
      fecha_fin: toFechaLocal(row.fecha_fin),
    };
  }
  return map;
}

export function configDeMes(monthConfigs, mesKey) {
  const key = toMesKey(mesKey);
  if (!key) return null;
  const direct = monthConfigs?.[key] || monthConfigs?.[mesKey];
  const fechaInicio = toFechaLocal(direct?.fecha_inicio);
  if (fechaInicio) {
    return {
      mes: key,
      fecha_inicio: fechaInicio,
      fecha_fin: toFechaLocal(direct.fecha_fin),
    };
  }
  return indexMonthConfigs(monthConfigs)[key] || null;
}

export function etiquetaMes(mesKey) {
  const key = toMesKey(mesKey);
  if (!key) return '';
  const [year, month] = key.split('-').map(Number);
  return `${MESES_LARGO_ETIQUETA[month - 1]} ${year}`;
}

export function etiquetaMeses(selectedMes) {
  return comoLista(selectedMes).map(etiquetaMes).filter(Boolean).join(', ');
}

export function indiceMesMasAlto(selectedMes) {
  let max = null;
  for (const key of comoLista(selectedMes)) {
    const mes = toMesKey(key);
    if (!mes) continue;
    const idx = parseInt(mes.slice(5, 7), 10) - 1;
    if (max == null || idx > max) max = idx;
  }
  return max;
}

export function formatFechaCorta(iso) {
  const fecha = toFechaLocal(iso);
  if (!fecha) return '';
  const [year, month, day] = fecha.split('-');
  return `${Number(day)} ${MESES_CORTO_ETIQUETA[Number(month) - 1]} ${year}`;
}

export function etiquetaRangoComercial(rango) {
  if (!rango?.startDateLocal || !rango?.endDateLocal) return null;
  if (rango.startDateLocal === rango.endDateLocal) return formatFechaCorta(rango.startDateLocal);
  return `${formatFechaCorta(rango.startDateLocal)} – ${formatFechaCorta(rango.endDateLocal)}`;
}

export function etiquetaDeRangos(rango) {
  const rangos = rango?.rangos?.length
    ? rango.rangos
    : (rango?.startDateLocal ? [rango] : []);
  if (!rangos.length) return null;
  return rangos.map(etiquetaRangoComercial).filter(Boolean).join(', ');
}

function rangoEntreDias(start, end) {
  const fin = end || start;
  return {
    fechaInicio: `${start} 05:00:00+00`,
    fechaFin: `${addOneDay(fin)} 05:00:00+00`,
    startDateLocal: start,
    endDateLocal: fin,
  };
}

function rangoDePeriodo(valor) {
  const [inicio, fin] = String(valor).split('_');
  if (!inicio || !fin) return null;
  return rangoEntreDias(inicio, fin);
}

export function fusionarRangos(rangos) {
  const sorted = [...(rangos || [])]
    .filter((rango) => rango?.fechaInicio && rango?.fechaFin)
    .sort((a, b) => (a.fechaInicio < b.fechaInicio ? -1 : a.fechaInicio > b.fechaInicio ? 1 : 0));
  const out = [];
  for (const rango of sorted) {
    const prev = out[out.length - 1];
    if (!prev || rango.fechaInicio > prev.fechaFin) {
      out.push({ ...rango });
    } else if (rango.fechaFin > prev.fechaFin) {
      prev.fechaFin = rango.fechaFin;
      if ((rango.endDateLocal || '') > (prev.endDateLocal || '')) prev.endDateLocal = rango.endDateLocal;
    }
  }
  return out;
}

export function resolverRangosFecha({
  selectedDia = null,
  selectedPeriodo = null,
  selectedMes = null,
  monthConfigs = {},
} = {}) {
  const dia = normalizarDia(selectedDia);
  if (dia?.start) return [rangoEntreDias(dia.start, dia.end)];
  const periodos = comoLista(selectedPeriodo).map(rangoDePeriodo).filter(Boolean);
  if (periodos.length) return fusionarRangos(periodos);
  const meses = comoLista(selectedMes).map((mes) => rangoDeMes(monthConfigs, mes)).filter(Boolean);
  if (meses.length) return fusionarRangos(meses);
  return [];
}

export function rangoDeMes(monthConfigs, mesKey) {
  if (!mesKey) return null;
  const config = configDeMes(monthConfigs, mesKey);
  if (config?.fecha_inicio) {
    const startDateLocal = config.fecha_inicio;
    const fechaInicio = `${startDateLocal} 05:00:00+00`;
    let fechaFin;
    let endDateLocal;
    if (config.fecha_fin) {
      endDateLocal = config.fecha_fin;
      fechaFin = `${addOneDay(endDateLocal)} 05:00:00+00`;
    } else {
      const now = new Date();
      const manana = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const fechaManana = `${manana.getFullYear()}-${String(manana.getMonth() + 1).padStart(2, '0')}-${String(manana.getDate()).padStart(2, '0')}`;
      fechaFin = `${fechaManana} 05:00:00+00`;
      endDateLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }
    return {
      fechaInicio,
      fechaFin,
      startDateLocal,
      endDateLocal,
    };
  }

  const key = toMesKey(mesKey) || mesKey;
  const [year, month] = key.split('-').map(Number);
  const fechaInicio = `${year}-${String(month).padStart(2, '0')}-01 05:00:00+00`;
  const mesSiguiente = new Date(year, month, 1);
  const fechaFin = `${mesSiguiente.getFullYear()}-${String(mesSiguiente.getMonth() + 1).padStart(2, '0')}-01 05:00:00+00`;
  const lastDay = new Date(year, month, 0).getDate();
  return {
    fechaInicio,
    fechaFin,
    startDateLocal: `${year}-${String(month).padStart(2, '0')}-01`,
    endDateLocal: `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function parseInformeDates({
  selectedDia = null,
  selectedPeriodo = null,
  selectedMes = null,
  monthConfigs = {},
} = {}) {
  const rangos = resolverRangosFecha({ selectedDia, selectedPeriodo, selectedMes, monthConfigs });
  if (!rangos.length) {
    return { fechaInicio: null, fechaFin: null, startDateLocal: null, endDateLocal: null, rangos: [] };
  }
  return {
    fechaInicio: rangos[0].fechaInicio,
    fechaFin: rangos[rangos.length - 1].fechaFin,
    startDateLocal: rangos[0].startDateLocal,
    endDateLocal: rangos[rangos.length - 1].endDateLocal,
    rangos,
  };
}

export function aplicarRangosEnQuery(query, field, rangos) {
  if (!rangos?.length) return query;
  if (rangos.length === 1) {
    return query.gte(field, rangos[0].fechaInicio).lte(field, rangos[0].fechaFin);
  }
  const parts = rangos.map((rango) => (
    `and(${field}.gte.${quotePostgrest(rango.fechaInicio)},${field}.lte.${quotePostgrest(rango.fechaFin)})`
  ));
  return query.or(parts.join(','));
}

function elegirRangos({ fechaInicio, fechaFin, rangos }) {
  if (Array.isArray(rangos) && rangos.length > 1) {
    const cajaInicio = rangos[0].fechaInicio;
    const cajaFin = rangos[rangos.length - 1].fechaFin;
    const esCaja = fechaInicio === cajaInicio && fechaFin === cajaFin;
    if (esCaja || !fechaInicio || !fechaFin) return rangos;
  }
  if (fechaInicio && fechaFin) return [{ fechaInicio, fechaFin }];
  if (Array.isArray(rangos) && rangos.length === 1) return rangos;
  return [];
}

export const MOM_START_DATE = '2025-11-01';

export function rangoTodosLosMeses(now = new Date()) {
  const local = new Date(now.getTime() - 5 * 60 * 60 * 1000);
  const y = local.getUTCFullYear();
  const m = String(local.getUTCMonth() + 1).padStart(2, '0');
  const d = String(local.getUTCDate()).padStart(2, '0');
  const today = `${y}-${m}-${d}`;
  return {
    fechaInicio: `${MOM_START_DATE} 05:00:00+00`,
    fechaFin: `${addOneDay(today)} 05:00:00+00`,
    startYm: MOM_START_DATE.slice(0, 7),
    endYm: `${y}-${m}`,
  };
}

export const SIN_DATO = '__SIN__';

const CAMPOS_CON_VACIO = new Set(['ocupacion', 'label', 'fuente_dato', 'sexo', 'edad']);

function quotePostgrest(value) {
  return `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function applyInIfAny(query, column, selected) {
  if (!Array.isArray(selected) || selected.length === 0) return query;
  const hasEmpty = selected.includes(SIN_DATO);
  const values = selected.filter((value) => value !== SIN_DATO);
  if (!hasEmpty) return query.in(column, values);
  const parts = [];
  if (values.length) parts.push(`${column}.in.(${values.map(quotePostgrest).join(',')})`);
  parts.push(`${column}.is.null`);
  parts.push(`${column}.eq.`);
  return query.or(parts.join(','));
}

export function applyLeadFilters(query, {
  fechaInicio = null,
  fechaFin = null,
  rangos = null,
  dateField = 'created_at',
  selectedPais = [],
  selectedComercial = null,
  selectedOcupacion = [],
  selectedLabel = [],
  selectedFuente = [],
  selectedSexo = [],
  selectedEdad = [],
} = {}) {
  let q = query;
  const field = dateField === 'updated_at' ? 'updated_at' : 'created_at';
  q = aplicarRangosEnQuery(q, field, elegirRangos({ fechaInicio, fechaFin, rangos }));
  q = applyInIfAny(q, 'pais', selectedPais);
  if (selectedComercial) q = q.eq('comercial_email', selectedComercial);
  q = applyInIfAny(q, 'ocupacion', selectedOcupacion);
  q = applyInIfAny(q, 'label', selectedLabel);
  q = applyInIfAny(q, 'fuente_dato', selectedFuente);
  q = applyInIfAny(q, 'sexo', selectedSexo);
  q = applyInIfAny(q, 'edad', selectedEdad);
  return q;
}

export function valorFacetado(raw, { includeEmpty = false } = {}) {
  if (raw == null || String(raw).trim() === '') return includeEmpty ? SIN_DATO : null;
  return String(raw).trim();
}

export function rowMatchesInformeDims(row, selections) {
  if (!selections) return true;
  return Object.entries(selections).every(([campo, selected]) => {
    if (!Array.isArray(selected) || selected.length === 0) return true;
    const value = valorFacetado(row?.[campo], { includeEmpty: CAMPOS_CON_VACIO.has(campo) });
    if (!value) return false;
    return selected.includes(value);
  });
}

function ordenarOpciones(a, b) {
  if (a.value === SIN_DATO) return 1;
  if (b.value === SIN_DATO) return -1;
  return b.count - a.count || a.value.localeCompare(b.value, 'es');
}

export function contarValores(rows, campo, { includeEmpty = false } = {}) {
  const counts = new Map();
  for (const row of rows || []) {
    const value = valorFacetado(row?.[campo], { includeEmpty });
    if (!value) continue;
    counts.set(value, (counts.get(value) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort(ordenarOpciones);
}

export function opcionesCampo(contados, seleccionados = []) {
  const byValue = new Map((contados || []).map((item) => [item.value, item]));
  for (const value of seleccionados) {
    if (value && !byValue.has(value)) byValue.set(value, { value, count: 0 });
  }
  return [...byValue.values()].sort(ordenarOpciones);
}

export function facetasCruzadas(rows, selections, campo) {
  const others = { ...selections, [campo]: [] };
  const filtered = (rows || []).filter((row) => rowMatchesInformeDims(row, others));
  return opcionesCampo(
    contarValores(filtered, campo, { includeEmpty: CAMPOS_CON_VACIO.has(campo) }),
    selections?.[campo],
  );
}

export function tieneFiltrosDeAtributo(filtros = {}) {
  return Boolean(
    (Array.isArray(filtros.selectedPais) && filtros.selectedPais.length > 0)
    || filtros.selectedComercial
    || (Array.isArray(filtros.selectedOcupacion) && filtros.selectedOcupacion.length > 0)
    || (Array.isArray(filtros.selectedLabel) && filtros.selectedLabel.length > 0)
    || (Array.isArray(filtros.selectedFuente) && filtros.selectedFuente.length > 0)
    || (Array.isArray(filtros.selectedSexo) && filtros.selectedSexo.length > 0)
    || (Array.isArray(filtros.selectedEdad) && filtros.selectedEdad.length > 0),
  );
}
