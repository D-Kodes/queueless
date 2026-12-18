import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validate, objectId } from '../middleware/validate.js';
import { TICKET_STATUSES } from '../models/Ticket.js';
import { updateTicketStatus } from '../services/queue.service.js';

const router = Router();
router.use(requireAuth);

router.patch(
  '/:id/status',
  validate({ params: z.object({ id: objectId }), body: z.object({ status: z.enum(TICKET_STATUSES) }) }),
  async (req, res) => {
    const ticket = await updateTicketStatus(req.params.id as string, req.auth!.business, req.body.status, req.auth!.sub);
    res.json({ ticket });
  },
);

export default router;
