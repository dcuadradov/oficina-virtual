import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { supabase } from '../../../../supabaseClient';
import { cargarLeadsDeLista, mensajeErrorLista } from './listasApi';
import {
  etiquetaEstadoLista,
  etiquetaUsosLista,
  puedeCaducarLista,
  puedeVolverALlamar,
  resumenFiltrosLista,
  tituloLista,
} from './listasLlamadas';

function fechaCorta(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('es-CO', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ModalHistorialListas({
  abierto,
  onClose,
  listas = [],
  listaActiva = null,
  errorCarga = '',
  modoListaActivo = false,
  onVolverALlamar,
  onCaducar,
}) {
  const [elegida, setElegida] = useState(null);
  const [filas, setFilas] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [reactivando, setReactivando] = useState(false);
  const [caducando, setCaducando] = useState(false);

  useEffect(() => {
    if (!abierto) {
      setElegida(null);
      setFilas([]);
      setError('');
      setCaducando(false);
      return;
    }
    setElegida((prev) => prev || listaActiva || listas[0] || null);
  }, [abierto, listaActiva, listas]);

  useEffect(() => {
    if (!elegida) return undefined;
    let vivo = true;
    setCargando(true);
    cargarLeadsDeLista(supabase, elegida)
      .then((rows) => {
        if (!vivo) return;
        setFilas(rows);
        setError('');
      })
      .catch((err) => {
        if (!vivo) return;
        setFilas([]);
        setError(mensajeErrorLista(err));
      })
      .finally(() => {
        if (vivo) setCargando(false);
      });
    return () => { vivo = false; };
  }, [elegida]);

  if (!abierto) return null;

  const volver = async () => {
    if (!elegida || reactivando) return;
    setReactivando(true);
    setError('');
    try {
      await onVolverALlamar?.(elegida);
    } catch (err) {
      setError(mensajeErrorLista(err));
    } finally {
      setReactivando(false);
    }
  };

  const caducar = async () => {
    if (!elegida || caducando) return;
    setCaducando(true);
    setError('');
    try {
      await onCaducar?.(elegida);
    } catch (err) {
      setError(mensajeErrorLista(err));
    } finally {
      setCaducando(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div
        className="relative flex h-[min(720px,calc(100vh-2rem))] w-[min(768px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-800">Historial de listas</h3>
            <p className="mt-0.5 text-xs text-slate-500">Consulta una lista, cadúcala si está en curso o vuelve a llamarla desde cero.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[240px_1fr]">
          <div className="overflow-y-auto border-b border-slate-100 md:border-b-0 md:border-r">
            {errorCarga ? (
              <p className="px-5 py-8 text-sm text-rose-500">{errorCarga}</p>
            ) : listas.length === 0 ? (
              <p className="px-5 py-8 text-sm text-slate-400">Todavía no hay listas.</p>
            ) : (
              listas.map((lista) => (
                <button
                  key={lista.id}
                  type="button"
                  onClick={() => setElegida(lista)}
                  className={`w-full px-5 py-3 text-left transition-colors ${
                    elegida?.id === lista.id ? 'bg-[#1717AF]/10' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="truncate text-sm font-medium text-[#02214A]">{tituloLista(lista)}</div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {fechaCorta(lista.created_at)}
                    {` · ${lista.estado === 'activa' ? 'En curso' : 'Terminada'}`}
                    {lista.cantidad ? ` · ${lista.cantidad} leads` : ''}
                    {` · ${etiquetaUsosLista(lista.pasada_actual)}`}
                  </div>
                  <div className="mt-1 truncate text-[11px] text-slate-400">
                    {resumenFiltrosLista(lista.filtros || {})}
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="flex min-h-0 flex-col">
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {!elegida ? (
                <p className="py-10 text-center text-sm text-slate-400">Elige una lista para ver sus leads.</p>
              ) : cargando ? (
                <p className="py-10 text-center text-sm text-slate-400">Cargando leads…</p>
              ) : (
                <>
                  <div className="mb-3">
                    <div className="text-sm font-medium text-[#02214A]">{tituloLista(elegida)}</div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {fechaCorta(elegida.created_at)}
                      {` · ${etiquetaUsosLista(elegida.pasada_actual)}`}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{resumenFiltrosLista(elegida.filtros || {})}</p>
                  </div>
                  <div className="space-y-2">
                    {filas.map((fila) => (
                      <div
                        key={fila.id}
                        className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-3 py-2.5"
                      >
                        <div>
                          <div className="text-sm font-medium text-[#02214A]">{fila.lead?.nombre || fila.lead_id}</div>
                          <div className="text-xs text-slate-400">{fila.lead?.telefono || 'Sin teléfono'}</div>
                        </div>
                        <span className="text-xs font-medium text-slate-500">{etiquetaEstadoLista(fila.estado)}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
              {error ? <p className="mt-3 text-sm text-rose-500">{error}</p> : null}
            </div>

            {elegida ? (
              <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-5 py-4">
                {elegida.estado === 'activa' ? (
                  <button
                    type="button"
                    onClick={caducar}
                    disabled={!puedeCaducarLista({ lista: elegida, modoListaActivo }) || caducando}
                    className={`rounded-xl px-4 py-2.5 text-sm font-medium transition-all duration-200 ${
                      puedeCaducarLista({ lista: elegida, modoListaActivo }) && !caducando
                        ? 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                        : 'cursor-not-allowed bg-slate-100 text-slate-400'
                    }`}
                  >
                    {caducando ? 'Caducando…' : 'Caducar lista'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={volver}
                    disabled={!puedeVolverALlamar({ lista: elegida, listaActiva }) || reactivando}
                    className={`rounded-xl px-4 py-2.5 text-sm font-medium transition-all duration-200 ${
                      puedeVolverALlamar({ lista: elegida, listaActiva }) && !reactivando
                        ? 'bg-[#1717AF] text-white hover:bg-[#02214A]'
                        : 'cursor-not-allowed bg-slate-100 text-slate-400'
                    }`}
                  >
                    {reactivando ? 'Preparando…' : 'Volver a llamar'}
                  </button>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
