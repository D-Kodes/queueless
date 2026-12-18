import { describe, it, expect } from 'vitest';
import { api, bearer } from './helpers.js';
import { seedDemo, DEMO } from '../src/demo/seed.js';

describe('analytics', () => {
  it('aggregates KPIs, daily trend, peak hours and per-queue stats for the owner', async () => {
    await seedDemo();
    const login = await api().post('/api/auth/login').send({ email: DEMO.ownerEmail, password: DEMO.password }).expect(200);
    const res = await api().get('/api/analytics').query({ days: 14, tz: 'Asia/Kolkata' }).set(bearer(login.body.accessToken)).expect(200);

    expect(res.body.kpis.total).toBeGreaterThan(100);
    expect(res.body.kpis.avgWaitMinutes).toBeGreaterThan(0);
    expect(res.body.kpis.noShowRate).toBeGreaterThan(0);
    expect(res.body.daily.length).toBeGreaterThan(5);
    expect(res.body.byQueue).toHaveLength(3);
    expect(res.body.peakHours[0]).toHaveProperty('hour');
  });

  it('is owner-only and validates the time zone', async () => {
    await seedDemo();
    const staff = await api().post('/api/auth/login').send({ email: DEMO.staffEmail, password: DEMO.password }).expect(200);
    await api().get('/api/analytics').set(bearer(staff.body.accessToken)).expect(403);
    const owner = await api().post('/api/auth/login').send({ email: DEMO.ownerEmail, password: DEMO.password }).expect(200);
    await api().get('/api/analytics').query({ tz: 'Mars/Olympus' }).set(bearer(owner.body.accessToken)).expect(400);
  });
});
