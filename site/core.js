/**
 * TabLinkPDF — Zero-Upload Browser & Node.js Core Engine (Zero Dependencies)
 * Real binary PDF 1.4-1.7 parser (XRef tables, XRef streams, ObjStm, FlateDecode inflate),
 * lossless multi-PDF merger, CropBox + /Rotate normalizer, GoodNotes 6 /Dest hyperlink &
 * /Outlines writer, Broken-Link Auditor, and offline WebCrypto Ed25519 license verification.
 */

export const LICENSE_PUBLIC_KEY_HEX =
  "4f93eb70ab05efde49d4c7161d078293472475284834ce2dcd35e6b739542eca";

export const FREE_LIMITS = Object.freeze({
  maxPages: 15,
  maxTabs: 4,
});

export const MIN_TOUCH_TARGET_PT = 36;

export const MONTH_LABELS = Object.freeze([
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
]);

export const MONTH_NAMES = Object.freeze([
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]);

// ============================================================================
// 1. Pure-JS RFC 1950/1951 Inflate (FlateDecode) + PNG Predictor Unfilter
// ============================================================================

const LENGTH_BASE = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31,
  35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258,
];
const LENGTH_EXTRA = [
  0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2,
  3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0,
];
const DIST_BASE = [
  1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193,
  257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577,
];
const DIST_EXTRA = [
  0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6,
  7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13,
];
const CL_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

function buildHuffmanTable(lengths) {
  let maxBits = 0;
  for (let i = 0; i < lengths.length; i++) {
    if (lengths[i] > maxBits) maxBits = lengths[i];
  }
  if (maxBits === 0) {
    return { maxBits: 1, counts: new Int32Array(2), symbols: new Int32Array(1) };
  }
  const counts = new Int32Array(maxBits + 1);
  for (let i = 0; i < lengths.length; i++) {
    if (lengths[i] > 0) counts[lengths[i]]++;
  }
  const offsets = new Int32Array(maxBits + 1);
  let sum = 0;
  for (let b = 1; b <= maxBits; b++) {
    offsets[b] = sum;
    sum += counts[b];
  }
  const symbols = new Int32Array(sum);
  for (let i = 0; i < lengths.length; i++) {
    const len = lengths[i];
    if (len > 0) {
      symbols[offsets[len]++] = i;
    }
  }
  return { maxBits, counts, symbols };
}

let FIXED_LIT_TABLE = null;
let FIXED_DIST_TABLE = null;

function getFixedTables() {
  if (!FIXED_LIT_TABLE) {
    const litLengths = new Uint8Array(288);
    for (let i = 0; i <= 143; i++) litLengths[i] = 8;
    for (let i = 144; i <= 255; i++) litLengths[i] = 9;
    for (let i = 256; i <= 279; i++) litLengths[i] = 7;
    for (let i = 280; i <= 287; i++) litLengths[i] = 8;
    FIXED_LIT_TABLE = buildHuffmanTable(litLengths);

    const distLengths = new Uint8Array(32);
    distLengths.fill(5);
    FIXED_DIST_TABLE = buildHuffmanTable(distLengths);
  }
  return { lit: FIXED_LIT_TABLE, dist: FIXED_DIST_TABLE };
}

export function inflateRaw(src, startOffset = 0) {
  let bytePos = startOffset;
  let bitBuf = 0;
  let bitCount = 0;

  function readBits(n) {
    while (bitCount < n) {
      if (bytePos >= src.length) {
        throw new Error("Unexpected end of deflate stream");
      }
      bitBuf |= src[bytePos++] << bitCount;
      bitCount += 8;
    }
    const val = bitBuf & ((1 << n) - 1);
    bitBuf >>>= n;
    bitCount -= n;
    return val;
  }

  function decodeSymbol(table) {
    let code = 0;
    let first = 0;
    let index = 0;
    for (let len = 1; len <= table.maxBits; len++) {
      code |= readBits(1);
      const count = table.counts[len];
      if (code - count < first) {
        return table.symbols[index + (code - first)];
      }
      index += count;
      first += count;
      first <<= 1;
      code <<= 1;
    }
    throw new Error("Invalid Huffman code in deflate stream");
  }

  let out = new Uint8Array(Math.max(256, src.length * 3));
  let outLen = 0;

  function ensureCap(extra) {
    if (outLen + extra <= out.length) return;
    let newSize = out.length * 2;
    while (newSize < outLen + extra) newSize *= 2;
    const next = new Uint8Array(newSize);
    next.set(out.subarray(0, outLen));
    out = next;
  }

  let isFinal = 0;
  while (!isFinal) {
    isFinal = readBits(1);
    const btype = readBits(2);
    if (btype === 0) {
      // Stored block: align to byte boundary
      bitBuf = 0;
      bitCount = 0;
      if (bytePos + 4 > src.length) throw new Error("Truncated stored deflate block");
      const len = src[bytePos] | (src[bytePos + 1] << 8);
      bytePos += 4; // skip len and nlen
      ensureCap(len);
      out.set(src.subarray(bytePos, bytePos + len), outLen);
      outLen += len;
      bytePos += len;
    } else if (btype === 1 || btype === 2) {
      let litTable;
      let distTable;
      if (btype === 1) {
        const fixed = getFixedTables();
        litTable = fixed.lit;
        distTable = fixed.dist;
      } else {
        const hlit = readBits(5) + 257;
        const hdist = readBits(5) + 1;
        const hclen = readBits(4) + 4;
        const clLengths = new Uint8Array(19);
        for (let i = 0; i < hclen; i++) {
          clLengths[CL_ORDER[i]] = readBits(3);
        }
        const clTable = buildHuffmanTable(clLengths);
        const total = hlit + hdist;
        const allLengths = new Uint8Array(total);
        let idx = 0;
        while (idx < total) {
          const sym = decodeSymbol(clTable);
          if (sym < 16) {
            allLengths[idx++] = sym;
          } else if (sym === 16) {
            const repeat = readBits(2) + 3;
            const prev = idx > 0 ? allLengths[idx - 1] : 0;
            for (let r = 0; r < repeat && idx < total; r++) allLengths[idx++] = prev;
          } else if (sym === 17) {
            const repeat = readBits(3) + 3;
            for (let r = 0; r < repeat && idx < total; r++) allLengths[idx++] = 0;
          } else if (sym === 18) {
            const repeat = readBits(7) + 11;
            for (let r = 0; r < repeat && idx < total; r++) allLengths[idx++] = 0;
          }
        }
        litTable = buildHuffmanTable(allLengths.subarray(0, hlit));
        distTable = buildHuffmanTable(allLengths.subarray(hlit, total));
      }

      while (true) {
        const sym = decodeSymbol(litTable);
        if (sym < 256) {
          ensureCap(1);
          out[outLen++] = sym;
        } else if (sym === 256) {
          break;
        } else {
          const lenIdx = sym - 257;
          if (lenIdx < 0 || lenIdx >= LENGTH_BASE.length) {
            throw new Error(`Invalid deflate length symbol: ${sym}`);
          }
          const length = LENGTH_BASE[lenIdx] + readBits(LENGTH_EXTRA[lenIdx]);
          const distSym = decodeSymbol(distTable);
          if (distSym < 0 || distSym >= DIST_BASE.length) {
            throw new Error(`Invalid deflate distance symbol: ${distSym}`);
          }
          const distance = DIST_BASE[distSym] + readBits(DIST_EXTRA[distSym]);
          ensureCap(length);
          for (let i = 0; i < length; i++) {
            out[outLen] = out[outLen - distance];
            outLen++;
          }
        }
      }
    } else {
      throw new Error("Reserved deflate block type 3");
    }
  }
  return out.subarray(0, outLen);
}

