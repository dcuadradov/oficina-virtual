import React from 'react';

export default function SeguirEnCicloLlamadas({ checked, onChange, disabled = false, id = 'seguir-en-ciclo-llamadas' }) {
  return (
    <div className={`mb-3 rounded-xl border px-3 py-2.5 ${
      checked
        ? 'border-[#1717AF]/15 bg-[#1717AF]/5'
        : 'border-amber-200 bg-amber-50'
    }`}
    >
      <label htmlFor={id} className={`flex items-start gap-2.5 ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
        <input
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange?.(event.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1717AF] focus:ring-[#1717AF]/30"
        />
        <span>
          <span className="block text-sm font-medium text-slate-700">
            Seguir en el ciclo de llamadas
          </span>
          <span className={`mt-0.5 block text-xs ${checked ? 'text-slate-500' : 'text-amber-700'}`}>
            {checked
              ? 'Déjalo marcado para que el lead siga en el ciclo.'
              : 'Al guardar, este lead sale del ciclo y no vuelve a entrar.'}
          </span>
        </span>
      </label>
    </div>
  );
}
