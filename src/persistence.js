import { normalizeBookRecord, nowISO, toEpochMs } from './utils.js';

export const DB_NAME = 'AppEscritosDB';
export const DB_VERSION = 1;
export const STORES = ['libros', 'sublibros', 'escritos', 'tombstones'];

export const LS_MIRROR_KEY = 'app_escritos_mirror_v1';
export const LS_PREFS_KEY = 'app_escritos_prefs_v1';
export const LS_DIRTY_KEY = 'app_escritos_dirty_v1';
export const LS_SEEDED_KEY = 'app_escritos_seeded_v1';

export const DEFAULT_PREFS = { palette: 'masculino', mode: 'claro' };

export class PersistenceEngine {
  constructor() {
    this.db = null;
    this.dbPromise = null;
    this.storageMode = 'indexeddb'; // 'indexeddb' | 'localStorage-fallback'
    this.inFlightOps = 0;
    this._writeQueue = Promise.resolve();
    this._warningHandler = null;
    this._warnedMirrorQuota = false;
  }

  setWarningHandler(fn) {
    this._warningHandler = typeof fn === 'function' ? fn : null;
  }

  _notifyWarning(msg) {
    if (this._warningHandler && msg) {
      this._warningHandler(msg);
    }
  }

  isBusy() {
    return this.inFlightOps > 0;
  }

  _beginOp() {
    this.inFlightOps += 1;
  }

  _endOp() {
    this.inFlightOps = Math.max(0, this.inFlightOps - 1);
  }

  _enqueueWrite(task) {
    const run = this._writeQueue.then(task, task);
    this._writeQueue = run.catch(() => {});
    return run;
  }

  // --- Preferencias de Tema 2x2 ---
  loadPreferences() {
    try {
      const raw = localStorage.getItem(LS_PREFS_KEY);
      if (!raw) return { ...DEFAULT_PREFS };
      const parsed = JSON.parse(raw);
      return {
        palette: parsed.palette === 'femenino' ? 'femenino' : 'masculino',
        mode: parsed.mode === 'oscuro' ? 'oscuro' : 'claro'
      };
    } catch {
      return { ...DEFAULT_PREFS };
    }
  }

