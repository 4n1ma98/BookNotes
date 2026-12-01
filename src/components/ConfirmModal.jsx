import React, { useId } from 'react';
import { Icons } from './Icons.jsx';
import { ModalFrame } from './ModalFrame.jsx';

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Eliminar',
  onConfirm,
  onCancel
}) {
  const titleId = useId();

  return (
    <ModalFrame open={open} onClose={onCancel} labelledBy={titleId} maxWidthClass="max-w-sm">
      <div className="p-5">
        <div className="flex items-start gap-3 mb-5">
          <div
            className="p-2.5 rounded-xl shrink-0"
            style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
          >
            <Icons.Alert className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 id={titleId} className="text-base font-semibold leading-snug">
              {title}
            </h3>
            {message && (
              <p className="text-xs mt-1.5 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {message}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 min-h-[44px] rounded-xl text-sm font-medium cursor-pointer"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 min-h-[44px] rounded-xl text-sm font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--danger)', color: 'var(--text-on-danger)' }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </ModalFrame>
  );
}
