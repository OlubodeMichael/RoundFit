import { Image, type ImageStyle } from 'expo-image';
import { useMemo, useState } from 'react';
import type { StyleProp } from 'react-native';
import { localMealPhotoUri, remoteThumbUrl } from '@/utils/meal-photo-store';

/**
 * A meal's photo, from the cheapest source available:
 * 1. the copy saved on this device when the photo was taken (instant, offline),
 * 2. the small remote thumbnail (list rows only),
 * 3. the full remote photo (also the fallback when no thumbnail exists).
 * Remote images stay in expo-image's disk cache after the first load.
 */
export function MealPhoto({
  mealId,
  imageUrl,
  variant = 'thumb',
  style,
}: {
  mealId?: string;
  imageUrl?: string;
  variant?: 'thumb' | 'full';
  style: StyleProp<ImageStyle>;
}) {
  const [thumbFailed, setThumbFailed] = useState(false);

  const source = useMemo(() => {
    if (imageUrl?.startsWith('file://')) return imageUrl;
    const local = localMealPhotoUri(mealId);
    if (local) return local;
    const thumb = variant === 'thumb' && !thumbFailed ? remoteThumbUrl(imageUrl) : null;
    return thumb ?? imageUrl ?? null;
  }, [mealId, imageUrl, variant, thumbFailed]);

  if (!source) return null;
  const isThumbAttempt = variant === 'thumb' && !thumbFailed && source === remoteThumbUrl(imageUrl);

  return (
    <Image
      source={source}
      style={style}
      contentFit="cover"
      cachePolicy="memory-disk"
      transition={150}
      recyclingKey={mealId}
      onError={isThumbAttempt ? () => setThumbFailed(true) : undefined}
    />
  );
}
