import React, { useDeferredValue, useEffect, useId, useMemo, useState } from 'react';
import { Icons } from './Icons.jsx';
import { HighlightedText } from './HighlightedText.jsx';
import { naturalCompare, normalizeText, normalizeUnitKey } from '../utils.js';

const PAGE_SIZE = 50;

export function HomeView({
  libros,
  sublibros,
  escritos,
  selectedBookId,
  setSelectedBookId,
  selectedSublibroId,
  setSelectedSublibroId,
  selectedUnit,
  setSelectedUnit,
  filterSubunit,
  setFilterSubunit,
  onViewEscrito,
  onEditEscrito,
  onRequestDeleteEscrito
}) {
  const baseId = useId();
  const searchId = `${baseId}-search`;
  const bookSelectId = `${baseId}-book`;
  const subSelectId = `${baseId}-sub`;
  const unitInputId = `${baseId}-unit`;
  const subunitInputId = `${baseId}-subunit`;
  const datalistId = `${baseId}-units-datalist`;

  const [searchQuery, setSearchQuery] = useState('');
  const deferredQuery = useDeferredValue(searchQuery);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const libroMap = useMemo(() => new Map(libros.map((l) => [l.id, l])), [libros]);
  const sublibroMap = useMemo(() => new Map(sublibros.map((s) => [s.id, s])), [sublibros]);

  const isAllBooks = !selectedBookId || selectedBookId === 'ALL';

  const selectedBook = useMemo(
    () => (isAllBooks ? null : libros.find((l) => l.id === selectedBookId) || null),
    [isAllBooks, libros, selectedBookId]
  );

  const bookSublibros = useMemo(
    () =>
      isAllBooks
        ? []
        : sublibros
            .filter((s) => s.libroId === selectedBookId)
            .sort((a, b) => (a.orden || 0) - (b.orden || 0)),
    [isAllBooks, sublibros, selectedBookId]
  );

  const selectedSublibro = useMemo(
    () =>
      selectedSublibroId && selectedSublibroId !== 'ALL'
        ? bookSublibros.find((s) => s.id === selectedSublibroId) || null
        : null,
    [bookSublibros, selectedSublibroId]
  );

  const isCapitulos = selectedBook?.tipoDivision === 'capitulos';
  const maxUnits = selectedBook?.tieneSublibros
    ? selectedSublibro?.cantidadUnidades || null
    : selectedBook?.cantidadUnidades || null;
  const useUnitDropdown = selectedBook?.inputMode === 'dropdown' && Boolean(maxUnits && maxUnits > 0);
  const isSearching = deferredQuery.trim().length > 0;

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [selectedBookId, selectedSublibroId, selectedUnit, filterSubunit, deferredQuery]);

  // Sugerencias de páginas/capítulos existentes para datalist en campos alfanuméricos
  const existingUnits = useMemo(() => {
    if (!selectedBook || useUnitDropdown) return [];
    const seen = new Map();
    escritos.forEach((e) => {
      if (e.libroId !== selectedBook.id) return;
      if (
        selectedBook.tieneSublibros &&
        selectedSublibroId &&
        selectedSublibroId !== 'ALL' &&
        e.sublibroId !== selectedSublibroId
      ) {
        return;
      }
      const k = normalizeUnitKey(e.unidad);
      if (k && !seen.has(k)) seen.set(k, String(e.unidad).trim());
    });
    return Array.from(seen.values()).sort(naturalCompare);
  }, [selectedBook, useUnitDropdown, selectedSublibroId, escritos]);

  // Lista unificada: combina selección de libro/filtros en cascada + texto de búsqueda
  const displayedEscritos = useMemo(() => {
    const normQ = isSearching ? normalizeText(deferredQuery.trim()) : '';
    const unitTrim = String(selectedUnit ?? '').trim();
    const subTrim = String(filterSubunit ?? '').trim();

    const filtered = escritos.filter((esc) => {
      if (!isAllBooks && selectedBook) {
        if (esc.libroId !== selectedBook.id) return false;
        if (selectedBook.tieneSublibros && selectedSublibroId && selectedSublibroId !== 'ALL') {
          if (esc.sublibroId !== selectedSublibroId) return false;
        }
        if (unitTrim !== '' && unitTrim !== 'all') {
          if (normalizeUnitKey(esc.unidad) !== normalizeUnitKey(unitTrim)) return false;
        }
        if (subTrim !== '') {
          if (esc.subunidad == null) return false;
          if (normalizeUnitKey(esc.subunidad) !== normalizeUnitKey(subTrim)) return false;
        }
      }

      if (isSearching) {
        return normalizeText(esc.contenido).includes(normQ);
      }
      return true;
    });

    if (isAllBooks || isSearching) {
      return filtered.sort((a, b) =>
        (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
      );
    }

    return filtered.sort((a, b) => {
      const u = naturalCompare(a.unidad, b.unidad);
      if (u !== 0) return u;
      const s = naturalCompare(a.subunidad ?? '', b.subunidad ?? '');
      if (s !== 0) return s;
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });
  }, [
    isSearching,
    deferredQuery,
    isAllBooks,
    selectedBook,
    selectedSublibroId,
    selectedUnit,
    filterSubunit,
    escritos
  ]);

  const visibleEscritos = useMemo(
    () => displayedEscritos.slice(0, visibleLimit),
    [displayedEscritos, visibleLimit]
  );

  const remainingCount = displayedEscritos.length - visibleEscritos.length;

  const formatLocation = (esc) => {
    const book = libroMap.get(esc.libroId);
    const sub = esc.sublibroId ? sublibroMap.get(esc.sublibroId) : null;
    const isCap = book?.tipoDivision === 'capitulos';

    const parts = [];
    if (book) parts.push(book.nombre);
    if (sub) parts.push(sub.nombre);

    const hasUnit = esc.unidad != null && String(esc.unidad).trim() !== '';
    const hasSubunit = esc.subunidad != null && String(esc.subunidad).trim() !== '';

    if (isCap) {
      const capText = hasUnit ? `Cap. ${esc.unidad}` : 'Sin capítulo';
      const verText = hasSubunit ? `V. ${esc.subunidad}` : 'Sin verso';
      parts.push(`${capText} : ${verText}`);
    } else if (hasUnit && hasSubunit) {
      parts.push(`Pág. ${esc.unidad} · Párr. ${esc.subunidad}`);
    } else if (hasUnit) {
      parts.push(`Pág. ${esc.unidad} · Toda la página`);
    } else if (hasSubunit) {
      parts.push(`Sin página · Párr. ${esc.subunidad}`);
    } else {
      parts.push('Nota general');
    }

    return parts.join(' · ');
  };

  const renderCard = (esc, highlight = '') => {
    const locationLabel = formatLocation(esc);
    const singleLinePreview = esc.contenido.replace(/\s*\n+\s*/g, ' ');

    return (
      <article key={esc.id} className="surface-card rounded-xl px-3.5 py-2.5 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span
            className="text-[11px] font-semibold px-2 py-0.5 rounded-md leading-tight truncate min-w-0"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            {locationLabel}
          </span>
          <div className="flex items-center shrink-0 -my-2 -mr-1.5">
            <button
              type="button"
              onClick={() => onViewEscrito(esc, locationLabel)}
              aria-label="Ver nota completa"
              title="Ver nota completa"
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              <Icons.Eye className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onEditEscrito(esc)}
              aria-label="Editar escrito"
              title="Editar escrito"
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Icons.Edit className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onRequestDeleteEscrito(esc)}
              aria-label="Eliminar escrito"
              title="Eliminar escrito"
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center cursor-pointer"
              style={{ color: 'var(--danger)' }}
            >
              <Icons.Trash className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <p className="text-sm leading-snug truncate">
          {highlight ? <HighlightedText text={singleLinePreview} query={highlight} /> : singleLinePreview}
        </p>
      </article>
    );
  };

  const handleBookSelect = (nextId) => {
    setSelectedBookId(nextId);
    if (nextId === 'ALL') {
      setSelectedSublibroId('');
      setSelectedUnit('');
      setFilterSubunit('');
      return;
    }
    const nextBook = libros.find((l) => l.id === nextId);
    setSelectedSublibroId(nextBook && nextBook.tieneSublibros ? 'ALL' : '');
    setSelectedUnit(nextBook?.inputMode === 'dropdown' ? 'all' : '');
    setFilterSubunit('');
  };

  const activeScopeLabel = isAllBooks
    ? 'Todos los libros'
    : `${selectedBook?.nombre || ''}${
        selectedSublibro ? ` · ${selectedSublibro.nombre}` : ''
      }${
        selectedUnit && selectedUnit !== 'all'
          ? ` · ${isCapitulos ? 'Cap.' : 'Pág.'} ${selectedUnit}`
          : ''
      }`;

  if (libros.length === 0) {
    return (
      <div className="surface-card rounded-2xl p-8 text-center space-y-2">
        <div className="flex justify-center opacity-50">
          <Icons.BookOpen className="w-8 h-8" />
        </div>
        <h2 className="text-base font-semibold">No tienes libros registrados</h2>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          Ve a la pestaña <strong>Registrar</strong> para crear tu primer libro.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Panel unificado: Buscador + Único selector de Libro + Filtros dinámicos en cascada */}
      <section className="surface-card rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <label htmlFor={searchId} className="sr-only">
              Buscar en tus escritos
            </label>
            <span
              className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Icons.Search className="w-4 h-4" />
            </span>
            <input
              id={searchId}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar en tus escritos..."
              className="input-field w-full rounded-xl pl-10 pr-10 text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Icons.Close className="w-4 h-4" />
              </button>
            )}
          </div>

          <label htmlFor={bookSelectId} className="sr-only">
            Seleccionar libro
          </label>
          <select
            id={bookSelectId}
            aria-label="Seleccionar libro"
            value={selectedBookId || 'ALL'}
            onChange={(e) => handleBookSelect(e.target.value)}
            className="input-field rounded-xl px-2.5 text-xs sm:text-sm font-medium max-w-[145px] shrink-0"
          >
            <option value="ALL">Todos</option>
            {libros.map((lib) => (
              <option key={lib.id} value={lib.id}>
                {lib.nombre}
              </option>
            ))}
          </select>
        </div>

        {/* Filtros secundarios en cascada (solo visibles cuando se elige un libro específico) */}
        {selectedBook && (
          <div className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
            {selectedBook.tieneSublibros && (
              <div>
                <label
                  htmlFor={subSelectId}
                  className="block text-xs font-medium mb-1.5"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Sublibro de {selectedBook.nombre}
                </label>
                {bookSublibros.length === 0 ? (
                  <div
                    className="p-3 rounded-xl text-xs"
                    style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                  >
                    Sin sublibros aún. Edita este libro en la pestaña <strong>Registrar</strong>.
                  </div>
                ) : (
                  <select
                    id={subSelectId}
                    value={selectedSublibroId || 'ALL'}
                    onChange={(e) => {
                      setSelectedSublibroId(e.target.value);
                      setSelectedUnit(selectedBook.inputMode === 'dropdown' ? 'all' : '');
                      setFilterSubunit('');
                    }}
                    className="input-field w-full rounded-xl px-3.5 text-sm"
                  >
                    <option value="ALL">Todos</option>
                    {bookSublibros.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.nombre}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {(!selectedBook.tieneSublibros || bookSublibros.length > 0) && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor={unitInputId}
                    className="block text-xs font-medium mb-1.5"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {isCapitulos ? 'Capítulo' : 'Página'}
                  </label>
                  {useUnitDropdown ? (
                    <select
                      id={unitInputId}
                      value={selectedUnit || 'all'}
                      onChange={(e) => {
                        setSelectedUnit(e.target.value);
                        setFilterSubunit('');
                      }}
                      className="input-field w-full rounded-xl px-3.5 text-sm"
                    >
                      <option value="all">{isCapitulos ? 'Todos' : 'Todas'}</option>
                      {Array.from({ length: maxUnits }, (_, i) => String(i + 1)).map((num) => (
                        <option key={num} value={num}>
                          {isCapitulos ? `Cap. ${num}` : `Pág. ${num}`}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="relative">
                      <input
                        id={unitInputId}
                        type="text"
                        list={datalistId}
                        value={selectedUnit === 'all' ? '' : selectedUnit}
                        onChange={(e) => setSelectedUnit(e.target.value)}
                        placeholder={isCapitulos ? 'Ej. 3' : 'Ej. 1A, 10B, 171'}
                        className="input-field w-full rounded-xl px-3.5 pr-9 text-sm"
                      />
                      {selectedUnit && selectedUnit !== 'all' && (
                        <button
                          type="button"
                          onClick={() => setSelectedUnit('')}
                          aria-label="Limpiar filtro"
                          className="absolute right-0 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <Icons.Close className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <datalist id={datalistId}>
                        {existingUnits.map((u) => (
                          <option key={u} value={u} />
                        ))}
                      </datalist>
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor={subunitInputId}
                    className="block text-xs font-medium mb-1.5"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {isCapitulos ? 'Verso' : 'Párrafo (opcional)'}
                  </label>
                  <div className="relative">
                    <input
                      id={subunitInputId}
                      type="number"
                      min="1"
                      step="1"
                      inputMode="numeric"
                      value={filterSubunit}
                      onChange={(e) => setFilterSubunit(e.target.value)}
                      placeholder="Todos"
                      className="input-field w-full rounded-xl px-3.5 pr-9 text-sm"
                    />
                    {filterSubunit && (
                      <button
                        type="button"
                        onClick={() => setFilterSubunit('')}
                        aria-label="Limpiar filtro"
                        className="absolute right-0 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Icons.Close className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {selectedBook.inputMode === 'alphanumeric' && selectedBook.referencia && (
              <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                Referencia: {selectedBook.referencia}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Tarjetitas de Escritos / Coincidencias */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            {isSearching ? `Coincidencias (${displayedEscritos.length})` : `Escritos (${displayedEscritos.length})`}
          </h2>
          <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            {activeScopeLabel}
          </span>
        </div>

        {displayedEscritos.length === 0 ? (
          <div className="surface-card rounded-2xl p-7 text-center space-y-3">
            <div className="flex justify-center opacity-40">
              <Icons.FileText className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium">
                {isSearching ? 'Sin coincidencias' : 'Sin escritos en esta selección'}
              </p>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                {isSearching
                  ? `No se encontraron escritos con “${deferredQuery.trim()}”.`
                  : 'Toca “+ Nuevo escrito” para registrar una nota aquí.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {visibleEscritos.map((esc) => renderCard(esc, isSearching ? deferredQuery : ''))}

            {remainingCount > 0 && (
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                className="w-full min-h-[44px] rounded-xl text-xs font-semibold border cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--accent)'
                }}
              >
                Mostrar más ({remainingCount} restantes)
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
