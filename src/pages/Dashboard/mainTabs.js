// La fila de pestañas del tablero. En el celular se desliza dentro de su
// propio carril; la página no crece con ella.

export const MAIN_TAB_SCROLLER =
  'w-full overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';

export const MAIN_TAB_ROW =
  'inline-flex items-center gap-1 p-1.5 bg-slate-100 rounded-2xl';

const MAIN_TAB =
  'flex shrink-0 items-center gap-2 whitespace-nowrap px-5 py-2.5 rounded-xl font-medium text-sm transition-all';

export function mainTabClass(active) {
  return `${MAIN_TAB} ${
    active
      ? 'bg-white text-[#1717AF] shadow-sm'
      : 'text-slate-500 hover:text-slate-700'
  }`;
}
