const ZONA_DEFECTO = 'America/Bogota';

export const VENTANAS_SEMILLA = [
  { id: 1, nombre: 'Jornada mañana', cierra: '11:30 am', abre: null, desde: 0, hasta: 11 * 60 + 30 },
  { id: 2, nombre: 'Jornada tarde', cierra: '4:30 pm', abre: '11:30 am', desde: 11 * 60 + 30, hasta: 16 * 60 + 31 },
  { id: 3, nombre: 'Jornada noche', cierra: '11:59 pm', abre: '4:31 pm', desde: 16 * 60 + 31, hasta: 24 * 60 },
];

let catalogo = {
  zona: ZONA_DEFECTO,
  ventanas: VENTANAS_SEMILLA,
};

export function fijarCatalogoVentanas({ zona, ventanas } = {}) {
  catalogo = {
    zona: zona || ZONA_DEFECTO,
    ventanas: Array.isArray(ventanas) && ventanas.length > 0 ? ventanas : VENTANAS_SEMILLA,
  };
}

export function catalogoVentanas() {
  return catalogo;
}

export function partesZona(fecha = new Date(), zona = catalogo.zona) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: zona,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(fecha);
  const valor = (tipo) => partes.find((parte) => parte.type === tipo)?.value;
  return {
    fecha: `${valor('year')}-${valor('month')}-${valor('day')}`,
    minutos: Number(valor('hour')) * 60 + Number(valor('minute')),
    segundos: Number(valor('second')),
  };
}

export function partesBogota(fecha = new Date()) {
  return partesZona(fecha, catalogo.zona);
}

export function ventanaPorMinutos(minutos, ventanas = catalogo.ventanas) {
  return ventanas.find((ventana) => minutos >= ventana.desde && minutos < ventana.hasta)
    || ventanas[ventanas.length - 1];
}

export function estadoDeVentana(ventanaId, fechaVista, ahora = new Date(), ventanas = catalogo.ventanas) {
  const hoy = partesZona(ahora, catalogo.zona);
  if (fechaVista < hoy.fecha) return 'pasada';
  if (fechaVista > hoy.fecha) return 'futura';
  const actual = ventanaPorMinutos(hoy.minutos, ventanas);
  if (ventanaId < actual.id) return 'pasada';
  if (ventanaId > actual.id) return 'futura';
  return 'abierta';
}

function textoUnidad(valor, singular, plural) {
  return `${valor} ${valor === 1 ? singular : plural}`;
}

export function textoRestante(totalSegundos) {
  const faltan = Math.max(0, totalSegundos);
  const horas = Math.floor(faltan / 3600);
  const minutos = Math.floor((faltan % 3600) / 60);
  const segundos = faltan % 60;
  const partes = [];
  if (horas > 0) partes.push(textoUnidad(horas, 'hora', 'horas'));
  if (minutos > 0 || horas > 0) partes.push(textoUnidad(minutos, 'minuto', 'minutos'));
  partes.push(textoUnidad(segundos, 'segundo', 'segundos'));
  return partes.join(', ');
}

export function cuentaJornada(ventanaId, fechaVista, ahora = new Date(), ventanas = catalogo.ventanas) {
  const estado = estadoDeVentana(ventanaId, fechaVista, ahora, ventanas);
  const ventana = ventanas.find((item) => item.id === ventanaId) || ventanas[0];
  if (estado === 'pasada') {
    return { estado, cierra: ventana.cierra, restante: '', texto: `Cerró a las ${ventana.cierra}` };
  }
  if (estado === 'futura') {
    return { estado, cierra: ventana.cierra, restante: '', texto: `Abre a las ${ventana.abre}` };
  }
  const hoy = partesZona(ahora, catalogo.zona);
  const faltan = Math.max(0, ventana.hasta * 60 - (hoy.minutos * 60 + hoy.segundos));
  const restante = textoRestante(faltan);
  return {
    estado,
    cierra: ventana.cierra,
    restante,
    texto: `Hasta las ${ventana.cierra} · Restan ${restante}`,
  };
}

export function puedeEntrarModo(ventanaId, fechaVista, ahora = new Date()) {
  return estadoDeVentana(ventanaId, fechaVista, ahora) === 'abierta';
}

export function isoDow(fechaIso) {
  const [y, m, d] = String(fechaIso).split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const dow = utc.getUTCDay();
  return dow === 0 ? 7 : dow;
}

export function esDiaHabil(fechaIso, { diasLlamada = [1, 2, 3, 4, 5, 6] } = {}) {
  if (!fechaIso) return false;
  return diasLlamada.includes(isoDow(fechaIso));
}

export function siguienteDiaHabil(fechaIso, reglas) {
  let cursor = fechaIso;
  for (let i = 0; i < 21; i += 1) {
    if (esDiaHabil(cursor, reglas)) return cursor;
    const [y, m, d] = cursor.split('-').map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1));
    cursor = next.toISOString().slice(0, 10);
  }
  return fechaIso;
}

export function mapearVentanaFila(fila) {
  return {
    id: fila.id,
    nombre: fila.nombre,
    cierra: fila.etiqueta_cierra,
    abre: fila.etiqueta_abre,
    desde: fila.desde_min,
    hasta: fila.hasta_min,
  };
}
