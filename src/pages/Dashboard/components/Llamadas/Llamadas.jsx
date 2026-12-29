import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Clock, PhoneCall, Search, Users, X } from 'lucide-react';
import { supabase } from '../../../../supabaseClient';
import { enriquecerComentarioConCanal } from '../../canalSiglas';
import FiltroDia from '../FiltroDia';
import LeadsTable from '../LeadsTable';
import { useCicloLlamada } from './cicloLlamadaContext';
import { cargarConfigLlamadas } from './llamadasConfig';
import { cicloAplicaAUsuario, comercialEnListaCiclo } from './cicloComercial';
import {
  armarFilasCola,
  etiquetaEstadoFila,
  faltaContactar,
  filaVisible,
} from './colasLlamadas';
import {
  catalogoVentanas,
  cuentaJornada,
  estadoDeVentana,
  partesBogota,
  puedeEntrarModo,
  ventanaPorMinutos,
} from './llamadasVentanas';

const PILL = 'flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 border';
const PILL_IDLE = 'bg-white text-slate-600 border-slate-200 hover:border-[#1717AF]/50 hover:text-[#1717AF]';
const PILL_ON = 'bg-[#1717AF] text-white border-[#1717AF] shadow-md shadow-[#1717AF]/20';

function FiltroMenu({ icon, label, activo, abierto, onToggle, children }) {
  const caja = useRef(null);

  useEffect(() => {
    if (!abierto) return undefined;
    const cerrar = (event) => {
      if (caja.current && !caja.current.contains(event.target)) onToggle(false);
    };
    document.addEventListener('mousedown', cerrar);
    return () => document.removeEventListener('mousedown', cerrar);
  }, [abierto, onToggle]);

  return (
    <div ref={caja} className="relative filter-dropdown">
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onToggle(!abierto);
        }}
        className={`${PILL} ${activo ? PILL_ON : PILL_IDLE}`}
      >
        {icon}
        <span className="max-w-[180px] truncate">{label}</span>
        <ChevronDown size={14} className={`transition-transform duration-200 ${abierto ? 'rotate-180' : ''}`} />
      </button>
      {abierto ? (
        <div className="absolute z-30 mt-2 min-w-[220px] rounded-2xl border border-slate-200 bg-white py-2 shadow-xl">
          {children}
        </div>
      ) : null}
    </div>
  );
}