export function inflateZlib(src) {
  if (!src || src.length < 2) return new Uint8Array(0);
  const cmf = src[0];
  const flg = src[1];
  const isZlibHeader = (cmf & 0x0f) === 8 && (((cmf << 8) | flg) % 31 === 0);
  if (isZlibHeader) {
    let offset = 2;
    if (flg & 0x20) offset += 4; // preset dictionary
    return inflateRaw(src, offset);
  }
  return inflateRaw(src, 0);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function unfilterPredictor(data, predictor, columns, colors = 1, bpc = 8) {
  if (!predictor || predictor <= 1) return data;
  const bytesPerPixel = Math.max(1, Math.ceil((colors * bpc) / 8));
  const rowBytes = Math.ceil((columns * colors * bpc) / 8);

  if (predictor === 2) {
    // TIFF Predictor 2 (horizontal differencing)
    const out = new Uint8Array(data.length);
    const rows = Math.floor(data.length / rowBytes);
    for (let r = 0; r < rows; r++) {
      const base = r * rowBytes;
      for (let i = 0; i < rowBytes; i++) {
        const left = i >= bytesPerPixel ? out[base + i - bytesPerPixel] : 0;
        out[base + i] = (data[base + i] + left) & 0xff;
      }
    }
    return out;
  }

  if (predictor >= 10 && predictor <= 15) {
    // PNG row filters (1 filter byte + rowBytes per scanline)
    const stride = rowBytes + 1;
    const rows = Math.floor(data.length / stride);
    const out = new Uint8Array(rows * rowBytes);
    for (let r = 0; r < rows; r++) {
      const srcBase = r * stride;
      const dstBase = r * rowBytes;
      const filterType = data[srcBase];
      for (let i = 0; i < rowBytes; i++) {
        const raw = data[srcBase + 1 + i];
        const left = i >= bytesPerPixel ? out[dstBase + i - bytesPerPixel] : 0;
        const up = r > 0 ? out[dstBase - rowBytes + i] : 0;
        const upLeft = r > 0 && i >= bytesPerPixel ? out[dstBase - rowBytes + i - bytesPerPixel] : 0;
        let val = raw;
        if (filterType === 1) val = (raw + left) & 0xff;
        else if (filterType === 2) val = (raw + up) & 0xff;
        else if (filterType === 3) val = (raw + ((left + up) >> 1)) & 0xff;
        else if (filterType === 4) val = (raw + paethPredictor(left, up, upLeft)) & 0xff;
        out[dstBase + i] = val;
      }
    }
    return out;
  }
  return data;
}

// ============================================================================
// 2. Binary PDF Byte Helpers & Low-Level PDF Syntax Parser
// ============================================================================

function bytesToLatin1(bytes, start = 0, end = bytes.length) {
  const slice = bytes.subarray(start, end);
  let result = "";
  const chunk = 8192;
  for (let i = 0; i < slice.length; i += chunk) {
    result += String.fromCharCode(...slice.subarray(i, i + chunk));
  }
  return result;
}

function latin1ToBytes(str) {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

function isWhitespace(b) {
  return b === 0x00 || b === 0x09 || b === 0x0a || b === 0x0c || b === 0x0d || b === 0x20;
}

function isDelimiter(b) {
  return (
    b === 0x28 || b === 0x29 || // ( )
    b === 0x3c || b === 0x3e || // < >
    b === 0x5b || b === 0x5d || // [ ]
    b === 0x7b || b === 0x7d || // { }
    b === 0x2f || b === 0x25    // / %
  );
}

function isDigit(b) {
  return b >= 0x30 && b <= 0x39;
}

function indexOfAscii(bytes, pattern, fromIndex = 0) {
  const pat = latin1ToBytes(pattern);
  const limit = bytes.length - pat.length;
  outer: for (let i = Math.max(0, fromIndex); i <= limit; i++) {
    for (let j = 0; j < pat.length; j++) {
      if (bytes[i + j] !== pat[j]) continue outer;
    }
    return i;
  }
  return -1;
}

function lastIndexOfAscii(bytes, pattern, fromIndex = bytes.length - 1) {
  const pat = latin1ToBytes(pattern);
  const start = Math.min(fromIndex, bytes.length - pat.length);
  outer: for (let i = start; i >= 0; i--) {
    for (let j = 0; j < pat.length; j++) {
      if (bytes[i + j] !== pat[j]) continue outer;
    }
    return i;
  }
  return -1;
}

class PdfReader {
  constructor(bytes, pos = 0) {
    this.bytes = bytes;
    this.pos = pos;
    this.len = bytes.length;
  }

  skipWS() {
    const b = this.bytes;
    while (this.pos < this.len) {
      const ch = b[this.pos];
      if (isWhitespace(ch)) {
        this.pos++;
      } else if (ch === 0x25) {
        // % comment until EOL
        while (this.pos < this.len && b[this.pos] !== 0x0a && b[this.pos] !== 0x0d) {
          this.pos++;
        }
      } else {
        break;
      }
    }
  }

  readTokenWord() {
    this.skipWS();
    const start = this.pos;
    const b = this.bytes;
    while (this.pos < this.len && !isWhitespace(b[this.pos]) && !isDelimiter(b[this.pos])) {
      this.pos++;
    }
    return bytesToLatin1(b, start, this.pos);
  }

  readName() {
    this.pos++; // skip '/'
    const b = this.bytes;
    let out = "";
    while (this.pos < this.len && !isWhitespace(b[this.pos]) && !isDelimiter(b[this.pos])) {
      if (b[this.pos] === 0x23 && this.pos + 2 < this.len) {
        const hex = bytesToLatin1(b, this.pos + 1, this.pos + 3);
        const code = parseInt(hex, 16);
        if (!Number.isNaN(code)) {
          out += String.fromCharCode(code);
          this.pos += 3;
          continue;
        }
      }
      out += String.fromCharCode(b[this.pos++]);
    }
    return { type: "name", value: out };
  }

  readLiteralString() {
    this.pos++; // skip '('
    const b = this.bytes;
    const chars = [];
    let depth = 1;
    while (this.pos < this.len && depth > 0) {
      const ch = b[this.pos++];
      if (ch === 0x5c) {
        // backslash escape
        if (this.pos >= this.len) break;
        const next = b[this.pos++];
        if (next === 0x6e) chars.push(0x0a);
        else if (next === 0x72) chars.push(0x0d);
        else if (next === 0x74) chars.push(0x09);
        else if (next === 0x62) chars.push(0x08);
        else if (next === 0x66) chars.push(0x0c);
        else if (next === 0x0d) {
          if (this.pos < this.len && b[this.pos] === 0x0a) this.pos++;
        } else if (next === 0x0a) {
          // line continuation
        } else if (next >= 0x30 && next <= 0x37) {
          let oct = String.fromCharCode(next);
          for (let k = 0; k < 2 && this.pos < this.len && b[this.pos] >= 0x30 && b[this.pos] <= 0x37; k++) {
            oct += String.fromCharCode(b[this.pos++]);
          }
          chars.push(parseInt(oct, 8) & 0xff);
        } else {
          chars.push(next);
        }
      } else if (ch === 0x28) {
        depth++;
        chars.push(ch);
      } else if (ch === 0x29) {
        depth--;
        if (depth > 0) chars.push(ch);
      } else {
        chars.push(ch);
      }
    }
    const raw = new Uint8Array(chars);
    return { type: "string", value: bytesToLatin1(raw), bytes: raw };
  }

  readHexString() {
    this.pos++; // skip '<'
    const b = this.bytes;
    let hex = "";
    while (this.pos < this.len && b[this.pos] !== 0x3e) {
      const ch = b[this.pos++];
      if (!isWhitespace(ch)) hex += String.fromCharCode(ch);
    }
    if (this.pos < this.len && b[this.pos] === 0x3e) this.pos++;
    if (hex.length % 2 === 1) hex += "0";
    const raw = new Uint8Array(hex.length / 2);
    for (let i = 0; i < raw.length; i++) {
      raw[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16) || 0;
    }
    return { type: "string", value: bytesToLatin1(raw), bytes: raw, isHex: true };
  }

  readArray() {
    this.pos++; // skip '['
    const items = [];
    while (this.pos < this.len) {
      this.skipWS();
      if (this.pos >= this.len) break;
      if (this.bytes[this.pos] === 0x5d) {
        this.pos++;
        break;
      }
      const val = this.readValue();
      if (val === undefined) break;
      items.push(val);
    }
    return { type: "array", items };
  }

  readDict() {
    this.pos += 2; // skip '<<'
    const entries = new Map();
    while (this.pos < this.len) {
      this.skipWS();
      if (this.pos + 1 < this.len && this.bytes[this.pos] === 0x3e && this.bytes[this.pos + 1] === 0x3e) {
        this.pos += 2;
        break;
      }
      if (this.bytes[this.pos] !== 0x2f) {
        // Recover gracefully from malformed dict token
        this.pos++;
        continue;
      }
      const key = this.readName().value;
      const val = this.readValue();
      entries.set(key, val);
    }
    return { type: "dict", entries };
  }

  readValue() {
    this.skipWS();
    if (this.pos >= this.len) return undefined;
    const b = this.bytes;
    const ch = b[this.pos];

    if (ch === 0x2f) return this.readName();
    if (ch === 0x28) return this.readLiteralString();
    if (ch === 0x5b) return this.readArray();
    if (ch === 0x3c) {
      if (this.pos + 1 < this.len && b[this.pos + 1] === 0x3c) {
        return this.readDict();
      }
      return this.readHexString();
    }

    const start = this.pos;
    const word = this.readTokenWord();
    if (!word) return undefined;
    if (word === "true") return true;
    if (word === "false") return false;
    if (word === "null") return null;

    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) {
      const num = Number(word);
      // Lookahead for indirect reference: INT INT R
      if (Number.isInteger(num) && num >= 0 && !word.includes(".") && !word.startsWith("-")) {
        const saved = this.pos;
        const w2 = this.readTokenWord();
        if (/^\d+$/.test(w2)) {
          const w3 = this.readTokenWord();
          if (w3 === "R") {
            return { type: "ref", obj: num, gen: parseInt(w2, 10) };
          }
        }
        this.pos = saved;
      }
      return num;
    }

    // Operator / keyword token
    return { type: "keyword", value: word, start };
  }
}

function readBigEndianUint(bytes, offset, width) {
  let val = 0;
  for (let i = 0; i < width; i++) {
    val = val * 256 + bytes[offset + i];
  }
  return val;
}

// Decode filters in the declared order. For example, ReportLab typically
// wraps the compressed page stream in ASCII85 for a 7-bit safe PDF.
function decodeAscii85(bytes) {
  let i = 0, pos = 0, acc = 0, digits = 0;
  while (i < bytes.length && isWhitespace(bytes[i])) i++;
  if (bytes[i] === 60 && bytes[i+1] === 126 && bytes[i+2] !== 62) i += 2;
  let zeros = 0;
  for (const byte of bytes) if (byte === 122) zeros++;
  const out = new Uint8Array(bytes.length + zeros * 3);
  function flush(size) {
    if (acc > 0xffffffff) throw new Error("ASCII85 group out of range");
    for (let k = 0; k < size; k++) out[pos++] = acc >>> (24 - 8 * k);
    acc = digits = 0;
  }
  for (; i < bytes.length; i++) {
    const b = bytes[i];
    if (isWhitespace(b)) continue;
    if (b === 126 && bytes[i+1] === 62) break;
    if (b === 122 && !digits) { flush(4); continue; }
    if (b < 33 || b > 117) throw new Error("Invalid ASCII85 group");
    acc = acc * 85 + (b - 33);
    if (++digits === 5) flush(4);
  }
  if (digits === 1) throw new Error("Incomplete ASCII85 group");
  if (digits) {
    for (let k = digits; k < 5; k++) acc = acc * 85 + 84;
    flush(digits - 1);
  }
  return out.subarray(0, pos);
}

function decodeAsciiHex(bytes) {
  const out = new Uint8Array(Math.ceil(bytes.length / 2));
  let high = -1, pos = 0;
  for (const b of bytes) {
    if (b === 62) break;
    if (isWhitespace(b)) continue;
    const d = b >= 48 && b <= 57 ? b - 48 : (b | 32) >= 97 && (b | 32) <= 102 ? (b | 32) - 87 : -1;
    if (d < 0) throw new Error("Invalid ASCIIHex digit");
    if (high < 0) high = d;
    else { out[pos++] = high * 16 + d; high = -1; }
  }
  if (high >= 0) out[pos++] = high * 16;
  return out.subarray(0, pos);
}

function decodePdfStream(streamObj, resolveFn) {
  if (!streamObj || streamObj.type !== "stream") return new Uint8Array(0);
  let data = streamObj.data;
  const filterVal = resolveFn(streamObj.dict.entries.get("Filter"));
  if (!filterVal) return data;

  const filters =
    filterVal.type === "array"
      ? filterVal.items.map((x) => resolveFn(x)?.value)
      : [filterVal.value];

  const parmsVal = resolveFn(streamObj.dict.entries.get("DecodeParms"));
  const parmsList =
    parmsVal?.type === "array"
      ? parmsVal.items.map((x) => resolveFn(x))
      : [parmsVal];

  for (let i = 0; i < filters.length; i++) {
    const f = filters[i];
    if (f === "ASCII85Decode" || f === "A85") {
      data = decodeAscii85(data);
    } else if (f === "ASCIIHexDecode" || f === "AHx") {
      data = decodeAsciiHex(data);
    } else if (f === "FlateDecode" || f === "Fl") {
      data = inflateZlib(data);
      const p = parmsList[i];
      if (p?.type === "dict") {
        const predictor = Number(resolveFn(p.entries.get("Predictor")) || 1);
        const columns = Number(resolveFn(p.entries.get("Columns")) || 1);
        const colors = Number(resolveFn(p.entries.get("Colors")) || 1);
        const bpc = Number(resolveFn(p.entries.get("BitsPerComponent")) || 8);
        if (predictor > 1) {
          data = unfilterPredictor(data, predictor, columns, colors, bpc);
        }
      }
    } else {
      throw new Error("Unsupported PDF stream filter");
    }
  }
  return data;
}

// ============================================================================
// 3. CropBox + /Rotate Coordinate Normalizer (GoodNotes 6 Precision Guarantee)
// ============================================================================

export function normalizeRotate(rot) {
  const n = ((Number(rot) || 0) % 360 + 360) % 360;
  if (n === 90 || n === 180 || n === 270) return n;
  return 0;
}

export function getVisualPageSize(cropBox, rotate = 0) {
  const cw = Math.max(1, cropBox[2] - cropBox[0]);
  const ch = Math.max(1, cropBox[3] - cropBox[1]);
  const r = normalizeRotate(rotate);
  return r === 90 || r === 270
    ? { width: ch, height: cw }
    : { width: cw, height: ch };
}

function visualPointToPdfPoint(u, v, cropBox, rotate) {
  const [cx0, cy0, cx1, cy1] = cropBox;
  const cw = cx1 - cx0;
  const ch = cy1 - cy0;
  const r = normalizeRotate(rotate);
  if (r === 0) return [cx0 + u * cw, cy1 - v * ch];
  if (r === 90) return [cx0 + v * cw, cy0 + u * ch];
  if (r === 180) return [cx1 - u * cw, cy0 + v * ch];
  // r === 270
  return [cx1 - v * cw, cy1 - u * ch];
}

function pdfPointToVisualPoint(px, py, cropBox, rotate) {
  const [cx0, cy0, cx1, cy1] = cropBox;
  const cw = Math.max(1e-6, cx1 - cx0);
  const ch = Math.max(1e-6, cy1 - cy0);
  const r = normalizeRotate(rotate);
  if (r === 0) return [(px - cx0) / cw, (cy1 - py) / ch];
  if (r === 90) return [(py - cy0) / ch, (px - cx0) / cw];
  if (r === 180) return [(cx1 - px) / cw, (py - cy0) / ch];
  // r === 270
  return [(cy1 - py) / ch, (cx1 - px) / cw];
}

/**
 * Converts a visual top-down normalized rectangle { x, y, w, h } (0..1)
 * into exact PDF bottom-up user-space /Rect [llx, lly, urx, ury], accounting
 * for non-zero CropBox origins and page /Rotate (0/90/180/270).
 */
export function visualRectToPdfRect(visualRect, cropBox, rotate = 0) {
  const u1 = Math.max(0, Math.min(1, Number(visualRect.x) || 0));
  const v1 = Math.max(0, Math.min(1, Number(visualRect.y) || 0));
  const u2 = Math.max(0, Math.min(1, u1 + Math.max(0, Number(visualRect.w) || 0)));
  const v2 = Math.max(0, Math.min(1, v1 + Math.max(0, Number(visualRect.h) || 0)));

  const [px1, py1] = visualPointToPdfPoint(u1, v1, cropBox, rotate);
  const [px2, py2] = visualPointToPdfPoint(u2, v2, cropBox, rotate);

  const round2 = (n) => Math.round(n * 100) / 100;
  return [
    round2(Math.min(px1, px2)),
    round2(Math.min(py1, py2)),
    round2(Math.max(px1, px2)),
    round2(Math.max(py1, py2)),
  ];
}

/**
 * Inverse of visualRectToPdfRect: maps a PDF /Rect [x1, y1, x2, y2] to visual
 * normalized coordinates { x, y, w, h } plus physical size in PDF points.
 */
export function pdfRectToVisualRect(pdfRect, cropBox, rotate = 0) {
  const [x1, y1, x2, y2] = pdfRect;
  const [u1, v1] = pdfPointToVisualPoint(x1, y1, cropBox, rotate);
  const [u2, v2] = pdfPointToVisualPoint(x2, y2, cropBox, rotate);

  const vx = Math.min(u1, u2);
  const vy = Math.min(v1, v2);
  const vw = Math.abs(u2 - u1);
  const vh = Math.abs(v2 - v1);
  const { width, height } = getVisualPageSize(cropBox, rotate);
  return {
    x: vx,
    y: vy,
    w: vw,
    h: vh,
    widthPt: Math.round(vw * width * 100) / 100,
    heightPt: Math.round(vh * height * 100) / 100,
  };
}

// ============================================================================
// 4. Real PDF Document Parser (XRef tables, XRef streams, ObjStm, Pages, Links)
// ============================================================================

export function parsePdf(inputBytes, sourceName = "document.pdf") {
  const bytes = inputBytes instanceof Uint8Array ? inputBytes : new Uint8Array(inputBytes);
  const headerIdx = indexOfAscii(bytes, "%PDF-", 0);
  if (headerIdx < 0 || headerIdx > 1024) {
    throw new Error(`"${sourceName}" is not a valid PDF file (missing %PDF- header).`);
  }
  const versionStr = bytesToLatin1(bytes, headerIdx + 5, Math.min(bytes.length, headerIdx + 8));

  const xref = new Map(); // objNum -> { type: 1, offset } | { type: 2, stmObj, index }
  let primaryTrailer = null;

  function parseObjectAtOffset(offset, resolveLengthFn) {
    const reader = new PdfReader(bytes, offset);
    const objNum = reader.readTokenWord();
    const genNum = reader.readTokenWord();
    const objKw = reader.readTokenWord();
    if (objKw !== "obj") {
      throw new Error(`Expected 'obj' at offset ${offset}, got '${objKw}' (near ${objNum} ${genNum})`);
    }
    const val = reader.readValue();
    const afterValPos = reader.pos;
    const nextWord = reader.readTokenWord();
    if (nextWord === "stream" && val?.type === "dict") {
      let sPos = reader.pos;
      if (bytes[sPos] === 0x0d && bytes[sPos + 1] === 0x0a) sPos += 2;
      else if (bytes[sPos] === 0x0a || bytes[sPos] === 0x0d) sPos += 1;

      let lengthVal = val.entries.get("Length");
      if (lengthVal?.type === "ref" && resolveLengthFn) {
        lengthVal = resolveLengthFn(lengthVal);
      }
      let streamEnd;
      if (typeof lengthVal === "number" && lengthVal >= 0 && sPos + lengthVal <= bytes.length) {
        streamEnd = sPos + lengthVal;
      } else {
        streamEnd = indexOfAscii(bytes, "endstream", sPos);
        if (streamEnd < 0) streamEnd = bytes.length;
        while (streamEnd > sPos && (bytes[streamEnd - 1] === 0x0a || bytes[streamEnd - 1] === 0x0d)) {
          streamEnd--;
        }
      }
      return {
        type: "stream",
        dict: val,
        data: bytes.subarray(sPos, streamEnd),
      };
    }
    reader.pos = afterValPos;
    return val;
  }

  function parseXRefAt(offset, visited = new Set()) {
    const absOffset = headerIdx + offset;
    if (absOffset < 0 || absOffset >= bytes.length || visited.has(absOffset)) return;
    visited.add(absOffset);

    const reader = new PdfReader(bytes, absOffset);
    reader.skipWS();
    const peek = bytesToLatin1(bytes, reader.pos, Math.min(bytes.length, reader.pos + 4));

    if (peek === "xref") {
      reader.pos += 4;
      while (reader.pos < bytes.length) {
        reader.skipWS();
        const word = reader.readTokenWord();
        if (word === "trailer") {
          const dict = reader.readValue();
          if (dict?.type === "dict") {
            if (!primaryTrailer) primaryTrailer = dict;
            const xrefStm = dict.entries.get("XRefStm");
            if (typeof xrefStm === "number") parseXRefAt(xrefStm, visited);
            const prev = dict.entries.get("Prev");
            if (typeof prev === "number") parseXRefAt(prev, visited);
          }
          break;
        }
        const startObj = parseInt(word, 10);
        const count = parseInt(reader.readTokenWord(), 10);
        if (Number.isNaN(startObj) || Number.isNaN(count)) break;
        for (let i = 0; i < count; i++) {
          const entryOff = parseInt(reader.readTokenWord(), 10);
          const entryGen = parseInt(reader.readTokenWord(), 10);
          const flag = reader.readTokenWord();
          const objNum = startObj + i;
          if (flag === "n" && !xref.has(objNum)) {
            xref.set(objNum, { type: 1, offset: headerIdx + entryOff, gen: entryGen });
          }
        }
      }
    } else {
      // PDF 1.5+ Cross-Reference Stream
      const stm = parseObjectAtOffset(absOffset, null);
      if (stm?.type === "stream" && stm.dict.entries.get("Type")?.value === "XRef") {
        if (!primaryTrailer) primaryTrailer = stm.dict;
        const wArr = stm.dict.entries.get("W");
        const sizeVal = Number(stm.dict.entries.get("Size") || 0);
        const indexArr = stm.dict.entries.get("Index");
        if (wArr?.type === "array" && wArr.items.length === 3) {
          const [w0, w1, w2] = wArr.items.map(Number);
          const entrySize = w0 + w1 + w2;
          const decoded = decodePdfStream(stm, (v) => v);
          const pairs = [];
          if (indexArr?.type === "array" && indexArr.items.length >= 2) {
            for (let i = 0; i + 1 < indexArr.items.length; i += 2) {
              pairs.push([Number(indexArr.items[i]), Number(indexArr.items[i + 1])]);
            }
          } else {
            pairs.push([0, sizeVal]);
          }
          let ptr = 0;
          for (const [firstObj, count] of pairs) {
            for (let i = 0; i < count; i++) {
              if (ptr + entrySize > decoded.length) break;
              const fType = w0 === 0 ? 1 : readBigEndianUint(decoded, ptr, w0);
              const f2 = w1 === 0 ? 0 : readBigEndianUint(decoded, ptr + w0, w1);
              const f3 = w2 === 0 ? 0 : readBigEndianUint(decoded, ptr + w0 + w1, w2);
              ptr += entrySize;
              const objNum = firstObj + i;
              if (!xref.has(objNum)) {
                if (fType === 1) xref.set(objNum, { type: 1, offset: headerIdx + f2, gen: f3 });
                else if (fType === 2) xref.set(objNum, { type: 2, stmObj: f2, index: f3 });
              }
            }
          }
        }
        const prev = stm.dict.entries.get("Prev");
        if (typeof prev === "number") parseXRefAt(prev, visited);
      }
    }
  }

  const startXRefPos = lastIndexOfAscii(bytes, "startxref");
  if (startXRefPos >= 0) {
    const reader = new PdfReader(bytes, startXRefPos + 9);
    const xrefOffset = parseInt(reader.readTokenWord(), 10);
    if (!Number.isNaN(xrefOffset)) {
      try {
        parseXRefAt(xrefOffset);
      } catch {
        // fallback scan below
      }
    }
  }

  // Fallback full-file object scanner if xref was missing or incomplete
  if (xref.size === 0 || !primaryTrailer) {
    const text = bytesToLatin1(bytes);
    const objRe = /(?:^|[\r\n])(\d+)\s+(\d+)\s+obj(?=[\s\r\n/<(\[])/g;
    let m;
    while ((m = objRe.exec(text)) !== null) {
      const objNum = parseInt(m[1], 10);
      const start = m.index + (text[m.index] === "\r" || text[m.index] === "\n" ? 1 : 0);
      xref.set(objNum, { type: 1, offset: start, gen: parseInt(m[2], 10) });
    }
    const trailerIdx = lastIndexOfAscii(bytes, "trailer");
    if (trailerIdx >= 0 && !primaryTrailer) {
      const r = new PdfReader(bytes, trailerIdx + 7);
      const d = r.readValue();
      if (d?.type === "dict") primaryTrailer = d;
    }
  }

  const objectCache = new Map();
  const objStmCache = new Map();

  function getObjStmMap(stmObjNum) {
    if (objStmCache.has(stmObjNum)) return objStmCache.get(stmObjNum);
    const map = new Map();
    const stm = getObject(stmObjNum);
    if (stm?.type === "stream") {
      const n = Number(resolve(stm.dict.entries.get("N")) || 0);
      const first = Number(resolve(stm.dict.entries.get("First")) || 0);
      const decoded = decodePdfStream(stm, resolve);
      const hdrReader = new PdfReader(decoded, 0);
      const pairs = [];
      for (let i = 0; i < n; i++) {
        const oNum = parseInt(hdrReader.readTokenWord(), 10);
        const relOff = parseInt(hdrReader.readTokenWord(), 10);
        if (!Number.isNaN(oNum) && !Number.isNaN(relOff)) {
          pairs.push([oNum, first + relOff]);
        }
      }
      for (const [oNum, off] of pairs) {
        const r = new PdfReader(decoded, off);
        map.set(oNum, r.readValue());
      }
    }
    objStmCache.set(stmObjNum, map);
    return map;
  }

  function getObject(objNum) {
    if (objectCache.has(objNum)) return objectCache.get(objNum);
    const entry = xref.get(objNum);
    if (!entry) return null;
    let val = null;
    if (entry.type === 1) {
      val = parseObjectAtOffset(entry.offset, resolve);
    } else if (entry.type === 2) {
      const stmMap = getObjStmMap(entry.stmObj);
      val = stmMap.get(objNum) ?? null;
    }
    objectCache.set(objNum, val);
    return val;
  }

  function resolve(val) {
    let cur = val;
    let guard = 0;
    while (cur && cur.type === "ref" && guard++ < 16) {
      cur = getObject(cur.obj);
    }
    return cur;
  }

  function getNumArray(val) {
    const arr = resolve(val);
    if (!arr || arr.type !== "array") return null;
    return arr.items.map((x) => Number(resolve(x)));
  }

  if (!primaryTrailer) {
    throw new Error(`"${sourceName}" has no readable PDF trailer or cross-reference stream.`);
  }
  const rootRef = primaryTrailer.entries.get("Root");
  const catalog = resolve(rootRef);
  if (!catalog || catalog.type !== "dict") {
    throw new Error(`"${sourceName}" is missing a valid /Catalog object.`);
  }

  // Collect Named Destinations (/Catalog /Dests and /Catalog /Names /Dests)
  const namedDests = new Map();
  const rootDests = resolve(catalog.entries.get("Dests"));
  if (rootDests?.type === "dict") {
    for (const [k, v] of rootDests.entries) {
      namedDests.set(k, resolve(v));
    }
  }
  const namesDict = resolve(catalog.entries.get("Names"));
  if (namesDict?.type === "dict") {
    const destsTree = resolve(namesDict.entries.get("Dests"));
    function walkNameTree(node) {
      const d = resolve(node);
      if (!d || d.type !== "dict") return;
      const namesArr = resolve(d.entries.get("Names"));
      if (namesArr?.type === "array") {
        for (let i = 0; i + 1 < namesArr.items.length; i += 2) {
          const kVal = resolve(namesArr.items[i]);
          const keyStr = kVal?.type === "string" || kVal?.type === "name" ? kVal.value : String(kVal);
          namedDests.set(keyStr, resolve(namesArr.items[i + 1]));
        }
      }
      const kids = resolve(d.entries.get("Kids"));
      if (kids?.type === "array") {
        for (const kid of kids.items) walkNameTree(kid);
      }
    }
    if (destsTree) walkNameTree(destsTree);
  }

  // Walk /Pages tree recursively with inherited MediaBox, CropBox, Rotate, Resources
  const pagesRef = catalog.entries.get("Pages");
  const rawPages = [];

  function walkPages(nodeRef, inherited) {
    const objNum = nodeRef?.type === "ref" ? nodeRef.obj : null;
    const node = resolve(nodeRef);
    if (!node || node.type !== "dict") return;

    const typeName = resolve(node.entries.get("Type"))?.value;
    const nextInherited = {
      mediaBox: getNumArray(node.entries.get("MediaBox")) || inherited.mediaBox,
      cropBox: getNumArray(node.entries.get("CropBox")) || inherited.cropBox,
      rotate:
        node.entries.has("Rotate")
          ? normalizeRotate(resolve(node.entries.get("Rotate")))
          : inherited.rotate,
      resources: node.entries.get("Resources") || inherited.resources,
    };

    if (typeName === "Pages" || node.entries.has("Kids")) {
      const kids = resolve(node.entries.get("Kids"));
      if (kids?.type === "array") {
        for (const kid of kids.items) {
          walkPages(kid, nextInherited);
        }
      }
    } else if (typeName === "Page") {
      const mediaBox = nextInherited.mediaBox || [0, 0, 612, 792];
      const rawCrop = nextInherited.cropBox || mediaBox;
      const cropBox = [
        Math.max(mediaBox[0], rawCrop[0]),
        Math.max(mediaBox[1], rawCrop[1]),
        Math.min(mediaBox[2], rawCrop[2]),
        Math.min(mediaBox[3], rawCrop[3]),
      ];
      const rotate = normalizeRotate(nextInherited.rotate);
      const { width: visualWidth, height: visualHeight } = getVisualPageSize(cropBox, rotate);

      rawPages.push({
        pageIndex: rawPages.length,
        pageNumber: rawPages.length + 1,
        objNum,
        dict: node,
        mediaBox,
        cropBox,
        rotate,
        hasNonZeroCropOrigin: cropBox[0] !== 0 || cropBox[1] !== 0,
        inheritedResources: nextInherited.resources,
        visualWidth,
        visualHeight,
        existingLinks: [],
        _cachedContentBytes: null,
        getContentStreamBytes() {
          if (this._cachedContentBytes) return this._cachedContentBytes;
          const contentsVal = node.entries.get("Contents");
          if (!contentsVal) {
            this._cachedContentBytes = new Uint8Array(0);
            return this._cachedContentBytes;
          }
          const resolved = resolve(contentsVal);
          const chunks = [];
          if (resolved?.type === "stream") {
            chunks.push(decodePdfStream(resolved, resolve));
          } else if (resolved?.type === "array") {
            for (const item of resolved.items) {
              const s = resolve(item);
              if (s?.type === "stream") {
                chunks.push(decodePdfStream(s, resolve));
                chunks.push(new Uint8Array([0x0a]));
              }
            }
          }
          const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
          const merged = new Uint8Array(totalLen);
          let off = 0;
          for (const c of chunks) {
            merged.set(c, off);
            off += c.length;
          }
          this._cachedContentBytes = merged;
          return merged;
        },
      });
    }
  }

  walkPages(pagesRef, { mediaBox: null, cropBox: null, rotate: 0, resources: null });

  const pageObjToIndex = new Map();
  for (const p of rawPages) {
    if (p.objNum !== null) pageObjToIndex.set(p.objNum, p.pageIndex);
  }

  // Helper to inspect a /Dest or /A destination target
  function inspectDestination(destVal, visited = new Set()) {
    const resolved = resolve(destVal);
    if (!resolved) {
      return { kind: "broken", targetPageIndex: null, isBroken: true, brokenReason: "Missing destination target" };
    }
    if (resolved.type === "string" || resolved.type === "name") {
      const key = resolved.value;
      if (visited.has(key) || !namedDests.has(key)) {
        return {
          kind: "broken",
          targetPageIndex: null,
          destRaw: key,
          isBroken: true,
          brokenReason: `Unresolved named destination "${key}"`,
        };
      }
      visited.add(key);
      const target = namedDests.get(key);
      if (target?.type === "dict" && target.entries.has("D")) {
        return inspectDestination(target.entries.get("D"), visited);
      }
      return inspectDestination(target, visited);
    }
    if (resolved.type === "array" && resolved.items.length > 0) {
      const first = resolved.items[0];
      if (first?.type === "ref") {
        if (pageObjToIndex.has(first.obj)) {
          return {
            kind: "internal",
            targetPageIndex: pageObjToIndex.get(first.obj),
            destinationView: resolved.items.slice(1),
            destRaw: `${first.obj} 0 R`,
            isBroken: false,
            brokenReason: null,
          };
        }
        return {
          kind: "broken",
          targetPageIndex: null,
          destRaw: `${first.obj} 0 R`,
          isBroken: true,
          brokenReason: `Dangling page reference (${first.obj} 0 R does not exist)`,
        };
      }
      if (typeof first === "number") {
        if (Number.isInteger(first) && first >= 0 && first < rawPages.length) {
          return {
            kind: "internal",
            targetPageIndex: first,
            destinationView: resolved.items.slice(1),
            destRaw: `pageIndex:${first}`,
            isBroken: false,
            brokenReason: null,
          };
        }
        return {
          kind: "broken",
          targetPageIndex: null,
          destRaw: `pageIndex:${first}`,
          isBroken: true,
          brokenReason: `Page index ${first} out of bounds`,
        };
      }
    }
    return { kind: "broken", targetPageIndex: null, isBroken: true, brokenReason: "Malformed /Dest structure" };
  }

  // Parse existing /Subtype /Link annotations per page
  for (const page of rawPages) {
    const annotsVal = resolve(page.dict.entries.get("Annots"));
    if (annotsVal?.type !== "array") continue;
    for (const aRef of annotsVal.items) {
      const annotObjNum = aRef?.type === "ref" ? aRef.obj : null;
      const annot = resolve(aRef);
      if (!annot || annot.type !== "dict") continue;
      const subtype = resolve(annot.entries.get("Subtype"))?.value;
      if (subtype !== "Link") continue;

      const rect = getNumArray(annot.entries.get("Rect")) || [0, 0, 0, 0];
      const visualRect = pdfRectToVisualRect(rect, page.cropBox, page.rotate);
      const isSmallTouchTarget =
        visualRect.widthPt < MIN_TOUCH_TARGET_PT || visualRect.heightPt < MIN_TOUCH_TARGET_PT;

      let destInfo;
      let uri = null;
      if (annot.entries.has("Dest")) {
        destInfo = inspectDestination(annot.entries.get("Dest"));
      } else if (annot.entries.has("A")) {
        const action = resolve(annot.entries.get("A"));
        const sType = action?.type === "dict" ? resolve(action.entries.get("S"))?.value : null;
        if (sType === "GoTo") {
          destInfo = inspectDestination(action.entries.get("D"));
        } else if (sType === "URI") {
          const uriVal = resolve(action.entries.get("URI"));
          uri = uriVal?.value || "";
          destInfo = {
            kind: "uri",
            targetPageIndex: null,
            destRaw: uri,
            isBroken: !uri,
            brokenReason: uri ? null : "Empty URI action",
          };
        } else if (sType === "Named") {
          const nVal = resolve(action.entries.get("N"))?.value || "";
          destInfo = {
            kind: "named",
            targetPageIndex: null,
            destRaw: nVal,
            isBroken: !nVal,
            brokenReason: nVal ? null : "Empty Named action",
          };
        } else {
          destInfo = {
            kind: "broken",
            targetPageIndex: null,
            isBroken: true,
            brokenReason: `Unsupported or empty /A action (${sType || "none"})`,
          };
        }
      } else {
        destInfo = {
          kind: "broken",
          targetPageIndex: null,
          isBroken: true,
          brokenReason: "Orphaned link annotation (missing both /Dest and /A)",
        };
      }

      page.existingLinks.push({
        annotObjNum,
        pageIndex: page.pageIndex,
        pageNumber: page.pageNumber,
        rect,
        visualRect,
        widthPt: visualRect.widthPt,
        heightPt: visualRect.heightPt,
        isSmallTouchTarget,
        uri,
        ...destInfo,
      });
    }
  }

  return {
    sourceName,
    byteLength: bytes.length,
    pdfVersion: versionStr,
    bytes,
    xref,
    trailer: primaryTrailer,
    catalog,
    namedDests,
    pages: rawPages,
    pageObjToIndex,
    getObject,
    resolve,
  };
}

// ============================================================================
// 5. Real PDF Content-Stream Interpreter (Zero-CDN Canvas Preview & Text Scan)
// ============================================================================

export function extractPreviewCommands(parsedPage) {
  // Preview and month detection are optional. A damaged or unfamiliar
  // content stream must not block editing the independent link annotations.
  let streamBytes;
  try { streamBytes = parsedPage.getContentStreamBytes(); }
  catch { return { commands: [], text: "", unavailable: true }; }
  const commands = [];
  const extractedTexts = [];
  if (!streamBytes || streamBytes.length === 0) {
    return { commands, text: "" };
  }

  const reader = new PdfReader(streamBytes, 0);
  const operands = [];
  const stateStack = [];
  let state = {
    fillColor: "rgb(0,0,0)",
    strokeColor: "rgb(0,0,0)",
    lineWidth: 1,
    fontBold: false,
    fontSize: 12,
    tx: 0,
    ty: 0,
  };
  let pathOps = [];

  const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(Number(v) * 255)));

  while (reader.pos < reader.len) {
    const tok = reader.readValue();
    if (tok === undefined) break;
    if (tok && typeof tok === "object" && tok.type === "keyword") {
      const op = tok.value;
      switch (op) {
        case "q":
          stateStack.push({ ...state });
          break;
        case "Q":
          if (stateStack.length) state = stateStack.pop();
          break;
        case "rg":
          if (operands.length >= 3) {
            const [r, g, b] = operands.slice(-3);
            state.fillColor = `rgb(${clamp255(r)},${clamp255(g)},${clamp255(b)})`;
          }
          break;
        case "RG":
          if (operands.length >= 3) {
            const [r, g, b] = operands.slice(-3);
            state.strokeColor = `rgb(${clamp255(r)},${clamp255(g)},${clamp255(b)})`;
          }
          break;
        case "g":
          if (operands.length >= 1) {
            const g = clamp255(operands[operands.length - 1]);
            state.fillColor = `rgb(${g},${g},${g})`;
          }
          break;
        case "G":
          if (operands.length >= 1) {
            const g = clamp255(operands[operands.length - 1]);
            state.strokeColor = `rgb(${g},${g},${g})`;
          }
          break;
        case "w":
          if (operands.length >= 1) state.lineWidth = Number(operands[operands.length - 1]) || 1;
          break;
        case "re":
          if (operands.length >= 4) {
            const [x, y, w, h] = operands.slice(-4).map(Number);
            pathOps.push({ op: "re", x, y, w, h });
          }
          break;
        case "m":
          if (operands.length >= 2) {
            const [x, y] = operands.slice(-2).map(Number);
            pathOps.push({ op: "m", x, y });
          }
          break;
        case "l":
          if (operands.length >= 2) {
            const [x, y] = operands.slice(-2).map(Number);
            pathOps.push({ op: "l", x, y });
          }
          break;
        case "h":
          pathOps.push({ op: "h" });
          break;
        case "f":
        case "F":
        case "f*":
          if (pathOps.length) {
            commands.push({ type: "path", mode: "fill", fill: state.fillColor, ops: pathOps });
            pathOps = [];
          }
          break;
        case "S":
        case "s":
          if (pathOps.length) {
            commands.push({
              type: "path",
              mode: "stroke",
              stroke: state.strokeColor,
              lineWidth: state.lineWidth,
              ops: pathOps,
            });
            pathOps = [];
          }
          break;
        case "B":
        case "B*":
        case "b":
        case "b*":
          if (pathOps.length) {
            commands.push({
              type: "path",
              mode: "fillStroke",
              fill: state.fillColor,
              stroke: state.strokeColor,
              lineWidth: state.lineWidth,
              ops: pathOps,
            });
            pathOps = [];
          }
          break;
        case "n":
          pathOps = [];
          break;
        case "BT":
          state.tx = 0;
          state.ty = 0;
          break;
        case "Tf":
          if (operands.length >= 2) {
            const fName = operands[operands.length - 2]?.value || "";
            state.fontBold = /F2|Bold/i.test(fName);
            state.fontSize = Math.abs(Number(operands[operands.length - 1])) || 12;
          }
          break;
        case "Tm":
          if (operands.length >= 6) {
            state.tx = Number(operands[operands.length - 2]) || 0;
            state.ty = Number(operands[operands.length - 1]) || 0;
          }
          break;
        case "Td":
        case "TD":
          if (operands.length >= 2) {
            state.tx += Number(operands[operands.length - 2]) || 0;
            state.ty += Number(operands[operands.length - 1]) || 0;
          }
          break;
        case "Tj":
          if (operands.length >= 1 && operands[operands.length - 1]?.type === "string") {
            const text = operands[operands.length - 1].value;
            extractedTexts.push(text);
            commands.push({
              type: "text",
              x: state.tx,
              y: state.ty,
              text,
              fontSize: state.fontSize,
              bold: state.fontBold,
              fill: state.fillColor,
            });
          }
          break;
        case "TJ":
          if (operands.length >= 1 && operands[operands.length - 1]?.type === "array") {
            let joined = "";
            for (const item of operands[operands.length - 1].items) {
              if (item?.type === "string") joined += item.value;
            }
            if (joined) {
              extractedTexts.push(joined);
              commands.push({
                type: "text",
                x: state.tx,
                y: state.ty,
                text: joined,
                fontSize: state.fontSize,
                bold: state.fontBold,
                fill: state.fillColor,
              });
            }
          }
          break;
        default:
          break;
      }
      operands.length = 0;
    } else {
      operands.push(tok);
    }
  }

  return { commands, text: extractedTexts.join(" ") };
}

// ============================================================================
// 6. Real Lossless Multi-PDF Merger + GoodNotes /Dest & /Outlines Writer
// ============================================================================

function escapePdfLiteralString(str) {
  let out = "";
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    const ch = code <= 255 ? str[i] : "-";
    if (ch === "\\" || ch === "(" || ch === ")") out += "\\" + ch;
    else out += ch;
  }
  return out;
}

