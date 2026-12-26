import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '../../../../supabaseClient';
import { actualizarFaseDesdePortal } from '../../../../utils/actualizarFaseLead';
import { useTelnyxLlamada } from '../../telnyx/telnyxLlamadaContext';
import WidgetLlamadaClasificado from '../../telnyx/WidgetLlamadaClasificado';
import { formatearDuracion, mostrarBotonBuzon } from '../../telnyx/estadoLlamada';
import { clasificarResultado, resultadoCreaLnc } from '../../telnyx/resultadoLlamada';
import { crearSeguimientoLlamada } from './crearSeguimientoLlamada';
import { cargarConfigLlamadas } from './llamadasConfig';
import { cicloAplicaAUsuario } from './cicloComercial';
import { CicloLlamadaContext } from './cicloLlamadaContext';
import { cuentaJornada, partesBogota, ventanaPorMinutos } from './llamadasVentanas';

async function leerLead(cardId) {
  const { data, error } = await supabase
    .from('leads')
    .select('*')
    .eq('card_id', cardId)
    .single();
  if (error) throw error;
  return data;
}

async function cicloDeLead(cardId) {
  const { data } = await supabase
    .from('llamadas_ciclo')
    .select('*')
    .eq('lead_id', cardId)
    .maybeSingle();
  return data;
}

async function estaEnNuevos(cardId) {
  const hoy = partesBogota().fecha;
  const { data } = await supabase
    .from('llamadas_nuevo_dia')
    .select('lead_id, ya_intentado, fecha')
    .eq('lead_id', cardId)
    .eq('fecha', hoy)
    .maybeSingle();
  return Boolean(data && !data.ya_intentado);
}

