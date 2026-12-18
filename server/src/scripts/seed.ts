import { env } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { seedDemo, DEMO } from '../demo/seed.js';

await connectDB(env.MONGODB_URI);
await seedDemo();
console.log(`Demo ready. Owner: ${DEMO.ownerEmail} / Staff: ${DEMO.staffEmail} / Password: ${DEMO.password}`);
await disconnectDB();