function serializePdfValue(val) {
  if (val === null || val === undefined) return "null";
  if (typeof val === "boolean") return val ? "true" : "false";
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return "0";
    return Number.isInteger(val) ? String(val) : String(Math.round(val * 1000) / 1000);
  }
  if (val.type === "ref") return `${val.obj} ${val.gen} R`;
  if (val.type === "name") {
    const encoded = val.value.replace(/[^!-~]|[#()<>[\]{}/%]/g, (c) =>
      "#" + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")
    );
    return "/" + encoded;
  }
  if (val.type === "string") {
    if (val.isHex && val.bytes) {
      let hex = "";
      for (let i = 0; i < val.bytes.length; i++) {
        hex += val.bytes[i].toString(16).toUpperCase().padStart(2, "0");
      }
      return `<${hex}>`;
    }
    return `(${escapePdfLiteralString(val.value)})`;
  }
  if (val.type === "array") {
    return "[" + val.items.map(serializePdfValue).join(" ") + "]";
  }
  if (val.type === "dict") {
    const parts = [];
    for (const [k, v] of val.entries) {
      if (v === undefined) continue;
      parts.push(`/${k} ${serializePdfValue(v)}`);
    }
    return `<< ${parts.join(" ")} >>`;
  }
  return "null";
}

function serializePdfObjectBytes(val) {
  if (val?.type === "stream") {
    const clonedDict = new Map(val.dict.entries);
    clonedDict.set("Length", val.data.length);
    const head = latin1ToBytes(serializePdfValue({ type: "dict", entries: clonedDict }) + "\nstream\n");
    const tail = latin1ToBytes("\nendstream");
    const out = new Uint8Array(head.length + val.data.length + tail.length);
    out.set(head, 0);
    out.set(val.data, head.length);
    out.set(tail, head.length + val.data.length);
    return out;
  }
  return latin1ToBytes(serializePdfValue(val));
}

