import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import nodemailer from 'nodemailer';
import { Pool } from 'pg';

export type Modality = 'Presencial' | 'Online';
export type AudienceGroup = 'Crianças' | 'Adolescentes' | 'Adultos' | 'Idosos';
export type AppointmentStatus = 'pendente' | 'confirmada' | 'realizada' | 'cancelada' | 'remarcada';
export type PaymentStatus = 'pendente' | 'pago' | 'isento';
export type WeekdayKey = 'seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sab';

export interface ServicePackageRow {
  id: string;
  nome: string;
  sessoes: number;
  valorReais: number;
  descricao: string;
  destaque: boolean;
  ativo: boolean;
}

export interface ServiceConfigRow {
  id: string;
  nome: string;
  abordagem: string;
  descricao: string;
  duracaoMinutos: number;
  valorReais: number;
  modalidadesAtivas: Modality[];
  publicosAtendidos: AudienceGroup[];
  diferencial: string;
  pacotes: ServicePackageRow[];
  ativo: boolean;
}

export interface DayAvailabilityRow {
  key: WeekdayKey;
  label: string;
  ativo: boolean;
  horarios: string[];
}

export interface AppointmentRow {
  id: string;
  protocolo: string;
  pacienteNome: string;
  pacienteTelefone: string;
  pacienteEmail: string;
  publico: AudienceGroup;
  modalidade: Modality;
  dataISO: string;
  horario: string;
  status: AppointmentStatus;
  pagamentoStatus: PaymentStatus;
  valorReais: number;
  pacoteNome?: string;
  paymentProvider?: string;
  paymentId?: string;
  paymentUrl?: string;
  pagoEmISO?: string | null;
  observacaoLogistica: string;
  criadoEmISO: string;
  atualizadoEmISO: string;
}

export interface AdminPatientRow {
  id: string;
  nome: string;
  telefone: string;
  email: string;
  publico: AudienceGroup;
  modalidadePreferida: Modality;
  cadastradoEmISO: string;
}

export interface AdminNotificationRow {
  id: string;
  titulo: string;
  descricao: string;
  tipo: 'agendamento' | 'remarcacao' | 'cancelamento' | 'contato' | 'pagamento';
  lida: boolean;
  criadoEmISO: string;
}

const PROFESSIONAL_EMAIL = 'hugohpsicologo@gmail.com';
const SESSION_COOKIE_NAME = 'hugo_psi_admin_session';

export const DEFAULT_SERVICE_PACKAGES: ServicePackageRow[] = [
  {
    id: 'individual',
    nome: 'Sessão individual',
    sessoes: 1,
    valorReais: 120,
    descricao: 'Atendimento avulso com duração de 60 minutos, presencial ou online.',
    destaque: false,
    ativo: true,
  },
  {
    id: 'mensal-4',
    nome: 'Pacote (4 sessões)',
    sessoes: 4,
    valorReais: 440,
    descricao: 'Acompanhamento semanal com 4 sessões.',
    destaque: true,
    ativo: true,
  },
  {
    id: 'mensal-8',
    nome: 'Pacote (8 sessões)',
    sessoes: 8,
    valorReais: 840,
    descricao: 'Acompanhamento intensivo com 8 sessões.',
    destaque: false,
    ativo: true,
  },
];

export function normalizeServicePackages(
  raw: unknown,
  fallbackSinglePrice = 120
): ServicePackageRow[] {
  if (Array.isArray(raw) && raw.length > 0) {
    const cleaned = raw
      .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
      .map((item, idx) => ({
        id: String(item.id || `pkg-${idx + 1}`).trim() || `pkg-${idx + 1}`,
        nome: String(item.nome || `Plano ${idx + 1}`).trim(),
        sessoes: Math.max(1, Math.round(Number(item.sessoes) || 1)),
        valorReais: Math.max(0, Number(item.valorReais) || 0),
        descricao: String(item.descricao ?? '').trim(),
        destaque: Boolean(item.destaque),
        ativo: item.ativo !== false,
      }));
    if (cleaned.length > 0) return cleaned;
  }

  return DEFAULT_SERVICE_PACKAGES.map((pkg) =>
    pkg.id === 'individual' ? { ...pkg, valorReais: fallbackSinglePrice } : { ...pkg }
  );
}

