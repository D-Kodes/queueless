import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';

const queueSchema = new Schema(
  {
    business: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 200 },
    prefix: { type: String, trim: true, uppercase: true, maxlength: 3, default: 'A' },
    /** Fallback when there is not enough history to estimate service time */
    defaultServiceMinutes: { type: Number, min: 1, max: 240, default: 10 },
    maxSize: { type: Number, min: 1, max: 1000, default: 100 },
    isOpen: { type: Boolean, default: true },
    /** Monotonic counter used to hand out ticket numbers (reset daily) */
    lastTicketNumber: { type: Number, default: 0 },
    counterDate: { type: String, default: '' },
  },
  { timestamps: true },
);

export type Queue = InferSchemaType<typeof queueSchema>;
export type QueueDoc = HydratedDocument<Queue>;
export const QueueModel = model('Queue', queueSchema);