// A page number is only an address in one particular merge order. The
// source IDs are per load, so two files can have the same name and size.
// The mapping uses one-based positions. null means a page was removed.
export function pageOrderMap(before, after) {
  const starts = new Map();
  for (const page of after) {
    if (page.sourceId == null) throw new Error("Missing file ID.");
    if (page.sourcePageIndex === 0) starts.set(page.sourceId, page.globalPageNumber);
  }
  const map = [null];
  for (const old of before) {
    const start = starts.get(old.sourceId);
    map.push(start == null ? null : start + old.sourcePageIndex);
  }
  return map;
}

function ruleRanges(hs, total) {
  return hs.pageRanges || [hs.pageRange || [1, total]];
}

// Keep one editable rule even when its source pages form several separate
// ranges after a move. Never expand a removed destination to page one.
export function rebaseHotspots(hotspots, map) {
  const total = map.length - 1;
  const move = page => Number.isInteger(page) && page >= 1 && page <= total ? map[page] : page;
  const result = [];
  for (const old of hotspots) {
    const hs = { ...old, targetPage: move(old.targetPage) };
    if (hs.scope === "single") {
      hs.sourcePage = move(old.sourcePage);
      if (hs.sourcePage == null) continue;
    } else if (hs.scope === "range") {
      const ranges = [];
      for (const [first, last] of ruleRanges(old, total)) {
        for (let p = first; p <= Math.min(last, total); p++) {
          if (map[p] != null) ranges.push([map[p], map[p]]);
        }
        // A preset can refer to pages that have not yet been added.
        if (last > total) ranges.push([Math.max(first, total + 1), last]);
      }
      if (!ranges.length) continue;
      const runs = [];
      for (const pair of ranges.sort((a,b) => a[0] - b[0])) {
        const tail = runs[runs.length - 1];
        if (tail && pair[0] <= tail[1] + 1) tail[1] = Math.max(tail[1], pair[1]);
        else runs.push(pair);
      }
      delete hs.pageRange;
      delete hs.pageRanges;
      if (runs.length === 1) hs.pageRange = runs[0];
      else hs.pageRanges = runs;
    }
    result.push(hs);
  }
  return result;
}

