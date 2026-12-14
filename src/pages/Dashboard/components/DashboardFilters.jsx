import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Users, Calendar, CalendarRange, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, X, Search, MessageSquare, Tag, Loader2, Globe, Flag, UserPlus, Smartphone, Settings, Check } from 'lucide-react';
import { getCountryFlag } from '../../../utils/countryFlags';
import { filtrarPaises, formatoConteoLeads } from '../paisFilter';
import { filtrarCategoriasSeguimiento } from '../categoriaFilter';
import { toFechaISOLocal } from '../../../utils/pitchRange';
import { comoLista, fijarLista, normalizarDia, toggleEnLista } from '../../../utils/fechaSeleccion';
import StickyFiltersHost from './StickyFiltersHost';
import FilterPanel from './FilterPanel';

/**
 * Determina si un usuario está conectado basado en su última conexión
 * @param {string} ultimaConexion - Timestamp de última conexión
 * @returns {boolean} true si conectado (menos de 2 minutos)
 */
const isUserOnline = (ultimaConexion) => {
  if (!ultimaConexion) return false;
  const lastConnection = new Date(ultimaConexion);
  const now = new Date();
  const diffMinutes = (now - lastConnection) / (1000 * 60);
  return diffMinutes < 2;
};

/**
 * Formatea la última conexión de manera legible
 * @param {string} ultimaConexion - Timestamp de última conexión
 * @returns {string} Texto formateado
 */
const formatLastConnection = (ultimaConexion) => {
  if (!ultimaConexion) return 'Sin datos';
  
  const lastConnection = new Date(ultimaConexion);
  const now = new Date();
  const diffMs = now - lastConnection;
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffHours / 24);
  const remainingHours = diffHours % 24;
  const remainingMinutes = diffMinutes % 60;
  
  if (diffMinutes < 2) {
    return 'Conectado ahora';
  }
  
  // Formatear tiempo transcurrido
  let tiempoTranscurrido = '';
  if (diffDays >= 1) {
    // Más de 24 horas: mostrar días, horas y minutos
    tiempoTranscurrido = `${diffDays} día${diffDays > 1 ? 's' : ''}, ${remainingHours}h y ${remainingMinutes}min`;
  } else if (diffHours >= 1) {
    // Entre 1 y 24 horas: mostrar horas y minutos
    tiempoTranscurrido = `${diffHours}h y ${remainingMinutes}min`;
  } else {
    // Menos de 1 hora: solo minutos
    tiempoTranscurrido = `${diffMinutes}min`;
  }
  
  return `Inactivo. Última conexión hace ${tiempoTranscurrido}`;
};

/**
 * Genera periodos de martes a martes para un rango de fechas (solo hasta el actual)
 * @param {number} monthsBack - Meses hacia atrás
 * @returns {Array} Lista de periodos
 */
const generateTuesdayPeriods = (monthsBack = 6) => {
  const periods = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const startDate = new Date(today);
  startDate.setMonth(startDate.getMonth() - monthsBack);
  
  // Ajustar al primer martes del rango
  const startDay = startDate.getDay();
  const daysToTuesday = startDay <= 2 ? 2 - startDay : 9 - startDay;
  startDate.setDate(startDate.getDate() + daysToTuesday);
  startDate.setHours(0, 0, 0, 0);
  
  let currentStart = new Date(startDate);
  
  // Solo generar hasta el periodo que contiene hoy (no futuros)
  while (currentStart <= today) {
    const periodEnd = new Date(currentStart);
    periodEnd.setDate(periodEnd.getDate() + 6); // Hasta el lunes siguiente (7 días - 1)
    
    const formatDate = (date) => {
      return date.toLocaleDateString('es-ES', { 
        day: 'numeric', 
        month: 'short'
      });
    };
    
    const formatDateISO = (date) => toFechaISOLocal(date);
    
    periods.push({
      value: `${formatDateISO(currentStart)}_${formatDateISO(periodEnd)}`,
      label: `${formatDate(currentStart)} - ${formatDate(periodEnd)}`,
      start: new Date(currentStart),
      end: new Date(periodEnd),
      year: currentStart.getFullYear()
    });
    
    // Siguiente martes
    currentStart.setDate(currentStart.getDate() + 7);
  }
  
  return periods.reverse(); // Más recientes primero
};

/**
 * Genera opciones de meses para los últimos N meses
 * @param {number} monthsBack - Número de meses hacia atrás
 * @returns {Array} Lista de meses
 */
const generateMonthOptions = (monthsBack = 12) => {
  const months = [];
  const today = new Date();
  
  for (let i = 0; i <= monthsBack; i++) {
    const date = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const monthName = date.toLocaleDateString('es-ES', { month: 'long' });
    const year = date.getFullYear();
    
    months.push({
      value: `${year}-${String(date.getMonth() + 1).padStart(2, '0')}`,
      label: `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} ${year}`,
      month: date.getMonth(),
      year: year
    });
  }
  
  return months;
};

// En el celular la fila se desliza. En pantallas grandes vuelve a partirse en líneas.
const FILTER_ROW_SCROLL =
  'w-full min-w-0 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:overflow-visible';
const FILTER_ROW =
  'inline-flex w-max items-center gap-3 [&>*]:shrink-0 lg:flex lg:w-full lg:flex-wrap';

