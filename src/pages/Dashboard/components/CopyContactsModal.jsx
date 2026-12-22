import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Copy, Loader2, Mail, Phone, X } from 'lucide-react';
import { detalleCanalContactos, joinForClipboard } from '../copyContacts';
import {
  asuntosUnicos,
  comentariosDeCorreo,
  correosParaPortapapeles,
  emailsDeLeads,
  leadsQueYaRecibieron,
  partirLeadsPorAsunto,
  textoAvisoCorreoExistente,
} from '../correoSeguimiento';
import { supabase } from '../../../supabaseClient';

const PAGINA = 1000;
const LOTE_IDS = 100;
const LOTE_INSERT = 200;

async function leerPaginas(armar) {
  const filas = [];
  let from = 0;
  for (;;) {
    const { data, error } = await armar().range(from, from + PAGINA - 1);
    if (error) throw error;
    const pagina = data || [];
    filas.push(...pagina);
    if (pagina.length < PAGINA) break;
    from += PAGINA;
  }
  return filas;
}

async function cargarAsuntos() {
  const filas = await leerPaginas(() => supabase
    .from('comentarios')
    .select('asunto_correo')
    .eq('correo', 'CE.')
    .not('asunto_correo', 'is', null)
    .order('created_at', { ascending: false }));
  return asuntosUnicos(filas.map((fila) => fila.asunto_correo));
}

async function cargarComentariosDeLeads(cardIds) {
  const filas = [];
  for (let i = 0; i < cardIds.length; i += LOTE_IDS) {
    const lote = cardIds.slice(i, i + LOTE_IDS);
    const pagina = await leerPaginas(() => supabase
      .from('comentarios')
      .select('lead_id, correo, asunto_correo')
      .eq('correo', 'CE.')
      .in('lead_id', lote));
    filas.push(...pagina);
  }
  return filas;
}

async function insertarComentarios(filas) {
  for (let i = 0; i < filas.length; i += LOTE_INSERT) {
    const { error } = await supabase
      .from('comentarios')
      .insert(filas.slice(i, i + LOTE_INSERT));
    if (error) throw error;
  }
}

function CanalResumen({ icon, title, detail }) {
  return (
    <div className="w-full flex items-center gap-3 rounded-2xl border border-[#1717AF] bg-[#1717AF]/5 px-4 py-3 text-[#1717AF] shadow-sm">
      <span className="w-11 h-11 rounded-2xl bg-[#1717AF] text-white flex items-center justify-center flex-shrink-0">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-slate-500">{detail}</span>
      </span>
    </div>
  );
}

