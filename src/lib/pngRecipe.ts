/**
 * [INPUT]: depends on PosterInput and UserPrefs from ../core/types
 * [OUTPUT]: exports EmbeddedPngRecipe, embedRecipeInPngBytes, extractRecipeFromPngBytes, embedRecipeInPngBlob, extractRecipeFromPngBlob
 * [POS]: Excalidraw embedScene-inspired lossless PNG iTXt chunk codec — exported Joka PNGs carry their own editable text + full style prefs so dragging any local/original PNG back into Joka restores 100% of the poster (O89)
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import type { PosterInput, UserPrefs } from '../core/types';

export interface EmbeddedPngRecipe {
  v: 1;
  input: PosterInput;
  prefs: Pick<
    UserPrefs,
    'themeId' | 'fontId' | 'ratioId' | 'typography' | 'author' | 'qrCode' | 'slideFontOverrides' | 'slideOverrides'
  >;
}

const PNG_SIG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const KEYWORD = 'joka-recipe';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function isPng(bytes: Uint8Array): boolean {
  if (bytes.length < 24) return false;
  for (let i = 0; i < 8; i++) {
    if (bytes[i] !== PNG_SIG[i]) return false;
  }
  return true;
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset]! << 24) |
      (bytes[offset + 1]! << 16) |
      (bytes[offset + 2]! << 8) |
      bytes[offset + 3]!) >>>
    0
  );
}

function writeUint32BE(out: Uint8Array, offset: number, val: number): void {
  out[offset] = (val >>> 24) & 0xff;
  out[offset + 1] = (val >>> 16) & 0xff;
  out[offset + 2] = (val >>> 8) & 0xff;
  out[offset + 3] = val & 0xff;
}

/** Builds a valid PNG iTXt chunk carrying uncompressed UTF-8 JSON for `joka-recipe`. */
function buildITXtChunk(jsonText: string): Uint8Array {
  const enc = new TextEncoder();
  const keyBytes = enc.encode(KEYWORD);
  const textBytes = enc.encode(jsonText);
  // iTXt format: keyword \0 compressionFlag(0) compressionMethod(0) languageTag \0 translatedKeyword \0 text
  const dataLen = keyBytes.length + 5 + textBytes.length;
  const chunk = new Uint8Array(12 + dataLen);

  writeUint32BE(chunk, 0, dataLen);
  chunk[4] = 0x69; // i
  chunk[5] = 0x54; // T
  chunk[6] = 0x58; // X
  chunk[7] = 0x74; // t

  let p = 8;
  chunk.set(keyBytes, p);
  p += keyBytes.length;
  chunk[p++] = 0; // null separator after keyword
  chunk[p++] = 0; // compression flag = 0 (uncompressed)
  chunk[p++] = 0; // compression method = 0
  chunk[p++] = 0; // null after empty language tag
  chunk[p++] = 0; // null after empty translated keyword
  chunk.set(textBytes, p);

  const crc = crc32(chunk.subarray(4, 8 + dataLen));
  writeUint32BE(chunk, 8 + dataLen, crc);
  return chunk;
}

/** Pure byte-level PNG iTXt injector (inserts right before IEND, replaces any prior joka-recipe chunk). */
export function embedRecipeInPngBytes(
  pngBytes: Uint8Array,
  recipe: EmbeddedPngRecipe,
): Uint8Array {
  if (!isPng(pngBytes)) return pngBytes;

  const parts: Uint8Array[] = [pngBytes.subarray(0, 8)];
  const dec = new TextDecoder();
  let offset = 8;
  let inserted = false;
  const newChunk = buildITXtChunk(JSON.stringify(recipe));

  while (offset + 12 <= pngBytes.length) {
    const len = readUint32BE(pngBytes, offset);
    const total = 12 + len;
    if (offset + total > pngBytes.length) break;

    const type = String.fromCharCode(
      pngBytes[offset + 4]!,
      pngBytes[offset + 5]!,
      pngBytes[offset + 6]!,
      pngBytes[offset + 7]!,
    );

    if (type === 'iTXt') {
      const dataStart = offset + 8;
      let nul = dataStart;
      while (nul < dataStart + len && pngBytes[nul] !== 0) nul++;
      const kw = dec.decode(pngBytes.subarray(dataStart, nul));
      if (kw === KEYWORD) {
        offset += total;
        continue; // strip stale recipe chunk
      }
    }

    if (type === 'IEND' && !inserted) {
      parts.push(newChunk);
      inserted = true;
    }

    parts.push(pngBytes.subarray(offset, offset + total));
    offset += total;
  }

  if (!inserted) return pngBytes;

  const totalLen = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(totalLen);
  let cursor = 0;
  for (const p of parts) {
    out.set(p, cursor);
    cursor += p.length;
  }
  return out;
}

/** Pure byte-level PNG iTXt extractor; returns null if not a Joka recipe PNG. */
export function extractRecipeFromPngBytes(pngBytes: Uint8Array): EmbeddedPngRecipe | null {
  if (!isPng(pngBytes)) return null;
  const dec = new TextDecoder();
  let offset = 8;

  while (offset + 12 <= pngBytes.length) {
    const len = readUint32BE(pngBytes, offset);
    const total = 12 + len;
    if (offset + total > pngBytes.length) break;

    const type = String.fromCharCode(
      pngBytes[offset + 4]!,
      pngBytes[offset + 5]!,
      pngBytes[offset + 6]!,
      pngBytes[offset + 7]!,
    );

    if (type === 'iTXt' && len > KEYWORD.length + 5) {
      const dataStart = offset + 8;
      const dataEnd = dataStart + len;
      let nul = dataStart;
      while (nul < dataEnd && pngBytes[nul] !== 0) nul++;
      const kw = dec.decode(pngBytes.subarray(dataStart, nul));
      if (kw === KEYWORD) {
        // Skip: null, compFlag, compMethod, langTag\0, translatedKw\0
        let p = nul + 3;
        while (p < dataEnd && pngBytes[p] !== 0) p++;
        p++;
        while (p < dataEnd && pngBytes[p] !== 0) p++;
        p++;
        if (p < dataEnd) {
          try {
            const rawJson = dec.decode(pngBytes.subarray(p, dataEnd));
            const parsed = JSON.parse(rawJson) as Partial<EmbeddedPngRecipe>;
            if (
              parsed &&
              parsed.v === 1 &&
              parsed.input &&
              typeof parsed.input.text === 'string' &&
              parsed.prefs &&
              typeof parsed.prefs.themeId === 'string'
            ) {
              return parsed as EmbeddedPngRecipe;
            }
          } catch {
            return null;
          }
        }
      }
    }

    if (type === 'IEND') break;
    offset += total;
  }

  return null;
}

export async function embedRecipeInPngBlob(
  blob: Blob,
  recipe: EmbeddedPngRecipe,
): Promise<Blob> {
  if (blob.type && blob.type !== 'image/png') return blob;
  const buf = await blob.arrayBuffer();
  const next = embedRecipeInPngBytes(new Uint8Array(buf), recipe);
  return new Blob([next.slice().buffer], { type: 'image/png' });
}

export async function extractRecipeFromPngBlob(
  blob: Blob,
): Promise<EmbeddedPngRecipe | null> {
  try {
    const buf = await blob.arrayBuffer();
    return extractRecipeFromPngBytes(new Uint8Array(buf));
  } catch {
    return null;
  }
}