declare global {
  // eslint-disable-next-line no-var
  var __hugoPsiPgPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __hugoPsiSchemaReady: Promise<void> | undefined;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

export function getPool(): Pool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error('DATABASE_NOT_CONFIGURED');
  }

  if (!globalThis.__hugoPsiPgPool) {
    const isLocal =
      connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
    globalThis.__hugoPsiPgPool = new Pool({
      connectionString,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: 5,
    });
  }
  return globalThis.__hugoPsiPgPool;
}

export async function ensureSchema(): Promise<void> {
  if (!globalThis.__hugoPsiSchemaReady) {
    globalThis.__hugoPsiSchemaReady = (async () => {
      const pool = getPool();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS service_config (
          id TEXT PRIMARY KEY,
          nome TEXT NOT NULL,
          abordagem TEXT NOT NULL,
          descricao TEXT NOT NULL,
          duracao_minutos INTEGER NOT NULL DEFAULT 60,
          valor_reais NUMERIC(10, 2) NOT NULL DEFAULT 120.00,
          modalidades_ativas JSONB NOT NULL DEFAULT '["Presencial", "Online"]'::jsonb,
          publicos_atendidos JSONB NOT NULL DEFAULT '["Crianças", "Adolescentes", "Adultos", "Idosos"]'::jsonb,
          diferencial TEXT NOT NULL,
          pacotes JSONB NOT NULL DEFAULT '${JSON.stringify(DEFAULT_SERVICE_PACKAGES)}'::jsonb,
          ativo BOOLEAN NOT NULL DEFAULT TRUE,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        ALTER TABLE service_config
          ADD COLUMN IF NOT EXISTS pacotes JSONB NOT NULL DEFAULT '${JSON.stringify(DEFAULT_SERVICE_PACKAGES)}'::jsonb;

        CREATE TABLE IF NOT EXISTS availability_rules (
          day_key TEXT PRIMARY KEY,
          label TEXT NOT NULL,
          ativo BOOLEAN NOT NULL DEFAULT TRUE,
          horarios JSONB NOT NULL DEFAULT '[]'::jsonb,
          sort_order INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS appointments (
          id TEXT PRIMARY KEY,
          protocolo TEXT NOT NULL UNIQUE,
          paciente_nome TEXT NOT NULL,
          paciente_telefone TEXT NOT NULL,
          paciente_email TEXT NOT NULL,
          publico TEXT NOT NULL,
          modalidade TEXT NOT NULL,
          data_iso DATE NOT NULL,
          horario TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pendente',
          pagamento_status TEXT NOT NULL DEFAULT 'pendente',
          valor_reais NUMERIC(10, 2) NOT NULL DEFAULT 120.00,
          pacote_nome TEXT NOT NULL DEFAULT 'Sessão individual',
          payment_provider TEXT NOT NULL DEFAULT '',
          payment_id TEXT NOT NULL DEFAULT '',
          payment_url TEXT NOT NULL DEFAULT '',
          pago_em_iso TIMESTAMPTZ NULL,
          observacao_logistica TEXT NOT NULL DEFAULT '',
          criado_em_iso TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          atualizado_em_iso TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        ALTER TABLE appointments
          ADD COLUMN IF NOT EXISTS pacote_nome TEXT NOT NULL DEFAULT 'Sessão individual',
          ADD COLUMN IF NOT EXISTS payment_provider TEXT NOT NULL DEFAULT '',
          ADD COLUMN IF NOT EXISTS payment_id TEXT NOT NULL DEFAULT '',
          ADD COLUMN IF NOT EXISTS payment_url TEXT NOT NULL DEFAULT '',
          ADD COLUMN IF NOT EXISTS pago_em_iso TIMESTAMPTZ NULL;

        CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_active_slot
          ON appointments (data_iso, horario)
          WHERE status IN ('pendente', 'confirmada', 'remarcada');

        CREATE TABLE IF NOT EXISTS admin_patients (
          id TEXT PRIMARY KEY,
          nome TEXT NOT NULL,
          telefone TEXT NOT NULL,
          email TEXT NOT NULL DEFAULT '',
          publico TEXT NOT NULL,
          modalidade_preferida TEXT NOT NULL,
          cadastrado_em_iso TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS admin_notifications (
          id TEXT PRIMARY KEY,
          titulo TEXT NOT NULL,
          descricao TEXT NOT NULL,
          tipo TEXT NOT NULL,
          lida BOOLEAN NOT NULL DEFAULT FALSE,
          criado_em_iso TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await pool.query(
        `
        INSERT INTO service_config (
          id, nome, abordagem, descricao, duracao_minutos, valor_reais,
          modalidades_ativas, publicos_atendidos, diferencial, pacotes, ativo
        ) VALUES (
          'psicoterapia-tcc',
          'Psicoterapia Individual',
          'Terapia Cognitivo-Comportamental (TCC)',
          'Atendimento psicológico fundamentado na Terapia Cognitivo-Comportamental (TCC), com escuta ativa, acolhimento livre de preconceitos e construção conjunta de estratégias práticas para o cuidado integral com a saúde mental.',
          60,
          120.00,
          '["Presencial", "Online"]'::jsonb,
          '["Crianças", "Adolescentes", "Adultos", "Idosos"]'::jsonb,
          'Experiência com atendimentos voltados ao público masculino',
          '${JSON.stringify(DEFAULT_SERVICE_PACKAGES)}'::jsonb,
          TRUE
        ) ON CONFLICT (id) DO NOTHING;
      `
      );

      const defaultDays: Array<[WeekdayKey, string, boolean, string[], number]> = [
        ['seg', 'Segunda-feira', true, ['08:00', '09:00', '10:00', '14:00', '15:00', '16:00', '17:00'], 1],
        ['ter', 'Terça-feira', true, ['08:00', '09:00', '10:00', '11:00', '14:00', '15:00', '16:00'], 2],
        ['qua', 'Quarta-feira', true, ['08:00', '09:00', '10:00', '14:00', '15:00', '16:00', '17:00'], 3],
        ['qui', 'Quinta-feira', true, ['08:00', '09:00', '10:00', '11:00', '14:00', '15:00', '16:00'], 4],
        ['sex', 'Sexta-feira', true, ['08:00', '09:00', '10:00', '14:00', '15:00', '16:00', '17:00'], 5],
        ['sab', 'Sábado', true, ['08:00', '09:00', '10:00', '11:00'], 6],
      ];

      for (const [key, label, ativo, horarios, sortOrder] of defaultDays) {
        await pool.query(
          `
          INSERT INTO availability_rules (day_key, label, ativo, horarios, sort_order)
          VALUES ($1, $2, $3, $4::jsonb, $5)
          ON CONFLICT (day_key) DO NOTHING;
          `,
          [key, label, ativo, JSON.stringify(horarios), sortOrder]
        );
      }
    })();
  }
  await globalThis.__hugoPsiSchemaReady;
}

export function getWeekdayKeyFromISO(dateISO: string): WeekdayKey | 'dom' | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return null;
  const [y, m, d] = dateISO.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const map: Record<number, WeekdayKey | 'dom'> = {
    0: 'dom',
    1: 'seg',
    2: 'ter',
    3: 'qua',
    4: 'qui',
    5: 'sex',
    6: 'sab',
  };
  return map[date.getDay()] ?? null;
}

export function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
}

export function generateProtocol(): string {
  const year = new Date().getFullYear();
  const code = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `HH-${year}-${code}`;
}

export function mapAppointmentRow(row: Record<string, unknown>): AppointmentRow {
  const rawDate = row.data_iso;
  const dataISO =
    rawDate instanceof Date
      ? rawDate.toISOString().split('T')[0]
      : String(rawDate).split('T')[0];

  return {
    id: String(row.id),
    protocolo: String(row.protocolo),
    pacienteNome: String(row.paciente_nome),
    pacienteTelefone: String(row.paciente_telefone),
    pacienteEmail: String(row.paciente_email),
    publico: String(row.publico) as AudienceGroup,
    modalidade: String(row.modalidade) as Modality,
    dataISO,
    horario: String(row.horario),
    status: String(row.status) as AppointmentStatus,
    pagamentoStatus: String(row.pagamento_status) as PaymentStatus,
    valorReais: Number(row.valor_reais),
    pacoteNome: row.pacote_nome ? String(row.pacote_nome) : 'Sessão individual',
    paymentProvider: row.payment_provider ? String(row.payment_provider) : '',
    paymentId: row.payment_id ? String(row.payment_id) : '',
    paymentUrl: row.payment_url ? String(row.payment_url) : '',
    pagoEmISO: row.pago_em_iso ? new Date(String(row.pago_em_iso)).toISOString() : null,
    observacaoLogistica: String(row.observacao_logistica ?? ''),
    criadoEmISO: new Date(String(row.criado_em_iso)).toISOString(),
    atualizadoEmISO: new Date(String(row.atualizado_em_iso)).toISOString(),
  };
}

export function mapServiceRow(row: Record<string, unknown>): ServiceConfigRow {
  const valorReais = Number(row.valor_reais);
  return {
    id: String(row.id),
    nome: String(row.nome),
    abordagem: String(row.abordagem),
    descricao: String(row.descricao),
    duracaoMinutos: Number(row.duracao_minutos),
    valorReais,
    modalidadesAtivas: (row.modalidades_ativas as Modality[]) ?? ['Presencial', 'Online'],
    publicosAtendidos: (row.publicos_atendidos as AudienceGroup[]) ?? [
      'Crianças',
      'Adolescentes',
      'Adultos',
      'Idosos',
    ],
    diferencial: String(row.diferencial),
    pacotes: normalizeServicePackages(row.pacotes, valorReais),
    ativo: Boolean(row.ativo),
  };
}

/* ---------- Autenticação Administrativa via Cookie Assinado HMAC-SHA256 ---------- */

function getSessionSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    'dev-only-secret-change-in-production'
  );
}

export function signSessionToken(issuedAtMs: number): string {
  const payload = String(issuedAtMs);
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('hex');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token || !token.includes('.')) return false;
  const [payload, providedSig] = token.split('.');
  const issuedAt = Number(payload);
  if (!payload || !providedSig || Number.isNaN(issuedAt)) return false;

  // Expiração de 24 horas
  if (Date.now() - issuedAt > 24 * 60 * 60 * 1000) return false;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('hex');

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function parseCookies(req: VercelRequest): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}

