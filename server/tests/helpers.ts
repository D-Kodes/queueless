import request from 'supertest';
import { createApp } from '../src/app.js';

export const app = createApp();
export const api = () => request(app);

let n = 0;
export async function registerOwner(overrides: Record<string, string> = {}) {
  n++;
  const body = {
    name: 'Owner',
    email: `owner${n}_${Date.now()}@test.dev`,
    password: 'Passw0rd!',
    businessName: `Biz ${n}`,
    ...overrides,
  };
  const res = await api().post('/api/auth/register').send(body).expect(201);
  return { ...res.body, password: body.password, cookies: res.headers['set-cookie'] as unknown as string[] };
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function createQueue(token: string, body: Record<string, unknown> = {}) {
  const res = await api()
    .post('/api/queues')
    .set(bearer(token))
    .send({ name: 'General', prefix: 'A', ...body })
    .expect(201);
  return res.body.queue as { id: string };
}

export async function join(queueId: string, customerName = 'Cust') {
  const res = await api().post(`/api/public/queues/${queueId}/join`).send({ customerName }).expect(201);
  return res.body as { ticketId: string; accessToken: string; code: string };
}
