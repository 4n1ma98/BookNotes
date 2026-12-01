import React, { useEffect, useId, useMemo, useState } from 'react';
import { Icons } from './Icons.jsx';
import { ModalFrame } from './ModalFrame.jsx';
import { BookFormFields } from './BookFormFields.jsx';
import { generateId, normalizeBookRecord, normalizeText, nowISO, parsePositiveInt } from '../utils.js';

export function EditBookModal({ open, book, allBooks, bookSublibros, bookEscritos, onSave, onClose }) {
  const titleId = useId();
  const [nombre, setNombre] = useState('');
  const [tieneSublibros, setTieneSublibros] = useState(false);
  const [tipoDivision, setTipoDivision] = useState('paginas');
  const [inputMode, setInputMode] = useState('dropdown');
  const [cantidadUnidades, setCantidadUnidades] = useState('');
  const [referencia, setReferencia] = useState('');
  const [editableSubs, setEditableSubs] = useState([]);
  const [removedSubIds, setRemovedSubIds] = useState([]);
  const [newSubName, setNewSubName] = useState('');
  const [newSubCount, setNewSubCount] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !book) return;
    const norm = normalizeBookRecord(book);
    setNombre(norm.nombre || '');
    setTieneSublibros(Boolean(norm.tieneSublibros));
    setTipoDivision(norm.tipoDivision);
    setInputMode(norm.inputMode);
    setCantidadUnidades(norm.cantidadUnidades ? String(norm.cantidadUnidades) : '');
    setReferencia(norm.referencia || '');

    const sorted = [...bookSublibros]
      .sort((a, b) => (a.orden || 0) - (b.orden || 0))
      .map((s) => ({
        id: s.id,
        nombre: s.nombre,
        cantidadUnidades: s.cantidadUnidades ? String(s.cantidadUnidades) : '',
        isNew: false,
        createdAt: s.createdAt
      }));
    setEditableSubs(sorted);
    setRemovedSubIds([]);
    setNewSubName('');
    setNewSubCount('');
    setError('');
  }, [open, book, bookSublibros]);

  // Calcular escritos afectados por eliminación de sublibros o desactivación de sublibros
  const affectedEscritosCount = useMemo(() => {
    if (!book || !bookEscritos || bookEscritos.length === 0) return 0;
    if (!tieneSublibros && book.tieneSublibros) {
      return bookEscritos.filter((e) => Boolean(e.sublibroId)).length;
    }
    if (removedSubIds.length === 0) return 0;
    const removedSet = new Set(removedSubIds);
    return bookEscritos.filter((e) => e.sublibroId && removedSet.has(e.sublibroId)).length;
  }, [book, bookEscritos, tieneSublibros, removedSubIds]);

  const handleAddSub = (cleanName, countStr) => {
    setEditableSubs((prev) => [
      ...prev,
      {
        id: generateId('sub'),
        nombre: cleanName,
        cantidadUnidades: countStr,
        isNew: true,
        createdAt: nowISO()
      }
    ]);
    setNewSubName('');
    setNewSubCount('');
  };

  const handleSubChange = (id, field, value) => {
    setEditableSubs((prev) => prev.map((s) => (s.id === id ? { ...s, [field]: value } : s)));
  };

  const handleRemoveSub = (sub) => {
    setEditableSubs((prev) => prev.filter((s) => s.id !== sub.id));
    if (!sub.isNew) {
      setRemovedSubIds((prev) => (prev.includes(sub.id) ? prev : [...prev, sub.id]));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    if (!book) return;

    const cleanName = nombre.trim();
    if (!cleanName) {
      setError('El nombre del libro es obligatorio.');
      return;
    }
    if (allBooks.some((b) => b.id !== book.id && normalizeText(b.nombre) === normalizeText(cleanName))) {
      setError('Ya existe otro libro con ese nombre.');
      return;
    }

    let finalCount = null;
    if (!tieneSublibros && inputMode === 'dropdown') {
      const parsed = parsePositiveInt(cantidadUnidades);
      if (parsed === null) {
        setError(
          tipoDivision === 'capitulos'
            ? 'Indica una cantidad entera válida de capítulos para la lista desplegable.'
            : 'Indica una cantidad entera válida de páginas para la lista desplegable.'
        );
        return;
      }
      finalCount = parsed;
    }

    if (tieneSublibros) {
      if (editableSubs.length === 0) {
        setError('Agrega al menos un sublibro.');
        return;
      }
      if (editableSubs.some((s) => !s.nombre.trim())) {
        setError('Todos los sublibros deben tener un nombre (o elimínalos con el botón de papelera).');
        return;
      }
      const seenNames = new Set();
      for (const s of editableSubs) {
        const key = normalizeText(s.nombre.trim());
        if (seenNames.has(key)) {
          setError(`El sublibro "${s.nombre.trim()}" está repetido.`);
          return;
        }
        seenNames.add(key);

        const countTrim = s.cantidadUnidades.trim();
        if (countTrim !== '' && parsePositiveInt(countTrim) === null) {
          setError(`La cantidad de unidades de "${s.nombre.trim()}" debe ser un entero mayor a 0.`);
          return;
        }
      }
    }

    const ts = nowISO();
    const updatedBook = {
      ...book,
      nombre: cleanName,
      tieneSublibros,
      tipoDivision,
      inputMode,
      cantidadUnidades: finalCount,
      referencia: inputMode === 'alphanumeric' ? referencia.trim() : '',
      updatedAt: ts
    };

    const upsertedSubs = tieneSublibros
      ? editableSubs.map((s, idx) => {
          const countTrim = s.cantidadUnidades.trim();
          const parsed = countTrim !== '' ? parsePositiveInt(countTrim) : null;
          return {
            id: s.id,
            libroId: book.id,
            nombre: s.nombre.trim(),
            cantidadUnidades: parsed,
            orden: idx + 1,
            createdAt: s.createdAt || ts,
            updatedAt: ts
          };
        })
      : [];

    const finalRemovedSubIds = tieneSublibros
      ? removedSubIds
      : Array.from(new Set([...removedSubIds, ...bookSublibros.map((s) => s.id)]));

    onSave(updatedBook, upsertedSubs, finalRemovedSubIds);
  };

  return (
    <ModalFrame open={open && Boolean(book)} onClose={onClose} labelledBy={titleId}>
      <div
        className="flex items-center justify-between px-5 py-3.5 border-b"
        style={{ borderColor: 'var(--border)' }}
      >
        <h2 id={titleId} className="text-base font-semibold">
          Editar libro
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
        <BookFormFields
          nombre={nombre}
          onChangeNombre={setNombre}
          tieneSublibros={tieneSublibros}
          onToggleTieneSublibros={() => setTieneSublibros((prev) => !prev)}
          tipoDivision={tipoDivision}
          onChangeTipoDivision={setTipoDivision}
          inputMode={inputMode}
          onChangeInputMode={setInputMode}
          cantidadUnidades={cantidadUnidades}
          onChangeCantidadUnidades={setCantidadUnidades}
          referencia={referencia}
          onChangeReferencia={setReferencia}
          sublibrosList={editableSubs}
          onChangeSublibroField={handleSubChange}
          onRemoveSublibro={handleRemoveSub}
          newSubName={newSubName}
          onChangeNewSubName={setNewSubName}
          newSubCount={newSubCount}
          onChangeNewSubCount={setNewSubCount}
          onAddSublibro={handleAddSub}
          onValidationError={setError}
        />

        {affectedEscritosCount > 0 ? (
          <div
            className="p-3 rounded-xl text-xs leading-relaxed flex items-start gap-2"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--text-primary)' }}
          >
            <Icons.Alert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Hay {affectedEscritosCount}{' '}
              {affectedEscritosCount === 1 ? 'escrito asociado' : 'escritos asociados'} a los sublibros
              quitados. Se conservarán en el libro principal sin sublibro asignado.
            </span>
          </div>
        ) : (
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Los escritos ya guardados en este libro se conservarán intactos.
          </p>
        )}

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
            Guardar cambios
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}
