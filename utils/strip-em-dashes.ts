/**
 * Removes em dashes from text shown to users (RoundFit copy never uses them).
 *
 *   "Water's been light — you're at 0%"  ->  "Water's been light, you're at 0%"
 *   "5 — 7"                              ->  "5–7"   (number ranges get an en dash)
 *   "—"                                  ->  "–"     (a lone "no value" placeholder)
 *
 * Safe to call on any string, including AI output; text without an em dash is
 * returned unchanged.
 */
export function stripEmDashes(text: string): string {
  if (!text.includes('—')) return text;
  return text
    .replace(/^\s*—\s*$/, '–') // lone placeholder
    .replace(/(\d)\s*—\s*(\d)/g, '$1–$2') // number ranges
    .replace(/\s*—\s*/g, ', ') // clause break -> comma
    .replace(/,\s*([.,;:!?])/g, '$1') // no ", ." left behind
    .replace(/^,\s*/, '') // nor a leading comma
    .replace(/,\s*$/, ''); // nor a trailing one
}
