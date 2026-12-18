import { Router, type CookieOptions, type Response } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { UserModel, hashPassword, type UserDoc } from '../models/User.js';
import { BusinessModel } from '../models/Business.js';
import { AppError } from '../utils/AppError.js';
import { slugify } from '../utils/slugify.js';
import { isProd } from '../config/env.js';
import {
  issueRefreshToken,
  revokeRefreshToken,
  rotateRefreshToken,
  signAccessToken,
} from '../services/token.service.js';

const router = Router();
const REFRESH_COOKIE = 'ql_rt';

const cookieOpts = (expires: Date): CookieOptions => ({
  httpOnly: true,
  secure: isProd,
  sameSite: 'lax',
  path: '/api/auth',
  expires,
});

async function sendSession(res: Response, user: UserDoc, userAgent?: string, refresh?: { raw: string; expiresAt: Date }) {
  const rt = refresh ?? (await issueRefreshToken(user._id, undefined, userAgent));
  res.cookie(REFRESH_COOKIE, rt.raw, cookieOpts(rt.expiresAt));
  const business = await BusinessModel.findById(user.business).lean();
  res.json({
    accessToken: signAccessToken({ sub: user._id.toString(), role: user.role, business: user.business.toString() }),
    user: user.toJSON(),
    business,
  });
}

const password = z.string().min(8, 'Use at least 8 characters').max(128);

router.post(
  '/register',
  authLimiter,
  validate({
    body: z.object({
      name: z.string().trim().min(2).max(80),
      email: z.email().toLowerCase(),
      password,
      businessName: z.string().trim().min(2).max(80),
      category: z.enum(['clinic', 'salon', 'government', 'restaurant', 'retail', 'other']).default('other'),
    }),
  }),
  async (req, res) => {
    const { name, email, password: pw, businessName, category } = req.body;
    if (await UserModel.exists({ email })) throw AppError.conflict('An account with this email already exists');

    const business = await BusinessModel.create({ name: businessName, slug: slugify(businessName), category });
    const user = (await UserModel.create({
      name,
      email,
      passwordHash: await hashPassword(pw),
      role: 'owner',
      business: business._id,
    })) as UserDoc;
    business.owner = user._id;
    await business.save();
    res.status(201);
    await sendSession(res, user, req.get('user-agent'));
  },
);

router.post(
  '/login',
  authLimiter,
  validate({ body: z.object({ email: z.email().toLowerCase(), password: z.string().min(1).max(128) }) }),
  async (req, res) => {
    const user = (await UserModel.findOne({ email: req.body.email }).select('+passwordHash')) as UserDoc | null;
    // Same message for unknown email and wrong password: avoids account enumeration
    if (!user || !user.isActive || !(await user.comparePassword(req.body.password))) {
      throw AppError.unauthorized('Invalid email or password');
    }
    await sendSession(res, user, req.get('user-agent'));
  },
);

router.post('/refresh', async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE];
  if (!raw) throw AppError.unauthorized('No session');
  try {
    const rotated = await rotateRefreshToken(raw, req.get('user-agent'));
    const user = (await UserModel.findById(rotated.userId)) as UserDoc | null;
    if (!user || !user.isActive) throw AppError.unauthorized('Session expired');
    await sendSession(res, user, undefined, rotated);
  } catch (err) {
    res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
    throw err;
  }
});

router.post('/logout', async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE];
  if (raw) await revokeRefreshToken(raw);
  res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
  res.status(204).end();
});

router.get('/me', requireAuth, async (req, res) => {
  const user = await UserModel.findById(req.auth!.sub);
  if (!user) throw AppError.unauthorized();
  const business = await BusinessModel.findById(user.business).lean();
  res.json({ user, business });
});

export { REFRESH_COOKIE };
export default router;
