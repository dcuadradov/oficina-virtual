import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  CalendarRange,
  ChevronDown,
  Flag,
  Flame,
  Globe,
  MessageSquare,
  Search,
  Tag,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { supabase } from '../../../../supabaseClient';
import { toFechaISOLocal } from '../../../../utils/pitchRange';
import { filtrarCategoriasSeguimiento } from '../../categoriaFilter';
import { etiquetaMes } from '../Informe/informeFiltros';
import FilterPanel from '../FilterPanel';
import FiltroDia from '../FiltroDia';
import { buscarLeadsParaLista, cargarCatalogosLista } from './consultaLeadsLista';
import {
  comercialDeLista,
  filtrosListaVacios,
  motivoNoGenerar,
  NOMBRE_LISTA_MAX,
  nombreListaLimpio,
  nombreListaValido,
} from './listasLlamadas';
import { crearMemoriaLista, idsEnCicloAbierto } from './lecturasLista';
import { mensajeErrorLista } from './listasApi';

const PILL = 'flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 border';
const PILL_IDLE = 'bg-white text-slate-600 border-slate-200 hover:border-[#1717AF]/50 hover:text-[#1717AF]';
const PILL_ON = 'bg-[#1717AF] text-white border-[#1717AF] shadow-md shadow-[#1717AF]/20';
const CAPA_MENU = 90;

function coincideTexto(valor, busqueda) {
  if (!busqueda) return true;
  return String(valor || '').toLowerCase().includes(busqueda.trim().toLowerCase());
}

