import crypto from 'node:crypto';
import { Types } from 'mongoose';
import { QueueModel, type QueueDoc } from '../models/Queue.js';
import { TicketModel, ACTIVE_STATUSES, type TicketStatus, type TicketDoc } from '../models/Ticket.js';
import { AppError } from '../utils/AppError.js';
import { emitQueueChanged, emitTicketChanged } from '../sockets/index.js';

const today = () => new Date().toISOString().slice(0, 10);

/** Allowed status transitions (a tiny state machine) */
const TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  waiting: ['called', 'cancelled', 'no_show'],
  called: ['serving', 'no_show', 'waiting', 'cancelled'],
  serving: ['done'],
  done: [],
  no_show: ['waiting'],
  cancelled: [],
};

/** Atomically hands out the next ticket number, resetting the counter each day. */
async function nextTicketNumber(queueId: Types.ObjectId) {
  const d = today();
  for (let attempt = 0; attempt < 3; attempt++) {
    const inc = await QueueModel.findOneAndUpdate(
      { _id: queueId, counterDate: d },
      { $inc: { lastTicketNumber: 1 } },
      { returnDocument: 'after' },
    );
    if (inc) return inc.lastTicketNumber;
    const reset = await QueueModel.findOneAndUpdate(
      { _id: queueId, counterDate: { $ne: d } },
      { $set: { counterDate: d, lastTicketNumber: 1 } },
      { returnDocument: 'after' },
    );
    if (reset) return 1;
  }
  throw new Error('Could not allocate ticket number');
}

/** Rolling average service time (minutes) from the last 20 completed tickets. */
export async function avgServiceMinutes(queue: QueueDoc) {
  const [row] = await TicketModel.aggregate<{ avg: number; n: number }>([
    { $match: { queue: queue._id, status: 'done', servingAt: { $ne: null }, completedAt: { $ne: null } } },
    { $sort: { completedAt: -1 } },
    { $limit: 20 },
    { $group: { _id: null, avg: { $avg: { $subtract: ['$completedAt', '$servingAt'] } }, n: { $sum: 1 } } },
  ]);
  if (!row || row.n < 3) return queue.defaultServiceMinutes;
  return Math.max(1, Math.round(row.avg / 60000));
}

export async function queueSnapshot(queue: QueueDoc) {
  const [waitingCount, nowServing, avg] = await Promise.all([
    TicketModel.countDocuments({ queue: queue._id, status: 'waiting' }),
    TicketModel.find({ queue: queue._id, status: { $in: ['called', 'serving'] } })
      .sort({ calledAt: -1 })
      .select('code status counter customerName calledAt')
      .lean(),
    avgServiceMinutes(queue),
  ]);
  return {
    id: queue._id.toString(),
    name: queue.name,
    description: queue.description,
    prefix: queue.prefix,
    isOpen: queue.isOpen,
    maxSize: queue.maxSize,
    defaultServiceMinutes: queue.defaultServiceMinutes,
    waitingCount,
    avgServiceMinutes: avg,
    estimatedWaitMinutes: waitingCount * avg,
    nowServing: nowServing.map((t) => ({ code: t.code, status: t.status, counter: t.counter })),
  };
}

export async function joinQueue(
  queueId: string,
  input: { customerName: string; phone?: string; note?: string },
) {
  const queue = await QueueModel.findById(queueId);
  if (!queue) throw AppError.notFound('Queue not found');
  if (!queue.isOpen) throw AppError.conflict('This queue is closed right now');

  const waiting = await TicketModel.countDocuments({ queue: queue._id, status: 'waiting' });
  if (waiting >= queue.maxSize) throw AppError.conflict('This queue is full, please try again later');

  const number = await nextTicketNumber(queue._id);
  const accessToken = crypto.randomBytes(24).toString('base64url');
  const ticket = await TicketModel.create({
    ...input,
    business: queue.business,
    queue: queue._id,
    number,
    code: `${queue.prefix}-${String(number).padStart(3, '0')}`,
    accessToken,
  });
  emitQueueChanged(queue.business.toString(), queue._id.toString());
  return { ticket, accessToken };
}

