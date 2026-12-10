/**
 * Topic matching for committees built in the browser, without sending any
 * text anywhere: a TF-IDF bag of words, hashed into a fixed-size vector so
 * Relate's vector index and cosine similarity work exactly as in the demo.
 *
 * It is cruder than a neural embedding, so a chair who has better scores
 * (for example from OpenReview or TPMS) can upload them in pairs.csv instead.
 */

export const TEXT_DIM = 512;
export const TEXT_MODEL = "TF-IDF, hashed to 512 dimensions, computed in the browser";

const STOP = new Set(
  (
    "a about above after again against all also am an and any are as at be because been before being below between both but by can could " +
    "did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into " +
    "is it its itself just me more most my myself no nor not now of off on once only or other our ours ourselves out over own same she should " +
    "so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were " +
    "what when where which while who whom why will with would you your yours yourself yourselves via using use used based new novel approach " +
    "approaches method methods paper study studies propose proposed show shows results result work towards toward across within without " +
    "however therefore thus also well first second two three one high low large small many much may might must per et al"
  ).split(/\s+/),
);

function stem(w: string): string {
  if (w.length > 5 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && w.endsWith("es") && !w.endsWith("ses")) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

export function tokens(text: string): string[] {
  const words =
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .match(/[a-z][a-z0-9]+(?:-[a-z0-9]+)*/g) || [];
  return words.filter((w) => w.length > 2 && !STOP.has(w)).map(stem);
}

/** Inverse document frequency over a corpus, rounded so it stores compactly. */
export function buildIdf(docs: string[][]): Record<string, number> {
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) || 0) + 1);
  const n = docs.length;
  const idf: Record<string, number> = {};
  for (const [t, c] of df) idf[t] = Math.round((Math.log((n + 1) / (c + 1)) + 1) * 1000) / 1000;
  return idf;
}

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Unit-length vector, or null when there are no usable words (a zero vector
 * has no direction, so it must not go into the vector index). Words missing
 * from the idf table get the highest weight seen.
 */
export function textVector(words: string[], idf: Record<string, number> | undefined, dim = TEXT_DIM): number[] | null {
  if (!words.length) return null;
  const tf = new Map<string, number>();
  for (const w of words) tf.set(w, (tf.get(w) || 0) + 1);
  let fallback = 1;
  if (idf) for (const x of Object.values(idf)) if (x > fallback) fallback = x;
  const v = new Array<number>(dim).fill(0);
  for (const [w, c] of tf) {
    const h = fnv1a(w);
    const weight = (1 + Math.log(c)) * (idf?.[w] ?? fallback);
    v[h % dim] += h & 0x80000000 ? -weight : weight;
  }
  const norm = Math.hypot(...v);
  if (!norm) return null;
  return v.map((x) => Math.round((x / norm) * 10_000) / 10_000);
}
