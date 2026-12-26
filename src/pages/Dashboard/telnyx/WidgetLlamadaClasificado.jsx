import React from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  PictureInPicture2,
  SquareArrowOutUpRight,
  X,
} from 'lucide-react';
import { etiquetaEstado } from './estadoLlamada';

export default function WidgetLlamadaClasificado({
  status,
  visible,
  errorMensaje,
  leadNombre,
  leadTelefono,
  muted,
  duracion,
  puedeSacarVentana,
  enVentana = false,
  alertaInexistente = false,
  mostrarBuzon = false,
  mostrarYaIntente = false,
  mostrarIntentarOtraVez = false,
  mostrarReanudar = false,
  mostrarCancelarModo = false,
  intentoTexto = '',
  countdown = '',
  faltanTexto = '',
  onMute,
  onColgar,
  onVerLead,
  onSacarVentana,
  onCerrar,
  onBuzon,
  onNumeroErrado,
  onYaIntente,
  onIntentarOtraVez,
  onReanudar,
  onCancelarModo,
  onCerrarError,
}) {
  if (status === 'error' && errorMensaje) {
    return (
      <div className={`${enVentana ? '' : 'fixed bottom-5 right-5 z-[90]'} w-[min(92vw,22rem)] rounded-2xl border border-rose-200 bg-white px-4 py-3 shadow-xl`}>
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
  const accionesClasificacion = [
    mostrarBuzon ? 'buzon' : null,
    'errado',
    mostrarYaIntente ? 'yaIntente' : null,
    mostrarCancelarModo ? 'cancelar' : null,
  ].filter(Boolean);
  const claseAccion = (indice, base) => (
    `${base}${accionesClasificacion.length % 2 === 1 && indice === accionesClasificacion.length - 1 ? ' col-span-2' : ''}`
  );

  return (
    <div
      className={`${
        enVentana
          ? 'h-full w-full'
          : 'fixed bottom-5 right-5 z-[90] w-[min(92vw,22rem)] shadow-xl'
      } rounded-2xl border border-[#1717AF]/20 bg-white p-3`}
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
          {intentoTexto || countdown || faltanTexto ? (
            <p className="mt-1 truncate text-[11px] text-slate-500">
              {[intentoTexto, faltanTexto, countdown].filter(Boolean).join(' · ')}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onCerrar}
          className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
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

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {!terminada ? (
          <button
            type="button"
            onClick={onMute}
            className={`rounded-xl p-2 ${muted ? 'bg-slate-800 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
            title={muted ? 'Activar micrófono' : 'Silenciar'}
          >
            {muted ? <MicOff size={18} /> : <Mic size={18} />}
          </button>
        ) : null}
        <button
          type="button"
          onClick={onVerLead}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-2 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <SquareArrowOutUpRight size={14} />
          Ver lead
        </button>
        {!enVentana && puedeSacarVentana ? (
          <button
            type="button"
            onClick={onSacarVentana}
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100"
            title="Sacar ventana"
          >
            <PictureInPicture2 size={18} />
          </button>
        ) : null}
        {!terminada ? (
          <button
            type="button"
            onClick={onColgar}
            className="rounded-xl bg-rose-600 p-2 text-white hover:bg-rose-700"
            title="Colgar"
          >
            <PhoneOff size={18} />
          </button>
        ) : null}
      </div>

      <div className="mt-2 grid grid-cols-2 gap-1.5">
        {mostrarBuzon ? (
          <button
            type="button"
            onClick={onBuzon}
            className={claseAccion(accionesClasificacion.indexOf('buzon'), 'rounded-xl border border-slate-200 px-2 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50')}
          >
            Buzón
          </button>
        ) : null}
        <button
          type="button"
          onClick={onNumeroErrado}
          className={claseAccion(accionesClasificacion.indexOf('errado'), 'rounded-xl border border-amber-200 bg-amber-50 px-2 py-2 text-xs font-medium text-amber-800 hover:bg-amber-100')}
        >
          Número errado
        </button>
        {mostrarYaIntente ? (
          <button
            type="button"
            onClick={onYaIntente}
            className={claseAccion(accionesClasificacion.indexOf('yaIntente'), 'rounded-xl border border-slate-200 px-2 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50')}
          >
            Ya intenté
          </button>
        ) : null}
        {mostrarCancelarModo ? (
          <button
            type="button"
            onClick={onCancelarModo}
            className={claseAccion(accionesClasificacion.indexOf('cancelar'), 'rounded-xl border border-slate-200 px-2 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50')}
          >
            Cancelar modo llamada
          </button>
        ) : null}
      </div>

      {mostrarIntentarOtraVez ? (
        <button
          type="button"
          onClick={onIntentarOtraVez}
          className="mt-2 w-full rounded-xl bg-[#1717AF] px-2 py-2 text-xs font-medium text-white hover:bg-[#02214A]"
        >
          Intentar otra vez
        </button>
      ) : null}
      {mostrarReanudar ? (
        <button
          type="button"
          onClick={onReanudar}
          className="mt-2 w-full rounded-xl bg-[#1717AF] px-2 py-2 text-xs font-medium text-white hover:bg-[#02214A]"
        >
          Reanudar modo llamada
        </button>
      ) : null}
    </div>
  );
}
