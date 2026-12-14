import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

function anchorVisible(anchor) {
  if (!anchor?.isConnected) return false;
  let node = anchor;
  while (node && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    node = node.parentElement;
  }
  return true;
}

// El menú sale del carril con scroll. Si se queda adentro, el overflow lo corta.
export default function FilterPanel({ anchorRef, className = '', width, style, children }) {
  const panelRef = useRef(null);
  const [box, setBox] = useState(null);

  useLayoutEffect(() => {
    const place = () => {
      const anchor = anchorRef?.current;
      const panel = panelRef.current;
      if (!anchor || !panel || !anchorVisible(anchor)) {
        setBox(null);
        return;
      }
      const rect = anchor.getBoundingClientRect();
      const margin = 8;
      const maxW = Math.max(160, window.innerWidth - margin * 2);
      const w = Math.min(width || panel.offsetWidth || rect.width, maxW);
      let left = rect.left;
      if (left + w > window.innerWidth - margin) left = window.innerWidth - margin - w;
      if (left < margin) left = margin;
      const height = panel.offsetHeight;
      let top = rect.bottom + 8;
      if (height > 0 && top + height > window.innerHeight - margin) {
        const above = rect.top - 8 - height;
        if (above >= margin) top = above;
      }
      setBox({ top, left, width: w });
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [anchorRef, width]);

  return createPortal(
    <div
      ref={panelRef}
      className={className}
      aria-hidden={box ? undefined : true}
      style={{
        position: 'fixed',
        top: box?.top ?? -9999,
        left: box?.left ?? 0,
        width: box?.width ?? width,
        zIndex: 80,
        visibility: box ? 'visible' : 'hidden',
        pointerEvents: box ? 'auto' : 'none',
        ...style,
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
