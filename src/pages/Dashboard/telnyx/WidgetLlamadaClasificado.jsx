import React from 'react';
import { Mic, MicOff, Phone, PhoneOff, X } from 'lucide-react';
import { etiquetaEstado } from './estadoLlamada';

export default function WidgetLlamadaClasificado({
  status,
  visible,
  errorMensaje,
  leadNombre,
  leadTelefono,
  muted,
  duracion,
  enVentana = false,
  alertaInexistente = false,
  avisoBloqueo = '',
  intentoTexto = '',
  countdown = '',
  faltanTexto = '',
  origen = 'gestion',
  mostrarCancelarModo = false,
  cancelarDeshabilitado = false,
  mostrarReanudar = false,
  mostrarIntentarOtraVez = false,
  clasificacionDeshabilitada = false,
  onMute,
  onColgar,
  onCerrar,
  onContesto,
  onNoContesto,
  onBuzon,
  onNumeroErrado,
  onIntentarOtraVez,
  onReanudar,
  onCancelarModo,
  onCerrarError,
}) {
  if (status === 'error' && errorMensaje) {
    return (
      <div className={`${enVentana ? 'h-full w-full rounded-none border-0' : 'fixed bottom-5 right-5 z-[90] w-[min(92vw,22rem)] rounded-2xl border border-rose-200 shadow-xl'} bg-white px-4 py-3`}>
        <p className="text-sm text-rose-700">{errorMensaje}</p>
        <button
          type="button"
          onClick={onCerrarError}
          className="mt-2 text-xs font-medium text-slate-500 hover:text-slate-800"
        >
          Cerrar
        </button>
      </div>
    );
  }

  if (!visible) return null;

  const terminada = status === 'terminada';
  const enLlamadas = origen === 'llamadas';
  const botonSecundario = 'rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:border-slate-100 disabled:bg-slate-50 disabled:text-slate-300';
  const botonPrimario = 'mt-2 w-full rounded-xl bg-[#1717AF] px-2 py-2 text-xs font-medium text-white hover:bg-[#02214A]';

  return (
    <div
      className={`${
        enVentana
          ? 'h-full w-full overflow-hidden rounded-none border-0'
          : 'fixed bottom-5 right-5 z-[90] w-[min(92vw,22rem)] overflow-hidden rounded-2xl border border-[#1717AF]/20 shadow-xl'
      } bg-white p-3`}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-[#1717AF] text-white">
          <Phone size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-800">{leadNombre}</p>
          <p className="truncate text-xs text-slate-500">
            {terminada ? 'Llamada terminada' : etiquetaEstado(status)}
            {duracion && !terminada ? ` · ${duracion}` : ''}
          </p>
          {leadTelefono ? (
            <p className="truncate text-[11px] text-slate-400">{leadTelefono}</p>
          ) : null}
          {intentoTexto || (enLlamadas && (faltanTexto || countdown)) ? (
            <p className="mt-1 truncate text-[11px] text-slate-500">
              {[intentoTexto, enLlamadas ? faltanTexto : '', enLlamadas ? countdown : ''].filter(Boolean).join(' · ')}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onCerrar}
          disabled={mostrarCancelarModo && cancelarDeshabilitado}
          className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"
          title="Cerrar"
        >
          <X size={16} />
        </button>
      </div>

      {alertaInexistente ? (
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Telnyx indica que este número no existe. Si es así, oprime Número errado.
        </p>
      ) : null}

      {avisoBloqueo ? (
        <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{avisoBloqueo}</p>
      ) : null}

      <div className="mt-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onMute}
          disabled={terminada}
          className={`rounded-xl p-2 disabled:cursor-not-allowed ${
            terminada
              ? 'text-slate-300'
              : muted
                ? 'bg-slate-800 text-white'
                : 'text-slate-500 hover:bg-slate-100'
          }`}
          title={terminada ? 'Micrófono' : (muted ? 'Activar micrófono' : 'Silenciar')}
        >
          {muted && !terminada ? <MicOff size={18} /> : <Mic size={18} />}
        </button>
        <button
          type="button"
          onClick={onColgar}
          disabled={terminada}
          className="ml-auto rounded-xl bg-rose-600 p-2 text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-rose-200"
          title="Colgar"
        >
          <PhoneOff size={18} />
        </button>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={onContesto}
          disabled={clasificacionDeshabilitada}
          className="rounded-xl bg-[#1717AF] px-2 py-2 text-xs font-medium text-white hover:bg-[#02214A] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
        >
          Contestó
        </button>
        <button
          type="button"
          onClick={onNoContesto}
          disabled={clasificacionDeshabilitada}
          className={botonSecundario}
        >
          No contestó
        </button>
        <button
          type="button"
          onClick={onBuzon}
          disabled={clasificacionDeshabilitada}
          className={botonSecundario}
        >
          Buzón
        </button>
        <button
          type="button"
          onClick={onNumeroErrado}
          disabled={clasificacionDeshabilitada && !alertaInexistente}
          className="rounded-xl border border-amber-200 bg-amber-50 px-2 py-2 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:cursor-not-allowed disabled:border-slate-100 disabled:bg-slate-50 disabled:text-slate-300"
        >
          Número errado
        </button>
      </div>

      {mostrarCancelarModo ? (
        <button
          type="button"
          onClick={onCancelarModo}
          disabled={cancelarDeshabilitado}
          className="mt-2 w-full rounded-xl border border-slate-200 px-2 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:border-slate-100 disabled:bg-slate-50 disabled:text-slate-300"
        >
          Cancelar modo llamada
        </button>
      ) : null}
      {mostrarReanudar ? (
        <button type="button" onClick={onReanudar} className={botonPrimario}>
          Reanudar modo llamada
        </button>
      ) : null}
      {mostrarIntentarOtraVez ? (
        <button type="button" onClick={onIntentarOtraVez} className={botonPrimario}>
          Intentar otra vez
        </button>
      ) : null}
    </div>
  );
}
