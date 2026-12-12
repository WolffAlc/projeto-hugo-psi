import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  ensureSchema,
  generateId,
  getPool,
  handleApiError,
  isAdminAuthenticated,
  isDatabaseConfigured,
  mapAppointmentRow,
  mapServiceRow,
  normalizeServicePackages,
  type AdminNotificationRow,
  type AdminPatientRow,
  type AppointmentStatus,
  type AudienceGroup,
  type DayAvailabilityRow,
  type Modality,
  type PaymentStatus,
  type ServiceConfigRow,
} from './_lib/db';

type AdminPatchBody =
  | { action: 'update_appointment_status'; id: string; status: AppointmentStatus }
  | { action: 'toggle_payment_status'; id: string; pagamentoStatus: PaymentStatus }
  | {
      action: 'add_patient';
      nome: string;
      telefone: string;
      email: string;
      publico: AudienceGroup;
      modalidadePreferida: Modality;
    }
  | { action: 'update_availability'; availability: DayAvailabilityRow[] }
  | { action: 'update_service'; service: ServiceConfigRow }
  | { action: 'mark_notifications_read' };

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (!isAdminAuthenticated(req)) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Sessão administrativa expirada ou não autenticada.',
    });
    return;
  }

  if (!isDatabaseConfigured()) {
    res.status(503).json({
      error: 'DATABASE_NOT_CONFIGURED',
      message: 'Banco PostgreSQL (DATABASE_URL) não configurado.',
    });
    return;
  }

  try {
    await ensureSchema();
    const pool = getPool();

    if (req.method === 'GET') {
      const [apptsRes, patientsRes, notifsRes, availRes, serviceRes] = await Promise.all([
        pool.query(`SELECT * FROM appointments ORDER BY criado_em_iso DESC`),
        pool.query(`SELECT * FROM admin_patients ORDER BY cadastrado_em_iso DESC`),
        pool.query(`SELECT * FROM admin_notifications ORDER BY criado_em_iso DESC LIMIT 100`),
        pool.query(
          `SELECT day_key, label, ativo, horarios FROM availability_rules ORDER BY sort_order ASC`
        ),
        pool.query(`SELECT * FROM service_config WHERE id = 'psicoterapia-tcc' LIMIT 1`),
      ]);

      const appointments = apptsRes.rows.map((r) =>
        mapAppointmentRow(r as Record<string, unknown>)
      );

      const patients: AdminPatientRow[] = patientsRes.rows.map((r) => ({
        id: String(r.id),
        nome: String(r.nome),
        telefone: String(r.telefone),
        email: String(r.email ?? ''),
        publico: String(r.publico) as AudienceGroup,
        modalidadePreferida: String(r.modalidade_preferida) as Modality,
        cadastradoEmISO: new Date(String(r.cadastrado_em_iso)).toISOString(),
      }));

      const notifications: AdminNotificationRow[] = notifsRes.rows.map((r) => ({
        id: String(r.id),
        titulo: String(r.titulo),
        descricao: String(r.descricao),
        tipo: String(r.tipo) as AdminNotificationRow['tipo'],
        lida: Boolean(r.lida),
        criadoEmISO: new Date(String(r.criado_em_iso)).toISOString(),
      }));

      const availability: DayAvailabilityRow[] = availRes.rows.map((r) => ({
        key: String(r.day_key) as DayAvailabilityRow['key'],
        label: String(r.label),
        ativo: Boolean(r.ativo),
        horarios: (r.horarios as string[]) ?? [],
      }));

      const serviceConfig = serviceRes.rows[0]
        ? mapServiceRow(serviceRes.rows[0] as Record<string, unknown>)
        : null;

      res.status(200).json({
        appointments,
        patients,
        notifications,
        availability,
        serviceConfig,
      });
      return;
    }

    if (req.method === 'PATCH') {
      const body = (req.body ?? {}) as AdminPatchBody;
      const nowISO = new Date().toISOString();

      if (body.action === 'update_appointment_status') {
        const result = await pool.query(
          `
          UPDATE appointments
          SET status = $2, atualizado_em_iso = $3::timestamptz
          WHERE id = $1
          RETURNING *
          `,
          [body.id, body.status, nowISO]
        );
        if (result.rows.length === 0) {
          res.status(404).json({ error: 'NOT_FOUND' });
          return;
        }
        res.status(200).json({
          appointment: mapAppointmentRow(result.rows[0] as Record<string, unknown>),
        });
        return;
      }

      if (body.action === 'toggle_payment_status') {
        const result = await pool.query(
          `
          UPDATE appointments
          SET pagamento_status = $2, atualizado_em_iso = $3::timestamptz
          WHERE id = $1
          RETURNING *
          `,
          [body.id, body.pagamentoStatus, nowISO]
        );
        if (result.rows.length === 0) {
          res.status(404).json({ error: 'NOT_FOUND' });
          return;
        }
        res.status(200).json({
          appointment: mapAppointmentRow(result.rows[0] as Record<string, unknown>),
        });
        return;
      }

      if (body.action === 'add_patient') {
        const id = generateId('pat');
        const result = await pool.query(
          `
          INSERT INTO admin_patients (
            id, nome, telefone, email, publico, modalidade_preferida, cadastrado_em_iso
          ) VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz)
          RETURNING *
          `,
          [
            id,
            body.nome.trim(),
            body.telefone.trim(),
            body.email.trim(),
            body.publico,
            body.modalidadePreferida,
            nowISO,
          ]
        );
        const r = result.rows[0];
        res.status(201).json({
          patient: {
            id: String(r.id),
            nome: String(r.nome),
            telefone: String(r.telefone),
            email: String(r.email ?? ''),
            publico: String(r.publico) as AudienceGroup,
            modalidadePreferida: String(r.modalidade_preferida) as Modality,
            cadastradoEmISO: new Date(String(r.cadastrado_em_iso)).toISOString(),
          },
        });
        return;
      }

      if (body.action === 'update_availability') {
        for (const day of body.availability) {
          await pool.query(
            `
            UPDATE availability_rules
            SET ativo = $2, horarios = $3::jsonb
            WHERE day_key = $1
            `,
            [day.key, day.ativo, JSON.stringify(day.horarios)]
          );
        }
        res.status(200).json({ ok: true });
        return;
      }

      if (body.action === 'update_service') {
        const s = body.service;
        const normalizedPackages = normalizeServicePackages(s.pacotes, s.valorReais);
        const singleSessionPkg = normalizedPackages.find((p) => p.sessoes === 1);
        const syncedValorReais = singleSessionPkg ? singleSessionPkg.valorReais : s.valorReais;
        await pool.query(
          `
          UPDATE service_config
          SET nome = $2,
              descricao = $3,
              duracao_minutos = $4,
              valor_reais = $5,
              modalidades_ativas = $6::jsonb,
              diferencial = $7,
              pacotes = $8::jsonb,
              ativo = $9,
              updated_at = NOW()
          WHERE id = 'psicoterapia-tcc'
          `,
          [
            s.id,
            s.nome,
            s.descricao,
            s.duracaoMinutos,
            syncedValorReais,
            JSON.stringify(s.modalidadesAtivas),
            s.diferencial,
            JSON.stringify(normalizedPackages),
            s.ativo,
          ]
        );
        res.status(200).json({ ok: true });
        return;
      }

      if (body.action === 'mark_notifications_read') {
        await pool.query(`UPDATE admin_notifications SET lida = TRUE WHERE lida = FALSE`);
        res.status(200).json({ ok: true });
        return;
      }

      res.status(400).json({ error: 'UNSUPPORTED_ACTION' });
      return;
    }

    res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  } catch (err) {
    handleApiError(res, err);
  }
}
