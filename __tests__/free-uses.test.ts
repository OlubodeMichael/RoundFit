const apiFetch = jest.fn();
let upgradeListener: (() => void) | null = null;

jest.mock('@/utils/api', () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
  onUpgradeRequired: (l: () => void) => {
    upgradeListener = l;
    return () => {};
  },
}));

import {
  getFreeUses,
  markFreeUsesExhausted,
  refreshFreeUses,
  resetFreeUses,
} from '@/utils/free-uses';

beforeEach(() => {
  apiFetch.mockReset();
  resetFreeUses();
});

describe('free uses store', () => {
  it('starts idle with no count', () => {
    expect(getFreeUses()).toEqual({ status: 'idle', remaining: null });
  });

  it('mirrors the backend count', async () => {
    apiFetch.mockResolvedValue({ ok: true, status: 200, body: { limit: 3, used: 1, remaining: 2 } });
    await refreshFreeUses();
    expect(apiFetch).toHaveBeenCalledWith('/subscriptions/free-uses');
    expect(getFreeUses()).toEqual({ status: 'ready', remaining: 2 });
  });

  it('reports error when the first read fails, so Pro surfaces open', async () => {
    apiFetch.mockResolvedValue({ ok: false, status: 503, body: {} });
    await refreshFreeUses();
    expect(getFreeUses().status).toBe('error');
  });

  it('keeps the last known count when a later read fails', async () => {
    apiFetch.mockResolvedValueOnce({ ok: true, status: 200, body: { remaining: 0 } });
    await refreshFreeUses();
    apiFetch.mockRejectedValueOnce(new Error('offline'));
    await refreshFreeUses();
    expect(getFreeUses()).toEqual({ status: 'ready', remaining: 0 });
  });

  it('locks at once when the backend answers upgrade_required', () => {
    expect(upgradeListener).not.toBeNull();
    upgradeListener!();
    expect(getFreeUses()).toEqual({ status: 'ready', remaining: 0 });
  });

  it('ignores a read that started before sign-out', async () => {
    let resolve!: (v: unknown) => void;
    apiFetch.mockReturnValue(new Promise((r) => { resolve = r; }));
    const pending = refreshFreeUses();
    resetFreeUses();
    resolve({ ok: true, status: 200, body: { remaining: 3 } });
    await pending;
    expect(getFreeUses()).toEqual({ status: 'idle', remaining: null });
  });

  it('markFreeUsesExhausted sets remaining to 0', () => {
    markFreeUsesExhausted();
    expect(getFreeUses().remaining).toBe(0);
  });
});
