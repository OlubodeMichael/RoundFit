/**
 * Free Pro uses left for a non-subscriber (FREE_USES in the backend).
 *
 * A non-subscriber may use every Pro feature until they have spent 3 free uses.
 * Only actions they start spend one (a photo scan, a barcode scan, logging a food
 * from search), and the backend is the only counter: it takes the use when the
 * request succeeds and answers 403 `upgrade_required` once none are left. This
 * store just mirrors that count so `useProAccess` knows what to lock, and nothing
 * in the UI shows it.
 *
 * Module state rather than React state so `food-context` and `utils/api` can
 * update it without a provider in between.
 */
import { useSyncExternalStore } from 'react';

import { apiFetch, onUpgradeRequired } from '@/utils/api';

export type FreeUsesStatus = 'idle' | 'ready' | 'error';

export interface FreeUsesState {
  /** `idle` before the first read, `error` when the last read failed. */
  status: FreeUsesStatus;
  /** Uses left, or null when unknown. */
  remaining: number | null;
}

const IDLE: FreeUsesState = { status: 'idle', remaining: null };

let state: FreeUsesState = IDLE;
const listeners = new Set<() => void>();
// Bumped on reset so a read that started before sign-out cannot land after it.
let generation = 0;

function set(next: FreeUsesState) {
  state = next;
  listeners.forEach((l) => l());
}

/** Re-read the count from the backend. Safe to call often. */
export async function refreshFreeUses(): Promise<void> {
  const gen = generation;
  try {
    const { ok, body } = await apiFetch('/subscriptions/free-uses');
    if (gen !== generation) return;
    if (ok && typeof body.remaining === 'number') {
      set({ status: 'ready', remaining: body.remaining });
    } else if (state.status !== 'ready') {
      set({ status: 'error', remaining: null });
    }
  } catch {
    if (gen === generation && state.status !== 'ready') set({ status: 'error', remaining: null });
  }
}

/** The backend refused a Pro request: no free uses are left. */
export function markFreeUsesExhausted() {
  set({ status: 'ready', remaining: 0 });
}

/** Forget the count (sign-out, account switch). */
export function resetFreeUses() {
  generation += 1;
  set(IDLE);
}

export function getFreeUses(): FreeUsesState {
  return state;
}

export function useFreeUses(): FreeUsesState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getFreeUses,
    getFreeUses,
  );
}

// Any Pro route answering `upgrade_required` means the local count was stale.
onUpgradeRequired(markFreeUsesExhausted);