function AsuntoExistenteSelect({ value, asuntos, cargando, open, onToggle, onChange, boxRef, menuRef }) {
  const etiqueta = cargando ? 'Cargando asuntos…' : (value || 'Elige un asunto');
  const [menuStyle, setMenuStyle] = useState(null);

  useEffect(() => {
    if (!open) return undefined;
    const update = () => {
      const rect = boxRef.current?.getBoundingClientRect();
      if (!rect) return;
      setMenuStyle({
        position: 'fixed',
        top: rect.bottom + 4,
        left: rect.left,
        width: rect.width,
        zIndex: 90,
      });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, boxRef]);

  return (
    <div ref={boxRef}>
      <button
        type="button"
        onClick={onToggle}
        disabled={cargando}
        className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm bg-white text-left flex items-center gap-2 focus:outline-none focus:ring-2 focus:ring-[#1717AF]/20 focus:border-[#1717AF] disabled:text-slate-400"
      >
        <span className={`flex-1 truncate ${value ? 'text-slate-700' : 'text-slate-400'}`}>{etiqueta}</span>
        <ChevronDown size={16} className={`text-slate-400 flex-shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && !cargando && menuStyle && createPortal(
        <div
          ref={menuRef}
          style={menuStyle}
          className="max-h-36 overflow-y-auto bg-white rounded-xl border border-slate-200 shadow-lg"
        >
          {asuntos.length === 0 ? (
            <p className="px-3 py-2 text-sm text-slate-400">Todavía no hay asuntos enviados</p>
          ) : (
            asuntos.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => onChange(item)}
                className={`w-full px-3 py-2 text-left text-sm transition-colors hover:bg-slate-50 ${
                  item === value ? 'bg-[#1717AF]/5 text-[#1717AF] font-medium' : 'text-slate-700'
                }`}
              >
                {item}
              </button>
            ))
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}

export default function CopyContactsModal({
  isOpen,
  onClose,
  kind = 'phone',
  loading = false,
  phones = [],
  emails = [],
  leadsCorreo = [],
  totalLeads = 0,
  leadsConTelefono = 0,
  truncated = false,
  userEmail,
  onGenerado,
}) {
  const esCorreo = kind === 'email';
  const [copied, setCopied] = useState(false);
  const [modoCorreo, setModoCorreo] = useState('nuevo');
  const [asunto, setAsunto] = useState('');
  const [asuntoElegido, setAsuntoElegido] = useState('');
  const [asuntos, setAsuntos] = useState([]);
  const [cargandoAsuntos, setCargandoAsuntos] = useState(false);
  const [comentariosCe, setComentariosCe] = useState([]);
  const [asuntosListos, setAsuntosListos] = useState(false);
  const [generando, setGenerando] = useState(false);
  const [errorCorreo, setErrorCorreo] = useState('');
  const [hecho, setHecho] = useState(false);
  const [asuntoDropdownOpen, setAsuntoDropdownOpen] = useState(false);
  const asuntoSelectRef = useRef(null);
  const asuntoMenuRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setCopied(false);
    setModoCorreo('nuevo');
    setAsunto('');
    setAsuntoElegido('');
    setErrorCorreo('');
    setHecho(false);
    setAsuntoDropdownOpen(false);
  }, [isOpen, kind]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!asuntoDropdownOpen) return undefined;
    const onPointer = (event) => {
      if (asuntoSelectRef.current?.contains(event.target)) return;
      if (asuntoMenuRef.current?.contains(event.target)) return;
      setAsuntoDropdownOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    return () => document.removeEventListener('mousedown', onPointer);
  }, [asuntoDropdownOpen]);

  useEffect(() => {
    if (!isOpen || !esCorreo || loading) return undefined;
    let cancelado = false;
    setCargandoAsuntos(true);
    setAsuntosListos(false);
    Promise.all([
      cargarAsuntos(),
      cargarComentariosDeLeads(leadsCorreo.map((lead) => lead.card_id)),
    ]).then(([lista, comentarios]) => {
      if (cancelado) return;
      setAsuntos(lista);
      setComentariosCe(comentarios);
      setAsuntosListos(true);
      setErrorCorreo('');
    }).catch((error) => {
      console.error('Error cargando correos enviados:', error);
      if (!cancelado) {
        setAsuntosListos(false);
        setErrorCorreo('No se pudieron leer los correos ya enviados');
      }
    }).finally(() => {
      if (!cancelado) setCargandoAsuntos(false);
    });
    return () => { cancelado = true; };
  }, [isOpen, esCorreo, loading, leadsCorreo]);

  const asuntoActivo = modoCorreo === 'existente' ? asuntoElegido : asunto.trim();
  const idsYa = useMemo(
    () => leadsQueYaRecibieron(comentariosCe, asuntoActivo),
    [comentariosCe, asuntoActivo],
  );
  const { pendientes, repetidos } = useMemo(
    () => partirLeadsPorAsunto(leadsCorreo, asuntoActivo ? idsYa : new Set()),
    [leadsCorreo, idsYa, asuntoActivo],
  );
  const correosPendientes = useMemo(
    () => correosParaPortapapeles(pendientes),
    [pendientes],
  );
  const emailsPendientes = useMemo(
    () => emailsDeLeads(pendientes).length,
    [pendientes],
  );

  if (!isOpen) return null;

  const canCopy = !esCorreo && !loading && phones.length > 0;
  const canGenerar = esCorreo
    && !loading
    && !cargandoAsuntos
    && asuntosListos
    && !generando
    && Boolean(asuntoActivo)
    && pendientes.length > 0;
  const mostrarAvisoExistente = esCorreo
    && modoCorreo === 'existente'
    && !hecho
    && asuntosListos
    && Boolean(asuntoActivo)
    && repetidos.length > 0;
  const mostrarResumenNuevo = esCorreo
    && modoCorreo === 'nuevo'
    && !hecho
    && asuntosListos
    && Boolean(asuntoActivo)
    && repetidos.length === 0
    && pendientes.length > 0;

  const handleCopy = async () => {
    if (!canCopy) return;
    try {
      await navigator.clipboard.writeText(joinForClipboard(phones));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('Error al copiar contactos:', error);
    }
  };

  const handleGenerar = async () => {
    if (!canGenerar) return;
    setGenerando(true);
    setErrorCorreo('');
    setAsuntoDropdownOpen(false);
    try {
      const filas = comentariosDeCorreo(pendientes, asuntoActivo, userEmail);
      await insertarComentarios(filas);
      try {
        await navigator.clipboard.writeText(correosPendientes);
        setCopied(true);
      } catch (copyError) {
        console.error('Error al copiar correos:', copyError);
        setErrorCorreo('El seguimiento quedó guardado, pero no se pudieron copiar los correos');
      }
      setComentariosCe((prev) => [
        ...prev,
        ...filas.map((fila) => ({ lead_id: fila.lead_id, correo: fila.correo, asunto_correo: fila.asunto_correo })),
      ]);
      setAsuntos((prev) => (prev.some((item) => item.toLowerCase() === asuntoActivo.toLowerCase()) ? prev : [asuntoActivo, ...prev]));
      setHecho(true);
      onGenerado?.();
    } catch (error) {
      console.error('Error generando seguimiento de correo:', error);
      setErrorCorreo('No se pudo generar el seguimiento');
    } finally {
      setGenerando(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className={`relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col ${
        esCorreo ? 'h-[min(512px,calc(100vh-2rem))]' : ''
      }`}>
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between flex-shrink-0">
          <div>
            <h3 className="text-lg font-semibold text-slate-800">{esCorreo ? 'Copiar correos' : 'Copiar teléfonos'}</h3>
            <p className="text-xs text-slate-500 mt-0.5">De los leads que cumplen los filtros actuales</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div className={`px-6 py-5 space-y-4 ${esCorreo ? 'flex-1 min-h-0 overflow-y-auto' : ''}`}>
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-slate-500">
              <Loader2 size={18} className="animate-spin" />
              <span className="text-sm">Cargando coincidencias…</span>
            </div>
          ) : (
            <>
              {esCorreo ? (
                <CanalResumen
                  icon={<Mail size={20} />}
                  title="Correo"
                  detail={detalleCanalContactos({ contactos: emails.length, leads: leadsCorreo.length, tipo: 'email' })}
                />
              ) : (
                <CanalResumen
                  icon={<Phone size={20} />}
                  title="Teléfonos"
                  detail={detalleCanalContactos({ contactos: phones.length, leads: leadsConTelefono, tipo: 'phone' })}
                />
              )}

              {esCorreo && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => { setModoCorreo('nuevo'); setHecho(false); setCopied(false); setAsuntoDropdownOpen(false); }}
                      className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                        modoCorreo === 'nuevo'
                          ? 'border-[#1717AF] bg-[#1717AF]/5 text-[#1717AF]'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      Correo nuevo
                    </button>
                    <button
                      type="button"
                      onClick={() => { setModoCorreo('existente'); setHecho(false); setCopied(false); setAsuntoDropdownOpen(false); }}
                      className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                        modoCorreo === 'existente'
                          ? 'border-[#1717AF] bg-[#1717AF]/5 text-[#1717AF]'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      Correo ya enviado
                    </button>
                  </div>

                  {modoCorreo === 'nuevo' ? (
                    <label className="block">
                      <span className="text-xs text-slate-500 font-medium">Asunto del correo</span>
                      <input
                        type="text"
                        value={asunto}
                        onChange={(e) => { setAsunto(e.target.value); setHecho(false); setCopied(false); }}
                        placeholder="Asunto"
                        className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-200 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1717AF]/20 focus:border-[#1717AF]"
                      />
                    </label>
                  ) : (
                    <div>
                      <span className="text-xs text-slate-500 font-medium">Asunto ya enviado</span>
                      <div className="mt-1">
                        <AsuntoExistenteSelect
                          value={asuntoElegido}
                          asuntos={asuntos}
                          cargando={cargandoAsuntos}
                          open={asuntoDropdownOpen}
                          boxRef={asuntoSelectRef}
                          menuRef={asuntoMenuRef}
                          onToggle={() => setAsuntoDropdownOpen((prev) => !prev)}
                          onChange={(item) => {
                            setAsuntoElegido(item);
                            setHecho(false);
                            setCopied(false);
                            setAsuntoDropdownOpen(false);
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {(mostrarAvisoExistente || mostrarResumenNuevo || (hecho && !errorCorreo) || errorCorreo) && (
                    <div className="space-y-2">
                      {mostrarAvisoExistente && (
                        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
                          {textoAvisoCorreoExistente({
                            totalFiltrados: totalLeads,
                            leadsConCorreo: leadsCorreo.length,
                            repetidos: repetidos.length,
                            pendientes: pendientes.length,
                            correosPendientes: emailsPendientes,
                          })}
                        </p>
                      )}

                      {mostrarResumenNuevo && (
                        <p className="text-xs text-slate-500">
                          Se copiarán {emailsPendientes} correo{emailsPendientes === 1 ? '' : 's'} y se creará el seguimiento en {pendientes.length} lead{pendientes.length === 1 ? '' : 's'}.
                        </p>
                      )}

                      {hecho && !errorCorreo && (
                        <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2">
                          Seguimiento creado. Los correos quedaron copiados.
                        </p>
                      )}
                      {errorCorreo && (
                        <p className="text-xs text-rose-700 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">{errorCorreo}</p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {truncated && (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
                  Se alcanzó el tope de 15.000 leads. Aplica más filtros si faltan contactos.
                </p>
              )}
            </>
          )}
        </div>

        <div className="px-6 pb-5 flex-shrink-0">
          {esCorreo ? (
            <button
              type="button"
              onClick={handleGenerar}
              disabled={!canGenerar}
              className={`w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-all ${
                canGenerar
                  ? 'bg-[#1717AF] text-white hover:bg-[#02214A] shadow-md shadow-[#1717AF]/20'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
              }`}
            >
              {generando ? <Loader2 size={16} className="animate-spin" /> : copied ? <Check size={16} /> : <Copy size={16} />}
              {generando ? 'Generando…' : hecho && copied ? 'Copiado' : 'Generar seguimiento'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleCopy}
              disabled={!canCopy}
              className={`w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-all ${
                canCopy
                  ? 'bg-[#1717AF] text-white hover:bg-[#02214A] shadow-md shadow-[#1717AF]/20'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
              }`}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? 'Copiado' : 'Copiar'}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
