/**
 * [INPUT]: depends on fetchCachedFontBytesNative/fetchCachedFontTextNative/isDesktopRuntime from ../native/bridge
 * [OUTPUT]: exports ParsedFontFaceRule, parseCssFontFaces, unicodeRangeMatchesText, loadCachedCssFontSlices, and loadCachedFontFile for durable offline disk-cached webfont loading in Joka desktop
 * [POS]: CSS @font-face unicode-range slice parser and Go disk-cache loader inside src/core/, consumed by fonts.ts
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import {
  fetchCachedFontBytesNative,
  fetchCachedFontTextNative,
  isDesktopRuntime,
} from '../native/bridge';

export interface ParsedFontFaceRule {
  family: string;
  url: string;
  weight: string;
  style: string;
  unicodeRange?: string;
  ranges: Array<[number, number]>;
}

/** Parses CSS `unicode-range: U+4E00-4FFF, U+3002, U+00??` into numeric codepoint intervals. */
export function parseUnicodeRanges(raw: string | undefined): Array<[number, number]> {
  if (!raw) return [];
  const out: Array<[number, number]> = [];
  for (const token of raw.split(',')) {
    const cleaned = token.trim().replace(/^u\+/i, '');
    if (!cleaned) continue;
    if (cleaned.includes('?')) {
      const lo = Number.parseInt(cleaned.replace(/\?/g, '0'), 16);
      const hi = Number.parseInt(cleaned.replace(/\?/g, 'F'), 16);
      if (Number.isFinite(lo) && Number.isFinite(hi)) out.push([lo, hi]);
      continue;
    }
    const [a, b] = cleaned.split('-');
    const lo = Number.parseInt(a ?? '', 16);
    const hi = b ? Number.parseInt(b, 16) : lo;
    if (Number.isFinite(lo) && Number.isFinite(hi)) out.push([lo, hi]);
  }
  return out;
}

export function unicodeRangeMatchesText(
  ranges: Array<[number, number]>,
  text: string,
): boolean {
  if (ranges.length === 0) return true;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    for (const [lo, hi] of ranges) {
      if (cp >= lo && cp <= hi) return true;
    }
  }
  return false;
}

