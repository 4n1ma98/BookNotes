import React, { useState } from 'react';
import { Icons } from './Icons.jsx';
import { BookFormFields } from './BookFormFields.jsx';
import { generateId, normalizeText, nowISO, parsePositiveInt } from '../utils.js';

export function RegisterView({
  libros,
  sublibros,
  escritos,
  onCreateBook,
  onEditBook,
  onRequestDeleteBook
}) {
  const [nombre, setNombre] = useState('');
  const [tieneSublibros, setTieneSublibros] = useState(false);
  const [tipoDivision, setTipoDivision] = useState('paginas');
  const [inputMode, setInputMode] = useState('dropdown');
  const [cantidadUnidades, setCantidadUnidades] = useState('');
  const [referencia, setReferencia] = useState('');
  const [stagedSubs, setStagedSubs] = useState([]);
  const [subNameInput, setSubNameInput] = useState('');
  const [subCountInput, setSubCountInput] = useState('');
  const [error, setError] = useState('');

  const handleAddStagedSub = (cleanName, countStr) => {
    setStagedSubs((prev) => [
      ...prev,
      {
        id: generateId('tmp'),
        nombre: cleanName,
        cantidadUnidades: countStr
      }
    ]);
    setSubNameInput('');
    setSubCountInput('');
  };

  const handleStagedSubChange = (id, field, value) => {
    setStagedSubs((prev) => prev.map((s) => (s.id === id ? { ...s, [field]: value } : s)));
  };

  const handleRemoveStagedSub = (sub) => {
    setStagedSubs((prev) => prev.filter((s) => s.id !== sub.id));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    const cleanName = nombre.trim();
    if (!cleanName) {
      setError('Escribe el nombre del libro.');
      return;
    }
    if (libros.some((l) => normalizeText(l.nombre) === normalizeText(cleanName))) {
      setError('Ya existe un libro registrado con ese nombre.');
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
      if (stagedSubs.length === 0) {
        setError('Agrega al menos un sublibro antes de registrar.');
        return;
      }
      if (stagedSubs.some((s) => !s.nombre.trim())) {
        setError('Todos los sublibros deben tener un nombre (o quita los vacíos).');
        return;
      }
      const seenNames = new Set();
      for (const s of stagedSubs) {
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
    const newBookId = generateId('lib');
    const newBook = {
      id: newBookId,
      nombre: cleanName,
      tieneSublibros,
      tipoDivision,
      inputMode,
      cantidadUnidades: finalCount,
      referencia: inputMode === 'alphanumeric' ? referencia.trim() : '',
      createdAt: ts,
      updatedAt: ts
    };

    const newSubs = tieneSublibros
      ? stagedSubs.map((s, idx) => {
          const countTrim = s.cantidadUnidades.trim();
          return {
            id: generateId('sub'),
            libroId: newBookId,
            nombre: s.nombre.trim(),
            cantidadUnidades: countTrim !== '' ? parsePositiveInt(countTrim) : null,
            orden: idx + 1,
            createdAt: ts,
            updatedAt: ts
          };
        })
      : [];

    onCreateBook(newBook, newSubs);

    setNombre('');
    setTieneSublibros(false);
    setTipoDivision('paginas');
    setInputMode('dropdown');
    setCantidadUnidades('');
    setReferencia('');
    setStagedSubs([]);
    setSubNameInput('');
    setSubCountInput('');
  };

  return (
    <div className="space-y-6">
      {/* Formulario de nuevo libro */}
      <section className="surface-card rounded-2xl p-4 sm:p-5">
        <h2 className="text-base font-semibold mb-4">Registrar nuevo libro</h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          <BookFormFields
            nombre={nombre}
            onChangeNombre={setNombre}
            tieneSublibros={tieneSublibros}
            onToggleTieneSublibros={() => {
              const next = !tieneSublibros;
              setTieneSublibros(next);
              if (next) {
                setTipoDivision('capitulos');
                setInputMode('alphanumeric');
              }
            }}
            tipoDivision={tipoDivision}
            onChangeTipoDivision={setTipoDivision}
            inputMode={inputMode}
            onChangeInputMode={setInputMode}
            cantidadUnidades={cantidadUnidades}
            onChangeCantidadUnidades={setCantidadUnidades}
            referencia={referencia}
            onChangeReferencia={setReferencia}
            sublibrosList={stagedSubs}
            onChangeSublibroField={handleStagedSubChange}
            onRemoveSublibro={handleRemoveStagedSub}
            newSubName={subNameInput}
            onChangeNewSubName={setSubNameInput}
            newSubCount={subCountInput}
            onChangeNewSubCount={setSubCountInput}
            onAddSublibro={handleAddStagedSub}
            onValidationError={setError}
            showInputModeHelp
          />

          {error && (
            <div
              className="p-3 rounded-xl text-xs font-medium flex items-center gap-2"
              style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              <Icons.Alert className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full min-h-[46px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--text-on-accent)' }}
          >
            <Icons.Check className="w-4 h-4" />
            Registrar libro
          </button>
        </form>
      </section>

      {/* Lista de libros registrados */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider px-1" style={{ color: 'var(--text-secondary)' }}>
          Libros registrados ({libros.length})
        </h2>

        {libros.length === 0 ? (
          <div className="surface-card rounded-2xl p-6 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
            Aún no hay libros registrados.
          </div>
        ) : (
          <div className="space-y-3">
            {libros.map((lib) => {
              const libSubs = sublibros.filter((s) => s.libroId === lib.id);
              const escCount = escritos.filter((e) => e.libroId === lib.id).length;

              const configTag = lib.tieneSublibros
                ? `Con sublibros · ${lib.tipoDivision === 'capitulos' ? 'Por capítulos' : 'Por páginas'}`
                : `${lib.tipoDivision === 'capitulos' ? 'Por capítulos' : 'Por páginas'} · ${
                    lib.inputMode === 'alphanumeric' ? 'Alfanumérico' : 'Lista desplegable'
                  }`;

              return (
                <div key={lib.id} className="surface-card rounded-2xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold leading-snug">{lib.nombre}</h3>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                        <span
                          className="px-2 py-0.5 rounded-md font-medium"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          {configTag}
                        </span>
                        {lib.tieneSublibros ? (
                          <span>{libSubs.length} sublibros</span>
                        ) : lib.inputMode === 'alphanumeric' ? (
                          <span>{lib.referencia || 'Escritura libre'}</span>
                        ) : lib.cantidadUnidades ? (
                          <span>
                            {lib.cantidadUnidades} {lib.tipoDivision === 'capitulos' ? 'caps' : 'págs'}
                          </span>
                        ) : null}
                        <span>· {escCount} {escCount === 1 ? 'escrito' : 'escritos'}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditBook(lib)}
                        aria-label={`Editar ${lib.nombre}`}
                        className="min-h-[44px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
                      >
                        <Icons.Edit className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDeleteBook(lib)}
                        aria-label={`Eliminar ${lib.nombre}`}
                        className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center cursor-pointer"
                        style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                      >
                        <Icons.Trash className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
