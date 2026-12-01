import React, { useEffect, useId, useMemo, useState } from 'react';
import { Icons } from './Icons.jsx';
import { ModalFrame } from './ModalFrame.jsx';
import { parsePositiveInt } from '../utils.js';

export function WriteModal({ open, editingEscrito, libros, sublibros, defaults, onSave, onClose }) {
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const bookSelectId = `${baseId}-libro`;
  const subSelectId = `${baseId}-sublibro`;
  const unitInputId = `${baseId}-unidad`;
  const subunitInputId = `${baseId}-subunidad`;
  const contentInputId = `${baseId}-contenido`;

  const [libroId, setLibroId] = useState('');
  const [sublibroId, setSublibroId] = useState('');
  const [unidad, setUnidad] = useState('');
  const [subunidad, setSubunidad] = useState('');
  const [contenido, setContenido] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingEscrito) {
      const targetBook = libros.find((l) => l.id === editingEscrito.libroId);
      setLibroId(editingEscrito.libroId);
      if (targetBook?.tieneSublibros) {
        const subs = sublibros
          .filter((s) => s.libroId === targetBook.id)
          .sort((a, b) => (a.orden || 0) - (b.orden || 0));
        const hasValidSub = subs.some((s) => s.id === editingEscrito.sublibroId);
        setSublibroId(hasValidSub ? editingEscrito.sublibroId : subs[0]?.id || '');
      } else {
        setSublibroId('');
      }
      setUnidad(editingEscrito.unidad != null ? String(editingEscrito.unidad) : '');
      setSubunidad(editingEscrito.subunidad != null ? String(editingEscrito.subunidad) : '');
      setContenido(editingEscrito.contenido || '');
    } else {
      const initialBookId =
        defaults.libroId && defaults.libroId !== 'ALL' && libros.some((l) => l.id === defaults.libroId)
          ? defaults.libroId
          : libros[0]
          ? libros[0].id
          : '';
      const initialBook = libros.find((l) => l.id === initialBookId);
      setLibroId(initialBookId);

      let initSubId = '';
      if (initialBook && initialBook.tieneSublibros) {
        const subs = sublibros
          .filter((s) => s.libroId === initialBookId)
          .sort((a, b) => (a.orden || 0) - (b.orden || 0));
        initSubId =
          defaults.sublibroId && subs.some((s) => s.id === defaults.sublibroId)
            ? defaults.sublibroId
            : subs[0]
            ? subs[0].id
            : '';
      }
      setSublibroId(initSubId);

      if (defaults.unidad && defaults.unidad !== 'all') {
        setUnidad(String(defaults.unidad));
      } else {
        const isCap = initialBook?.tipoDivision === 'capitulos';
        const usesDropdown =
          isCap &&
          initialBook?.inputMode === 'dropdown' &&
          (initialBook.tieneSublibros
            ? Boolean(sublibros.find((s) => s.id === initSubId)?.cantidadUnidades)
            : Boolean(initialBook.cantidadUnidades));
        setUnidad(usesDropdown ? '1' : '');
      }
      setSubunidad(defaults.subunidad ? String(defaults.subunidad) : '');
      setContenido('');
    }
  }, [open, editingEscrito, defaults, libros, sublibros]);

  const selectedBook = useMemo(() => libros.find((l) => l.id === libroId) || null, [libros, libroId]);

  const bookSublibros = useMemo(
    () =>
      sublibros
        .filter((s) => s.libroId === libroId)
        .sort((a, b) => (a.orden || 0) - (b.orden || 0)),
    [sublibros, libroId]
  );

  const selectedSublibro = useMemo(
    () => bookSublibros.find((s) => s.id === sublibroId) || null,
    [bookSublibros, sublibroId]
  );

  const handleBookChange = (newId) => {
    setLibroId(newId);
    setError('');
    const book = libros.find((l) => l.id === newId);
    let nextSubId = '';
    if (book && book.tieneSublibros) {
      const subs = sublibros
        .filter((s) => s.libroId === newId)
        .sort((a, b) => (a.orden || 0) - (b.orden || 0));
      nextSubId = subs[0] ? subs[0].id : '';
    }
    setSublibroId(nextSubId);
    const maxU = book?.tieneSublibros
      ? sublibros.find((s) => s.id === nextSubId)?.cantidadUnidades
      : book?.cantidadUnidades;
    const isCap = book?.tipoDivision === 'capitulos';
    setUnidad(isCap && book?.inputMode === 'dropdown' && maxU ? '1' : '');
    setSubunidad('');
  };

  const isCapitulos = selectedBook?.tipoDivision === 'capitulos';
  const maxUnits = selectedBook?.tieneSublibros
    ? selectedSublibro?.cantidadUnidades || null
    : selectedBook?.cantidadUnidades || null;
  const useDropdown = selectedBook?.inputMode === 'dropdown' && Boolean(maxUnits && maxUnits > 0);

  // Si un escrito existente tiene una unidad fuera de 1..maxUnits, conservarla visible en el selector
  const hasOutOfRangeUnit = useMemo(() => {
    if (!useDropdown || !unidad) return false;
    const n = parsePositiveInt(unidad);
    return n === null || n > maxUnits;
  }, [useDropdown, unidad, maxUnits]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    if (!selectedBook) {
      setError('Selecciona un libro.');
      return;
    }
    if (selectedBook.tieneSublibros && !sublibroId) {
      setError('Selecciona un sublibro.');
      return;
    }

    const cleanUnit = unidad.trim();
    if (isCapitulos && !cleanUnit) {
      setError('El campo Capítulo es obligatorio.');
      return;
    }

    let finalSubunit = null;
    if (isCapitulos) {
      const v = parsePositiveInt(subunidad);
      if (v === null) {
        setError('El campo Verso es obligatorio y debe ser un número entero mayor a 0.');
        return;
      }
      finalSubunit = v;
    } else {
      const trimmedSub = subunidad.trim();
      if (trimmedSub !== '') {
        const p = parsePositiveInt(trimmedSub);
        if (p === null) {
          setError('Si ingresas un párrafo, debe ser un número entero mayor a 0.');
          return;
        }
        finalSubunit = p;
      } else {
        finalSubunit = null;
      }
    }

    if (!contenido.trim()) {
      setError('Escribe el contenido de tu nota antes de guardar.');
      return;
    }

    onSave({
      id: editingEscrito ? editingEscrito.id : undefined,
      libroId: selectedBook.id,
      sublibroId: selectedBook.tieneSublibros ? sublibroId : null,
      unidad: cleanUnit || null,
      subunidad: finalSubunit,
      contenido: contenido.trim(),
      createdAt: editingEscrito ? editingEscrito.createdAt : undefined
    });
  };

  return (
    <ModalFrame open={open} onClose={onClose} labelledBy={titleId}>
      <div
        className="flex items-center justify-between px-5 py-3.5 border-b"
        style={{ borderColor: 'var(--border)' }}
      >
        <h2 id={titleId} className="text-base font-semibold">
          {editingEscrito ? 'Editar escrito' : 'Nuevo escrito'}
        </h2>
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

      <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
        {/* Libro */}
        <div>
          <label
            htmlFor={bookSelectId}
            className="block text-xs font-medium mb-1.5"
            style={{ color: 'var(--text-secondary)' }}
          >
            Libro
          </label>
          <select
            id={bookSelectId}
            value={libroId}
            onChange={(e) => handleBookChange(e.target.value)}
            className="input-field w-full rounded-xl px-3.5 text-sm"
          >
            {libros.map((lib) => (
              <option key={lib.id} value={lib.id}>
                {lib.nombre}
              </option>
            ))}
          </select>
        </div>

        {/* Sublibro si aplica */}
        {selectedBook?.tieneSublibros && (
          <div>
            <label
              htmlFor={subSelectId}
              className="block text-xs font-medium mb-1.5"
              style={{ color: 'var(--text-secondary)' }}
            >
              Sublibro de {selectedBook.nombre}
            </label>
            {bookSublibros.length === 0 ? (
              <p className="text-xs py-2" style={{ color: 'var(--danger)' }}>
                Este libro no tiene sublibros aún. Agrégalos editándolo en la pestaña Registrar.
              </p>
            ) : (
              <select
                id={subSelectId}
                value={sublibroId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSublibroId(nextId);
                  const nextSub = bookSublibros.find((s) => s.id === nextId);
                  if (selectedBook.inputMode === 'dropdown' && nextSub?.cantidadUnidades) {
                    const currentNum = parsePositiveInt(unidad);
                    if (isCapitulos && (!currentNum || currentNum > nextSub.cantidadUnidades)) {
                      setUnidad('1');
                    } else if (!isCapitulos && currentNum && currentNum > nextSub.cantidadUnidades) {
                      setUnidad('');
                    }
                  }
                }}
                className="input-field w-full rounded-xl px-3.5 text-sm"
              >
                {bookSublibros.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.nombre}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        {/* Página/Capítulo + Párrafo/Verso */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor={unitInputId}
              className="block text-xs font-medium mb-1.5"
              style={{ color: 'var(--text-secondary)' }}
            >
              {isCapitulos ? 'Capítulo *' : 'Página (opcional)'}
            </label>
            {useDropdown ? (
              <select
                id={unitInputId}
                value={unidad}
                onChange={(e) => setUnidad(e.target.value)}
                className="input-field w-full rounded-xl px-3.5 text-sm"
              >
                {!isCapitulos && <option value="">Sin página</option>}
                {hasOutOfRangeUnit && (
                  <option value={unidad}>
                    {isCapitulos ? `Cap. ${unidad}` : `Pág. ${unidad}`}
                  </option>
                )}
                {Array.from({ length: maxUnits }, (_, i) => String(i + 1)).map((num) => (
                  <option key={num} value={num}>
                    {isCapitulos ? `Cap. ${num}` : `Pág. ${num}`}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id={unitInputId}
                type="text"
                value={unidad}
                onChange={(e) => setUnidad(e.target.value)}
                placeholder={isCapitulos ? 'Ej. 3' : 'Ej. 1A, 10B, 171'}
                className="input-field w-full rounded-xl px-3.5 text-sm"
              />
            )}
          </div>

          <div>
            <label
              htmlFor={subunitInputId}
              className="block text-xs font-medium mb-1.5"
              style={{ color: 'var(--text-secondary)' }}
            >
              {isCapitulos ? 'Verso * (obligatorio)' : 'Párrafo (opcional)'}
            </label>
            <input
              id={subunitInputId}
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              value={subunidad}
              onChange={(e) => setSubunidad(e.target.value)}
              placeholder={isCapitulos ? 'Ej. 16' : 'Ej. 2'}
              className="input-field w-full rounded-xl px-3.5 text-sm"
            />
          </div>
        </div>

        {/* Contenido */}
        <div>
          <label
            htmlFor={contentInputId}
            className="block text-xs font-medium mb-1.5"
            style={{ color: 'var(--text-secondary)' }}
          >
            Escrito / Nota *
          </label>
          <textarea
            id={contentInputId}
            rows={3}
            value={contenido}
            onChange={(e) => setContenido(e.target.value)}
            placeholder="Escribe aquí tu nota, cita o reflexión..."
            className="input-field w-full rounded-xl p-3.5 text-sm leading-relaxed resize-y"
          />
        </div>

        {error && (
          <div
            className="p-3 rounded-xl text-xs font-medium flex items-center gap-2"
            style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
          >
            <Icons.Alert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 min-h-[44px] rounded-xl text-sm font-medium cursor-pointer"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-5 min-h-[44px] rounded-xl text-sm font-semibold flex items-center gap-2 cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--text-on-accent)' }}
          >
            <Icons.Check className="w-4 h-4" />
            {editingEscrito ? 'Guardar cambios' : 'Guardar escrito'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}
