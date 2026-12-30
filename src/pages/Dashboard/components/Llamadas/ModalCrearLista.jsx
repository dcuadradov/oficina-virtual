import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  CalendarRange,
  Check,
  ChevronDown,
  Flag,
  Flame,
  Globe,
  Search,
  Tag,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { supabase } from '../../../../supabaseClient';
import { toFechaISOLocal } from '../../../../utils/pitchRange';
import { resolverFechaGestion } from '../../fetchMatriculaHistorial';
import { formatoConteoLeads } from '../../paisFilter';
import { etiquetaMes, parseInformeDates } from '../Informe/informeFiltros';
import FilterPanel from '../FilterPanel';
import FiltroDia from '../FiltroDia';
import { BOTONES_LISTA, filtrarLista } from './filtrosLista';
import { idsEnCicloAbierto, leadsDeComercial } from './lecturasLista';
import {
  comercialDeLista,
  filtrosListaVacios,
  motivoNoGenerar,
  NOMBRE_LISTA_MAX,
  nombreListaLimpio,
  nombreListaValido,
} from './listasLlamadas';
import { mensajeErrorLista } from './listasApi';

const PILL = 'flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 border';
const PILL_IDLE = 'bg-white text-slate-600 border-slate-200 hover:border-[#1717AF]/50 hover:text-[#1717AF]';
const PILL_ON = 'bg-[#1717AF] text-white border-[#1717AF] shadow-md shadow-[#1717AF]/20';
const CAPA_MENU = 90;

const MENUS_ATRIBUTO = [
  { campo: 'tags', icono: <Tag size={16} />, nombre: 'Tags', todos: 'Todos los tags', buscar: 'Buscar tag...' },
  { campo: 'fuentes', icono: <Globe size={16} />, nombre: 'Fuente', todos: 'Todas las fuentes', buscar: 'Buscar fuente...' },
  { campo: 'paises', icono: <Flag size={16} />, nombre: 'País', todos: 'Todos los países', buscar: 'Buscar país...', ancho: 280 },
  { campo: 'referidos', icono: <UserPlus size={16} />, nombre: 'Referido por', todos: 'Todos los referidos', buscar: 'Buscar referido...', ancho: 280 },
];

function coincideTexto(valor, busqueda) {
  if (!busqueda) return true;
  return String(valor || '').toLowerCase().includes(busqueda.trim().toLowerCase());
}

function etiquetaVarios(elegidos, { todos, plural, nombre }) {
  if (!elegidos.length) return todos;
  return elegidos.length === 1 ? nombre(elegidos[0]) : `${elegidos.length} ${plural}`;
}

function AccionesMenu({ onCancelar, onAsociar }) {
  return (
    <div className="flex items-center gap-2 border-t border-slate-100 bg-slate-50 px-3 py-2">
      <button
        type="button"
        onMouseDown={(event) => event.preventDefault()}
        onClick={onCancelar}
        className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
      >
        Cancelar
      </button>
      <button
        type="button"
        onMouseDown={(event) => event.preventDefault()}
        onClick={onAsociar}
        className="flex-1 rounded-lg bg-[#1717AF] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1717AF]/90"
      >
        Asociar
      </button>
    </div>
  );
}

function FiltroMenu({
  icon, label, activo, abierto, onToggle, onClear, onCancelar, onAsociar, ancho = 240, children,
}) {
  const caja = useRef(null);

  useEffect(() => {
    if (!abierto) return undefined;
    const cerrar = (event) => {
      if (caja.current?.contains(event.target)) return;
      if (event.target.closest?.('.filter-dropdown')) return;
      onToggle(false);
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
        {activo && onClear ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onClear();
            }}
            className="ml-1 rounded-full p-0.5 hover:bg-white/20"
          >
            <X size={12} />
          </button>
        ) : null}
      </button>
      {abierto ? (
        <FilterPanel
          anchorRef={caja}
          width={ancho}
          className="filter-dropdown flex max-h-80 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white pt-2 shadow-xl"
          style={{ zIndex: CAPA_MENU }}
        >
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {children}
          </div>
          <AccionesMenu onCancelar={onCancelar} onAsociar={onAsociar} />
        </FilterPanel>
      ) : null}
    </div>
  );
}

