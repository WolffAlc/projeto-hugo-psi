import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  ensureSchema,
  fetchMercadoPagoPayment,
  generateId,
  getPool,
  handleApiError,
  isDatabaseConfigured,
  isMercadoPagoConfigured,
  mapAppointmentRow,
  sendEmailNotification,
} from './_lib/db';

function verifyMercadoPagoSignature(req: VercelRequest, dataId: string): boolean {
  const secret = process.env.MP_WEBHOOK_SECRET?.trim();
  if (!secret) return true;

  const signatureHeaderRaw = req.headers['x-signature'];
  const requestIdHeaderRaw = req.headers['x-request-id'];
  const signatureHeader = Array.isArray(signatureHeaderRaw)
    ? signatureHeaderRaw[0]
    : signatureHeaderRaw;
  const requestId = Array.isArray(requestIdHeaderRaw)
    ? requestIdHeaderRaw[0]
    : requestIdHeaderRaw;

  if (!signatureHeader || !requestId) return false;

  const parts = Object.fromEntries(
    signatureHeader.split(',').map((chunk) => {
      const [k, v] = chunk.split('=');
      return [k?.trim(), v?.trim()];
    })
  );

  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1) return false;

  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
  const expected = crypto.createHmac('sha256', secret).update(manifest).digest('hex');

  const a = Buffer.from(v1);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method === 'GET') {
    res.status(200).json({ ok: true, provider: 'mercadopago' });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  if (!isDatabaseConfigured() || !isMercadoPagoConfigured()) {
    res.status(200).json({ ignored: true, reason: 'INTEGRATION_NOT_CONFIGURED' });
    return;
  }

  const body = (req.body ?? {}) as {
    type?: string;
    topic?: string;
    action?: string;
    data?: { id?: string | number };
  };
  const query = (req.query ?? {}) as Record<string, string | string[] | undefined>;
  const topic = String(body.type || body.topic || query.type || query.topic || '').toLowerCase();
  const rawId = body.data?.id ?? query['data.id'] ?? query.id;
  const paymentId = rawId ? String(rawId).trim() : '';

  if (!paymentId || (topic && topic !== 'payment')) {
    res.status(200).json({ ignored: true });
    return;
  }

  if (!verifyMercadoPagoSignature(req, paymentId)) {
    res.status(401).json({ error: 'INVALID_WEBHOOK_SIGNATURE' });
    return;
  }

  try {
    const mpPayment = await fetchMercadoPagoPayment(paymentId);

    if (mpPayment.status !== 'approved' || !mpPayment.externalReference) {
      res.status(200).json({ received: true, status: mpPayment.status });
      return;
    }

    await ensureSchema();
    const pool = getPool();

    const currentRes = await pool.query(
      `SELECT * FROM appointments WHERE UPPER(protocolo) = UPPER($1) LIMIT 1`,
      [mpPayment.externalReference]
    );

    if (currentRes.rows.length === 0) {
      res.status(200).json({ received: true, matched: false });
      return;
    }

    const current = mapAppointmentRow(currentRes.rows[0] as Record<string, unknown>);
    if (current.pagamentoStatus === 'pago') {
      res.status(200).json({ received: true, alreadyPaid: true });
      return;
    }

    const nowISO = new Date().toISOString();
    const updatedRes = await pool.query(
      `
      UPDATE appointments
      SET pagamento_status = 'pago',
          payment_provider = 'mercadopago',
          payment_id = $2,
          pago_em_iso = $3::timestamptz,
          atualizado_em_iso = $3::timestamptz
      WHERE id = $1
      RETURNING *
      `,
      [current.id, mpPayment.id, nowISO]
    );

    const updated = mapAppointmentRow(updatedRes.rows[0] as Record<string, unknown>);

    await pool.query(
      `
      INSERT INTO admin_notifications (id, titulo, descricao, tipo, lida, criado_em_iso)
      VALUES ($1, $2, $3, 'pagamento', FALSE, $4::timestamptz)
      `,
      [
        generateId('notif'),
        'Pagamento confirmado automaticamente',
        `${updated.pacienteNome} concluiu o pagamento (${updated.pacoteNome || 'Sessão individual'}) — Protocolo ${updated.protocolo}.`,
        nowISO,
      ]
    );

    await sendEmailNotification({
      subject: `[Pagamento Confirmado] ${updated.protocolo} — ${updated.pacienteNome}`,
      html: `
        <h2>Pagamento confirmado via Mercado Pago</h2>
        <p><strong>Protocolo:</strong> ${updated.protocolo}</p>
        <p><strong>Paciente:</strong> ${updated.pacienteNome}</p>
        <p><strong>Plano / Pacote:</strong> ${updated.pacoteNome || 'Sessão individual'}</p>
        <p><strong>Valor:</strong> R$ ${updated.valorReais.toFixed(2).replace('.', ',')}</p>
        <p><strong>ID do pagamento MP:</strong> ${mpPayment.id}</p>
      `,
    });

    res.status(200).json({ received: true, paid: true, protocolo: updated.protocolo });
  } catch (err) {
    handleApiError(res, err);
  }
}
