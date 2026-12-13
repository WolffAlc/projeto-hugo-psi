import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  createMercadoPagoPreference,
  ensureSchema,
  getPool,
  getPublicSiteUrl,
  handleApiError,
  isDatabaseConfigured,
  isMercadoPagoConfigured,
  mapAppointmentRow,
  matchesPatientContact,
} from './_lib/db';

interface CreatePaymentBody {
  protocolo?: string;
  contato?: string;
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  if (!isDatabaseConfigured()) {
    res.status(503).json({
      error: 'DATABASE_NOT_CONFIGURED',
      message: 'Banco PostgreSQL (DATABASE_URL) não configurado.',
    });
    return;
  }

  const body = (req.body ?? {}) as CreatePaymentBody;
  const protocolo = String(body.protocolo ?? '').trim().toUpperCase();
  const contato = String(body.contato ?? '').trim();

  if (!protocolo || !contato) {
    res.status(400).json({
      error: 'INVALID_PAYLOAD',
      message: 'Informe o código de protocolo e o e-mail ou telefone cadastrado.',
    });
    return;
  }

  try {
    await ensureSchema();
    const pool = getPool();
    const result = await pool.query(
      `SELECT * FROM appointments WHERE UPPER(protocolo) = $1 LIMIT 1`,
      [protocolo]
    );

    if (result.rows.length === 0) {
      res.status(404).json({
        error: 'NOT_FOUND',
        message: 'Nenhuma solicitação encontrada para este protocolo e contato.',
      });
      return;
    }

    const appointment = mapAppointmentRow(result.rows[0] as Record<string, unknown>);
    if (!matchesPatientContact(appointment.pacienteEmail, appointment.pacienteTelefone, contato)) {
      res.status(404).json({
        error: 'NOT_FOUND',
        message: 'Nenhuma solicitação encontrada para este protocolo e contato.',
      });
      return;
    }

    if (appointment.pagamentoStatus === 'pago') {
      res.status(200).json({ alreadyPaid: true, appointment });
      return;
    }

    if (appointment.status !== 'confirmada') {
      res.status(409).json({
        error: 'AWAITING_CONFIRMATION',
        message:
          'O pagamento é liberado somente após a confirmação manual do horário pelo psicólogo.',
      });
      return;
    }

    if (appointment.paymentUrl) {
      res.status(200).json({
        paymentUrl: appointment.paymentUrl,
        appointment,
      });
      return;
    }

    if (!isMercadoPagoConfigured()) {
      res.status(503).json({
        error: 'PAYMENT_NOT_CONFIGURED',
        message:
          'O pagamento online está aguardando a configuração da chave do Mercado Pago (MP_ACCESS_TOKEN).',
      });
      return;
    }

    const { initPoint } = await createMercadoPagoPreference(appointment, getPublicSiteUrl(req));
    const updatedRes = await pool.query(
      `
      UPDATE appointments
      SET payment_provider = 'mercadopago',
          payment_url = $2,
          atualizado_em_iso = NOW()
      WHERE id = $1
      RETURNING *
      `,
      [appointment.id, initPoint]
    );

    const updated = mapAppointmentRow(updatedRes.rows[0] as Record<string, unknown>);
    res.status(200).json({
      paymentUrl: initPoint,
      appointment: updated,
    });
  } catch (err) {
    handleApiError(res, err);
  }
}
