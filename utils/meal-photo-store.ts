import { Directory, File, Paths } from 'expo-file-system';

/**
 * On-device copies of meal photos the user took. A photo is kept as
 * `meal_photos/<logId>.jpg` in the app's documents folder (not the cache, so
 * iOS does not evict it), shown instantly and offline, and never downloaded
 * again on this device. Every function swallows errors: a missing local copy
 * just falls back to the remote photo.
 */

const PENDING_PREFIX = 'pending-';
const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const PHOTO_MAX_AGE_MS = 120 * 24 * 60 * 60 * 1000;

// Created lazily: expo-file-system is unsupported on web.
let dirInstance: Directory | null = null;
function photoDir(): Directory {
  if (!dirInstance) dirInstance = new Directory(Paths.document, 'meal_photos');
  if (!dirInstance.exists) dirInstance.create({ intermediates: true });
  return dirInstance;
}

function safeName(mealId: string): string | null {
  return /^[A-Za-z0-9_-]+$/.test(mealId) ? mealId : null;
}

/** Local file URI for a logged meal's photo, or null when there is none. */
export function localMealPhotoUri(mealId: string | undefined): string | null {
  if (!mealId) return null;
  const name = safeName(mealId);
  if (!name) return null;
  try {
    const file = new File(photoDir(), `${name}.jpg`);
    return file.exists ? file.uri : null;
  } catch {
    return null;
  }
}

/** Copy a just-taken (resized) photo into the store before the meal exists. */
export function stagePendingPhoto(sourceUri: string): string | null {
  try {
    const dest = new File(photoDir(), `${PENDING_PREFIX}${Date.now()}.jpg`);
    new File(sourceUri).copy(dest);
    return dest.uri;
  } catch {
    return null;
  }
}

/** Rename a staged photo to its saved meal id once the log exists. */
export function adoptPendingPhoto(pendingUri: string, mealId: string): string | null {
  const name = safeName(mealId);
  if (!name) return null;
  try {
    const src = new File(pendingUri);
    if (!src.exists) return null;
    const dest = new File(photoDir(), `${name}.jpg`);
    if (dest.exists) dest.delete();
    src.move(dest);
    return src.uri;
  } catch {
    return null;
  }
}

export function deleteLocalFile(uri: string | null | undefined): void {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // ignore
  }
}

export function deleteLocalMealPhoto(mealId: string): void {
  deleteLocalFile(localMealPhotoUri(mealId));
}

/** Drop abandoned staged photos and copies older than ~4 months. */
export function pruneLocalMealPhotos(now = Date.now()): void {
  try {
    for (const entry of photoDir().list()) {
      if (!(entry instanceof File)) continue;
      const age = now - (entry.modificationTime ?? now);
      const limit = entry.name.startsWith(PENDING_PREFIX) ? PENDING_MAX_AGE_MS : PHOTO_MAX_AGE_MS;
      if (age > limit) entry.delete();
    }
  } catch {
    // ignore
  }
}

/**
 * Small list thumbnail stored next to an uploaded food photo
 * (`<name>.jpg` -> `<name>_thumb.jpg`). Only for our own storage URLs.
 */
export function remoteThumbUrl(imageUrl: string | undefined): string | null {
  if (!imageUrl || !imageUrl.includes('/storage/v1/object/public/food-images/')) return null;
  const [base, query] = imageUrl.split('?');
  if (/_thumb\.jpg$/.test(base)) return null;
  const thumb = base.replace(/\.(jpg|jpeg|png|webp)$/, '_thumb.jpg');
  if (thumb === base) return null;
  return query ? `${thumb}?${query}` : thumb;
}
