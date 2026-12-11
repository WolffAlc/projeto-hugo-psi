import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  checkAdminPassword,
  clearAdminCookie,
  isAdminAuthenticated,
  setAdminCookie,
  signSessionToken,
} from './_lib/db';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method === 'GET') {
    const passwordConfigured = Boolean(process.env.ADMIN_PASSWORD?.trim());
    res.status(200).json({
      authenticated: isAdminAuthenticated(req),
      passwordConfigured,
    });
    return;
  }

  if (req.method === 'DELETE') {
    clearAdminCookie(res);
    res.status(200).json({ authenticated: false });
    return;
  }

  if (req.method === 'POST') {
    if (!process.env.ADMIN_PASSWORD?.trim()) {
      res.status(503).json({
        error: 'ADMIN_PASSWORD_NOT_CONFIGURED',
        message: 'Defina ADMIN_PASSWORD no arquivo .env ou nas variáveis da Vercel.',
      });
      return;
    }

    const body = (req.body ?? {}) as { password?: string };
    const password = String(body.password ?? '');

    if (!checkAdminPassword(password)) {
      res.status(401).json({
        error: 'INVALID_CREDENTIALS',
        message: 'Senha administrativa inválida.',
      });
      return;
    }

    const token = signSessionToken(Date.now());
    setAdminCookie(res, token);
    res.status(200).json({ authenticated: true });
    return;
  }

  res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
}
