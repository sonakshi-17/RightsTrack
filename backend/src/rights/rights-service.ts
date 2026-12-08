import type { Pool, PoolClient } from 'pg';
import { lockTitles } from '../catalog/catalog-repository';
import { transaction } from '../db/pool';
import { ApiError, missing } from '../http/errors';
import { findOverlap } from './overlap';
import { rightsRepository } from './rights-repository';
import type { RightInput } from './rights-schema';

export function rightsService(pool: Pool) {
  const rights = rightsRepository(pool);

  async function assertAvailable(
    client: PoolClient,
    proposed: RightInput,
    id?: string,
  ) {
    const conflict = findOverlap(
      proposed,
      await rights.candidates(client, proposed),
      id,
    );
    if (conflict) {
      const { id, titleName, licenseeName, territory, startDate, endDate } =
        conflict;
      throw new ApiError(
        409,
        'RIGHT_OVERLAP',
        `Conflicts with ${licenseeName}’s ${territory} right for "${titleName}" (${startDate} to ${endDate}, ID ${id}).`,
        {
          conflictingRightId: id,
          titleName,
          licenseeName,
          territory,
          startDate,
          endDate,
        },
      );
    }
  }

  return {
    list: rights.list,
    async get(id: string) {
      const right = await rights.get(id);
      if (!right) throw missing('Right');
      return right;
    },
    create(proposed: RightInput) {
      return transaction(pool, async (client) => {
        if (!(await lockTitles(client, [proposed.titleId])))
          throw missing('Title');
        await assertAvailable(client, proposed);
        return rights.create(client, proposed);
      });
    },
    async update(id: string, proposed: RightInput) {
      const before = await rights.get(id);
      if (!before) throw missing('Right');
      return transaction(pool, async (client) => {
        // Lock in title-ID order to serialize same-title writes, including moves between titles.
        if (!(await lockTitles(client, [before.titleId, proposed.titleId])))
          throw missing('Title');
        const current = await rights.lock(client, id);
        if (!current) throw missing('Right');
        if (current.titleId !== before.titleId) {
          throw new ApiError(
            409,
            'RIGHT_CHANGED',
            'The right moved to another title. Refresh and try again.',
          );
        }
        await assertAvailable(client, proposed, id);
        if (await rights.hasIncompatibleSales(client, id, proposed)) {
          throw new ApiError(
            409,
            'RIGHT_HAS_SALES',
            'The change would invalidate a recorded sales entry.',
          );
        }
        return rights.update(client, id, proposed);
      });
    },
    async remove(id: string) {
      if (!(await rights.remove(id))) throw missing('Right');
    },
  };
}
