import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  ensureSchema,
  generateId,
  getPool,
  handleApiError,
  isDatabaseConfigured,
  sendEmailNotification,
} from './_lib/db';

interface ContactBody {
  nome?: string;
  email?: string;
  telefone?: string;
  assunto?: string;
  mensagem?: string;
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  const body = (req.body ?? {}) as ContactBody;
  const nome = String(body.nome ?? '').trim();
  const email = String(body.email ?? '').trim();
  const telefone = String(body.telefone ?? '').trim();
  const assunto = String(body.assunto ?? 'Contato pelo site').trim();
  const mensagem = String(body.mensagem ?? '').trim();

  if (!nome || !email || !mensagem) {
    res.status(400).json({
      error: 'INVALID_PAYLOAD',
      message: 'Preencha nome, e-mail e mensagem.',
    });
    return;
  }

  try {
    const emailResult = await sendEmailNotification({
      subject: `[Contato Site] ${assunto} — ${nome}`,
      replyTo: email,
      html: `
        <h2>Nova mensagem de contato</h2>
        <p><strong>Nome:</strong> ${nome}</p>
        <p><strong>E-mail:</strong> ${email}</p>
        <p><strong>Telefone:</strong> ${telefone || 'Não informado'}</p>
        <p><strong>Assunto:</strong> ${assunto}</p>
        <p><strong>Mensagem:</strong><br/>${mensagem.replace(/\n/g, '<br/>')}</p>
      `,
    });

    if (isDatabaseConfigured()) {
      await ensureSchema();
      const pool = getPool();
      await pool.query(
        `
        INSERT INTO admin_notifications (id, titulo, descricao, tipo, lida, criado_em_iso)
        VALUES ($1, $2, $3, 'contato', FALSE, $4::timestamptz)
        `,
        [
          generateId('notif'),
          'Nova mensagem de contato',
          `${nome} (${email}) enviou contato sobre "${assunto}".`,
          new Date().toISOString(),
        ]
      );
    }

    if (!emailResult.sent) {
      res.status(503).json({
        error: 'EMAIL_SERVICE_UNCONFIGURED',
        message:
          'Serviço de envio de e-mail (RESEND_API_KEY) ainda não configurado no servidor.',
      });
      return;
    }

    res.status(200).json({ sent: true });
  } catch (err) {
    handleApiError(res, err);
  }
}
