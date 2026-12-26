import { supabase } from '../../../../supabaseClient';
import { fijarCatalogoVentanas, mapearVentanaFila, VENTANAS_SEMILLA } from './llamadasVentanas';

const VACIO = {
  activo: false,
  zona: 'America/Bogota',
  intentosPorContacto: 2,
  faseNumeroErrado: 'Datos de contacto errados',
  ventanas: VENTANAS_SEMILLA,
  causas: {},
  estados: {},
};

let cache = null;
let carga = null;

function configVacia() {
  return { ...VACIO, causas: { ...VACIO.causas }, estados: { ...VACIO.estados } };
}

export async function cargarConfigLlamadas({ forzar = false } = {}) {
  if (cache && !forzar) return cache;
  if (carga && !forzar) return carga;

  carga = (async () => {
    const [
      cfgRes,
      ventanasRes,
      causasRes,
      estadosRes,
    ] = await Promise.all([
      supabase.from('llamadas_config').select('*').eq('id', 1).maybeSingle(),
      supabase.from('llamadas_ventana').select('*').order('orden'),
      supabase.from('llamadas_causa').select('*'),
      supabase.from('llamadas_estado_contacto').select('*').order('orden'),
    ]);

    if (cfgRes.error || !cfgRes.data) {
      cache = configVacia();
      fijarCatalogoVentanas({ zona: cache.zona, ventanas: cache.ventanas });
      return cache;
    }

    const ventanas = (ventanasRes.data || []).map(mapearVentanaFila);
    const causas = {};
    (causasRes.data || []).forEach((fila) => {
      causas[fila.codigo] = fila.texto;
    });
    const estados = {};
    (estadosRes.data || []).forEach((fila) => {
      estados[fila.codigo] = fila.texto;
    });

    cache = {
      activo: Boolean(cfgRes.data.activo),
      zona: cfgRes.data.zona || VACIO.zona,
      intentosPorContacto: cfgRes.data.intentos_por_contacto,
      faseNumeroErrado: cfgRes.data.fase_numero_errado || VACIO.faseNumeroErrado,
      ventanas: ventanas.length > 0 ? ventanas : VENTANAS_SEMILLA,
      causas,
      estados,
    };
    fijarCatalogoVentanas({ zona: cache.zona, ventanas: cache.ventanas });
    return cache;
  })();

  try {
    return await carga;
  } finally {
    carga = null;
  }
}
