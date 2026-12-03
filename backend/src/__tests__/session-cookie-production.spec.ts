import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import jwt from '@fastify/jwt';
import { describe, expect, it } from 'vitest';
import { SessionManager } from '../modules/auth/session.manager.js';

async function issueCookie(isProduction: boolean): Promise<string> {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: 'test-secret-with-at-least-16-chars' });
  const manager = new SessionManager({ isProduction });
  app.get('/login', async (_request, reply) => {
    await manager.issueSessionCookie(reply, { contaId: 'conta-1', email: 'a@b.com' });
    return reply.status(204).send();
  });
  const response = await app.inject({ method: 'GET', url: '/login' });
  await app.close();
  return String(response.headers['set-cookie']);
}

describe('SessionManager — atributos do cookie por ambiente (deploy cross-site)', () => {
  it('em produção emite HttpOnly; Secure; SameSite=None', async () => {
    const header = await issueCookie(true);
    expect(header).toContain('HttpOnly');
    expect(header).toContain('Secure');
    expect(header).toContain('SameSite=None');
  });

  it('em desenvolvimento mantém SameSite=Lax sem Secure', async () => {
    const header = await issueCookie(false);
    expect(header).toContain('SameSite=Lax');
    expect(header).not.toContain('Secure');
  });
});
