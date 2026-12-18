import crypto from 'node:crypto';
import { BusinessModel } from '../models/Business.js';
import { UserModel, hashPassword } from '../models/User.js';
import { QueueModel } from '../models/Queue.js';
import { TicketModel } from '../models/Ticket.js';
import { RefreshTokenModel } from '../models/RefreshToken.js';
import { joinQueue, callNext, transition } from '../services/queue.service.js';
import { logger } from '../config/logger.js';

export const DEMO = {
  slug: 'sunrise-clinic',
  ownerEmail: 'owner@demo.queueless.app',
  staffEmail: 'staff@demo.queueless.app',
  password: 'Demo@12345',
};

const NAMES = ['Aarav', 'Priya', 'Rohan', 'Ananya', 'Vikram', 'Sneha', 'Arjun', 'Kavya', 'Rahul', 'Meera', 'Karthik',
  'Divya', 'Sanjay', 'Lakshmi', 'Nikhil', 'Pooja', 'Aditya', 'Neha', 'Siddharth', 'Isha', 'Manoj', 'Ritu'];

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

/** Wipes and rebuilds the demo business with 3 weeks of realistic history. */
export async function seedDemo() {
  const existing = await BusinessModel.findOne({ slug: DEMO.slug });
  if (existing) {
    const users = await UserModel.find({ business: existing._id }).select('_id');
    await Promise.all([
      TicketModel.deleteMany({ business: existing._id }),
      QueueModel.deleteMany({ business: existing._id }),
      RefreshTokenModel.deleteMany({ user: { $in: users.map((u) => u._id) } }),
      UserModel.deleteMany({ business: existing._id }),
      existing.deleteOne(),
    ]);
  }

  const business = await BusinessModel.create({
    name: 'Sunrise Family Clinic',
    slug: DEMO.slug,
    category: 'clinic',
    address: '12 MG Road, Bengaluru',
  });
  const passwordHash = await hashPassword(DEMO.password);
  const [owner, staff] = await UserModel.create([
    { name: 'Dr. Asha Rao', email: DEMO.ownerEmail, passwordHash, role: 'owner', business: business._id },
    { name: 'Ravi (Front desk)', email: DEMO.staffEmail, passwordHash, role: 'staff', business: business._id },
  ]);
  business.owner = owner._id;
  await business.save();

  const queues = await QueueModel.create([
    { business: business._id, name: 'General Consultation', prefix: 'A', defaultServiceMinutes: 12, description: 'See a GP for everyday health concerns' },
    { business: business._id, name: 'Pharmacy Pickup', prefix: 'P', defaultServiceMinutes: 4, description: 'Collect prescribed medicines' },
    { business: business._id, name: 'Lab & Blood Tests', prefix: 'L', defaultServiceMinutes: 7, description: 'Sample collection' },
  ]);

  // ---- 21 days of history, busier mornings and Mondays ----
  const history: Record<string, unknown>[] = [];
  const now = new Date();
  for (let d = 21; d >= 1; d--) {
    const day = new Date(now);
    day.setUTCDate(day.getUTCDate() - d);
    const dow = day.getUTCDay();
    if (dow === 0) continue; // closed Sundays
    for (const queue of queues) {
      let n = 0;
      // clinic hours 03:30–13:30 UTC (09:00–19:00 IST)
      for (let hour = 3; hour <= 13; hour++) {
        const peak = hour >= 4 && hour <= 6 ? 2.2 : hour >= 11 && hour <= 12 ? 1.6 : 1;
        const base = queue.prefix === 'A' ? 4 : queue.prefix === 'P' ? 3 : 2;
        const count = Math.round(base * peak * (dow === 1 ? 1.4 : 1) * rand(0.6, 1.3));
        for (let i = 0; i < count; i++) {
          n++;
          const created = new Date(day);
          created.setUTCHours(hour, Math.floor(rand(0, 60)), 0, 0);
          const wait = rand(3, 25) * peak * 60_000;
          const service = queue.defaultServiceMinutes * rand(0.6, 1.5) * 60_000;
          const roll = Math.random();
          const status = roll < 0.08 ? 'no_show' : roll < 0.12 ? 'cancelled' : 'done';
          const calledAt = status === 'cancelled' ? undefined : new Date(created.getTime() + wait);
          const servingAt = status === 'done' ? new Date(calledAt!.getTime() + 60_000) : undefined;
          history.push({
            business: business._id,
            queue: queue._id,
            number: n,
            code: `${queue.prefix}-${String(n).padStart(3, '0')}`,
            customerName: pick(NAMES),
            status,
            accessToken: crypto.randomBytes(24).toString('base64url'),
            calledAt,
            servingAt,
            completedAt:
              status === 'done' ? new Date(servingAt!.getTime() + service) : new Date(created.getTime() + wait + 120_000),
            servedBy: status === 'cancelled' ? undefined : pick([owner._id, staff._id]),
            createdAt: created,
            updatedAt: created,
          });
        }
      }
    }
  }
  await TicketModel.insertMany(history, { lean: true });

  // ---- a live queue right now ----
  for (const queue of queues) {
    const live = queue.prefix === 'A' ? 6 : queue.prefix === 'P' ? 3 : 2;
    for (let i = 0; i < live; i++) await joinQueue(queue._id.toString(), { customerName: pick(NAMES) });
  }
  await callNext(queues[0]._id.toString(), business._id.toString(), staff._id.toString(), 'Room 1');

  logger.info({ tickets: history.length }, 'Demo business seeded');
  return business;
}

export async function ensureDemoData() {
  const exists = await BusinessModel.exists({ slug: DEMO.slug });
  if (!exists) await seedDemo();
}

/**
 * Keeps the public demo feeling alive: customers keep arriving and the front desk
 * keeps serving them, so a recruiter opening the live link sees real-time updates.
 * Also rebuilds the demo nightly so visitors can't leave it in a broken state.
 */
export function startDemoSimulator() {
  let lastResetDay = new Date().toISOString().slice(0, 10);

  const tick = async () => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      if (today !== lastResetDay) {
        lastResetDay = today;
        await seedDemo();
        return;
      }
      const business = await BusinessModel.findOne({ slug: DEMO.slug });
      if (!business) return void (await seedDemo());
      const staff = await UserModel.findOne({ business: business._id, email: DEMO.staffEmail });
      const queues = await QueueModel.find({ business: business._id, isOpen: true });
      for (const queue of queues) {
        const waiting = await TicketModel.countDocuments({ queue: queue._id, status: 'waiting' });
        if (waiting < 8 && Math.random() < 0.5) {
          await joinQueue(queue._id.toString(), { customerName: pick(NAMES) });
        }
        // Only the simulator's own front-desk user advances tickets, and only sometimes,
        // so a visitor driving the staff console stays in control.
        if (Math.random() < 0.35 && staff) {
          const current = await TicketModel.findOne({ queue: queue._id, status: { $in: ['called', 'serving'] }, servedBy: staff._id });
          if (current?.status === 'called') await transition(current, 'serving', staff._id.toString());
          else if (current?.status === 'serving') await transition(current, 'done');
          else if (waiting > 2) await callNext(queue._id.toString(), business._id.toString(), staff._id.toString(), 'Desk 2');
        }
      }
    } catch (err) {
      logger.warn({ err }, 'Demo simulator tick failed');
    }
  };

  const timer = setInterval(tick, 40_000);
  timer.unref();
  return timer;
}