/** What the customer sees on their phone */
export async function ticketView(ticket: TicketDoc) {
  const queue = await QueueModel.findById(ticket.queue).populate<{ business: { name: string; slug: string } }>(
    'business',
    'name slug',
  );
  if (!queue) throw AppError.notFound('Queue not found');

  let peopleAhead = 0;
  if (ticket.status === 'waiting') {
    peopleAhead = await TicketModel.countDocuments({
      queue: ticket.queue,
      status: 'waiting',
      createdAt: { $lt: ticket.createdAt },
    });
  }
  const snapshot = await queueSnapshot(queue as unknown as QueueDoc);
  return {
    ticket: {
      id: ticket._id.toString(),
      code: ticket.code,
      status: ticket.status,
      customerName: ticket.customerName,
      counter: ticket.counter,
      createdAt: ticket.createdAt,
      calledAt: ticket.calledAt,
    },
    position: ticket.status === 'waiting' ? peopleAhead + 1 : 0,
    peopleAhead,
    etaMinutes: ticket.status === 'waiting' ? peopleAhead * snapshot.avgServiceMinutes : 0,
    queue: { id: snapshot.id, name: snapshot.name, nowServing: snapshot.nowServing, isOpen: snapshot.isOpen },
    business: { name: queue.business.name, slug: queue.business.slug },
  };
}

export async function callNext(queueId: string, businessId: string, staffId: string, counter?: string) {
  const queue = await QueueModel.findOne({ _id: queueId, business: businessId });
  if (!queue) throw AppError.notFound('Queue not found');

  // Atomic: two staff members pressing "Call next" at the same time never get the same ticket
  const ticket = await TicketModel.findOneAndUpdate(
    { queue: queue._id, status: 'waiting' },
    { $set: { status: 'called', calledAt: new Date(), servedBy: new Types.ObjectId(staffId), counter } },
    { sort: { createdAt: 1 }, returnDocument: 'after' },
  );
  if (!ticket) return null;
  emitQueueChanged(businessId, queueId);
  emitTicketChanged(ticket._id.toString(), ticket.status);
  return ticket;
}

export async function updateTicketStatus(
  ticketId: string,
  businessId: string,
  status: TicketStatus,
  staffId?: string,
) {
  const ticket = await TicketModel.findOne({ _id: ticketId, business: businessId });
  if (!ticket) throw AppError.notFound('Ticket not found');
  return transition(ticket, status, staffId);
}

export async function transition(ticket: TicketDoc, status: TicketStatus, staffId?: string) {
  if (!TRANSITIONS[ticket.status].includes(status)) {
    throw AppError.conflict(`Cannot move a ticket from "${ticket.status}" to "${status}"`);
  }
  const now = new Date();
  ticket.status = status;
  if (status === 'called') ticket.calledAt = now;
  if (status === 'serving') {
    ticket.servingAt = now;
    if (staffId) ticket.servedBy = new Types.ObjectId(staffId);
  }
  if (['done', 'no_show', 'cancelled'].includes(status)) ticket.completedAt = now;
  if (status === 'waiting') {
    ticket.calledAt = undefined;
    ticket.completedAt = undefined;
  }
  await ticket.save();
  emitQueueChanged(ticket.business.toString(), ticket.queue.toString());
  emitTicketChanged(ticket._id.toString(), ticket.status);
  return ticket;
}

export async function listActiveTickets(queueId: string, businessId: string) {
  const queue = await QueueModel.findOne({ _id: queueId, business: businessId });
  if (!queue) throw AppError.notFound('Queue not found');
  const [tickets, recent, snapshot] = await Promise.all([
    TicketModel.find({ queue: queue._id, status: { $in: ACTIVE_STATUSES } }).sort({ createdAt: 1 }).lean(),
    TicketModel.find({ queue: queue._id, status: { $in: ['done', 'no_show', 'cancelled'] } })
      .sort({ completedAt: -1 })
      .limit(10)
      .lean(),
    queueSnapshot(queue),
  ]);
  return { queue: snapshot, tickets, recent };
}