export function resolveHotspotsForPage(hotspots, pageNumber, totalPages, maxTabsLimit = null) {
  const result = [];
  let tabCountSeen = new Set();

  for (const hs of hotspots) {
    // Enforce tab limit for Free Test Export when specified
    if (maxTabsLimit !== null && hs.group === "sidebar-tab") {
      if (!tabCountSeen.has(hs.id)) {
        if (tabCountSeen.size >= maxTabsLimit) continue;
        tabCountSeen.add(hs.id);
      }
    }

    const scope = hs.scope || "all";
    let applies = false;
    if (scope === "all") {
      applies = true;
    } else if (scope === "single") {
      applies = Number(hs.sourcePage) === pageNumber;
    } else if (scope === "range") {
      applies = pageNumber <= totalPages && ruleRanges(hs, totalPages)
        .some(([start, end]) => pageNumber >= start && pageNumber <= end);
    }

    if (applies) {
      // An absent destination is an audit finding, never a link to the last page.
      const targetPage = hs.targetPage == null ? null : Number(hs.targetPage);
      result.push({ ...hs, targetPage });
    }
  }
  return result;
}

// An edit belongs to one parsed annotation in one source. A repaired link
// follows a source ID and local page through reordering. No changes are made
// to the original page dictionaries or to the source file on disk.
export function composePdfPages(sources) {
  const starts = new Map();
  let start = 0;
  for (const src of sources) {
    if (src.id != null) {
      if (starts.has(src.id)) throw new Error("Source IDs must be unique.");
      starts.set(src.id, { offset: start, length: src.parsed.pages.length });
    }
    start += src.parsed.pages.length;
  }
  const pages = [];
  sources.forEach((src, sourceIdx) => {
    const offset = pages.length;
    src.parsed.pages.forEach((page, sourcePageIndex) => {
      const originalLinks = page.existingLinks.map((raw, originalIndex) => {
        const link = { ...raw, originalIndex };
        if (Number.isInteger(raw.targetPageIndex)) link.targetPageIndex += offset;
        if (!src.linkEdits?.has(raw)) return link;
        const edit = src.linkEdits.get(raw);
        if (edit === null) return { ...link, removed: true };
        const target = starts.get(edit.sourceId);
        const found = target && Number.isInteger(edit.pageIndex) && edit.pageIndex >= 0 && edit.pageIndex < target.length;
        const index = found ? target.offset + edit.pageIndex : null;
        return { ...link, retargeted: true, kind: "internal", uri: null,
          destRaw: found ? "Page " + (index + 1) : "Destination removed",
          destinationView: [{type:"name",value:"Fit"}], targetPageIndex: index,
          isBroken: !found, brokenReason: found ? null : "The file you linked to has been removed. Choose a new page or restore the original link." };
      });
      pages.push({ ...page, sourceIdx, sourceId:src.id, sourcePageIndex, globalPageNumber: pages.length + 1,
        sourceName: src.name, originalLinks, existingLinks: originalLinks.filter(link => !link.removed) });
    });
  });
  return pages;
}


/**
 * Merges 1..N binary PDFs losslessly, normalizes CropBox & /Rotate, injects GoodNotes-6
 * compatible /Subtype /Link /Dest [pageRef /XYZ null null null] annotations and /Outlines.
 */
