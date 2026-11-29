// Small source-map-v3 reader for CDP CPU profiles. No dependency is added to the
// production build path; this module is imported only by the diagnostics CLI.
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function readVLQ(text, state) {
  let value = 0, shift = 0, continuation;
  do {
    if (state.i >= text.length) throw new Error('truncated source-map VLQ');
    const digit = DIGITS.indexOf(text[state.i++]);
    if (digit < 0) throw new Error('invalid source-map VLQ');
    continuation = digit & 32;
    value += (digit & 31) << shift;
    shift += 5;
  } while (continuation);
  const negative = value & 1;
  value >>>= 1;
  return negative ? -value : value;
}

export function createSourceMapIndex(map) {
  if (!map || map.version !== 3 || !Array.isArray(map.sources) || typeof map.mappings !== 'string') return null;
  const lines = [];
  let source = 0, originalLine = 0, originalColumn = 0, name = 0;
  for (const encodedLine of map.mappings.split(';')) {
    let generatedColumn = 0;
    const segments = [];
    for (const encoded of encodedLine.split(',')) {
      if (!encoded) continue;
      const state = { i: 0 }, values = [];
      while (state.i < encoded.length) values.push(readVLQ(encoded, state));
      generatedColumn += values[0] || 0;
      if (values.length >= 4) {
        source += values[1]; originalLine += values[2]; originalColumn += values[3];
        if (values.length >= 5) name += values[4];
        segments.push({ generatedColumn, sourceIndex: source, originalLine, originalColumn, nameIndex: name });
      } else segments.push({ generatedColumn, sourceIndex: -1, originalLine: -1, originalColumn: -1, nameIndex: -1 });
    }
    lines.push(segments);
  }
  const sources = map.sources.map(s => map.sourceRoot ? `${map.sourceRoot.replace(/\/$/, '')}/${s}` : s);
  return {
    lookup(line, column = 0) {
      const segments = lines[line];
      if (!segments?.length) return null;
      let lo = 0, hi = segments.length - 1, best = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (segments[mid].generatedColumn <= column) { best = mid; lo = mid + 1; } else hi = mid - 1;
      }
      if (best < 0) return null;
      const s = segments[best];
      if (s.sourceIndex < 0) return null;
      return { file: sources[s.sourceIndex] || null, line: s.originalLine, column: s.originalColumn, name: s.nameIndex >= 0 ? map.names?.[s.nameIndex] || null : null };
    },
  };
}

export function mapCallFrame(frame, indexes) {
  if (!frame || !indexes?.length) return frame;
  const raw = String(frame.url || '').split(/[?#]/, 1)[0];
  const base = raw.slice(raw.lastIndexOf('/') + 1);
  const index = indexes.find(x => x.script === base || x.script === raw || ((x.script === 'app' || x.script === 'app.js') && /^app\.[^/]+\.js$/.test(base)));
  const mapped = index?.map.lookup(frame.lineNumber || 0, frame.columnNumber || 0);
  return mapped ? { ...frame, generated: { url: frame.url, lineNumber: frame.lineNumber, columnNumber: frame.columnNumber }, url: mapped.file, lineNumber: mapped.line, columnNumber: mapped.column, sourceName: mapped.name } : frame;
}
