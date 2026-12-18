import { describe, it, expect } from 'vitest';
import { api, registerOwner, bearer, createQueue, join } from './helpers.js';

async function addStaff(ownerToken: string) {
  const email = `staff_${Date.now()}_${Math.random().toString(36).slice(2)}@test.dev`;
  await api()
    .post('/api/team')
    .set(bearer(ownerToken))
    .send({ name: 'Staffer', email, password: 'Passw0rd!' })
    .expect(201);
  const res = await api().post('/api/auth/login').send({ email, password: 'Passw0rd!' }).expect(200);
  return res.body.accessToken as string;
}

describe('queues & tickets', () => {
  it('lets customers join and see their live position and ETA', async () => {
    const owner = await registerOwner();
    const queue = await createQueue(owner.accessToken, { defaultServiceMinutes: 5 });
    const t1 = await join(queue.id, 'Ann');
    const t2 = await join(queue.id, 'Ben');
    expect(t1.code).toBe('A-001');
    expect(t2.code).toBe('A-002');

    const view = await api().get(`/api/public/tickets/${t2.ticketId}`).query({ token: t2.accessToken }).expect(200);
    expect(view.body.position).toBe(2);
    expect(view.body.peopleAhead).toBe(1);
    expect(view.body.etaMinutes).toBe(5);
    expect(view.body.ticket.accessToken).toBeUndefined();
  });

  it('hides tickets from anyone without the access token', async () => {
    const owner = await registerOwner();
    const queue = await createQueue(owner.accessToken);
    const t = await join(queue.id);
    await api().get(`/api/public/tickets/${t.ticketId}`).query({ token: 'x'.repeat(20) }).expect(404);
  });

  it('calls customers first-in-first-out and enforces the status state machine', async () => {
    const owner = await registerOwner();
    const queue = await createQueue(owner.accessToken);
    const a = await join(queue.id, 'First');
    await join(queue.id, 'Second');

    const called = await api().post(`/api/queues/${queue.id}/call-next`).set(bearer(owner.accessToken)).send({}).expect(200);
    expect(called.body.ticket._id).toBe(a.ticketId);

    // called -> done is not allowed (must be serving first)
    await api().patch(`/api/tickets/${a.ticketId}/status`).set(bearer(owner.accessToken)).send({ status: 'done' }).expect(409);
    await api().patch(`/api/tickets/${a.ticketId}/status`).set(bearer(owner.accessToken)).send({ status: 'serving' }).expect(200);
    await api().patch(`/api/tickets/${a.ticketId}/status`).set(bearer(owner.accessToken)).send({ status: 'done' }).expect(200);
  });

  it('never hands the same ticket to two staff pressing "call next" at once', async () => {
    const owner = await registerOwner();
    const queue = await createQueue(owner.accessToken);
    for (let i = 0; i < 5; i++) await join(queue.id, `C${i}`);

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        api().post(`/api/queues/${queue.id}/call-next`).set(bearer(owner.accessToken)).send({}),
      ),
    );
    const ids = results.map((r) => r.body.ticket._id);
    expect(new Set(ids).size).toBe(5);
  });

  it('lets a customer cancel their own ticket', async () => {
    const owner = await registerOwner();
    const queue = await createQueue(owner.accessToken);
    const t = await join(queue.id);
    const res = await api().post(`/api/public/tickets/${t.ticketId}/cancel`).query({ token: t.accessToken }).expect(200);
    expect(res.body.ticket.status).toBe('cancelled');
  });

  it('refuses joins when the queue is closed or full', async () => {
    const owner = await registerOwner();
    const queue = await createQueue(owner.accessToken, { maxSize: 1 });
    await join(queue.id);
    await api().post(`/api/public/queues/${queue.id}/join`).send({ customerName: 'Late' }).expect(409);
    await api().patch(`/api/queues/${queue.id}`).set(bearer(owner.accessToken)).send({ isOpen: false }).expect(200);
    const pub = await api().get(`/api/public/queues/${queue.id}`).expect(200);
    expect(pub.body.queue.isOpen).toBe(false);
  });

  it('enforces roles: staff can run a queue but not create one or manage the team', async () => {
    const owner = await registerOwner();
    const staffToken = await addStaff(owner.accessToken);
    const queue = await createQueue(owner.accessToken);
    await join(queue.id);

    await api().post('/api/queues').set(bearer(staffToken)).send({ name: 'Nope' }).expect(403);
    await api().get('/api/team').set(bearer(staffToken)).expect(403);
    await api().patch(`/api/queues/${queue.id}`).set(bearer(staffToken)).send({ maxSize: 5 }).expect(403);
    await api().patch(`/api/queues/${queue.id}`).set(bearer(staffToken)).send({ isOpen: false }).expect(200);
    await api().post(`/api/queues/${queue.id}/call-next`).set(bearer(staffToken)).send({}).expect(200);
  });

  it('isolates tenants: one business cannot touch another business queue', async () => {
    const a = await registerOwner();
    const b = await registerOwner();
    const queue = await createQueue(a.accessToken);
    await api().get(`/api/queues/${queue.id}`).set(bearer(b.accessToken)).expect(404);
    await api().post(`/api/queues/${queue.id}/call-next`).set(bearer(b.accessToken)).send({}).expect(404);
    const list = await api().get('/api/queues').set(bearer(b.accessToken)).expect(200);
    expect(list.body.queues).toHaveLength(0);
  });

  it('rejects malformed ids and NoSQL-injection shaped input', async () => {
    const owner = await registerOwner();
    await api().get('/api/queues/not-an-id').set(bearer(owner.accessToken)).expect(400);
    await api().post('/api/auth/login').send({ email: { $gt: '' }, password: { $gt: '' } }).expect(400);
  });
});