export function isAdminAuthenticated(req: VercelRequest): boolean {
  const cookies = parseCookies(req);
  return verifySessionToken(cookies[SESSION_COOKIE_NAME]);
}

export function setAdminCookie(res: VercelResponse, token: string): void {
  const isProd =
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL === '1' ||
    process.env.NETLIFY === 'true';
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=86400',
  ];
  if (isProd) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function clearAdminCookie(res: VercelResponse): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );
}

export function checkAdminPassword(provided: string): boolean {
  const configured = process.env.ADMIN_PASSWORD?.trim();
  if (!configured) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(configured);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/* ---------- Envio Real de E-mail (SMTP Gmail/Nodemailer ou Resend API) ---------- */

function htmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<\/(p|div|h1|h2|h3|li|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<a[^>]+href=["']([^"']+)["'][^>]*>(.*?)<\/a>/gi, '$2 ($1)')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function wrapEmailHtml(innerHtml: string): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  </head>
  <body style="margin:0;padding:24px;background-color:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#222831;">
    <div style="max-width:560px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e6ea;border-radius:12px;padding:24px;line-height:1.6;font-size:15px;">
      ${innerHtml}
      <hr style="border:none;border-top:1px solid #e5e8ec;margin:20px 0;" />
      <p style="font-size:12px;color:#525b68;margin:0;">
        Hugo Henrique Amâncio Nascimento • Psicólogo Clínico (CRP 02/34808)<br />
        Atendimento Presencial em Limoeiro-PE e Online
      </p>
    </div>
  </body>
</html>`;
}

export async function sendEmailToRecipient(params: {
  to: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
}): Promise<{ sent: boolean; reason?: string }> {
  const toAddress = params.to.trim();
  if (!toAddress) {
    return { sent: false, reason: 'RECIPIENT_MISSING' };
  }

  const wrappedHtml = wrapEmailHtml(params.html);
  const plainText =
    params.text?.trim() ||
    `${htmlToPlainText(params.html)}\n\n--\nHugo Henrique Amâncio Nascimento • Psicólogo Clínico (CRP 02/34808)`;

  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();

  if (smtpUser && smtpPass) {
    try {
      const smtpHost = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
      const smtpPort = Number(process.env.SMTP_PORT?.trim() || '465');
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      await transporter.sendMail({
        from: `Hugo Henrique • Psicólogo <${smtpUser}>`,
        to: toAddress,
        replyTo: params.replyTo,
        subject: params.subject,
        text: plainText,
        html: wrappedHtml,
      });
      return { sent: true };
    } catch (smtpErr) {
      console.error('[SMTP Email Error]', smtpErr);
      return { sent: false, reason: 'SMTP_SEND_FAILED' };
    }
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return { sent: false, reason: 'EMAIL_NOT_CONFIGURED' };
  }

  const fromAddress =
    process.env.RESEND_FROM_EMAIL?.trim() || 'Hugo Henrique • Psicólogo <onboarding@resend.dev>';

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromAddress,
      to: [toAddress],
      reply_to: params.replyTo,
      subject: params.subject,
      text: plainText,
      html: wrappedHtml,
    }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    return { sent: false, reason: `RESEND_HTTP_${response.status}: ${text}` };
  }

  return { sent: true };
}

export async function sendEmailNotification(params: {
  subject: string;
  html: string;
  replyTo?: string;
}): Promise<{ sent: boolean; reason?: string }> {
  const toAddress = process.env.NOTIFICATION_TO_EMAIL?.trim() || PROFESSIONAL_EMAIL;
  return sendEmailToRecipient({
    to: toAddress,
    subject: params.subject,
    html: params.html,
    replyTo: params.replyTo,
  });
}

/* ---------- Utilitários Compartilhados e Integração Mercado Pago ---------- */

export function matchesPatientContact(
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

export function getPublicSiteUrl(req?: VercelRequest): string {
  const envUrl =
    process.env.PUBLIC_SITE_URL?.trim() ||
    process.env.URL?.trim() ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL.trim()}` : '');
  if (envUrl) {
    return envUrl.replace(/\/$/, '');
  }

  const hostHeader = req?.headers?.host;
  if (hostHeader) {
    const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
    const protoHeader = req?.headers?.['x-forwarded-proto'];
    const proto = Array.isArray(protoHeader)
      ? protoHeader[0]
      : protoHeader || (host.includes('localhost') || host.includes('127.0.0.1') ? 'http' : 'https');
    return `${proto}://${host}`.replace(/\/$/, '');
  }

  return 'https://hugopsicologo.netlify.app';
}

