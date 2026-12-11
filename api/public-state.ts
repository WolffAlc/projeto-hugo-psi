import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  ensureSchema,
  getPool,
  handleApiError,
  isDatabaseConfigured,
  mapServiceRow,
} from './_lib/db';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'GET') {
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

  try {
    await ensureSchema();
    const pool = getPool();

    const [serviceRes, availRes, occupiedRes] = await Promise.all([
      pool.query(`SELECT * FROM service_config WHERE id = 'psicoterapia-tcc' LIMIT 1`),
      pool.query(
        `SELECT day_key, label, ativo, horarios FROM availability_rules ORDER BY sort_order ASC`
      ),
      pool.query(`
        SELECT data_iso, horario
        FROM appointments
        WHERE status IN ('pendente', 'confirmada', 'remarcada')
          AND data_iso >= CURRENT_DATE
      `),
    ]);

    const serviceConfig = serviceRes.rows[0]
      ? mapServiceRow(serviceRes.rows[0] as Record<string, unknown>)
      : null;

    const availability = availRes.rows.map((r) => ({
      key: String(r.day_key),
      label: String(r.label),
      ativo: Boolean(r.ativo),
      horarios: (r.horarios as string[]) ?? [],
    }));

    // LGPD: retorna apenas data e horário ocupados, sem expor dados pessoais publicamente
    const occupiedSlots = occupiedRes.rows.map((r) => {
      const rawDate = r.data_iso;
      const dataISO =
        rawDate instanceof Date
          ? rawDate.toISOString().split('T')[0]
          : String(rawDate).split('T')[0];
      return {
        dataISO,
        horario: String(r.horario),
      };
    });

    res.status(200).json({
      connected: true,
      serviceConfig,
      availability,
      occupiedSlots,
    });
  } catch (err) {
    handleApiError(res, err);
  }
}
