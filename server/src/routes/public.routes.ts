import { Router } from 'express';
import { z } from 'zod';
import { validate, objectId } from '../middleware/validate.js';
import { joinLimiter } from '../middleware/rateLimit.js';
import { BusinessModel } from '../models/Business.js';
import { QueueModel } from '../models/Queue.js';
import { TicketModel } from '../models/Ticket.js';
import { AppError } from '../utils/AppError.js';
import { joinQueue, queueSnapshot, ticketView, transition } from '../services/queue.service.js';

/** Endpoints for customers: no account, the ticket's access token is the credential */
const router = Router();

router.get('/businesses/:slug', validate({ params: z.object({ slug: z.string().max(60) }) }), async (req, res) => {
  const business = await BusinessModel.findOne({ slug: req.params.slug }).select('name slug category address').lean();
  if (!business) throw AppError.notFound('Business not found');
  const queues = await QueueModel.find({ business: business._id }).sort({ createdAt: 1 });
  res.json({ business, queues: await Promise.all(queues.map(queueSnapshot)) });
});

router.get('/queues/:id', validate({ params: z.object({ id: objectId }) }), async (req, res) => {
  const queue = await QueueModel.findById(req.params.id);
  if (!queue) throw AppError.notFound('Queue not found');
  const business = await BusinessModel.findById(queue.business).select('name slug').lean();
  res.json({ business, queue: await queueSnapshot(queue) });
});

router.post(
  '/queues/:id/join',
  joinLimiter,
  validate({
    params: z.object({ id: objectId }),
    body: z.object({
      customerName: z.string().trim().min(1, 'Please enter your name').max(60),
      phone: z
        .string()
        .trim()
        .regex(/^[+\d][\d\s-]{6,18}$/, 'Enter a valid phone number')
        .optional()
        .or(z.literal('').transform(() => undefined)),
      note: z.string().trim().max(200).optional(),
    }),
  }),
  async (req, res) => {
    const { ticket, accessToken } = await joinQueue(req.params.id as string, req.body);
    res.status(201).json({ ticketId: ticket._id, accessToken, code: ticket.code });
  },
);

const ticketAuth = validate({
  params: z.object({ id: objectId }),
  query: z.object({ token: z.string().min(10).max(100) }),
});

async function loadOwnTicket(id: string, token: string) {
  const ticket = await TicketModel.findById(id).select('+accessToken');
  if (!ticket || ticket.accessToken !== token) throw AppError.notFound('Ticket not found');
  return ticket;
}

router.get('/tickets/:id', ticketAuth, async (req, res) => {
  const ticket = await loadOwnTicket(req.params.id as string, res.locals.query.token);
  res.json(await ticketView(ticket));
});

router.post('/tickets/:id/cancel', ticketAuth, async (req, res) => {
  const ticket = await loadOwnTicket(req.params.id as string, res.locals.query.token);
  await transition(ticket, 'cancelled');
  res.json(await ticketView(ticket));
});

export default router;