export function isMercadoPagoConfigured(): boolean {
  return Boolean(process.env.MP_ACCESS_TOKEN?.trim());
}

export async function createMercadoPagoPreference(
  appointment: AppointmentRow,
  baseUrl: string
): Promise<{ preferenceId: string; initPoint: string }> {
  const accessToken = process.env.MP_ACCESS_TOKEN?.trim();
  if (!accessToken) {
    throw new Error('MP_ACCESS_TOKEN_NOT_CONFIGURED');
  }

  const cleanBase = baseUrl.replace(/\/$/, '');
  const unitPrice = Number(Number(appointment.valorReais || 120).toFixed(2));
  const protocolEncoded = encodeURIComponent(appointment.protocolo);

  const payload: Record<string, unknown> = {
    items: [
      {
        id: appointment.protocolo,
        title: `Atendimento psicológico — Protocolo ${appointment.protocolo}`,
        quantity: 1,
        currency_id: 'BRL',
        unit_price: unitPrice,
      },
    ],
    payer: {
      name: appointment.pacienteNome,
      email: appointment.pacienteEmail,
    },
    external_reference: appointment.protocolo,
    statement_descriptor: 'HUGOPSI',
    notification_url: `${cleanBase}/api/payments-webhook`,
    back_urls: {
      success: `${cleanBase}/?pagamento=sucesso&protocolo=${protocolEncoded}#agendamento`,
      pending: `${cleanBase}/?pagamento=pendente&protocolo=${protocolEncoded}#agendamento`,
      failure: `${cleanBase}/?pagamento=falha&protocolo=${protocolEncoded}#agendamento`,
    },
  };

  if (cleanBase.startsWith('https://')) {
    payload.auto_return = 'approved';
  }

  const response = await fetch('https://api.mercadopago.com/checkout/preferences', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`MP_PREFERENCE_HTTP_${response.status}: ${detail}`);
  }

  const data = (await response.json()) as {
    id?: string;
    init_point?: string;
    sandbox_init_point?: string;
  };

  const initPoint = data.init_point || data.sandbox_init_point;
  if (!data.id || !initPoint) {
    throw new Error('MP_PREFERENCE_INVALID_RESPONSE');
  }

  return {
    preferenceId: data.id,
    initPoint,
  };
}

