import mongoose from 'mongoose';
import { logger } from './logger.js';

mongoose.set('strictQuery', true);
// NOTE: NoSQL operator injection ({ "$gt": "" }) is prevented by strict Zod
// validation of every request body/param/query before it reaches a query.

export async function connectDB(uri: string) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  logger.info({ host: mongoose.connection.host }, 'MongoDB connected');
}

export async function disconnectDB() {
  await mongoose.disconnect();
}
