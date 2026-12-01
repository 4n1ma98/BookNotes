import React, { useId } from 'react';
import { Icons } from './Icons.jsx';
import { normalizeText, parsePositiveInt } from '../utils.js';

/**
 * Campos compartidos de creación/edición de libro (usado por RegisterView y EditBookModal).
 */
export function BookFormFields({
  nombre,
  onChangeNombre,
  tieneSublibros,
  onToggleTieneSublibros,
  tipoDivision,
  onChangeTipoDivision,
  inputMode,
  onChangeInputMode,
  cantidadUnidades,
  onChangeCantidadUnidades,
  referencia,
  onChangeReferencia,
  sublibrosList,
  onChangeSublibroField,
  onRemoveSublibro,
  newSubName,
  onChangeNewSubName,
  newSubCount,
  onChangeNewSubCount,
  onAddSublibro,
  onValidationError,
  showInputModeHelp = false
}) {
  const baseId = useId();
  const nombreId = `${baseId}-nombre`;
  const cantidadId = `${baseId}-cantidad`;
  const refId = `${baseId}-ref`;
  const newSubNameId = `${baseId}-new-sub-name`;
  const newSubCountId = `${baseId}-new-sub-count`;

  const handleTryAddSub = () => {
    const clean = newSubName.trim();
    if (!clean) {
      if (onValidationError) onValidationError('Escribe el nombre del sublibro antes de añadir.');
      return;
    }
    if (sublibrosList.some((s) => normalizeText(s.nombre.trim()) === normalizeText(clean))) {
      if (onValidationError) onValidationError(`Ya existe un sublibro llamado "${clean}".`);
      return;
    }
    const countTrim = newSubCount.trim();
    if (countTrim !== '' && parsePositiveInt(countTrim) === null) {
      if (onValidationError) {
        onValidationError(
          `La cantidad de ${tipoDivision === 'capitulos' ? 'capítulos' : 'páginas'} del sublibro debe ser un entero mayor a 0.`
        );
      }
      return;
    }
    if (onValidationError) onValidationError('');
    onAddSublibro(clean, countTrim);
  };

  return (
    <>
      <div>
        <label
          htmlFor={nombreId}
          className="block text-xs font-medium mb-1.5"
          style={{ color: 'var(--text-secondary)' }}
        >
          Nombre del libro *
        </label>
        <input
          id={nombreId}
          type="text"
          value={nombre}
          onChange={(e) => onChangeNombre(e.target.value)}
          placeholder="Ej. Citas, Edades, Sellos, Biblia..."
          className="input-field w-full rounded-xl px-3.5 text-sm"
        />
      </div>

      {/* ¿Tiene sublibros? */}
      <div
        className="flex items-center justify-between gap-3 p-3.5 rounded-xl"
        style={{ backgroundColor: 'var(--bg-subtle)' }}
      >
        <div>
          <div className="text-sm font-medium">¿Tiene sublibros?</div>
          <div className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            {tieneSublibros
              ? 'Sí, libro compuesto (ej. Biblia)'
              : 'Para obras como la Biblia (en Inicio solo aparecerá el libro principal).'}
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={tieneSublibros}
          aria-label="¿Tiene sublibros?"
          onClick={onToggleTieneSublibros}
          className="w-12 h-7 rounded-full p-1 transition-colors shrink-0 cursor-pointer flex items-center"
          style={{
            backgroundColor: tieneSublibros ? 'var(--accent)' : 'var(--border)',
            justifyContent: tieneSublibros ? 'flex-end' : 'flex-start'
          }}
        >
          <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
        </button>
      </div>

      {/* Organización */}
      <div>
        <span className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
          Organización
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChangeTipoDivision('paginas')}
            className="min-h-[44px] rounded-xl text-sm font-medium border transition cursor-pointer"
            style={{
              backgroundColor: tipoDivision === 'paginas' ? 'var(--accent-soft)' : 'var(--bg-surface)',
              borderColor: tipoDivision === 'paginas' ? 'var(--accent)' : 'var(--border)',
              color: tipoDivision === 'paginas' ? 'var(--accent)' : 'var(--text-primary)'
            }}
          >
            Por páginas
          </button>
          <button
            type="button"
            onClick={() => onChangeTipoDivision('capitulos')}
            className="min-h-[44px] rounded-xl text-sm font-medium border transition cursor-pointer"
            style={{
              backgroundColor: tipoDivision === 'capitulos' ? 'var(--accent-soft)' : 'var(--bg-surface)',
              borderColor: tipoDivision === 'capitulos' ? 'var(--accent)' : 'var(--border)',
              color: tipoDivision === 'capitulos' ? 'var(--accent)' : 'var(--text-primary)'
            }}
          >
            Por capítulos
          </button>
        </div>
      </div>

      {/* Modo de entrada */}
      <div>
        <span className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
          Modo de entrada de {tipoDivision === 'capitulos' ? 'capítulos' : 'páginas'}
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChangeInputMode('dropdown')}
            className="min-h-[44px] px-2 rounded-xl text-xs sm:text-sm font-medium border transition cursor-pointer"
            style={{
              backgroundColor: inputMode === 'dropdown' ? 'var(--accent-soft)' : 'var(--bg-surface)',
              borderColor: inputMode === 'dropdown' ? 'var(--accent)' : 'var(--border)',
              color: inputMode === 'dropdown' ? 'var(--accent)' : 'var(--text-primary)'
            }}
          >
            Lista desplegable
          </button>
          <button
            type="button"
            onClick={() => onChangeInputMode('alphanumeric')}
            className="min-h-[44px] px-2 rounded-xl text-xs sm:text-sm font-medium border transition cursor-pointer"
            style={{
              backgroundColor: inputMode === 'alphanumeric' ? 'var(--accent-soft)' : 'var(--bg-surface)',
              borderColor: inputMode === 'alphanumeric' ? 'var(--accent)' : 'var(--border)',
              color: inputMode === 'alphanumeric' ? 'var(--accent)' : 'var(--text-primary)'
            }}
          >
            Campo alfanumérico
          </button>
        </div>
        {showInputModeHelp && (
          <p className="text-xs mt-1.5" style={{ color: 'var(--text-secondary)' }}>
            {inputMode === 'dropdown'
              ? `Selector numérico del 1 al total de ${tipoDivision === 'capitulos' ? 'capítulos' : 'páginas'}.`
              : 'Escritura libre para páginas o capítulos como 1A, 10B, 171.'}
          </p>
        )}
      </div>

      {!tieneSublibros && inputMode === 'dropdown' && (
        <div>
          <label
            htmlFor={cantidadId}
            className="block text-xs font-medium mb-1.5"
            style={{ color: 'var(--text-secondary)' }}
          >
            Cantidad de {tipoDivision === 'capitulos' ? 'capítulos' : 'páginas'} *
          </label>
          <input
            id={cantidadId}
            type="number"
            min="1"
            step="1"
            inputMode="numeric"
            value={cantidadUnidades}
            onChange={(e) => onChangeCantidadUnidades(e.target.value)}
            placeholder={tipoDivision === 'capitulos' ? 'Ej. 24' : 'Ej. 300'}
            className="input-field w-full rounded-xl px-3.5 text-sm"
          />
        </div>
      )}

      {inputMode === 'alphanumeric' && (
        <div>
          <label
            htmlFor={refId}
            className="block text-xs font-medium mb-1.5"
            style={{ color: 'var(--text-secondary)' }}
          >
            Referencia alfanumérica (opcional)
          </label>
          <input
            id={refId}
            type="text"
            value={referencia}
            onChange={(e) => onChangeReferencia(e.target.value)}
            placeholder="Ej. 1–171, 1A–13A, 1B–10B"
            className="input-field w-full rounded-xl px-3.5 text-sm"
          />
        </div>
      )}

      {/* Gestión de sublibros */}
      {tieneSublibros && (
        <div
          className="p-3.5 rounded-xl space-y-3 border"
          style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border)' }}
        >
          <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>
            Sublibros ({sublibrosList.length})
          </div>

          {sublibrosList.length > 0 && (
            <div className="space-y-2 max-h-48 overflow-y-auto pr-0.5">
              {sublibrosList.map((sub, idx) => (
                <div key={sub.id} className="flex items-center gap-2">
                  <span className="text-xs w-5 text-right shrink-0" style={{ color: 'var(--text-secondary)' }}>
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    aria-label={`Nombre del sublibro ${idx + 1}`}
                    value={sub.nombre}
                    onChange={(e) => onChangeSublibroField(sub.id, 'nombre', e.target.value)}
                    placeholder="Nombre"
                    className="input-field flex-1 min-w-0 rounded-xl px-3 text-xs sm:text-sm"
                  />
                  <input
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    aria-label={`Cantidad para sublibro ${sub.nombre || idx + 1}`}
                    value={sub.cantidadUnidades}
                    onChange={(e) => onChangeSublibroField(sub.id, 'cantidadUnidades', e.target.value)}
                    placeholder={tipoDivision === 'capitulos' ? 'Caps' : 'Págs'}
                    className="input-field w-20 rounded-xl px-2.5 text-xs sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => onRemoveSublibro(sub)}
                    aria-label={`Quitar ${sub.nombre || 'sublibro'}`}
                    className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center shrink-0 cursor-pointer"
                    style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                  >
                    <Icons.Trash className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="pt-2 border-t flex flex-col sm:flex-row gap-2" style={{ borderColor: 'var(--border)' }}>
            <input
              id={newSubNameId}
              type="text"
              aria-label="Nombre de nuevo sublibro"
              value={newSubName}
              onChange={(e) => onChangeNewSubName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleTryAddSub();
                }
              }}
              placeholder="Añadir sublibro (ej. Génesis)..."
              className="input-field flex-1 rounded-xl px-3 text-xs sm:text-sm"
            />
            <div className="flex gap-2">
              <input
                id={newSubCountId}
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                aria-label="Cantidad opcional para nuevo sublibro"
                value={newSubCount}
                onChange={(e) => onChangeNewSubCount(e.target.value)}
                placeholder={tipoDivision === 'capitulos' ? 'Caps (opc.)' : 'Págs (opc.)'}
                className="input-field w-24 rounded-xl px-3 text-xs sm:text-sm"
              />
              <button
                type="button"
                onClick={handleTryAddSub}
                className="px-3.5 min-h-[44px] rounded-xl text-xs font-semibold shrink-0 cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--text-on-accent)' }}
              >
                Añadir
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
