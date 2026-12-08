import type { Pool } from 'pg';
import { transaction } from '../db/pool';
import { hundredths } from '../http/decimal';
import { ApiError, missing } from '../http/errors';
import {
  lockTitles,
  readShares,
  replaceShares,
  titleRepository,
} from './catalog-repository';
import type { Shares } from './catalog-schema';

export function catalogService<Body, Query, Row>(
  repository: {
    list: (query: Query) => Promise<unknown>;
    get: (id: string) => Promise<Row | undefined>;
    create: (body: Body) => Promise<Row>;
    update: (id: string, body: Body) => Promise<Row | undefined>;
    remove: (id: string) => Promise<boolean>;
  },
  label: string,
) {
  return {
    list: repository.list,
    create: repository.create,
    async get(id: string) {
      const row = await repository.get(id);
      if (!row) throw missing(label);
      return row;
    },
    async update(id: string, body: Body) {
      const row = await repository.update(id, body);
      if (!row) throw missing(label);
      return row;
    },
    async remove(id: string) {
      if (!(await repository.remove(id))) throw missing(label);
    },
  };
}

export function sharesService(pool: Pool) {
  const titles = titleRepository(pool);
  return {
    async get(id: string) {
      if (!(await titles.get(id))) throw missing('Title');
      return readShares(pool, id);
    },
    async set(id: string, shares: Shares) {
      if (
        new Set(shares.map((share) => share.rightsHolderId)).size !==
        shares.length
      ) {
        throw new ApiError(
          422,
          'DUPLICATE_HOLDER',
          'Each rights holder can appear only once.',
        );
      }
      if (
        shares.reduce(
          (sum, share) => sum + hundredths(share.sharePercent),
          0n,
        ) !== 10000n
      ) {
        throw new ApiError(
          422,
          'INVALID_SHARE_TOTAL',
          'Rights-holder shares must total exactly 100%.',
        );
      }
      return transaction(pool, async (client) => {
        if (!(await lockTitles(client, [id]))) throw missing('Title');
        await replaceShares(client, id, shares);
        return readShares(client, id);
      });
    },
  };
}
