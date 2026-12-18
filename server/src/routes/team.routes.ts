import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate, objectId } from '../middleware/validate.js';
import { UserModel, hashPassword } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

const router = Router();
router.use(requireAuth, requireRole('owner'));

router.get('/', async (req, res) => {
  const members = await UserModel.find({ business: req.auth!.business }).sort({ createdAt: 1 });
  res.json({ members });
});

router.post(
  '/',
  validate({
    body: z.object({
      name: z.string().trim().min(2).max(80),
      email: z.email().toLowerCase(),
      password: z.string().min(8).max(128),
    }),
  }),
  async (req, res) => {
    if (await UserModel.exists({ email: req.body.email })) throw AppError.conflict('Email already in use');
    const member = await UserModel.create({
      name: req.body.name,
      email: req.body.email,
      passwordHash: await hashPassword(req.body.password),
      role: 'staff',
      business: req.auth!.business,
    });
    res.status(201).json({ member });
  },
);

router.patch(
  '/:id',
  validate({ params: z.object({ id: objectId }), body: z.object({ isActive: z.boolean() }) }),
  async (req, res) => {
    if (req.params.id === req.auth!.sub) throw AppError.badRequest('You cannot deactivate yourself');
    const member = await UserModel.findOneAndUpdate(
      { _id: req.params.id, business: req.auth!.business, role: 'staff' },
      { isActive: req.body.isActive },
      { returnDocument: 'after' },
    );
    if (!member) throw AppError.notFound('Team member not found');
    res.json({ member });
  },
);

export default router;
