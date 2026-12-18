import type { RequestHandler } from 'express';
import { verifyAccessToken, type AccessPayload } from '../services/token.service.js';
import { AppError } from '../utils/AppError.js';
import type { Role } from '../models/User.js';

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AccessPayload;
  }
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw AppError.unauthorized();
  req.auth = verifyAccessToken(header.slice(7));
  next();
};

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.auth || !roles.includes(req.auth.role)) throw AppError.forbidden();
    next();
  };
