import { describe, it, expect } from 'vitest';
import { api, registerOwner, bearer } from './helpers.js';

const refreshCookie = (cookies: string[]) => cookies.find((c) => c.startsWith('ql_rt='))!.split(';')[0];

describe('auth', () => {
  it('registers an owner with a business and returns an access token + httpOnly refresh cookie', async () => {
    const res = await registerOwner({ businessName: 'Happy Teeth' });
    expect(res.accessToken).toBeTypeOf('string');
    expect(res.user.role).toBe('owner');
    expect(res.user.passwordHash).toBeUndefined();
    expect(res.business.slug).toMatch(/^happy-teeth-/);
    expect(res.cookies.join(';')).toMatch(/HttpOnly/i);
  });

  it('rejects duplicate emails and invalid input', async () => {
    const owner = await registerOwner();
    await api()
      .post('/api/auth/register')
      .send({ name: 'X', email: owner.user.email, password: 'Passw0rd!', businessName: 'Dup' })
      .expect(400); // name too short
    await api()
      .post('/api/auth/register')
      .send({ name: 'Xavier', email: owner.user.email, password: 'Passw0rd!', businessName: 'Dup' })
      .expect(409);
  });

  it('logs in and refuses a wrong password with a generic message', async () => {
    const owner = await registerOwner();
    await api().post('/api/auth/login').send({ email: owner.user.email, password: owner.password }).expect(200);
    const bad = await api().post('/api/auth/login').send({ email: owner.user.email, password: 'nope-nope' }).expect(401);
    expect(bad.body.error.message).toBe('Invalid email or password');
  });

  it('protects /me and accepts a valid token', async () => {
    const owner = await registerOwner();
    await api().get('/api/auth/me').expect(401);
    const me = await api().get('/api/auth/me').set(bearer(owner.accessToken)).expect(200);
    expect(me.body.user.email).toBe(owner.user.email);
  });

  it('rotates refresh tokens and revokes the whole session when an old token is replayed', async () => {
    const owner = await registerOwner();
    const first = refreshCookie(owner.cookies);

    const r1 = await api().post('/api/auth/refresh').set('Cookie', first).expect(200);
    const second = refreshCookie(r1.headers['set-cookie'] as unknown as string[]);
    expect(second).not.toBe(first);

    // Replaying the first (already rotated) token = theft signal
    await api().post('/api/auth/refresh').set('Cookie', first).expect(401);
    // ...which also kills the legitimate newer token
    await api().post('/api/auth/refresh').set('Cookie', second).expect(401);
  });

  it('logout revokes the refresh token', async () => {
    const owner = await registerOwner();
    const cookie = refreshCookie(owner.cookies);
    await api().post('/api/auth/logout').set('Cookie', cookie).expect(204);
    await api().post('/api/auth/refresh').set('Cookie', cookie).expect(401);
  });
});
