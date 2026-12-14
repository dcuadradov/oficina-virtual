// Selección de mes, periodo y día en los filtros del Dashboard.
// Un mes o un periodo puede ser un string (uno solo) o una lista.
// Un día puede ser "YYYY-MM-DD" o { start, end, esperando }.

export function comoLista(valor) {
  if (!valor) return [];
  if (Array.isArray(valor)) return valor.filter(Boolean);
  return [valor];
}

export function toggleEnLista(actual, valor) {
  if (!valor) return null;
  const lista = comoLista(actual);
  const next = lista.includes(valor) ? lista.filter((item) => item !== valor) : [...lista, valor];
  if (next.length === 0) return null;
  if (next.length === 1) return next[0];
  return next;
}

// Lo que queda marcado al pulsar Consultar: nada, uno, o varios.
export function fijarLista(valor) {
  if (valor == null) return null;
  const lista = comoLista(valor);
  if (lista.length === 0) return null;
  if (lista.length === 1) return lista[0];
  return lista;
}

export function normalizarDia(selectedDia) {
  if (!selectedDia) return null;
  if (typeof selectedDia === 'string') {
    return { start: selectedDia, end: selectedDia, esperando: false };
  }
  if (!selectedDia.start) return null;
  const inicio = selectedDia.start;
  const finRaw = selectedDia.end || inicio;
  const [start, fin] = inicio <= finRaw ? [inicio, finRaw] : [finRaw, inicio];
  return { start, end: fin, esperando: Boolean(selectedDia.esperando) };
}

function ordenarPar(a, b) {
  return a <= b ? [a, b] : [b, a];
}

// Primer clic deja el día marcado y espera el segundo.
// El segundo clic cierra el rango. Si es el mismo día, queda solo ese día.
export function clicEnDia(actual, iso) {
  if (!iso) return null;
  const dia = normalizarDia(actual);
  if (!dia || !dia.esperando) {
    return { start: iso, end: iso, esperando: true };
  }
  const [start, end] = ordenarPar(dia.start, iso);
  return { start, end, esperando: false };
}

export function fechaLocalEnRangos(fecha, rangos) {
  if (!fecha) return false;
  const iso = String(fecha).slice(0, 10);
  if (!rangos?.length) return false;
  return rangos.some((rango) => iso >= rango.startDateLocal && iso <= rango.endDateLocal);
}

export function instanteEnRangos(value, rangos) {
  if (value == null || !rangos?.length) return false;
  const t = value instanceof Date ? value.getTime() : new Date(value).getTime();
  if (Number.isNaN(t)) return false;
  return rangos.some((rango) => {
    const inicio = new Date(rango.fechaInicio).getTime();
    const fin = new Date(rango.fechaFin).getTime();
    return t >= inicio && t <= fin;
  });
}
