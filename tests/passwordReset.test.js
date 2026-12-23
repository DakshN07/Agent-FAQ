const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const app = require('../server');
const config = require('../config/env');

describe('Password reset and invite API validation', () => {
  beforeAll(async () => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
  });

  afterAll(async () => {
    await mongoose.connection.close();
  });

  it('rejects forgot-password requests with an invalid email', async () => {
    const res = await request(app).post('/api/auth/forgot-password').send({ email: 'not-an-email' });
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/email/i);
  });

  it('rejects reset-password requests with a short password', async () => {
    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: 'a'.repeat(40), password: 'short' });
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/password/i);
  });

  it('rejects reset-password requests with a malformed token', async () => {
    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: 'too-short', password: 'long-enough-password' });
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/token/i);
  });

  it('requires authentication to accept an invite as an existing account', async () => {
    const res = await request(app)
      .post('/api/auth/accept-invite-existing')
      .send({ token: 'a'.repeat(20) });
    expect(res.statusCode).toBe(401);
  });

  it('rejects a team invite JWT when replayed as a bearer session token', async () => {
    const inviteToken = jwt.sign(
      {
        email: 'invitee@example.com',
        organization: 'Workspace',
        eventId: '507f1f77bcf86cd799439011',
      },
      config.jwt.secret,
      { expiresIn: '1h' }
    );

    const res = await request(app)
      .post('/api/auth/accept-invite-existing')
      .set('Authorization', `Bearer ${inviteToken}`)
      .send({ token: inviteToken });

    expect(res.statusCode).toBe(401);
  });
});
