import type { Pool } from 'pg';
import { lockTitles, readShares } from '../catalog/catalog-repository';
import { transaction } from '../db/pool';
import { hundredths } from '../http/decimal';
import { ApiError, missing } from '../http/errors';
import { rightsRepository } from '../rights/rights-repository';
import { calculateRoyalty } from './allocation';
import { insertAllocations, royaltyRepository } from './royalty-repository';
import type { SaleInput } from './royalty-schema';

export function utcMonth(now: Date) {
  const today = now.toISOString().slice(0, 10);
  const from = `${today.slice(0, 7)}-01`;
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0))
    .toISOString()
    .slice(0, 10);
  return { today, from, to };
}

export function royaltyService(pool: Pool, now: () => Date = () => new Date()) {
  const rights = rightsRepository(pool);
  const repository = royaltyRepository(pool);

  return {
    list: repository.list,
    report: repository.report,
    async dashboard() {
      const { today, from, to } = utcMonth(now());
      return {
        ...(await repository.dashboard(today, from, to)),
        period: { from, to },
      };
    },
    create(data: SaleInput) {
      return transaction(pool, async (client) => {
        if (!(await lockTitles(client, [data.titleId]))) throw missing('Title');
        const right = await rights.lock(client, data.rightId);
        if (!right) throw missing('Right');
        if (right.titleId !== data.titleId) {
          throw new ApiError(
            422,
            'RIGHT_TITLE_MISMATCH',
            'The selected right belongs to another title.',
          );
        }
        if (
          data.periodStart < right.startDate ||
          data.periodEnd > right.endDate
        ) {
          throw new ApiError(
            422,
            'SALE_OUTSIDE_RIGHT',
            `The sales period must be within ${right.startDate} to ${right.endDate}.`,
          );
        }
        const shares = await readShares(client, data.titleId);
        if (
          shares.reduce(
            (sum, share) => sum + hundredths(share.sharePercent),
            0n,
          ) !== 10000n
        ) {
          throw new ApiError(
            422,
            'INVALID_SHARE_TOTAL',
            'Set rights-holder shares for this title to a total of 100% before recording sales.',
          );
        }
        const royalty = calculateRoyalty(
          data.grossRevenue,
          right.royaltyPercent,
          shares,
        );
        const sale = await repository.insertSale(client, data);
        await insertAllocations(client, sale.id, royalty.allocations);
        return {
          ...sale,
          royaltyTotal: royalty.pool,
          statements: royalty.allocations,
        };
      });
    },
  };
}
