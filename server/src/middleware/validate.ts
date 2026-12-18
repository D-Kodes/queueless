import type { RequestHandler } from 'express';
import { z, type ZodType } from 'zod';
import { AppError } from '../utils/AppError.js';

interface Schemas {
  body?: ZodType;
  params?: ZodType;
  query?: ZodType;
}

/** Validates and replaces req.body / req.params with parsed values; parsed query goes to res.locals.query */
export const validate =
  (schemas: Schemas): RequestHandler =>
  (req, res, next) => {
    for (const key of ['body', 'params', 'query'] as const) {
      const schema = schemas[key];
      if (!schema) continue;
      const result = schema.safeParse(req[key] ?? {});
      if (!result.success) {
        throw AppError.badRequest('Validation failed', z.flattenError(result.error).fieldErrors);
      }
      if (key === 'query') res.locals.query = result.data;
      else (req as unknown as Record<string, unknown>)[key] = result.data;
    }
    next();
  };

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
