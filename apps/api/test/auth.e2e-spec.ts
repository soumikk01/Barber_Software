import request from 'supertest';
import { createTestApp, destroyTestApp, TestContext } from './test-utils';

describe('Auth & Session Security (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await destroyTestApp(ctx);
  });

  it('rejects unauthenticated access to protected routes', async () => {
    await request(ctx.app.getHttpServer()).get('/api/v1/products').expect(401);
  });

  it('validates owner registration input, creates an owner session, and rejects duplicates', async () => {
    const server = ctx.app.getHttpServer();

    await request(server)
      .post('/api/v1/auth/register')
      .send({ email: 'hacker@example.com', password: 'Password1' })
      .expect(400);

    const payload = {
      ownerName: 'New Shop Owner',
      shopName: 'Hairmo Test Studio',
      phone: '+919876500099',
      email: 'newowner@testsalon.com',
      password: 'Password1',
    };

    const res = await request(server)
      .post('/api/v1/auth/register')
      .send(payload)
      .expect(201);

    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.user.email).toBe(payload.email);
    expect(res.body.data.user.passwordHash).toBeUndefined();
    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies?.length).toBeGreaterThan(0);

    await request(server).post('/api/v1/auth/register').send(payload).expect(409);
  });

  it('rejects invalid credentials', async () => {
    await request(ctx.app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: ctx.ownerCreds.email, password: 'WrongPassword1' })
      .expect(401);
  });

  it('logs in, rotates refresh token cookie, and detects token reuse', async () => {
    const server = ctx.app.getHttpServer();
    const loginRes = await request(server)
      .post('/api/v1/auth/login')
      .send({ identifier: ctx.ownerCreds.email, password: ctx.ownerCreds.password })
      .expect(200);

    expect(loginRes.body.success).toBe(true);
    expect(loginRes.body.data.accessToken).toBeTruthy();
    expect(loginRes.body.data.user.passwordHash).toBeUndefined();

    const cookies = loginRes.headers['set-cookie'] as unknown as string[];
    expect(cookies?.length).toBeGreaterThan(0);
    const firstCookie = cookies[0].split(';')[0];

    // First refresh rotates token
    const refreshRes = await request(server)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [firstCookie])
      .expect(200);

    const rotatedCookies = refreshRes.headers['set-cookie'] as unknown as string[];
    const secondCookie = rotatedCookies[0].split(';')[0];
    expect(secondCookie).not.toEqual(firstCookie);

    // Replaying the old rotated cookie must fail AND revoke the family
    await request(server).post('/api/v1/auth/refresh').set('Cookie', [firstCookie]).expect(401);

    // The second cookie from the same family is now also revoked
    await request(server).post('/api/v1/auth/refresh').set('Cookie', [secondCookie]).expect(401);
  });

  it('returns health status publicly', async () => {
    const res = await request(ctx.app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.database).toBe('connected');
  });
});