  savePreferences(prefs) {
    this._beginOp();
    try {
      localStorage.setItem(LS_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      this._notifyWarning('No se pudieron guardar las preferencias visuales en almacenamiento local.');
    } finally {
      this._endOp();
    }
  }

  // --- Control de cambios pendientes de respaldo ---
  getDirty() {
    try {
      return localStorage.getItem(LS_DIRTY_KEY) === 'true';
    } catch {
      return false;
    }
  }

  setDirty(flag) {
    this._beginOp();
    try {
      localStorage.setItem(LS_DIRTY_KEY, flag ? 'true' : 'false');
    } catch {
      // No crítico si localStorage está lleno
    } finally {
      this._endOp();
    }
  }

  // --- Espejo rápido en localStorage ---
  readMirror() {
    try {
      const raw = localStorage.getItem(LS_MIRROR_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      return {
        libros: Array.isArray(parsed.libros) ? parsed.libros.map(normalizeBookRecord) : [],
        sublibros: Array.isArray(parsed.sublibros) ? parsed.sublibros : [],
        escritos: Array.isArray(parsed.escritos) ? parsed.escritos : [],
        tombstones: Array.isArray(parsed.tombstones) ? parsed.tombstones : []
      };
    } catch {
      return null;
    }
  }

  writeMirror(state) {
    this._beginOp();
    try {
      localStorage.setItem(
        LS_MIRROR_KEY,
        JSON.stringify({
          libros: state.libros,
          sublibros: state.sublibros,
          escritos: state.escritos,
          tombstones: state.tombstones,
          mirroredAt: nowISO()
        })
      );
      this._warnedMirrorQuota = false;
      return true;
    } catch (err) {
      const isQuota =
        err && (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014);
      if (this.storageMode === 'localStorage-fallback') {
        this._notifyWarning(
          isQuota
            ? 'Almacenamiento local lleno: exporta un respaldo JSON para no perder tus cambios.'
            : 'No se pudo guardar en el almacenamiento local de respaldo.'
        );
      } else if (isQuota && !this._warnedMirrorQuota) {
        this._warnedMirrorQuota = true;
        this._notifyWarning(
          'El espejo en localStorage alcanzó su límite; tus datos siguen guardados en IndexedDB.'
        );
      }
      return false;
    } finally {
      this._endOp();
    }
  }

  // --- Conexión a IndexedDB con caché de promesa y listeners de ciclo de vida ---
  openDB() {
    if (this.db) return Promise.resolve(this.db);
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        this.storageMode = 'localStorage-fallback';
        this.dbPromise = null;
        reject(new Error('IndexedDB no disponible'));
        return;
      }
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (event) => {
          const db = event.target.result;
          STORES.forEach((storeName) => {
            if (!db.objectStoreNames.contains(storeName)) {
              db.createObjectStore(storeName, { keyPath: 'id' });
            }
          });
        };
        req.onsuccess = (event) => {
          const db = event.target.result;
          db.onversionchange = () => {
            db.close();
            if (this.db === db) {
              this.db = null;
              this.dbPromise = null;
            }
          };
          db.onclose = () => {
            if (this.db === db) {
              this.db = null;
              this.dbPromise = null;
            }
          };
          this.db = db;
          this.storageMode = 'indexeddb';
          resolve(db);
        };
        req.onerror = () => {
          this.storageMode = 'localStorage-fallback';
          this.dbPromise = null;
          reject(req.error || new Error('Error abriendo IndexedDB'));
        };
        req.onblocked = () => {
          this._notifyWarning('La base de datos local está bloqueada por otra pestaña.');
        };
      } catch (err) {
        this.storageMode = 'localStorage-fallback';
        this.dbPromise = null;
        reject(err);
      }
    });

    return this.dbPromise;
  }

  _getAllFromStore(db, storeName) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  // --- Carga inicial ---
  async loadAll() {
    try {
      const db = await this.openDB();
      const [librosRaw, sublibros, escritos, tombstones] = await Promise.all(
        STORES.map((s) => this._getAllFromStore(db, s))
      );
      const data = {
        libros: librosRaw.map(normalizeBookRecord),
        sublibros,
        escritos,
        tombstones
      };
      this.writeMirror(data);
      return { data, storageMode: 'indexeddb' };
    } catch {
      const mirror = this.readMirror() || {
        libros: [],
        sublibros: [],
        escritos: [],
        tombstones: []
      };
      this.storageMode = 'localStorage-fallback';
      return { data: mirror, storageMode: 'localStorage-fallback' };
    }
  }

  // --- Operación incremental genérica: put por ID ---
  putOne(storeName, item, nextFullState, markDirty = true) {
    return this._enqueueWrite(async () => {
      this._beginOp();
      try {
        const db = await this.openDB();
        await new Promise((resolve, reject) => {
          const tx = db.transaction(storeName, 'readwrite');
          tx.objectStore(storeName).put(item);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error || new Error('Transacción abortada'));
        });
      } catch {
        this.storageMode = 'localStorage-fallback';
        this._notifyWarning(
          'IndexedDB falló al guardar; usando respaldo localStorage temporalmente.'
        );
      } finally {
        if (nextFullState) this.writeMirror(nextFullState);
        if (markDirty) this.setDirty(true);
        this._endOp();
      }
    });
  }

  // --- Operación incremental genérica: delete por ID + tombstone ---
  deleteOne(storeName, id, tombstone, nextFullState) {
    return this.commitIncrementalBatch({}, { [storeName]: [id] }, [tombstone], nextFullState, true);
  }

  // --- Lote incremental exacto (solo registros afectados por clave/ID) ---
  commitIncrementalBatch(
    upsertsByStore = {},
    deletionsByStore = {},
    tombstonesToAdd = [],
    nextFullState,
    markDirty = true
  ) {
    return this._enqueueWrite(async () => {
      this._beginOp();
      try {
        const db = await this.openDB();
        const touched = new Set([
          ...Object.keys(upsertsByStore).filter(
            (k) => upsertsByStore[k] && upsertsByStore[k].length > 0
          ),
          ...Object.keys(deletionsByStore).filter(
            (k) => deletionsByStore[k] && deletionsByStore[k].length > 0
          )
        ]);
        if (tombstonesToAdd.length > 0) touched.add('tombstones');

        const activeStores = Array.from(touched);
        if (activeStores.length > 0) {
          await new Promise((resolve, reject) => {
            const tx = db.transaction(activeStores, 'readwrite');
            Object.entries(upsertsByStore).forEach(([store, items]) => {
              if (!items || items.length === 0) return;
              const os = tx.objectStore(store);
              items.forEach((item) => os.put(item));
            });
            Object.entries(deletionsByStore).forEach(([store, ids]) => {
              if (!ids || ids.length === 0) return;
              const os = tx.objectStore(store);
              ids.forEach((id) => os.delete(id));
            });
            if (tombstonesToAdd.length > 0) {
              const tombStore = tx.objectStore('tombstones');
              tombstonesToAdd.forEach((t) => tombStore.put(t));
            }
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error || new Error('Transacción abortada'));
          });
        }
      } catch {
        this.storageMode = 'localStorage-fallback';
        this._notifyWarning(
          'Error al escribir en IndexedDB; guardado en respaldo localStorage.'
        );
      } finally {
        if (nextFullState) this.writeMirror(nextFullState);
        if (markDirty) this.setDirty(true);
        this._endOp();
      }
    });
  }

  // --- Métodos incrementales explícitos ---
  putLibro(libro, nextFullState) {
    return this.putOne('libros', libro, nextFullState, true);
  }

  deleteLibro(id, tombstone, nextFullState) {
    return this.deleteOne('libros', id, tombstone, nextFullState);
  }

  putSublibro(sublibro, nextFullState) {
    return this.putOne('sublibros', sublibro, nextFullState, true);
  }

  deleteSublibro(id, tombstone, nextFullState) {
    return this.deleteOne('sublibros', id, tombstone, nextFullState);
  }

  putEscrito(escrito, nextFullState) {
    return this.putOne('escritos', escrito, nextFullState, true);
  }

  deleteEscrito(id, tombstone, nextFullState) {
    return this.deleteOne('escritos', id, tombstone, nextFullState);
  }

  // --- Reemplazo completo (solo modo Reemplazar al importar snapshot) ---
  replaceAllStores(nextState) {
    return this._enqueueWrite(async () => {
      this._beginOp();
      try {
        const db = await this.openDB();
        await new Promise((resolve, reject) => {
          const tx = db.transaction(STORES, 'readwrite');
          STORES.forEach((storeName) => {
            const os = tx.objectStore(storeName);
            os.clear();
            (nextState[storeName] || []).forEach((item) => os.put(item));
          });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error || new Error('Transacción abortada'));
        });
      } catch {
        this.storageMode = 'localStorage-fallback';
        this._notifyWarning('Error al reemplazar IndexedDB; usando respaldo localStorage.');
      } finally {
        this.writeMirror(nextState);
        this.setDirty(false);
        this._endOp();
      }
    });
  }

  // --- Datos semilla iniciales (solo si la base local está vacía en primer inicio) ---
  buildSeedData() {
    const ts = nowISO();
    const citasId = 'lib_citas_seed';
    const edadesId = 'lib_edades_seed';
    const bibliaId = 'lib_biblia_seed';

    const subGenesisId = 'sub_genesis_seed';
    const subSalmosId = 'sub_salmos_seed';
    const subJuanId = 'sub_juan_seed';
    const subApocId = 'sub_apocalipsis_seed';

    return {
      libros: [
        {
          id: citasId,
          nombre: 'Citas',
          tieneSublibros: false,
          tipoDivision: 'paginas',
          inputMode: 'alphanumeric',
          cantidadUnidades: null,
          referencia: '1–171, 1A–13A, 1B–10B',
          createdAt: ts,
          updatedAt: ts
        },
        {
          id: edadesId,
          nombre: 'Edades',
          tieneSublibros: false,
          tipoDivision: 'paginas',
          inputMode: 'dropdown',
          cantidadUnidades: 300,
          referencia: '',
          createdAt: ts,
          updatedAt: ts
        },
        {
          id: bibliaId,
          nombre: 'Biblia',
          tieneSublibros: true,
          tipoDivision: 'capitulos',
          inputMode: 'alphanumeric',
          cantidadUnidades: null,
          referencia: '',
          createdAt: ts,
          updatedAt: ts
        }
      ],
      sublibros: [
        { id: subGenesisId, libroId: bibliaId, nombre: 'Génesis', cantidadUnidades: null, orden: 1, createdAt: ts, updatedAt: ts },
        { id: 'sub_exodo_seed', libroId: bibliaId, nombre: 'Éxodo', cantidadUnidades: null, orden: 2, createdAt: ts, updatedAt: ts },
        { id: subSalmosId, libroId: bibliaId, nombre: 'Salmos', cantidadUnidades: null, orden: 3, createdAt: ts, updatedAt: ts },
        { id: 'sub_proverbios_seed', libroId: bibliaId, nombre: 'Proverbios', cantidadUnidades: null, orden: 4, createdAt: ts, updatedAt: ts },
        { id: 'sub_mateo_seed', libroId: bibliaId, nombre: 'Mateo', cantidadUnidades: null, orden: 5, createdAt: ts, updatedAt: ts },
        { id: subJuanId, libroId: bibliaId, nombre: 'Juan', cantidadUnidades: null, orden: 6, createdAt: ts, updatedAt: ts },
        { id: 'sub_romanos_seed', libroId: bibliaId, nombre: 'Romanos', cantidadUnidades: null, orden: 7, createdAt: ts, updatedAt: ts },
        { id: subApocId, libroId: bibliaId, nombre: 'Apocalipsis', cantidadUnidades: null, orden: 8, createdAt: ts, updatedAt: ts }
      ],
      escritos: [
        {
          id: 'esc_citas_1a_seed',
          libroId: citasId,
          sublibroId: null,
          unidad: '1A',
          subunidad: 2,
          contenido:
            'Reflexión registrada en la sección anexa 1A, párrafo 2: la constancia en el estudio ordenado permite conectar ideas clave con claridad.',
          createdAt: ts,
          updatedAt: ts
        },
        {
          id: 'esc_citas_45_seed',
          libroId: citasId,
          sublibroId: null,
          unidad: '45',
          subunidad: null,
          contenido:
            'Resumen general de la página 45 (guardado en toda la página sin párrafo específico) sobre el tema central desarrollado en esta sección.',
          createdAt: ts,
          updatedAt: ts
        },
        {
          id: 'esc_edades_12_seed',
          libroId: edadesId,
          sublibroId: null,
          unidad: '12',
          subunidad: 1,
          contenido:
            'Nota inicial de la página 12 sobre el panorama histórico y los fundamentos expuestos al comienzo de Edades.',
          createdAt: ts,
          updatedAt: ts
        },
        {
          id: 'esc_biblia_juan_3_16_seed',
          libroId: bibliaId,
          sublibroId: subJuanId,
          unidad: '3',
          subunidad: 16,
          contenido:
            'Apunte central sobre el amor incondicional y la promesa de vida eterna expresada en este pasaje.',
          createdAt: ts,
          updatedAt: ts
        }
      ],
      tombstones: []
    };
  }

  async seedIfEmpty(currentData) {
    const isEmpty =
      currentData.libros.length === 0 &&
      currentData.sublibros.length === 0 &&
      currentData.escritos.length === 0 &&
      currentData.tombstones.length === 0;

    let alreadySeeded = false;
    try {
      alreadySeeded = localStorage.getItem(LS_SEEDED_KEY) === 'true';
    } catch {
      alreadySeeded = false;
    }

    if (!isEmpty || alreadySeeded) return currentData;

    const seeded = this.buildSeedData();
    await this.commitIncrementalBatch(
      {
        libros: seeded.libros,
        sublibros: seeded.sublibros,
        escritos: seeded.escritos
      },
      {},
      [],
      seeded,
      false
    );
    try {
      localStorage.setItem(LS_SEEDED_KEY, 'true');
    } catch {}
    return seeded;
  }

  // --- Snapshots: Creación, Validación y Merge ---
  buildSnapshot(state) {
    return {
      schemaVersion: 1,
      exportedAt: nowISO(),
      app: 'AppParaEscritos',
      data: {
        libros: state.libros,
        sublibros: state.sublibros,
        escritos: state.escritos,
        tombstones: state.tombstones
      }
    };
  }

  validateSnapshot(rawText) {
    try {
      const parsed = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
      if (!parsed || typeof parsed !== 'object') {
        return { valid: false, error: 'El contenido no es un objeto JSON válido.' };
      }
      if (parsed.app !== 'AppParaEscritos') {
        return { valid: false, error: 'Este archivo no corresponde a un respaldo de AppParaEscritos.' };
      }
      if (parsed.schemaVersion !== 1) {
        return { valid: false, error: `Versión de esquema no soportada (${parsed.schemaVersion}).` };
      }
      const d = parsed.data;
      if (!d || !Array.isArray(d.libros) || !Array.isArray(d.sublibros) || !Array.isArray(d.escritos)) {
        return { valid: false, error: 'Faltan colecciones requeridas (libros, sublibros o escritos).' };
      }

      const isNonEmptyStr = (v) => typeof v === 'string' && v.trim().length > 0;
      const validLibros = d.libros
        .filter((x) => x && isNonEmptyStr(x.id) && isNonEmptyStr(x.nombre))
        .map(normalizeBookRecord);
      const validSubs = d.sublibros.filter(
        (x) => x && isNonEmptyStr(x.id) && isNonEmptyStr(x.libroId) && isNonEmptyStr(x.nombre)
      );
      const validEscritos = d.escritos.filter(
        (x) => x && isNonEmptyStr(x.id) && isNonEmptyStr(x.libroId) && typeof x.contenido === 'string'
      );
      const rawTombs = Array.isArray(d.tombstones) ? d.tombstones : [];
      const validTombs = rawTombs.filter(
        (x) =>
          x &&
          isNonEmptyStr(x.id) &&
          (x.entityType === 'libros' || x.entityType === 'sublibros' || x.entityType === 'escritos') &&
          typeof x.deletedAt === 'string'
      );

      const skippedCount =
        d.libros.length -
        validLibros.length +
        (d.sublibros.length - validSubs.length) +
        (d.escritos.length - validEscritos.length) +
        (rawTombs.length - validTombs.length);

      return {
        valid: true,
        skippedCount,
        snapshot: {
          ...parsed,
          data: {
            libros: validLibros,
            sublibros: validSubs,
            escritos: validEscritos,
            tombstones: validTombs
          }
        }
      };
    } catch {
      return { valid: false, error: 'Error de sintaxis JSON. Verifica el archivo o texto pegado.' };
    }
  }

  computeMerge(current, incomingData) {
    // Mapa de tombstones por clave `${entityType}:${id}` usando epoch ms
    const tombMap = new Map();
    const currentTombMap = new Map();
    current.tombstones.forEach((t) => {
      const key = `${t.entityType}:${t.id}`;
      tombMap.set(key, t);
      currentTombMap.set(key, t);
    });

    const newOrUpdatedTombs = [];
    (incomingData.tombstones || []).forEach((t) => {
      const key = `${t.entityType}:${t.id}`;
      const prev = tombMap.get(key);
      if (!prev || toEpochMs(t.deletedAt) > toEpochMs(prev.deletedAt)) {
        tombMap.set(key, t);
        newOrUpdatedTombs.push(t);
      }
    });

    const isDeleted = (entityType, item) => {
      const tomb = tombMap.get(`${entityType}:${item.id}`);
      if (!tomb) return false;
      const itemMs = toEpochMs(item.updatedAt || item.createdAt);
      return toEpochMs(tomb.deletedAt) >= itemMs;
    };

    const mergeStore = (entityType, currArr, incArr) => {
      const map = new Map();
      const delta = [];
      const removedIds = [];

      currArr.forEach((item) => {
        if (isDeleted(entityType, item)) {
          removedIds.push(item.id);
        } else {
          map.set(item.id, item);
        }
      });

      incArr.forEach((item) => {
        if (isDeleted(entityType, item)) return;
        const existing = map.get(item.id);
        const incMs = toEpochMs(item.updatedAt || item.createdAt);
        const extMs = existing ? toEpochMs(existing.updatedAt || existing.createdAt) : -1;
        if (!existing || incMs > extMs) {
          map.set(item.id, item);
          delta.push(item);
        }
      });

      return { merged: Array.from(map.values()), delta, removedIds };
    };

    const libRes = mergeStore('libros', current.libros, incomingData.libros);
    const subRes = mergeStore('sublibros', current.sublibros, incomingData.sublibros);
    const escRes = mergeStore('escritos', current.escritos, incomingData.escritos);

    // Garantizar integridad referencial tras el merge
    const validLibroMap = new Map(libRes.merged.map((l) => [l.id, l]));

    const subDeltaMap = new Map(subRes.delta.map((s) => [s.id, s]));
    const subRemovedSet = new Set(subRes.removedIds);
    const cleanSubs = [];
    subRes.merged.forEach((s) => {
      const parent = validLibroMap.get(s.libroId);
      if (!parent || !parent.tieneSublibros) {
        subRemovedSet.add(s.id);
        subDeltaMap.delete(s.id);
      } else {
        cleanSubs.push(s);
      }
    });
    const validSubIdSet = new Set(cleanSubs.map((s) => s.id));

    const escDeltaMap = new Map(escRes.delta.map((e) => [e.id, e]));
    const escRemovedSet = new Set(escRes.removedIds);
    const cleanEscritos = [];
    escRes.merged.forEach((e) => {
      if (!validLibroMap.has(e.libroId)) {
        escRemovedSet.add(e.id);
        escDeltaMap.delete(e.id);
        return;
      }
      if (e.sublibroId && !validSubIdSet.has(e.sublibroId)) {
        const fixed = { ...e, sublibroId: null, updatedAt: nowISO() };
        cleanEscritos.push(fixed);
        escDeltaMap.set(fixed.id, fixed);
        return;
      }
      cleanEscritos.push(e);
    });

    const mergedTombstones = Array.from(tombMap.values());
    const hasChanges =
      libRes.delta.length > 0 ||
      libRes.removedIds.length > 0 ||
      subDeltaMap.size > 0 ||
      subRemovedSet.size > 0 ||
      escDeltaMap.size > 0 ||
      escRemovedSet.size > 0 ||
      newOrUpdatedTombs.length > 0;

    return {
      hasChanges,
      nextState: {
        libros: libRes.merged,
        sublibros: cleanSubs,
        escritos: cleanEscritos,
        tombstones: mergedTombstones
      },
      upsertsByStore: {
        libros: libRes.delta,
        sublibros: Array.from(subDeltaMap.values()),
        escritos: Array.from(escDeltaMap.values())
      },
      deletionsByStore: {
        libros: libRes.removedIds,
        sublibros: Array.from(subRemovedSet),
        escritos: Array.from(escRemovedSet)
      },
      tombstonesToAdd: newOrUpdatedTombs
    };
  }
}

export const persistence = new PersistenceEngine();
