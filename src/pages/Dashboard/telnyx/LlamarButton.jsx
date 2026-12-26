import React from 'react';
import { Phone } from 'lucide-react';
import { formatPhone } from '../copyContacts';
import { useTelnyxLlamada } from './telnyxLlamadaContext';
import { comenzarLlamadaDesdeGesto } from './comenzarLlamadaDesdeGesto';

export default function LlamarButton({
  telefono,
  nombre,
  cardId,
  size = 18,
  className = 'p-2 sm:p-2.5 rounded-xl transition-all duration-200',
  disabled = false,
  titleDisabled = 'Ahora no se puede llamar',
}) {
  const ctx = useTelnyxLlamada();
  const destino = formatPhone(telefono);
  const enCurso = Boolean(ctx?.enCurso);
  const bloqueado = disabled || enCurso;

  if (!destino) {
    return (
      <button
        type="button"
        disabled
        onClick={(e) => e.stopPropagation()}
        className={`${className} text-slate-200 cursor-not-allowed`}
        title="Este lead no tiene teléfono"
        aria-label="Llamar"
      >
        <Phone size={size} />
      </button>
    );
  }

  if (!ctx?.llamar) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (disabled) return;
        comenzarLlamadaDesdeGesto(ctx, { telefono: destino, nombre, cardId });
      }}
      disabled={bloqueado}
      className={`${className} ${
        disabled
          ? 'text-slate-200 cursor-not-allowed'
          : enCurso
            ? 'text-[#1717AF] bg-[#1717AF]/10 cursor-wait'
            : 'text-[#1717AF] hover:bg-[#1717AF]/10 hover:scale-110 cursor-pointer'
      }`}
      title={disabled ? titleDisabled : enCurso ? 'Hay una llamada en curso' : 'Llamar'}
      aria-label="Llamar"
    >
      <Phone size={size} className={enCurso && !disabled ? 'animate-pulse' : ''} />
    </button>
  );
}
