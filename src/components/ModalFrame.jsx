import React, { useEffect, useRef } from 'react';

/**
 * Contenedor accesible para modales:
 * - Cierra con Escape o clic en el fondo (backdrop)
 * - Bloquea el scroll del fondo mientras está abierto
 * - Enfoca el diálogo al abrir y restaura el foco al cerrar
 */
export function ModalFrame({ open, onClose, labelledBy, maxWidthClass = 'max-w-lg', children }) {
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const previousActive = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTarget = panelRef.current;
    if (focusTarget && typeof focusTarget.focus === 'function') {
      focusTarget.focus({ preventScroll: true });
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      if (previousActive && typeof previousActive.focus === 'function') {
        try {
          previousActive.focus({ preventScroll: true });
        } catch {
          // Elemento previo ya no está en el DOM
        }
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`surface-card w-full ${maxWidthClass} rounded-2xl max-h-[88dvh] flex flex-col shadow-2xl outline-none`}
      >
        {children}
      </div>
    </div>
  );
}
