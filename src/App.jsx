import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icons } from './components/Icons.jsx';
import { ConfirmModal } from './components/ConfirmModal.jsx';
import { WriteModal } from './components/WriteModal.jsx';
import { EditBookModal } from './components/EditBookModal.jsx';
import { ReadEscritoModal } from './components/ReadEscritoModal.jsx';
import { BackupModal } from './components/BackupModal.jsx';
import { HomeView } from './components/HomeView.jsx';
import { RegisterView } from './components/RegisterView.jsx';
import {
  LS_DIRTY_KEY,
  LS_MIRROR_KEY,
  LS_PREFS_KEY,
  persistence
} from './persistence.js';
import { generateId, nowISO } from './utils.js';

export function App() {
  const [prefs, setPrefs] = useState(() => persistence.loadPreferences());
  const [dirty, setDirty] = useState(() => persistence.getDirty());
  const [storageMode, setStorageMode] = useState('indexeddb');

  const [dataState, setDataState] = useState({
    libros: [],
    sublibros: [],
    escritos: [],
    tombstones: []
  });
  const dataStateRef = useRef(dataState);
  const dirtyRef = useRef(dirty);
  const [isHydrated, setIsHydrated] = useState(false);

  const [activeTab, setActiveTab] = useState('inicio');

  // Selección en cascada de Inicio
  const [selectedBookId, setSelectedBookId] = useState('');
  const [selectedSublibroId, setSelectedSublibroId] = useState('');
  const [selectedUnit, setSelectedUnit] = useState('');
  const [filterSubunit, setFilterSubunit] = useState('');

  // Modales y notificaciones
  const [writeModalOpen, setWriteModalOpen] = useState(false);
  const [editingEscrito, setEditingEscrito] = useState(null);
  const [viewingEscrito, setViewingEscrito] = useState(null);
  const [editingBook, setEditingBook] = useState(null);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [toast, setToast] = useState(null);

  const toastTimerRef = useRef(null);
  const mainScrollRef = useRef(null);

  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  const commitDataState = useCallback((nextState) => {
    dataStateRef.current = nextState;
    setDataState(nextState);
  }, []);

  const commitDirty = useCallback((flag) => {
    dirtyRef.current = flag;
    setDirty(flag);
  }, []);

  const showToast = useCallback((msg) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    persistence.setWarningHandler(showToast);
    return () => {
      persistence.setWarningHandler(null);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [showToast]);

  // Sincroniza data-palette y data-mode en <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-palette', prefs.palette);
    document.documentElement.setAttribute('data-mode', prefs.mode);
  }, [prefs]);

  const syncSelectionWithData = useCallback((data, preferredBookId) => {
    if (data.libros.length === 0) {
      setSelectedBookId('');
      setSelectedSublibroId('');
      setSelectedUnit('');
      setFilterSubunit('');
      return;
    }
    if (!preferredBookId || preferredBookId === 'ALL') {
      setSelectedBookId('ALL');
      setSelectedSublibroId('');
      setSelectedUnit('');
      setFilterSubunit('');
      return;
    }
    const validBook = data.libros.find((l) => l.id === preferredBookId);
    if (!validBook) {
      setSelectedBookId('ALL');
      setSelectedSublibroId('');
      setSelectedUnit('');
      setFilterSubunit('');
      return;
    }
    setSelectedBookId(validBook.id);
    setSelectedSublibroId(validBook.tieneSublibros ? 'ALL' : '');
    setSelectedUnit(validBook.inputMode === 'dropdown' ? 'all' : '');
    setFilterSubunit('');
  }, []);

  // Hidratación inicial local-first
  useEffect(() => {
    let active = true;
    (async () => {
      const { data, storageMode: mode } = await persistence.loadAll();
      const readyData = await persistence.seedIfEmpty(data);
      if (!active) return;
      setStorageMode(mode);
      commitDataState(readyData);
      syncSelectionWithData(readyData, '');
      setIsHydrated(true);
      if (mode === 'localStorage-fallback') {
        showToast('IndexedDB no disponible: operando en modo respaldo localStorage');
      }
    })();
    return () => {
      active = false;
    };
  }, [commitDataState, syncSelectionWithData, showToast]);

  // Sincronización entre pestañas con guardia inFlightOps
  useEffect(() => {
    const onStorage = async (e) => {
      if (persistence.isBusy()) return;
      if (e.key === LS_PREFS_KEY) {
        setPrefs(persistence.loadPreferences());
      } else if (e.key === LS_MIRROR_KEY) {
        if (persistence.storageMode === 'indexeddb') {
          const { data } = await persistence.loadAll();
          commitDataState(data);
        } else {
          const mirror = persistence.readMirror();
          if (mirror) commitDataState(mirror);
        }
      } else if (e.key === LS_DIRTY_KEY) {
        commitDirty(persistence.getDirty());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [commitDataState, commitDirty]);

  // Controles independientes de Tema 2x2
  const togglePalette = () => {
    const next = {
      ...prefs,
      palette: prefs.palette === 'femenino' ? 'masculino' : 'femenino'
    };
    setPrefs(next);
    persistence.savePreferences(next);
  };

  const toggleMode = () => {
    const next = {
      ...prefs,
      mode: prefs.mode === 'claro' ? 'oscuro' : 'claro'
    };
    setPrefs(next);
    persistence.savePreferences(next);
  };

  // CRUD Incremental: Escritos
  const handleSaveEscrito = async (escritoDraft) => {
    const current = dataStateRef.current;
    const ts = nowISO();
    const isEdit = Boolean(escritoDraft.id && current.escritos.some((e) => e.id === escritoDraft.id));
    const escrito = {
      ...escritoDraft,
      id: isEdit ? escritoDraft.id : generateId('esc'),
      createdAt: isEdit ? escritoDraft.createdAt || ts : ts,
      updatedAt: ts
    };

    const nextEscritos = isEdit
      ? current.escritos.map((e) => (e.id === escrito.id ? escrito : e))
      : [escrito, ...current.escritos];

    const nextState = { ...current, escritos: nextEscritos };
    commitDataState(nextState);
    commitDirty(true);

    const savedBook = current.libros.find((l) => l.id === escrito.libroId);
    setSelectedBookId(escrito.libroId);
    setSelectedSublibroId(escrito.sublibroId || (savedBook?.tieneSublibros ? 'ALL' : ''));
    setSelectedUnit(
      escrito.unidad != null && String(escrito.unidad).trim() !== ''
        ? String(escrito.unidad)
        : savedBook?.inputMode === 'dropdown'
        ? 'all'
        : ''
    );
    setWriteModalOpen(false);
    setEditingEscrito(null);

    await persistence.putEscrito(escrito, nextState);
    setStorageMode(persistence.storageMode);
    showToast(isEdit ? 'Escrito actualizado' : 'Escrito guardado');
  };

  const handleDeleteEscrito = async (escrito) => {
    const current = dataStateRef.current;
    const tombstone = {
      id: escrito.id,
      entityType: 'escritos',
      deletedAt: nowISO()
    };
    const nextState = {
      ...current,
      escritos: current.escritos.filter((e) => e.id !== escrito.id),
      tombstones: [
        ...current.tombstones.filter(
          (t) => !(t.id === tombstone.id && t.entityType === tombstone.entityType)
        ),
        tombstone
      ]
    };

    commitDataState(nextState);
    commitDirty(true);
    setConfirmDialog(null);

    await persistence.deleteEscrito(escrito.id, tombstone, nextState);
    setStorageMode(persistence.storageMode);
    showToast('Escrito eliminado');
  };

  // CRUD Incremental: Libros y Sublibros
  const handleCreateBook = async (newBook, newSubs) => {
    const current = dataStateRef.current;
    const nextState = {
      ...current,
      libros: [...current.libros, newBook],
      sublibros: [...current.sublibros, ...newSubs]
    };

    commitDataState(nextState);
    commitDirty(true);
    setSelectedBookId(newBook.id);
    setSelectedSublibroId(newBook.tieneSublibros ? 'ALL' : '');
    setSelectedUnit(newBook.inputMode === 'dropdown' ? 'all' : '');
    setFilterSubunit('');

    await persistence.commitIncrementalBatch(
      { libros: [newBook], sublibros: newSubs },
      {},
      [],
      nextState,
      true
    );
    setStorageMode(persistence.storageMode);
    showToast(`Libro "${newBook.nombre}" registrado`);
  };

  const handleUpdateBook = async (updatedBook, upsertedSubs, removedSubIds) => {
    const current = dataStateRef.current;
    const ts = nowISO();
    const removedSet = new Set(removedSubIds);
    const newTombs = removedSubIds.map((id) => ({
      id,
      entityType: 'sublibros',
      deletedAt: ts
    }));

    const otherSubs = current.sublibros.filter((s) => s.libroId !== updatedBook.id);
    const nextSubs = [...otherSubs, ...upsertedSubs];

    // Limpiar sublibroId en escritos huérfanos para mantener integridad referencial
    const validSubIdSet = new Set(upsertedSubs.map((s) => s.id));
    const affectedEscritos = [];
    const nextEscritos = current.escritos.map((esc) => {
      if (esc.libroId !== updatedBook.id) return esc;
      if (!updatedBook.tieneSublibros && esc.sublibroId != null) {
        const cleaned = { ...esc, sublibroId: null, updatedAt: ts };
        affectedEscritos.push(cleaned);
        return cleaned;
      }
      if (esc.sublibroId && (removedSet.has(esc.sublibroId) || !validSubIdSet.has(esc.sublibroId))) {
        const cleaned = { ...esc, sublibroId: null, updatedAt: ts };
        affectedEscritos.push(cleaned);
        return cleaned;
      }
      return esc;
    });

    const nextState = {
      ...current,
      libros: current.libros.map((l) => (l.id === updatedBook.id ? updatedBook : l)),
      sublibros: nextSubs,
      escritos: nextEscritos,
      tombstones: [
        ...current.tombstones.filter(
          (t) => !(t.entityType === 'sublibros' && removedSet.has(t.id))
        ),
        ...newTombs
      ]
    };

    commitDataState(nextState);
    commitDirty(true);
    setEditingBook(null);

    if (selectedBookId === updatedBook.id) {
      if (updatedBook.tieneSublibros) {
        if (
          selectedSublibroId !== 'ALL' &&
          !upsertedSubs.some((s) => s.id === selectedSublibroId)
        ) {
          setSelectedSublibroId('ALL');
        }
      } else {
        setSelectedSublibroId('');
      }
      setSelectedUnit(updatedBook.inputMode === 'dropdown' ? 'all' : '');
      setFilterSubunit('');
    }

    await persistence.commitIncrementalBatch(
      {
        libros: [updatedBook],
        sublibros: upsertedSubs,
        ...(affectedEscritos.length > 0 ? { escritos: affectedEscritos } : {})
      },
      removedSubIds.length > 0 ? { sublibros: removedSubIds } : {},
      newTombs,
      nextState,
      true
    );
    setStorageMode(persistence.storageMode);
    showToast(`Libro "${updatedBook.nombre}" actualizado`);
  };

  const handleDeleteBook = async (book) => {
    const current = dataStateRef.current;
    const ts = nowISO();
    const subIds = current.sublibros.filter((s) => s.libroId === book.id).map((s) => s.id);
    const escIds = current.escritos.filter((e) => e.libroId === book.id).map((e) => e.id);

    const newTombs = [
      { id: book.id, entityType: 'libros', deletedAt: ts },
      ...subIds.map((id) => ({ id, entityType: 'sublibros', deletedAt: ts })),
      ...escIds.map((id) => ({ id, entityType: 'escritos', deletedAt: ts }))
    ];

    const tombKeys = new Set(newTombs.map((t) => `${t.entityType}:${t.id}`));
    const nextState = {
      libros: current.libros.filter((l) => l.id !== book.id),
      sublibros: current.sublibros.filter((s) => s.libroId !== book.id),
      escritos: current.escritos.filter((e) => e.libroId !== book.id),
      tombstones: [
        ...current.tombstones.filter((t) => !tombKeys.has(`${t.entityType}:${t.id}`)),
        ...newTombs
      ]
    };

    commitDataState(nextState);
    commitDirty(true);
    setConfirmDialog(null);
    syncSelectionWithData(nextState, selectedBookId === book.id ? '' : selectedBookId);

    await persistence.commitIncrementalBatch(
      {},
      { libros: [book.id], sublibros: subIds, escritos: escIds },
      newTombs,
      nextState,
      true
    );
    setStorageMode(persistence.storageMode);
    showToast(`Libro "${book.nombre}" eliminado`);
  };

  // Importación de Snapshot (Combinar / Reemplazar)
  const handleImportComplete = async (snapshot, mode) => {
    const current = dataStateRef.current;
    if (mode === 'replace') {
      const nextState = {
        libros: snapshot.data.libros,
        sublibros: snapshot.data.sublibros,
        escritos: snapshot.data.escritos,
        tombstones: snapshot.data.tombstones || []
      };
      commitDataState(nextState);
      await persistence.replaceAllStores(nextState);
      commitDirty(false);
      setStorageMode(persistence.storageMode);
      syncSelectionWithData(nextState, '');
      showToast('Base local reemplazada');
    } else {
      const { hasChanges, nextState, upsertsByStore, deletionsByStore, tombstonesToAdd } =
        persistence.computeMerge(current, snapshot.data);
      const shouldStayDirty = dirtyRef.current || hasChanges;
      commitDataState(nextState);
      await persistence.commitIncrementalBatch(
        upsertsByStore,
        deletionsByStore,
        tombstonesToAdd,
        nextState,
        shouldStayDirty
      );
      persistence.setDirty(shouldStayDirty);
      commitDirty(shouldStayDirty);
      setStorageMode(persistence.storageMode);
      syncSelectionWithData(nextState, selectedBookId);
      showToast('Snapshot combinado correctamente');
    }
  };

  const handleMarkBackedUp = () => {
    persistence.setDirty(false);
    commitDirty(false);
  };

  const editingBookSublibros = useMemo(
    () => (editingBook ? dataState.sublibros.filter((s) => s.libroId === editingBook.id) : []),
    [editingBook, dataState.sublibros]
  );

  const editingBookEscritos = useMemo(
    () => (editingBook ? dataState.escritos.filter((e) => e.libroId === editingBook.id) : []),
    [editingBook, dataState.escritos]
  );

  const showFab = activeTab === 'inicio' && dataState.libros.length > 0;

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden">
      {/* CABECERA FIJA COMPACTA */}
      <header
        className="shrink-0 z-30 border-b safe-top"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <div className="max-w-xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Icons.BookOpen className="w-4 h-4" />
            </div>
            <h1 className="text-base font-bold tracking-tight truncate">Escritos</h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Botón 1: Paleta Femenino / Masculino */}
            <button
              type="button"
              onClick={togglePalette}
              aria-label={prefs.palette === 'femenino' ? 'Cambiar a tema Masculino' : 'Cambiar a tema Femenino'}
              title={prefs.palette === 'femenino' ? 'Cambiar a tema Masculino' : 'Cambiar a tema Femenino'}
              className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{
                  backgroundColor:
                    prefs.palette === 'femenino'
                      ? prefs.mode === 'oscuro'
                        ? '#68B0F8'
                        : '#3B82F6'
                      : '#F48FB1'
                }}
              />
            </button>

            {/* Botón 2: Modo Claro / Oscuro */}
            <button
              type="button"
              onClick={toggleMode}
              aria-label="Cambiar modo Claro u Oscuro"
              title="Modo Claro / Oscuro"
              className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
            >
              {prefs.mode === 'claro' ? <Icons.Moon className="w-4 h-4" /> : <Icons.Sun className="w-4 h-4" />}
            </button>

            {/* Botón Respaldo y Snapshots */}
            <button
              type="button"
              onClick={() => setBackupModalOpen(true)}
              aria-label="Respaldo y Snapshots"
              title="Respaldo y Snapshots"
              className="relative min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
            >
              <Icons.Database className="w-4 h-4" />
              {dirty && (
                <span
                  className="w-2.5 h-2.5 rounded-full absolute top-2 right-2"
                  style={{
                    backgroundColor: 'var(--accent)',
                    boxShadow: '0 0 0 2px var(--bg-surface)'
                  }}
                />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* CONTENIDO PRINCIPAL + FAB DENTRO DEL ÁREA SOBRE LA BARRA INFERIOR */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        <main ref={mainScrollRef} className="flex-1 overflow-y-auto overscroll-contain">
          <div className={`w-full max-w-xl mx-auto px-4 pt-4 ${showFab ? 'pb-24' : 'pb-6'}`}>
            {!isHydrated ? (
              <div className="py-16 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
                Cargando biblioteca local...
              </div>
            ) : activeTab === 'inicio' ? (
              <HomeView
                libros={dataState.libros}
                sublibros={dataState.sublibros}
                escritos={dataState.escritos}
                selectedBookId={selectedBookId}
                setSelectedBookId={setSelectedBookId}
                selectedSublibroId={selectedSublibroId}
                setSelectedSublibroId={setSelectedSublibroId}
                selectedUnit={selectedUnit}
                setSelectedUnit={setSelectedUnit}
                filterSubunit={filterSubunit}
                setFilterSubunit={setFilterSubunit}
                onViewEscrito={(esc, locationLabel) =>
                  setViewingEscrito({ escrito: esc, locationLabel })
                }
                onEditEscrito={(esc) => {
                  setEditingEscrito(esc);
                  setWriteModalOpen(true);
                }}
                onRequestDeleteEscrito={(esc) =>
                  setConfirmDialog({
                    title: '¿Eliminar este escrito?',
                    message: 'Esta acción eliminará la nota de forma permanente en este dispositivo.',
                    confirmLabel: 'Eliminar',
                    onConfirm: () => handleDeleteEscrito(esc)
                  })
                }
              />
            ) : (
              <RegisterView
                libros={dataState.libros}
                sublibros={dataState.sublibros}
                escritos={dataState.escritos}
                onCreateBook={handleCreateBook}
                onEditBook={(lib) => setEditingBook(lib)}
                onRequestDeleteBook={(book) => {
                  const subCount = dataState.sublibros.filter((s) => s.libroId === book.id).length;
                  const escCount = dataState.escritos.filter((e) => e.libroId === book.id).length;
                  const details = [];
                  if (subCount > 0) details.push(`${subCount} ${subCount === 1 ? 'sublibro' : 'sublibros'}`);
                  if (escCount > 0) details.push(`${escCount} ${escCount === 1 ? 'escrito' : 'escritos'}`);
                  const cascadeMsg =
                    details.length > 0
                      ? `Se eliminarán también ${details.join(' y ')} asociados a este libro. Esta acción no se puede deshacer.`
                      : 'Esta acción no se puede deshacer.';
                  setConfirmDialog({
                    title: `¿Eliminar "${book.nombre}"?`,
                    message: cascadeMsg,
                    confirmLabel: 'Eliminar',
                    onConfirm: () => handleDeleteBook(book)
                  });
                }}
              />
            )}
          </div>
        </main>

        {/* BOTÓN FLOTANTE "+ Nuevo escrito" EN INICIO (posicionado respecto al área sobre el footer) */}
        {showFab && (
          <div className="absolute bottom-4 right-4 sm:right-[max(1rem,calc(50%-18rem))] z-20 pointer-events-none">
            <button
              type="button"
              onClick={() => {
                setEditingEscrito(null);
                setWriteModalOpen(true);
              }}
              className="pointer-events-auto min-h-[52px] px-5 rounded-2xl shadow-lg flex items-center gap-2 text-sm font-semibold active:scale-95 transition cursor-pointer"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--text-on-accent)' }}
            >
              <Icons.Plus className="w-5 h-5" />
              <span>Nuevo escrito</span>
            </button>
          </div>
        )}
      </div>

      {/* BARRA INFERIOR FIJA EN EL FLUJO FLEX (2 PESTAÑAS) */}
      <nav
        aria-label="Navegación principal"
        className="shrink-0 z-30 border-t safe-bottom"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <div className="max-w-xl mx-auto grid grid-cols-2 h-16">
          <button
            type="button"
            onClick={() => setActiveTab('inicio')}
            className="min-h-[44px] flex flex-col items-center justify-center gap-1 text-xs font-medium cursor-pointer"
            style={{ color: activeTab === 'inicio' ? 'var(--accent)' : 'var(--text-secondary)' }}
          >
            <Icons.Home className="w-5 h-5" />
            <span>Inicio</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('registrar')}
            className="min-h-[44px] flex flex-col items-center justify-center gap-1 text-xs font-medium cursor-pointer"
            style={{ color: activeTab === 'registrar' ? 'var(--accent)' : 'var(--text-secondary)' }}
          >
            <Icons.BookOpen className="w-5 h-5" />
            <span>Registrar</span>
          </button>
        </div>
      </nav>

      {/* MODALES */}
      <ReadEscritoModal
        open={Boolean(viewingEscrito)}
        escrito={viewingEscrito?.escrito}
        locationLabel={viewingEscrito?.locationLabel}
        onEdit={(esc) => {
          setViewingEscrito(null);
          setEditingEscrito(esc);
          setWriteModalOpen(true);
        }}
        onClose={() => setViewingEscrito(null)}
      />

      <WriteModal
        open={writeModalOpen}
        editingEscrito={editingEscrito}
        libros={dataState.libros}
        sublibros={dataState.sublibros}
        defaults={{
          libroId: selectedBookId,
          sublibroId: selectedSublibroId,
          unidad: selectedUnit,
          subunidad: filterSubunit
        }}
        onSave={handleSaveEscrito}
        onClose={() => {
          setWriteModalOpen(false);
          setEditingEscrito(null);
        }}
      />

      <EditBookModal
        open={Boolean(editingBook)}
        book={editingBook}
        allBooks={dataState.libros}
        bookSublibros={editingBookSublibros}
        bookEscritos={editingBookEscritos}
        onSave={handleUpdateBook}
        onClose={() => setEditingBook(null)}
      />

      <BackupModal
        open={backupModalOpen}
        onClose={() => setBackupModalOpen(false)}
        dataState={dataState}
        dirty={dirty}
        storageMode={storageMode}
        onImportComplete={handleImportComplete}
        onMarkBackedUp={handleMarkBackedUp}
        showToast={showToast}
      />

      <ConfirmModal
        open={Boolean(confirmDialog)}
        title={confirmDialog?.title}
        message={confirmDialog?.message}
        confirmLabel={confirmDialog?.confirmLabel}
        onConfirm={confirmDialog?.onConfirm}
        onCancel={() => setConfirmDialog(null)}
      />

      {/* NOTIFICACIÓN TOAST */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl shadow-lg text-xs font-medium flex items-center gap-2 max-w-[90vw] surface-card"
        >
          <span style={{ color: 'var(--accent)' }} className="shrink-0">
            <Icons.Check className="w-4 h-4" />
          </span>
          <span className="truncate">{toast}</span>
        </div>
      )}
    </div>
  );
}
