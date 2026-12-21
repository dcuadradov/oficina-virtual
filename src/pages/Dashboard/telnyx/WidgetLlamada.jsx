import React from 'react';
import { Mic, MicOff, Phone, PhoneOff, PictureInPicture2, SquareArrowOutUpRight } from 'lucide-react';
import { etiquetaEstado } from './estadoLlamada';

export default function WidgetLlamada({
  status,
  enCurso,
  errorMensaje,
  leadNombre,
  leadTelefono,
  muted,
  duracion,
  puedeVolver,
  puedeSacarVentana,
  enVentana = false,
  onMute,
  onColgar,
  onVolver,
  onSacarVentana,
  onCerrarError,
}) {
  if (status === 'error' && errorMensaje) {
    return (
      <div className={`${enVentana ? '' : 'fixed bottom-5 right-5 z-[90]'} w-[min(92vw,18.5rem)] rounded-2xl border border-rose-200 bg-white px-4 py-3 shadow-xl`}>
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

  if (!enCurso) return null;

  return (
    <div
      className={`${
        enVentana
          ? 'h-full w-full'
          : 'fixed bottom-5 right-5 z-[90] w-[min(92vw,18.5rem)] shadow-xl'
      } rounded-2xl border border-[#1717AF]/20 bg-white p-3`}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-[#1717AF] text-white">
          <Phone size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-800">{leadNombre}</p>
          <p className="truncate text-xs text-slate-500">
            {etiquetaEstado(status)}
            {duracion ? ` · ${duracion}` : ''}
          </p>
          {leadTelefono ? (
            <p className="truncate text-[11px] text-slate-400">{leadTelefono}</p>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onMute}
          className={`rounded-xl p-2 ${muted ? 'bg-slate-800 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
          title={muted ? 'Activar micrófono' : 'Silenciar'}
        >
          {muted ? <MicOff size={18} /> : <Mic size={18} />}
        </button>
        <button
          type="button"
          onClick={onVolver}
          disabled={!puedeVolver}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-2 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300"
          title="Volver a la oficina y abrir la ficha del lead"
        >
          <SquareArrowOutUpRight size={14} />
          Volver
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
        <button
          type="button"
          onClick={onColgar}
          className="rounded-xl bg-rose-600 p-2 text-white hover:bg-rose-700"
          title="Colgar"
        >
          <PhoneOff size={18} />
        </button>
      </div>
    </div>
  );
}