function FiltroMenu({
  icon,
  label,
  activo,
  abierto,
  onToggle,
  onClear,
  busqueda,
  onBusqueda,
  placeholderBusqueda,
  ancho = 240,
  children,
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
          className="filter-dropdown flex max-h-72 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white py-2 shadow-xl"
          style={{ zIndex: CAPA_MENU }}
        >
          {onBusqueda ? (
            <div className="border-b border-slate-100 p-2">
              <div className="relative">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={busqueda}
                  onChange={(event) => onBusqueda(event.target.value)}
                  onClick={(event) => event.stopPropagation()}
                  placeholder={placeholderBusqueda}
                  autoFocus
                  className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-sm focus:border-[#1717AF] focus:outline-none focus:ring-1 focus:ring-[#1717AF]/30"
                />
              </div>
            </div>
          ) : null}
          <div className="overflow-y-auto">{children}</div>
        </FilterPanel>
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

export default function ModalCrearLista({
  abierto,
  onClose,
  onGenerar,
  comerciales = [],
  monthConfigs = {},
  puedeVerTodos = false,
  userEmail,
  comercialInicial = '',
  etapasFunnel = { etapas: [] },
}) {
  const [filtros, setFiltros] = useState(() => filtrosListaVacios(comercialInicial));
  const [nombre, setNombre] = useState('');
  const [menu, setMenu] = useState(null);
  const [busquedas, setBusquedas] = useState({});
  const [catalogos, setCatalogos] = useState({ categorias: [], tags: [], fuentes: [], paises: [], referidos: [] });
  const [leads, setLeads] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState('');
  const memoria = useRef(null);
  const hoy = toFechaISOLocal(new Date());
  const periodos = useMemo(() => periodosMartes(), []);

  useEffect(() => {
    if (!abierto) return undefined;
    setFiltros(filtrosListaVacios(puedeVerTodos ? comercialInicial : userEmail));
    setNombre('');
    setMenu(null);
    setBusquedas({});
    setError('');
    memoria.current = crearMemoriaLista();
    idsEnCicloAbierto(supabase, memoria.current).catch(() => {});
    cargarCatalogosLista(supabase).then(setCatalogos).catch(() => {});
    return undefined;
  }, [abierto, comercialInicial, puedeVerTodos, userEmail]);

  useEffect(() => {
    if (!abierto) return undefined;
    const control = new AbortController();
    const { signal } = control;
    setCargando(true);
    const timer = setTimeout(() => {
      buscarLeadsParaLista(supabase, {
        filtros,
        userEmail,
        puedeVerTodos,
        monthConfigs,
        memoria: memoria.current,
        signal,
      })
        .then((filas) => {
          if (signal.aborted) return;
          setLeads(filas);
          setError('');
        })
        .catch((err) => {
          if (signal.aborted) return;
          setLeads([]);
          setError(mensajeErrorLista(err));
        })
        .finally(() => {
          if (!signal.aborted) setCargando(false);
        });
    }, 180);
    return () => {
      clearTimeout(timer);
      control.abort();
    };
  }, [abierto, filtros, userEmail, puedeVerTodos, monthConfigs]);

  const setCampo = (campo, valor) => setFiltros((prev) => ({ ...prev, [campo]: valor }));
  const toggleLista = (campo, valor) => {
    setFiltros((prev) => {
      const actual = prev[campo] || [];
      const next = actual.includes(valor) ? actual.filter((item) => item !== valor) : [...actual, valor];
      return { ...prev, [campo]: next };
    });
  };

  const comercialLista = comercialDeLista({
    puedeVerTodos,
    comercial: filtros.comercial,
    userEmail,
  });
  const comercialLabel = comerciales.find((item) => item.email === comercialLista)?.nombre
    || comercialLista
    || 'Elige el comercial';
  const etapas = etapasFunnel?.etapas || [];
  const categoriasFiltradas = useMemo(
    () => filtrarCategoriasSeguimiento(catalogos.categorias, busquedas.categoria || ''),
    [catalogos.categorias, busquedas.categoria],
  );
  const setBusquedaMenu = (campo, valor) => setBusquedas((prev) => ({ ...prev, [campo]: valor }));
  const abrirMenu = (menuNombre, valor) => {
    setMenu(valor ? menuNombre : null);
    if (!valor) setBusquedas((prev) => ({ ...prev, [menuNombre]: '' }));
  };

  if (!abierto) return null;

  const motivo = motivoNoGenerar({
    nombre,
    comercial: comercialLista,
    cargando,
    total: leads.length,
    hayError: Boolean(error),
  });
  const puedeGenerar = !motivo && !generando;

  const generar = async () => {
    if (!puedeGenerar) return;
    setGenerando(true);
    setError('');
    try {
      await onGenerar?.({
        filtros,
        leads,
        nombre: nombreListaLimpio(nombre),
        comercialEmail: comercialLista,
      });
    } catch (err) {
      setError(mensajeErrorLista(err));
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
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                <Search size={16} className="text-slate-400" />
              </div>
              <input
                type="text"
                value={filtros.busqueda}
                onChange={(event) => setCampo('busqueda', event.target.value)}
                placeholder="Buscar lead..."
                className={`w-56 rounded-xl border py-2.5 pl-9 pr-8 text-sm transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#1717AF]/20 ${
                  filtros.busqueda
                    ? 'border-[#1717AF] bg-[#1717AF]/5 text-slate-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              />
            </div>

            {puedeVerTodos ? (
              <FiltroMenu
                icon={<Users size={16} />}
                label={comercialLabel}
                activo={Boolean(filtros.comercial)}
                abierto={menu === 'comercial'}
                onToggle={(valor) => abrirMenu('comercial', valor)}
                busqueda={busquedas.comercial || ''}
                onBusqueda={(valor) => setBusquedaMenu('comercial', valor)}
                placeholderBusqueda="Buscar comercial..."
                ancho={280}
              >
                {comerciales.filter((item) => coincideTexto(item.nombre || item.email, busquedas.comercial)).map((item) => (
                  <OpcionMenu
                    key={item.email}
                    activa={filtros.comercial === item.email}
                    onClick={() => { setCampo('comercial', item.email); setMenu(null); }}
                  >
                    {item.nombre || item.email}
                  </OpcionMenu>
                ))}
              </FiltroMenu>
            ) : null}

            <FiltroMenu
              icon={<Calendar size={16} />}
              label={filtros.dateFilterField === 'updated_at' ? 'Actualización' : 'Creación'}
              activo={filtros.dateFilterField === 'updated_at'}
              abierto={menu === 'campoFecha'}
              onToggle={(valor) => abrirMenu('campoFecha', valor)}
            >
              <OpcionMenu activa={filtros.dateFilterField === 'created_at'} onClick={() => { setCampo('dateFilterField', 'created_at'); setMenu(null); }}>
                Creación
              </OpcionMenu>
              <OpcionMenu activa={filtros.dateFilterField === 'updated_at'} onClick={() => { setCampo('dateFilterField', 'updated_at'); setMenu(null); }}>
                Actualización
              </OpcionMenu>
            </FiltroMenu>

            <FiltroMenu
              icon={<Calendar size={16} />}
              label={filtros.selectedMes ? etiquetaMes(filtros.selectedMes) : 'Todos los meses'}
              activo={Boolean(filtros.selectedMes)}
              abierto={menu === 'mes'}
              onToggle={(valor) => abrirMenu('mes', valor)}
              onClear={() => setCampo('selectedMes', null)}
            >
              <OpcionMenu activa={!filtros.selectedMes} onClick={() => { setCampo('selectedMes', null); setMenu(null); }}>
                Todos los meses
              </OpcionMenu>
              {mesesRecientes().map((mes) => (
                <OpcionMenu
                  key={mes.valor}
                  activa={filtros.selectedMes === mes.valor}
                  onClick={() => {
                    setFiltros((prev) => ({ ...prev, selectedMes: mes.valor, selectedPeriodo: null, selectedDia: null }));
                    setMenu(null);
                  }}
                >
                  {mes.label}
                </OpcionMenu>
              ))}
            </FiltroMenu>

            <FiltroMenu
              icon={<CalendarRange size={16} />}
              label={periodos.find((periodo) => periodo.valor === filtros.selectedPeriodo)?.label || 'Todos los periodos'}
              activo={Boolean(filtros.selectedPeriodo)}
              abierto={menu === 'periodo'}
              onToggle={(valor) => abrirMenu('periodo', valor)}
              onClear={() => setCampo('selectedPeriodo', null)}
              ancho={256}
            >
              <OpcionMenu activa={!filtros.selectedPeriodo} onClick={() => { setCampo('selectedPeriodo', null); setMenu(null); }}>
                Todos los periodos
              </OpcionMenu>
              {periodos.map((periodo) => (
                <OpcionMenu
                  key={periodo.valor}
                  activa={filtros.selectedPeriodo === periodo.valor}
                  onClick={() => {
                    setFiltros((prev) => ({ ...prev, selectedPeriodo: periodo.valor, selectedMes: null, selectedDia: null }));
                    setMenu(null);
                  }}
                >
                  {periodo.label}
                </OpcionMenu>
              ))}
            </FiltroMenu>

            <FiltroDia
              value={typeof filtros.selectedDia === 'string' ? filtros.selectedDia : filtros.selectedDia?.start}
              hoy={hoy}
              abierto={menu === 'dia'}
              limpiarCon={null}
              zIndex={90}
              onToggle={(valor) => abrirMenu('dia', valor)}
              onChange={(iso) => {
                setFiltros((prev) => ({
                  ...prev,
                  selectedDia: iso || null,
                  selectedMes: iso ? null : prev.selectedMes,
                  selectedPeriodo: iso ? null : prev.selectedPeriodo,
                }));
              }}
            />

            <FiltroMenu
              icon={<Tag size={16} />}
              label={filtros.etapas.length ? `${filtros.etapas.length} etapa${filtros.etapas.length > 1 ? 's' : ''}` : 'Todas las etapas'}
              activo={filtros.etapas.length > 0}
              abierto={menu === 'etapa'}
              onToggle={(valor) => abrirMenu('etapa', valor)}
              onClear={() => setCampo('etapas', [])}
            >
              {etapas.map((etapa) => (
                <OpcionMenu
                  key={etapa.id}
                  activa={filtros.etapas.includes(etapa.id)}
                  onClick={() => toggleLista('etapas', etapa.id)}
                >
                  {etapa.label}
                </OpcionMenu>
              ))}
            </FiltroMenu>

            <FiltroMenu
              icon={<Tag size={16} />}
              label={filtros.tags.length ? `Tags (${filtros.tags.length})` : 'Tags'}
              activo={filtros.tags.length > 0}
              abierto={menu === 'tag'}
              onToggle={(valor) => abrirMenu('tag', valor)}
              onClear={() => setCampo('tags', [])}
              busqueda={busquedas.tag || ''}
              onBusqueda={(valor) => setBusquedaMenu('tag', valor)}
              placeholderBusqueda="Buscar tag..."
            >
              {catalogos.tags.filter((tag) => coincideTexto(tag, busquedas.tag)).map((tag) => (
                <OpcionMenu key={tag} activa={filtros.tags.includes(tag)} onClick={() => toggleLista('tags', tag)}>
                  {tag}
                </OpcionMenu>
              ))}
            </FiltroMenu>

            <FiltroMenu
              icon={<Globe size={16} />}
              label={filtros.fuentes.length ? `Fuente (${filtros.fuentes.length})` : 'Fuente'}
              activo={filtros.fuentes.length > 0}
              abierto={menu === 'fuente'}
              onToggle={(valor) => abrirMenu('fuente', valor)}
              onClear={() => setCampo('fuentes', [])}
              busqueda={busquedas.fuente || ''}
              onBusqueda={(valor) => setBusquedaMenu('fuente', valor)}
              placeholderBusqueda="Buscar fuente..."
            >
              {catalogos.fuentes.filter((fuente) => coincideTexto(fuente, busquedas.fuente)).map((fuente) => (
                <OpcionMenu key={fuente} activa={filtros.fuentes.includes(fuente)} onClick={() => toggleLista('fuentes', fuente)}>
                  {fuente}
                </OpcionMenu>
              ))}
            </FiltroMenu>

            <FiltroMenu
              icon={<Flag size={16} />}
              label={filtros.paises.length ? `País (${filtros.paises.length})` : 'País'}
              activo={filtros.paises.length > 0}
              abierto={menu === 'pais'}
              onToggle={(valor) => abrirMenu('pais', valor)}
              onClear={() => setCampo('paises', [])}
              busqueda={busquedas.pais || ''}
              onBusqueda={(valor) => setBusquedaMenu('pais', valor)}
              placeholderBusqueda="Buscar país..."
              ancho={280}
            >
              {catalogos.paises.filter((pais) => coincideTexto(pais, busquedas.pais)).map((pais) => (
                <OpcionMenu key={pais} activa={filtros.paises.includes(pais)} onClick={() => toggleLista('paises', pais)}>
                  {pais}
                </OpcionMenu>
              ))}
            </FiltroMenu>

            <FiltroMenu
              icon={<UserPlus size={16} />}
              label={filtros.referido || 'Referido por'}
              activo={Boolean(filtros.referido)}
              abierto={menu === 'referido'}
              onToggle={(valor) => abrirMenu('referido', valor)}
              onClear={() => setCampo('referido', '')}
              busqueda={busquedas.referido || ''}
              onBusqueda={(valor) => setBusquedaMenu('referido', valor)}
              placeholderBusqueda="Buscar referido..."
            >
              <OpcionMenu activa={!filtros.referido} onClick={() => { setCampo('referido', ''); setMenu(null); }}>
                Todos
              </OpcionMenu>
              {catalogos.referidos.filter((referido) => coincideTexto(referido, busquedas.referido)).map((referido) => (
                <OpcionMenu
                  key={referido}
                  activa={filtros.referido === referido}
                  onClick={() => { setCampo('referido', referido); setMenu(null); }}
                >
                  {referido}
                </OpcionMenu>
              ))}
            </FiltroMenu>

            <FiltroMenu
              icon={<MessageSquare size={16} />}
              label={filtros.categoria || 'Categoría seguimiento'}
              activo={Boolean(filtros.categoria)}
              abierto={menu === 'categoria'}
              onToggle={(valor) => abrirMenu('categoria', valor)}
              onClear={() => setCampo('categoria', '')}
              busqueda={busquedas.categoria || ''}
              onBusqueda={(valor) => setBusquedaMenu('categoria', valor)}
              placeholderBusqueda="Buscar categoría..."
              ancho={288}
            >
              <OpcionMenu activa={!filtros.categoria} onClick={() => { setCampo('categoria', ''); setMenu(null); }}>
                Todas
              </OpcionMenu>
              {categoriasFiltradas.map((cat) => (
                <OpcionMenu
                  key={cat.categoria}
                  activa={filtros.categoria === cat.categoria}
                  onClick={() => { setCampo('categoria', cat.categoria); setMenu(null); }}
                >
                  {cat.categoria}
                </OpcionMenu>
              ))}
            </FiltroMenu>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              ['filtroHot', true, 'Hot', filtros.filtroHot],
              ['soloSinSeguimiento', true, 'Sin seguimiento', filtros.soloSinSeguimiento],
              ['filtroWhatsApp', 'abierta', 'WhatsApp abierto', filtros.filtroWhatsApp === 'abierta'],
              ['filtroWhatsApp', 'cerrada', 'WhatsApp cerrado', filtros.filtroWhatsApp === 'cerrada'],
              ['filtroEmdi', 'activo', 'Emdi activo', filtros.filtroEmdi === 'activo'],
              ['filtroEmdi', 'inactivo', 'Emdi inactivo', filtros.filtroEmdi === 'inactivo'],
              ['filtroGestionWA', 'respond', 'Gestión WA Respond', filtros.filtroGestionWA === 'respond'],
              ['filtroGestionWA', 'personal', 'WA Business', filtros.filtroGestionWA === 'personal'],
            ].map(([campo, valor, texto, activo]) => (
              <button
                key={`${campo}-${valor}`}
                type="button"
                onClick={() => setCampo(campo, activo ? (campo === 'filtroHot' || campo === 'soloSinSeguimiento' ? false : (campo === 'filtroWhatsApp' ? 'todos' : null)) : valor)}
                className={`${PILL} ${activo ? PILL_ON : PILL_IDLE}`}
              >
                {campo === 'filtroHot' ? <Flame size={16} /> : null}
                {texto}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-[#1717AF]/20 bg-[#1717AF]/5 px-4 py-3">
            <div className="text-3xl font-bold tabular-nums text-[#02214A]">
              {cargando ? '…' : leads.length}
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
