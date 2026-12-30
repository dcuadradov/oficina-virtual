import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { TelnyxRTC } from '@telnyx/webrtc';
import { formatPhone } from '../copyContacts';
import { pedirTokenTelnyx } from './pedirToken';
import {
  estadoUiDesdeTelnyx,
  eventoDeLlamadaActual,
  formatearDuracion,
  llamadaEnCurso,
  llamadaVisible,
  puedeMarcarTerminada,
} from './estadoLlamada';
import { avisoBloqueoTelnyx } from './resultadoLlamada';
import {
  abrirVentanaPip,
  cerrarVentanaPip,
  soportaPipDocumento,
  TAMANO_PIP_CLASIFICADO,
  ventanaPipAbierta,
} from './pipLlamada';
import {
  activarMediaSesionLlamada,
  actualizarMediaSesionLlamada,
  limpiarMediaSesionLlamada,
} from './mediaSesionLlamada';
import WidgetLlamada from './WidgetLlamada';
import { TelnyxLlamadaContext } from './telnyxLlamadaContext';

const MENSAJES = {
  sin_sesion: 'Vuelve a entrar para llamar',
  sin_credential: 'Tu usuario no está habilitado para llamar',
  token_fallo: 'No se pudo pedir el token de llamada',
  sin_telefono: 'Este lead no tiene teléfono',
  ocupado: 'Ya hay una llamada en curso',
  conectar: 'No se pudo conectar con Telnyx',
};

function esperarReady(client, ms = 15000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('conectar')), ms);
    client.on('telnyx.ready', () => {
      clearTimeout(t);
      resolve();
    });
    client.on('telnyx.error', (error) => {
      clearTimeout(t);
      reject(error instanceof Error ? error : new Error('conectar'));
    });
  });
}

