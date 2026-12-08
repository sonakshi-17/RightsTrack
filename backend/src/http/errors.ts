import type { ErrorRequestHandler, RequestHandler } from 'express';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export const notFound: RequestHandler = (_req, _res, next) => {
  next(new ApiError(404, 'NOT_FOUND', 'This endpoint does not exist.'));
};

export function missing(label: string) {
  return new ApiError(404, 'NOT_FOUND', `${label} was not found.`);
}

export const handleError: ErrorRequestHandler = (
  error: unknown,
  req,
  res,
  next,
) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof ApiError) {
    res.status(error.status).json({
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
      },
    });
    return;
  }

  const code =
    error && typeof error === 'object' && 'code' in error
      ? error.code
      : undefined;
  const type =
    error && typeof error === 'object' && 'type' in error
      ? error.type
      : undefined;
  switch (code ?? type) {
    case '23505':
      res
        .status(409)
        .json({
          error: {
            code: 'DUPLICATE',
            message: 'An entry with these unique values already exists.',
          },
        });
      return;
    case '23503':
      res
        .status(409)
        .json({
          error: {
            code: 'RELATED_RECORD',
            message: 'This change conflicts with a related record.',
          },
        });
      return;
    case '23514':
      res
        .status(422)
        .json({
          error: {
            code: 'CONSTRAINT',
            message: 'These values violate a data constraint.',
          },
        });
      return;
    case 'entity.parse.failed':
      res
        .status(400)
        .json({
          error: {
            code: 'INVALID_JSON',
            message: 'Send a valid JSON request body.',
          },
        });
      return;
    case 'entity.too.large':
      res
        .status(413)
        .json({
          error: {
            code: 'BODY_TOO_LARGE',
            message: 'The JSON request body is too large.',
          },
        });
      return;
  }

  req.log.error(
    {
      errorType: error instanceof Error ? error.name : typeof error,
      dbCode: code,
    },
    'Unhandled API error',
  );
  res
    .status(500)
    .json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred.',
      },
    });
};
