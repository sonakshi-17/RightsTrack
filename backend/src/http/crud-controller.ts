import type { RequestHandler } from 'express';
import type { ZodTypeAny, output } from 'zod';
import { idFrom, input } from './validate';

export interface CrudService<Body, Query> {
  list: (query: Query) => Promise<unknown>;
  get: (id: string) => Promise<unknown>;
  create: (data: Body) => Promise<unknown>;
  update: (id: string, data: Body) => Promise<unknown>;
  remove: (id: string) => Promise<void>;
}

export function crudController<
  Body extends ZodTypeAny,
  Query extends ZodTypeAny,
>(service: CrudService<output<Body>, output<Query>>) {
  const list: RequestHandler = async (_req, res) => {
    res.json(await service.list(input<Query>(res, 'query')));
  };
  const get: RequestHandler = async (req, res) => {
    res.json({ data: await service.get(idFrom(req)) });
  };
  const create: RequestHandler = async (_req, res) => {
    res
      .status(201)
      .json({ data: await service.create(input<Body>(res, 'body')) });
  };
  const update: RequestHandler = async (req, res) => {
    res.json({
      data: await service.update(idFrom(req), input<Body>(res, 'body')),
    });
  };
  const remove: RequestHandler = async (req, res) => {
    await service.remove(idFrom(req));
    res.status(204).end();
  };
  return { list, get, create, update, remove };
}
