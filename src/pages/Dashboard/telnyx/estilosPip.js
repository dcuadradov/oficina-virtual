export function copiarEstilos(origen, destino) {
  if (!origen || !destino) return;

  [...origen.styleSheets].forEach((styleSheet) => {
    try {
      const cssRules = [...styleSheet.cssRules].map((rule) => rule.cssText).join('');
      const style = destino.createElement('style');
      style.textContent = cssRules;
      destino.head.appendChild(style);
    } catch {
      const owner = styleSheet.ownerNode;
      if (owner?.href) {
        const link = destino.createElement('link');
        link.rel = 'stylesheet';
        link.href = owner.href;
        destino.head.appendChild(link);
      }
    }
  });

  if (origen.documentElement && destino.documentElement) {
    destino.documentElement.className = origen.documentElement.className;
  }
  if (origen.body && destino.body) {
    destino.body.className = origen.body.className;
  }
}
