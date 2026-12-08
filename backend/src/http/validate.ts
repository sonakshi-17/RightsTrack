import type { Request, RequestHandler, Response } from 'express';
import type { ZodTypeAny, output } from 'zod';
import { ApiError } from './errors';

export function validate(
  schema: ZodTypeAny,
  source: 'body' | 'query' | 'params',
): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      next(
        new ApiError(
          422,
          'VALIDATION_ERROR',
          'Correct the highlighted fields.',
          result.error.flatten().fieldErrors,
        ),
      );
      return;
    }
    res.locals[source] = result.data;
    next();
  };
}

export function input<T extends ZodTypeAny>(
  res: Response,
  source: 'body' | 'query' | 'params',
): output<T> {
  return res.locals[source] as output<T>;
}

export function idFrom(req: Request) {
  return String(req.params.id).toLowerCase();
}
