import { fusionarLeadsPorCardId } from '../../matriculaHistorial.js';
import { prepararLead } from './filtrosLista.js';
import { excluirLeadsEnCiclo, leadTieneTelefono, ordenarLeadsLista } from './listasLlamadas.js';

// Supabase entrega máximo 1000 filas por petición. Lo que puede pasar de ahí
// se lee por páginas; si no, faltarían filas sin ningún aviso.
const PAGINA = 1000;
const EN_PARALELO = 6;

// Lo que usan los filtros y el orden. No el lead completo.
const COLUMNAS_LEAD = [
  'card_id', 'telefono', 'pais', 'created_at', 'updated_at', 'etapa_funnel', 'label', 'fuente_dato',
  'referido_por', 'is_hot', 'timestamp_ultimo_mensaje_whatsapp', 'gestion_whatsapp_personal',
  'fase_id_pipefy', 'fecha_recordatorio_automatico',
].join(', ');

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
export async function leerTodo(armar) {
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
  });
  return primera.concat(...resto);
}

// `memoria` es un Map que vive mientras el modal está abierto. Si una lectura
// falla no se guarda, para poder intentarla otra vez.
function recordar(memoria, clave, cargar) {
  if (!memoria.has(clave)) {
    const lectura = cargar();
    memoria.set(clave, lectura);
    lectura.catch(() => memoria.delete(clave));
  }
  return memoria.get(clave);
}

export function idsEnCicloAbierto(supabase, memoria) {
  return recordar(memoria, 'ciclo', async () => {
    const filas = await leerTodo((opciones) => supabase
      .from('llamadas_ciclo')
      .select('lead_id', opciones)
      .neq('estado', 'terminado')
      .order('lead_id'));
    return new Set(filas.map((fila) => fila.lead_id).filter(Boolean));
  });
}

// Los leads que pueden entrar a una lista de ese comercial: con teléfono y
// fuera del ciclo, del más antiguo al más reciente.
export function leadsDeComercial(supabase, comercial, memoria) {
  return recordar(memoria, `leads:${comercial}`, async () => {
    const [filas, enCiclo] = await Promise.all([
      leerTodo((opciones) => supabase
        .from('leads')
        .select(COLUMNAS_LEAD, opciones)
        .eq('comercial_email', comercial)
        .or('etapa_funnel.neq.No mostrar,etapa_funnel.is.null')
        .order('card_id')),
      idsEnCicloAbierto(supabase, memoria),
    ]);
    const conTelefono = fusionarLeadsPorCardId(filas).filter(leadTieneTelefono);
    return ordenarLeadsLista(excluirLeadsEnCiclo(conTelefono, enCiclo)).map(prepararLead);
  });
}
