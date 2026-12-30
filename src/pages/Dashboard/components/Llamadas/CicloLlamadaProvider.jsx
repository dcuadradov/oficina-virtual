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
import { formatearDuracion } from '../../telnyx/estadoLlamada';
import { avisoBloqueoTelnyx, clasificarResultado, resultadoCreaLnc } from '../../telnyx/resultadoLlamada';
import { crearSeguimientoLlamada, ORIGEN_LISTA_LLAMADAS } from './crearSeguimientoLlamada';
import { cargarConfigLlamadas } from './llamadasConfig';
import { cicloAplicaAUsuario } from './cicloComercial';
import { CicloLlamadaContext } from './cicloLlamadaContext';
import { cuentaJornada, partesBogota, ventanaPorMinutos } from './llamadasVentanas';
import { comercialDeModo, fusionarColaModo } from './colaModo';
import { asegurarNuevosHoy, cargarNuevosPendientes } from './nuevosEnCola';
import {
  accionAlCerrarVentanita,
  clasificacionCerrada,
  comentarioAlRetomar,
  contestoPendienteDeReanudar,
  debeUnificarSeguimiento,
  intentoAlRetomar,
  llamadaSigueEnCurso,
  puedeCancelarModo,
  puedeCerrarWidget,
  puedeIntentarOtraVez,
  puedeReanudarModo,
  reanudarSigueLaCola,
} from './accionesLlamada';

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

function esModoLista(modo) {
  return Boolean(modo?.activo && modo.tipo === 'lista' && modo.listaId);
}

async function registrarIntentoCiclo({ leadId, resultado, comentarioId }) {
  const args = {
    p_lead_id: leadId,
    p_resultado: resultado,
  };
  if (comentarioId) args.p_comentario_id = comentarioId;
  const { error } = await supabase.rpc('fn_llamadas_registrar_intento', args);
  if (error) throw error;
}

