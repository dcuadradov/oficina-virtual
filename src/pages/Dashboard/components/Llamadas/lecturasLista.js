// Supabase entrega máximo 1000 filas por petición. Lo que puede pasar de ahí
// se lee por páginas; si no, faltarían filas sin ningún aviso.
const PAGINA = 1000;
const LEADS_POR_LOTE = 100;
const EN_PARALELO = 6;

export async function enTandas(items, tarea, enParalelo = EN_PARALELO) {
  const salida = new Array(items.length);
  let siguiente = 0;
  const trabajar = async () => {
    while (siguiente < items.length) {
      const i = siguiente;
      siguiente += 1;
      salida[i] = await tarea(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(enParalelo, items.length) }, trabajar));
  return salida;
}

// `armar` recibe las opciones del select y devuelve la consulta ya ordenada:
// sin un orden fijo, dos páginas pueden repetir o saltarse filas.
export async function leerTodo(armar, { enParalelo } = {}) {
  const { data, error, count } = await armar({ count: 'exact' }).range(0, PAGINA - 1);
  if (error) throw error;
  const primera = data || [];
  const paso = primera.length;
  if (!paso || !(count > paso)) return primera;

  const inicios = [];
  for (let desde = paso; desde < count; desde += paso) inicios.push(desde);
  const resto = await enTandas(inicios, async (desde) => {
    const pagina = await armar().range(desde, desde + paso - 1);
    if (pagina.error) throw pagina.error;
    return pagina.data || [];
  }, enParalelo);
  return primera.concat(...resto);
}

// Lo que ya se leyó mientras el modal está abierto. Se crea una por apertura.
export function crearMemoriaLista() {
  return { lecturas: new Map(), seguimiento: new Map() };
}

function recordar(memoria, clave, cargar) {
  const { lecturas } = memoria;
  if (!lecturas.has(clave)) {
    const lectura = cargar();
    lecturas.set(clave, lectura);
    lectura.catch(() => lecturas.delete(clave));
  }
  return lecturas.get(clave);
}

const idsDeLead = (filas) => new Set(filas.map((fila) => fila.lead_id).filter(Boolean));

export function idsEnCicloAbierto(supabase, memoria) {
  return recordar(memoria, 'ciclo', async () => idsDeLead(await leerTodo((opciones) => supabase
    .from('llamadas_ciclo')
    .select('lead_id', opciones)
    .neq('estado', 'terminado')
    .order('lead_id'))));
}

export function idsPorCategoria(supabase, categoria, memoria) {
  return recordar(memoria, `categoria:${categoria}`, async () => idsDeLead(await leerTodo((opciones) => supabase
    .from('comentarios')
    .select('lead_id', opciones)
    .eq('categoria', categoria)
    .order('id'))));
}

async function conSeguimientoEnLote(supabase, lote, signal) {
  const con = new Set();
  let faltan = lote;
  while (faltan.length > 0) {
    const { data, error } = await supabase
      .from('comentarios')
      .select('lead_id')
      .in('lead_id', faltan)
      .limit(PAGINA)
      .abortSignal(signal);
    if (error) throw error;
    const filas = data || [];
    filas.forEach((fila) => con.add(String(fila.lead_id)));
    if (filas.length < PAGINA) break;
    // Página llena: se vuelve a preguntar solo por los que no han aparecido.
    faltan = faltan.filter((id) => !con.has(String(id)));
  }
  return con;
}

export async function leadsSinSeguimiento(supabase, leads, { memoria, signal }) {
  const { seguimiento } = memoria;
  const porConsultar = leads.map((lead) => lead.card_id).filter((id) => !seguimiento.has(id));
  const lotes = [];
  for (let i = 0; i < porConsultar.length; i += LEADS_POR_LOTE) {
    lotes.push(porConsultar.slice(i, i + LEADS_POR_LOTE));
  }
  await enTandas(lotes, async (lote) => {
    const con = await conSeguimientoEnLote(supabase, lote, signal);
    lote.forEach((id) => seguimiento.set(id, con.has(String(id))));
  });
  return leads.filter((lead) => !seguimiento.get(lead.card_id));
}
