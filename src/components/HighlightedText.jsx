import React, { useMemo } from 'react';
import { findNormalizedMatchRanges } from '../utils.js';

/**
 * Resalta coincidencias ignorando mayúsculas y tildes sobre el texto original.
 */
export function HighlightedText({ text, query }) {
  const segments = useMemo(() => {
    if (!text) return [];
    const ranges = findNormalizedMatchRanges(text, query);
    if (ranges.length === 0) return [{ text, match: false }];

    const out = [];
    let cursor = 0;
    ranges.forEach(([start, end]) => {
      if (start > cursor) {
        out.push({ text: text.slice(cursor, start), match: false });
      }
      out.push({ text: text.slice(start, end), match: true });
      cursor = end;
    });
    if (cursor < text.length) {
      out.push({ text: text.slice(cursor), match: false });
    }
    return out;
  }, [text, query]);

  return (
    <span>
      {segments.map((seg, idx) =>
        seg.match ? (
          <mark
            key={idx}
            className="rounded px-0.5 font-medium"
            style={{ backgroundColor: 'var(--highlight-bg)', color: 'var(--text-primary)' }}
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        )
      )}
    </span>
  );
}