function OpcionMenu({ activa, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full px-4 py-2.5 text-left text-sm transition-colors ${
        activa ? 'bg-[#1717AF]/10 font-medium text-[#1717AF]' : 'text-slate-600 hover:bg-slate-50'
      }`}
    >
      {children}
    </button>
  );
}

export default function Llamadas({
  comerciales = [],
  puedeVerTodos = false,
  userEmail,
  onOpenLead,
  etapasFunnel = { etapas: [], grupos: [] },
  coloresFases = {},
  configTags = {},
  onMarcarNoRevisado,
  onToggleHot,
  onToggleGestionWA,
  onMarcarLeidoBulk,
  onMarcarNoLeidoBulk,
}) {
  const ciclo = useCicloLlamada();
  const hoy = partesBogota().fecha;
  const [ahora, setAhora] = useState(() => new Date());
  const [fecha, setFecha] = useState(hoy);
  const [ventanaId, setVentanaId] = useState(() => ventanaPorMinutos(partesBogota().minutos).id);
  const [busqueda, setBusqueda] = useState('');
  const [comercial, setComercial] = useState('');
  const [estado, setEstado] = useState('pendientes');
  const [leads, setLeads] = useState([]);
  const [ciclos, setCiclos] = useState([]);
  const [contactos, setContactos] = useState([]);
  const [ultimosSeguimientos, setUltimosSeguimientos] = useState({});
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState('');
  const [aviso, setAviso] = useState('');
  const [menu, setMenu] = useState(null);
  const [config, setConfig] = useState(ciclo?.config || null);
  const cargaSeq = useRef(0);

  const ventanas = catalogoVentanas().ventanas;
  const estadoVentanaVista = estadoDeVentana(ventanaId, fecha, ahora);
  const ventanaCerrada = estadoVentanaVista !== 'abierta';

  useEffect(() => {
    const id = setInterval(() => setAhora(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const cargarColas = useCallback(async ({ silencioso = false, asegurarNuevos = false } = {}) => {
    const seq = cargaSeq.current + 1;
    cargaSeq.current = seq;
    await Promise.resolve();
    if (cargaSeq.current !== seq) return;
    if (!silencioso) {
      setCargando(true);
      setErrorCarga('');
    }

    const cfg = await cargarConfigLlamadas({ forzar: !silencioso });
    if (cargaSeq.current !== seq) return;
    setConfig(cfg);

    if (!cfg.activo) {
      setLeads([]);
      setCiclos([]);
      setContactos([]);
      setAviso('El ciclo de llamadas está apagado.');
      setCargando(false);
      return;
    }

    if (!cicloAplicaAUsuario(cfg, userEmail, puedeVerTodos)) {
      setLeads([]);
      setCiclos([]);
      setContactos([]);
      setAviso('El ciclo de llamadas no está activo para tu usuario.');
      setCargando(false);
      return;
    }

    setAviso('');
    if (asegurarNuevos) await supabase.rpc('fn_llamadas_asegurar_nuevos_hoy');
    if (cargaSeq.current !== seq) return;

    let ciclosQuery = supabase.from('llamadas_ciclo').select('*');
    if (comercial) ciclosQuery = ciclosQuery.eq('comercial_email', comercial);
    else if (!puedeVerTodos && userEmail) ciclosQuery = ciclosQuery.eq('comercial_email', userEmail);

    const { data: ciclosData, error: ciclosError } = await ciclosQuery;
    if (cargaSeq.current !== seq) return;
    if (ciclosError) {
      if (!silencioso) setErrorCarga('No se pudieron cargar las colas de llamadas.');
      setCargando(false);
      return;
    }

    const ids = (ciclosData || []).map((fila) => fila.lead_id);
    if (ids.length === 0) {
      setCiclos([]);
      setLeads([]);
      setContactos([]);
      setUltimosSeguimientos({});
      setCargando(false);
      return;
    }

    const [{ data: leadsData }, { data: contactosData }] = await Promise.all([
      supabase.from('leads').select('*').in('card_id', ids),
      supabase.from('llamadas_contacto').select('*').in('lead_id', ids).eq('fecha', fecha),
    ]);
    if (cargaSeq.current !== seq) return;

    setCiclos(ciclosData || []);
    setLeads(leadsData || []);
    setContactos(contactosData || []);

    const cardIds = (leadsData || []).map((lead) => lead.card_id);
    if (cardIds.length > 0) {
      const [{ data: comentarios }, { data: recs }] = await Promise.all([
        supabase
          .from('comentarios')
          .select('lead_id, texto, created_at, categoria, llamada, mensaje, correo, origen')
          .in('lead_id', cardIds)
          .order('created_at', { ascending: false }),
        supabase
          .from('recordatorios')
          .select('lead_id, observacion, llamada, mensaje, correo, created_at')
          .in('lead_id', cardIds),
      ]);
      if (cargaSeq.current !== seq) return;
      const recsPorLead = {};
      (recs || []).forEach((item) => {
        if (!recsPorLead[item.lead_id]) recsPorLead[item.lead_id] = [];
        recsPorLead[item.lead_id].push(item);
      });
      const ultimosMap = {};
      (comentarios || []).forEach((comentario) => {
        if (!ultimosMap[comentario.lead_id]) {
          ultimosMap[comentario.lead_id] = enriquecerComentarioConCanal(comentario, recsPorLead[comentario.lead_id] || []);
        }
      });
      setUltimosSeguimientos(ultimosMap);
    } else {
      setUltimosSeguimientos({});
    }
    setCargando(false);
  }, [comercial, fecha, puedeVerTodos, userEmail]);

  useEffect(() => {
    const id = setTimeout(() => {
      cargarColas({ asegurarNuevos: true });
    }, 0);
    return () => clearTimeout(id);
  }, [cargarColas]);

  useEffect(() => {
    if (!ciclo?.revision) return undefined;
    const id = setTimeout(() => {
      cargarColas({ silencioso: true });
    }, 0);
    return () => clearTimeout(id);
  }, [cargarColas, ciclo?.revision]);

  useEffect(() => {
    const id = setInterval(() => {
      cargarColas({ silencioso: true });
    }, 4000);
    return () => clearInterval(id);
  }, [cargarColas]);

  const modoHabilitado = cicloAplicaAUsuario(config, userEmail, puedeVerTodos) && puedeEntrarModo(ventanaId, fecha, ahora);
  const cuenta = cuentaJornada(ventanaId, fecha, ahora);
  const estadoFiltro = estadoVentanaVista !== 'abierta' && (estado === 'pendiente' || estado === 'segundo' || estado === 'pendientes')
    ? 'todos'
    : estado;
  const ventana = ventanas.find((item) => item.id === ventanaId) || ventanas[0];
  const comercialCola = comercial || (!puedeVerTodos ? userEmail : '');

  const filas = useMemo(
    () => armarFilasCola({
      leads,
      ciclos,
      contactos,
      fecha,
      ventanaId,
      comercial: comercialCola,
      ventanaCerrada,
      zona: config?.zona,
      finJornadaMin: config?.finJornadaMin,
    }),
    [leads, ciclos, contactos, fecha, ventanaId, comercialCola, ventanaCerrada, config?.zona, config?.finJornadaMin],
  );
  const porCard = useMemo(
    () => Object.fromEntries(filas.map((fila) => [fila.card_id, fila])),
    [filas],
  );

  const resumen = {
    total: filas.length,
    faltan: filas.filter(faltaContactar).length,
    perdidos: filas.filter((fila) => fila.estado === 'no_llamado').length,
    hechos: filas.filter((fila) => fila.estado === 'llamado' || fila.estado === 'contesto' || fila.estado === 'numero_errado').length,
  };
  const ventanaAbierta = estadoVentanaVista === 'abierta';
  const visibles = filas.filter((fila) => filaVisible(fila, { busqueda, estadoFiltro }));
  const leadsVisibles = visibles.map((fila) => fila.lead).filter(Boolean);
  const estadosLlamada = Object.fromEntries(
    filas.map((fila) => [fila.card_id, etiquetaEstadoFila(fila.estado, config?.estados)]),
  );
  const comercialLabel = comerciales.find((item) => item.email === comercial)?.nombre || 'Todos los comerciales';
  const estadoLabel = estadoFiltro === 'todos'
    ? 'Todos los estados'
    : estadoFiltro === 'pendientes'
      ? 'Pendientes'
      : (config?.estados?.[estadoFiltro] || estadoFiltro);
  const opcionesEstado = [
    ['todos', 'Todos los estados'],
    ['llamado', config?.estados?.llamado || 'Ya se llamó'],
    ['no_llamado', config?.estados?.no_llamado || 'No se llamó'],
    ['fuera_de_jornada', config?.estados?.fuera_de_jornada || 'Fuera de jornada'],
    ['contesto', config?.estados?.contesto || 'Contestó'],
    ['numero_errado', config?.estados?.numero_errado || 'Número errado'],
    ...(estadoVentanaVista === 'abierta'
      ? [
        ['pendientes', 'Pendientes'],
        ['pendiente', config?.estados?.pendiente || 'Pendiente'],
        ['segundo', config?.estados?.segundo || 'Falta el segundo intento'],
      ]
      : []),
  ];

  const abrirLead = (lead, tab = 'info') => {
    onOpenLead?.(lead, porCard[lead.card_id]?.ciclo, tab);
  };

  const abrirModo = () => {
    if (ciclo?.modo?.activo) {
      ciclo.cancelarModo();
      return;
    }
    if (!modoHabilitado) return;
    const pendientes = filas.filter(faltaContactar);
    ciclo?.iniciarModo?.(pendientes);
    cargarColas({ silencioso: true });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <FiltroMenu
            icon={<PhoneCall size={16} />}
            label={ventana?.nombre || 'Jornada'}
            activo={false}
            abierto={menu === 'jornada'}
            onToggle={(valor) => setMenu(valor ? 'jornada' : null)}
          >
            {ventanas.map((item) => (
              <OpcionMenu
                key={item.id}
                activa={item.id === ventanaId}
                onClick={() => {
                  setVentanaId(item.id);
                  setMenu(null);
                }}
              >
                {item.nombre}
              </OpcionMenu>
            ))}
          </FiltroMenu>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <Clock size={16} className="text-[#1717AF]" />
            {cuenta.estado === 'abierta' ? (
              <>
                <span className="font-medium text-slate-700">Hasta las {cuenta.cierra}</span>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-medium tabular-nums text-emerald-700">
                  {cuenta.restante}
                </span>
              </>
            ) : (
              <span className="font-medium text-slate-600">{cuenta.texto}</span>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex w-full flex-wrap items-center gap-3">
          <div className="relative">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
              <Search size={16} className="text-slate-400" />
            </div>
            <input
              type="text"
              value={busqueda}
              onChange={(event) => setBusqueda(event.target.value)}
              placeholder="Buscar lead..."
              className={`w-56 rounded-xl border py-2.5 pl-9 pr-8 text-sm transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#1717AF]/20 ${
                busqueda
                  ? 'border-[#1717AF] bg-[#1717AF]/5 text-slate-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
              }`}
            />
            {busqueda ? (
              <button
                type="button"
                onClick={() => setBusqueda('')}
                className="absolute inset-y-0 right-0 pr-3 text-slate-400 hover:text-slate-600"
              >
                <X size={14} />
              </button>
            ) : null}
          </div>

          <FiltroDia
            value={fecha}
            hoy={hoy}
            abierto={menu === 'dia'}
            onToggle={(valor) => setMenu(valor ? 'dia' : null)}
            onChange={(iso) => setFecha(iso || hoy)}
          />

          {puedeVerTodos ? (
            <FiltroMenu
              icon={<Users size={16} />}
              label={comercialLabel}
              activo={Boolean(comercial)}
              abierto={menu === 'comercial'}
              onToggle={(valor) => setMenu(valor ? 'comercial' : null)}
            >
              <OpcionMenu
                activa={!comercial}
                onClick={() => {
                  setComercial('');
                  setMenu(null);
                }}
              >
                Todos los comerciales
              </OpcionMenu>
              {comerciales
                .filter((item) => comercialEnListaCiclo(config, item.email))
                .map((item) => (
                  <OpcionMenu
                    key={item.email}
                    activa={comercial === item.email}
                    onClick={() => {
                      setComercial(item.email);
                      setMenu(null);
                    }}
                  >
                    {item.nombre || item.email}
                  </OpcionMenu>
                ))}
            </FiltroMenu>
          ) : null}

          <FiltroMenu
            icon={<PhoneCall size={16} />}
            label={estadoLabel}
            activo={estadoFiltro !== 'todos'}
            abierto={menu === 'estado'}
            onToggle={(valor) => setMenu(valor ? 'estado' : null)}
          >
            {opcionesEstado.map(([valor, texto]) => (
              <OpcionMenu
                key={valor}
                activa={estadoFiltro === valor}
                onClick={() => {
                  setEstado(valor);
                  setMenu(null);
                }}
              >
                {texto}
              </OpcionMenu>
            ))}
          </FiltroMenu>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/60 bg-white/80 p-5 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="text-3xl font-bold tabular-nums text-[#02214A]">
              {ventanaAbierta ? resumen.faltan : resumen.perdidos}
            </div>
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Llamadas</div>
            <p className="mt-1 text-xs text-slate-400">
              {ventanaAbierta ? 'faltan' : 'no se llamaron'} · {resumen.hechos} de {resumen.total} llamadas de esta ventana
            </p>
          </div>
          <button
            type="button"
            onClick={abrirModo}
            disabled={!modoHabilitado && !ciclo?.modo?.activo}
            className={`rounded-xl px-4 py-2.5 text-sm font-medium transition-all duration-200 ${
              modoHabilitado || ciclo?.modo?.activo
                ? 'bg-[#1717AF] text-white hover:bg-[#02214A]'
                : 'cursor-not-allowed bg-slate-100 text-slate-400'
            }`}
          >
            {ciclo?.modo?.activo ? 'Cancelar modo llamada' : 'Iniciar modo llamada'}
          </button>
        </div>
      </div>

      {aviso ? <p className="text-sm text-slate-500">{aviso}</p> : null}
      {errorCarga ? <p className="text-sm text-rose-500">{errorCarga}</p> : null}

      {cargando ? (
        <div className="rounded-3xl border border-slate-200/60 bg-white/70 py-16 text-center text-sm text-slate-400">
          Cargando leads…
        </div>
      ) : (
        <LeadsTable
          leads={leadsVisibles}
          etapasFunnel={etapasFunnel}
          onOpenModal={abrirLead}
          onOpenSeguimiento={(lead) => abrirLead(lead, 'historial')}
          onMarcarNoRevisado={onMarcarNoRevisado}
          onToggleHot={onToggleHot}
          onToggleGestionWA={onToggleGestionWA}
          onMarcarLeidoBulk={onMarcarLeidoBulk}
          onMarcarNoLeidoBulk={onMarcarNoLeidoBulk}
          ultimosSeguimientos={ultimosSeguimientos}
          currentPage={0}
          totalPages={1}
          totalLeads={leadsVisibles.length}
          showingFrom={leadsVisibles.length ? 1 : 0}
          showingTo={leadsVisibles.length}
          configTags={configTags}
          coloresFases={coloresFases}
          onRefreshData={() => cargarColas({ silencioso: true })}
          tituloTabla="Llamadas"
          mostrarFunnel={false}
          estadosLlamada={estadosLlamada}
          modoAccionesLlamada="llamadas"
        />
      )}
    </div>
  );
}