const DashboardFilters = ({
  comerciales = [],
  selectedComercial,
  onComercialChange,
  selectedMes,
  onMesChange,
  selectedPeriodo,
  onPeriodoChange,
  selectedDia,
  onDiaChange,
  selectedCategoria,
  onCategoriaChange,
  categorias = [],
  selectedTag,
  onTagChange,
  tags = [],
  selectedFuente,
  onFuenteChange,
  fuentes = [],
  selectedPais = [],
  onPaisChange,
  paises = [],
  showPaisFilter = false,
  selectedReferido,
  onReferidoChange,
  referidos = [],
  filtroGestionWA,
  onFiltroGestionWAChange,
  showComercialFilter = false,
  showOnlyComercial = false,
  searchQuery = '',
  onSearchChange,
  onRefreshComerciales,
  dateFilterField = 'created_at',
  onDateFilterFieldChange,
  dateFilterToggleHint,
  // Si no hay mes/periodo/día elegido, este periodo se muestra como
  // seleccionado (el de Mis Pitch cuando consulta la semana en curso).
  periodoImplicito = null,
  showDateFilterToggle = true,
  puedeVerTodos = false,
  monthConfigs = {},
  onSaveMonthConfig,
  showSearch = true,
  showTagFilter = true,
  showFuenteFilter = true,
  showReferidoFilter = true,
  showGestionWAFilter = true,
  // Si true: el filtro de tags acumula cambios localmente y solo aplica al
  // hacer click en "Filtrar". Útil cuando los datos son costosos de recargar
  // (e.g. Mis Pitch).
  tagsStaged = false,
  // Atajos de selección rápida para el filtro de tags. Forma:
  //   [{ id, label, tags: string[] | 'all' }]
  // Cuando se proveen, reemplazan el toggle "Seleccionar todos".
  tagPresets = null,
  // Filtros extra que se renderizan al final de la 2ª fila, fluyendo en el
  // mismo contenedor que los demás filtros (e.g. dimensiones de Mis Pitch).
  children = null,
  // Filtros que van en la 1ª fila, al lado del día.
  startChildren = null,
}) => {
  const filterAnchors = useRef(null);
  if (!filterAnchors.current) {
    const keys = ['mes', 'periodo', 'dia', 'comercial', 'categoria', 'tag', 'fuente', 'pais', 'referido', 'gestionWA'];
    const make = () => Object.fromEntries(keys.map((key) => [key, { current: null }]));
    // Página y header no pueden compartir el ref: al desmontar una copia,
    // React deja el ref en null y el menú de la otra se esconde.
    filterAnchors.current = { page: make(), header: make() };
  }
  const [comercialOpen, setComercialOpen] = useState(false);
  const [mesOpen, setMesOpen] = useState(false);
  const [configMonth, setConfigMonth] = useState(null);
  const [configCalMonth, setConfigCalMonth] = useState(null);
  const [configRange, setConfigRange] = useState({ start: null, end: null });
  const [configStep, setConfigStep] = useState('start');
  const [savingConfig, setSavingConfig] = useState(false);
  const [periodoOpen, setPeriodoOpen] = useState(false);
  const [diaOpen, setDiaOpen] = useState(false);
  const [categoriaOpen, setCategoriaOpen] = useState(false);
  const [categoriaBusqueda, setCategoriaBusqueda] = useState('');
  const [tagOpen, setTagOpen] = useState(false);
  // Buffer local para modo staged (cambios pendientes hasta hacer click en
  // "Filtrar"). En modo no-staged este estado se ignora.
  const [pendingTags, setPendingTags] = useState(selectedTag || []);
  // Re-sincroniza el buffer cuando el dropdown se abre (snapshot del estado
  // aplicado actual). No depende de selectedTag para evitar re-sync mientras
  // el usuario está editando.
  useEffect(() => {
    if (tagOpen && tagsStaged) {
      setPendingTags(selectedTag || []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tagOpen, tagsStaged]);
  const [fuenteOpen, setFuenteOpen] = useState(false);
  const [paisOpen, setPaisOpen] = useState(false);
  const [paisBusqueda, setPaisBusqueda] = useState('');
  const [referidoOpen, setReferidoOpen] = useState(false);
  const [referidoBusqueda, setReferidoBusqueda] = useState('');
  const [gestionWAOpen, setGestionWAOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(new Date());
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const searchTimeoutRef = useRef(null);
  
  // Estados para configuración de comerciales
  const [updatingComercial, setUpdatingComercial] = useState(null); // card_id del comercial que se está actualizando
  const [performanceDropdownOpen, setPerformanceDropdownOpen] = useState(null); // card_id del dropdown abierto
  const [toastMessage, setToastMessage] = useState(null);
  
  // Opciones de performance (colores igual que en Métricas)
  const performanceOptions = [
    { value: 'Top', label: 'Top', color: 'emerald', bg: 'bg-emerald-500', bgLight: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
    { value: 'Successful', label: 'Successful', color: 'orange', bg: 'bg-orange-500', bgLight: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-200' },
    { value: 'Low', label: 'Low', color: 'violet', bg: 'bg-violet-500', bgLight: 'bg-violet-50', text: 'text-violet-700', border: 'border-violet-200' }
  ];
  
  // Función para actualizar configuración del comercial via webhook
  const handleComercialConfigUpdate = async (comercial, tipo, valor) => {
    if (!comercial?.card_id) return;
    
    setUpdatingComercial(`${comercial.card_id}-${tipo}`);
    
    try {
      // Para disponibilidad, convertir boolean a "Activo"/"Inactivo"
      const valorFinal = tipo === 'disponibilidad' 
        ? (valor ? 'Activo' : 'Inactivo') 
        : valor;
      
      const response = await fetch('https://api.mdenglish.us/webhook/cambiar_de_estado_a_los_comerciales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          card_id: comercial.card_id,
          tipo: tipo, // 'disponibilidad' o 'performance'
          valor: valorFinal
        })
      });
      
      if (!response.ok) {
        throw new Error('Error al actualizar');
      }
      
      const result = await response.json();
      
      if (result) {
        // Refrescar lista de comerciales
        onRefreshComerciales?.();
        
        // Mostrar toast de éxito
        const mensaje = tipo === 'disponibilidad' 
          ? `${comercial.nombre} ahora está ${valorFinal}`
          : `Performance de ${comercial.nombre} actualizado a ${valorFinal}`;
        setToastMessage(mensaje);
        setTimeout(() => setToastMessage(null), 3000);
      }
    } catch (error) {
      console.error('Error actualizando comercial:', error);
      setToastMessage('Error al actualizar configuración');
      setTimeout(() => setToastMessage(null), 3000);
    } finally {
      setUpdatingComercial(null);
      setPerformanceDropdownOpen(null);
    }
  };

  // Debounce para la búsqueda (esperar 400ms después de dejar de escribir)
  const handleSearchChange = (value) => {
    setLocalSearch(value);
    
    // Limpiar timeout anterior
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    
    // Crear nuevo timeout
    searchTimeoutRef.current = setTimeout(() => {
      onSearchChange?.(value);
    }, 400);
  };

  // Limpiar timeout al desmontar
  useEffect(() => {
    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, []);

  // Generar opciones
  const monthOptions = useMemo(() => generateMonthOptions(12), []);
  const periodOptions = useMemo(() => generateTuesdayPeriods(6, 4), []);

  // Encontrar el periodo actual (el que contiene la fecha de hoy)
  const currentPeriod = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return periodOptions.find((p) => {
      const start = new Date(p.start);
      const end = new Date(p.end);
      start.setHours(0, 0, 0, 0);
      end.setHours(0, 0, 0, 0);
      return today >= start && today <= end;
    });
  }, [periodOptions]);

  // Encontrar el mes actual
  const currentMonth = useMemo(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  }, []);
  
  // Cerrar dropdowns al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest('.filter-dropdown') && !e.target.closest('.month-config-modal')) {
        setComercialOpen(false);
        setMesOpen(false);
        setPeriodoOpen(false);
        setDiaOpen(false);
        setCategoriaOpen(false);
        setTagOpen(false);
        setFuenteOpen(false);
        setPaisOpen(false);
        setReferidoOpen(false);
        setGestionWAOpen(false);
        setPerformanceDropdownOpen(null);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!referidoOpen) setReferidoBusqueda('');
  }, [referidoOpen]);

  useEffect(() => {
    if (!categoriaOpen) setCategoriaBusqueda('');
  }, [categoriaOpen]);

  useEffect(() => {
    if (!paisOpen) setPaisBusqueda('');
  }, [paisOpen]);

  const referidosFiltrados = useMemo(() => {
    const normalizar = (s) => (s || '').toString().toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const term = normalizar(referidoBusqueda.trim());
    if (!term) return referidos;
    return referidos.filter((referido) => normalizar(referido).includes(term));
  }, [referidos, referidoBusqueda]);

  const paisesFiltrados = useMemo(
    () => filtrarPaises(paises, paisBusqueda),
    [paises, paisBusqueda],
  );

  const categoriasFiltradas = useMemo(
    () => filtrarCategoriasSeguimiento(categorias, categoriaBusqueda),
    [categorias, categoriaBusqueda],
  );
  
  // Obtener label del comercial seleccionado
  const selectedComercialLabel = comerciales.find(c => c.email === selectedComercial)?.nombre || 'Todos los comerciales';
  
  const mesesMarcados = comoLista(selectedMes);
  const periodosMarcados = comoLista(selectedPeriodo);
  const diaSel = normalizarDia(selectedDia);
  const [mesesPendientes, setMesesPendientes] = useState(mesesMarcados);
  const [periodosPendientes, setPeriodosPendientes] = useState(periodosMarcados);

  useEffect(() => {
    if (mesOpen) setMesesPendientes(comoLista(selectedMes));
  }, [mesOpen, selectedMes]);

  useEffect(() => {
    if (periodoOpen) setPeriodosPendientes(comoLista(selectedPeriodo));
  }, [periodoOpen, selectedPeriodo]);

  const etiquetaCorta = (opciones, marcados, vacio, unidad) => {
    if (!marcados.length) return vacio;
    if (marcados.length === 1) return opciones.find((opcion) => opcion.value === marcados[0])?.label || marcados[0];
    if (marcados.length <= 3) {
      return marcados.map((valor) => {
        const opcion = opciones.find((item) => item.value === valor);
        return opcion ? opcion.label.split(' ')[0].slice(0, 3) : valor;
      }).join(', ');
    }
    return `${marcados.length} ${unidad}`;
  };

  const selectedMesLabel = etiquetaCorta(monthOptions, mesesMarcados, 'Todos los meses', 'meses');

  const periodoEfectivo = periodosMarcados.length
    ? periodosMarcados[0]
    : (!mesesMarcados.length && !diaSel && periodoImplicito?.value) || null;
  const selectedPeriodoLabel = periodosMarcados.length > 1
    ? `${periodosMarcados.length} periodos`
    : periodosMarcados.length === 1
    ? (periodOptions.find((p) => p.value === periodosMarcados[0])?.label || periodosMarcados[0])
    : (periodOptions.find((p) => p.value === periodoEfectivo)?.label
      || (periodoEfectivo ? periodoImplicito?.label : null)
      || 'Todos los periodos');
  const esPeriodoActual = Boolean(
    currentPeriod && (periodosMarcados.length ? periodosMarcados.includes(currentPeriod.value) : periodoEfectivo === currentPeriod.value),
  );

  const fmtDia = (iso, conSemana) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-ES', {
    weekday: conSemana ? 'short' : undefined,
    day: 'numeric',
    month: 'short',
  });
  const selectedDiaLabel = !diaSel
    ? 'Todos los días'
    : diaSel.start === diaSel.end
      ? fmtDia(diaSel.start, true)
      : `${fmtDia(diaSel.start, false)} – ${fmtDia(diaSel.end, false)}`;

  // Generar días del calendario
  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    
    // Primer día del mes
    const firstDay = new Date(year, month, 1);
    // Último día del mes
    const lastDay = new Date(year, month + 1, 0);
    
    // Día de la semana del primer día (0 = domingo, ajustar para lunes = 0)
    let startDayOfWeek = firstDay.getDay() - 1;
    if (startDayOfWeek < 0) startDayOfWeek = 6;
    
    const days = [];
    
    // Días del mes anterior para completar la primera semana
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      days.push({
        day: prevMonthLastDay - i,
        isCurrentMonth: false,
        date: new Date(year, month - 1, prevMonthLastDay - i)
      });
    }
    
    // Días del mes actual
    for (let d = 1; d <= lastDay.getDate(); d++) {
      days.push({
        day: d,
        isCurrentMonth: true,
        date: new Date(year, month, d)
      });
    }
    
    // Días del siguiente mes para completar la última semana
    const remainingDays = 42 - days.length; // 6 filas x 7 días
    for (let d = 1; d <= remainingDays; d++) {
      days.push({
        day: d,
        isCurrentMonth: false,
        date: new Date(year, month + 1, d)
      });
    }
    
    return days;
  }, [calendarMonth]);

  // Verificar si una fecha es hoy
  const isToday = (date) => {
    const today = new Date();
    return date.getDate() === today.getDate() && 
           date.getMonth() === today.getMonth() && 
           date.getFullYear() === today.getFullYear();
  };

  // Verificar si una fecha es futura
  const isFutureDate = (date) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return date > today;
  };

  const formatDateValue = (date) => (
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  );
  const esDiaMarcado = (date) => {
    if (!diaSel) return false;
    const iso = formatDateValue(date);
    return iso === diaSel.start || iso === diaSel.end;
  };
  const esDiaEnRango = (date) => {
    if (!diaSel || diaSel.esperando || diaSel.start === diaSel.end) return false;
    const iso = formatDateValue(date);
    return iso > diaSel.start && iso < diaSel.end;
  };

  // Config month calendar helpers
  const openMonthConfig = (monthValue) => {
    const existing = monthConfigs[monthValue];
    const [y, m] = monthValue.split('-').map(Number);
    if (existing) {
      setConfigRange({
        start: existing.fecha_inicio,
        end: existing.fecha_fin || null
      });
      setConfigStep(existing.fecha_fin ? 'done' : 'end');
    } else {
      const lastDay = new Date(y, m, 0).getDate();
      setConfigRange({
        start: `${monthValue}-01`,
        end: `${monthValue}-${String(lastDay).padStart(2, '0')}`
      });
      setConfigStep('done');
    }
    setConfigMonth(monthValue);
    setConfigCalMonth(new Date(y, m - 1, 1));
    setMesOpen(false);
  };

  const configMonthLabel = useMemo(() => {
    if (!configMonth) return '';
    const [y, m] = configMonth.split('-').map(Number);
    const d = new Date(y, m - 1, 1);
    const name = d.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
    return name.charAt(0).toUpperCase() + name.slice(1);
  }, [configMonth]);

  const configCalendarDays = useMemo(() => {
    if (!configCalMonth) return [];
    const y = configCalMonth.getFullYear();
    const month = configCalMonth.getMonth();
    const firstDay = new Date(y, month, 1);
    let startDayOfWeek = firstDay.getDay();
    if (startDayOfWeek === 0) startDayOfWeek = 7;
    startDayOfWeek -= 1;
    const daysInMonth = new Date(y, month + 1, 0).getDate();
    const prevMonthDays = new Date(y, month, 0).getDate();
    const days = [];
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      days.push({ date: new Date(y, month - 1, prevMonthDays - i), isCurrentMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      days.push({ date: new Date(y, month, d), isCurrentMonth: true });
    }
    const remaining = 42 - days.length;
    for (let d = 1; d <= remaining; d++) {
      days.push({ date: new Date(y, month + 1, d), isCurrentMonth: false });
    }
    return days;
  }, [configCalMonth]);

  const configCalMonthLabel = useMemo(() => {
    if (!configCalMonth) return '';
    const name = configCalMonth.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
    return name.charAt(0).toUpperCase() + name.slice(1);
  }, [configCalMonth]);

  const isInConfigRange = (date) => {
    if (!configRange.start) return false;
    const s = new Date(configRange.start + 'T00:00:00');
    if (!configRange.end) return formatDateValue(date) === configRange.start;
    const e = new Date(configRange.end + 'T00:00:00');
    return date >= s && date <= e;
  };

  const isConfigStart = (date) => configRange.start && formatDateValue(date) === configRange.start;
  const isConfigEnd = (date) => configRange.end && formatDateValue(date) === configRange.end;

  const handleConfigDayClick = (date, isCurrentMonth) => {
    if (!isCurrentMonth) {
      setConfigCalMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    }
    const val = formatDateValue(date);
    if (configStep === 'start' || configStep === 'done') {
      setConfigRange({ start: val, end: null });
      setConfigStep('end');
    } else if (configStep === 'end') {
      if (val < configRange.start) {
        setConfigRange({ start: val, end: configRange.start });
      } else {
        setConfigRange(prev => ({ ...prev, end: val }));
      }
      setConfigStep('done');
    }
  };

  const handleSaveConfig = async () => {
    if (!configMonth || !configRange.start || !onSaveMonthConfig) return;
    setSavingConfig(true);
    await onSaveMonthConfig(configMonth, configRange.start, configRange.end);
    setSavingConfig(false);
    setConfigMonth(null);
  };

  const isCurrentMonthConfig = useMemo(() => {
    if (!configMonth) return false;
    const today = new Date();
    const cur = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    return configMonth === cur;
  }, [configMonth]);

  const renderMonthConfigModal = () => {
    if (!configMonth) return null;
    const hasExisting = !!monthConfigs[configMonth];
    return (
      <div className="fixed inset-0 bg-black/30 backdrop-blur-sm z-[100] flex items-center justify-center" onClick={() => setConfigMonth(null)}>
        <div className="month-config-modal bg-white rounded-2xl shadow-2xl border border-slate-200 p-5 w-[340px]" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-800">Configurar {configMonthLabel}</h3>
            <button onClick={() => setConfigMonth(null)} className="p-1 rounded-lg hover:bg-slate-100 text-slate-400">
              <X size={16} />
            </button>
          </div>

          {configRange.start && (
            <div className="flex items-center gap-2 mb-3 text-xs">
              <div className="flex-1 bg-slate-50 rounded-lg px-3 py-2 text-center">
                <span className="text-slate-400 block">Inicio</span>
                <span className="font-semibold text-slate-700">{configRange.start}</span>
              </div>
              <span className="text-slate-300">→</span>
              <div className="flex-1 bg-slate-50 rounded-lg px-3 py-2 text-center">
                <span className="text-slate-400 block">Fin</span>
                <span className="font-semibold text-slate-700">{configRange.end || (isCurrentMonthConfig ? 'Abierto' : '—')}</span>
              </div>
            </div>
          )}

          <div className="text-[11px] text-slate-400 text-center mb-2">
            {configStep === 'start' || configStep === 'done' ? 'Selecciona fecha de inicio' : 'Selecciona fecha de fin'}
          </div>

          {/* Calendar with navigation */}
          <div className="flex items-center justify-between mb-2">
            <button
              onClick={() => setConfigCalMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
              className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 transition-colors"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="text-xs font-semibold text-slate-700">{configCalMonthLabel}</span>
            <button
              onClick={() => setConfigCalMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
              className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 transition-colors"
            >
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 mb-2">
            {['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sa', 'Do'].map(day => (
              <div key={day} className="text-center text-[10px] font-medium text-slate-400 py-1">{day}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {configCalendarDays.map((dayInfo, index) => {
              const inRange = isInConfigRange(dayInfo.date);
              const isStart = isConfigStart(dayInfo.date);
              const isEnd = isConfigEnd(dayInfo.date);
              return (
                <button
                  key={index}
                  onClick={() => handleConfigDayClick(dayInfo.date, dayInfo.isCurrentMonth)}
                  className={`
                    w-9 h-8 text-xs font-medium transition-all duration-150 relative cursor-pointer
                    ${!dayInfo.isCurrentMonth ? 'text-slate-300' : ''}
                    ${inRange && !isStart && !isEnd ? 'bg-[#1717AF]/10 text-[#1717AF]' : ''}
                    ${isStart ? 'bg-[#1717AF] text-white rounded-l-lg' : ''}
                    ${isEnd ? 'bg-[#1717AF] text-white rounded-r-lg' : ''}
                    ${isStart && isEnd ? 'rounded-lg' : ''}
                    ${!inRange && dayInfo.isCurrentMonth ? 'text-slate-600 hover:bg-slate-100 rounded-lg' : ''}
                    ${!inRange && !dayInfo.isCurrentMonth ? 'hover:bg-slate-50 rounded-lg' : ''}
                  `}
                >
                  {dayInfo.date.getDate()}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 mt-4">
            {isCurrentMonthConfig && configStep === 'done' && configRange.end && (
              <button
                onClick={() => setConfigRange(prev => ({ ...prev, end: null }))}
                className="flex-1 px-3 py-2 text-xs font-medium text-slate-500 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
              >
                Dejar fin abierto
              </button>
            )}
            <button
              onClick={handleSaveConfig}
              disabled={!configRange.start || savingConfig || (configStep === 'end')}
              className={`flex-1 px-3 py-2 text-xs font-semibold rounded-xl transition-all duration-200 flex items-center justify-center gap-1.5 ${
                !configRange.start || savingConfig || configStep === 'end'
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  : 'bg-[#1717AF] text-white hover:bg-[#1717AF]/90 shadow-md'
              }`}
            >
              {savingConfig ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              {hasExisting ? 'Actualizar' : 'Configurar'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (showOnlyComercial) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        {showComercialFilter && comerciales.length > 0 && (
          <div ref={filterAnchors.current.page.comercial} className="relative filter-dropdown">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setComercialOpen(!comercialOpen);
              }}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 border ${
                selectedComercial
                  ? 'bg-[#1717AF] text-white border-[#1717AF] shadow-md shadow-[#1717AF]/20'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-[#1717AF]/50 hover:text-[#1717AF]'
              }`}
            >
              <Users size={16} />
              <span className="max-w-[150px] truncate">{selectedComercialLabel}</span>
              <ChevronDown size={14} className={`transition-transform duration-200 ${comercialOpen ? 'rotate-180' : ''}`} />
              {selectedComercial && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onComercialChange(null);
                  }}
                  className="ml-1 p-0.5 rounded-full hover:bg-white/20"
                >
                  <X size={12} />
                </button>
              )}
            </button>
            
            {comercialOpen && (
              <FilterPanel anchorRef={filterAnchors.current.page.comercial} width={420} className="filter-dropdown bg-white rounded-2xl shadow-xl border border-slate-200 py-3 max-h-[480px] overflow-y-auto">
                <div className="px-4 pb-3 border-b border-slate-100">
                  <h4 className="text-sm font-semibold text-slate-700">Configuración de Comerciales</h4>
                  <p className="text-xs text-slate-400 mt-0.5">Gestiona disponibilidad y performance</p>
                </div>
                <button
                  onClick={() => { onComercialChange(null); setComercialOpen(false); }}
                  className={`w-full text-left px-4 py-2.5 text-sm transition-colors mt-2 ${!selectedComercial ? 'bg-[#1717AF]/10 text-[#1717AF] font-medium' : 'text-slate-600 hover:bg-slate-50'}`}
                >
                  <div className="flex items-center gap-2"><Users size={14} /><span>Todos los comerciales</span></div>
                </button>
                <div className="h-px bg-slate-100 my-2" />
                <div className="space-y-1">
                  {comerciales.map((comercial) => {
                    const online = isUserOnline(comercial.ultima_conexion);
                    const connectionStatus = formatLastConnection(comercial.ultima_conexion);
                    return (
                      <button
                        key={comercial.email}
                        onClick={() => { onComercialChange(comercial.email); setComercialOpen(false); }}
                        className={`w-full text-left px-4 py-2.5 text-sm transition-colors flex items-center gap-2 ${selectedComercial === comercial.email ? 'bg-[#1717AF]/10 text-[#1717AF] font-medium' : 'text-slate-600 hover:bg-slate-50'}`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${online ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                        <div>
                          <span className="font-medium">{comercial.nombre}</span>
                          <div className={`text-xs ${online ? 'text-emerald-600' : 'text-slate-400'}`}>{connectionStatus}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </FilterPanel>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <StickyFiltersHost
      overlays={(
        <>
          {toastMessage && (
            <div className="fixed bottom-6 right-6 z-[100] animate-fade-in">
              <div className="bg-slate-800 text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-emerald-400" />
                <span className="text-sm font-medium">{toastMessage}</span>
              </div>
            </div>
          )}
          {renderMonthConfigModal()}
        </>
      )}
      render={(location, active) => (
    <div className={`flex flex-col ${location === 'header' ? 'gap-2' : 'gap-3'}`}>
      {/* Fila 1: Búsqueda + Filtros de fecha. Una sola línea; se desliza. */}
      <div className={FILTER_ROW_SCROLL}>
      <div className={FILTER_ROW}>
      {/* Campo de búsqueda */}
      {showSearch && (
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Search size={16} className="text-slate-400" />
          </div>
          <input
            type="text"
            value={localSearch}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Buscar lead..."
            className={`pl-9 pr-8 py-2.5 w-56 rounded-xl text-sm border transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#1717AF]/20 ${
              localSearch
                ? 'border-[#1717AF] bg-[#1717AF]/5 text-slate-700'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
            }`}
          />
          {localSearch && (
      <button
              onClick={() => {
                setLocalSearch('');
                onSearchChange?.('');
              }}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
            >
              <X size={14} />
            </button>
          )}
        </div>
      )}

      {/* Filtro de Mes */}
      {(
        <div ref={filterAnchors.current[location].mes} className="relative filter-dropdown">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setMesOpen(!mesOpen);
              setComercialOpen(false);
              setPeriodoOpen(false);
              setPaisOpen(false);
            }}
            title={mesesMarcados.length === 1 && monthConfigs[mesesMarcados[0]]?.fecha_inicio
              ? `${monthConfigs[mesesMarcados[0]].fecha_inicio} → ${monthConfigs[mesesMarcados[0]].fecha_fin || 'hoy'}`
              : undefined}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 border whitespace-nowrap ${
              mesesMarcados.length
                ? 'bg-[#1717AF] text-white border-[#1717AF] shadow-md shadow-[#1717AF]/20'
                : 'bg-white text-slate-600 border-slate-200 hover:border-[#1717AF]/50 hover:text-[#1717AF]'
            }`}
          >
            <Calendar size={16} />
            <span>{selectedMesLabel}</span>
            <ChevronDown size={14} className={`transition-transform duration-200 ${mesOpen ? 'rotate-180' : ''}`} />
            {mesesMarcados.length > 0 && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onMesChange(null);
                }}
                className="ml-1 p-0.5 rounded-full hover:bg-white/20"
              >
                <X size={12} />
              </button>
        )}
      </button>
      
          {mesOpen && active && (
            <FilterPanel anchorRef={filterAnchors.current[location].mes} width={224} className="filter-dropdown bg-white rounded-2xl shadow-xl border border-slate-200 py-2 flex flex-col overflow-hidden" style={{ maxHeight: '360px' }}>
            <div className="overflow-y-auto">
            <button
              onClick={() => {
                  setMesesPendientes([]);
                  onMesChange(null);
                  setMesOpen(false);
              }}
                className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${
                  mesesPendientes.length === 0
                    ? 'bg-[#1717AF]/10 text-[#1717AF] font-medium' 
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Todos los meses
              </button>
              <div className="h-px bg-slate-100 my-1" />
              {monthOptions.map((month) => {
                const isCurrentMonth = month.value === currentMonth;
                const hasConfig = !!monthConfigs[month.value];
                const marcado = mesesPendientes.includes(month.value);
                return (
                  <div
                    key={month.value}
                    className={`flex items-center justify-between px-4 py-2.5 text-sm transition-colors ${
                      marcado
                        ? 'bg-[#1717AF]/10 text-[#1717AF] font-medium'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <label className="flex-1 text-left flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={marcado}
                        onChange={() => setMesesPendientes((prev) => comoLista(toggleEnLista(prev, month.value)))}
                        className="h-4 w-4 rounded border-slate-300 text-[#1717AF] focus:ring-[#1717AF]"
                      />
                      <span>{month.label}</span>
                      {isCurrentMonth && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-medium">
                          Actual
                        </span>
                      )}
                      {hasConfig && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#1717AF]" title="Rango personalizado" />
                      )}
                    </label>
                    {puedeVerTodos && onSaveMonthConfig && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          openMonthConfig(month.value);
                        }}
                        className="p-1 rounded-md hover:bg-slate-200/60 text-slate-400 hover:text-slate-600 transition-colors ml-1"
                        title="Configurar rango del mes"
                      >
                        <Settings size={13} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="px-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onMesChange(fijarLista(mesesPendientes));
                  setMesOpen(false);
                }}
                className="w-full py-2 rounded-xl text-sm font-semibold bg-[#1717AF] text-white hover:bg-[#1717AF]/90"
              >
                Consultar
              </button>
            </div>
            </FilterPanel>
          )}
        </div>
      )}

      {/* Filtro de Periodo (Martes a Martes) */}
      {(
        <div ref={filterAnchors.current[location].periodo} className="relative filter-dropdown">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setPeriodoOpen(!periodoOpen);
              setComercialOpen(false);
              setMesOpen(false);
              setPaisOpen(false);
            }}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 border whitespace-nowrap ${
              periodoEfectivo
                ? 'bg-[#1717AF] text-white border-[#1717AF] shadow-md shadow-[#1717AF]/20'
                : 'bg-white text-slate-600 border-slate-200 hover:border-[#1717AF]/50 hover:text-[#1717AF]'
            }`}
          >
            <CalendarRange size={16} />
            <span>{selectedPeriodoLabel}</span>
            {esPeriodoActual && (
              <span className="text-[10px] leading-none px-1.5 py-0.5 rounded-full bg-white/20 font-medium">
                Actual
              </span>
            )}
            <ChevronDown size={14} className={`transition-transform duration-200 ${periodoOpen ? 'rotate-180' : ''}`} />
            {periodosMarcados.length > 0 && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onPeriodoChange(null);
                }}
                className="ml-1 p-0.5 rounded-full hover:bg-white/20"
              >
                <X size={12} />
              </button>
            )}
            </button>
            
          {periodoOpen && active && (
            <FilterPanel anchorRef={filterAnchors.current[location].periodo} width={256} className="filter-dropdown bg-white rounded-2xl shadow-xl border border-slate-200 py-2 flex flex-col overflow-hidden" style={{ maxHeight: '420px' }}>
              <div className="overflow-y-auto">
              <button
                onClick={() => {
                  setPeriodosPendientes([]);
                  onPeriodoChange(null);
                  setPeriodoOpen(false);
                }}
                className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${
                  periodosPendientes.length === 0
                    ? 'bg-[#1717AF]/10 text-[#1717AF] font-medium' 
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Todos los periodos
              </button>
              <div className="h-px bg-slate-100 my-1" />
              
              {/* Agrupar por año */}
              {Array.from(new Set(periodOptions.map(p => p.year))).map(year => (
                <div key={year}>
                  <div className="px-4 py-2 text-xs font-semibold text-slate-400 uppercase tracking-wide bg-slate-50">
                    {year}
                  </div>
                  {periodOptions.filter(p => p.year === year).map((period) => {
                    const isCurrent = currentPeriod?.value === period.value;
                    const marcado = periodosPendientes.includes(period.value);
                    return (
                      <label
                        key={period.value}
                        className={`w-full text-left px-4 py-2.5 text-sm transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                          marcado
                            ? 'bg-[#1717AF]/10 text-[#1717AF] font-medium'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={marcado}
                            onChange={() => setPeriodosPendientes((prev) => comoLista(toggleEnLista(prev, period.value)))}
                            className="h-4 w-4 rounded border-slate-300 text-[#1717AF] focus:ring-[#1717AF]"
                          />
                          <span>{period.label}</span>
                        </span>
                        {isCurrent && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-medium">
                            Actual
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
            ))}
              </div>
              <div className="px-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPeriodoChange(fijarLista(periodosPendientes));
                    setPeriodoOpen(false);
                  }}
                  className="w-full py-2 rounded-xl text-sm font-semibold bg-[#1717AF] text-white hover:bg-[#1717AF]/90"
                >
                  Consultar
                </button>
              </div>
          </FilterPanel>
          )}
        </div>
      )}

      {/* Filtro de Día con Calendario */}
      {(
        <div ref={filterAnchors.current[location].dia} className="relative filter-dropdown">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setDiaOpen(!diaOpen);
              setComercialOpen(false);
              setMesOpen(false);
              setPeriodoOpen(false);
              setPaisOpen(false);
              // Resetear calendario al mes actual o al mes del día seleccionado
              if (diaSel?.start) {
                setCalendarMonth(new Date(`${diaSel.start}T12:00:00`));
              } else {
                setCalendarMonth(new Date());
              }
            }}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 border whitespace-nowrap ${
              diaSel
                ? 'bg-[#1717AF] text-white border-[#1717AF] shadow-md shadow-[#1717AF]/20'
                : 'bg-white text-slate-600 border-slate-200 hover:border-[#1717AF]/50 hover:text-[#1717AF]'
            }`}
          >
            <CalendarDays size={16} />
            <span>{selectedDiaLabel}</span>
            <ChevronDown size={14} className={`transition-transform duration-200 ${diaOpen ? 'rotate-180' : ''}`} />
            {selectedDia && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDiaChange(null);
                }}
                className="ml-1 p-0.5 rounded-full hover:bg-white/20"
              >
                <X size={12} />
              </button>
            )}
          </button>
          
          {diaOpen && active && (
            <FilterPanel anchorRef={filterAnchors.current[location].dia} width={288} className="filter-dropdown bg-white rounded-2xl shadow-xl border border-slate-200 p-4">
              {/* Header del calendario */}
              <div className="flex items-center justify-between mb-3">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1));
                  }}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 transition-colors"
                >
                  <ChevronLeft size={18} />
                </button>
                <span className="text-sm font-semibold text-slate-700">
                  {calendarMonth.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    const nextMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1);
                    // No permitir ir a meses futuros
                    if (nextMonth <= new Date()) {
                      setCalendarMonth(nextMonth);
                    }
                  }}
                  disabled={new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1) > new Date()}
                  className={`p-1.5 rounded-lg transition-colors ${
                    new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1) > new Date()
                      ? 'text-slate-300 cursor-not-allowed'
                      : 'hover:bg-slate-100 text-slate-600'
                  }`}
                >
                  <ChevronRight size={18} />
                </button>
              </div>
              
              {/* Días de la semana */}
              <div className="grid grid-cols-7 gap-1 mb-2">
                {['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sa', 'Do'].map(day => (
                  <div key={day} className="text-center text-xs font-medium text-slate-400 py-1">
                    {day}
                  </div>
                ))}
              </div>
              
              {/* Días del mes */}
              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((dayInfo, index) => {
                  const isFuture = isFutureDate(dayInfo.date);
                  const isSelected = esDiaMarcado(dayInfo.date);
                  const inRange = esDiaEnRango(dayInfo.date);
                  const isTodayDate = isToday(dayInfo.date);
                  
                  return (
                    <button
                      key={index}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!isFuture && dayInfo.isCurrentMonth) {
                          const completa = Boolean(diaSel?.esperando);
                          onDiaChange(formatDateValue(dayInfo.date));
                          if (completa) setDiaOpen(false);
                        }
                      }}
                      disabled={isFuture || !dayInfo.isCurrentMonth}
                      className={`
                        w-8 h-8 rounded-lg text-sm font-medium transition-all duration-200
                        ${!dayInfo.isCurrentMonth ? 'text-slate-300 cursor-not-allowed' : ''}
                        ${isFuture && dayInfo.isCurrentMonth ? 'text-slate-300 cursor-not-allowed' : ''}
                        ${dayInfo.isCurrentMonth && !isFuture && !isSelected && !inRange && !isTodayDate ? 'text-slate-700 hover:bg-slate-100' : ''}
                        ${isTodayDate && !isSelected ? 'bg-emerald-100 text-emerald-700 ring-2 ring-emerald-300' : ''}
                        ${inRange ? 'bg-[#1717AF]/15 text-[#1717AF]' : ''}
                        ${isSelected ? 'bg-[#1717AF] text-white shadow-md shadow-[#1717AF]/30' : ''}
                      `}
                    >
                      {dayInfo.day}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] leading-snug text-slate-400">
                {diaSel?.esperando
                  ? 'Elige el último día. Si vuelves a marcar el mismo, queda solo ese día.'
                  : 'Dos clics arman el rango. Dos clics en el mismo día traen solo ese día.'}
              </p>
              
              {/* Botones de acción rápida */}
              <div className="flex gap-2 mt-3 pt-3 border-t border-slate-100">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDiaChange(null);
                    setDiaOpen(false);
                  }}
                  className="flex-1 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Todos los días
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    const today = formatDateValue(new Date());
                    onDiaChange({ start: today, end: today, esperando: false });
                    setDiaOpen(false);
                  }}
                  className="flex-1 py-2 text-xs font-medium text-[#1717AF] bg-[#1717AF]/10 hover:bg-[#1717AF]/20 rounded-lg transition-colors"
                >
                  Hoy
                </button>
              </div>
            </FilterPanel>
          )}
        </div>
      )}

      {startChildren}

      {/* Toggle Creación / Actualización */}
      {showDateFilterToggle && onDateFilterFieldChange && (
        <div
          className="relative group"
          title={dateFilterToggleHint || `Filtrar fechas por ${dateFilterField === 'created_at' ? 'creación' : 'última actualización'}`}
        >
          <div className="flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-200">
            <button
              onClick={() => onDateFilterFieldChange('created_at')}
              className={`px-2 py-1.5 rounded-md text-[11px] font-medium transition-all duration-200 ${
                dateFilterField === 'created_at'
                  ? 'bg-white text-slate-700 shadow-sm'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              Creación
            </button>
            <button
              onClick={() => onDateFilterFieldChange('updated_at')}
              className={`px-2 py-1.5 rounded-md text-[11px] font-medium transition-all duration-200 ${
                dateFilterField === 'updated_at'
                  ? 'bg-white text-slate-700 shadow-sm'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              Actualización
            </button>
          </div>
          <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 hidden opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none z-10 lg:block">
            <div className={`relative bg-slate-800 text-white text-[11px] px-2.5 py-1.5 rounded-lg font-medium shadow-lg ${dateFilterToggleHint ? 'whitespace-normal max-w-xs text-center' : 'whitespace-nowrap'}`}>
              {dateFilterToggleHint
                || `Filtrar fechas por ${dateFilterField === 'created_at' ? 'creación' : 'última actualización'}`}
              <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-slate-800 rotate-45" />
            </div>
          </div>
        </div>
      )}
      </div>
      </div>

      {/* Fila 2: Comerciales + Tags + Fuente + Referido + Gestión WA */}
      <div className={FILTER_ROW_SCROLL}>
      <div className={FILTER_ROW}>
      {/* Filtro de Comercial (solo si tiene permiso) */}
      {showComercialFilter && comerciales.length > 0 && (
        <div ref={filterAnchors.current[location].comercial} className="relative filter-dropdown">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setComercialOpen(!comercialOpen);
              setMesOpen(false);
              setPeriodoOpen(false);
              setPaisOpen(false);
            }}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 border ${
              selectedComercial
                ? 'bg-[#1717AF] text-white border-[#1717AF] shadow-md shadow-[#1717AF]/20'
                : 'bg-white text-slate-600 border-slate-200 hover:border-[#1717AF]/50 hover:text-[#1717AF]'
            }`}
          >
            <Users size={16} />
            <span className="max-w-[150px] truncate">{selectedComercialLabel}</span>
            <ChevronDown size={14} className={`transition-transform duration-200 ${comercialOpen ? 'rotate-180' : ''}`} />
            {selectedComercial && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onComercialChange(null);
                }}
                className="ml-1 p-0.5 rounded-full hover:bg-white/20"
              >
                <X size={12} />
              </button>
            )}
          </button>
          
          {comercialOpen && active && (
            <FilterPanel anchorRef={filterAnchors.current[location].comercial} width={420} className="filter-dropdown bg-white rounded-2xl shadow-xl border border-slate-200 py-3 max-h-[480px] overflow-y-auto">
              <div className="px-4 pb-3 border-b border-slate-100">
                <h4 className="text-sm font-semibold text-slate-700">Configuración de Comerciales</h4>
                <p className="text-xs text-slate-400 mt-0.5">Gestiona disponibilidad y performance</p>
              </div>
              
              <button
                onClick={() => {
                  onComercialChange(null);
                  setComercialOpen(false);
                }}
                className={`w-full text-left px-4 py-2.5 text-sm transition-colors mt-2 ${
                  !selectedComercial 
                    ? 'bg-[#1717AF]/10 text-[#1717AF] font-medium' 
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Users size={14} />
                  <span>Todos los comerciales</span>
                </div>
              </button>
              <div className="h-px bg-slate-100 my-2" />
              
              <div className="space-y-1">
                {comerciales.map((comercial, index) => {
                  const online = isUserOnline(comercial.ultima_conexion);
                  const connectionStatus = formatLastConnection(comercial.ultima_conexion);
                  const isDisponible = comercial.disponibilidad === 'Inactivo' ? false : 
                                       comercial.disponibilidad === false ? false : true;
                  const currentPerformance = comercial.performance || 'Top';
                  const performanceOption = performanceOptions.find(p => p.value === currentPerformance) || performanceOptions[0];
                  const isUpdatingDisp = updatingComercial === `${comercial.card_id}-disponibilidad`;
                  const isUpdatingPerf = updatingComercial === `${comercial.card_id}-performance`;
                  const isNearBottom = index >= comerciales.length - 2;
                  
                  return (
                    <div
                      key={comercial.email}
                      className={`px-4 py-3 transition-colors ${
                        selectedComercial === comercial.email
                          ? 'bg-[#1717AF]/5'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <button
                          onClick={() => {
                            onComercialChange(comercial.email);
                            setComercialOpen(false);
                          }}
                          className="flex items-center gap-2 flex-1 text-left"
                        >
                          <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${online ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                          <div>
                            <span className={`font-medium text-sm ${selectedComercial === comercial.email ? 'text-[#1717AF]' : 'text-slate-700'}`}>
                              {comercial.nombre}
                            </span>
                            <div className={`text-xs ${online ? 'text-emerald-600' : 'text-slate-400'}`}>
                              {connectionStatus}
                            </div>
                          </div>
                        </button>
                      </div>
                      
                      <div className="flex flex-col gap-2 ml-4 mt-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-slate-500 w-24">Disponibilidad:</span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleComercialConfigUpdate(comercial, 'disponibilidad', !isDisponible);
                            }}
                            disabled={isUpdatingDisp}
                            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-200 focus:outline-none ${
                              isDisponible ? 'bg-emerald-500' : 'bg-slate-300'
                            } ${isUpdatingDisp ? 'opacity-50' : ''}`}
                          >
                            {isUpdatingDisp ? (
                              <span className="absolute inset-0 flex items-center justify-center">
                                <Loader2 size={12} className="animate-spin text-white" />
                              </span>
                            ) : (
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                                  isDisponible ? 'translate-x-5' : 'translate-x-1'
                                }`}
                              />
                            )}
                          </button>
                          <span className={`text-xs font-medium ${isDisponible ? 'text-emerald-600' : 'text-slate-400'}`}>
                            {isDisponible ? 'Activo' : 'Inactivo'}
                          </span>
                        </div>
                        
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-slate-500 w-24">Performance:</span>
                          <div className="relative">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setPerformanceDropdownOpen(performanceDropdownOpen === comercial.card_id ? null : comercial.card_id);
                              }}
                              disabled={isUpdatingPerf}
                              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors border ${performanceOption.bgLight} ${performanceOption.text} ${performanceOption.border} ${isUpdatingPerf ? 'opacity-50' : 'hover:shadow-sm'}`}
                            >
                              {isUpdatingPerf ? (
                                <Loader2 size={10} className="animate-spin" />
                              ) : (
                                <>
                                  <span className={`w-2 h-2 rounded-full ${performanceOption.bg}`} />
                                  <span>{performanceOption.label}</span>
                                  <ChevronDown size={10} className={`transition-transform ${performanceDropdownOpen === comercial.card_id ? 'rotate-180' : ''}`} />
                                </>
                              )}
                            </button>
                            
                            {performanceDropdownOpen === comercial.card_id && (
                              <div className={`absolute left-0 bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-[60] min-w-[140px] ${
                                isNearBottom ? 'bottom-full mb-1' : 'top-full mt-1'
                              }`}>
                                {performanceOptions.map((option) => (
                                  <button
                                    key={option.value}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (option.value !== currentPerformance) {
                                        handleComercialConfigUpdate(comercial, 'performance', option.value);
                                      } else {
                                        setPerformanceDropdownOpen(null);
                                      }
                                    }}
                                    className={`w-full text-left px-3 py-2 text-xs font-medium transition-colors flex items-center gap-2 ${
                                      option.value === currentPerformance 
                                        ? `${option.bgLight} ${option.text}` 
                                        : 'text-slate-600 hover:bg-slate-50'
                                    }`}
                                  >
                                    <span className={`w-2.5 h-2.5 rounded-full ${option.bg}`} />
                                    {option.label}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </FilterPanel>
          )}
        </div>
      )}

      {/* Filtro de Categoría de Seguimiento */}
      {categorias.length > 0 && (
        <div ref={filterAnchors.current[location].categoria} className="relative filter-dropdown">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setCategoriaOpen(!categoriaOpen);
              setComercialOpen(false);
              setMesOpen(false);
              setPeriodoOpen(false);
              setDiaOpen(false);
              setPaisOpen(false);
            }}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 border ${
              selectedCategoria
                ? 'bg-[#1717AF] text-white border-[#1717AF] shadow-md shadow-[#1717AF]/20'
                : 'bg-white text-slate-600 border-slate-200 hover:border-[#1717AF]/50 hover:text-[#1717AF]'
            }`}
          >
            <MessageSquare size={16} />
            <span className="max-w-[150px] truncate">
              {selectedCategoria || 'Categoría seguimiento'}
            </span>
            <ChevronDown size={14} className={`transition-transform duration-200 ${categoriaOpen ? 'rotate-180' : ''}`} />
            {selectedCategoria && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onCategoriaChange(null);
                }}
                className="ml-1 p-0.5 rounded-full hover:bg-white/20"
              >
                <X size={12} />
              </button>
            )}
          </button>
          
          {categoriaOpen && active && (
            <FilterPanel anchorRef={filterAnchors.current[location].categoria} width={288} className="filter-dropdown bg-white rounded-2xl shadow-xl border border-slate-200 flex flex-col overflow-hidden" style={{ maxHeight: '320px' }}>
              <div className="p-2 border-b border-slate-100">
                <div className="relative">
                  <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={categoriaBusqueda}
                    onChange={(e) => setCategoriaBusqueda(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    placeholder="Buscar categoría..."
                    autoFocus
                    className="w-full pl-8 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#1717AF]/30 focus:border-[#1717AF]"
                  />
                </div>
              </div>
              <div className="overflow-y-auto py-1">
                {!categoriaBusqueda.trim() && (
                  <>
                    <button
                      onClick={() => {
                        onCategoriaChange(null);
                        setCategoriaOpen(false);
                      }}
                      className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${
                        !selectedCategoria
                          ? 'bg-[#1717AF]/10 text-[#1717AF] font-medium'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Todas las categorías
                    </button>
                    <div className="h-px bg-slate-100 my-1" />
                  </>
                )}
                {categoriasFiltradas.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-slate-400 text-center">Sin resultados</p>
                ) : (
                  categoriasFiltradas.map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => {
                        onCategoriaChange(cat.categoria);
                        setCategoriaOpen(false);
                      }}
                      className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${
                        selectedCategoria === cat.categoria
                          ? 'bg-[#1717AF]/10 text-[#1717AF] font-medium'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {cat.categoria}
                      {cat.categoria_padre && (
                        <span className="text-slate-400"> ({cat.categoria_padre})</span>
                      )}
                    </button>
                  ))
                )}
              </div>
            </FilterPanel>
          )}
        </div>
      )}

      {/* Filtro por Tag (multi-select) */}
      {showTagFilter && tags.length > 0 && (
        <div ref={filterAnchors.current[location].tag} className="relative filter-dropdown">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setTagOpen(!tagOpen);
              setComercialOpen(false);
              setMesOpen(false);
              setPeriodoOpen(false);
              setDiaOpen(false);
              setCategoriaOpen(false);
              setFuenteOpen(false);
              setPaisOpen(false);
              setReferidoOpen(false);
            }}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 border ${
              selectedTag.length > 0
                ? 'bg-violet-600 text-white border-violet-600 shadow-md shadow-violet-200'
                : 'bg-white text-slate-600 border-slate-200 hover:border-violet-400 hover:text-violet-600'
            }`}
          >
            <Tag size={16} />
            <span className="max-w-[150px] truncate">
              {selectedTag.length > 0 ? `Tags (${selectedTag.length})` : 'Tags'}
            </span>
            <ChevronDown size={14} className={`transition-transform duration-200 ${tagOpen ? 'rotate-180' : ''}`} />
            {selectedTag.length > 0 && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onTagChange([]);
                }}
                className="ml-1 p-0.5 rounded-full hover:bg-white/20"
              >
                <X size={12} />
              </button>
            )}
          </button>
          
          {tagOpen && active && (() => {
            // En modo staged trabajamos contra pendingTags; en modo instant,
            // contra selectedTag (cada click llama onTagChange directamente).
            const currentTags = tagsStaged ? pendingTags : (selectedTag || []);
            const allSelected = tags.length > 0 && currentTags.length === tags.length;
            const setCurrent = (next) => {
              if (tagsStaged) setPendingTags(next);
              else onTagChange(next);
            };
            const toggleTag = (tag) => {
              const isChecked = currentTags.includes(tag);
              setCurrent(isChecked ? currentTags.filter(t => t !== tag) : [...currentTags, tag]);
            };
            const toggleAll = () => setCurrent(allSelected ? [] : [...tags]);
            const applyFilter = () => {
              onTagChange(pendingTags);
              setTagOpen(false);
            };
            const cancelFilter = () => {
              setPendingTags(selectedTag || []);
              setTagOpen(false);
            };

            // Resolver presets contra los tags disponibles (intersección).
            const resolvedPresets = (tagPresets || []).map(p => ({
              ...p,
              resolved: p.tags === 'all' ? tags : p.tags.filter(t => tags.includes(t)),
            }));
            const isPresetActive = (preset) =>
              preset.resolved.length === currentTags.length &&
              preset.resolved.every(t => currentTags.includes(t));

            return (
              <FilterPanel anchorRef={filterAnchors.current[location].tag} width={256} className="filter-dropdown bg-white rounded-2xl shadow-xl border border-slate-200 py-2 flex flex-col" style={{ maxHeight: '420px' }}>
                {/* Atajos de selección rápida (presets) */}
                {resolvedPresets.length > 0 ? (
                  <div className="px-3 py-2 border-b border-slate-100 flex flex-wrap gap-1.5">
                    {resolvedPresets.map(preset => {
                      const active = isPresetActive(preset);
                      return (
                        <button
                          key={preset.id}
                          onClick={() => setCurrent(preset.resolved)}
                          className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                            active
                              ? 'bg-violet-600 text-white shadow-sm'
                              : 'bg-slate-100 text-slate-600 hover:bg-violet-50 hover:text-violet-700'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  /* Sin presets: toggle clásico "Seleccionar / Deseleccionar todos" */
                  <button
                    onClick={toggleAll}
                    className={`w-full text-left px-4 py-2.5 text-sm transition-colors flex items-center gap-2.5 ${
                      allSelected
                        ? 'bg-violet-50 text-violet-700 font-medium'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <div className={`w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                      allSelected ? 'bg-violet-600 border-violet-600' : 'border-slate-300'
                    }`}>
                      {allSelected && <Check size={10} className="text-white" />}
                    </div>
                    {allSelected ? 'Deseleccionar todos' : 'Seleccionar todos'}
                  </button>
                )}
                {/* Modo no-staged conserva el botón histórico "Todos los tags"
                    para limpiar el filtro (selectedTag = []). */}
                {!tagsStaged && (
                  <button
                    onClick={() => onTagChange([])}
                    className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${
                      (selectedTag || []).length === 0
                        ? 'bg-violet-100 text-violet-700 font-medium'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Todos los tags (sin filtro)
                  </button>
                )}
                <div className="h-px bg-slate-100 my-1" />
                {/* Lista de tags scrolleable */}
                <div className="flex-1 overflow-y-auto">
                  {tags.map((tag) => {
                    const isChecked = currentTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        onClick={() => toggleTag(tag)}
                        className={`w-full text-left px-4 py-2.5 text-sm transition-colors flex items-center gap-2.5 ${
                          isChecked
                            ? 'bg-violet-50 text-violet-700 font-medium'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <div className={`w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                          isChecked ? 'bg-violet-600 border-violet-600' : 'border-slate-300'
                        }`}>
                          {isChecked && <Check size={10} className="text-white" />}
                        </div>
                        <Tag size={12} />
                        {tag}
                      </button>
                    );
                  })}
                </div>
                {/* Footer de acciones (solo modo staged) */}
                {tagsStaged && (
                  <div className="border-t border-slate-100 px-3 py-2 flex items-center justify-end gap-2">
                    <button
                      onClick={cancelFilter}
                      className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-800 transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={applyFilter}
                      className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-violet-600 text-white hover:bg-violet-700 transition-colors shadow-sm"
                    >
                      Filtrar
                    </button>
                  </div>
                )}
              </FilterPanel>
            );
          })()}
        </div>
      )}

      {/* Filtro por Fuente (multi-select) */}
      {showFuenteFilter && fuentes.length > 0 && (
        <div ref={filterAnchors.current[location].fuente} className="relative filter-dropdown">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setFuenteOpen(!fuenteOpen);
              setComercialOpen(false);
              setMesOpen(false);
              setPeriodoOpen(false);
              setDiaOpen(false);
              setCategoriaOpen(false);
              setTagOpen(false);
              setPaisOpen(false);
              setReferidoOpen(false);
            }}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 border ${
              selectedFuente.length > 0
                ? 'bg-[#1717AF] text-white border-[#1717AF] shadow-md shadow-[#1717AF]/20'
                : 'bg-white text-slate-600 border-slate-200 hover:border-[#1717AF]/50 hover:text-[#1717AF]'
            }`}
          >
            <Globe size={16} />
            <span className="max-w-[150px] truncate">
              {selectedFuente.length > 0 ? `Fuente (${selectedFuente.length})` : 'Fuente'}
            </span>
            <ChevronDown size={14} className={`transition-transform duration-200 ${fuenteOpen ? 'rotate-180' : ''}`} />
            {selectedFuente.length > 0 && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onFuenteChange([]);
                }}
                className="ml-1 p-0.5 rounded-full hover:bg-white/20"
              >
                <X size={12} />
              </button>
            )}
          </button>
          
          {fuenteOpen && active && (
            <FilterPanel anchorRef={filterAnchors.current[location].fuente} width={256} className="filter-dropdown bg-white rounded-2xl shadow-xl border border-slate-200 py-2 max-h-72 overflow-y-auto">
              <button
                onClick={() => onFuenteChange([])}
                className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${
                  selectedFuente.length === 0
                    ? 'bg-[#1717AF]/10 text-[#1717AF] font-medium' 
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Todas las fuentes
              </button>
              <div className="h-px bg-slate-100 my-1" />
              {fuentes.map((fuente) => {
                const isChecked = selectedFuente.includes(fuente);
                return (
                  <button
                    key={fuente}
                    onClick={() => {
                      if (isChecked) {
                        onFuenteChange(selectedFuente.filter(f => f !== fuente));
                      } else {
                        onFuenteChange([...selectedFuente, fuente]);
                      }
                    }}
                    className={`w-full text-left px-4 py-2.5 text-sm transition-colors flex items-center gap-2.5 ${
                      isChecked
                        ? 'bg-[#1717AF]/5 text-[#1717AF] font-medium'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <div className={`w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                      isChecked ? 'bg-[#1717AF] border-[#1717AF]' : 'border-slate-300'
                    }`}>
                      {isChecked && <Check size={10} className="text-white" />}
                    </div>
                    <Globe size={12} />
                    {fuente}
                  </button>
                );
              })}
            </FilterPanel>
          )}
        </div>
      )}

      {/* Filtro por País (multi-select, solo Gestión) */}
      {showPaisFilter && onPaisChange && (
        <div ref={filterAnchors.current[location].pais} className="relative filter-dropdown">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setPaisOpen(!paisOpen);
              setComercialOpen(false);
              setMesOpen(false);
              setPeriodoOpen(false);
              setDiaOpen(false);
              setCategoriaOpen(false);
              setTagOpen(false);
              setFuenteOpen(false);
              setReferidoOpen(false);
              setGestionWAOpen(false);
            }}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 border ${
              selectedPais.length > 0
                ? 'bg-[#1717AF] text-white border-[#1717AF] shadow-md shadow-[#1717AF]/20'
                : 'bg-white text-slate-600 border-slate-200 hover:border-[#1717AF]/50 hover:text-[#1717AF]'
            }`}
          >
            <Flag size={16} />
            <span className="max-w-[150px] truncate">
              {selectedPais.length > 0 ? `País (${selectedPais.length})` : 'País'}
            </span>
            <ChevronDown size={14} className={`transition-transform duration-200 ${paisOpen ? 'rotate-180' : ''}`} />
            {selectedPais.length > 0 && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onPaisChange([]);
                }}
                className="ml-1 p-0.5 rounded-full hover:bg-white/20"
              >
                <X size={12} />
              </button>
            )}
          </button>

          {paisOpen && active && (
            <FilterPanel anchorRef={filterAnchors.current[location].pais} width={320} className="filter-dropdown bg-white rounded-2xl shadow-xl border border-slate-200 flex flex-col overflow-hidden" style={{ maxHeight: '320px' }}>
              <div className="p-2 border-b border-slate-100">
                <div className="relative">
                  <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={paisBusqueda}
                    onChange={(e) => setPaisBusqueda(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    placeholder="Buscar país..."
                    autoFocus
                    className="w-full pl-8 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#1717AF]/30 focus:border-[#1717AF]"
                  />
                </div>
              </div>
              <div className="overflow-y-auto py-1">
                {!paisBusqueda.trim() && (
                  <>
                    <button
                      onClick={() => onPaisChange([])}
                      className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${
                        selectedPais.length === 0
                          ? 'bg-[#1717AF]/10 text-[#1717AF] font-medium'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Todos los países
                    </button>
                    <div className="h-px bg-slate-100 my-1" />
                  </>
                )}
                {paisesFiltrados.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-slate-400 text-center">Sin resultados</p>
                ) : (
                  paisesFiltrados.map((item) => {
                    const pais = item.pais;
                    const isChecked = selectedPais.includes(pais);
                    return (
                      <button
                        key={pais}
                        onClick={() => {
                          if (isChecked) {
                            onPaisChange(selectedPais.filter((p) => p !== pais));
                          } else {
                            onPaisChange([...selectedPais, pais]);
                          }
                        }}
                        className={`w-full text-left px-4 py-2.5 text-sm transition-colors flex items-center gap-2.5 ${
                          isChecked
                            ? 'bg-[#1717AF]/5 text-[#1717AF] font-medium'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <div className={`w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                          isChecked ? 'bg-[#1717AF] border-[#1717AF]' : 'border-slate-300'
                        }`}>
                          {isChecked && <Check size={10} className="text-white" />}
                        </div>
                        <span className="text-base leading-none">{getCountryFlag(pais)}</span>
                        <span className="truncate">{pais}</span>
                        <span className={`ml-auto shrink-0 tabular-nums text-xs ${isChecked ? 'text-[#1717AF]/70' : 'text-slate-400'}`}>
                          ({formatoConteoLeads(item.count)})
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </FilterPanel>
          )}
        </div>
      )}

      {/* Filtro por Referido */}
      {showReferidoFilter && referidos.length > 0 && (
        <div ref={filterAnchors.current[location].referido} className="relative filter-dropdown">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setReferidoOpen(!referidoOpen);
              setComercialOpen(false);
              setMesOpen(false);
              setPeriodoOpen(false);
              setDiaOpen(false);
              setCategoriaOpen(false);
              setTagOpen(false);
              setFuenteOpen(false);
              setPaisOpen(false);
              setGestionWAOpen(false);
            }}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 border ${
              selectedReferido
                ? 'bg-[#1717AF] text-white border-[#1717AF] shadow-md shadow-[#1717AF]/20'
                : 'bg-white text-slate-600 border-slate-200 hover:border-[#1717AF]/50 hover:text-[#1717AF]'
            }`}
          >
            <UserPlus size={16} />
            <span className="max-w-[150px] truncate">
              {selectedReferido || 'Referido por'}
            </span>
            <ChevronDown size={14} className={`transition-transform duration-200 ${referidoOpen ? 'rotate-180' : ''}`} />
            {selectedReferido && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onReferidoChange(null);
                }}
                className="ml-1 p-0.5 rounded-full hover:bg-white/20"
              >
                <X size={12} />
              </button>
            )}
          </button>
          
          {referidoOpen && active && (
            <FilterPanel anchorRef={filterAnchors.current[location].referido} width={256} className="filter-dropdown bg-white rounded-2xl shadow-xl border border-slate-200 flex flex-col overflow-hidden" style={{ maxHeight: '320px' }}>
              <div className="p-2 border-b border-slate-100">
                <div className="relative">
                  <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={referidoBusqueda}
                    onChange={(e) => setReferidoBusqueda(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    placeholder="Buscar referido..."
                    autoFocus
                    className="w-full pl-8 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#1717AF]/30 focus:border-[#1717AF]"
                  />
                </div>
              </div>
              <div className="overflow-y-auto py-1">
                {!referidoBusqueda.trim() && (
                  <>
                    <button
                      onClick={() => {
                        onReferidoChange(null);
                        setReferidoOpen(false);
                      }}
                      className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${
                        !selectedReferido 
                          ? 'bg-[#1717AF]/10 text-[#1717AF] font-medium' 
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Todos los referidos
                    </button>
                    <div className="h-px bg-slate-100 my-1" />
                  </>
                )}
                {referidosFiltrados.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-slate-400 text-center">Sin resultados</p>
                ) : (
                  referidosFiltrados.map((referido) => (
                    <button
                      key={referido}
                      onClick={() => {
                        onReferidoChange(referido);
                        setReferidoOpen(false);
                      }}
                      className={`w-full text-left px-4 py-2.5 text-sm transition-colors flex items-center gap-2 ${
                        selectedReferido === referido
                          ? 'bg-[#1717AF]/10 text-[#1717AF] font-medium'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <UserPlus size={12} />
                      {referido}
                    </button>
                  ))
                )}
              </div>
            </FilterPanel>
          )}
        </div>
      )}
      
      {/* Filtro por Gestión WhatsApp */}
      {showGestionWAFilter && (
        <div ref={filterAnchors.current[location].gestionWA} className="relative filter-dropdown">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setGestionWAOpen(!gestionWAOpen);
              setComercialOpen(false);
              setMesOpen(false);
              setPeriodoOpen(false);
              setDiaOpen(false);
              setCategoriaOpen(false);
              setTagOpen(false);
              setFuenteOpen(false);
              setPaisOpen(false);
              setReferidoOpen(false);
            }}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 border ${
              filtroGestionWA
                ? 'bg-[#1717AF] text-white border-[#1717AF] shadow-md shadow-[#1717AF]/20'
                : 'bg-white text-slate-600 border-slate-200 hover:border-[#1717AF]/50 hover:text-[#1717AF]'
            }`}
          >
            <Smartphone size={16} />
            <span className="max-w-[200px] truncate">
              {filtroGestionWA === 'respond' ? 'Respond' : filtroGestionWA === 'personal' ? 'WA Business del Comercial' : 'Gestión WhatsApp'}
            </span>
            <ChevronDown size={14} className={`transition-transform duration-200 ${gestionWAOpen ? 'rotate-180' : ''}`} />
            {filtroGestionWA && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onFiltroGestionWAChange(null);
                }}
                className="ml-1 p-0.5 rounded-full hover:bg-white/20"
              >
                <X size={12} />
              </button>
            )}
          </button>
          
          {gestionWAOpen && active && (
            <FilterPanel anchorRef={filterAnchors.current[location].gestionWA} width={256} className="filter-dropdown bg-white rounded-2xl shadow-xl border border-slate-200 py-2">
              <button
                onClick={() => {
                  onFiltroGestionWAChange(null);
                  setGestionWAOpen(false);
                }}
                className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${
                  !filtroGestionWA 
                    ? 'bg-[#1717AF]/10 text-[#1717AF] font-medium' 
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Todos
              </button>
              <div className="h-px bg-slate-100 my-1" />
              <button
                onClick={() => {
                  onFiltroGestionWAChange('respond');
                  setGestionWAOpen(false);
                }}
                className={`w-full text-left px-4 py-2.5 text-sm transition-colors flex items-center gap-2 ${
                  filtroGestionWA === 'respond'
                    ? 'bg-[#1717AF]/10 text-[#1717AF] font-medium'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Smartphone size={12} />
                Respond
              </button>
              <button
                onClick={() => {
                  onFiltroGestionWAChange('personal');
                  setGestionWAOpen(false);
                }}
                className={`w-full text-left px-4 py-2.5 text-sm transition-colors flex items-center gap-2 ${
                  filtroGestionWA === 'personal'
                    ? 'bg-[#1717AF]/10 text-[#1717AF] font-medium'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <svg viewBox="0 0 24 24" width={12} height={12} fill="currentColor" stroke="none">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                </svg>
                WhatsApp Business del Comercial
              </button>
            </FilterPanel>
          )}
        </div>
      )}
      {/* Filtros extra (fluyen en la misma fila que los demás filtros) */}
      {children}
      </div>
      </div>
    </div>
      )}
    />
  );
};

export default DashboardFilters;
