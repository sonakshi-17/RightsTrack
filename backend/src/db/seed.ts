import { hash } from 'bcrypt';
import { z } from 'zod';
import { databaseUrlSchema } from '../config/env';
import { readShares } from '../catalog/catalog-repository';
import { calculateRoyalty } from '../royalties/allocation';
import { insertAllocations } from '../royalties/royalty-repository';
import { createPool, transaction } from './pool';

const titleSamples = [
  ['Paper Satellites', 'film', 2024],
  ['The Harbour Line', 'show', 2025],
  ['Low Tide Radio', 'song', 2023],
  ['Borrowed Light', 'film', 2022],
  ['Signal House', 'show', 2025],
  ['April Static', 'song', 2024],
  ['Field Notes', 'film', 2023],
  ['Night Platform', 'song', 2025],
  ['North of Midnight', 'show', 2024],
  ['A Map of Rain', 'film', 2025],
] as const;
const holderSamples = [
  ['Maya Sen', 'maya@example.test'],
  ['Northlight Music', 'licensing@example.test'],
  ['Ellis Quinn', 'ellis@example.test'],
  ['Juniper Films', 'accounts@example.test'],
  ['Samira Patel', 'samira@example.test'],
] as const;
const licenseeSamples = [
  'Framehouse Streaming',
  'Orchard Broadcast',
  'Aster Audio',
];
const passwordSchema = z
  .string()
  .min(12)
  .refine((value) => Buffer.byteLength(value) <= 72);
const demoId = (group: number, index: number) =>
  `a0000000-0000-4000-800${group}-${String(index + 1).padStart(12, '0')}`;

export async function seed() {
  const url = databaseUrlSchema.parse(process.env.DATABASE_URL);
  const passwords = z
    .tuple([passwordSchema, passwordSchema])
    .parse([process.env.SEED_ADMIN_PASSWORD, process.env.SEED_VIEWER_PASSWORD]);
  const passwordHashes = await Promise.all(
    passwords.map((password) => hash(password, 12)),
  );
  const pool = createPool(url);
  try {
    await transaction(pool, async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(761240, 1)');
      for (const [index, role] of ['admin', 'viewer'].entries()) {
        await client.query(
          'INSERT INTO users (id, email, password_hash, role) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',
          [
            demoId(1, index),
            `${role}@rightstrack.example`,
            passwordHashes[index],
            role,
          ],
        );
      }
      for (const [index, [name, type, year]] of titleSamples.entries()) {
        await client.query(
          'INSERT INTO titles (id, name, type, release_year) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',
          [demoId(2, index), name, type, year],
        );
      }
      for (const [index, [name, email]] of holderSamples.entries()) {
        await client.query(
          'INSERT INTO rights_holders (id, name, email) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
          [demoId(3, index), name, email],
        );
      }
      for (const [index, name] of licenseeSamples.entries()) {
        await client.query(
          'INSERT INTO licensees (id, name) VALUES ($1,$2) ON CONFLICT DO NOTHING',
          [demoId(4, index), name],
        );
      }
      for (const [index] of titleSamples.entries()) {
        const title = demoId(2, index);
        await client.query(
          `INSERT INTO title_rights_holders (title_id, rights_holder_id, share_percent)
           SELECT $1, split.holder, split.share
           FROM (VALUES ($2::uuid, 60), ($3::uuid, 40)) AS split(holder, share)
           WHERE NOT EXISTS (SELECT 1 FROM title_rights_holders WHERE title_id = $1)`,
          [title, demoId(3, index % 5), demoId(3, (index + 1) % 5)],
        );
      }
      const year = new Date().getUTCFullYear();
      for (let index = 0; index < 15; index += 1) {
        const title = demoId(2, index % 10);
        const right = demoId(5, index);
        await client.query(
          `INSERT INTO rights (id, title_id, licensee_id, territory, start_date, end_date, exclusive, royalty_percent)
           VALUES ($1,$2,$3,$4,$5,$6,$7,20) ON CONFLICT DO NOTHING`,
          [
            right,
            title,
            demoId(4, index % 3),
            index < 10 ? 'US' : 'GB',
            `${year}-01-01`,
            `${year + 1}-12-31`,
            index % 2 === 0,
          ],
        );
        if (index >= 6) continue;
        const gross = 750 + 250 * index;
        const month = new Date().toISOString().slice(0, 7);
        const inserted = await client.query(
          `INSERT INTO sales_entries (id, title_id, right_id, period_start, period_end, gross_revenue, currency)
           VALUES ($1,$2,$3,$4,$5,$6,'USD') ON CONFLICT DO NOTHING`,
          [demoId(6, index), title, right, `${month}-01`, `${month}-15`, gross],
        );
        if (inserted.rowCount) {
          const shares = await readShares(client, title);
          const royalty = calculateRoyalty(String(gross), '20', shares);
          await insertAllocations(
            client,
            demoId(6, index),
            royalty.allocations,
          );
        }
      }
    });
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  seed()
    .then(() => console.info('Demo data seeded.'))
    .catch(() => {
      console.error(
        'Demo seed failed. Check database migrations and seed configuration.',
      );
      process.exitCode = 1;
    });
}
