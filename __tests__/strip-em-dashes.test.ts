import { stripEmDashes } from '@/utils/strip-em-dashes';

describe('stripEmDashes', () => {
  it('turns a clause break into a comma', () => {
    expect(stripEmDashes("Water's been light — you're at 0% of today's goal.")).toBe(
      "Water's been light, you're at 0% of today's goal.",
    );
  });

  it('handles dashes without spaces', () => {
    expect(stripEmDashes('Rest today—an easy walk is plenty.')).toBe('Rest today, an easy walk is plenty.');
  });

  it('keeps number ranges as an en dash', () => {
    expect(stripEmDashes('Aim for 45 — 60 minutes.')).toBe('Aim for 45–60 minutes.');
  });

  it('turns a lone placeholder into an en dash', () => {
    expect(stripEmDashes('—')).toBe('–');
  });

  it('leaves no stray punctuation', () => {
    expect(stripEmDashes('Go for it —.')).toBe('Go for it.');
    expect(stripEmDashes('— Start easy')).toBe('Start easy');
  });

  it('leaves text without em dashes untouched', () => {
    const s = 'Nothing to change here, 45–60 min.';
    expect(stripEmDashes(s)).toBe(s);
  });

  it('never leaves an em dash behind', () => {
    const s = 'A — B—C — 1 — 2 — end —';
    expect(stripEmDashes(s)).not.toContain('—');
  });
});
