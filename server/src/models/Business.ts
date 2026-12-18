import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';

const businessSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, unique: true, index: true },
    category: {
      type: String,
      enum: ['clinic', 'salon', 'government', 'restaurant', 'retail', 'other'],
      default: 'other',
    },
    address: { type: String, trim: true, maxlength: 200 },
    owner: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

export type Business = InferSchemaType<typeof businessSchema>;
export type BusinessDoc = HydratedDocument<Business>;
export const BusinessModel = model('Business', businessSchema);
