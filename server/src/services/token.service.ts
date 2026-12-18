import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { Types } from 'mongoose';
import { env } from '../config/env.js';
import { RefreshTokenModel } from '../models/RefreshToken.js';
import { AppError } from '../utils/AppError.js';
import type { Role } from '../models/User.js';

export interface AccessPayload {
  sub: string;
  role: Role;
  business: string;
}

export function signAccessToken(payload: AccessPayload) {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL as jwt.SignOptions['expiresIn'],
  });
}

export function verifyAccessToken(token: string): AccessPayload {
  try {
    return jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessPayload;
  } catch {
    throw AppError.unauthorized('Invalid or expired access token');
  }
}

const sha256 = (v: string) => crypto.createHash('sha256').update(v).digest('hex');

export async function issueRefreshToken(userId: Types.ObjectId | string, family?: string, userAgent?: string) {
  const raw = crypto.randomBytes(48).toString('base64url');
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 864e5);
  await RefreshTokenModel.create({
    user: userId,
    tokenHash: sha256(raw),
    family: family ?? crypto.randomUUID(),
    expiresAt,
    userAgent,
  });
  return { raw, expiresAt };
}

/** Validates and rotates a refresh token. Detects reuse of an already-rotated token. */
export async function rotateRefreshToken(raw: string, userAgent?: string) {
  const existing = await RefreshTokenModel.findOne({ tokenHash: sha256(raw) });
  if (!existing || existing.expiresAt < new Date()) throw AppError.unauthorized('Session expired');

  if (existing.revokedAt) {
    // Replay of a rotated token: assume compromise, kill the whole session family
    await RefreshTokenModel.updateMany({ family: existing.family }, { revokedAt: new Date() });
    throw AppError.unauthorized('Session revoked');
  }

  existing.revokedAt = new Date();
  await existing.save();
  const next = await issueRefreshToken(existing.user, existing.family, userAgent);
  return { userId: existing.user.toString(), ...next };
}

export async function revokeRefreshToken(raw: string) {
  await RefreshTokenModel.updateOne({ tokenHash: sha256(raw) }, { revokedAt: new Date() });
}