export default function CicloLlamadaProvider({
  children,
  onContestoLead,
  userEmail,
  puedeVerTodos = false,
}) {
  const telnyx = useTelnyxLlamada();
  const [config, setConfig] = useState(null);
  const cicloUsuario = cicloAplicaAUsuario(config, userEmail, puedeVerTodos);
  const [sesion, setSesion] = useState(null);
  const [modo, setModo] = useState(null);
  const [ahora, setAhora] = useState(() => new Date());
  const [revision, setRevision] = useState(0);
  const [listaCambio, setListaCambio] = useState(null);
  const listaCambioSeq = useRef(0);
  const [comentarioAReemplazar, setComentarioAReemplazar] = useState(null);
  const [cerrandoLlamada, setCerrandoLlamada] = useState(false);
  const sesionRef = useRef(null);
  const modoRef = useRef(null);
  const procesandoRef = useRef(false);
  const clasificacionManualRef = useRef(false);
  const comentarioAReemplazarRef = useRef(null);
  const contestoPendienteRef = useRef(false);
  // Cambia al iniciar o cancelar el modo: lo que venía en camino del anterior ya no debe marcar.
  const turnoModoRef = useRef(0);

  useEffect(() => {
    sesionRef.current = sesion;
  }, [sesion]);

  useEffect(() => {
    modoRef.current = modo;
  }, [modo]);

  useEffect(() => {
    comentarioAReemplazarRef.current = comentarioAReemplazar;
  }, [comentarioAReemplazar]);

  useEffect(() => {
    cargarConfigLlamadas().then(setConfig).catch(() => setConfig({ activo: false }));
  }, []);

  useEffect(() => {
    telnyx?.setRetenerAlColgar?.(Boolean(cicloUsuario));
  }, [cicloUsuario, telnyx]);

  const avisarCambio = useCallback(() => {
    if (esModoLista(modoRef.current)) return;
    setRevision((valor) => valor + 1);
  }, []);

  const avisarLista = useCallback((cambio) => {
    listaCambioSeq.current += 1;
    setListaCambio({ ...cambio, n: listaCambioSeq.current });
  }, []);

  const registrarIntentoCicloOLista = useCallback(async ({ modo, leadId, resultado, comentarioId }) => {
    if (esModoLista(modo)) {
      avisarLista({
        fase: 'optimista',
        listaId: modo.listaId,
        leadId,
        resultado,
        comentarioId: comentarioId || null,
      });
      try {
        const { data, error } = await supabase.rpc('fn_llamadas_lista_registrar_intento', {
          p_lista_id: modo.listaId,
          p_lead_id: leadId,
          p_resultado: resultado,
          p_comentario_id: comentarioId || null,
        });
        if (error) throw error;
        avisarLista({
          fase: 'confirmado',
          listaId: modo.listaId,
          leadId,
          resultado,
          comentarioId: comentarioId || null,
          fila: data && typeof data === 'object' ? data : null,
        });
        return data;
      } catch (error) {
        avisarLista({
          fase: 'revertir',
          listaId: modo.listaId,
          leadId,
        });
        throw error;
      }
    }
    await registrarIntentoCiclo({ leadId, resultado, comentarioId });
    return null;
  }, [avisarLista]);

  const cerrarWidget = useCallback(() => {
    if (telnyx?.enCurso) telnyx.colgar();
    telnyx?.limpiarLlamada?.();
    setSesion(null);
    setComentarioAReemplazar(null);
  }, [telnyx]);

  const intentoActual = useCallback(() => {
    if (modoRef.current?.activo) return modoRef.current.intento || 1;
    return (sesionRef.current?.intentosSesion || 0) + 1;
  }, []);

  const comentarioPrevio = useCallback(() => {
    if (modoRef.current?.activo) return modoRef.current.comentarioLncId || null;
    return sesionRef.current?.comentarioId || null;
  }, []);

  const guardarResultado = useCallback(async ({
    lead,
    resultado,
    unificar,
    comentarioIdPrevio,
    modo: modoAlGuardar,
  }) => {
    if (resultado === 'inexistente' || resultado === 'activa') return null;
    const sigla = resultado === 'numero_errado' ? 'LNE.' : 'LNC.';
    // Se fija antes de guardar: si cancelan a mitad, el intento sigue siendo de esta lista.
    const modo = modoAlGuardar ?? modoRef.current;
    const enLista = esModoLista(modo);
    const comentario = await crearSeguimientoLlamada({
      lead,
      sigla,
      resultado,
      comentarioIdPrevio,
      unificarComentario: unificar,
      origen: enLista ? ORIGEN_LISTA_LLAMADAS : 'Seguimiento',
    });
    if (enLista) {
      await registrarIntentoCicloOLista({
        modo,
        leadId: lead.card_id,
        resultado: resultado === 'numero_errado' ? 'numero_errado' : 'lnc',
        comentarioId: comentario.id,
      });
    } else if (resultado !== 'numero_errado') {
      await registrarIntentoCicloOLista({
        modo,
        leadId: lead.card_id,
        resultado: 'lnc',
        comentarioId: comentario.id,
      });
    } else if (unificar) {
      await registrarIntentoCicloOLista({
        modo,
        leadId: lead.card_id,
        resultado: 'numero_errado',
        comentarioId: comentario.id,
      });
    }
    avisarCambio();
    return comentario;
  }, [avisarCambio, registrarIntentoCicloOLista]);

  const iniciarSesion = useCallback(async (cardId, origen) => {
    if (!cardId) return;
    const turno = turnoModoRef.current;
    try {
      const [lead, ciclo] = await Promise.all([leerLead(cardId), cicloDeLead(cardId)]);
      if (turno !== turnoModoRef.current) return;
      const mismoLead = String(sesionRef.current?.lead?.card_id || '') === String(cardId);
      clasificacionManualRef.current = false;
      const sesionNueva = {
        lead,
        ciclo,
        origen: origen || (modoRef.current?.activo ? 'llamadas' : 'gestion'),
        resultado: null,
        alertaInexistente: false,
        comentarioId: mismoLead ? sesionRef.current?.comentarioId || null : null,
        intentosSesion: mismoLead ? sesionRef.current?.intentosSesion || 0 : 0,
      };
      sesionRef.current = sesionNueva;
      setSesion(sesionNueva);
    } catch (error) {
      console.error('No se pudo abrir la sesión de llamada:', error);
    }
  }, []);

  const avanzarModo = useCallback(async (modoActual) => {
    if (!modoActual) return;
    const turno = turnoModoRef.current;
    const siguienteIntento = modoActual.intento + 1;
    const maxIntentos = config?.intentosPorContacto || 2;
    if (modoActual.ultimoFueLnc && siguienteIntento <= maxIntentos) {
      contestoPendienteRef.current = false;
      const lead = modoActual.cola[modoActual.indice];
      const modoSiguiente = {
        ...modoActual,
        intento: siguienteIntento,
        pausado: false,
        ultimoFueLnc: false,
        ultimoFueContesto: false,
      };
      modoRef.current = modoSiguiente;
      setModo(modoSiguiente);
      if (sesionRef.current) {
        sesionRef.current = { ...sesionRef.current, resultado: null, alertaInexistente: false };
      }
      await iniciarSesion(lead.card_id, 'llamadas');
      if (turno !== turnoModoRef.current) return;
      await telnyx.llamar({
        telefono: lead.telefono,
        nombre: lead.nombre,
        cardId: lead.card_id,
      });
      return;
    }

    const indice = modoActual.indice + 1;
    contestoPendienteRef.current = false;
    if (indice >= modoActual.cola.length) {
      setModo(null);
      return;
    }
    const lead = modoActual.cola[indice];
    const maxIntentosLead = config?.intentosPorContacto || 2;
    const modoSiguiente = {
      ...modoActual,
      indice,
      intento: intentoAlRetomar(lead, maxIntentosLead),
      pausado: false,
      comentarioLncId: comentarioAlRetomar(lead),
      ultimoFueLnc: false,
      ultimoFueContesto: false,
    };
    modoRef.current = modoSiguiente;
    setModo(modoSiguiente);
    await iniciarSesion(lead.card_id, 'llamadas');
    if (turno !== turnoModoRef.current) return;
    await telnyx.llamar({
      telefono: lead.telefono,
      nombre: lead.nombre,
      cardId: lead.card_id,
    });
  }, [config?.intentosPorContacto, iniciarSesion, telnyx]);

  const registrarCierreManual = useCallback(() => {
    clasificacionManualRef.current = true;
  }, []);

  const procesarCierre = useCallback(async (cierre) => {
    if (!cicloUsuario || procesandoRef.current) return;
    const actual = sesionRef.current;
    if (!actual?.lead) return;
    if (clasificacionManualRef.current) return;
    if (clasificacionCerrada({
      resultado: actual.resultado,
      alertaInexistente: actual.alertaInexistente,
    })) return;
    procesandoRef.current = true;
    const turno = turnoModoRef.current;
    try {
      if (clasificacionManualRef.current) return;
      const codigo = clasificarResultado(cierre);
      const enModo = Boolean(modoRef.current?.activo);
      if (codigo === 'activa') {
        setSesion((prev) => prev ? { ...prev, resultado: 'activa', alertaInexistente: false } : prev);
        avisarCambio();
        return;
      }
      if (codigo === 'bloqueada') {
        const sesionBloqueada = {
          ...actual,
          resultado: 'bloqueada',
          alertaInexistente: false,
          avisoBloqueo: avisoBloqueoTelnyx(cierre),
        };
        sesionRef.current = sesionBloqueada;
        setSesion(sesionBloqueada);
        if (enModo) {
          const modoPausado = { ...modoRef.current, pausado: true };
          modoRef.current = modoPausado;
          setModo(modoPausado);
        }
        return;
      }
      if (codigo === 'inexistente') {
        setSesion((prev) => prev ? { ...prev, resultado: 'inexistente', alertaInexistente: true } : prev);
        if (enModo) setModo((prev) => prev ? { ...prev, pausado: true } : prev);
        avisarCambio();
        return;
      }
      if (resultadoCreaLnc(codigo)) {
        const intento = intentoActual();
        const previo = comentarioPrevio();
        const unificar = debeUnificarSeguimiento({ intento, comentarioId: previo });
        const comentario = await guardarResultado({
          lead: actual.lead,
          resultado: codigo,
          unificar,
          comentarioIdPrevio: previo,
        });
        if (turno !== turnoModoRef.current) return;
        const sesionCerrada = {
          ...actual,
          resultado: codigo,
          comentarioId: comentario?.id || actual.comentarioId,
          intentosSesion: actual.origen === 'gestion' ? intento : actual.intentosSesion,
        };
        sesionRef.current = sesionCerrada;
        setSesion(sesionCerrada);
        if (enModo) {
          const modoActual = {
            ...modoRef.current,
            ultimoFueLnc: true,
            comentarioLncId: comentario?.id || modoRef.current.comentarioLncId,
          };
          await avanzarModo(modoActual);
        }
      }
    } catch (error) {
      console.error('No se pudo clasificar la llamada:', error);
    } finally {
      procesandoRef.current = false;
    }
  }, [avanzarModo, avisarCambio, cicloUsuario, comentarioPrevio, guardarResultado, intentoActual]);

  useEffect(() => {
    telnyx?.registrarCierre?.(procesarCierre);
    return () => telnyx?.registrarCierre?.(null);
  }, [procesarCierre, telnyx]);

  const sacarVentanaDesdeGesto = useCallback(() => {
    telnyx?.sacarVentana?.({ desdeGesto: true });
  }, [telnyx]);

  const llamarLead = useCallback(async ({ telefono, nombre, cardId }) => {
    await iniciarSesion(cardId, modoRef.current?.activo ? 'llamadas' : 'gestion');
    await telnyx.llamar({ telefono, nombre, cardId });
  }, [iniciarSesion, telnyx]);

  const iniciarModo = useCallback(async (cola, opciones = {}) => {
    if (!cicloUsuario || !cola?.length) return;
    sacarVentanaDesdeGesto();
    contestoPendienteRef.current = false;
    const lead = cola[0];
    const maxIntentos = config?.intentosPorContacto || 2;
    const modoNuevo = {
      activo: true,
      pausado: false,
      cola,
      indice: 0,
      intento: intentoAlRetomar(lead, maxIntentos),
      comentarioLncId: comentarioAlRetomar(lead),
      ultimoFueLnc: false,
      ultimoFueContesto: false,
      tipo: opciones.tipo === 'lista' ? 'lista' : 'ciclo',
      listaId: opciones.tipo === 'lista' ? opciones.listaId : null,
      comercialCola: opciones.comercial || '',
    };
    turnoModoRef.current += 1;
    const turno = turnoModoRef.current;
    modoRef.current = modoNuevo;
    setModo(modoNuevo);
    await iniciarSesion(lead.card_id, 'llamadas');
    if (turno !== turnoModoRef.current) return;
    await telnyx.llamar({
      telefono: lead.telefono,
      nombre: lead.nombre,
      cardId: lead.card_id,
    });
  }, [cicloUsuario, config?.intentosPorContacto, iniciarSesion, sacarVentanaDesdeGesto, telnyx]);

  const cancelarModo = useCallback(async () => {
    if (!puedeCancelarModo({ modoActivo: modoRef.current?.activo })) return;
    turnoModoRef.current += 1;
    const actual = sesionRef.current;
    const modoAlCancelar = modoRef.current;
    const intento = intentoActual();
    const previo = comentarioPrevio();
    const enLlamada = llamadaSigueEnCurso(telnyx?.status);
    const yaCerrada = clasificacionCerrada({
      resultado: actual?.resultado,
      alertaInexistente: actual?.alertaInexistente,
    });
    const debeGuardar = enLlamada
      && actual?.lead
      && !yaCerrada
      && !actual.alertaInexistente
      && !procesandoRef.current;
    if (enLlamada) {
      registrarCierreManual();
      if (telnyx?.enCurso) telnyx.colgar();
    } else if (telnyx?.enCurso) {
      telnyx.colgar();
    }
    contestoPendienteRef.current = false;
    modoRef.current = null;
    setModo(null);
    cerrarWidget();
    if (!debeGuardar) return;
    procesandoRef.current = true;
    try {
      await guardarResultado({
        lead: actual.lead,
        resultado: 'cancelo_modo',
        unificar: debeUnificarSeguimiento({ intento, comentarioId: previo }),
        comentarioIdPrevio: previo,
        modo: modoAlCancelar,
      });
    } catch (error) {
      console.error('No se pudo dejar el seguimiento al cancelar el modo llamada:', error);
    } finally {
      procesandoRef.current = false;
    }
  }, [cerrarWidget, comentarioPrevio, guardarResultado, intentoActual, registrarCierreManual, telnyx]);

  const cerrarDesdeVentanita = useCallback(() => {
    const accion = accionAlCerrarVentanita({
      modoActivo: Boolean(modoRef.current?.activo),
      puedeCancelar: puedeCancelarModo({
        modoActivo: modoRef.current?.activo,
      }) && !contestoPendienteDeReanudar({
        ultimoFueContesto: contestoPendienteRef.current || modoRef.current?.ultimoFueContesto,
        resultado: sesionRef.current?.resultado,
      }),
      llamadaEnCurso: llamadaSigueEnCurso(telnyx?.status),
    });
    if (accion === 'cancelar_modo') {
      cancelarModo();
      return;
    }
    if (accion === 'cerrar_widget') {
      cerrarWidget();
      return;
    }
    if (accion === 'ocultar_widget') {
      telnyx?.limpiarLlamada?.();
    }
  }, [cancelarModo, cerrarWidget, telnyx]);
  const cerrarDesdeVentanitaRef = useRef(cerrarDesdeVentanita);
  cerrarDesdeVentanitaRef.current = cerrarDesdeVentanita;

  const registrarCierreVentanita = telnyx?.registrarCierreVentanita;
  useEffect(() => {
    if (!cicloUsuario) {
      registrarCierreVentanita?.(null);
      return undefined;
    }
    registrarCierreVentanita?.(() => cerrarDesdeVentanitaRef.current());
    return () => registrarCierreVentanita?.(null);
  }, [cicloUsuario, registrarCierreVentanita]);

  const reanudarModo = useCallback(async () => {
    const actual = modoRef.current;
    if (!actual || llamadaSigueEnCurso(telnyx?.status) || procesandoRef.current) return;
    sacarVentanaDesdeGesto();
    const resultado = sesionRef.current?.resultado;
    const contestoPendiente = contestoPendienteRef.current || actual.ultimoFueContesto;
    if (contestoPendienteDeReanudar({
      ultimoFueContesto: contestoPendiente,
      resultado,
    })) {
      contestoPendienteRef.current = false;
      await avanzarModo({
        ...actual,
        ultimoFueLnc: false,
        ultimoFueContesto: false,
      });
      return;
    }
    if (!reanudarSigueLaCola({
      ultimoFueLnc: actual.ultimoFueLnc,
      resultado,
    })) {
      const lead = actual.cola[actual.indice];
      setModo({ ...actual, pausado: false });
      if (lead) {
        await telnyx.llamar({
          telefono: lead.telefono,
          nombre: lead.nombre,
          cardId: lead.card_id,
        });
      }
      return;
    }
    await avanzarModo({
      ...actual,
      ultimoFueLnc: true,
    });
  }, [avanzarModo, sacarVentanaDesdeGesto, telnyx]);

  const colgarYPausar = useCallback(async () => {
    const actual = sesionRef.current;
    registrarCierreManual();
    if (telnyx?.enCurso) telnyx.colgar();
    if (modoRef.current?.activo) {
      setModo((prev) => prev ? { ...prev, pausado: true } : prev);
    }
    if (contestoPendienteDeReanudar({
      ultimoFueContesto: contestoPendienteRef.current || modoRef.current?.ultimoFueContesto,
      resultado: actual?.resultado,
    })) {
      const sesionContesto = actual ? { ...actual, resultado: 'contesto' } : actual;
      sesionRef.current = sesionContesto;
      setSesion((prev) => prev ? { ...prev, resultado: 'contesto' } : prev);
      return;
    }
    if (!actual?.lead || actual.alertaInexistente || clasificacionCerrada({
      resultado: actual.resultado,
      alertaInexistente: actual.alertaInexistente,
    })) {
      setSesion((prev) => prev ? { ...prev, resultado: prev.resultado || 'colgo' } : prev);
      return;
    }
    if (procesandoRef.current) return;
    procesandoRef.current = true;
    setCerrandoLlamada(true);
    try {
      const intento = intentoActual();
      await registrarIntentoCicloOLista({
        modo: modoRef.current,
        leadId: actual.lead.card_id,
        resultado: 'lnc',
      });
      setSesion((prev) => prev ? {
        ...prev,
        resultado: 'colgo',
        intentosSesion: prev.origen === 'gestion' ? intento : prev.intentosSesion,
      } : prev);
      if (modoRef.current?.activo) {
        setModo((prev) => prev ? { ...prev, pausado: true, ultimoFueLnc: true } : prev);
      }
      avisarCambio();
    } catch (error) {
      console.error('No se pudo marcar el intento al colgar:', error);
      setSesion((prev) => prev ? { ...prev, resultado: prev.resultado || null } : prev);
    } finally {
      procesandoRef.current = false;
      setCerrandoLlamada(false);
    }
  }, [avisarCambio, intentoActual, registrarCierreManual, registrarIntentoCicloOLista, telnyx]);

  const marcarContesto = useCallback(async () => {
    const actual = sesionRef.current;
    if (!actual?.lead) return;
    registrarCierreManual();
    contestoPendienteRef.current = true;
    const intento = intentoActual();
    const previo = comentarioPrevio();
    const sesionContesto = {
      ...actual,
      resultado: 'contesto',
      intentosSesion: actual.origen === 'gestion' ? intento : actual.intentosSesion,
    };
    sesionRef.current = sesionContesto;
    setSesion(sesionContesto);
    if (modoRef.current?.activo) {
      const modoPausado = {
        ...modoRef.current,
        pausado: true,
        ultimoFueLnc: false,
        ultimoFueContesto: true,
      };
      modoRef.current = modoPausado;
      setModo(modoPausado);
    }
    try {
      await registrarIntentoCicloOLista({
        modo: modoRef.current,
        leadId: actual.lead.card_id,
        resultado: 'contesto',
      });
    } catch (error) {
      console.error('No se pudo marcar el intento de Contestó:', error);
    }
    if (debeUnificarSeguimiento({ intento, comentarioId: previo })) {
      setComentarioAReemplazar(previo);
    }
    avisarCambio();
    telnyx?.enfocarOficina?.();
    await onContestoLead?.(actual.lead.card_id);
  }, [avisarCambio, comentarioPrevio, intentoActual, onContestoLead, registrarCierreManual, registrarIntentoCicloOLista, telnyx]);

  const marcarResultadoYSeguir = useCallback(async (resultado) => {
    const actual = sesionRef.current;
    if (!actual?.lead) return;
    const turno = turnoModoRef.current;
    registrarCierreManual();
    if (telnyx?.enCurso) telnyx.colgar();
    const intento = intentoActual();
    const previo = comentarioPrevio();
    const unificar = debeUnificarSeguimiento({ intento, comentarioId: previo });
    const comentario = await guardarResultado({
      lead: actual.lead,
      resultado,
      unificar,
      comentarioIdPrevio: previo,
    });
    if (resultado === 'numero_errado') {
      actualizarFaseDesdePortal(actual.lead.card_id, config?.faseNumeroErrado, {
        faseAnterior: {
          fase_id_pipefy: actual.lead.fase_id_pipefy,
          fase_nombre_pipefy: actual.lead.fase_nombre_pipefy,
          etapa_funnel: actual.lead.etapa_funnel,
        },
        telefono: actual.lead.telefono,
      }).catch((error) => {
        console.error('El seguimiento de número errado quedó guardado, pero la fase no cambió:', error);
      });
    }
    if (turno !== turnoModoRef.current) return;
    setSesion((prev) => prev ? {
      ...prev,
      resultado,
      comentarioId: comentario?.id || prev.comentarioId,
      intentosSesion: prev.origen === 'gestion' ? intento : prev.intentosSesion,
    } : prev);
    avisarCambio();
    if (modoRef.current?.activo) {
      await avanzarModo({
        ...modoRef.current,
        ultimoFueLnc: resultado !== 'numero_errado',
        comentarioLncId: comentario?.id || modoRef.current.comentarioLncId,
      });
    }
  }, [avanzarModo, avisarCambio, comentarioPrevio, config?.faseNumeroErrado, guardarResultado, intentoActual, registrarCierreManual, telnyx]);

  const intentarOtraVez = useCallback(async () => {
    const lead = sesionRef.current?.lead;
    if (!lead) return;
    if (!puedeIntentarOtraVez({
      origen: sesionRef.current?.origen,
      status: telnyx?.status,
      intentosSesion: sesionRef.current?.intentosSesion,
      maxIntentos: config?.intentosPorContacto || 2,
      bloqueado: sesionRef.current?.resultado === 'numero_errado',
    })) return;
    sacarVentanaDesdeGesto();
    await llamarLead({
      telefono: lead.telefono,
      nombre: lead.nombre,
      cardId: lead.card_id,
    });
  }, [config?.intentosPorContacto, llamarLead, sacarVentanaDesdeGesto, telnyx?.status]);

  const consumirComentarioAReemplazar = useCallback(() => {
    const id = comentarioAReemplazarRef.current;
    setComentarioAReemplazar(null);
    return id;
  }, []);

  useEffect(() => {
    if (!telnyx?.leadCardId || !telnyx.visible) return;
    if (sesionRef.current?.lead?.card_id === telnyx.leadCardId) return;
    iniciarSesion(telnyx.leadCardId, modoRef.current?.activo ? 'llamadas' : 'gestion');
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

  const sincronizarNuevosEnVivo = useCallback(async () => {
    if (!cicloUsuario) return;
    try {
      await asegurarNuevosHoy();
    } catch {
      // Si el alta en vivo todavía no está, la cola se relee igual.
    }
    avisarCambio();
    const actual = modoRef.current;
    if (!actual?.activo || esModoLista(actual)) return;
    try {
      const pendientes = await cargarNuevosPendientes({
        comercial: comercialDeModo({
          comercialCola: actual.comercialCola,
          puedeVerTodos,
          userEmail,
        }),
        puedeVerTodos,
        userEmail,
        zona: config?.zona,
        finJornadaMin: config?.finJornadaMin,
      });
      const vigente = modoRef.current;
      if (!vigente?.activo || esModoLista(vigente)) return;
      const cola = fusionarColaModo(vigente.cola, vigente.indice, pendientes);
      if (cola === vigente.cola) return;
      const modoNuevo = { ...vigente, cola };
      modoRef.current = modoNuevo;
      setModo(modoNuevo);
    } catch (error) {
      console.error('No se pudieron sumar los leads nuevos a la cola:', error);
    }
  }, [avisarCambio, cicloUsuario, config?.finJornadaMin, config?.zona, puedeVerTodos, userEmail]);

  useEffect(() => {
    if (!cicloUsuario) return undefined;
    let timer = null;
    const pedir = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        sincronizarNuevosEnVivo();
      }, 300);
    };
    sincronizarNuevosEnVivo();
    const id = setInterval(sincronizarNuevosEnVivo, 5000);
    const canal = supabase
      .channel('llamadas-nuevos-en-vivo')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'llamadas_ciclo',
      }, pedir)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'llamadas_contacto',
      }, pedir)
      .subscribe();
    return () => {
      clearTimeout(timer);
      clearInterval(id);
      supabase.removeChannel(canal);
    };
  }, [cicloUsuario, sincronizarNuevosEnVivo]);

  const value = useMemo(() => ({
    config,
    cicloUsuario,
    modo,
    sesion,
    revision,
    listaCambio,
    comentarioAReemplazar,
    consumirComentarioAReemplazar,
    llamarLead,
    iniciarModo,
    cancelarModo,
    reanudarModo,
    statusLlamada: telnyx?.status,
    widgetLlamadaVisible: Boolean(telnyx?.visible),
  }), [
    config,
    cicloUsuario,
    modo,
    sesion,
    revision,
    listaCambio,
    comentarioAReemplazar,
    consumirComentarioAReemplazar,
    llamarLead,
    iniciarModo,
    cancelarModo,
    reanudarModo,
    telnyx?.status,
    telnyx?.visible,
  ]);

  const ventana = ventanaPorMinutos(partesBogota(ahora).minutos);
  const cuentaModo = cuentaJornada(ventana.id, partesBogota(ahora).fecha, ahora);
  const origen = sesion?.origen || (modo?.activo ? 'llamadas' : 'gestion');
  const enCurso = llamadaSigueEnCurso(telnyx?.status);
  const mostrarReanudarEnPagina = Boolean(cicloUsuario)
    && puedeReanudarModo({
      modoActivo: modo?.activo,
      pausado: modo?.pausado,
      status: telnyx?.status,
    })
    && !telnyx?.visible;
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
      avisoBloqueo={sesion?.resultado === 'bloqueada' ? sesion.avisoBloqueo : ''}
      origen={origen}
      mostrarCancelarModo={Boolean(modo?.activo)}
      cerrarDeshabilitado={!puedeCerrarWidget({
        modoActivo: modo?.activo,
        ultimoFueContesto: modo?.ultimoFueContesto || sesion?.resultado === 'contesto',
        resultado: sesion?.resultado,
        status: telnyx?.status,
      })}
      mostrarReanudar={!cerrandoLlamada && puedeReanudarModo({
        modoActivo: modo?.activo,
        pausado: modo?.pausado,
        status: telnyx?.status,
      })}
      clasificacionDeshabilitada={cerrandoLlamada || clasificacionCerrada({
        resultado: sesion?.resultado,
        alertaInexistente: sesion?.alertaInexistente,
      })}
      mostrarIntentarOtraVez={puedeIntentarOtraVez({
        origen,
        status: telnyx?.status,
        intentosSesion: sesion?.intentosSesion,
        maxIntentos: config?.intentosPorContacto || 2,
        bloqueado: cerrandoLlamada || sesion?.resultado === 'numero_errado' || sesion?.alertaInexistente,
      })}
      intentoTexto={
        origen === 'llamadas' && modo?.activo
          ? `Intento ${modo.intento}`
          : (sesion?.intentosSesion ? `Intento ${Math.min((sesion.intentosSesion || 0) + (enCurso ? 1 : 0), config?.intentosPorContacto || 2)}` : (enCurso ? 'Intento 1' : ''))
      }
      faltanTexto={modo?.activo ? `${Math.max(0, (modo.cola?.length || 0) - modo.indice)} leads en cola` : ''}
      countdown={modo?.activo && modo?.tipo !== 'lista' ? cuentaModo.restante : ''}
      onMute={telnyx?.toggleMute}
      onColgar={colgarYPausar}
      onCerrar={cerrarDesdeVentanita}
      onContesto={marcarContesto}
      onNoContesto={() => marcarResultadoYSeguir('no_contesto')}
      onBuzon={() => marcarResultadoYSeguir('buzon')}
      onNumeroErrado={() => marcarResultadoYSeguir('numero_errado')}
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
      {mostrarReanudarEnPagina ? (
        <button
          type="button"
          onClick={reanudarModo}
          className="fixed bottom-5 right-5 z-[90] rounded-xl bg-[#1717AF] px-4 py-2.5 text-sm font-medium text-white shadow-xl hover:bg-[#02214A]"
        >
          Reanudar modo llamada
        </button>
      ) : null}
    </CicloLlamadaContext.Provider>
  );
}
