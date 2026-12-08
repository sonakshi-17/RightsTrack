import { findOverlap } from '../src/rights/overlap';

const existing = {
  id: 'right-1',
  titleId: 'title-1',
  territory: 'US',
  startDate: '2026-02-01',
  endDate: '2026-02-10',
  exclusive: true,
};

describe('exclusive overlap rule', () => {
  it.each([
    [
      'disjoint range after',
      { startDate: '2026-02-12', endDate: '2026-03-01' },
      false,
    ],
    [
      'next-day adjacency',
      { startDate: '2026-02-11', endDate: '2026-03-01' },
      false,
    ],
    [
      'previous-day adjacency',
      { startDate: '2026-01-01', endDate: '2026-01-31' },
      false,
    ],
    [
      'same-day start boundary',
      { startDate: '2026-02-10', endDate: '2026-03-01' },
      true,
    ],
    [
      'same-day end boundary',
      { startDate: '2026-01-01', endDate: '2026-02-01' },
      true,
    ],
    [
      'contained range',
      { startDate: '2026-02-02', endDate: '2026-02-05' },
      true,
    ],
    ['different country', { territory: 'GB' }, false],
    ['different title', { titleId: 'title-2', territory: 'WORLD' }, false],
    ['WORLD against a specific territory', { territory: 'WORLD' }, true],
    ['non-exclusive against an exclusive right', { exclusive: false }, true],
  ] as const)('%s', (_label, changes, conflict) => {
    expect(Boolean(findOverlap({ ...existing, ...changes }, [existing]))).toBe(
      conflict,
    );
  });

  it('matches a specific territory against WORLD in the other direction', () => {
    const worldwide = { ...existing, territory: 'WORLD', exclusive: false };
    expect(findOverlap(existing, [worldwide])).toBe(worldwide);
  });

  it('allows overlapping non-exclusive rights, including WORLD', () => {
    expect(
      findOverlap({ ...existing, exclusive: false }, [
        { ...existing, territory: 'WORLD', exclusive: false },
      ]),
    ).toBeUndefined();
  });

  it('excludes the updated right while still finding other conflicts', () => {
    const second = { ...existing, id: 'right-2' };
    expect(findOverlap(existing, [existing], existing.id)).toBeUndefined();
    expect(findOverlap(existing, [existing, second], existing.id)).toBe(second);
  });
});
