import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate, objectId } from '../middleware/validate.js';
import { QueueModel } from '../models/Queue.js';
import { TicketModel, ACTIVE_STATUSES } from '../models/Ticket.js';
import { AppError } from '../utils/AppError.js';
import { callNext, listActiveTickets, queueSnapshot, joinQueue } from '../services/queue.service.js';
import { emitQueueChanged } from '../sockets/index.js';

const router = Router();
router.use(requireAuth);

const queueBody = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(200).optional(),
  prefix: z.string().trim().toUpperCase().regex(/^[A-Z]{1,3}$/, '1-3 letters').optional(),
  defaultServiceMinutes: z.number().int().min(1).max(240).optional(),
  maxSize: z.number().int().min(1).max(1000).optional(),
  isOpen: z.boolean().optional(),
});
const idParams = z.object({ id: objectId });

router.get('/', async (req, res) => {
  const queues = await QueueModel.find({ business: req.auth!.business }).sort({ createdAt: 1 });
  res.json({ queues: await Promise.all(queues.map(queueSnapshot)) });
});

router.post('/', requireRole('owner'), validate({ body: queueBody }), async (req, res) => {
  const queue = await QueueModel.create({ ...req.body, business: req.auth!.business });
  res.status(201).json({ queue: await queueSnapshot(queue) });
});

router.get('/:id', validate({ params: idParams }), async (req, res) => {
  res.json(await listActiveTickets(req.params.id as string, req.auth!.business));
});

router.patch(
  '/:id',
  validate({ params: idParams, body: queueBody.partial() }),
  async (req, res) => {
    // Staff may only open/close a queue; owners may edit everything
    if (req.auth!.role !== 'owner' && Object.keys(req.body).some((k) => k !== 'isOpen')) {
      throw AppError.forbidden('Only owners can edit queue settings');
    }
    const queue = await QueueModel.findOneAndUpdate({ _id: req.params.id, business: req.auth!.business }, req.body, {
      returnDocument: 'after',
      runValidators: true,
    });
    if (!queue) throw AppError.notFound('Queue not found');
    emitQueueChanged(req.auth!.business, queue._id.toString());
    res.json({ queue: await queueSnapshot(queue) });
  },
);

router.delete('/:id', requireRole('owner'), validate({ params: idParams }), async (req, res) => {
  const active = await TicketModel.countDocuments({ queue: req.params.id, status: { $in: ACTIVE_STATUSES } });
  if (active > 0) throw AppError.conflict('Serve or cancel the remaining tickets before deleting this queue');
  const deleted = await QueueModel.findOneAndDelete({ _id: req.params.id, business: req.auth!.business });
  if (!deleted) throw AppError.notFound('Queue not found');
  res.status(204).end();
});

router.post(
  '/:id/call-next',
  validate({ params: idParams, body: z.object({ counter: z.string().trim().max(20).optional() }) }),
  async (req, res) => {
    const ticket = await callNext(req.params.id as string, req.auth!.business, req.auth!.sub, req.body.counter);
    if (!ticket) {
      res.status(200).json({ ticket: null, message: 'Nobody is waiting' });
      return;
    }
    res.json({ ticket });
  },
);

/** Walk-in customers without a phone: staff adds them to the queue */
router.post(
  '/:id/walk-in',
  validate({
    params: idParams,
    body: z.object({ customerName: z.string().trim().min(1).max(60), phone: z.string().trim().max(20).optional() }),
  }),
  async (req, res) => {
    const queue = await QueueModel.exists({ _id: req.params.id, business: req.auth!.business });
    if (!queue) throw AppError.notFound('Queue not found');
    const { ticket } = await joinQueue(req.params.id as string, req.body);
    res.status(201).json({ ticket });
  },
);

export default router;
