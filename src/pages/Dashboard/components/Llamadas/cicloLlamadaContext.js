import { createContext, useContext } from 'react';

export const CicloLlamadaContext = createContext(null);

export function useCicloLlamada() {
  return useContext(CicloLlamadaContext);
}
