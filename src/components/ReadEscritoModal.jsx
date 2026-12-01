import React, { useId } from 'react';
import { Icons } from './Icons.jsx';
import { ModalFrame } from './ModalFrame.jsx';

export function ReadEscritoModal({ open, escrito, locationLabel, onEdit, onClose }) {
  const titleId = useId();

  return (
    <ModalFrame open={open && Boolean(escrito)} onClose={onClose} labelledBy={titleId}>
      <div
        className="flex items-center justify-between gap-2 px-5 py-3.5 border-b"
        style={{ borderColor: 'var(--border)' }}
      >
        <span
          id={titleId}
          className="text-xs font-semibold px-2.5 py-1 rounded-lg truncate"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          {locationLabel}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center shrink-0 cursor-pointer"
          style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
        >
          <Icons.Close className="w-5 h-5" />
        </button>
      </div>

      <div className="p-5 overflow-y-auto">
        <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
          {escrito?.contenido}
        </p>
      </div>

      <div
        className="flex items-center justify-end gap-2 px-5 py-3.5 border-t"
        style={{ borderColor: 'var(--border)' }}
      >
        <button
          type="button"
          onClick={() => onEdit(escrito)}
          className="px-4 min-h-[44px] rounded-xl text-sm font-medium flex items-center gap-1.5 cursor-pointer"
          style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
        >
          <Icons.Edit className="w-4 h-4" />
          <span>Editar</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="px-5 min-h-[44px] rounded-xl text-sm font-semibold cursor-pointer"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--text-on-accent)' }}
        >
          Cerrar
        </button>
      </div>
    </ModalFrame>
  );
}
