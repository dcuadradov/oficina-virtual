import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { toFechaISOLocal } from '../../../utils/pitchRange';
import FilterPanel from './FilterPanel';

function etiquetaDia(iso) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function diasDelCalendario(calendarMonth) {
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  let startDayOfWeek = firstDay.getDay() - 1;
  if (startDayOfWeek < 0) startDayOfWeek = 6;

  const days = [];
  const prevMonthLastDay = new Date(year, month, 0).getDate();
  for (let i = startDayOfWeek - 1; i >= 0; i--) {
    days.push({
      day: prevMonthLastDay - i,
      isCurrentMonth: false,
      date: new Date(year, month - 1, prevMonthLastDay - i),
    });
  }
  for (let d = 1; d <= lastDay.getDate(); d++) {
    days.push({
      day: d,
      isCurrentMonth: true,
      date: new Date(year, month, d),
    });
  }
  const remainingDays = 42 - days.length;
  for (let d = 1; d <= remainingDays; d++) {
    days.push({
      day: d,
      isCurrentMonth: false,
      date: new Date(year, month + 1, d),
    });
  }
  return days;
}

export default function FiltroDia({
  value,
  onChange,
  hoy,
  abierto,
  onToggle,
  limpiarCon,
  zIndex,
  onCancelar,
  onAsociar,
}) {
  const anchorRef = useRef(null);
  const [calendarMonth, setCalendarMonth] = useState(() => (
    value ? new Date(`${value}T12:00:00`) : new Date()
  ));
  const calendarDays = useMemo(() => diasDelCalendario(calendarMonth), [calendarMonth]);
  const activo = limpiarCon === null
    ? Boolean(value)
    : Boolean(value && hoy && value !== hoy);
  const siguienteMes = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1);
  const mesFuturo = siguienteMes > new Date(`${hoy}T12:00:00`);

  useEffect(() => {
    if (!abierto) return undefined;
    const cerrar = (event) => {
      if (anchorRef.current?.contains(event.target)) return;
      if (event.target.closest?.('.filter-dropdown')) return;
      onToggle(false);
    };
    document.addEventListener('mousedown', cerrar);
    return () => document.removeEventListener('mousedown', cerrar);
  }, [abierto, onToggle]);

  const elegir = (iso) => {
    onChange(iso);
    onToggle(false);
  };

  return (
    <div ref={anchorRef} className="relative filter-dropdown">
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          if (value) setCalendarMonth(new Date(`${value}T12:00:00`));
          onToggle(!abierto);
        }}
        className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 border whitespace-nowrap ${
          activo
            ? 'bg-[#1717AF] text-white border-[#1717AF] shadow-md shadow-[#1717AF]/20'
            : 'bg-white text-slate-600 border-slate-200 hover:border-[#1717AF]/50 hover:text-[#1717AF]'
        }`}
      >
        <CalendarDays size={16} />
        <span>{value ? etiquetaDia(value) : 'Todos los días'}</span>
        <ChevronDown size={14} className={`transition-transform duration-200 ${abierto ? 'rotate-180' : ''}`} />
        {activo ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onChange(limpiarCon === undefined ? hoy : limpiarCon);
            }}
            className="ml-1 p-0.5 rounded-full hover:bg-white/20"
          >
            <X size={12} />
          </button>
        ) : null}
      </button>

      {abierto ? (
        <FilterPanel
          anchorRef={anchorRef}
          width={288}
          className="filter-dropdown bg-white rounded-2xl shadow-xl border border-slate-200 p-4"
          style={zIndex ? { zIndex } : undefined}
        >
          <div className="flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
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
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                if (!mesFuturo) setCalendarMonth(siguienteMes);
              }}
              disabled={mesFuturo}
              className={`p-1.5 rounded-lg transition-colors ${
                mesFuturo
                  ? 'text-slate-300 cursor-not-allowed'
                  : 'hover:bg-slate-100 text-slate-600'
              }`}
            >
              <ChevronRight size={18} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 mb-2">
            {['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sa', 'Do'].map((day) => (
              <div key={day} className="text-center text-xs font-medium text-slate-400 py-1">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarDays.map((dayInfo, index) => {
              const iso = toFechaISOLocal(dayInfo.date);
              const isFuture = iso > hoy;
              const isSelected = iso === value;
              const isTodayDate = iso === hoy;
              return (
                <button
                  key={index}
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    if (!isFuture && dayInfo.isCurrentMonth) elegir(iso);
                  }}
                  disabled={isFuture || !dayInfo.isCurrentMonth}
                  className={`
                    w-8 h-8 rounded-lg text-sm font-medium transition-all duration-200
                    ${!dayInfo.isCurrentMonth ? 'text-slate-300 cursor-not-allowed' : ''}
                    ${isFuture && dayInfo.isCurrentMonth ? 'text-slate-300 cursor-not-allowed' : ''}
                    ${dayInfo.isCurrentMonth && !isFuture && !isSelected && !isTodayDate ? 'text-slate-700 hover:bg-slate-100' : ''}
                    ${isTodayDate && !isSelected ? 'bg-emerald-100 text-emerald-700 ring-2 ring-emerald-300' : ''}
                    ${isSelected ? 'bg-[#1717AF] text-white shadow-md shadow-[#1717AF]/30' : ''}
                  `}
                >
                  {dayInfo.day}
                </button>
              );
            })}
          </div>

          <div className="flex gap-2 mt-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                elegir(hoy);
              }}
              className="flex-1 py-2 text-xs font-medium text-[#1717AF] bg-[#1717AF]/10 hover:bg-[#1717AF]/20 rounded-lg transition-colors"
            >
              Hoy
            </button>
          </div>
          {onCancelar && onAsociar ? (
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  event.stopPropagation();
                  onCancelar();
                }}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  event.stopPropagation();
                  onAsociar();
                }}
                className="flex-1 rounded-lg bg-[#1717AF] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1717AF]/90"
              >
                Asociar
              </button>
            </div>
          ) : null}
        </FilterPanel>
      ) : null}
    </div>
  );
}
