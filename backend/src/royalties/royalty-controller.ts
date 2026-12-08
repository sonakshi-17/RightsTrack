import type { RequestHandler } from 'express';
import { input } from '../http/validate';
import { reportQuery, saleBody, salesQuery } from './royalty-schema';
import type { royaltyService } from './royalty-service';

export function royaltyController(service: ReturnType<typeof royaltyService>) {
  const list: RequestHandler = async (_req, res) => {
    res.json(await service.list(input<typeof salesQuery>(res, 'query')));
  };
  const report: RequestHandler = async (_req, res) => {
    res.json(await service.report(input<typeof reportQuery>(res, 'query')));
  };
  const create: RequestHandler = async (_req, res) => {
    res
      .status(201)
      .json({
        data: await service.create(input<typeof saleBody>(res, 'body')),
      });
  };
  const dashboard: RequestHandler = async (_req, res) => {
    res.json({ data: await service.dashboard() });
  };
  return { list, report, create, dashboard };
}
