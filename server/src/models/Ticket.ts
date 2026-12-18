import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';

export const TICKET_STATUSES = ['waiting', 'called', 'serving', 'done', 'no_show', 'cancelled'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];
export const ACTIVE_STATUSES: TicketStatus[] = ['waiting', 'called', 'serving'];

const ticketSchema = new Schema(
  {
    business: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    queue: { type: Schema.Types.ObjectId, ref: 'Queue', required: true },
    number: { type: Number, required: true },
    code: { type: String, required: true }, // e.g. "A-012"
    customerName: { type: String, required: true, trim: true, maxlength: 60 },
    phone: { type: String, trim: true, maxlength: 20 },
    note: { type: String, trim: true, maxlength: 200 },
    status: { type: String, enum: TICKET_STATUSES, default: 'waiting' },
    /** Secret the customer holds to view/cancel their own ticket without an account */
    accessToken: { type: String, required: true, select: false },
    calledAt: Date,
    servingAt: Date,
    completedAt: Date,
    servedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    counter: { type: String, trim: true, maxlength: 20 },
  },
  { timestamps: true },
);

// Hot path: "waiting tickets in this queue ordered by join time"
ticketSchema.index({ queue: 1, status: 1, createdAt: 1 });
// Analytics: per business, by date
ticketSchema.index({ business: 1, createdAt: -1 });

export type Ticket = InferSchemaType<typeof ticketSchema>;
export type TicketDoc = HydratedDocument<Ticket>;
export const TicketModel = model('Ticket', ticketSchema);
