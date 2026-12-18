import { Types } from 'mongoose';
import { TicketModel } from '../models/Ticket.js';

const MIN = 60_000;

/**
 * One round-trip to Mongo: a $facet pipeline computes KPIs, a daily trend,
 * a peak-hour heatmap and a per-queue breakdown in parallel.
 */
export async function businessAnalytics(businessId: string, days: number, timezone: string) {
  const since = new Date(Date.now() - days * 864e5);
  const [result] = await TicketModel.aggregate([
    { $match: { business: new Types.ObjectId(businessId), createdAt: { $gte: since } } },
    {
      $addFields: {
        waitMs: { $cond: [{ $ifNull: ['$calledAt', false] }, { $subtract: ['$calledAt', '$createdAt'] }, null] },
        serviceMs: {
          $cond: [
            { $and: [{ $eq: ['$status', 'done'] }, { $ifNull: ['$servingAt', false] }] },
            { $subtract: ['$completedAt', '$servingAt'] },
            null,
          ],
        },
      },
    },
    {
      $facet: {
        kpis: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              served: { $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] } },
              noShows: { $sum: { $cond: [{ $eq: ['$status', 'no_show'] }, 1, 0] } },
              cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
              avgWaitMs: { $avg: '$waitMs' },
              avgServiceMs: { $avg: '$serviceMs' },
              p90WaitMs: {
                $percentile: { input: '$waitMs', p: [0.9], method: 'approximate' },
              },
            },
          },
        ],
        daily: [
          {
            $group: {
              _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone } },
              joined: { $sum: 1 },
              served: { $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] } },
              noShows: { $sum: { $cond: [{ $eq: ['$status', 'no_show'] }, 1, 0] } },
              avgWaitMs: { $avg: '$waitMs' },
            },
          },
          { $sort: { _id: 1 } },
        ],
        peakHours: [
          {
            $group: {
              _id: {
                dow: { $isoDayOfWeek: { date: '$createdAt', timezone } },
                hour: { $hour: { date: '$createdAt', timezone } },
              },
              count: { $sum: 1 },
            },
          },
        ],
        byQueue: [
          {
            $group: {
              _id: '$queue',
              joined: { $sum: 1 },
              served: { $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] } },
              avgWaitMs: { $avg: '$waitMs' },
            },
          },
          { $lookup: { from: 'queues', localField: '_id', foreignField: '_id', as: 'queue' } },
          { $unwind: '$queue' },
          { $project: { _id: 0, queueId: '$_id', name: '$queue.name', joined: 1, served: 1, avgWaitMs: 1 } },
          { $sort: { joined: -1 } },
        ],
      },
    },
  ]);

  const k = result.kpis[0] ?? { total: 0, served: 0, noShows: 0, cancelled: 0 };
  const toMin = (ms?: number | null) => (ms == null ? null : Math.round((ms / MIN) * 10) / 10);

  return {
    range: { days, since, timezone },
    kpis: {
      total: k.total,
      served: k.served,
      noShows: k.noShows,
      cancelled: k.cancelled,
      noShowRate: k.total ? Math.round((k.noShows / k.total) * 1000) / 10 : 0,
      avgWaitMinutes: toMin(k.avgWaitMs),
      p90WaitMinutes: toMin(k.p90WaitMs?.[0]),
      avgServiceMinutes: toMin(k.avgServiceMs),
    },
    daily: result.daily.map((d: { _id: string; joined: number; served: number; noShows: number; avgWaitMs: number }) => ({
      date: d._id,
      joined: d.joined,
      served: d.served,
      noShows: d.noShows,
      avgWaitMinutes: toMin(d.avgWaitMs),
    })),
    peakHours: result.peakHours.map((p: { _id: { dow: number; hour: number }; count: number }) => ({
      dayOfWeek: p._id.dow,
      hour: p._id.hour,
      count: p.count,
    })),
    byQueue: result.byQueue.map((q: { queueId: string; name: string; joined: number; served: number; avgWaitMs: number }) => ({
      ...q,
      avgWaitMinutes: toMin(q.avgWaitMs),
      avgWaitMs: undefined,
    })),
  };
}
