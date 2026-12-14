import { comoLista, normalizarDia } from './fechaSeleccion.js';

// Utilidades compartidas para resolver el rango de fechas de Mis Pitch
// (calendario y KPIs) a partir de los dropdowns mes/periodo/día.

const parseLocalDate = (str) => {
  if (!str) return null;
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const addDays = (date, n) => {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
};

export function toFechaISOLocal(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Devuelve el martes ≤ fecha dada (anclaje de periodos martes-a-lunes).
const getTuesdayWeekStart = (date) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  // Tuesday=2 en JS (Sun=0)
  const offset = (d.getDay() - 2 + 7) % 7;
  d.setDate(d.getDate() - offset);
  return d;
};

/**
 * Periodo comercial en curso: martes a lunes que contiene `now`.
 * `value` es el mismo string que usan los dropdowns de mes/periodo/día.
 */
export function periodoComercialActual(now = new Date()) {
  const start = getTuesdayWeekStart(now);
  const end = addDays(start, 6);
  const fmt = (date) => date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
  });
  return {
    value: `${toFechaISOLocal(start)}_${toFechaISOLocal(end)}`,
    label: `${fmt(start)} - ${fmt(end)}`,
    start,
    end,
  };
}

function boundsMes(mesKey, monthConfigs) {
  const cfg = monthConfigs?.[mesKey];
  const [yStr, mStr] = String(mesKey).split('-');
  const año = parseInt(yStr, 10);
  const mes = parseInt(mStr, 10);
  if (cfg?.fecha_inicio) {
    return {
      start: parseLocalDate(cfg.fecha_inicio),
      end: cfg.fecha_fin ? parseLocalDate(cfg.fecha_fin) : new Date(),
    };
  }
  return {
    start: new Date(año, mes - 1, 1),
    end: new Date(año, mes, 0),
  };
}

function fusionarIntervalos(intervalos) {
  const sorted = [...intervalos]
    .filter((item) => item?.start && item?.end)
    .sort((a, b) => a.start - b.start);
  const out = [];
  for (const item of sorted) {
    const prev = out[out.length - 1];
    const start = new Date(item.start);
    const end = new Date(item.end);
    if (!prev || start > addDays(prev.end, 1)) {
      out.push({ start, end });
    } else if (end > prev.end) {
      prev.end = end;
    }
  }
  return out;
}

function empaquetar(viewMode, intervalos) {
  const lista = intervalos.length ? intervalos : [];
  if (!lista.length) return null;
  return {
    viewMode,
    rangeStart: lista[0].start,
    rangeEnd: lista[lista.length - 1].end,
    intervalos: lista,
  };
}

export function pitchCaeEnRango(date, intervalos) {
  if (!date || !intervalos?.length) return false;
  const iso = toFechaISOLocal(date instanceof Date ? date : new Date(date));
  return intervalos.some((rango) => {
    const inicio = toFechaISOLocal(rango.start);
    const fin = toFechaISOLocal(rango.end);
    return iso >= inicio && iso <= fin;
  });
}

/**
 * Resuelve el rango activo a partir de los dropdowns del Dashboard.
 * Prioridad: día > periodo > mes > (default: periodo actual martes-a-lunes).
 * Retorna { viewMode, rangeStart, rangeEnd, intervalos } con Date locales (00:00).
 * Varios meses o periodos dejan un intervalo por tramo: un hueco no entra.
 */
export function resolvePitchRange({
  selectedDia = null,
  selectedPeriodo = null,
  selectedMes = null,
  monthConfigs = {},
} = {}) {
  const dia = normalizarDia(selectedDia);
  if (dia?.start) {
    const start = parseLocalDate(dia.start);
    const end = parseLocalDate(dia.end || dia.start);
    return empaquetar(dia.start === (dia.end || dia.start) ? 'day' : 'period', [{ start, end }]);
  }
  const periodos = comoLista(selectedPeriodo);
  if (periodos.length) {
    const intervalos = fusionarIntervalos(periodos.map((valor) => {
      const [ini, fin] = String(valor).split('_');
      return { start: parseLocalDate(ini), end: parseLocalDate(fin) };
    }));
    return empaquetar('period', intervalos);
  }
  const meses = comoLista(selectedMes);
  if (meses.length) {
    return empaquetar('month', fusionarIntervalos(meses.map((mes) => boundsMes(mes, monthConfigs))));
  }
  const start = getTuesdayWeekStart(new Date());
  const end = addDays(start, 6);
  return empaquetar('period', [{ start, end }]);
}

export const MONTH_LABELS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

export const DAY_LABELS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
