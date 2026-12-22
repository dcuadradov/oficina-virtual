import { createContext, useContext } from 'react';

export const TelnyxLlamadaContext = createContext(null);

export function useTelnyxLlamada() {
  return useContext(TelnyxLlamadaContext);
}