export interface MercadoPagoPaymentInfo {
  id: string;
  status: string;
  statusDetail: string;
  externalReference: string;
  transactionAmount: number;
  paymentMethodId: string;
}

export async function fetchMercadoPagoPayment(paymentId: string): Promise<MercadoPagoPaymentInfo> {
  const accessToken = process.env.MP_ACCESS_TOKEN?.trim();
  if (!accessToken) {
    throw new Error('MP_ACCESS_TOKEN_NOT_CONFIGURED');
  }

  const response = await fetch(
    `https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`MP_PAYMENT_HTTP_${response.status}: ${detail}`);
  }

  const data = (await response.json()) as {
    id?: string | number;
    status?: string;
    status_detail?: string;
    external_reference?: string;
    transaction_amount?: number;
    payment_method_id?: string;
  };

  return {
    id: String(data.id ?? paymentId),
    status: String(data.status ?? ''),
    statusDetail: String(data.status_detail ?? ''),
    externalReference: String(data.external_reference ?? ''),
    transactionAmount: Number(data.transaction_amount ?? 0),
    paymentMethodId: String(data.payment_method_id ?? ''),
  };
}

export function handleApiError(res: VercelResponse, err: unknown): void {
  if (err instanceof Error && err.message === 'DATABASE_NOT_CONFIGURED') {
    res.status(503).json({
      error: 'DATABASE_NOT_CONFIGURED',
      message: 'Banco de dados PostgreSQL (DATABASE_URL) ainda não configurado.',
    });
    return;
  }
  console.error('[API Error]', err);
  res.status(500).json({
    error: 'INTERNAL_SERVER_ERROR',
    message: 'Erro interno ao processar a solicitação.',
  });
}
