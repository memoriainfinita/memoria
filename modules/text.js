// Bytes <-> texto sin pérdidas: conserva codificación, BOM y saltos de línea del archivo.
// El editor trabaja siempre con «\n», que es lo que devuelve un <textarea>.

const toLF = (s) => s.replace(/\r\n?/g, '\n');

let _latin = null;
function latinMap() {
  if (!_latin) {
    const chars = new TextDecoder('windows-1252').decode(Uint8Array.from({ length: 256 }, (_, i) => i));
    _latin = new Map([...chars].map((c, i) => [c, i]));
  }
  return _latin;
}

function tryDecode(bytes, encoding) {
  try { return new TextDecoder(encoding, { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { return null; }
}

// Lo que no es UTF válido se lee como windows-1252, donde cada byte tiene su carácter y se puede deshacer
export function decode(buffer) {
  const b = new Uint8Array(buffer);
  const starts = (...sig) => sig.every((v, i) => b[i] === v);
  const [encoding, skip] =
    starts(0xef, 0xbb, 0xbf) ? ['utf-8', 3] :
    starts(0xff, 0xfe)       ? ['utf-16le', 2] :
    starts(0xfe, 0xff)       ? ['utf-16be', 2] : ['utf-8', 0];
  const raw = tryDecode(b.subarray(skip), encoding);
  if (raw !== null) return { text: toLF(raw), raw, encoding, bom: skip > 0 };
  const latin = new TextDecoder('windows-1252').decode(b);
  return { text: toLF(latin), raw: latin, encoding: 'windows-1252', bom: false };
}

// null si el texto tiene caracteres que esa codificación no puede guardar
export function encode(text, { encoding, bom, raw }) {
  const full = restoreEol(text, raw);
  if (encoding === 'windows-1252') {
    const map = latinMap();
    const out = [];
    for (const c of full) {
      if (!map.has(c)) return null;
      out.push(map.get(c));
    }
    return Uint8Array.from(out);
  }
  if (encoding.startsWith('utf-16')) {
    const s = (bom ? '\ufeff' : '') + full;
    const view = new DataView(new ArrayBuffer(s.length * 2));
    for (let i = 0; i < s.length; i++) view.setUint16(i * 2, s.charCodeAt(i), encoding === 'utf-16le');
    return new Uint8Array(view.buffer);
  }
  return new TextEncoder().encode((bom ? '\ufeff' : '') + full);
}

export function eolOf(raw) {
  const crlf = (raw.match(/\r\n/g) || []).length;
  const lf = (raw.match(/\n/g) || []).length - crlf;
  const cr = (raw.match(/\r/g) || []).length - crlf;
  if (crlf >= lf && crlf >= cr && crlf > 0) return '\r\n';
  return cr > lf ? '\r' : '\n';
}

// Las líneas que no se han tocado conservan su salto; las nuevas usan el más frecuente
export function restoreEol(text, raw) {
  if (!raw.includes('\r')) return text;
  if (text === toLF(raw)) return raw;
  const before = toLF(raw).split('\n');
  const eols = raw.match(/\r\n|\n|\r/g) || [];
  const main = eolOf(raw);
  const after = text.split('\n');
  const max = Math.min(before.length, after.length);
  let head = 0;
  while (head < max && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < max - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  const shift = before.length - after.length;
  return after.map((line, i) => {
    if (i === after.length - 1) return line;
    if (i < head) return line + (eols[i] ?? main);
    if (i >= after.length - tail) return line + (eols[i + shift] ?? main);
    return line + main;
  }).join('');
}
