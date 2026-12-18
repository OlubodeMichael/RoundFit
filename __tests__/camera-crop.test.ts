import { previewBoxToPhotoCrop } from '@/utils/camera-crop';

describe('previewBoxToPhotoCrop', () => {
  it('maps a centred box on a cover-scaled portrait preview', () => {
    // 3000x4000 photo shown in a 300x500 view: scale = max(0.1, 0.125) = 0.125,
    // shown 375 wide, so 37.5pt is hidden on each side.
    const crop = previewBoxToPhotoCrop(
      { width: 3000, height: 4000 },
      { width: 300, height: 500 },
      { x: 20, y: 100, width: 260, height: 260 },
    );
    expect(crop).toEqual({ originX: 460, originY: 800, width: 2080, height: 2080 });
  });

  it('clamps to the photo bounds', () => {
    const crop = previewBoxToPhotoCrop(
      { width: 1000, height: 1000 },
      { width: 100, height: 100 },
      { x: 80, y: 80, width: 50, height: 50 },
    );
    expect(crop).toEqual({ originX: 800, originY: 800, width: 200, height: 200 });
  });

  it('rejects bad sizes', () => {
    expect(previewBoxToPhotoCrop({ width: 0, height: 10 }, { width: 1, height: 1 }, { x: 0, y: 0, width: 1, height: 1 })).toBeNull();
  });
});
