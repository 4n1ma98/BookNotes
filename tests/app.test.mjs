import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findNormalizedMatchRanges,
  naturalCompare,
  normalizeBookRecord,
  parsePositiveInt
} from '../src/utils.js';
import { PersistenceEngine } from '../src/persistence.js';

test('parsePositiveInt valida enteros positivos estrictamente', () => {
  assert.equal(parsePositiveInt('1'), 1);
  assert.equal(parsePositiveInt(' 42 '), 42);
  assert.equal(parsePositiveInt('0'), null);
  assert.equal(parsePositiveInt('-5'), null);
  assert.equal(parsePositiveInt('12.5'), null);
  assert.equal(parsePositiveInt('12abc'), null);
  assert.equal(parsePositiveInt(''), null);
});

test('normalizeBookRecord normaliza campos y descarta cantidades inválidas', () => {
  const b = normalizeBookRecord({
    id: 'lib_1',
    nombre: 'Prueba',
    tieneSublibros: 1,
    tipoDivision: 'desconocido',
    inputMode: 'alphanumeric',
    cantidadUnidades: '0',
    referencia: null
  });
  assert.equal(b.tieneSublibros, true);
  assert.equal(b.tipoDivision, 'paginas');
  assert.equal(b.inputMode, 'alphanumeric');
  assert.equal(b.cantidadUnidades, null);
  assert.equal(b.referencia, '');
});

test('naturalCompare mantiene comportamiento original (punto 1.4 excluido)', () => {
  const items = ['10A', '2A', '1A'];
  assert.deepEqual([...items].sort(naturalCompare), ['1A', '2A', '10A']);
});

test('findNormalizedMatchRanges encuentra coincidencias ignorando tildes y mayúsculas', () => {
  const text = 'Reflexión sobre José en la sección 1A';
  const ranges = findNormalizedMatchRanges(text, 'reflexion');
  assert.equal(ranges.length, 1);
  assert.equal(text.slice(ranges[0][0], ranges[0][1]), 'Reflexión');

  const joseRanges = findNormalizedMatchRanges(text, 'jose');
  assert.equal(joseRanges.length, 1);
  assert.equal(text.slice(joseRanges[0][0], joseRanges[0][1]), 'José');

  const decomposed = 'e\u0301xito total';
  const decRanges = findNormalizedMatchRanges(decomposed, 'exito');
  assert.equal(decRanges.length, 1);
  assert.equal(decomposed.slice(decRanges[0][0], decRanges[0][1]), 'e\u0301xito');
});

test('PersistenceEngine.validateSnapshot valida esquema y reporta registros omitidos', () => {
  const engine = new PersistenceEngine();
  const invalid = engine.validateSnapshot('{"app":"Otro"}');
  assert.equal(invalid.valid, false);

  const validWithBadItem = engine.validateSnapshot(
    JSON.stringify({
      app: 'AppParaEscritos',
      schemaVersion: 1,
      data: {
        libros: [
          { id: 'lib_1', nombre: 'Libro OK' },
          { id: '', nombre: 'Sin ID' }
        ],
        sublibros: [],
        escritos: [
          { id: 'esc_1', libroId: 'lib_1', contenido: 'Hola' },
          { id: 'esc_bad', libroId: 'lib_1', contenido: 123 }
        ],
        tombstones: []
      }
    })
  );
  assert.equal(validWithBadItem.valid, true);
  assert.equal(validWithBadItem.skippedCount, 2);
  assert.equal(validWithBadItem.snapshot.data.libros.length, 1);
  assert.equal(validWithBadItem.snapshot.data.escritos.length, 1);
});

test('PersistenceEngine.computeMerge respeta tombstones por epoch ms y limpia huérfanos', () => {
  const engine = new PersistenceEngine();
  const current = {
    libros: [
      { id: 'lib_1', nombre: 'Biblia', tieneSublibros: true, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
      { id: 'lib_2', nombre: 'Edades', tieneSublibros: false, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }
    ],
    sublibros: [
      { id: 'sub_1', libroId: 'lib_1', nombre: 'Juan', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }
    ],
    escritos: [
      { id: 'esc_1', libroId: 'lib_1', sublibroId: 'sub_1', contenido: 'Nota Juan', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
      { id: 'esc_2', libroId: 'lib_2', sublibroId: null, contenido: 'Nota Edades', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }
    ],
    tombstones: []
  };

  const incoming = {
    libros: [
      { id: 'lib_1', nombre: 'Biblia', tieneSublibros: true, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }
    ],
    sublibros: [],
    escritos: [
      { id: 'esc_2', libroId: 'lib_2', sublibroId: null, contenido: 'Nota Edades vieja', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }
    ],
    tombstones: [
      { id: 'sub_1', entityType: 'sublibros', deletedAt: '2026-01-02T00:00:00+00:00' },
      { id: 'lib_2', entityType: 'libros', deletedAt: '2026-01-02T00:00:00Z' }
    ]
  };

  const merged = engine.computeMerge(current, incoming);
  assert.equal(merged.hasChanges, true);
  // lib_2 fue eliminado -> esc_2 debe desaparecer por integridad referencial
  assert.deepEqual(merged.nextState.libros.map((l) => l.id), ['lib_1']);
  assert.deepEqual(merged.nextState.sublibros, []);
  assert.equal(merged.nextState.escritos.length, 1);
  // esc_1 tenía sub_1 (eliminado por tombstone), debe conservarse con sublibroId: null
  assert.equal(merged.nextState.escritos[0].id, 'esc_1');
  assert.equal(merged.nextState.escritos[0].sublibroId, null);
  assert.ok(merged.deletionsByStore.escritos.includes('esc_2'));
  assert.ok(merged.upsertsByStore.escritos.some((e) => e.id === 'esc_1' && e.sublibroId === null));
  assert.equal(merged.tombstonesToAdd.length, 2);
});
