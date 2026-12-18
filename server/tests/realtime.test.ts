import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as client, type Socket } from 'socket.io-client';
import { app, registerOwner, createQueue, join, api, bearer } from './helpers.js';
import { initSocket, closeSocket } from '../src/sockets/index.js';

let server: http.Server;
let url: string;

beforeAll(async () => {
  server = http.createServer(app);
  initSocket(server);
  await new Promise<void>((r) => server.listen(0, r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await closeSocket();
  server.close();
});

const once = <T>(socket: Socket, event: string) => new Promise<T>((resolve) => socket.once(event, resolve));

describe('real-time updates', () => {
  it('notifies the customer the moment their ticket is called', async () => {
    const owner = await registerOwner();
    const queue = await createQueue(owner.accessToken);
    const t = await join(queue.id);

    const socket = client(url, { transports: ['websocket'] });
    const ok = await socket.emitWithAck('ticket:subscribe', { ticketId: t.ticketId, token: t.accessToken });
    expect(ok).toBe(true);

    const changed = once<{ status: string }>(socket, 'ticket:changed');
    await api().post(`/api/queues/${queue.id}/call-next`).set(bearer(owner.accessToken)).send({}).expect(200);
    expect((await changed).status).toBe('called');
    socket.disconnect();
  });

  it('refuses ticket subscriptions with a wrong token', async () => {
    const owner = await registerOwner();
    const queue = await createQueue(owner.accessToken);
    const t = await join(queue.id);
    const socket = client(url, { transports: ['websocket'] });
    expect(await socket.emitWithAck('ticket:subscribe', { ticketId: t.ticketId, token: 'wrong' })).toBe(false);
    socket.disconnect();
  });

  it('broadcasts queue changes to staff dashboards', async () => {
    const owner = await registerOwner();
    const queue = await createQueue(owner.accessToken);
    const socket = client(url, { transports: ['websocket'] });
    expect(await socket.emitWithAck('staff:subscribe', owner.accessToken)).toBe(true);
    const changed = once<{ queueId: string }>(socket, 'queue:changed');
    await join(queue.id);
    expect((await changed).queueId).toBe(queue.id);
    socket.disconnect();
  });
});