export function buildMergedLinkedPdf(sources, config = {}) {
  if (!Array.isArray(sources) || sources.length === 0) {
    throw new Error("At least one PDF source is required to merge/export.");
  }

  const parsedSources = sources.map((s) =>
    s.parsed ? s.parsed : parsePdf(s.bytes, s.name || "input.pdf")
  );

  // Resolve destinations before applying the free sample's page cap.
  const projected = composePdfPages(sources.map((source, i) => ({...source, parsed:parsedSources[i]})));
  const flatPages = (config.maxPages ? projected.slice(0, config.maxPages) : projected)
    .map(page => ({sourceIdx:page.sourceIdx, doc:parsedSources[page.sourceIdx], page}));

  if (flatPages.length === 0) {
    throw new Error("No pages found in the provided PDF files.");
  }

  const objects = new Map(); // newObjId -> Uint8Array
  let nextObjId = 1;
  const alloc = () => nextObjId++;

  const catalogId = alloc(); // 1
  const pagesId = alloc();   // 2
  const infoId = alloc();    // 3

  // Pre-allocate final output Page object IDs so all /Dest pointers resolve immediately
  const outputPageIds = flatPages.map(() => alloc());

  // Per-source oldObjNum -> newObjNum remap tables (for lossless deduplicated resource cloning)
  const sourceRemaps = parsedSources.map(() => new Map());
  const sourceOldPageToNewId = parsedSources.map(() => new Map());
  flatPages.forEach((fp, globalIdx) => {
    if (fp.page.objNum !== null) {
      sourceOldPageToNewId[fp.sourceIdx].set(fp.page.objNum, outputPageIds[globalIdx]);
    }
  });

  function cloneVal(sourceIdx, doc, val) {
    if (val === null || val === undefined || typeof val !== "object") return val;

    if (val.type === "ref") {
      // Remap references pointing to a merged page directly to its new output Page ID
      if (sourceOldPageToNewId[sourceIdx].has(val.obj)) {
        return { type: "ref", obj: sourceOldPageToNewId[sourceIdx].get(val.obj), gen: 0 };
      }
      const remap = sourceRemaps[sourceIdx];
      if (remap.has(val.obj)) {
        return { type: "ref", obj: remap.get(val.obj), gen: 0 };
      }
      const orig = doc.getObject(val.obj);
      if (orig === null || orig === undefined) return null;
      const newId = alloc();
      remap.set(val.obj, newId);
      const cloned = cloneVal(sourceIdx, doc, orig);
      objects.set(newId, serializePdfObjectBytes(cloned));
      return { type: "ref", obj: newId, gen: 0 };
    }

    if (val.type === "array") {
      return { type: "array", items: val.items.map((it) => cloneVal(sourceIdx, doc, it)) };
    }

    if (val.type === "dict") {
      const entries = new Map();
      for (const [k, v] of val.entries) {
        // Avoid walking upward into legacy page trees or structural trees
        if (k === "Parent" || k === "StructParents" || k === "StructParent") continue;
        entries.set(k, cloneVal(sourceIdx, doc, v));
      }
      return { type: "dict", entries };
    }

    if (val.type === "stream") {
      const clonedDict = cloneVal(sourceIdx, doc, val.dict);
      return { type: "stream", dict: clonedDict, data: val.data };
    }

    return val;
  }

  const hotspots = Array.isArray(config.hotspots) ? config.hotspots : [];
  const stripExistingLinks = config.stripExistingLinks === true;
  const includeOutlines = config.includeOutlines !== false;
  const maxTabsLimit = typeof config.maxTabs === "number" ? config.maxTabs : null;
  const totalPages = flatPages.length;
  const sourcePageCount = parsedSources.reduce((sum, doc) => sum + doc.pages.length, 0);
  for (const hs of hotspots) {
    const target = Number(hs.targetPage);
    if (!Number.isInteger(target) || target < 1 || target > sourcePageCount) {
      throw new Error("Check the link destination for " + (hs.label || "an unnamed link") + " in Link Audit before exporting.");
    }
  }

  let linkCount = 0;
  let strippedExistingLinks = 0;
  let keptExistingLinks = 0;
  let retargetedLinks = 0;
  let omittedExistingLinks = 0;
  let normalizedRotatedPages = 0;
  let normalizedCropBoxPages = 0;

  for (let globalIdx = 0; globalIdx < totalPages; globalIdx++) {
    const { sourceIdx, doc, page } = flatPages[globalIdx];
    const pageOutId = outputPageIds[globalIdx];
    const pageNumber = globalIdx + 1;

    if (page.rotate !== 0) normalizedRotatedPages++;
    if (page.hasNonZeroCropOrigin) normalizedCropBoxPages++;

    const newPageEntries = new Map();
    newPageEntries.set("Type", { type: "name", value: "Page" });
    newPageEntries.set("Parent", { type: "ref", obj: pagesId, gen: 0 });
    newPageEntries.set("MediaBox", { type: "array", items: page.mediaBox });
    if (
      page.cropBox[0] !== page.mediaBox[0] ||
      page.cropBox[1] !== page.mediaBox[1] ||
      page.cropBox[2] !== page.mediaBox[2] ||
      page.cropBox[3] !== page.mediaBox[3]
    ) {
      newPageEntries.set("CropBox", { type: "array", items: page.cropBox });
    }
    if (page.rotate !== 0) {
      newPageEntries.set("Rotate", page.rotate);
    }

    // Clone /Resources (including inherited resources from parent /Pages)
    const resourcesVal = page.dict.entries.get("Resources") || page.inheritedResources;
    if (resourcesVal) {
      newPageEntries.set("Resources", cloneVal(sourceIdx, doc, resourcesVal));
    }

    // Clone /Contents
    const contentsVal = page.dict.entries.get("Contents");
    if (contentsVal) {
      newPageEntries.set("Contents", cloneVal(sourceIdx, doc, contentsVal));
    }

    // Collect annotations: preserve non-link annotations (or existing links if stripExistingLinks === false)
    const annotRefs = [];
    const oldAnnots = doc.resolve(page.dict.entries.get("Annots"));
    if (oldAnnots?.type === "array") {
      let linkIndex = 0;
      for (const aItem of oldAnnots.items) {
        const resolvedAnnot = doc.resolve(aItem);
        if (!resolvedAnnot || resolvedAnnot.type !== "dict") continue;
        const subtype = doc.resolve(resolvedAnnot.entries.get("Subtype"))?.value;
        let annotToCopy = resolvedAnnot;
        let outputTarget = null;
        if (subtype === "Link") {
          const link = page.originalLinks[linkIndex++];
          if (stripExistingLinks || link?.removed) {
            strippedExistingLinks++;
            continue;
          }
          // Rebuild the destination against the NEW page tree. In particular a
          // 15-page copy must not clone unreachable pages, and two files may
          // have the same named destination. Do not copy chained actions.
          const entries = new Map(resolvedAnnot.entries);
          for (const key of ["Dest", "A", "AA", "P"]) entries.delete(key);
          if (link?.retargeted && link.isBroken) {
            throw new Error("Destination removed for an edited link on page " + pageNumber + ". Check Link Audit before exporting.");
          }
          if (!link || link.isBroken) {
            omittedExistingLinks++;
            continue;
          }
          if (link.kind === "internal") {
            outputTarget = outputPageIds[link.targetPageIndex];
            if (!outputTarget) {
              omittedExistingLinks++;
              continue;
            }
            if (link.retargeted) retargetedLinks++;
            const view = link.destinationView?.length ? link.destinationView : [{type:"name",value:"Fit"}];
            // Insert the final page reference AFTER cloning source-relative values.
            // A replacement may point at a page in an entirely different file.
            entries.set("Dest",{type:"array",items:[null, ...view]});
          } else if (link.kind === "uri" && /^(?:https?:\/\/|mailto:|tel:)/i.test(link.uri)) {
            entries.set("A",{type:"dict",entries:new Map([
              ["S",{type:"name",value:"URI"}],["URI",{type:"string",value:link.uri}]
            ])});
          } else if (link.kind === "named" && ["NextPage","PrevPage","FirstPage","LastPage"].includes(link.destRaw)) {
            entries.set("A",{type:"dict",entries:new Map([
              ["S",{type:"name",value:"Named"}],["N",{type:"name",value:link.destRaw}]
            ])});
          } else {
            omittedExistingLinks++;
            continue;
          }
          annotToCopy = {type:"dict",entries};
          keptExistingLinks++;
          linkCount++;
        }
        const clonedAnnot = cloneVal(sourceIdx, doc, annotToCopy);
        if (clonedAnnot?.type === "dict") {
          if (outputTarget !== null) clonedAnnot.entries.get("Dest").items[0] = {type:"ref", obj:outputTarget, gen:0};
          clonedAnnot.entries.delete("P");
          const aid = alloc();
          objects.set(aid, serializePdfObjectBytes(clonedAnnot));
          annotRefs.push({ type: "ref", obj: aid, gen: 0 });
        }
      }
    }

    // Inject TabLinkPDF GoodNotes-6 compatible /Subtype /Link /Dest annotations
    const pageHotspots = resolveHotspotsForPage(hotspots, pageNumber, totalPages, maxTabsLimit);
    for (const hs of pageHotspots) {
      // A limited test export may omit a valid destination in the full planner.
      if (hs.targetPage > totalPages) continue;
      const targetIdx = hs.targetPage - 1;
      const targetPageObjId = outputPageIds[targetIdx];
      const pdfRect = visualRectToPdfRect(hs, page.cropBox, page.rotate);

      const annotDict = new Map();
      annotDict.set("Type", { type: "name", value: "Annot" });
      annotDict.set("Subtype", { type: "name", value: "Link" });
      annotDict.set("Rect", { type: "array", items: pdfRect });
      annotDict.set("Border", { type: "array", items: [0, 0, 0] });
      annotDict.set("H", { type: "name", value: "I" });
      annotDict.set("F", 4);
      annotDict.set("Dest", {
        type: "array",
        items: [
          { type: "ref", obj: targetPageObjId, gen: 0 },
          { type: "name", value: "XYZ" },
          null,
          null,
          null,
        ],
      });

      const aid = alloc();
      objects.set(aid, serializePdfObjectBytes({ type: "dict", entries: annotDict }));
      annotRefs.push({ type: "ref", obj: aid, gen: 0 });
      linkCount++;
    }

    if (annotRefs.length > 0) {
      newPageEntries.set("Annots", { type: "array", items: annotRefs });
    }

    objects.set(pageOutId, serializePdfObjectBytes({ type: "dict", entries: newPageEntries }));
  }

  // Build real PDF Outlines (Bookmarks for GoodNotes / Notability sidebar)
  let outlinesId = null;
  let outlineCount = 0;
  if (includeOutlines) {
    const home = hotspots.find(hs => hs.group === "back-to-index")?.targetPage;
    const cover = home && home <= totalPages ? home : 1;
    const title = home > totalPages ? "First sample page" : "Cover / Index (Page " + cover + ")";
    const outlineEntries = [{ title, targetPage: cover }];
    const seen = new Set([String(cover)]);
    const tabSeen = new Set();
    for (const hs of hotspots) {
      if (maxTabsLimit !== null && hs.group === "sidebar-tab") {
        if (!tabSeen.has(hs.id)) {
          if (tabSeen.size >= maxTabsLimit) continue;
          tabSeen.add(hs.id);
        }
      }
      if (hs.outline === false) continue;
      if (hs.group === "calendar-day") continue; // keep outline clean (tabs & custom sections)
      const tp = Number(hs.targetPage);
      if (tp > totalPages || (hs.scope === "single" && hs.sourcePage > totalPages) ||
          (hs.scope === "range" && ruleRanges(hs,sourcePageCount).every(([start]) => start > totalPages))) continue;
      const key = `${tp}:${hs.label}`;
      if (!seen.has(String(tp)) && !seen.has(key)) {
        seen.add(String(tp));
        outlineEntries.push({ title: `${hs.label} (Page ${tp})`, targetPage: tp });
      }
    }

    if (outlineEntries.length > 0) {
      outlinesId = alloc();
      const itemIds = outlineEntries.map(() => alloc());
      outlineCount = itemIds.length;

      for (let i = 0; i < outlineEntries.length; i++) {
        const entry = outlineEntries[i];
        const targetObjId = outputPageIds[entry.targetPage - 1];
        const itemDict = new Map();
        itemDict.set("Title", { type: "string", value: entry.title });
        itemDict.set("Parent", { type: "ref", obj: outlinesId, gen: 0 });
        if (i > 0) itemDict.set("Prev", { type: "ref", obj: itemIds[i - 1], gen: 0 });
        if (i + 1 < itemIds.length) itemDict.set("Next", { type: "ref", obj: itemIds[i + 1], gen: 0 });
        itemDict.set("Dest", {
          type: "array",
          items: [
            { type: "ref", obj: targetObjId, gen: 0 },
            { type: "name", value: "XYZ" },
            null,
            null,
            null,
          ],
        });
        objects.set(itemIds[i], serializePdfObjectBytes({ type: "dict", entries: itemDict }));
      }

      const rootOutlines = new Map();
      rootOutlines.set("Type", { type: "name", value: "Outlines" });
      rootOutlines.set("First", { type: "ref", obj: itemIds[0], gen: 0 });
      rootOutlines.set("Last", { type: "ref", obj: itemIds[itemIds.length - 1], gen: 0 });
      rootOutlines.set("Count", itemIds.length);
      objects.set(outlinesId, serializePdfObjectBytes({ type: "dict", entries: rootOutlines }));
    }
  }

  // Pages root
  const pagesDict = new Map();
  pagesDict.set("Type", { type: "name", value: "Pages" });
  pagesDict.set("Kids", {
    type: "array",
    items: outputPageIds.map((id) => ({ type: "ref", obj: id, gen: 0 })),
  });
  pagesDict.set("Count", totalPages);
  objects.set(pagesId, serializePdfObjectBytes({ type: "dict", entries: pagesDict }));

  // Catalog
  const catalogDict = new Map();
  catalogDict.set("Type", { type: "name", value: "Catalog" });
  catalogDict.set("Pages", { type: "ref", obj: pagesId, gen: 0 });
  if (outlinesId) {
    catalogDict.set("Outlines", { type: "ref", obj: outlinesId, gen: 0 });
    catalogDict.set("PageMode", { type: "name", value: "UseOutlines" });
  }
  objects.set(catalogId, serializePdfObjectBytes({ type: "dict", entries: catalogDict }));

  // Info
  const infoDict = new Map();
  infoDict.set("Title", { type: "string", value: config.title || "TabLinkPDF Hyperlinked Planner" });
  infoDict.set("Producer", { type: "string", value: "TabLinkPDF Zero-Upload Studio" });
  infoDict.set("Creator", { type: "string", value: "TabLinkPDF Browser Engine" });
  objects.set(infoId, serializePdfObjectBytes({ type: "dict", entries: infoDict }));

  // Assemble final binary PDF 1.4 file with exact byte-offset xref table
  const maxId = nextObjId - 1;
  const chunks = [];
  let cursor = 0;

  function pushBytes(b) {
    chunks.push(b);
    cursor += b.length;
  }

  pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const offsets = new Int32Array(maxId + 1);
  for (let id = 1; id <= maxId; id++) {
    offsets[id] = cursor;
    const body = objects.get(id) || latin1ToBytes("null");
    pushBytes(latin1ToBytes(`${id} 0 obj\n`));
    pushBytes(body);
    pushBytes(latin1ToBytes("\nendobj\n"));
  }

  const xrefOffset = cursor;
  let xrefText = `xref\n0 ${maxId + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= maxId; id++) {
    xrefText += String(offsets[id]).padStart(10, "0") + " 00000 n \n";
  }
  xrefText += `trailer\n<< /Size ${maxId + 1} /Root ${catalogId} 0 R /Info ${infoId} 0 R >>\n`;
  xrefText += `startxref\n${xrefOffset}\n%%EOF\n`;
  pushBytes(latin1ToBytes(xrefText));

  const outBytes = new Uint8Array(cursor);
  let writePos = 0;
  for (const c of chunks) {
    outBytes.set(c, writePos);
    writePos += c.length;
  }

  return {
    bytes: outBytes,
    stats: {
      pageCount: totalPages,
      linkCount,
      outlineCount,
      strippedExistingLinks,
      keptExistingLinks,
      retargetedLinks,
      omittedExistingLinks,
      normalizedRotatedPages,
      normalizedCropBoxPages,
      byteLength: outBytes.length,
    },
  };
}

// ============================================================================
// 7. 1-Click Bulk Hyperlink Presets (Tabs, Calendar Grid, Back-to-Index)
// ============================================================================

export function detectMonthTargetPages(mergedPages) {
  // A repeated sidebar is not a month heading. Only use a distinct title
  // on one page. Leave ambiguous months empty for the designer to set.
  const candidates = MONTH_NAMES.map(() => []);
  const names = MONTH_NAMES.map(name => name.toUpperCase());
  const title = /^(?:(?:19|20|21)\d{2} )?([A-Z]+)(?: (?:19|20|21)\d{2})?(?:\s*(?:[-–—:·|]\s*)?(?:MONTHLY )?(?:CALENDAR|OVERVIEW|PLAN|PLANNER))?$/;
  for (let i = 0; i < mergedPages.length; i++) {
    let rows;
    try {
      rows = extractPreviewCommands(mergedPages[i]).commands.filter(c => c.type === "text" && c.text.trim());
    } catch { continue; }
    const largest = rows.reduce((v,r) => Math.max(v, Math.abs(r.fontSize)),0);
    if (!largest || !Number.isFinite(largest)) continue;
    const matches = new Set();
    for (const row of rows) {
      if (Math.abs(row.fontSize) < largest * 0.85) continue;
      const text = row.text.trim().replace(/\s+/g," ").toUpperCase();
      const label = title.exec(text)?.[1];
      let m = names.indexOf(label);
      if (m < 0 && label) m = MONTH_LABELS.indexOf(label);
      if (m >= 0) matches.add(m);
    }
    if (matches.size === 1) candidates[[...matches][0]].push(i + 1);
  }
  return candidates.map(hits => hits.length === 1 ? hits[0] : null);
}

export function generateSidebarTabsPreset(options = {}) {
  const totalPages = Math.max(1, Number(options.totalPages) || 20);
  const count = Math.max(1, Math.min(36, Number(options.count) || 12));
  const edge = options.edge || "right";
  const startPage = Math.max(1, Math.min(totalPages, Number(options.startPage) || 2));

  // Default band aligns pixel-perfectly with 792x612 landscape planner tabs (x=724..784, y=42..570)
  const band = options.band || (
    edge === "right"
      ? { x: 724 / 792, y: 42 / 612, w: 60 / 792, h: 528 / 612 }
      : edge === "left"
      ? { x: 8 / 792, y: 42 / 612, w: 60 / 792, h: 528 / 612 }
      : { x: 48 / 792, y: 8 / 612, w: 660 / 792, h: 42 / 612 }
  );

  const detectedMonths =
    count === 12 && Array.isArray(options.mergedPages) &&
    !(Array.isArray(options.targetPages) && MONTH_NAMES.every((_,i) => options.targetPages[i]))
      ? detectMonthTargetPages(options.mergedPages)
      : null;

  const hotspots = [];
  for (let i = 0; i < count; i++) {
    const label =
      options.labels?.[i] ||
      (count === 12 ? MONTH_LABELS[i] : count === 4 ? `Q${i + 1}` : `TAB ${i + 1}`);

    let targetPage;
    if (Array.isArray(options.targetPages) && options.targetPages[i]) {
      targetPage = Math.max(1, Math.min(totalPages, Number(options.targetPages[i])));
    } else if (detectedMonths && detectedMonths[i]) {
      targetPage = detectedMonths[i];
    } else if (typeof options.step === "number" && options.step > 0) {
      targetPage = Math.max(1, Math.min(totalPages, startPage + i * options.step));
    } else if (detectedMonths) {
      // Equally spaced page numbers can pass a PDF link audit while opening
      // the wrong month. Never silently use them for a real monthly layout.
      targetPage = null;
    } else {
      const span = Math.max(1, totalPages - startPage);
      targetPage = Math.min(totalPages, startPage + Math.round((i * span) / Math.max(1, count - 1)));
    }

    const rect =
      edge === "top"
        ? {
            x: band.x + (i * band.w) / count,
            y: band.y,
            w: band.w / count,
            h: band.h,
          }
        : {
            x: band.x,
            y: band.y + (i * band.h) / count,
            w: band.w,
            h: band.h / count,
          };

    hotspots.push({
      id: `tab-${i + 1}`,
      label,
      group: "sidebar-tab",
      scope: "all",
      targetPage,
      outline: true,
      ...rect,
    });
  }
  return hotspots;
}

export function generateCalendarGridPreset(options = {}) {
  const totalPages = Math.max(1, Number(options.totalPages) || 20);
  const sourcePage = Math.max(1, Math.min(totalPages, Number(options.sourcePage) || 2));
  const cols = Number(options.cols) || 7;
  const rows = Number(options.rows) || 5;
  const startWeekdayOffset = Math.max(0, Math.min(6, options.startWeekdayOffset ?? 4)); // Jan 1 2027 = Fri
  const daysInMonth = Math.max(1, Math.min(31, Number(options.daysInMonth) || 31));
  const firstTargetPage = Math.max(1, Math.trunc(Number(options.firstTargetPage) || 3));

  // Default grid matches Page 2 of 2027 Demo Planner (x=54..705, y=122..542)
  const gridRect = options.gridRect || {
    x: 54 / 792,
    y: 122 / 612,
    w: 651 / 792,
    h: 420 / 612,
  };

  const cellW = gridRect.w / cols;
  const cellH = gridRect.h / rows;
  const hotspots = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const cellIdx = startWeekdayOffset + (day - 1);
    const r = Math.floor(cellIdx / cols);
    const c = cellIdx % cols;
    if (r >= rows) break;

    const targetPage = firstTargetPage + (day - 1);
    if (targetPage > totalPages) break;
    hotspots.push({
      id: `cal-p${sourcePage}-d${day}`,
      label: `Day ${day}`,
      group: "calendar-day",
      scope: "single",
      sourcePage,
      targetPage,
      outline: false,
      x: gridRect.x + c * cellW,
      y: gridRect.y + r * cellH,
      w: cellW,
      h: cellH,
    });
  }
  return hotspots;
}

export function generateBackToIndexPreset(options = {}) {
  const totalPages = Math.max(1, Number(options.totalPages) || 20);
  const targetPage = Math.max(1, Math.min(totalPages, Number(options.targetPage) || 1));
  // Matches HOME / INDEX button (48..146 x 26..66 -> 98x40pt >= 36pt!)
  const rect = options.rect || {
    x: 48 / 792,
    y: 26 / 612,
    w: 98 / 792,
    h: 40 / 612,
  };
  return [
    {
      id: "stamp-back-to-index",
      label: "HOME / INDEX",
      group: "back-to-index",
      scope: totalPages > 1 ? "range" : "single",
      sourcePage: 1,
      pageRange: [2, totalPages],
      targetPage,
      outline: false,
      ...rect,
    },
  ];
}

// ============================================================================
// 8. Free GoodNotes Broken-Link Auditor
// ============================================================================

function computeOverlapRatio(a, b) {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  if (x2 <= x1 || y2 <= y1) return 0;
  const inter = (x2 - x1) * (y2 - y1);
  const minArea = Math.min(a.w * a.h, b.w * b.h);
  return minArea > 0 ? inter / minArea : 0;
}

export function auditDocument(mergedPages, pendingHotspots = [], options = {}) {
  const includeExisting = options.includeExisting !== false;
  const totalPages = mergedPages.length;
  const brokenLinks = [];
  const smallTouchTargets = [];
  const overlappingLinks = [];
  let overlapLimitReached = false;
  const geometryNotes = [];
  let totalLinks = 0;

  for (let i = 0; i < totalPages; i++) {
    const page = mergedPages[i];
    const pageNumber = i + 1;

    if (page.rotate !== 0 || page.hasNonZeroCropOrigin) {
      geometryNotes.push({
        pageNumber,
        rotate: page.rotate,
        cropBox: page.cropBox,
        message: `The preview accounts for ${page.rotate}° rotation and the visible page area. Check the exported links in your reader.`,
      });
    }

    // Bound the detailed report even for a document with thousands of
    // coincident links. Neighbouring cells share a set of candidate pairs.
    const cells = new Map();
    function checkOverlap(entry) {
      if (overlapLimitReached || !(entry.w > 0 && entry.h > 0)) return;
      const cell = value => Math.max(0, Math.min(15, Math.floor(value * 16)));
      const candidates = new Set();
      for (let x = cell(entry.x); x <= cell(entry.x + entry.w); x++) {
        for (let y = cell(entry.y); y <= cell(entry.y + entry.h); y++) {
          const key = y * 16 + x;
          if (!cells.has(key)) cells.set(key, []);
          const bucket = cells.get(key);
          for (const prev of bucket) candidates.add(prev);
          bucket.push(entry);
        }
      }
      for (const prev of candidates) {
        const ratio = computeOverlapRatio(prev, entry);
        if (ratio <= 0.35 + 1e-10) continue;
        if (overlappingLinks.length === 150) {
          overlapLimitReached = true;
          return;
        }
        const overlapPct = Math.round(ratio * 100);
        overlappingLinks.push({ pageNumber, a:prev.label, b:entry.label, overlapPct,
          originalIndices:[prev.originalIndex, entry.originalIndex].filter(Number.isInteger),
          reason:prev.label + " and " + entry.label + " share " + overlapPct + "% of the smaller tap area." });
      }
    }

    if (includeExisting && Array.isArray(page.existingLinks)) {
      for (const [position,link] of page.existingLinks.entries()) {
        totalLinks++;
        const originalIndex = link.originalIndex ?? position;
        const label = "Link " + (originalIndex + 1) + (Number.isInteger(link.targetPageIndex)
          ? " → page " + (link.targetPageIndex + 1) : link.isBroken ? " (missing target)" : " (action)");
        checkOverlap({ source:"existing-pdf", label, originalIndex, ...link.visualRect });
        if (link.isBroken) {
          brokenLinks.push({
            source: "existing-pdf",
            pageNumber,
            label, originalIndex,
            reason: link.brokenReason || "Broken PDF link destination",
            rect: link.visualRect,
          });
        }
        if (link.isSmallTouchTarget) {
          smallTouchTargets.push({
            source: "existing-pdf",
            pageNumber,
            label, originalIndex,
            widthPt: link.widthPt,
            heightPt: link.heightPt,
            reason: `Touch target ${link.widthPt.toFixed(1)}×${link.heightPt.toFixed(1)}pt is below the TabLinkPDF ${MIN_TOUCH_TARGET_PT}pt guideline`,
          });
        }
      }
    }

    if (Array.isArray(pendingHotspots) && pendingHotspots.length > 0) {
      const resolved = resolveHotspotsForPage(pendingHotspots, pageNumber, totalPages, null);
      for (const hs of resolved) {
        totalLinks++;
        const widthPt = Math.round(hs.w * page.visualWidth * 100) / 100;
        const heightPt = Math.round(hs.h * page.visualHeight * 100) / 100;
        const entry = { source: "studio-hotspot", label: hs.label, x: hs.x, y: hs.y, w: hs.w, h: hs.h };

        checkOverlap(entry);

        if (!Number.isInteger(hs.targetPage) || hs.targetPage < 1 || hs.targetPage > totalPages) {
          brokenLinks.push({
            source: "studio-hotspot",
            pageNumber,
            label: hs.label,
            hotspotId: hs.id,
            reason: hs.targetPage == null ? "This link has no destination. Choose a new page or delete the link."
              : `Target page ${hs.targetPage} is outside document range (1..${totalPages})`,
            rect: entry,
          });
        }
        if (widthPt < MIN_TOUCH_TARGET_PT || heightPt < MIN_TOUCH_TARGET_PT) {
          smallTouchTargets.push({
            source: "studio-hotspot",
            pageNumber,
            label: hs.label,
            widthPt,
            heightPt,
            reason: `"${hs.label}" on Page ${pageNumber} is ${widthPt.toFixed(1)}×${heightPt.toFixed(1)}pt (< ${MIN_TOUCH_TARGET_PT}pt)`,
          });
        }
      }
    }
  }

  const penalty =
    brokenLinks.length * 25 +
    Math.min(30, smallTouchTargets.length * 8) +
    Math.min(20, overlappingLinks.length * 5);
  const healthScore = Math.max(0, 100 - penalty);

  return {
    totalPages,
    totalLinks,
    brokenLinks,
    smallTouchTargets,
    overlappingLinks,
    overlapLimitReached,
    geometryNotes,
    healthScore,
    passed: totalLinks > 0 && brokenLinks.length === 0 && smallTouchTargets.length === 0 && overlappingLinks.length === 0,
  };
}

// ============================================================================
// 9. Offline WebCrypto Ed25519 License Verification & Entitlement Gate
// ============================================================================

function hexToBytes(hex) {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function base64UrlToBytes(b64url) {
  if (!/^[A-Za-z0-9_-]+$/.test(b64url)) {
    throw new Error("Invalid base64url encoding");
  }
  const padded = b64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64url.length % 4)) % 4);
  if (typeof atob === "function") {
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(padded, "base64"));
}

async function importEd25519PublicKey(rawHex = LICENSE_PUBLIC_KEY_HEX) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("WebCrypto SubtleCrypto is unavailable in this environment.");
  }
  const rawBytes = hexToBytes(rawHex);
  try {
    return await subtle.importKey("raw", rawBytes, { name: "Ed25519" }, false, ["verify"]);
  } catch {
    // Fallback to SPKI DER wrapper (RFC 8410 prefix for Ed25519)
    const spkiPrefix = hexToBytes("302a300506032b6570032100");
    const spki = new Uint8Array(spkiPrefix.length + rawBytes.length);
    spki.set(spkiPrefix, 0);
    spki.set(rawBytes, spkiPrefix.length);
    return await subtle.importKey("spki", spki, { name: "Ed25519" }, false, ["verify"]);
  }
}

export async function verifyLicenseKey(keyString, nowDate = new Date(), publicKeyHex = LICENSE_PUBLIC_KEY_HEX) {
  try {
    if (typeof keyString !== "string") {
      return { valid: false, reason: "License key must be a string." };
    }
    const trimmed = keyString.trim();
    const match = /^(TPPRO|TPPASS)-([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(trimmed);
    if (!match) {
      return { valid: false, reason: "Invalid license key format. Expected TPPRO-... or TPPASS-..." };
    }

    const [, prefix, payloadB64, sigB64] = match;
    const sigBytes = base64UrlToBytes(sigB64);
    if (sigBytes.length !== 64) {
      return { valid: false, reason: "Invalid Ed25519 signature length." };
    }

    const signingInput = new TextEncoder().encode(`TABLINKPDF-v1:${prefix}:${payloadB64}`);
    const cryptoKey = await importEd25519PublicKey(publicKeyHex);
    const verified = await globalThis.crypto.subtle.verify(
      { name: "Ed25519" },
      cryptoKey,
      sigBytes,
      signingInput
    );

    if (!verified) {
      return { valid: false, reason: "Cryptographic Ed25519 signature verification failed." };
    }

    // Public test credentials from early releases must not confer paid access.
    // Match only those exact, signed payloads, never names, prefixes or purchase dates.
    const retired = [
      '74a7bb328c7f8103cf7078801898ed0ac72f2fb49da05583a5b4d4f7e15163a0',
      'c560affca84bc26590dbe5cbc37977e87b6ad5a63abdde835a02528b175ec601',
      'd5fe7991cdf0e8a5bafa2c7d8ab404df652c90f2d1be10a953f83e1589764bce',
    ];
    const fingerprint = new Uint8Array(await globalThis.crypto.subtle.digest(
      'SHA-256', new TextEncoder().encode(payloadB64)
    ));
    if (retired.includes(Array.from(fingerprint, octet => octet.toString(16).padStart(2, '0')).join(''))) {
      return { valid: false, reason: 'This published test credential cannot activate a purchase. Please use your receipt.', payload: null };
    }

    const payloadBytes = base64UrlToBytes(payloadB64);
    const payload = JSON.parse(new TextDecoder().decode(payloadBytes));

    if (payload.v !== 1 || !payload.plan || !payload.exp) {
      return { valid: false, reason: "Malformed license payload." };
    }
    if (prefix === "TPPRO" && payload.plan !== "shop_pro") {
      return { valid: false, reason: "Prefix/plan mismatch." };
    }
    if (prefix === "TPPASS" && payload.plan !== "single_pass") {
      return { valid: false, reason: "Prefix/plan mismatch." };
    }

    const todayIso = nowDate.toISOString().slice(0, 10);
    if (payload.validUntil !== undefined && !(Date.parse(payload.validUntil) > nowDate.getTime())) {
      return {valid:false, reason:"This planner pass has expired."};
    }
    if (String(payload.exp) < todayIso) {
      return { valid: false, reason: `License expired on ${payload.exp}.` };
    }

    return {
      valid: true,
      prefix,
      plan: payload.plan,
      planLabel: payload.plan === "shop_pro" ? "Shop Pro ($19/mo)" : "Single-Planner Pass ($15)",
      holder: payload.holder || "Licensed Creator",
      exp: payload.exp,
      validUntil: payload.validUntil,
      id: payload.id || "UNKNOWN",
    };
  } catch (err) {
    return { valid: false, reason: err?.message || "License verification error." };
  }
}

export function checkExportEntitlement({ pageCount = 0, tabCount = 0, feature = "full_export" }, licenseStatus = null) {
  const isLicensed = Boolean(licenseStatus?.valid &&
    (licenseStatus.validUntil === undefined || Date.parse(licenseStatus.validUntil) > Date.now()));

  if (feature === "audit" || feature === "simulator" || feature === "free_test_export") {
    return { allowed: true, tier: isLicensed ? licenseStatus.plan : "free" };
  }

  if (feature === "json_preset_export") {
    if (isLicensed && licenseStatus.plan === "shop_pro") {
      return { allowed: true, tier: "shop_pro" };
    }
    return {
      allowed: false,
      code: "PRO_ONLY_FEATURE",
      reason: "JSON Tab-Layout Preset Export is included in Shop Pro ($19/mo) for multi-colorway Etsy shops.",
    };
  }

  // Full PDF export
  if (isLicensed) {
    return { allowed: true, tier: licenseStatus.plan };
  }

  if (pageCount <= FREE_LIMITS.maxPages && tabCount <= FREE_LIMITS.maxTabs) {
    return { allowed: true, tier: "free" };
  }

  return {
    allowed: false,
    code: "FREE_LIMIT_EXCEEDED",
    reason: `Free tier exports up to ${FREE_LIMITS.maxPages} pages & ${FREE_LIMITS.maxTabs} tabs. Your planner has ${pageCount} pages & ${tabCount} tabs — export a Free 15-Page iPad Test PDF first, or unlock Full Export!`,
    limits: { ...FREE_LIMITS },
    actual: { pageCount, tabCount },
  };
}

// ============================================================================
// 10. JSON Tab-Layout Presets (Multi-Colorway Shop Pro Feature)
// ============================================================================

export function exportLayoutPresetJson(hotspots, metadata = {}, licenseStatus = null) {
  const check = checkExportEntitlement({ feature: "json_preset_export" }, licenseStatus);
  if (!check.allowed) {
    throw new Error(check.reason);
  }
  if (hotspots.some(h => !Number.isSafeInteger(h.targetPage) || h.targetPage < 1)) {
    throw new Error("Choose a destination for every link in Link Audit before saving this layout.");
  }
  // Older readers have no way to express a split range. Only opt into
  // v2 when needed so they can reject such a file instead of widening it.
  const payload = {
    schema: hotspots.some(h => h.pageRanges) ? "tablinkpdf-layout-v2" : "tablinkpdf-layout-v1",
    exportedAt: new Date().toISOString(),
    name: metadata.name || "2027 Planner Tab Layout",
    hotspots: hotspots.map((h) => ({
      id: h.id,
      label: h.label,
      group: h.group || "custom",
      scope: h.scope || "all",
      sourcePage: h.sourcePage ?? null,
      pageRange: h.pageRange ?? null,
      pageRanges: h.pageRanges,
      targetPage: h.targetPage,
      outline: h.outline !== false,
      x: Math.round(h.x * 100000) / 100000,
      y: Math.round(h.y * 100000) / 100000,
      w: Math.round(h.w * 100000) / 100000,
      h: Math.round(h.h * 100000) / 100000,
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function importLayoutPresetJson(jsonText) {
  const parsed = JSON.parse(jsonText);
  if (!parsed || !["tablinkpdf-layout-v1","tablinkpdf-layout-v2"].includes(parsed.schema) || !Array.isArray(parsed.hotspots)) {
    throw new Error("Choose a TabLinkPDF layout file (v1 or v2).");
  }
  const ids = new Set();
  const positive = n => Number.isSafeInteger(Number(n)) && Number(n) > 0;
  const validRange = pair => Array.isArray(pair) && pair.length === 2 &&
    pair.every(positive) && Number(pair[0]) <= Number(pair[1]);
  for (const [i,h] of parsed.hotspots.entries()) {
    const id = String(h.id || `imported-${i + 1}`);
    if (ids.has(id)) throw new Error("Two rules have the same ID. Check the original layout.");
    ids.add(id);
    if (!positive(h.targetPage) || (h.scope === "single" && !positive(h.sourcePage))) {
      throw new Error("Missing or invalid page number in rule " + (i + 1) + ".");
    }
    if (h.pageRanges != null) {
      if (parsed.schema !== "tablinkpdf-layout-v2" || h.scope !== "range" || h.pageRange != null ||
          !Array.isArray(h.pageRanges) || !h.pageRanges.length || !h.pageRanges.every(validRange) ||
          h.pageRanges.some((pair,j) => j && Number(pair[0]) <= Number(h.pageRanges[j-1][1]))) {
        throw new Error("Invalid page ranges in rule " + (i + 1) + ".");
      }
    } else if (h.scope === "range" && !validRange(h.pageRange)) {
      throw new Error("Invalid page range in rule " + (i + 1) + ".");
    }
  }
  return parsed.hotspots.map((h, i) => ({
    id: String(h.id || `imported-${i + 1}`),
    label: String(h.label || `Link ${i + 1}`),
    group: String(h.group || "custom"),
    scope: ["all", "single", "range"].includes(h.scope) ? h.scope : "all",
    sourcePage: h.sourcePage ? Number(h.sourcePage) : 1,
    pageRange: Array.isArray(h.pageRange) && h.pageRange.length === 2 ? h.pageRange.map(Number) : undefined,
    pageRanges: h.pageRanges?.map(pair => pair.map(Number)),
    targetPage: Number(h.targetPage),
    outline: h.outline !== false,
    x: Number(h.x) || 0,
    y: Number(h.y) || 0,
    w: Number(h.w) || 0.08,
    h: Number(h.h) || 0.08,
  }));
}
