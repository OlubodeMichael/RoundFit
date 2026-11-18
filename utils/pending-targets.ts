/**
 * Daily targets the user edited on the sign-up screen, before their account
 * existed. The backend calculates its own budget at sign-up, so these are
 * saved to the profile right after the account is created.
 *
 * Two steps so an abandoned edit never leaks onto an existing account:
 *  1. `setPendingTargets` when the user edits (sign-up screen).
 *  2. `promotePendingTargets` when a NEW account is created
 *     (called from `markJustSignedUp`). Only promoted targets are applied.
 * Logging in to an existing account never promotes, so its targets are kept.
 *
 * Module state, not persisted: a cold start drops an unsaved edit.
 */

export interface PendingTargets {
  calorieBudget: number;
  proteinTarget: number;
}

let pending: PendingTargets | null = null;
let promoted = false;

export function setPendingTargets(targets: PendingTargets | null): void {
  pending = targets;
  promoted = false;
}

export function getPendingTargets(): PendingTargets | null {
  return pending;
}

/** A new account was just created: its edited targets may now be applied. */
export function promotePendingTargets(): void {
  if (pending) promoted = true;
}

/** Returns promoted targets once and clears them. */
export function consumePromotedTargets(): PendingTargets | null {
  if (!promoted || !pending) return null;
  const targets = pending;
  pending = null;
  promoted = false;
  return targets;
}

export function clearPendingTargets(): void {
  pending = null;
  promoted = false;
}
