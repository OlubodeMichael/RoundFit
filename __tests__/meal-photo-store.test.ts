jest.mock('expo-file-system', () => ({ Directory: class {}, File: class {}, Paths: { document: '' } }));

import { remoteThumbUrl } from '@/utils/meal-photo-store';

const BASE = 'https://x.supabase.co/storage/v1/object/public/food-images/user-1';

describe('remoteThumbUrl', () => {
  it('derives the thumbnail next to an uploaded photo', () => {
    expect(remoteThumbUrl(`${BASE}/abc.jpg`)).toBe(`${BASE}/abc_thumb.jpg`);
  });

  it('keeps a query string', () => {
    expect(remoteThumbUrl(`${BASE}/abc.jpg?v=1`)).toBe(`${BASE}/abc_thumb.jpg?v=1`);
  });

  it('ignores thumbnails, foreign URLs, local files and missing values', () => {
    expect(remoteThumbUrl(`${BASE}/abc_thumb.jpg`)).toBeNull();
    expect(remoteThumbUrl('https://images.openfoodfacts.org/p/1.jpg')).toBeNull();
    expect(remoteThumbUrl('file:///docs/meal_photos/1.jpg')).toBeNull();
    expect(remoteThumbUrl(undefined)).toBeNull();
  });
});
