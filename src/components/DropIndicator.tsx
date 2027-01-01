import React from 'react';
import { createPortal } from 'react-dom';
import type { DropPosition } from '../engine/moveNode';

export interface DropHint {
  rect: DOMRect;
  position: DropPosition;
  horizontal: boolean;
  label: string;
}

/** Recuadro azul para meter como hijo; línea azul para acomodar. */
export const DropIndicator: React.FC<{ hint: DropHint | null; container?: HTMLElement }> = ({ hint, container }) => {
  if (!hint) return null;
  const { rect, position, horizontal, label } = hint;
  const after = position === 'after';
  const box: React.CSSProperties = position === 'inside'
    ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height, border: '2px solid #3b82f6', background: 'rgba(59,130,246,.15)' }
    : horizontal
      ? { left: (after ? rect.right : rect.left) - 2, top: rect.top, width: 4, height: rect.height, background: '#3b82f6' }
      : { left: rect.left, top: (after ? rect.bottom : rect.top) - 2, width: rect.width, height: 4, background: '#3b82f6' };

  return createPortal(
    <div style={{ position: 'fixed', zIndex: 9999, pointerEvents: 'none', borderRadius: 3, ...box }}>
      <span style={{ position: 'absolute', left: 0, ...(rect.top < 20 ? { top: '100%' } : { bottom: '100%' }), whiteSpace: 'nowrap', background: '#2563eb', color: '#fff', font: '11px monospace', padding: '2px 6px', borderRadius: 3 }}>
        {label}
      </span>
    </div>,
    container ?? document.body
  );
};
