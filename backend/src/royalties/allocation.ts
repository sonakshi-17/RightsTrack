import { decimalString, hundredths } from '../http/decimal';

type Share = { rightsHolderId: string; sharePercent: string };
const fullShare = 10_000n;

export function calculateRoyalty(
  grossRevenue: string,
  royaltyPercent: string,
  shares: readonly Share[],
) {
  const basisPoints = shares.map((share) => hundredths(share.sharePercent));
  if (basisPoints.reduce((sum, points) => sum + points, 0n) !== fullShare) {
    throw new Error('Rights-holder shares must total exactly 100%.');
  }

  // Round the pool half up to cents, then allocate the leftover cents by remainder and holder ID.
  const pool =
    (hundredths(grossRevenue) * hundredths(royaltyPercent) + fullShare / 2n) /
    fullShare;
  const byId = (
    a: Pick<Share, 'rightsHolderId'>,
    b: Pick<Share, 'rightsHolderId'>,
  ) => a.rightsHolderId.localeCompare(b.rightsHolderId, 'en');
  const allocations = shares
    .map((share, index) => {
      const numerator = pool * basisPoints[index]!;
      return {
        ...share,
        cents: numerator / fullShare,
        remainder: numerator % fullShare,
      };
    })
    .sort((a, b) =>
      a.remainder === b.remainder
        ? byId(a, b)
        : a.remainder > b.remainder
          ? -1
          : 1,
    );
  const remaining = Number(
    pool - allocations.reduce((sum, share) => sum + share.cents, 0n),
  );

  return {
    pool: decimalString(pool),
    allocations: allocations
      .map((share, index) => ({
        rightsHolderId: share.rightsHolderId,
        amountDue: decimalString(share.cents + (index < remaining ? 1n : 0n)),
      }))
      .sort(byId),
  };
}
