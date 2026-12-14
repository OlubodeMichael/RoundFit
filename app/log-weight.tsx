/**
 * Weight logging opened from the Progress tab. A root-level route so it slides
 * over Progress and back returns there. Pushing `/(tabs)/log/weight` switched
 * to the Log tab, and back then showed whatever screen that tab had open
 * (e.g. the water log). The Log tab keeps its own `/(tabs)/log/weight`.
 */
export { default } from '@/app/(tabs)/log/weight';
