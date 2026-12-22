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
import { formatearDuracion, llamadaEnCurso } from './estadoLlamada';
import {
  abrirVentanaPip,
  cerrarVentanaPip,
  soportaPipDocumento,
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
  const callRef = useRef(null);
  const audioRef = useRef(null);
  const ocupadoRef = useRef(false);
  const abrirLeadRef = useRef(null);
  const leadCardIdRef = useRef('');
  const pipRaizRef = useRef(null);
  const [status, setStatus] = useState('idle');
  const [muted, setMuted] = useState(false);
  const [leadNombre, setLeadNombre] = useState('');
  const [leadTelefono, setLeadTelefono] = useState('');
  const [leadCardId, setLeadCardId] = useState('');
  const [errorMensaje, setErrorMensaje] = useState('');
  const [startedAt, setStartedAt] = useState(null);
  const [ahora, setAhora] = useState(0);
  const [pipRaiz, setPipRaiz] = useState(null);

  const enCurso = llamadaEnCurso(status);
  const mutedRef = useRef(muted);
  const enCursoRef = useRef(enCurso);
  const leadNombreRef = useRef(leadNombre);

  useEffect(() => {
    mutedRef.current = muted;
    enCursoRef.current = enCurso;
    leadNombreRef.current = leadNombre;
    leadCardIdRef.current = leadCardId;
  }, [muted, enCurso, leadNombre, leadCardId]);

  useEffect(() => {
    if (!enCurso || !startedAt) return undefined;
    const id = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [enCurso, startedAt]);

  const cerrarPip = useCallback(() => {
    pipRaizRef.current = null;
    setPipRaiz(null);
    cerrarVentanaPip();
  }, []);

  const limpiarLlamada = useCallback(() => {
    callRef.current = null;
    ocupadoRef.current = false;
    setMuted(false);
    setStartedAt(null);
    setStatus('idle');
    cerrarPip();
    limpiarMediaSesionLlamada();
  }, [cerrarPip]);

  const colgar = useCallback(() => {
    const call = callRef.current;
    try {
      call?.hangup?.();
    } catch {
      // Telnyx a veces ya cerró la pierna.
    }
    limpiarLlamada();
  }, [limpiarLlamada]);

  const aplicarEstado = useCallback((state) => {
    if (state === 'requesting' || state === 'trying' || state === 'early') {
      setStatus('marcando');
      return;
    }
    if (state === 'ringing') {
      setStatus('sonando');
      return;
    }
    if (state === 'active') {
      setStatus('activa');
      return;
    }
    if (state === 'hangup' || state === 'destroy' || state === 'purge') {
      limpiarLlamada();
    }
  }, [limpiarLlamada]);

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
        client = new TelnyxRTC({ login_token: token });
        if (audioRef.current) client.remoteElement = audioRef.current;
        client.enableMicrophone();
        client.on('telnyx.notification', (notification) => {
          const state = notification?.call?.state;
          if (notification?.type === 'callUpdate' && state) aplicarEstado(state);
        });
        const ready = esperarReady(client);
        client.connect();
        await ready;
        clientRef.current = client;
      } else if (typeof client.updateToken === 'function') {
        client.updateToken(token);
      }

      const call = client.newCall({
        destinationNumber: destino,
        callerNumber: callerNumber || undefined,
        audio: true,
        remoteElement: audioRef.current || undefined,
      });
      callRef.current = call;
      setStatus('marcando');
    } catch (err) {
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

  const volverAlLead = useCallback(async () => {
    try {
      window.focus();
    } catch {
      // el navegador puede negar el foco
    }
    cerrarPip();
    const cardId = leadCardIdRef.current;
    if (cardId && abrirLeadRef.current) {
      await abrirLeadRef.current(cardId);
    }
  }, [cerrarPip]);

  const sacarVentana = useCallback(async () => {
    if (!enCursoRef.current || !soportaPipDocumento()) return;
    if (ventanaPipAbierta() && pipRaizRef.current) return;

    try {
      const { pipWindow, raiz } = await abrirVentanaPip();
      pipRaizRef.current = raiz;
      setPipRaiz(raiz);
      pipWindow.addEventListener('pagehide', () => {
        pipRaizRef.current = null;
        setPipRaiz(null);
      }, { once: true });
    } catch {
      // Sin gesto de usuario, o Chrome negó la ventana.
    }
  }, []);

  useEffect(() => {
    if (!enCurso) {
      limpiarMediaSesionLlamada();
      return undefined;
    }

    activarMediaSesionLlamada({
      nombre: leadNombreRef.current,
      muted: mutedRef.current,
      onPip: sacarVentana,
      onColgar: colgar,
      onMute: toggleMute,
    });

    return () => limpiarMediaSesionLlamada();
  }, [enCurso, sacarVentana, colgar, toggleMute]);

  useEffect(() => {
    if (!enCurso) return;
    actualizarMediaSesionLlamada({ nombre: leadNombre, muted });
  }, [enCurso, muted, leadNombre]);

  useEffect(() => () => {
    try {
      callRef.current?.hangup?.();
      clientRef.current?.disconnect?.();
    } catch {
      // desmontaje
    }
    cerrarVentanaPip();
    limpiarMediaSesionLlamada();
  }, []);

  const value = useMemo(() => ({
    enCurso,
    llamar,
    registrarAbrirLead,
  }), [enCurso, llamar, registrarAbrirLead]);

  const widgetProps = {
    status,
    enCurso,
    errorMensaje,
    leadNombre,
    leadTelefono,
    muted,
    duracion: startedAt ? formatearDuracion(Math.max(0, ahora - startedAt)) : '00:00',
    puedeVolver: Boolean(leadCardId),
    puedeSacarVentana: soportaPipDocumento(),
    onMute: toggleMute,
    onColgar: colgar,
    onVolver: volverAlLead,
    onSacarVentana: sacarVentana,
    onCerrarError: () => {
      setErrorMensaje('');
      setStatus('idle');
    },
  };

  return (
    <TelnyxLlamadaContext.Provider value={value}>
      <audio ref={audioRef} autoPlay className="hidden" />
      {children}
      {pipRaiz
        ? createPortal(<WidgetLlamada {...widgetProps} enVentana />, pipRaiz)
        : <WidgetLlamada {...widgetProps} />}
    </TelnyxLlamadaContext.Provider>
  );
}
