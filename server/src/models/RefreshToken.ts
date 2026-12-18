import { Schema, model } from 'mongoose';

/**
 * Refresh tokens are stored hashed and rotated on every use.
 * All tokens issued from one login share a `family`; if a revoked token is
 * presented again (token theft / replay), the whole family is revoked.
 */
const refreshTokenSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    family: { type: String, required: true, index: true },
    revokedAt: { type: Date },
    expiresAt: { type: Date, required: true },
    userAgent: String,
  },
  { timestamps: true },
);

// TTL index: Mongo removes expired tokens automatically
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshTokenModel = model('RefreshToken', refreshTokenSchema);
