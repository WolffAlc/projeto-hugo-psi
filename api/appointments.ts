import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  ensureSchema,
  generateId,
  generateProtocol,
  getPool,
  getWeekdayKeyFromISO,
  handleApiError,
  isDatabaseConfigured,
  mapAppointmentRow,
  normalizeServicePackages,
  sendEmailNotification,
  type AudienceGroup,
  type Modality,
} from './_lib/db';

interface CreateAppointmentBody {
  pacienteNome?: string;
  pacienteTelefone?: string;
  pacienteEmail?: string;
  publico?: AudienceGroup;
  modalidade?: Modality;
  dataISO?: string;
  horario?: string;
  pacoteId?: string;
  observacaoLogistica?: string;
}

const VALID_AUDIENCES: AudienceGroup[] = ['Crianças', 'Adolescentes', 'Adultos', 'Idosos'];
const VALID_MODALITIES: Modality[] = ['Presencial', 'Online'];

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

  const body = (req.body ?? {}) as CreateAppointmentBody;
  const pacienteNome = String(body.pacienteNome ?? '').trim();
  const pacienteTelefone = String(body.pacienteTelefone ?? '').trim();
  const pacienteEmail = String(body.pacienteEmail ?? '').trim();
  const publico = body.publico;
  const modalidade = body.modalidade;
  const dataISO = String(body.dataISO ?? '').trim();
  const horario = String(body.horario ?? '').trim();
  const observacaoLogistica = String(body.observacaoLogistica ?? '').trim().slice(0, 300);

  if (
    !pacienteNome ||
    !pacienteTelefone ||
    !pacienteEmail ||
    !publico ||
    !VALID_AUDIENCES.includes(publico) ||
    !modalidade ||
    !VALID_MODALITIES.includes(modalidade) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(dataISO) ||
    !/^\d{2}:\d{2}$/.test(horario)
  ) {
    res.status(400).json({
      error: 'INVALID_PAYLOAD',
      message: 'Dados obrigatórios inválidos ou incompletos.',
    });
    return;
  }

  const weekday = getWeekdayKeyFromISO(dataISO);
  if (!weekday || weekday === 'dom') {
    res.status(400).json({
      error: 'INVALID_DAY',
      message: 'Os atendimentos ocorrem de Segunda a Sábado.',
    });
    return;
  }

  try {
    await ensureSchema();
    const pool = getPool();
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const serviceRes = await client.query(
        `SELECT valor_reais, pacotes, ativo, modalidades_ativas FROM service_config WHERE id = 'psicoterapia-tcc' LIMIT 1`
      );
      const service = serviceRes.rows[0];
      if (!service || !service.ativo) {
        await client.query('ROLLBACK');
        res.status(409).json({
          error: 'BOOKING_PAUSED',
          message: 'Os agendamentos estão temporariamente pausados.',
        });
        return;
      }

      const activeModalities = (service.modalidades_ativas as string[]) ?? [];
      if (!activeModalities.includes(modalidade)) {
        await client.query('ROLLBACK');
        res.status(400).json({
          error: 'MODALITY_UNAVAILABLE',
          message: 'Modalidade selecionada indisponível no momento.',
        });
        return;
      }

      const dayRes = await client.query(
        `SELECT ativo, horarios FROM availability_rules WHERE day_key = $1 LIMIT 1`,
        [weekday]
      );
      const dayRule = dayRes.rows[0];
      const allowedSlots = (dayRule?.horarios as string[]) ?? [];
      if (!dayRule || !dayRule.ativo || !allowedSlots.includes(horario)) {
        await client.query('ROLLBACK');
        res.status(409).json({
          error: 'SLOT_NOT_AVAILABLE',
          message: 'Este horário não está habilitado na agenda.',
        });
        return;
      }

      const id = generateId('appt');
      const protocolo = generateProtocol();
      const baseValorReais = Number(service.valor_reais ?? 120);
      const pacotes = normalizeServicePackages(service.pacotes, baseValorReais);
      const selectedPkg =
        pacotes.find((p) => p.ativo && p.id === String(body.pacoteId ?? '')) ??
        pacotes.find((p) => p.ativo) ??
        pacotes[0];
      const valorReais = selectedPkg ? selectedPkg.valorReais : baseValorReais;
      const pacoteNome = selectedPkg ? selectedPkg.nome : 'Sessão individual';
      const nowISO = new Date().toISOString();

      const insertRes = await client.query(
        `
        INSERT INTO appointments (
          id, protocolo, paciente_nome, paciente_telefone, paciente_email,
          publico, modalidade, data_iso, horario, status, pagamento_status,
          valor_reais, pacote_nome, observacao_logistica, criado_em_iso, atualizado_em_iso
        ) VALUES (
          $1, $2, $3, $4, $5,
          $6, $7, $8::date, $9, 'pendente', 'pendente',
          $10, $11, $12, $13::timestamptz, $13::timestamptz
        )
        RETURNING *
        `,
        [
          id,
          protocolo,
          pacienteNome,
          pacienteTelefone,
          pacienteEmail,
          publico,
          modalidade,
          dataISO,
          horario,
          valorReais,
          pacoteNome,
          observacaoLogistica,
          nowISO,
        ]
      );

      // Cadastro administrativo automático (apenas dados básicos de contato)
      const existingPatient = await client.query(
        `SELECT id FROM admin_patients WHERE LOWER(email) = LOWER($1) OR telefone = $2 LIMIT 1`,
        [pacienteEmail, pacienteTelefone]
      );
      if (existingPatient.rows.length === 0) {
        await client.query(
          `
          INSERT INTO admin_patients (
            id, nome, telefone, email, publico, modalidade_preferida, cadastrado_em_iso
          ) VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz)
          `,
          [
            generateId('pat'),
            pacienteNome,
            pacienteTelefone,
            pacienteEmail,
            publico,
            modalidade,
            nowISO,
          ]
        );
      }

      await client.query(
        `
        INSERT INTO admin_notifications (id, titulo, descricao, tipo, lida, criado_em_iso)
        VALUES ($1, $2, $3, 'agendamento', FALSE, $4::timestamptz)
        `,
        [
          generateId('notif'),
          'Nova solicitação de agendamento',
          `${pacienteNome} solicitou ${pacoteNome} (${modalidade}) em ${dataISO} às ${horario} (Protocolo ${protocolo}).`,
          nowISO,
        ]
      );

      await client.query('COMMIT');

      const created = mapAppointmentRow(insertRes.rows[0] as Record<string, unknown>);

      const emailResult = await sendEmailNotification({
        subject: `Nova solicitação de agendamento: ${created.protocolo} — ${created.pacienteNome}`,
        replyTo: created.pacienteEmail,
        html: `
          <h2>Nova solicitação de agendamento</h2>
          <p><strong>Protocolo:</strong> ${created.protocolo}</p>
          <p><strong>Paciente:</strong> ${created.pacienteNome}</p>
          <p><strong>Público:</strong> ${created.publico}</p>
          <p><strong>Plano / Pacote:</strong> ${created.pacoteNome || pacoteNome}</p>
          <p><strong>Modalidade:</strong> ${created.modalidade}</p>
          <p><strong>Data e horário solicitados:</strong> ${created.dataISO} às ${created.horario}</p>
          <p><strong>Telefone / WhatsApp:</strong> ${created.pacienteTelefone}</p>
          <p><strong>E-mail:</strong> ${created.pacienteEmail}</p>
          <p><strong>Observação logística:</strong> ${created.observacaoLogistica || 'Nenhuma'}</p>
          <p>Acesse o Painel Administrativo do site para confirmar manualmente.</p>
        `,
      });

      res.status(201).json({
        appointment: created,
        emailNotified: emailResult.sent,
      });
    } catch (innerErr: unknown) {
      await client.query('ROLLBACK').catch(() => undefined);
      const pgCode =
        typeof innerErr === 'object' && innerErr !== null && 'code' in innerErr
          ? String((innerErr as { code?: string }).code)
          : '';
      if (pgCode === '23505') {
        res.status(409).json({
          error: 'SLOT_ALREADY_BOOKED',
          message: 'Este horário acabou de ser reservado. Escolha outro horário disponível.',
        });
        return;
      }
      throw innerErr;
    } finally {
      client.release();
    }
  } catch (err) {
    handleApiError(res, err);
  }
}
