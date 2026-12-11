import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  ensureSchema,
  generateId,
  getPool,
  getWeekdayKeyFromISO,
  handleApiError,
  isDatabaseConfigured,
  mapAppointmentRow,
  sendEmailNotification,
} from './_lib/db';

interface ManageBody {
  action?: 'lookup' | 'reschedule' | 'cancel';
  protocolo?: string;
  contato?: string;
  novaDataISO?: string;
  novoHorario?: string;
}

function matchesPatientContact(
  storedEmail: string,
  storedPhone: string,
  providedContact: string
): boolean {
  const normalized = providedContact.trim().toLowerCase();
  if (!normalized) return false;
  if (storedEmail.trim().toLowerCase() === normalized) return true;
  const cleanStored = storedPhone.replace(/\D/g, '');
  const cleanInput = normalized.replace(/\D/g, '');
  return cleanInput.length >= 6 && cleanStored.includes(cleanInput);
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

  const body = (req.body ?? {}) as ManageBody;
  const action = body.action;
  const protocolo = String(body.protocolo ?? '').trim().toUpperCase();
  const contato = String(body.contato ?? '').trim();

  if (!action || !protocolo || !contato) {
    res.status(400).json({
      error: 'INVALID_PAYLOAD',
      message: 'Informe ação, protocolo e e-mail ou telefone cadastrado.',
    });
    return;
  }

  try {
    await ensureSchema();
    const pool = getPool();
    const lookupRes = await pool.query(
      `SELECT * FROM appointments WHERE UPPER(protocolo) = $1 LIMIT 1`,
      [protocolo]
    );

    if (lookupRes.rows.length === 0) {
      res.status(404).json({
        error: 'NOT_FOUND',
        message: 'Nenhuma solicitação encontrada para este protocolo e contato.',
      });
      return;
    }

    const current = mapAppointmentRow(lookupRes.rows[0] as Record<string, unknown>);
    if (!matchesPatientContact(current.pacienteEmail, current.pacienteTelefone, contato)) {
      res.status(404).json({
        error: 'NOT_FOUND',
        message: 'Nenhuma solicitação encontrada para este protocolo e contato.',
      });
      return;
    }

    if (action === 'lookup') {
      res.status(200).json({ appointment: current });
      return;
    }

    if (current.status === 'cancelada' || current.status === 'realizada') {
      res.status(409).json({
        error: 'IMMUTABLE_STATUS',
        message: 'Consultas já realizadas ou canceladas não podem ser alteradas.',
      });
      return;
    }

    const nowISO = new Date().toISOString();

    if (action === 'cancel') {
      const updatedRes = await pool.query(
        `
        UPDATE appointments
        SET status = 'cancelada', atualizado_em_iso = $2::timestamptz
        WHERE id = $1
        RETURNING *
        `,
        [current.id, nowISO]
      );
      const updated = mapAppointmentRow(updatedRes.rows[0] as Record<string, unknown>);

      await pool.query(
        `
        INSERT INTO admin_notifications (id, titulo, descricao, tipo, lida, criado_em_iso)
        VALUES ($1, $2, $3, 'cancelamento', FALSE, $4::timestamptz)
        `,
        [
          generateId('notif'),
          'Solicitação cancelada pelo paciente',
          `${updated.pacienteNome} cancelou ${updated.protocolo} (${updated.dataISO} às ${updated.horario}).`,
          nowISO,
        ]
      );

      await sendEmailNotification({
        subject: `[Cancelamento] ${updated.protocolo} — ${updated.pacienteNome}`,
        html: `<p>O paciente <strong>${updated.pacienteNome}</strong> cancelou a solicitação <strong>${updated.protocolo}</strong> (${updated.dataISO} às ${updated.horario}).</p>`,
      });

      res.status(200).json({ appointment: updated });
      return;
    }

    if (action === 'reschedule') {
      const novaDataISO = String(body.novaDataISO ?? '').trim();
      const novoHorario = String(body.novoHorario ?? '').trim();

      if (!/^\d{4}-\d{2}-\d{2}$/.test(novaDataISO) || !/^\d{2}:\d{2}$/.test(novoHorario)) {
        res.status(400).json({
          error: 'INVALID_RESCHEDULE_DATA',
          message: 'Informe uma nova data e horário válidos.',
        });
        return;
      }

      const weekday = getWeekdayKeyFromISO(novaDataISO);
      if (!weekday || weekday === 'dom') {
        res.status(400).json({
          error: 'INVALID_DAY',
          message: 'Os atendimentos ocorrem de Segunda a Sábado.',
        });
        return;
      }

      const dayRes = await pool.query(
        `SELECT ativo, horarios FROM availability_rules WHERE day_key = $1 LIMIT 1`,
        [weekday]
      );
      const dayRule = dayRes.rows[0];
      const allowedSlots = (dayRule?.horarios as string[]) ?? [];
      if (!dayRule || !dayRule.ativo || !allowedSlots.includes(novoHorario)) {
        res.status(409).json({
          error: 'SLOT_NOT_AVAILABLE',
          message: 'O horário escolhido não está disponível na agenda.',
        });
        return;
      }

      try {
        const updatedRes = await pool.query(
          `
          UPDATE appointments
          SET data_iso = $2::date, horario = $3, status = 'remarcada', atualizado_em_iso = $4::timestamptz
          WHERE id = $1
          RETURNING *
          `,
          [current.id, novaDataISO, novoHorario, nowISO]
        );
        const updated = mapAppointmentRow(updatedRes.rows[0] as Record<string, unknown>);

        await pool.query(
          `
          INSERT INTO admin_notifications (id, titulo, descricao, tipo, lida, criado_em_iso)
          VALUES ($1, $2, $3, 'remarcacao', FALSE, $4::timestamptz)
          `,
          [
            generateId('notif'),
            'Solicitação remarcada pelo paciente',
            `${updated.pacienteNome} (${updated.protocolo}) remarcou para ${updated.dataISO} às ${updated.horario}.`,
            nowISO,
          ]
        );

        await sendEmailNotification({
          subject: `[Remarcação] ${updated.protocolo} — ${updated.pacienteNome}`,
          html: `<p>O paciente <strong>${updated.pacienteNome}</strong> solicitou remarcação do protocolo <strong>${updated.protocolo}</strong> para <strong>${updated.dataISO} às ${updated.horario}</strong>. Aguarda confirmação manual.</p>`,
        });

        res.status(200).json({ appointment: updated });
      } catch (pgErr: unknown) {
        const code =
          typeof pgErr === 'object' && pgErr !== null && 'code' in pgErr
            ? String((pgErr as { code?: string }).code)
            : '';
        if (code === '23505') {
          res.status(409).json({
            error: 'SLOT_ALREADY_BOOKED',
            message: 'Este horário já está reservado. Escolha outro.',
          });
          return;
        }
        throw pgErr;
      }
      return;
    }

    res.status(400).json({ error: 'UNSUPPORTED_ACTION' });
  } catch (err) {
    handleApiError(res, err);
  }
}
