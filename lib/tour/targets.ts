/**
 * Where each tour target is on screen. `<TourTarget>` registers its view here;
 * the tour measures it only when a step is about to point at it.
 *
 * One id can have several views: tab screens stay mounted, so a card used on
 * two tabs (the Readiness widget is on Home and Progress) registers twice. The
 * one actually on screen wins; hidden tabs measure as zero size.
 */
import { Dimensions, type View } from 'react-native';

import type { TargetId } from './hints';

export interface TargetRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const views = new Map<TargetId, Set<View>>();

export function registerTarget(id: TargetId, view: View) {
  let set = views.get(id);
  if (!set) {
    set = new Set();
    views.set(id, set);
  }
  set.add(view);
}

export function unregisterTarget(id: TargetId, view: View | null) {
  if (!view) return;
  views.get(id)?.delete(view);
}

function measureOne(view: View): Promise<TargetRect | null> {
  return new Promise((resolve) => {
    try {
      view.measureInWindow((x, y, width, height) => {
        resolve(width > 0 && height > 0 ? { x, y, width, height } : null);
      });
    } catch {
      resolve(null);
    }
  });
}

/** Window coordinates of the visible instance of a target, or null. */
export async function measureTarget(id: TargetId): Promise<TargetRect | null> {
  const set = views.get(id);
  if (!set || set.size === 0) return null;
  const screenW = Dimensions.get('window').width;
  const rects = await Promise.all([...set].map(measureOne));
  return rects.find((r) => r && r.x > -r.width && r.x < screenW) ?? null;
}

// ── Scrolling a target into view ───────────────────────────────────────────

export interface TourScroller {
  /** Scroll so content moves up by `dy` points (negative moves it down). */
  scrollBy: (dy: number) => void;
  scrollToTop: () => void;
}

let scroller: TourScroller | null = null;

/** The Home screen registers its ScrollView so the walkthrough can reach lower cards. */
export function registerTourScroller(s: TourScroller | null) {
  scroller = s;
}

export function getTourScroller(): TourScroller | null {
  return scroller;
}
