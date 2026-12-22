import { useEffect, useRef } from 'react';
import { useTelnyxLlamada } from './telnyxLlamadaContext';

export default function RegistroFichaLlamada({ onAbrirLead }) {
  const registrarAbrirLead = useTelnyxLlamada()?.registrarAbrirLead;
  const onAbrirLeadRef = useRef(onAbrirLead);

  useEffect(() => {
    onAbrirLeadRef.current = onAbrirLead;
  }, [onAbrirLead]);

  useEffect(() => {
    if (!registrarAbrirLead) return undefined;
    registrarAbrirLead((cardId) => onAbrirLeadRef.current?.(cardId));
    return () => registrarAbrirLead(null);
  }, [registrarAbrirLead]);

  return null;
}
