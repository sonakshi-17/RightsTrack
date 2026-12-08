import { calculateRoyalty } from '../src/royalties/allocation';
import { utcMonth } from '../src/royalties/royalty-service';

const split = (shares: Record<string, string>) =>
  Object.entries(shares).map(([rightsHolderId, sharePercent]) => ({
    rightsHolderId,
    sharePercent,
  }));

describe('royalty allocation', () => {
  it('uses the rounded royalty pool to allocate a percentage of the gross', () => {
    expect(
      calculateRoyalty('1250.00', '12.50', split({ a: '60', b: '40' })),
    ).toEqual({
      pool: '156.25',
      allocations: [
        { rightsHolderId: 'a', amountDue: '93.75' },
        { rightsHolderId: 'b', amountDue: '62.50' },
      ],
    });
  });

  it.each([
    ['49', '0.00'],
    ['50', '0.01'],
    ['99', '0.01'],
  ])('rounds a one-cent gross at %s%%', (rate, pool) => {
    expect(calculateRoyalty('0.01', rate, split({ a: '100' })).pool).toBe(pool);
  });

  it('awards leftover cents by largest remainder', () => {
    expect(
      calculateRoyalty('0.02', '100', split({ a: '20', b: '30', c: '50' }))
        .allocations,
    ).toEqual([
      { rightsHolderId: 'a', amountDue: '0.00' },
      { rightsHolderId: 'b', amountDue: '0.01' },
      { rightsHolderId: 'c', amountDue: '0.01' },
    ]);
  });

  it('breaks ties by holder ID with no dependence on input order', () => {
    const first = calculateRoyalty('0.01', '100', split({ b: '50', a: '50' }));
    expect(first).toEqual(
      calculateRoyalty('0.01', '100', split({ a: '50', b: '50' })),
    );
    expect(first.allocations[0]?.amountDue).toBe('0.01');
    expect(first.allocations[1]?.amountDue).toBe('0.00');
  });

  it('handles zero pools and shares', () => {
    expect(calculateRoyalty('0.00', '75', split({ a: '100', b: '0' }))).toEqual(
      {
        pool: '0.00',
        allocations: [
          { rightsHolderId: 'a', amountDue: '0.00' },
          { rightsHolderId: 'b', amountDue: '0.00' },
        ],
      },
    );
  });

  it('keeps the largest numeric(12,2) value exact', () => {
    const result = calculateRoyalty(
      '9999999999.99',
      '100',
      split({ a: '50', b: '50' }),
    );
    expect(result.pool).toBe('9999999999.99');
    expect(result.allocations.map((share) => share.amountDue)).toEqual([
      '5000000000.00',
      '4999999999.99',
    ]);
  });

  it('refuses to allocate an incomplete or overallocated split', () => {
    expect(() =>
      calculateRoyalty('100.00', '15', split({ a: '99.99' })),
    ).toThrow('exactly 100%');
    expect(() =>
      calculateRoyalty('100.00', '15', split({ a: '50.01', b: '50' })),
    ).toThrow('exactly 100%');
  });
});

it('uses UTC month boundaries including leap day', () => {
  expect(utcMonth(new Date('2024-02-29T01:00:00Z'))).toEqual({
    today: '2024-02-29',
    from: '2024-02-01',
    to: '2024-02-29',
  });
});
