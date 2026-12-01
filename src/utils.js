/**
 * Utilidades de dominio, normalización, validación y portapapeles.
 */

export const generateId = (prefix = 'id') => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
};

export const nowISO = () => new Date().toISOString();

export const toEpochMs = (iso) => {
  if (!iso || typeof iso !== 'string') return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
};

export const normalizeText = (str = '') =>
  String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

// Normalización para páginas/capítulos alfanuméricos: ignora espacios y mayúsculas (" 10b " -> "10b")
export const normalizeUnitKey = (val) => String(val ?? '').replace(/\s+/g, '').toLowerCase();

// Orden natural para páginas (mantenido sin cambios según requerimiento)
export const naturalCompare = (a, b) =>
  String(a ?? '').localeCompare(String(b ?? ''), 'es', {
    numeric: true,
    sensitivity: 'base'
  });

// Valida estrictamente un entero positivo >= 1 (rechaza decimales, signos o sufijos no numéricos)
export const parsePositiveInt = (val) => {
  const trimmed = String(val ?? '').trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num < 1) return null;
  return num;
};

// Normaliza un libro para garantizar propiedades consistentes
export const normalizeBookRecord = (book) => {
  if (!book) return book;
  const tipoDivision = book.tipoDivision === 'capitulos' ? 'capitulos' : 'paginas';
  const inputMode = book.inputMode === 'alphanumeric' ? 'alphanumeric' : 'dropdown';
  const parsedCount =
    book.cantidadUnidades != null ? parsePositiveInt(book.cantidadUnidades) : null;
  return {
    ...book,
    tipoDivision,
    inputMode,
    tieneSublibros: Boolean(book.tieneSublibros),
    cantidadUnidades: parsedCount,
    referencia: typeof book.referencia === 'string' ? book.referencia : ''
  };
};

// Encuentra rangos [start, end] en el texto original ignorando tildes y mayúsculas
export const findNormalizedMatchRanges = (text, query) => {
  const normQuery = normalizeText(String(query ?? '').trim());
  if (!normQuery || !text) return [];

  const str = String(text);
  let normStr = '';
  const charSpans = [];

  for (let i = 0; i < str.length; ) {
    const cp = str.codePointAt(i);
    const cpLen = cp > 0xffff ? 2 : 1;
    const rawChar = str.slice(i, i + cpLen);
    const stripped = rawChar
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    if (stripped.length === 0) {
      if (charSpans.length > 0) {
        charSpans[charSpans.length - 1].end = i + cpLen;
      }
    } else {
      for (let j = 0; j < stripped.length; j += 1) {
        normStr += stripped[j];
        charSpans.push({ start: i, end: i + cpLen });
      }
    }
    i += cpLen;
  }

  const ranges = [];
  let searchFrom = 0;
  while (searchFrom <= normStr.length - normQuery.length) {
    const idx = normStr.indexOf(normQuery, searchFrom);
    if (idx === -1) break;
    const start = charSpans[idx].start;
    const end = charSpans[idx + normQuery.length - 1].end;
    ranges.push([start, end]);
    searchFrom = idx + normQuery.length;
  }
  return ranges;
};

// Copiado seguro al portapapeles: Clipboard API moderno con fallback a execCommand
export const copyTextSafe = async (text) => {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Continuar al fallback clásico (p. ej. iFrames o file:// restringido)
    }
  }

  if (typeof document === 'undefined') return false;
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  ta.style.top = '0';
  document.body.appendChild(ta);
  try {
    ta.focus({ preventScroll: true });
  } catch {
    ta.focus();
  }
  ta.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  document.body.removeChild(ta);
  return copied;
};
