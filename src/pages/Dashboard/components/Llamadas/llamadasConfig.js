import { supabase } from '../../../../supabaseClient';
import { fijarCatalogoVentanas, mapearVentanaFila, VENTANAS_SEMILLA } from './llamadasVentanas';

const VACIO = {
  activo: false,
  zona: 'America/Bogota',
  intentosPorContacto: 2,
  faseNumeroErrado: 'Datos de contacto errados',
  finJornadaMin: 20 * 60,
  ventanas: VENTANAS_SEMILLA,
  causas: {},
  estados: {},
  comerciales: [],
};

let cache = null;
let carga = null;

function minutosDeHora(valor) {
  const texto = String(valor || '');
  const partes = texto.split(':');
  if (partes.length < 2) return null;
  const horas = Number(partes[0]);
  const minutos = Number(partes[1]);
  if (!Number.isFinite(horas) || !Number.isFinite(minutos)) return null;
  return horas * 60 + minutos;
}

function configVacia() {
  return {
    ...VACIO,
    causas: { ...VACIO.causas },
    estados: { ...VACIO.estados },
    comerciales: [...VACIO.comerciales],
  };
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
      comercialesRes,
    ] = await Promise.all([
      supabase.from('llamadas_config').select('*').eq('id', 1).maybeSingle(),
      supabase.from('llamadas_ventana').select('*').order('orden'),
      supabase.from('llamadas_causa').select('*'),
      supabase.from('llamadas_estado_contacto').select('*').order('orden'),
      supabase.from('llamadas_comercial').select('email'),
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

    const comerciales = (comercialesRes.error ? [] : (comercialesRes.data || []))
      .map((fila) => String(fila.email || '').trim().toLowerCase())
      .filter(Boolean);

    cache = {
      activo: Boolean(cfgRes.data.activo),
      zona: cfgRes.data.zona || VACIO.zona,
      intentosPorContacto: cfgRes.data.intentos_por_contacto,
      faseNumeroErrado: cfgRes.data.fase_numero_errado || VACIO.faseNumeroErrado,
      finJornadaMin: minutosDeHora(cfgRes.data.fin_jornada_comercial) ?? VACIO.finJornadaMin,
      ventanas: ventanas.length > 0 ? ventanas : VENTANAS_SEMILLA,
      causas,
      estados,
      comerciales,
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
