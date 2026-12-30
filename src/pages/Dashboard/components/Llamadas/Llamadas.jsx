import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Clock, History, PhoneCall, Search, Users, X } from 'lucide-react';
import { supabase } from '../../../../supabaseClient';
import { enriquecerComentarioConCanal } from '../../canalSiglas';
import FiltroDia from '../FiltroDia';
import LeadsTable from '../LeadsTable';
import { useCicloLlamada } from './cicloLlamadaContext';
import { cargarConfigLlamadas } from './llamadasConfig';
import { cicloAplicaAUsuario, comercialEnListaCiclo } from './cicloComercial';
import { puedeCancelarModo } from './accionesLlamada';
import {
  armarFilasCola,
  coincideBusqueda,
  etiquetaEstadoFila,
  faltaContactar,
  filaVisible,
} from './colasLlamadas';
import {
  catalogoVentanas,
  cuentaJornada,
  esDiaHabil,
  estadoDeVentana,
  partesBogota,
  puedeEntrarModo,
  ventanaPorMinutos,
} from './llamadasVentanas';
import ModalCrearLista from './ModalCrearLista';
import ModalHistorialListas from './ModalHistorialListas';
import {
  caducarLista,
  cargarFilaListaLead,
  cargarLeadsDeLista,
  cargarListas,
  colaDeLista,
  generarLista,
  mensajeErrorLista,
  reactivarLista,
} from './listasApi';
import {
  aplicarCambioLista,
  aplicarFilaLista,
  colaLeadsVisible,
  duenoListaVista,
  etiquetaEstadoLista,
  faltaContactarLista,
  filaListaVisible,
  etiquetaUsosLista,
  listaActivaDe,
  puedeCaducarLista,
  puedeCrearLista,
  resumenLista,
  tituloLista,
} from './listasLlamadas';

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
  monthConfigs = {},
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
  const [listas, setListas] = useState([]);
  const [filasLista, setFilasLista] = useState([]);
  const [ultimosLista, setUltimosLista] = useState({});
  const [errorLista, setErrorLista] = useState('');
  const [modalCrear, setModalCrear] = useState(false);
  const [modalHistorial, setModalHistorial] = useState(false);
  const [colaVista, setColaVista] = useState('regular');
  const cargaSeq = useRef(0);
  const cargaListaSeq = useRef(0);
  const [listaCambioN, setListaCambioN] = useState(0);
  const [respaldoLista, setRespaldoLista] = useState(null);
  const listaConfirmadoVisto = useRef(0);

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
    if (!puedeVerTodos && userEmail) ciclosQuery = ciclosQuery.eq('comercial_email', userEmail);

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
  }, [fecha, puedeVerTodos, userEmail]);

  const cargarUltimosLista = useCallback(async (cardIds, seq) => {
    if (!cardIds.length) {
      setUltimosLista({});
      return;
    }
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
    if (cargaListaSeq.current !== seq) return;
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
    setUltimosLista(ultimosMap);
  }, []);

  const cargarListasVista = useCallback(async () => {
    const seq = cargaListaSeq.current + 1;
    cargaListaSeq.current = seq;
    try {
      const rows = await cargarListas(supabase, {
        userEmail,
        puedeVerTodos,
        comercial,
      });
      if (cargaListaSeq.current !== seq) return;
      setListas(rows);
      setErrorLista('');
      const activa = listaActivaDe(rows, { puedeVerTodos, comercial, userEmail });
      if (!activa) {
        setFilasLista([]);
        setUltimosLista({});
        return;
      }
      const filas = await cargarLeadsDeLista(supabase, activa);
      if (cargaListaSeq.current !== seq) return;
      setFilasLista(filas);
      await cargarUltimosLista(filas.map((fila) => fila.lead_id), seq);
    } catch (error) {
      if (cargaListaSeq.current !== seq) return;
      setListas([]);
      setFilasLista([]);
      setUltimosLista({});
      setErrorLista(mensajeErrorLista(error));
    }
  }, [cargarUltimosLista, comercial, puedeVerTodos, userEmail]);

  const refrescarLeadLista = useCallback(async (leadId) => {
    if (!leadId) return;
    const seq = cargaListaSeq.current;
    try {
      const [{ data: comentarios }, { data: recs }] = await Promise.all([
        supabase
          .from('comentarios')
          .select('lead_id, texto, created_at, categoria, llamada, mensaje, correo, origen')
          .eq('lead_id', leadId)
          .order('created_at', { ascending: false })
          .limit(1),
        supabase
          .from('recordatorios')
          .select('lead_id, observacion, llamada, mensaje, correo, created_at')
          .eq('lead_id', leadId),
      ]);
      if (cargaListaSeq.current !== seq) return;
      const ultimo = (comentarios || [])[0];
      if (!ultimo) return;
      setUltimosLista((prev) => ({
        ...prev,
        [leadId]: enriquecerComentarioConCanal(ultimo, recs || []),
      }));
    } catch {
      // El estado de la fila ya se pintó; el seguimiento se pone al día en el próximo refresco.
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      cargarColas({ asegurarNuevos: true });
      cargarListasVista();
    }, 0);
    return () => clearTimeout(id);
  }, [cargarColas, cargarListasVista]);

  useEffect(() => {
    if (!ciclo?.revision) return undefined;
    const id = setTimeout(() => {
      cargarColas({ silencioso: true });
    }, 0);
    return () => clearTimeout(id);
  }, [cargarColas, ciclo?.revision]);

  const cambioLista = ciclo?.listaCambio;
  if (cambioLista?.n && cambioLista.n !== listaCambioN) {
    setListaCambioN(cambioLista.n);
    if (cambioLista.fase === 'optimista') {
      setRespaldoLista(filasLista);
      setFilasLista(aplicarCambioLista(filasLista, cambioLista, config?.intentosPorContacto || 2));
    } else if (cambioLista.fase === 'revertir' && respaldoLista) {
      setFilasLista(respaldoLista);
      setRespaldoLista(null);
    } else if (cambioLista.fase === 'confirmado' && cambioLista.fila?.lead_id) {
      setFilasLista(aplicarFilaLista(filasLista, cambioLista.fila));
      setRespaldoLista(null);
    }
  }

  useEffect(() => {
    const cambio = ciclo?.listaCambio;
    if (cambio?.fase !== 'confirmado' || cambio.n === listaConfirmadoVisto.current) return undefined;
    listaConfirmadoVisto.current = cambio.n;
    let vivo = true;
    const confirmar = async () => {
      if (!cambio.fila?.lead_id) {
        const activa = listaActivaDe(listas, { puedeVerTodos, comercial, userEmail });
        try {
          const fila = await cargarFilaListaLead(
            supabase,
            activa || { id: cambio.listaId, pasada_actual: activa?.pasada_actual },
            cambio.leadId,
          );
          if (vivo && fila) setFilasLista((prev) => aplicarFilaLista(prev, fila));
        } catch {
          // El parche local ya está; el respaldo periódico corrige si hace falta.
        }
      }
      if (!vivo) return;
      refrescarLeadLista(cambio.leadId);
      if (cambio.fila?.lista_estado === 'terminada') cargarListasVista();
    };
    confirmar();
    return () => { vivo = false; };
  }, [
    cargarListasVista,
    ciclo?.listaCambio,
    comercial,
    listas,
    puedeVerTodos,
    refrescarLeadLista,
    userEmail,
  ]);

  useEffect(() => {
    const id = setInterval(() => {
      cargarColas({ silencioso: true });
    }, 4000);
    return () => clearInterval(id);
  }, [cargarColas]);

  useEffect(() => {
    const id = setInterval(() => {
      cargarListasVista();
    }, 20000);
    return () => clearInterval(id);
  }, [cargarListasVista]);

  const modoHabilitado = cicloAplicaAUsuario(config, userEmail, puedeVerTodos) && puedeEntrarModo(ventanaId, fecha, ahora);
  const cuenta = cuentaJornada(ventanaId, fecha, ahora);
  const estadoFiltro = estadoVentanaVista !== 'abierta' && (estado === 'pendiente' || estado === 'segundo' || estado === 'pendientes')
    ? 'todos'
    : estado;
  const estadoFiltroLista = estado;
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

  const abrirLead = (lead, tab = 'info') => {
    onOpenLead?.(lead, porCard[lead.card_id]?.ciclo, tab);
  };

  const listaActiva = listaActivaDe(listas, { puedeVerTodos, comercial, userEmail });
  const colaVisible = colaLeadsVisible(colaVista, listaActiva);

  useEffect(() => {
    if (!listaActiva?.id) return undefined;
    const canal = supabase
      .channel(`lista-llamadas-${listaActiva.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'llamadas_lista_lead',
        filter: `lista_id=eq.${listaActiva.id}`,
      }, (payload) => {
        const fila = payload.new;
        if (!fila?.lead_id) return;
        setFilasLista((prev) => aplicarFilaLista(prev, fila));
      })
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'llamadas_lista',
        filter: `id=eq.${listaActiva.id}`,
      }, (payload) => {
        if (payload.new?.estado === 'terminada') cargarListasVista();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [cargarListasVista, listaActiva?.id]);
  const duenoVista = duenoListaVista({ puedeVerTodos, comercial, userEmail });
  const listaActivaPropia = listas.find((lista) => lista.estado === 'activa' && lista.creado_por === duenoVista) || null;
  const resumenPersonalizada = resumenLista(filasLista);
  const modoCicloActivo = Boolean(ciclo?.modo?.activo && ciclo.modo.tipo !== 'lista');
  const modoListaActivo = Boolean(ciclo?.modo?.activo && ciclo.modo.tipo === 'lista');
  const modoListaHabilitado = cicloAplicaAUsuario(config, userEmail, puedeVerTodos)
    && esDiaHabil(hoy)
    && resumenPersonalizada.faltan > 0;
  const filasListaVisibles = filasLista.filter((fila) => filaListaVisible(fila, {
    busqueda,
    estadoFiltro: estadoFiltroLista,
    coincideBusqueda,
  }));
  const leadsListaVisibles = filasListaVisibles.map((fila) => fila.lead).filter(Boolean);
  const estadosLista = Object.fromEntries(
    filasLista.map((fila) => [fila.lead_id, etiquetaEstadoLista(fila.estado)]),
  );
  const estadoFiltroVista = colaVisible === 'lista' ? estadoFiltroLista : estadoFiltro;
  const estadoLabel = estadoFiltroVista === 'todos'
    ? 'Todos los estados'
    : estadoFiltroVista === 'pendientes'
      ? 'Pendientes'
      : colaVisible === 'lista'
        ? etiquetaEstadoLista(estadoFiltroVista)
        : (config?.estados?.[estadoFiltroVista] || estadoFiltroVista);
  const opcionesEstado = colaVisible === 'lista'
    ? [
      ['todos', 'Todos los estados'],
      ['llamado', 'Ya se llamó'],
      ['contesto', 'Contestó'],
      ['numero_errado', 'Número errado'],
      ['pendientes', 'Pendientes'],
      ['pendiente', 'Pendiente'],
      ['segundo', 'Falta el segundo intento'],
    ]
    : [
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

  const cancelarModoDeshabilitado = Boolean(ciclo?.modo?.activo) && !puedeCancelarModo({
    modoActivo: ciclo.modo.activo,
    ultimoFueContesto: ciclo.modo.ultimoFueContesto || ciclo.sesion?.resultado === 'contesto',
    resultado: ciclo.sesion?.resultado,
  });

  const abrirModo = () => {
    if (modoCicloActivo) {
      if (cancelarModoDeshabilitado) return;
      ciclo.cancelarModo();
      return;
    }
    if (!modoHabilitado || modoListaActivo) return;
    const pendientes = filas.filter(faltaContactar);
    ciclo?.iniciarModo?.(pendientes);
    cargarColas({ silencioso: true });
  };

  const abrirModoLista = () => {
    if (modoListaActivo) {
      if (cancelarModoDeshabilitado) return;
      ciclo.cancelarModo();
      return;
    }
    if (!modoListaHabilitado || modoCicloActivo || !listaActiva) return;
    const pendientes = colaDeLista(filasLista.filter(faltaContactarLista));
    ciclo?.iniciarModo?.(pendientes, { tipo: 'lista', listaId: listaActiva.id });
  };

  const generarListaNueva = async ({ filtros, leads, comercialEmail, nombre }) => {
    await generarLista(supabase, {
      comercialEmail,
      filtros,
      leadIds: leads.map((lead) => lead.card_id),
      nombre,
    });
    setModalCrear(false);
    if (puedeVerTodos && comercialEmail) setComercial(comercialEmail);
    setColaVista('lista');
    await cargarListasVista();
  };

  const volverALlamarLista = async (lista) => {
    await reactivarLista(supabase, lista.id);
    setModalHistorial(false);
    setColaVista('lista');
    await cargarListasVista();
  };

  const caducarListaActiva = async (lista) => {
    if (!puedeCaducarLista({ lista, modoListaActivo })) return;
    const ok = window.confirm(`¿Caducar “${tituloLista(lista)}”? Queda en el historial y puedes crear otra. Si la vuelves a llamar, empieza de cero.`);
    if (!ok) return;
    try {
      await caducarLista(supabase, lista.id);
      setModalHistorial(false);
      setColaVista('regular');
      await cargarListasVista();
    } catch (error) {
      setErrorLista(mensajeErrorLista(error));
      throw error;
    }
  };

  const claseTarjetaCola = (seleccionada) => (
    `rounded-2xl border p-5 shadow-sm transition-all duration-200 ${
      seleccionada
        ? 'border-[#1717AF] bg-[#1717AF]/5 shadow-md shadow-[#1717AF]/10'
        : 'border-slate-200/60 bg-white/80 hover:border-[#1717AF]/40'
    }`
  );

  const tituloListaPersonalizada = (
    <div className="flex items-center gap-1">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Lista personalizada</div>
      <button
        type="button"
        aria-label="Historial de listas"
        title="Historial de listas"
        onClick={(event) => {
          event.stopPropagation();
          setModalHistorial(true);
        }}
        className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-[#1717AF]"
      >
        <History size={14} />
      </button>
    </div>
  );

  // Misma estructura que la lista en curso: la tarjeta no cambia de alto al crear o caducar.
  const medidaTarjetaLista = (
    <div className="pointer-events-none invisible" aria-hidden="true">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <div className="text-3xl font-bold tabular-nums text-[#02214A]">0</div>
          <div className="flex items-center gap-1">
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Lista personalizada</div>
            <span className="rounded-lg p-1">
              <History size={14} />
            </span>
          </div>
          <p className="mt-1 truncate text-sm font-medium text-[#02214A]">Nombre</p>
          <p className="mt-1 text-xs text-slate-400">
            faltan · 0 de 00 leads de esta lista · Usada 2 veces
          </p>
        </div>
        <div className="flex w-full shrink-0 flex-col gap-2 md:w-auto">
          <div className="shrink-0 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-medium">
            Iniciar modo llamada
          </div>
          <div className={`${PILL} ${PILL_IDLE} w-full justify-center`}>
            Caducar lista
          </div>
        </div>
      </div>
    </div>
  );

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
            activo={estadoFiltroVista !== 'todos'}
            abierto={menu === 'estado'}
            onToggle={(valor) => setMenu(valor ? 'estado' : null)}
          >
            {opcionesEstado.map(([valor, texto]) => (
              <OpcionMenu
                key={valor}
                activa={estadoFiltroVista === valor}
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

      {!aviso ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div
              role="button"
              tabIndex={0}
              onClick={() => setColaVista('regular')}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  setColaVista('regular');
                }
              }}
              className={`${claseTarjetaCola(colaVisible === 'regular')} flex cursor-pointer flex-col justify-center`}
            >
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <div className="text-3xl font-bold tabular-nums text-[#02214A]">
                    {ventanaAbierta ? resumen.faltan : resumen.perdidos}
                  </div>
                  <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Seguimiento regular</div>
                  <p className="mt-1 text-xs text-slate-400">
                    {ventanaAbierta ? 'faltan' : 'no se llamaron'} · {resumen.hechos} de {resumen.total} llamadas de esta ventana
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    setColaVista('regular');
                    abrirModo();
                  }}
                  disabled={(!modoHabilitado && !modoCicloActivo) || modoListaActivo || (modoCicloActivo && cancelarModoDeshabilitado)}
                  className={`shrink-0 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-medium transition-all duration-200 ${
                    (modoHabilitado || modoCicloActivo) && !modoListaActivo && !(modoCicloActivo && cancelarModoDeshabilitado)
                      ? 'bg-[#1717AF] text-white hover:bg-[#02214A]'
                      : 'cursor-not-allowed bg-slate-100 text-slate-400'
                  }`}
                >
                  {modoCicloActivo ? 'Cancelar modo llamada' : 'Iniciar modo llamada'}
                </button>
              </div>
            </div>

            {listaActiva ? (
              <div
                role="button"
                tabIndex={0}
                onClick={() => {
                  setColaVista('lista');
                  if (estado === 'no_llamado' || estado === 'fuera_de_jornada') setEstado('pendientes');
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setColaVista('lista');
                    if (estado === 'no_llamado' || estado === 'fuera_de_jornada') setEstado('pendientes');
                  }
                }}
                className={`${claseTarjetaCola(colaVisible === 'lista')} cursor-pointer`}
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div>
                    <div className="text-3xl font-bold tabular-nums text-[#02214A]">
                      {resumenPersonalizada.faltan}
                    </div>
                    {tituloListaPersonalizada}
                    <p className="mt-1 truncate text-sm font-medium text-[#02214A]">{tituloLista(listaActiva)}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      faltan · {resumenPersonalizada.hechos} de {resumenPersonalizada.total} leads de esta lista
                      {` · ${etiquetaUsosLista(listaActiva.pasada_actual)}`}
                    </p>
                  </div>
                  <div className="flex w-full shrink-0 flex-col gap-2 md:w-auto">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setColaVista('lista');
                        abrirModoLista();
                      }}
                      disabled={(!modoListaHabilitado && !modoListaActivo) || modoCicloActivo || (modoListaActivo && cancelarModoDeshabilitado)}
                      className={`shrink-0 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-medium transition-all duration-200 ${
                        (modoListaHabilitado || modoListaActivo) && !modoCicloActivo && !(modoListaActivo && cancelarModoDeshabilitado)
                          ? 'bg-[#1717AF] text-white hover:bg-[#02214A]'
                          : 'cursor-not-allowed bg-slate-100 text-slate-400'
                      }`}
                    >
                      {modoListaActivo ? 'Cancelar modo llamada' : 'Iniciar modo llamada'}
                    </button>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        caducarListaActiva(listaActiva).catch(() => {});
                      }}
                      disabled={!puedeCaducarLista({ lista: listaActiva, modoListaActivo })}
                      className={`${PILL} ${puedeCaducarLista({ lista: listaActiva, modoListaActivo }) ? PILL_IDLE : 'cursor-not-allowed bg-slate-100 text-slate-400 border-slate-200'} w-full justify-center`}
                    >
                      Caducar lista
                    </button>
                  </div>
                </div>
              </div>
            ) : puedeCrearLista({ listaActiva: listaActivaPropia }) ? (
              <div className="relative rounded-2xl border border-dashed border-[#1717AF]/30 bg-white/80 p-5 shadow-sm">
                {medidaTarjetaLista}
                <div className="absolute inset-0 flex flex-col justify-center p-5">
                  <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                    <div>
                      {tituloListaPersonalizada}
                      <p className="mt-2 text-sm text-slate-500">
                        Arma una cola con los filtros de Gestión. Cada lead se llama dos veces y ahí termina.
                      </p>
                    </div>
                    <div className="flex w-full shrink-0 flex-col gap-2 md:w-auto">
                      <button
                        type="button"
                        onClick={() => setModalCrear(true)}
                        className="shrink-0 whitespace-nowrap rounded-xl bg-[#1717AF] px-4 py-2.5 text-sm font-medium text-white transition-all duration-200 hover:bg-[#02214A]"
                      >
                        Crear lista
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="relative rounded-2xl border border-slate-200/60 bg-white/80 p-5 shadow-sm">
                {medidaTarjetaLista}
                <div className="absolute inset-0 flex flex-col justify-center p-5">
                  {tituloListaPersonalizada}
                  <p className="mt-2 text-sm text-slate-500">Este comercial ya tiene una lista en curso.</p>
                </div>
              </div>
            )}
          </div>
      ) : (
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
              disabled={(!modoHabilitado && !ciclo?.modo?.activo) || cancelarModoDeshabilitado}
              className={`rounded-xl px-4 py-2.5 text-sm font-medium transition-all duration-200 ${
                (modoHabilitado || ciclo?.modo?.activo) && !cancelarModoDeshabilitado
                  ? 'bg-[#1717AF] text-white hover:bg-[#02214A]'
                  : 'cursor-not-allowed bg-slate-100 text-slate-400'
              }`}
            >
              {ciclo?.modo?.activo ? 'Cancelar modo llamada' : 'Iniciar modo llamada'}
            </button>
          </div>
        </div>
      )}

      {aviso ? <p className="text-sm text-slate-500">{aviso}</p> : null}
      {errorCarga ? <p className="text-sm text-rose-500">{errorCarga}</p> : null}
      {errorLista && !aviso ? <p className="text-sm text-rose-500">{errorLista}</p> : null}

      {colaVisible === 'lista' && listaActiva && !aviso ? (
        <LeadsTable
          leads={leadsListaVisibles}
          etapasFunnel={etapasFunnel}
          onOpenModal={(lead, tab) => onOpenLead?.(lead, null, tab)}
          onOpenSeguimiento={(lead) => onOpenLead?.(lead, null, 'historial')}
          onMarcarNoRevisado={onMarcarNoRevisado}
          onToggleHot={onToggleHot}
          onToggleGestionWA={onToggleGestionWA}
          onMarcarLeidoBulk={onMarcarLeidoBulk}
          onMarcarNoLeidoBulk={onMarcarNoLeidoBulk}
          ultimosSeguimientos={ultimosLista}
          currentPage={0}
          totalPages={1}
          totalLeads={leadsListaVisibles.length}
          showingFrom={leadsListaVisibles.length ? 1 : 0}
          showingTo={leadsListaVisibles.length}
          configTags={configTags}
          coloresFases={coloresFases}
          onRefreshData={() => cargarListasVista()}
          tituloTabla="Lista personalizada"
          mostrarFunnel={false}
          estadosLlamada={estadosLista}
          modoAccionesLlamada="llamadas"
        />
      ) : cargando ? (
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
          tituloTabla="Seguimiento regular"
          mostrarFunnel={false}
          estadosLlamada={estadosLlamada}
          modoAccionesLlamada="llamadas"
        />
      )}

      <ModalCrearLista
        abierto={modalCrear}
        onClose={() => setModalCrear(false)}
        onGenerar={generarListaNueva}
        comerciales={comerciales.filter((item) => comercialEnListaCiclo(config, item.email))}
        monthConfigs={monthConfigs}
        puedeVerTodos={puedeVerTodos}
        userEmail={userEmail}
        comercialInicial={comercial}
        etapasFunnel={etapasFunnel}
      />
      <ModalHistorialListas
        abierto={modalHistorial}
        onClose={() => setModalHistorial(false)}
        listas={listas}
        listaActiva={listaActivaPropia}
        errorCarga={errorLista}
        modoListaActivo={modoListaActivo}
        onVolverALlamar={volverALlamarLista}
        onCaducar={caducarListaActiva}
      />
    </div>
  );
}