/** Extracts `@font-face` rules with resolved absolute URLs (preferring woff2 over ttf/woff). */
export function parseCssFontFaces(cssText: string, baseUrl: string): ParsedFontFaceRule[] {
  const out: ParsedFontFaceRule[] = [];
  const blockRe = /@font-face\s*\{([^}]+)\}/gi;
  let match: RegExpExecArray | null;
  while ((match = blockRe.exec(cssText)) !== null) {
    const body = match[1] ?? '';
    const famMatch = body.match(/font-family\s*:\s*["']?([^;"'\n]+)["']?/i);
    const weightMatch = body.match(/font-weight\s*:\s*([^;\n]+)/i);
    const styleMatch = body.match(/font-style\s*:\s*([^;\n]+)/i);
    const rangeMatch = body.match(/unicode-range\s*:\s*([^;\n]+)/i);

    // Collect all url(...) entries in src and prefer woff2
    const urlMatches = [...body.matchAll(/url\(\s*["']?([^)"'\s]+)["']?\s*\)/gi)].map(
      (m) => m[1] ?? '',
    );
    const pickedUrl =
      urlMatches.find((u) => /\.woff2(?:$|\?)/i.test(u)) ??
      urlMatches.find((u) => /\.(?:woff|ttf|otf)(?:$|\?)/i.test(u)) ??
      urlMatches[0];
    if (!pickedUrl || pickedUrl.startsWith('data:')) continue;

    let absUrl = pickedUrl;
    try {
      absUrl = new URL(pickedUrl, baseUrl).href;
    } catch {
      continue;
    }

    const unicodeRange = rangeMatch?.[1]?.trim();
    out.push({
      family: (famMatch?.[1] ?? '').trim().replace(/^["']|["']$/g, ''),
      url: absUrl,
      weight: (weightMatch?.[1] ?? '400').trim(),
      style: (styleMatch?.[1] ?? 'normal').trim(),
      unicodeRange,
      ranges: parseUnicodeRanges(unicodeRange),
    });
  }
  return out;
}

const cssRulesCache = new Map<string, ParsedFontFaceRule[]>();
const registeredSliceUrls = new Set<string>();

export function canUseDesktopFontCache(): boolean {
  return isDesktopRuntime() && typeof FontFace !== 'undefined';
}

/** Loads a remote single-file font via Go's durable disk cache and registers it in document.fonts. */
export async function loadCachedFontFile(
  family: string,
  fontUrl: string,
  weight: string,
): Promise<FontFace | null> {
  if (!canUseDesktopFontCache() || !/^https?:\/\//i.test(fontUrl)) return null;
  const buf = await fetchCachedFontBytesNative(fontUrl);
  if (!buf || buf.byteLength < 1024) return null;
  const face = new FontFace(family, buf, { weight, style: 'normal' });
  await face.load();
  document.fonts.add(face);
  return face;
}

/**
 * Loads only the `@font-face` unicode-range slices matching `sample` from CSS URLs,
 * caching both CSS and WOFF2 slices permanently on disk via Go's FetchCachedFont.
 */
export async function loadCachedCssFontSlices(
  cssUrls: string[],
  fallbackFamily: string,
  sample: string,
  desiredWeights: Set<number>,
): Promise<{ family: string; addedFaces: FontFace[] } | null> {
  if (!canUseDesktopFontCache()) return null;

  const allRules: ParsedFontFaceRule[] = [];
  for (const cssUrl of cssUrls) {
    let rules = cssRulesCache.get(cssUrl);
    if (!rules) {
      const cssText = await fetchCachedFontTextNative(cssUrl);
      if (!cssText) return null;
      rules = parseCssFontFaces(cssText, cssUrl);
      if (rules.length === 0) return null;
      cssRulesCache.set(cssUrl, rules);
    }
    allRules.push(...rules);
  }
  if (allRules.length === 0) return null;

  const resolvedFamily = allRules[0]?.family || fallbackFamily;
  const matchedRules = allRules.filter((r) => {
    if (!unicodeRangeMatchesText(r.ranges, sample)) return false;
    const numericW = Number.parseInt(r.weight, 10);
    if (Number.isFinite(numericW) && desiredWeights.size > 0) {
      // Allow exact weight match or accept single-weight CSS packs cleanly
      const hasAnyDesired = allRules.some((it) => desiredWeights.has(Number.parseInt(it.weight, 10)));
      if (hasAnyDesired && !desiredWeights.has(numericW)) return false;
    }
    return true;
  });

  const rulesToFetch = (matchedRules.length > 0 ? matchedRules : allRules.slice(0, 2)).filter(
    (r) => !registeredSliceUrls.has(`${resolvedFamily}|${r.weight}|${r.url}`),
  );

  const addedFaces: FontFace[] = [];
  // Fetch matched slices in bounded parallel batches (max 8 concurrent)
  const BATCH = 8;
  for (let i = 0; i < rulesToFetch.length; i += BATCH) {
    const chunk = rulesToFetch.slice(i, i + BATCH);
    const loaded = await Promise.all(
      chunk.map(async (rule) => {
        const buf = await fetchCachedFontBytesNative(rule.url);
        if (!buf || buf.byteLength < 256) return null;
        try {
          const face = new FontFace(resolvedFamily, buf, {
            weight: rule.weight,
            style: rule.style,
            unicodeRange: rule.unicodeRange,
          });
          await face.load();
          document.fonts.add(face);
          registeredSliceUrls.add(`${resolvedFamily}|${rule.weight}|${rule.url}`);
          return face;
        } catch {
          return null;
        }
      }),
    );
    for (const f of loaded) {
      if (f) addedFaces.push(f);
    }
  }

  return { family: resolvedFamily, addedFaces };
}
