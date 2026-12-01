import React, { useEffect, useId, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Icons } from './Icons.jsx';
import { ModalFrame } from './ModalFrame.jsx';
import { persistence } from '../persistence.js';
import { copyTextSafe } from '../utils.js';

export function BackupModal({
  open,
  onClose,
  dataState,
  dirty,
  storageMode,
  onImportComplete,
  onMarkBackedUp,
  showToast
}) {
  const titleId = useId();
  const textareaId = useId();
  const [importText, setImportText] = useState('');
  const [importMode, setImportMode] = useState('replace');
  const [validation, setValidation] = useState(null);
  const fileInputRef = useRef(null);

  const isNative = Capacitor.isNativePlatform();
  const canShare =
    isNative || (typeof navigator !== 'undefined' && typeof navigator.share === 'function');

  useEffect(() => {
    if (!open) {
      setImportText('');
      setValidation(null);
      setImportMode('replace');
    } else {
      setImportMode('replace');
    }
  }, [open]);

  const buildJsonString = () =>
    JSON.stringify(persistence.buildSnapshot(dataState), null, 2);

  const handleDownload = async () => {
    const jsonStr = buildJsonString();
    const filename = `app-escritos-snapshot-${new Date().toISOString().slice(0, 10)}.json`;

    if (isNative) {
      try {
        await Filesystem.writeFile({
          path: filename,
          data: jsonStr,
          directory: Directory.Documents,
          encoding: Encoding.UTF8
        });
        onMarkBackedUp();
        showToast(`Guardado en Documentos/${filename}`);
        return;
      } catch {
        try {
          const res = await Filesystem.writeFile({
            path: filename,
            data: jsonStr,
            directory: Directory.Cache,
            encoding: Encoding.UTF8
          });
          await Share.share({
            title: 'Respaldo App para Escritos',
            text: 'Snapshot JSON de App para Escritos',
            files: [res.uri],
            dialogTitle: 'Guardar o compartir respaldo'
          });
          onMarkBackedUp();
          showToast('Respaldo listo para guardar o compartir');
          return;
        } catch {
          if (await copyTextSafe(jsonStr)) {
            onMarkBackedUp();
            showToast('Archivo restringido: JSON copiado al portapapeles');
          } else {
            showToast('No se pudo exportar el JSON');
          }
          return;
        }
      }
    }

    try {
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      onMarkBackedUp();
      showToast('Snapshot JSON descargado');
    } catch {
      if (await copyTextSafe(jsonStr)) {
        onMarkBackedUp();
        showToast('Descarga restringida: JSON copiado al portapapeles');
      } else {
        showToast('No se pudo exportar el JSON');
      }
    }
  };

  const handleCopy = async () => {
    const jsonStr = buildJsonString();
    if (await copyTextSafe(jsonStr)) {
      onMarkBackedUp();
      showToast('Snapshot JSON copiado al portapapeles');
    } else {
      showToast('No se pudo copiar al portapapeles');
    }
  };

  const handleShare = async () => {
    const jsonStr = buildJsonString();
    const filename = `app-escritos-snapshot-${new Date().toISOString().slice(0, 10)}.json`;

    if (isNative) {
      try {
        const res = await Filesystem.writeFile({
          path: filename,
          data: jsonStr,
          directory: Directory.Cache,
          encoding: Encoding.UTF8
        });
        await Share.share({
          title: 'Respaldo App para Escritos',
          text: 'Snapshot JSON de App para Escritos',
          files: [res.uri],
          dialogTitle: 'Compartir respaldo JSON'
        });
        onMarkBackedUp();
        showToast('Respaldo JSON compartido');
      } catch {
        // Cancelado por el usuario
      }
      return;
    }

    try {
      const file = new File([jsonStr], filename, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: 'Respaldo App para Escritos',
          text: 'Snapshot JSON de App para Escritos',
          files: [file]
        });
      } else {
        await navigator.share({
          title: 'Respaldo App para Escritos',
          text: jsonStr
        });
      }
      onMarkBackedUp();
      showToast('Respaldo JSON compartido');
    } catch {
      // Cancelado por el usuario
    }
  };

  const handleValidate = (raw) => {
    setImportText(raw);
    if (!raw.trim()) {
      setValidation(null);
      return;
    }
    setValidation(persistence.validateSnapshot(raw));
  };

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => handleValidate(String(reader.result || ''));
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleApplyImport = async () => {
    if (!validation || !validation.valid) return;
    await onImportComplete(validation.snapshot, importMode);
    onClose();
  };

  return (
    <ModalFrame open={open} onClose={onClose} labelledBy={titleId}>
      <div
        className="flex items-center justify-between px-5 py-3.5 border-b"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <span style={{ color: 'var(--accent)' }}>
            <Icons.Database className="w-5 h-5" />
          </span>
          <h2 id={titleId} className="text-base font-semibold">
            Respaldo y Snapshots
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center cursor-pointer"
          style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
        >
          <Icons.Close className="w-5 h-5" />
        </button>
      </div>

      <div className="p-5 space-y-5 overflow-y-auto">
        {/* Resumen local */}
        <div className="rounded-2xl p-4 space-y-3" style={{ backgroundColor: 'var(--bg-subtle)' }}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>
              {storageMode === 'indexeddb' ? 'IndexedDB + Espejo local' : 'Modo Fallback local'}
            </span>
            <span
              className="text-xs font-medium px-2.5 py-0.5 rounded-full"
              style={{
                backgroundColor: dirty ? 'var(--accent-soft)' : 'var(--success-soft)',
                color: dirty ? 'var(--accent)' : 'var(--success)'
              }}
            >
              {dirty ? 'Cambios sin respaldar' : 'Al día'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-center text-xs">
            <div className="surface-card rounded-xl py-2.5">
              <div className="font-bold text-base">{dataState.libros.length}</div>
              <div style={{ color: 'var(--text-secondary)' }}>Libros</div>
            </div>
            <div className="surface-card rounded-xl py-2.5">
              <div className="font-bold text-base">{dataState.escritos.length}</div>
              <div style={{ color: 'var(--text-secondary)' }}>Escritos</div>
            </div>
          </div>
        </div>

        {/* Exportar Snapshot */}
        <div className="space-y-2.5">
          <h3 className="text-sm font-semibold">Exportar Snapshot (JSON v1)</h3>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="flex-1 min-w-[135px] min-h-[44px] px-3.5 rounded-xl text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--text-on-accent)' }}
            >
              <Icons.Download className="w-4 h-4" />
              Descargar JSON
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="flex-1 min-w-[125px] min-h-[44px] px-3.5 rounded-xl text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
            >
              <Icons.Copy className="w-4 h-4" />
              Copiar JSON
            </button>
            {canShare && (
              <button
                type="button"
                onClick={handleShare}
                className="w-full min-h-[44px] px-3.5 rounded-xl text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <Icons.Share className="w-4 h-4" />
                Compartir JSON
              </button>
            )}
          </div>
        </div>

        {/* Importar Snapshot */}
        <div className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={textareaId} className="text-sm font-semibold">
              Importar Snapshot
            </label>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Icons.Upload className="w-3.5 h-3.5" />
              Cargar JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFilePick}
              className="hidden"
            />
          </div>

          <textarea
            id={textareaId}
            rows={3}
            value={importText}
            onChange={(e) => handleValidate(e.target.value)}
            placeholder="O pega aquí el contenido JSON de tu respaldo..."
            className="input-field w-full rounded-xl p-3 text-xs font-mono"
          />

          {validation && !validation.valid && (
            <div
              className="p-3 rounded-xl text-xs flex items-center gap-2"
              style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              <Icons.Alert className="w-4 h-4 shrink-0" />
              <span>{validation.error}</span>
            </div>
          )}

          {validation && validation.valid && (
            <div className="p-3.5 rounded-xl space-y-3" style={{ backgroundColor: 'var(--bg-subtle)' }}>
              <div className="text-xs font-medium" style={{ color: 'var(--success)' }}>
                JSON válido: {validation.snapshot.data.libros.length} libros y{' '}
                {validation.snapshot.data.escritos.length} escritos.
              </div>
              {validation.skippedCount > 0 && (
                <div className="text-xs" style={{ color: 'var(--danger)' }}>
                  Aviso: se omitieron {validation.skippedCount} registros incompletos o inválidos del archivo.
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setImportMode('replace')}
                  className="p-2.5 rounded-xl text-left text-xs border transition cursor-pointer"
                  style={{
                    backgroundColor: importMode === 'replace' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    borderColor: importMode === 'replace' ? 'var(--accent)' : 'var(--border)'
                  }}
                >
                  <div className="font-semibold">Reemplazar</div>
                  <div style={{ color: 'var(--text-secondary)' }}>Sustituye todo lo local</div>
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('merge')}
                  className="p-2.5 rounded-xl text-left text-xs border transition cursor-pointer"
                  style={{
                    backgroundColor: importMode === 'merge' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    borderColor: importMode === 'merge' ? 'var(--accent)' : 'var(--border)'
                  }}
                >
                  <div className="font-semibold">Combinar</div>
                  <div style={{ color: 'var(--text-secondary)' }}>Mezcla sin duplicar</div>
                </button>
              </div>

              <button
                type="button"
                onClick={handleApplyImport}
                className="w-full min-h-[44px] rounded-xl text-sm font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--text-on-accent)' }}
              >
                {importMode === 'replace' ? 'Reemplazar base local' : 'Aplicar combinación'}
              </button>
            </div>
          )}
        </div>
      </div>
    </ModalFrame>
  );
}
