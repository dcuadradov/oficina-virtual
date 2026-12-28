import React from 'react';
import { Check, Phone, X } from 'lucide-react';

function Circulo({ estado }) {
  if (estado === 'llamado' || estado === 'segundo') {
    return (
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-white" title="Ya se llamó">
        <Check size={14} />
      </span>
    );
  }
  if (estado === 'no_llamado') {
    return (
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-rose-500 text-white" title="No se llamó">
        <X size={14} />
      </span>
    );
  }
  if (estado === 'fuera_de_jornada') {
    return (
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-300 text-slate-700" title="Fuera de jornada">
        <span className="h-2 w-2 rounded-full bg-slate-600" />
      </span>
    );
  }
  if (estado === 'contesto') {
    return (
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1717AF] text-white" title="Contestó">
        <Phone size={13} />
      </span>
    );
  }
  if (estado === 'numero_errado') {
    return (
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-500 text-white" title="Número errado">
        <X size={14} />
      </span>
    );
  }
  return <span className="h-7 w-7 rounded-full border-2 border-slate-300 bg-white" title="Pendiente" />;
}

function fechaCorta(fecha) {
  if (!fecha) return '';
  const [y, m, d] = String(fecha).split('-');
  return `${d}/${m}/${y}`;
}

export default function SeguimientoTelefonico({ ciclo, grupos, causaTexto, diaActual }) {
  if (!ciclo) return null;

  const terminado = ciclo.estado === 'terminado';

  return (
    <div className="space-y-4">
      <div className={`rounded-2xl border px-4 py-3 ${
        terminado
          ? 'border-slate-200 bg-slate-50'
          : 'border-[#1717AF]/15 bg-[#1717AF]/5'
      }`}
      >
        <p className={`text-sm font-semibold ${terminado ? 'text-slate-800' : 'text-[#1717AF]'}`}>
          {terminado ? (causaTexto || 'Seguimiento terminado') : 'En seguimiento'}
        </p>
        <p className="mt-0.5 text-xs text-slate-500">
          {terminado
            ? 'Este lead ya salió del ciclo de llamadas.'
            : (diaActual ? `Día ${diaActual} del ciclo` : 'Día 0')}
        </p>
      </div>

      <ol className="relative space-y-3 border-l border-slate-200 pl-4">
        {(grupos || []).map((grupo) => {
          const actual = !terminado && (
            (ciclo.estado === 'nuevo' && grupo.clave === 'llegada')
            || (ciclo.estado === 'en_seguimiento' && grupo.etiqueta === `Día ${ciclo.dia_actual}`)
          );
          return (
            <li key={grupo.clave} className="relative">
              <span className={`absolute -left-[21px] top-2 h-2.5 w-2.5 rounded-full ${
                actual ? 'bg-[#1717AF]' : 'bg-slate-300'
              }`}
              />
              <div className={`rounded-xl border bg-white px-4 py-3 ${
                actual ? 'border-[#1717AF]/30 shadow-sm' : 'border-slate-200'
              }`}
              >
                <div className="mb-2 flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-slate-800">{grupo.etiqueta}</p>
                  <p className="text-xs text-slate-400">{fechaCorta(grupo.fecha)}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  {grupo.contactos.map((contacto) => (
                    <Circulo key={contacto.id || `${grupo.clave}-${contacto.orden}`} estado={contacto.estado} />
                  ))}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
