import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { env, isProd } from '../config/env.js';
import { logger } from '../config/logger.js';
import { verifyAccessToken } from '../services/token.service.js';
import { TicketModel } from '../models/Ticket.js';
import { QueueModel } from '../models/Queue.js';

let io: Server | null = null;

/**
 * Rooms:
 *  - business:<id>  staff dashboards of a business (JWT required)
 *  - queue:<id>     anyone watching a queue (public display screens, staff console)
 *  - ticket:<id>    the customer holding that ticket (ticket access token required)
 * Events are "something changed" signals; clients refetch via REST (single source of truth).
 */
export function initSocket(server: HttpServer) {
  io = new Server(server, {
    cors: isProd ? undefined : { origin: env.CLIENT_URL, credentials: true },
  });

  io.on('connection', (socket) => {
    socket.on('staff:subscribe', (token: string, ack?: (ok: boolean) => void) => {
      try {
        const payload = verifyAccessToken(String(token));
        socket.join(`business:${payload.business}`);
        ack?.(true);
      } catch {
        ack?.(false);
      }
    });

    socket.on('queue:subscribe', async (queueId: string, ack?: (ok: boolean) => void) => {
      if (!/^[a-f\d]{24}$/i.test(String(queueId))) return ack?.(false);
      const exists = await QueueModel.exists({ _id: queueId });
      if (exists) socket.join(`queue:${queueId}`);
      ack?.(Boolean(exists));
    });

    socket.on('queue:unsubscribe', (queueId: string) => socket.leave(`queue:${queueId}`));

    socket.on(
      'ticket:subscribe',
      async (data: { ticketId: string; token: string }, ack?: (ok: boolean) => void) => {
        if (!/^[a-f\d]{24}$/i.test(String(data?.ticketId))) return ack?.(false);
        const ticket = await TicketModel.findById(data.ticketId).select('+accessToken');
        const ok = Boolean(ticket && ticket.accessToken === String(data.token));
        if (ok) socket.join(`ticket:${data.ticketId}`);
        ack?.(ok);
      },
    );
  });

  logger.info('Socket.io ready');
  return io;
}

export function emitQueueChanged(businessId: string, queueId: string) {
  io?.to(`queue:${queueId}`).to(`business:${businessId}`).emit('queue:changed', { queueId });
}

export function emitTicketChanged(ticketId: string, status: string) {
  io?.to(`ticket:${ticketId}`).emit('ticket:changed', { ticketId, status });
}

export function closeSocket() {
  return new Promise<void>((resolve) => (io ? io.close(() => resolve()) : resolve()));
}