// `varios` pone el checkbox: se pueden marcar varias y el menú sigue abierto.
function Opciones({ opciones, elegidos, onElegir, varios = false, todos, onTodos, buscar, aviso }) {
  const [busqueda, setBusqueda] = useState('');
  const visibles = opciones.filter((opcion) => coincideTexto(opcion.label, busqueda));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {buscar ? (
        <div className="border-b border-slate-100 p-2">
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={busqueda}
              onChange={(event) => setBusqueda(event.target.value)}
              placeholder={buscar}
              autoFocus
              className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-sm focus:border-[#1717AF] focus:outline-none focus:ring-1 focus:ring-[#1717AF]/30"
            />
          </div>
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {todos && !busqueda ? (
          <button
            type="button"
            onClick={onTodos}
            className={`w-full border-b border-slate-100 px-4 py-2.5 text-left text-sm transition-colors ${
              elegidos.length ? 'text-slate-600 hover:bg-slate-50' : 'bg-[#1717AF]/10 font-medium text-[#1717AF]'
            }`}
          >
            {todos}
          </button>
        ) : null}
        {visibles.length ? visibles.map(({ valor, label, cantidad }) => {
          const marcada = elegidos.includes(valor);
          return (
            <button
              key={valor}
              type="button"
              aria-pressed={marcada}
              onClick={() => onElegir(valor)}
              className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm transition-colors ${
                marcada ? 'bg-[#1717AF]/5 font-medium text-[#1717AF]' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {varios ? (
                <span className={`flex h-4 w-4 flex-shrink-0 items-center justify-center rounded border-2 transition-colors ${
                  marcada ? 'border-[#1717AF] bg-[#1717AF]' : 'border-slate-300'
                }`}>
                  {marcada ? <Check size={10} className="text-white" /> : null}
                </span>
              ) : null}
              <span className="truncate">{label}</span>
              {cantidad == null ? null : (
                <span className={`ml-auto shrink-0 text-xs tabular-nums ${marcada ? 'text-[#1717AF]/70' : 'text-slate-400'}`}>
                  ({formatoConteoLeads(cantidad)})
                </span>
              )}
            </button>
          );
        }) : (
          <p className="px-4 py-3 text-center text-xs text-slate-400">{aviso || 'Sin resultados'}</p>
        )}
      </div>
    </div>
  );
}

function mesesRecientes() {
  const hoy = new Date();
  return Array.from({ length: 13 }, (_, i) => {
    const fecha = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
    const valor = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`;
    return { valor, label: etiquetaMes(valor) };
  });
}

function periodosMartes() {
  const periodos = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const startDate = new Date(today);
  startDate.setMonth(startDate.getMonth() - 6);
  const startDay = startDate.getDay();
  const daysToTuesday = startDay <= 2 ? 2 - startDay : 9 - startDay;
  startDate.setDate(startDate.getDate() + daysToTuesday);
  startDate.setHours(0, 0, 0, 0);

  let currentStart = new Date(startDate);
  while (currentStart <= today) {
    const periodEnd = new Date(currentStart);
    periodEnd.setDate(periodEnd.getDate() + 6);
    const formatDate = (date) => date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
    periodos.push({
      valor: `${toFechaISOLocal(currentStart)}_${toFechaISOLocal(periodEnd)}`,
      label: `${formatDate(currentStart)} - ${formatDate(periodEnd)}`,
    });
    currentStart.setDate(currentStart.getDate() + 7);
  }
  return periodos.reverse();
}

function alternarValor(lista, valor) {
  return lista.includes(valor) ? lista.filter((item) => item !== valor) : [...lista, valor];
}

// El contenido existe solo mientras está abierto: cada apertura arranca limpia.
export default function ModalCrearLista({ abierto, ...props }) {
  return abierto ? <ContenidoCrearLista {...props} /> : null;
}

function ContenidoCrearLista({
  onClose,
  onGenerar,
  comerciales = [],
  monthConfigs,
  puedeVerTodos = false,
  userEmail,
  comercialInicial = '',
  etapasFunnel,
}) {
  const [filtros, setFiltros] = useState(() => filtrosListaVacios(puedeVerTodos ? comercialInicial : userEmail));
  const [nombre, setNombre] = useState('');
  const [menu, setMenu] = useState(null);
  const filtrosAlAbrir = useRef(null);
  const [memoria] = useState(() => new Map());
  const [carga, setCarga] = useState({});
  const [matriculas, setMatriculas] = useState({});
  const [generando, setGenerando] = useState(false);
  const [errorGenerar, setErrorGenerar] = useState('');
  const hoy = toFechaISOLocal(new Date());

  const comercialLista = comercialDeLista({ puedeVerTodos, comercial: filtros.comercial, userEmail });

  useEffect(() => {
    idsEnCicloAbierto(supabase, memoria).catch(() => {});
  }, [memoria]);

  // Los leads del comercial se leen una vez. Filtrar y contar pasa en memoria.
  useEffect(() => {
    if (!comercialLista) return undefined;
    let vigente = true;
    leadsDeComercial(supabase, comercialLista, memoria)
      .then((leads) => ({ leads, ahora: Date.now() }), (err) => ({ error: mensajeErrorLista(err) }))
      .then((lectura) => {
        if (vigente) setCarga({ comercial: comercialLista, ...lectura });
      });
    return () => { vigente = false; };
  }, [comercialLista, memoria]);

  const { selectedDia, selectedPeriodo, selectedMes } = filtros;
  const fechas = useMemo(
    () => parseInformeDates({ selectedDia, selectedPeriodo, selectedMes, monthConfigs }),
    [selectedDia, selectedPeriodo, selectedMes, monthConfigs],
  );
  const porActualizacion = filtros.dateFilterField === 'updated_at';

  // La fecha de una matrícula sale del historial: es lo único que se pide al filtrar.
  useEffect(() => {
    if (!porActualizacion || !fechas.rangos.length) return undefined;
    let vigente = true;
    resolverFechaGestion(supabase, { dateFilterField: 'updated_at', ...fechas })
      .then(({ matriculaIds }) => ({ ids: new Set(matriculaIds) }), (err) => ({ error: mensajeErrorLista(err) }))
      .then((lectura) => {
        if (vigente) setMatriculas({ fechas, ...lectura });
      });
    return () => { vigente = false; };
  }, [porActualizacion, fechas]);

  const opcionesMes = useMemo(() => mesesRecientes().map((mes) => ({
    ...mes,
    rangos: parseInformeDates({ selectedMes: mes.valor, monthConfigs }).rangos,
  })), [monthConfigs]);
  const opcionesPeriodo = useMemo(() => periodosMartes().map((periodo) => ({
    ...periodo,
    rangos: parseInformeDates({ selectedPeriodo: periodo.valor }).rangos,
  })), []);

  const base = carga.comercial === comercialLista ? carga : {};
  const faltaHistorial = porActualizacion && fechas.rangos.length > 0;
  const historial = matriculas.fechas === fechas ? matriculas : {};
  const errorLectura = base.error || (faltaHistorial && historial.error) || '';
  const idsMatricula = faltaHistorial ? historial.ids : undefined;
  const listo = Boolean(base.leads) && (!faltaHistorial || Boolean(idsMatricula));

  const resultado = useMemo(() => (listo ? filtrarLista(base.leads, filtros, {
    rangos: fechas.rangos,
    idsMatricula,
    opcionesFecha: [...opcionesMes, ...opcionesPeriodo],
    ahora: base.ahora,
  }) : null), [listo, base.leads, base.ahora, filtros, fechas, idsMatricula, opcionesMes, opcionesPeriodo]);

  const leads = resultado?.leads || [];
  const cargando = Boolean(comercialLista) && !resultado && !errorLectura;
  const error = errorGenerar || errorLectura;

  const setCampo = (campo, valor) => setFiltros((prev) => ({ ...prev, [campo]: valor }));
  const alternar = (campo, valor) => setFiltros((prev) => ({ ...prev, [campo]: alternarValor(prev[campo], valor) }));
  // Día, periodo y mes se reemplazan entre sí: solo manda uno.
  const setFecha = (cambio) => setFiltros((prev) => ({
    ...prev, selectedDia: null, selectedPeriodo: [], selectedMes: [], ...cambio,
  }));
  const propsMenu = (nombreMenu) => ({
    abierto: menu === nombreMenu,
    onToggle: (valor) => {
      if (valor) filtrosAlAbrir.current = filtros;
      setMenu(valor ? nombreMenu : null);
    },
    onCancelar: () => {
      if (filtrosAlAbrir.current) setFiltros(filtrosAlAbrir.current);
      setMenu(null);
    },
    onAsociar: () => setMenu(null),
  });

  const comercialLabel = comerciales.find((item) => item.email === comercialLista)?.nombre
    || comercialLista
    || 'Elige el comercial';
  const etapas = etapasFunnel?.etapas || [];
  const nombreEtapa = (id) => etapas.find((etapa) => etapa.id === id)?.label || id;
  const lugarEtapa = (id) => {
    const lugar = etapas.findIndex((etapa) => etapa.id === id);
    return lugar < 0 ? etapas.length : lugar;
  };
  const opcionesDe = (campo) => (resultado?.opciones[campo] || [])
    .map(({ value, count }) => ({ valor: value, label: value, cantidad: count }));
  const opcionesEtapa = opcionesDe('etapas')
    .map((opcion) => ({ ...opcion, label: nombreEtapa(opcion.valor) }))
    .sort((a, b) => lugarEtapa(a.valor) - lugarEtapa(b.valor));
  // Por actualización los meses y periodos salen todos, sin cantidad.
  const conCantidad = (opciones, elegidos) => (resultado?.fechas
    ? opciones
      .map((opcion) => ({ ...opcion, cantidad: resultado.fechas.get(opcion.valor) || 0 }))
      .filter((opcion) => opcion.cantidad > 0 || elegidos.includes(opcion.valor))
    : opciones);
  let aviso = '';
  if (!comercialLista) aviso = 'Elige primero el comercial';
  else if (cargando) aviso = 'Cargando…';

  const motivo = motivoNoGenerar({
    nombre,
    comercial: comercialLista,
    cargando,
    total: leads.length,
    hayError: Boolean(errorLectura),
  });
  const puedeGenerar = !motivo && !generando;

  const generar = async () => {
    if (!puedeGenerar) return;
    setGenerando(true);
    setErrorGenerar('');
    try {
      await onGenerar?.({
        filtros,
        leads,
        nombre: nombreListaLimpio(nombre),
        comercialEmail: comercialLista,
      });
    } catch (err) {
      setErrorGenerar(mensajeErrorLista(err));
    } finally {
      setGenerando(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div
        className="relative flex max-h-[min(720px,calc(100vh-2rem))] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-800">Crear lista</h3>
            <p className="mt-0.5 text-xs text-slate-500">Ponle un nombre, elige el comercial y los filtros. Solo entran leads de esa persona, con teléfono y fuera del ciclo.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-500">Nombre de la lista</span>
            <input
              type="text"
              value={nombre}
              onChange={(event) => setNombre(event.target.value)}
              maxLength={NOMBRE_LISTA_MAX}
              placeholder="Ej. Rezagados enero"
              className={`w-full rounded-xl border px-3 py-2.5 text-sm transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#1717AF]/20 ${
                nombreListaValido(nombre)
                  ? 'border-[#1717AF] bg-[#1717AF]/5 text-slate-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
              }`}
            />
          </label>

          <div className="flex flex-wrap items-center gap-3">
            {puedeVerTodos ? (
              <FiltroMenu
                {...propsMenu('comercial')}
                icon={<Users size={16} />}
                label={comercialLabel}
                activo={Boolean(filtros.comercial)}
                ancho={280}
              >
                <Opciones
                  opciones={comerciales.map((item) => ({ valor: item.email, label: item.nombre || item.email }))}
                  elegidos={[filtros.comercial]}
                  onElegir={(valor) => { setCampo('comercial', valor); setMenu(null); }}
                  buscar="Buscar comercial..."
                />
              </FiltroMenu>
            ) : null}

            <FiltroMenu
              {...propsMenu('campoFecha')}
              icon={<Calendar size={16} />}
              label={porActualizacion ? 'Actualización' : 'Creación'}
              activo={porActualizacion}
            >
              <Opciones
                opciones={[{ valor: 'created_at', label: 'Creación' }, { valor: 'updated_at', label: 'Actualización' }]}
                elegidos={[filtros.dateFilterField]}
                onElegir={(valor) => { setCampo('dateFilterField', valor); setMenu(null); }}
              />
            </FiltroMenu>

            <FiltroMenu
              {...propsMenu('mes')}
              icon={<Calendar size={16} />}
              label={etiquetaVarios(selectedMes, { todos: 'Todos los meses', plural: 'meses', nombre: etiquetaMes })}
              activo={selectedMes.length > 0}
              onClear={() => setCampo('selectedMes', [])}
            >
              <Opciones
                varios
                opciones={conCantidad(opcionesMes, selectedMes)}
                elegidos={selectedMes}
                onElegir={(valor) => setFecha({ selectedMes: alternarValor(selectedMes, valor) })}
                todos="Todos los meses"
                onTodos={() => setCampo('selectedMes', [])}
                aviso={aviso}
              />
            </FiltroMenu>

            <FiltroMenu
              {...propsMenu('periodo')}
              icon={<CalendarRange size={16} />}
              label={etiquetaVarios(selectedPeriodo, {
                todos: 'Todos los periodos',
                plural: 'periodos',
                nombre: (valor) => opcionesPeriodo.find((periodo) => periodo.valor === valor)?.label,
              })}
              activo={selectedPeriodo.length > 0}
              onClear={() => setCampo('selectedPeriodo', [])}
              ancho={256}
            >
              <Opciones
                varios
                opciones={conCantidad(opcionesPeriodo, selectedPeriodo)}
                elegidos={selectedPeriodo}
                onElegir={(valor) => setFecha({ selectedPeriodo: alternarValor(selectedPeriodo, valor) })}
                todos="Todos los periodos"
                onTodos={() => setCampo('selectedPeriodo', [])}
                aviso={aviso}
              />
            </FiltroMenu>

            <FiltroDia
              {...propsMenu('dia')}
              value={selectedDia}
              hoy={hoy}
              limpiarCon={null}
              zIndex={CAPA_MENU}
              onChange={(iso) => (iso ? setFecha({ selectedDia: iso }) : setCampo('selectedDia', null))}
            />

            <FiltroMenu
              {...propsMenu('etapas')}
              icon={<Tag size={16} />}
              label={etiquetaVarios(filtros.etapas, { todos: 'Todas las etapas', plural: 'etapas', nombre: nombreEtapa })}
              activo={filtros.etapas.length > 0}
              onClear={() => setCampo('etapas', [])}
            >
              <Opciones
                varios
                opciones={opcionesEtapa}
                elegidos={filtros.etapas}
                onElegir={(valor) => alternar('etapas', valor)}
                todos="Todas las etapas"
                onTodos={() => setCampo('etapas', [])}
                aviso={aviso}
              />
            </FiltroMenu>

            {MENUS_ATRIBUTO.map(({ campo, icono, nombre: titulo, todos, buscar, ancho }) => (
              <FiltroMenu
                key={campo}
                {...propsMenu(campo)}
                icon={icono}
                label={filtros[campo].length ? `${titulo} (${filtros[campo].length})` : titulo}
                activo={filtros[campo].length > 0}
                onClear={() => setCampo(campo, [])}
                ancho={ancho}
              >
                <Opciones
                  varios
                  opciones={opcionesDe(campo)}
                  elegidos={filtros[campo]}
                  onElegir={(valor) => alternar(campo, valor)}
                  todos={todos}
                  onTodos={() => setCampo(campo, [])}
                  buscar={buscar}
                  aviso={aviso}
                />
              </FiltroMenu>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {BOTONES_LISTA.map(({ campo, valor, texto }, i) => {
              const activo = filtros[campo] === valor;
              return (
                <button
                  key={texto}
                  type="button"
                  aria-pressed={activo}
                  onClick={() => setCampo(campo, activo ? null : valor)}
                  className={`${PILL} ${activo ? PILL_ON : PILL_IDLE}`}
                >
                  {campo === 'filtroHot' ? <Flame size={16} /> : null}
                  {texto}
                  {resultado ? <span className="tabular-nums opacity-70">({formatoConteoLeads(resultado.botones[i])})</span> : null}
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-[#1717AF]/20 bg-[#1717AF]/5 px-4 py-3">
            <div className="text-3xl font-bold tabular-nums text-[#02214A]">
              {cargando ? '…' : formatoConteoLeads(leads.length)}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {comercialLista
                ? 'leads de este comercial, con teléfono y fuera del ciclo, que entrarían a esta lista'
                : 'elige el comercial para ver cuántos leads entrarían a esta lista'}
            </p>
          </div>

          {error ? <p className="text-sm text-rose-500">{error}</p> : null}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 hover:border-slate-300"
          >
            Cancelar
          </button>
          {/* Un botón apagado no recibe el mouse ni el toque: el motivo lo muestra la caja. */}
          <span
            className={`group relative inline-flex rounded-xl focus:outline-none ${puedeGenerar ? '' : 'cursor-not-allowed'}`}
            tabIndex={motivo ? 0 : undefined}
            aria-describedby={motivo ? 'motivo-no-generar' : undefined}
          >
            <button
              type="button"
              onClick={generar}
              disabled={!puedeGenerar}
              className={`rounded-xl px-4 py-2.5 text-sm font-medium transition-all duration-200 ${
                puedeGenerar
                  ? 'bg-[#1717AF] text-white hover:bg-[#02214A]'
                  : 'pointer-events-none bg-slate-100 text-slate-400'
              }`}
            >
              {generando ? 'Generando…' : 'Generar'}
            </button>
            {motivo ? (
              <span
                id="motivo-no-generar"
                role="tooltip"
                className="pointer-events-none absolute bottom-full right-0 z-10 mb-2 w-max max-w-[240px] rounded-lg bg-slate-800 px-3 py-2 text-xs text-white opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100 group-focus:opacity-100"
              >
                {motivo}
              </span>
            ) : null}
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