export default function CicloLlamadaProvider({ children, onVerLead, userEmail, puedeVerTodos = false }) {
  const telnyx = useTelnyxLlamada();
  const [config, setConfig] = useState(null);
  const cicloUsuario = cicloAplicaAUsuario(config, userEmail, puedeVerTodos);
  const [sesion, setSesion] = useState(null);
  const [modo, setModo] = useState(null);
  const [ahora, setAhora] = useState(() => new Date());
  const [revision, setRevision] = useState(0);
  const sesionRef = useRef(null);
  const modoRef = useRef(null);
  const procesandoRef = useRef(false);
  const clasificacionManualRef = useRef(false);

  useEffect(() => {
    sesionRef.current = sesion;
  }, [sesion]);

  useEffect(() => {
    modoRef.current = modo;
  }, [modo]);

  useEffect(() => {
    cargarConfigLlamadas().then(setConfig).catch(() => setConfig({ activo: false }));
  }, []);

  useEffect(() => {
    telnyx?.setRetenerAlColgar?.(Boolean(cicloUsuario));
  }, [cicloUsuario, telnyx]);

  const avisarCambio = useCallback(() => {
    setRevision((valor) => valor + 1);
  }, []);

  const cerrarWidget = useCallback(() => {
    telnyx?.limpiarLlamada?.();
    setSesion(null);
  }, [telnyx]);

  const guardarResultado = useCallback(async ({
    lead,
    resultado,
    unificarLnc,
    comentarioIdPrevio,
  }) => {
    if (resultado === 'inexistente' || resultado === 'activa') return null;
    const sigla = resultado === 'numero_errado' ? 'LNE.' : 'LNC.';
    const comentario = await crearSeguimientoLlamada({
      lead,
      sigla,
      resultado: resultado === 'buzon' ? 'buzon' : resultado,
      comentarioIdPrevio,
      unificarLnc,
    });
    if (resultado !== 'numero_errado') {
      await supabase.rpc('fn_llamadas_registrar_intento', {
        p_lead_id: lead.card_id,
        p_resultado: 'lnc',
        p_comentario_id: comentario.id,
      });
    }
    avisarCambio();
    return comentario;
  }, [avisarCambio]);

  const avanzarModo = useCallback(async (modoActual) => {
    if (!modoActual) return;
    const siguienteIntento = modoActual.intento + 1;
    const maxIntentos = config?.intentosPorContacto || 2;
    if (modoActual.ultimoFueLnc && siguienteIntento <= maxIntentos) {
      const lead = modoActual.cola[modoActual.indice];
      setModo({
        ...modoActual,
        intento: siguienteIntento,
        pausado: false,
        ultimoFueLnc: false,
      });
      await telnyx.llamar({
        telefono: lead.telefono,
        nombre: lead.nombre,
        cardId: lead.card_id,
      });
      return;
    }

    const indice = modoActual.indice + 1;
    if (indice >= modoActual.cola.length) {
      setModo(null);
      return;
    }
    const lead = modoActual.cola[indice];
    setModo({
      ...modoActual,
      indice,
      intento: 1,
      pausado: false,
      comentarioLncId: null,
      ultimoFueLnc: false,
    });
    await telnyx.llamar({
      telefono: lead.telefono,
      nombre: lead.nombre,
      cardId: lead.card_id,
    });
  }, [config?.intentosPorContacto, telnyx]);

  const procesarCierre = useCallback(async (cierre) => {
    if (!cicloUsuario || procesandoRef.current) return;
    const actual = sesionRef.current;
    if (!actual?.lead) return;
    if (clasificacionManualRef.current) return;
    procesandoRef.current = true;
    try {
      if (clasificacionManualRef.current) return;
      const codigo = clasificarResultado(cierre);
      const enModo = Boolean(modoRef.current?.activo);
      if (codigo === 'activa') {
        setSesion((prev) => prev ? { ...prev, resultado: 'activa', alertaInexistente: false } : prev);
        if (enModo) {
          setModo((prev) => prev ? { ...prev, pausado: true } : prev);
        }
        avisarCambio();
        return;
      }
      if (codigo === 'inexistente') {
        setSesion((prev) => prev ? { ...prev, resultado: 'inexistente', alertaInexistente: true } : prev);
        if (enModo) setModo((prev) => prev ? { ...prev, pausado: true } : prev);
        avisarCambio();
        return;
      }
      if (resultadoCreaLnc(codigo)) {
        const unificar = enModo
          && modoRef.current?.intento === 2
          && Boolean(modoRef.current?.comentarioLncId);
        const comentario = await guardarResultado({
          lead: actual.lead,
          resultado: codigo,
          unificarLnc: unificar,
          comentarioIdPrevio: modoRef.current?.comentarioLncId || null,
        });
        setSesion((prev) => prev ? {
          ...prev,
          resultado: codigo,
          comentarioId: comentario?.id || prev.comentarioId,
        } : prev);
        if (enModo) {
          const modoActual = {
            ...modoRef.current,
            ultimoFueLnc: true,
            comentarioLncId: unificar
              ? modoRef.current.comentarioLncId
              : (modoRef.current.intento === 1 ? comentario?.id : modoRef.current.comentarioLncId),
          };
          await avanzarModo(modoActual);
        }
      }
    } catch (error) {
      console.error('No se pudo clasificar la llamada:', error);
    } finally {
      procesandoRef.current = false;
    }
  }, [avanzarModo, avisarCambio, cicloUsuario, guardarResultado]);

  useEffect(() => {
    telnyx?.registrarCierre?.(procesarCierre);
    return () => telnyx?.registrarCierre?.(null);
  }, [procesarCierre, telnyx]);

  const iniciarSesion = useCallback(async (cardId) => {
    if (!cardId) return;
    try {
      const lead = await leerLead(cardId);
      const ciclo = await cicloDeLead(cardId);
      const enNuevos = await estaEnNuevos(cardId);
      clasificacionManualRef.current = false;
      setSesion({
        lead,
        ciclo,
        enNuevos,
        resultado: null,
        alertaInexistente: false,
        comentarioId: null,
      });
    } catch (error) {
      console.error('No se pudo abrir la sesión de llamada:', error);
    }
  }, []);

  const sacarVentanaDesdeGesto = useCallback(() => {
    telnyx?.sacarVentana?.({ desdeGesto: true });
  }, [telnyx]);

  const llamarLead = useCallback(async ({ telefono, nombre, cardId }) => {
    await iniciarSesion(cardId);
    await telnyx.llamar({ telefono, nombre, cardId });
  }, [iniciarSesion, telnyx]);

  const iniciarModo = useCallback(async (cola) => {
    if (!cicloUsuario || !cola?.length) return;
    sacarVentanaDesdeGesto();
    const lead = cola[0];
    setModo({
      activo: true,
      pausado: false,
      cola,
      indice: 0,
      intento: 1,
      comentarioLncId: null,
      ultimoFueLnc: false,
    });
    await llamarLead({
      telefono: lead.telefono,
      nombre: lead.nombre,
      cardId: lead.card_id,
    });
  }, [cicloUsuario, llamarLead, sacarVentanaDesdeGesto]);

  const cancelarModo = useCallback(() => {
    if (telnyx?.enCurso) telnyx.colgar();
    setModo(null);
    cerrarWidget();
  }, [cerrarWidget, telnyx]);

  const reanudarModo = useCallback(async () => {
    const actual = modoRef.current;
    if (!actual) return;
    sacarVentanaDesdeGesto();
    await avanzarModo({ ...actual, ultimoFueLnc: actual.ultimoFueLnc || sesionRef.current?.resultado === 'lnc' });
  }, [avanzarModo, sacarVentanaDesdeGesto]);

  const marcarBuzon = useCallback(async () => {
    const actual = sesionRef.current;
    if (!actual?.lead) return;
    clasificacionManualRef.current = true;
    if (telnyx?.enCurso) telnyx.colgar();
    const enModo = Boolean(modoRef.current?.activo);
    const unificar = enModo && modoRef.current?.intento === 2 && Boolean(modoRef.current?.comentarioLncId);
    const comentario = await guardarResultado({
      lead: actual.lead,
      resultado: 'buzon',
      unificarLnc: unificar,
      comentarioIdPrevio: modoRef.current?.comentarioLncId || null,
    });
    setSesion((prev) => prev ? { ...prev, resultado: 'buzon', comentarioId: comentario?.id } : prev);
    if (enModo) {
      setModo((prev) => prev ? {
        ...prev,
        pausado: true,
        ultimoFueLnc: true,
        comentarioLncId: prev.intento === 1 ? comentario?.id : prev.comentarioLncId,
      } : prev);
    }
  }, [guardarResultado, telnyx]);

  const marcarNumeroErrado = useCallback(async () => {
    const actual = sesionRef.current;
    if (!actual?.lead) return;
    clasificacionManualRef.current = true;
    if (telnyx?.enCurso) telnyx.colgar();
    await guardarResultado({
      lead: actual.lead,
      resultado: 'numero_errado',
    });
    try {
      await actualizarFaseDesdePortal(actual.lead.card_id, config?.faseNumeroErrado, {
        faseAnterior: {
          fase_id_pipefy: actual.lead.fase_id_pipefy,
          fase_nombre_pipefy: actual.lead.fase_nombre_pipefy,
          etapa_funnel: actual.lead.etapa_funnel,
        },
        telefono: actual.lead.telefono,
      });
    } catch (error) {
      console.error('El seguimiento de número errado quedó guardado, pero la fase no cambió:', error);
    }
    avisarCambio();
    if (modoRef.current?.activo) {
      await avanzarModo({ ...modoRef.current, ultimoFueLnc: false });
    }
  }, [avanzarModo, avisarCambio, config?.faseNumeroErrado, guardarResultado, telnyx]);

  const yaIntente = useCallback(async (cardId) => {
    const id = cardId || sesionRef.current?.lead?.card_id;
    if (!id) return;
    await supabase.rpc('fn_llamadas_ya_intente', { p_lead_id: id });
    avisarCambio();
    const widgetLead = sesionRef.current?.lead?.card_id || telnyx?.leadCardId;
    if (!cardId || String(widgetLead) === String(id)) {
      if (telnyx?.enCurso) telnyx.colgar();
      cerrarWidget();
      return;
    }
    setSesion((prev) => prev ? { ...prev, enNuevos: false } : prev);
  }, [avisarCambio, cerrarWidget, telnyx]);

  const intentarOtraVez = useCallback(async () => {
    const lead = sesionRef.current?.lead;
    if (!lead) return;
    sacarVentanaDesdeGesto();
    await llamarLead({
      telefono: lead.telefono,
      nombre: lead.nombre,
      cardId: lead.card_id,
    });
  }, [llamarLead, sacarVentanaDesdeGesto]);

  const verLead = useCallback(async () => {
    telnyx?.traerAlFrente?.();
    const cardId = sesionRef.current?.lead?.card_id || telnyx?.leadCardId;
    if (cardId) await onVerLead?.(cardId);
  }, [onVerLead, telnyx]);

  useEffect(() => {
    if (!telnyx?.leadCardId || !telnyx.visible) return;
    if (sesionRef.current?.lead?.card_id === telnyx.leadCardId) return;
    iniciarSesion(telnyx.leadCardId);
  }, [iniciarSesion, telnyx?.leadCardId, telnyx?.visible]);

  useEffect(() => {
    if (!telnyx?.enCurso) return;
    clasificacionManualRef.current = false;
    setSesion((prev) => {
      if (!prev || (prev.resultado == null && !prev.alertaInexistente)) return prev;
      return { ...prev, resultado: null, alertaInexistente: false };
    });
  }, [telnyx?.enCurso, telnyx?.startedAt]);

  useEffect(() => {
    if (!modo?.activo) return undefined;
    const id = setInterval(() => setAhora(new Date()), 1000);
    return () => clearInterval(id);
  }, [modo?.activo]);

  const value = useMemo(() => ({
    config,
    cicloUsuario,
    modo,
    sesion,
    revision,
    llamarLead,
    iniciarModo,
    cancelarModo,
    reanudarModo,
    yaIntente,
  }), [config, cicloUsuario, modo, sesion, revision, llamarLead, iniciarModo, cancelarModo, reanudarModo, yaIntente]);

  const ventana = ventanaPorMinutos(partesBogota(ahora).minutos);
  const cuentaModo = cuentaJornada(ventana.id, partesBogota(ahora).fecha, ahora);
  const widget = cicloUsuario ? (
    <WidgetLlamadaClasificado
      status={telnyx?.status}
      visible={Boolean(telnyx?.visible)}
      errorMensaje={telnyx?.errorMensaje}
      leadNombre={telnyx?.leadNombre}
      leadTelefono={telnyx?.leadTelefono}
      muted={telnyx?.muted}
      duracion={telnyx?.startedAt ? formatearDuracion(Math.max(0, (telnyx.ahora || Date.now()) - telnyx.startedAt)) : '00:00'}
      alertaInexistente={Boolean(sesion?.alertaInexistente)}
      mostrarBuzon={mostrarBotonBuzon(telnyx?.status, sesion?.resultado)}
      mostrarYaIntente={Boolean(sesion?.enNuevos)}
      mostrarIntentarOtraVez={Boolean(sesion?.enNuevos) && telnyx?.status === 'terminada' && !modo?.activo}
      mostrarReanudar={Boolean(modo?.activo && modo?.pausado)}
      mostrarCancelarModo={Boolean(modo?.activo && !modo?.pausado)}
      intentoTexto={modo?.activo ? `Intento ${modo.intento}` : ''}
      faltanTexto={modo?.activo ? `${Math.max(0, (modo.cola?.length || 0) - modo.indice)} en cola` : ''}
      countdown={modo?.activo ? cuentaModo.restante : ''}
      onMute={telnyx?.toggleMute}
      onColgar={telnyx?.colgar}
      onVerLead={verLead}
      onCerrar={() => {
        if (modo?.activo) cancelarModo();
        else cerrarWidget();
      }}
      onBuzon={marcarBuzon}
      onNumeroErrado={marcarNumeroErrado}
      onYaIntente={() => yaIntente()}
      onIntentarOtraVez={intentarOtraVez}
      onReanudar={reanudarModo}
      onCancelarModo={cancelarModo}
      onCerrarError={() => telnyx?.limpiarLlamada?.()}
    />
  ) : null;

  return (
    <CicloLlamadaContext.Provider value={value}>
      {children}
      {telnyx?.pipRaiz && widget
        ? createPortal(React.cloneElement(widget, { enVentana: true }), telnyx.pipRaiz)
        : widget}
    </CicloLlamadaContext.Provider>
  );
}
