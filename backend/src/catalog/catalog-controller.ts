import type { RequestHandler } from 'express';
import { idFrom, input } from '../http/validate';
import { sharesBody } from './catalog-schema';
import type { sharesService } from './catalog-service';

export function sharesController(service: ReturnType<typeof sharesService>) {
  const get: RequestHandler = async (req, res) => {
    res.json({ data: await service.get(idFrom(req)) });
  };
  const set: RequestHandler = async (req, res) => {
    res.json({
      data: await service.set(
        idFrom(req),
        input<typeof sharesBody>(res, 'body').shares,
      ),
    });
  };
  return { get, set };
}