export function TelnyxLlamadaProvider({ children }) {
  const clientRef = useRef(null);
  const tokenClienteRef = useRef('');
  const callRef = useRef(null);
  const audioRef = useRef(null);
  const ocupadoRef = useRef(false);
  const abrirLeadRef = useRef(null);
  const leadCardIdRef = useRef('');
  const pipRaizRef = useRef(null);
  const retenerRef = useRef(false);
  const colgoAppRef = useRef(false);
  const llegoActiveRef = useRef(false);
  const cierreRef = useRef(null);
  const onCierreRef = useRef(null);
  const onCierreVentanitaRef = useRef(null);
  const cierrePipPorLaAppRef = useRef(false);
  const cerradoManualRef = useRef(false);
  const cierreNotificadoRef = useRef(false);
  const turnoRef = useRef(0);
  const [status, setStatus] = useState('idle');
  const [ultimoCierre, setUltimoCierre] = useState(null);
  const [retenerAlColgar, setRetenerAlColgarState] = useState(false);
  const [muted, setMuted] = useState(false);
  const [leadNombre, setLeadNombre] = useState('');
  const [leadTelefono, setLeadTelefono] = useState('');
  const [leadCardId, setLeadCardId] = useState('');
  const [errorMensaje, setErrorMensaje] = useState('');
  const [startedAt, setStartedAt] = useState(null);
  const [ahora, setAhora] = useState(0);
  const [pipRaiz, setPipRaiz] = useState(null);

  const enCurso = llamadaEnCurso(status);
  const visible = llamadaVisible(status);
  const mutedRef = useRef(muted);
  const enCursoRef = useRef(enCurso);
  const visibleRef = useRef(visible);
  const leadNombreRef = useRef(leadNombre);

  useEffect(() => {
    mutedRef.current = muted;
    enCursoRef.current = enCurso;
    visibleRef.current = visible;
    leadNombreRef.current = leadNombre;
    leadCardIdRef.current = leadCardId;
  }, [muted, enCurso, visible, leadNombre, leadCardId]);

  useEffect(() => {
    if (!enCurso || !startedAt) return undefined;
    const id = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [enCurso, startedAt]);

  const cerrarPip = useCallback(() => {
    cierrePipPorLaAppRef.current = true;
    pipRaizRef.current = null;
    setPipRaiz(null);
    cerrarVentanaPip();
  }, []);

  const limpiarLlamada = useCallback(() => {
    turnoRef.current += 1;
    cerradoManualRef.current = true;
    cierreNotificadoRef.current = true;
    callRef.current = null;
    ocupadoRef.current = false;
    colgoAppRef.current = false;
    llegoActiveRef.current = false;
    cierreRef.current = null;
    setMuted(false);
    setStartedAt(null);
    setUltimoCierre(null);
    setStatus('idle');
    cerrarPip();
    limpiarMediaSesionLlamada();
  }, [cerrarPip]);

  const marcarTerminada = useCallback((call) => {
    if (!puedeMarcarTerminada({
      cerradoManual: cerradoManualRef.current,
      cierreNotificado: cierreNotificadoRef.current,
      call,
      callActual: callRef.current,
    })) return;
    cierreNotificadoRef.current = true;
    const cierre = {
      cause: call?.cause || cierreRef.current?.cause || '',
      causeCode: call?.causeCode ?? cierreRef.current?.causeCode ?? null,
      sipCode: call?.sipCode || cierreRef.current?.sipCode || '',
      sipReason: call?.sipReason || cierreRef.current?.sipReason || '',
      llegoActive: llegoActiveRef.current,
      colgoApp: colgoAppRef.current,
    };
    cierreRef.current = cierre;
    setUltimoCierre(cierre);
    callRef.current = null;
    ocupadoRef.current = false;
    setMuted(false);
    if (retenerRef.current) {
      setStatus('terminada');
      onCierreRef.current?.(cierre);
      return;
    }
    limpiarLlamada();
    const aviso = avisoBloqueoTelnyx(cierre);
    if (aviso) {
      setErrorMensaje(aviso);
      setStatus('error');
    }
  }, [limpiarLlamada]);

  const colgar = useCallback(() => {
    const call = callRef.current;
    turnoRef.current += 1;
    colgoAppRef.current = true;
    try {
      call?.hangup?.();
    } catch {
      // Telnyx a veces ya cerró la pierna.
    }
    if (retenerRef.current) {
      marcarTerminada(call);
      return;
    }
    limpiarLlamada();
  }, [limpiarLlamada, marcarTerminada]);

  const aplicarEstado = useCallback((state, call) => {
    if (!eventoDeLlamadaActual(call, callRef.current)) return;
    const ui = estadoUiDesdeTelnyx(state);
    if (ui === 'marcando' || ui === 'sonando') {
      setStatus(ui);
      return;
    }
    if (ui === 'activa') {
      llegoActiveRef.current = true;
      setStatus('activa');
      return;
    }
    if (state === 'hangup' || state === 'destroy' || state === 'purge') {
      if (call) {
        cierreRef.current = {
          cause: call.cause || '',
          causeCode: call.causeCode ?? null,
          sipCode: call.sipCode || '',
          sipReason: call.sipReason || '',
        };
      }
      marcarTerminada(call);
    }
  }, [marcarTerminada]);

  const llamar = useCallback(async ({ telefono, nombre, cardId } = {}) => {
    const destino = formatPhone(telefono);
    if (!destino) {
      setErrorMensaje(MENSAJES.sin_telefono);
      setStatus('error');
      return;
    }
    if (ocupadoRef.current) {
      setErrorMensaje(MENSAJES.ocupado);
      return;
    }
    ocupadoRef.current = true;
    turnoRef.current += 1;
    const turno = turnoRef.current;
    cerradoManualRef.current = false;
    cierreNotificadoRef.current = false;
    colgoAppRef.current = false;
    llegoActiveRef.current = false;
    cierreRef.current = null;
    visibleRef.current = true;
    setUltimoCierre(null);

    setErrorMensaje('');
    setLeadNombre(nombre || destino);
    setLeadTelefono(destino);
    setLeadCardId(cardId ? String(cardId) : '');
    setStatus('conectando');
    setStartedAt(Date.now());
    setAhora(Date.now());

    try {
      const { token, callerNumber } = await pedirTokenTelnyx();
      let client = clientRef.current;
      if (!client) {
        client = new TelnyxRTC({
          login_token: token,
          earlySdpAnswer: true,
          ringbackFile: '/ringback.wav',
        });
        if (audioRef.current) client.remoteElement = audioRef.current;
        client.enableMicrophone();
        client.on('telnyx.notification', (notification) => {
          const state = notification?.call?.state;
          if (notification?.type === 'callUpdate' && state) aplicarEstado(state, notification.call);
        });
        const ready = esperarReady(client);
        client.connect();
        await ready;
        clientRef.current = client;
      } else if (typeof client.updateToken === 'function' && token !== tokenClienteRef.current) {
        client.updateToken(token);
      }
      tokenClienteRef.current = token;
      // Colgaron mientras conectaba: esta llamada ya no debe salir.
      if (turno !== turnoRef.current) return;

      const call = client.newCall({
        destinationNumber: destino,
        callerNumber: callerNumber || undefined,
        audio: true,
        remoteElement: audioRef.current || undefined,
      });
      callRef.current = call;
      setStatus('marcando');
    } catch (err) {
      if (turno !== turnoRef.current) return;
      ocupadoRef.current = false;
      setStatus('error');
      setErrorMensaje(MENSAJES[err?.code] || MENSAJES.conectar);
      callRef.current = null;
    }
  }, [aplicarEstado]);

  const toggleMute = useCallback(() => {
    const call = callRef.current;
    if (!call) return;
    const estabaMute = mutedRef.current;
    if (estabaMute) call.unmuteAudio?.();
    else call.muteAudio?.();
    mutedRef.current = !estabaMute;
    setMuted(!estabaMute);
  }, []);

  const registrarAbrirLead = useCallback((fn) => {
    abrirLeadRef.current = typeof fn === 'function' ? fn : null;
  }, []);

  const enfocarOficina = useCallback(() => {
    try {
      window.focus();
    } catch {
      // el navegador puede negar el foco
    }
  }, []);

  const traerAlFrente = useCallback(() => {
    enfocarOficina();
    cerrarPip();
  }, [cerrarPip, enfocarOficina]);

  const volverAlLead = useCallback(async () => {
    traerAlFrente();
    const cardId = leadCardIdRef.current;
    if (cardId && abrirLeadRef.current) {
      await abrirLeadRef.current(cardId);
    }
  }, [traerAlFrente]);

  const sacarVentana = useCallback(async ({ desdeGesto = false } = {}) => {
    if ((!visibleRef.current && !desdeGesto) || !soportaPipDocumento()) return;
    if (ventanaPipAbierta() && pipRaizRef.current) return;

    try {
      const { pipWindow, raiz } = await abrirVentanaPip(
        retenerRef.current ? TAMANO_PIP_CLASIFICADO : undefined,
      );
      cierrePipPorLaAppRef.current = false;
      pipRaizRef.current = raiz;
      setPipRaiz(raiz);
      pipWindow.addEventListener('pagehide', () => {
        const porLaApp = cierrePipPorLaAppRef.current;
        cierrePipPorLaAppRef.current = false;
        pipRaizRef.current = null;
        setPipRaiz(null);
        if (!porLaApp) onCierreVentanitaRef.current?.();
      }, { once: true });
    } catch {
      // Sin gesto de usuario, o Chrome negó la ventana.
    }
  }, []);

  useEffect(() => {
    if (!visible) {
      limpiarMediaSesionLlamada();
      return undefined;
    }

    activarMediaSesionLlamada({
      nombre: leadNombreRef.current,
      muted: mutedRef.current,
      onPip: sacarVentana,
      onColgar: () => {
        if (enCursoRef.current) colgar();
      },
      onMute: toggleMute,
    });

    return () => limpiarMediaSesionLlamada();
  }, [visible, status, sacarVentana, colgar, toggleMute]);

  useEffect(() => {
    if (!visible) return;
    actualizarMediaSesionLlamada({ nombre: leadNombre, muted });
  }, [visible, muted, leadNombre]);

  useEffect(() => () => {
    try {
      callRef.current?.hangup?.();
      clientRef.current?.disconnect?.();
      tokenClienteRef.current = '';
    } catch {
      // desmontaje
    }
    cerrarVentanaPip();
    limpiarMediaSesionLlamada();
  }, []);

  const setRetenerAlColgar = useCallback((valor) => {
    retenerRef.current = Boolean(valor);
    setRetenerAlColgarState(Boolean(valor));
  }, []);

  const registrarCierre = useCallback((fn) => {
    onCierreRef.current = typeof fn === 'function' ? fn : null;
  }, []);

  const registrarCierreVentanita = useCallback((fn) => {
    onCierreVentanitaRef.current = typeof fn === 'function' ? fn : null;
  }, []);

  const value = useMemo(() => ({
    enCurso,
    visible,
    status,
    muted,
    leadNombre,
    leadTelefono,
    leadCardId,
    ultimoCierre,
    retenerAlColgar,
    errorMensaje,
    startedAt,
    ahora,
    pipRaiz,
    llamar,
    colgar,
    toggleMute,
    volverAlLead,
    traerAlFrente,
    enfocarOficina,
    sacarVentana,
    limpiarLlamada,
    setRetenerAlColgar,
    registrarCierre,
    registrarCierreVentanita,
    registrarAbrirLead,
  }), [
    enCurso,
    visible,
    status,
    muted,
    leadNombre,
    leadTelefono,
    leadCardId,
    ultimoCierre,
    retenerAlColgar,
    errorMensaje,
    startedAt,
    ahora,
    pipRaiz,
    llamar,
    colgar,
    toggleMute,
    volverAlLead,
    traerAlFrente,
    enfocarOficina,
    sacarVentana,
    limpiarLlamada,
    setRetenerAlColgar,
    registrarCierre,
    registrarCierreVentanita,
    registrarAbrirLead,
  ]);

  const widgetProps = {
    status,
    enCurso: visible,
    errorMensaje,
    leadNombre,
    leadTelefono,
    muted,
    duracion: startedAt ? formatearDuracion(Math.max(0, ahora - startedAt)) : '00:00',
    puedeVolver: Boolean(leadCardId),
    onMute: toggleMute,
    onColgar: colgar,
    onVolver: volverAlLead,
    onCerrarError: () => {
      setErrorMensaje('');
      setStatus('idle');
      cerrarPip();
    },
  };

  return (
    <TelnyxLlamadaContext.Provider value={value}>
      <audio ref={audioRef} autoPlay playsInline className="hidden" />
      {children}
      {!retenerAlColgar && (pipRaiz
        ? createPortal(<WidgetLlamada {...widgetProps} enVentana />, pipRaiz)
        : <WidgetLlamada {...widgetProps} />)}
    </TelnyxLlamadaContext.Provider>
  );
}
