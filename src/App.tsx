import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AOS from 'aos';
import 'aos/dist/aos.css';
import 'boxicons/css/boxicons.min.css';
import { Notyf } from 'notyf';
import 'notyf/notyf.min.css';
import styles from './App.module.css';

/* ============================================================================
   1. TIPAGENS E INTERFACES ESTRITAS
   ============================================================================ */

type ThemeMode = 'light' | 'dark';
type AppView = 'public' | 'admin';
type BookingTab = 'solicitar' | 'gerenciar';
type AdminTab =
  | 'dashboard'
  | 'agenda'
  | 'pacientes'
  | 'financeiro'
  | 'horarios'
  | 'servicos'
  | 'notificacoes'
  | 'relatorios';

type Modality = 'Presencial' | 'Online';
type AudienceGroup = 'Crianças' | 'Adolescentes' | 'Adultos' | 'Idosos';
type AppointmentStatus = 'pendente' | 'confirmada' | 'realizada' | 'cancelada' | 'remarcada';
type PaymentStatus = 'pendente' | 'pago' | 'isento';
type WeekdayKey = 'seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sab';
type ApiSyncMode = 'checking' | 'cloud' | 'local-preview';

interface OccupiedSlot {
  dataISO: string;
  horario: string;
}

interface PublicStateResponse {
  connected?: boolean;
  serviceConfig?: ServiceConfig | null;
  availability?: DayAvailability[];
  occupiedSlots?: OccupiedSlot[];
  error?: string;
  message?: string;
}

interface AdminDataResponse {
  appointments: AppointmentRequest[];
  patients: AdminPatient[];
  notifications: AdminNotification[];
  availability: DayAvailability[];
  serviceConfig: ServiceConfig | null;
}

interface ServicePackage {
  id: string;
  nome: string;
  sessoes: number;
  valorReais: number;
  descricao: string;
  destaque: boolean;
  ativo: boolean;
}

interface ServiceConfig {
  id: string;
  nome: string;
  abordagem: string;
  descricao: string;
  duracaoMinutos: number;
  valorReais: number;
  modalidadesAtivas: Modality[];
  publicosAtendidos: AudienceGroup[];
  diferencial: string;
  pacotes: ServicePackage[];
  ativo: boolean;
}

interface DayAvailability {
  key: WeekdayKey;
  label: string;
  ativo: boolean;
  horarios: string[];
}

interface AppointmentRequest {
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

/**
 * Cadastro estritamente administrativo conforme LGPD e normas do CFP.
 * Não armazena prontuário eletrônico, queixas clínicas ou diagnósticos.
 */
interface AdminPatient {
  id: string;
  nome: string;
  telefone: string;
  email: string;
  publico: AudienceGroup;
  modalidadePreferida: Modality;
  cadastradoEmISO: string;
}

interface AdminNotification {
  id: string;
  titulo: string;
  descricao: string;
  tipo: 'agendamento' | 'remarcacao' | 'cancelamento' | 'contato' | 'pagamento';
  lida: boolean;
  criadoEmISO: string;
}

interface ContactFormData {
  nome: string;
  email: string;
  telefone: string;
  assunto: string;
  mensagem: string;
  consentimentoLgpd: boolean;
}

/* ============================================================================
   2. DADOS AUTÊNTICOS DO BRIEFING E PLACEHOLDERS CLARAMENTE IDENTIFICADOS
   ============================================================================ */

const PROFESSIONAL_INFO = {
  nomeCompleto: 'Hugo Henrique Amâncio Nascimento',
  nomeCurto: 'Hugo Nascimento',
  nomeHeader: 'Hugo Henrique',
  crp: '02/34808',
  formacao: 'Psicologia',
  tempoAtuacao: '1 ano e 2 meses',
  abordagem: 'Terapia Cognitivo-Comportamental (TCC)',
  apresentacaoProfissional:
    'Sou psicólogo e desenvolvo minha atuação profissional a partir de uma perspectiva científica, ética e humanizada, compreendendo a saúde mental como uma dimensão fundamental do cuidado integral. Minha prática é orientada pela Terapia Cognitivo-Comportamental (TCC), abordagem que busca compreender as relações entre pensamentos, emoções e comportamentos, contribuindo para o desenvolvimento de estratégias de enfrentamento e promoção da saúde psicológica. Acredito na importância de oferecer um espaço de acolhimento, escuta qualificada e construção conjunta, respeitando a individualidade, a história e as necessidades de cada pessoa.',
  formaAtendimento:
    'Meu trabalho é pautado na escuta ativa do paciente, contribuindo com a elaboração e reflexão do mesmo com relação às demandas que por ele são postas na terapia. Ofereço um espaço de acolhimento onde possibilito que o paciente se expresse livremente, sem qualquer tipo de amarra social ou preconceito. Fundamento meus atendimentos em estudos recentes e na ética profissional.',
  biografia:
    'Psicólogo comprometido com a promoção da saúde mental e o cuidado integral ao indivíduo. Possuo experiência na área hospitalar e administrativa, atuando com acolhimento, escuta qualificada, estabelecimento de vínculos e realização de intervenções psicológicas breves, conciliando o olhar psicológico com uma atuação ética, humanizada e responsável.',
  diferencial: 'Experiência com atendimentos voltados ao público masculino',
  enderecoPresencial:
    'Rua Coronel Manoel de Aquino, 359 (Em frente à AABB), Limoeiro, Pernambuco, Brasil',
  diasAtendimentoResumo: 'Segunda a Sábado',
  horariosAtendimentoResumo: '08:00 às 18:00 (horários variáveis)',
  whatsappExibicao: '(81) 99333-0528',
  whatsappNumeroInternacional: '5581993330528',
  emailProfissional: 'hugohpsicologo@gmail.com',
  instagramHandle: '@hugohpsicologo',
  instagramUrl:
    import.meta.env.VITE_INSTAGRAM_URL || 'https://www.instagram.com/hugohpsicologo/',
  // Foto oficial enviada pelo cliente, com fundo removido em public/hugo-sem-fundo.png
  fotoSemFundoUrl: '/hugo-sem-fundo.png',
  // Galeria rotativa para a seção Sobre o profissional
  fotosSobre: [
    {
      url: '/hugo-sobre-1.jpg',
      alt: 'Psicólogo Hugo Henrique Amâncio Nascimento com jaleco profissional em estúdio',
    },
    {
      url: '/hugo-sobre-2.jpg',
      alt: 'Psicólogo Hugo Henrique Amâncio Nascimento em retrato profissional com jaleco e camisa social preta',
    },
    {
      url: '/hugo-sobre-3.jpg',
      alt: 'Psicólogo Hugo Henrique Amâncio Nascimento sorrindo de jaleco com braços cruzados',
    },
  ],
} as const;

/**
 * PLACEHOLDERS E INTEGRAÇÕES PENDENTES DE CONFIGURAÇÃO PELO CLIENTE:
 * - Logotipo: cliente não possui logo em alta resolução (item 42); usando monograma tipográfico HN.
 * - Pagamentos online: previstos para a 2ª etapa do projeto (itens 51, 52 e 58).
 */
const PLACEHOLDERS = {
  logoStatusNote: 'Monograma provisório — substituir quando o logotipo definitivo estiver disponível.',
} as const;

async function apiRequest<T>(
  url: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: T & { error?: string; message?: string } }> {
  const response = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const data = (await response.json().catch(() => ({}))) as T & {
    error?: string;
    message?: string;
  };
  return { ok: response.ok, status: response.status, data };
}

const STORAGE_KEYS = {
  theme: 'hugo_psicologia_theme_v1',
  appointments: 'hugo_psicologia_appointments_v1',
  patients: 'hugo_psicologia_patients_v1',
  availability: 'hugo_psicologia_availability_v1',
  service: 'hugo_psicologia_service_v2',
  notifications: 'hugo_psicologia_notifications_v1',
} as const;

const DEFAULT_SERVICE_PACKAGES: ServicePackage[] = [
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

const DEFAULT_SERVICE: ServiceConfig = {
  id: 'psicoterapia-tcc',
  nome: 'Psicoterapia Individual',
  abordagem: PROFESSIONAL_INFO.abordagem,
  descricao:
    'Atendimento psicológico fundamentado na Terapia Cognitivo-Comportamental (TCC), com escuta ativa, acolhimento livre de preconceitos e construção conjunta de estratégias práticas para o cuidado integral com a saúde mental.',
  duracaoMinutos: 60,
  valorReais: 120,
  modalidadesAtivas: ['Presencial', 'Online'],
  publicosAtendidos: ['Crianças', 'Adolescentes', 'Adultos', 'Idosos'],
  diferencial: PROFESSIONAL_INFO.diferencial,
  pacotes: DEFAULT_SERVICE_PACKAGES,
  ativo: true,
};

function normalizeServiceConfig(raw: Partial<ServiceConfig> | null | undefined): ServiceConfig {
  const baseValor = typeof raw?.valorReais === 'number' ? raw.valorReais : DEFAULT_SERVICE.valorReais;
  const rawPackages = Array.isArray(raw?.pacotes) && raw.pacotes.length > 0 ? raw.pacotes : null;
  const pacotes: ServicePackage[] = rawPackages
    ? rawPackages.map((pkg, idx) => ({
        id: String(pkg.id || `pkg-${idx + 1}`).trim() || `pkg-${idx + 1}`,
        nome: String(pkg.nome || `Plano ${idx + 1}`).trim(),
        sessoes: Math.max(1, Math.round(Number(pkg.sessoes) || 1)),
        valorReais: Math.max(0, Number(pkg.valorReais) || 0),
        descricao: String(pkg.descricao ?? '').trim(),
        destaque: Boolean(pkg.destaque),
        ativo: pkg.ativo !== false,
      }))
    : DEFAULT_SERVICE_PACKAGES.map((pkg) =>
        pkg.id === 'individual' ? { ...pkg, valorReais: baseValor } : { ...pkg }
      );

  const singleSession = pacotes.find((p) => p.sessoes === 1);

  return {
    ...DEFAULT_SERVICE,
    ...(raw ?? {}),
    duracaoMinutos: Math.max(15, Number(raw?.duracaoMinutos) || DEFAULT_SERVICE.duracaoMinutos),
    valorReais: singleSession ? singleSession.valorReais : baseValor,
    modalidadesAtivas:
      Array.isArray(raw?.modalidadesAtivas) && raw.modalidadesAtivas.length > 0
        ? raw.modalidadesAtivas
        : DEFAULT_SERVICE.modalidadesAtivas,
    publicosAtendidos:
      Array.isArray(raw?.publicosAtendidos) && raw.publicosAtendidos.length > 0
        ? raw.publicosAtendidos
        : DEFAULT_SERVICE.publicosAtendidos,
    pacotes,
  };
}

const ALL_POSSIBLE_SLOTS = [
  '08:00',
  '09:00',
  '10:00',
  '11:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
];

const DEFAULT_AVAILABILITY: DayAvailability[] = [
  { key: 'seg', label: 'Segunda-feira', ativo: true, horarios: ['08:00', '09:00', '10:00', '14:00', '15:00', '16:00', '17:00'] },
  { key: 'ter', label: 'Terça-feira', ativo: true, horarios: ['08:00', '09:00', '10:00', '11:00', '14:00', '15:00', '16:00'] },
  { key: 'qua', label: 'Quarta-feira', ativo: true, horarios: ['08:00', '09:00', '10:00', '14:00', '15:00', '16:00', '17:00'] },
  { key: 'qui', label: 'Quinta-feira', ativo: true, horarios: ['08:00', '09:00', '10:00', '11:00', '14:00', '15:00', '16:00'] },
  { key: 'sex', label: 'Sexta-feira', ativo: true, horarios: ['08:00', '09:00', '10:00', '14:00', '15:00', '16:00', '17:00'] },
  { key: 'sab', label: 'Sábado', ativo: true, horarios: ['08:00', '09:00', '10:00', '11:00'] },
];

const AUDIENCE_DETAILS: Record<AudienceGroup, { icon: string; desc: string }> = {
  Crianças: {
    icon: 'bx-smile',
    desc: 'Acolhimento lúdico e ético voltado ao desenvolvimento emocional, com diálogo responsável junto aos responsáveis.',
  },
  Adolescentes: {
    icon: 'bx-compass',
    desc: 'Espaço seguro de escuta sem julgamentos para lidar com identidade, ansiedade, estudos e relações sociais.',
  },
  Adultos: {
    icon: 'bx-user-check',
    desc: 'Psicoterapia estruturada em TCC para elaborar demandas emocionais, rotina, vínculos e saúde mental integral.',
  },
  Idosos: {
    icon: 'bx-heart-circle',
    desc: 'Cuidado humanizado respeitando a história de vida, autonomia, transições e bem-estar na terceira idade.',
  },
};

const FAQ_ITEMS: Array<{ pergunta: string; resposta: string }> = [
  {
    pergunta: 'Como funciona a confirmação do agendamento pelo site?',
    resposta:
      'Ao enviar sua solicitação escolhendo modalidade, data e um dos horários configurados na agenda, você recebe um código de protocolo. Como trabalho com horários variáveis, toda solicitação passa por confirmação manual direta comigo para garantir compatibilidade real da agenda.',
  },
  {
    pergunta: 'Qual é a duração e o valor da sessão de psicoterapia?',
    resposta:
      'Cada sessão tem duração média de 60 minutos e o valor informado é de R$ 120,00, tanto para atendimentos presenciais quanto online.',
  },
  {
    pergunta: 'O que é a Terapia Cognitivo-Comportamental (TCC)?',
    resposta:
      'A TCC é uma abordagem científica que busca compreender as relações entre pensamentos, emoções e comportamentos. Na prática, trabalhamos em conjunto para desenvolver estratégias de enfrentamento saudáveis e promover a sua saúde psicológica.',
  },
  {
    pergunta: 'Como funciona o atendimento presencial e o atendimento online?',
    resposta:
      'O atendimento presencial acontece em Limoeiro-PE (Rua Coronel Manoel de Aquino, 359, em frente à AABB). O atendimento online é realizado por videochamada em ambiente reservado, mantendo o mesmo sigilo profissional e a mesma duração de 60 minutos.',
  },
  {
    pergunta: 'Posso acompanhar, pagar, remarcar ou cancelar minha solicitação pela plataforma?',
    resposta:
      'Sim. Na aba "Acompanhar, Pagar ou Remarcar" da seção de agendamento, basta informar o seu código de protocolo e o telefone ou e-mail utilizado. Após a confirmação do horário, o botão de pagamento (Pix ou Cartão) também é liberado nessa mesma área.',
  },
  {
    pergunta: 'Meus dados enviados nos formulários estão protegidos?',
    resposta:
      'Sim. Os formulários públicos coletam apenas dados estritamente necessários para contato e agendamento, sem solicitar diagnósticos ou histórico clínico, em conformidade com a LGPD e o Código de Ética Profissional do Psicólogo.',
  },
];

/* ============================================================================
   3. FUNÇÕES AUXILIARES PURAS
   ============================================================================ */

function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

function getTodayISO(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().split('T')[0];
}

function getNextBusinessDayISO(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  if (date.getDay() === 0) {
    date.setDate(date.getDate() + 1);
  }
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60000);
  return local.toISOString().split('T')[0];
}

function formatDateBR(dateISO: string): string {
  if (!dateISO || !dateISO.includes('-')) return dateISO;
  const [year, month, day] = dateISO.split('-');
  return `${day}/${month}/${year}`;
}

function getWeekdayKeyFromISO(dateISO: string): WeekdayKey | 'dom' | null {
  if (!dateISO) return null;
  const parts = dateISO.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  const day = date.getDay();
  const map: Record<number, WeekdayKey | 'dom'> = {
    0: 'dom',
    1: 'seg',
    2: 'ter',
    3: 'qua',
    4: 'qui',
    5: 'sex',
    6: 'sab',
  };
  return map[day] ?? null;
}

function generateProtocolCode(): string {
  const year = new Date().getFullYear();
  const randomPart = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `HH-${year}-${randomPart}`;
}

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
}

function buildWhatsAppLink(message: string): string {
  return `https://wa.me/${PROFESSIONAL_INFO.whatsappNumeroInternacional}?text=${encodeURIComponent(
    message
  )}`;
}

function buildGoogleCalendarUrl(appointment: AppointmentRequest, durationMin: number): string {
  const [year, month, day] = appointment.dataISO.split('-').map(Number);
  const [hour, minute] = appointment.horario.split(':').map(Number);
  const start = new Date(year, month - 1, day, hour, minute);
  const end = new Date(start.getTime() + durationMin * 60000);

  const toGCalDate = (d: Date): string => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(
      d.getHours()
    )}${pad(d.getMinutes())}00`;
  };

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Psicoterapia (${appointment.modalidade}) — ${appointment.pacienteNome}`,
    dates: `${toGCalDate(start)}/${toGCalDate(end)}`,
    details: `Protocolo: ${appointment.protocolo}\nPúblico: ${appointment.publico}\nModalidade: ${appointment.modalidade}\nPsicólogo: ${PROFESSIONAL_INFO.nomeCompleto} (CRP ${PROFESSIONAL_INFO.crp})`,
    location:
      appointment.modalidade === 'Presencial'
        ? PROFESSIONAL_INFO.enderecoPresencial
        : 'Atendimento Online (Videochamada)',
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function downloadICSFile(appointment: AppointmentRequest, durationMin: number): void {
  const [year, month, day] = appointment.dataISO.split('-').map(Number);
  const [hour, minute] = appointment.horario.split(':').map(Number);
  const start = new Date(year, month - 1, day, hour, minute);
  const end = new Date(start.getTime() + durationMin * 60000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const fmt = (d: Date) =>
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(
      d.getHours()
    )}${pad(d.getMinutes())}00`;

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Hugo Nascimento Psicologia//Agenda//PT-BR',
    'BEGIN:VEVENT',
    `UID:${appointment.id}@hugonascimento.psi`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:Psicoterapia (${appointment.modalidade}) - ${appointment.pacienteNome}`,
    `LOCATION:${
      appointment.modalidade === 'Presencial'
        ? PROFESSIONAL_INFO.enderecoPresencial
        : 'Atendimento Online'
    }`,
    `DESCRIPTION:Protocolo ${appointment.protocolo} | CRP ${PROFESSIONAL_INFO.crp}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `consulta-${appointment.protocolo}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function loadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Falha silenciosa apenas quando quota de armazenamento não está disponível
  }
}

/* ============================================================================
   4. COMPONENTE DE MARCA MINIMALISTA (PLACEHOLDER DE LOGOTIPO)
   ============================================================================ */

interface BrandMarkProps {
  onClick: () => void;
}

const BrandIdentity: React.FC<BrandMarkProps> = ({ onClick }) => (
  <button
    type="button"
    className={styles.brandBtn}
    onClick={onClick}
    aria-label="Voltar ao topo da página inicial"
    title={PLACEHOLDERS.logoStatusNote}
  >
    {/* Placeholder de logotipo: substituir por SVG/imagem oficial quando disponível */}
    <span className={styles.brandMark} aria-hidden="true">
      HN
    </span>
    <span className={styles.brandText}>
      <span className={styles.brandName}>{PROFESSIONAL_INFO.nomeHeader}</span>
      <span className={styles.brandCrp}>Psicólogo • CRP {PROFESSIONAL_INFO.crp}</span>
    </span>
  </button>
);

/* ============================================================================
   5. APLICAÇÃO PRINCIPAL (ARQUITETURA SINGLE-FILE MODULAR)
   ============================================================================ */

export function App(): React.ReactElement {
  /* ---------- Estado de Tema e Navegação ---------- */
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = loadStorage<ThemeMode | null>(STORAGE_KEYS.theme, null);
    if (saved === 'light' || saved === 'dark') return saved;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
      return 'dark';
    }
    return 'light';
  });

  const appShellRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const pendingScrollSectionRef = useRef<string | null>(null);

  const [activeView, setActiveView] = useState<AppView>('public');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState<boolean>(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [aboutPhotoIndex, setAboutPhotoIndex] = useState<number>(0);
  const [aboutTilt, setAboutTilt] = useState<{ rotateX: number; rotateY: number }>({
    rotateX: 0,
    rotateY: 0,
  });

  /* ---------- Estado Compartilhado da Plataforma (Nuvem Vercel/Postgres <-> Pré-visualização Local) ---------- */
  const [apiMode, setApiMode] = useState<ApiSyncMode>('checking');
  const [occupiedSlots, setOccupiedSlots] = useState<OccupiedSlot[]>([]);
  const [serviceConfig, setServiceConfig] = useState<ServiceConfig>(() =>
    normalizeServiceConfig(loadStorage<Partial<ServiceConfig>>(STORAGE_KEYS.service, DEFAULT_SERVICE))
  );
  const [selectedPackageId, setSelectedPackageId] = useState<string>('individual');
  const [availability, setAvailability] = useState<DayAvailability[]>(() =>
    loadStorage<DayAvailability[]>(STORAGE_KEYS.availability, DEFAULT_AVAILABILITY)
  );
  const [appointments, setAppointments] = useState<AppointmentRequest[]>(() =>
    loadStorage<AppointmentRequest[]>(STORAGE_KEYS.appointments, [])
  );
  const [patients, setPatients] = useState<AdminPatient[]>(() =>
    loadStorage<AdminPatient[]>(STORAGE_KEYS.patients, [])
  );
  const [notifications, setNotifications] = useState<AdminNotification[]>(() =>
    loadStorage<AdminNotification[]>(STORAGE_KEYS.notifications, [])
  );

  /* ---------- Estado do Módulo de Agendamento Público ---------- */
  const [bookingTab, setBookingTab] = useState<BookingTab>('solicitar');
  const [bookingModality, setBookingModality] = useState<Modality>('Online');
  const [bookingAudience, setBookingAudience] = useState<AudienceGroup>('Adultos');
  const [bookingDate, setBookingDate] = useState<string>(() => getNextBusinessDayISO());
  const [bookingTime, setBookingTime] = useState<string>('');
  const [bookingName, setBookingName] = useState<string>('');
  const [bookingPhone, setBookingPhone] = useState<string>('');
  const [bookingEmail, setBookingEmail] = useState<string>('');
  const [bookingNote, setBookingNote] = useState<string>('');
  const [bookingLgpd, setBookingLgpd] = useState<boolean>(false);
  const [bookingSubmitting, setBookingSubmitting] = useState<boolean>(false);
  const [lastCreatedRequest, setLastCreatedRequest] = useState<AppointmentRequest | null>(null);

  /* ---------- Estado de Remarcação / Cancelamento sem Login de Paciente ---------- */
  const [lookupProtocol, setLookupProtocol] = useState<string>('');
  const [lookupContact, setLookupContact] = useState<string>('');
  const [foundAppointment, setFoundAppointment] = useState<AppointmentRequest | null>(null);
  const [paymentLoading, setPaymentLoading] = useState<boolean>(false);
  const [rescheduleDate, setRescheduleDate] = useState<string>(() => getNextBusinessDayISO());
  const [rescheduleTime, setRescheduleTime] = useState<string>('');

  /* ---------- Estado do Formulário de Contato ---------- */
  const [contactForm, setContactForm] = useState<ContactFormData>({
    nome: '',
    email: '',
    telefone: '',
    assunto: 'Informações sobre Psicoterapia',
    mensagem: '',
    consentimentoLgpd: false,
  });
  const [contactSubmitting, setContactSubmitting] = useState<boolean>(false);
  const [contactFallbackReady, setContactFallbackReady] = useState<boolean>(false);

  /* ---------- Estado do Painel Administrativo ---------- */
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(false);
  const [adminAccessInput, setAdminAccessInput] = useState<string>('');
  const [adminTab, setAdminTab] = useState<AdminTab>('dashboard');
  const [adminBellOpen, setAdminBellOpen] = useState<boolean>(false);
  const adminBellRef = useRef<HTMLDivElement | null>(null);
  const [serviceSaving, setServiceSaving] = useState<boolean>(false);
  const [agendaFilter, setAgendaFilter] = useState<AppointmentStatus | 'todas'>('todas');
  const [patientSearch, setPatientSearch] = useState<string>('');
  const [newPatientName, setNewPatientName] = useState<string>('');
  const [newPatientPhone, setNewPatientPhone] = useState<string>('');
  const [newPatientEmail, setNewPatientEmail] = useState<string>('');
  const [newPatientAudience, setNewPatientAudience] = useState<AudienceGroup>('Adultos');
  const [newPatientModality, setNewPatientModality] = useState<Modality>('Online');
  const [customSlotInputs, setCustomSlotInputs] = useState<Record<WeekdayKey, string>>({
    seg: '',
    ter: '',
    qua: '',
    qui: '',
    sex: '',
    sab: '',
  });

  /* ---------- Notyf (Sem cor rosa) & AOS ---------- */
  const notyfRef = useRef<Notyf | null>(null);

  const notify = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    if (!notyfRef.current) return;
    if (type === 'error') {
      notyfRef.current.error(message);
    } else if (type === 'info') {
      notyfRef.current.open({ type: 'info', message });
    } else {
      notyfRef.current.success(message);
    }
  }, []);

  const refreshPublicState = useCallback(async () => {
    try {
      const { ok, data } = await apiRequest<PublicStateResponse>('/api/public-state');
      if (ok && data.connected) {
        setApiMode('cloud');
        if (data.serviceConfig) setServiceConfig(normalizeServiceConfig(data.serviceConfig));
        if (data.availability && data.availability.length > 0) {
          setAvailability(data.availability);
        }
        if (data.occupiedSlots) setOccupiedSlots(data.occupiedSlots);
        return;
      }
      setApiMode('local-preview');
    } catch {
      setApiMode('local-preview');
    }
  }, []);

  const refreshAdminData = useCallback(async () => {
    const { ok, data } = await apiRequest<AdminDataResponse>('/api/admin-data');
    if (ok) {
      setAppointments(data.appointments);
      setPatients(data.patients);
      setNotifications(data.notifications);
      if (data.availability.length > 0) setAvailability(data.availability);
      if (data.serviceConfig) setServiceConfig(normalizeServiceConfig(data.serviceConfig));
    }
  }, []);

  const performScrollToSection = useCallback((sectionId: string) => {
    if (sectionId === 'inicio') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const target = document.getElementById(sectionId);
    if (!target) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const headerHeight = headerRef.current?.getBoundingClientRect().height ?? 71;
    const targetTop = Math.max(
      0,
      Math.round(window.scrollY + target.getBoundingClientRect().top - headerHeight)
    );
    window.scrollTo({ top: targetTop, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    AOS.init({
      duration: 650,
      easing: 'ease-out-cubic',
      once: true,
      offset: 40,
    });

    notyfRef.current = new Notyf({
      duration: 4200,
      position: { x: 'right', y: 'bottom' },
      dismissible: true,
      types: [
        {
          type: 'success',
          background: '#478387',
          icon: { className: 'bx bx-check-circle', tagName: 'i', color: '#FFFFFF' },
        },
        {
          type: 'error',
          background: '#B85A3A',
          icon: { className: 'bx bx-error-circle', tagName: 'i', color: '#FFFFFF' },
        },
        {
          type: 'info',
          background: '#31363F',
          icon: { className: 'bx bx-info-circle', tagName: 'i', color: '#76ABAE' },
        },
      ],
    });

    void refreshPublicState();
    void (async () => {
      try {
        const authRes = await apiRequest<{ authenticated?: boolean }>('/api/admin-auth');
        if (authRes.ok && authRes.data.authenticated) {
          setAdminUnlocked(true);
          await refreshAdminData();
        }
      } catch {
        // Ignora silenciosamente se estiver offline
      }
    })();

    const params = new URLSearchParams(window.location.search);
    const paymentResult = params.get('pagamento');
    const returnedProtocol = params.get('protocolo');
    if (paymentResult) {
      setBookingTab('gerenciar');
      if (returnedProtocol) {
        setLookupProtocol(returnedProtocol.toUpperCase());
      }
      if (paymentResult === 'sucesso') {
        notify(
          'success',
          'Pagamento aprovado! Consulte seu protocolo abaixo para acompanhar a confirmação.'
        );
      } else if (paymentResult === 'pendente') {
        notify(
          'info',
          'Pagamento em processamento. Assim que for compensado, o status será atualizado automaticamente.'
        );
      } else {
        notify(
          'error',
          'O pagamento não foi concluído. Você pode tentar novamente abaixo.'
        );
      }
      params.delete('pagamento');
      params.delete('protocolo');
      const remaining = params.toString();
      const nextUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}#agendamento`;
      window.history.replaceState({}, '', nextUrl);
      window.setTimeout(() => {
        performScrollToSection('agendamento');
      }, 250);
    }
  }, [refreshPublicState, refreshAdminData, notify, performScrollToSection]);

  useEffect(() => {
    if (activeView !== 'public' || PROFESSIONAL_INFO.fotosSobre.length <= 1) return;
    const intervalId = window.setInterval(() => {
      setAboutPhotoIndex((prev) => (prev + 1) % PROFESSIONAL_INFO.fotosSobre.length);
    }, 10000);
    return () => window.clearInterval(intervalId);
  }, [activeView]);

  useEffect(() => {
    const headerEl = headerRef.current;
    const shellEl = appShellRef.current;
    if (!headerEl || !shellEl) return;

    const syncHeaderHeight = () => {
      const height = Math.round(headerEl.getBoundingClientRect().height);
      if (height > 0) {
        shellEl.style.setProperty('--header-height', `${height}px`);
      }
    };

    syncHeaderHeight();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(syncHeaderHeight);
      observer.observe(headerEl);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', syncHeaderHeight);
    return () => window.removeEventListener('resize', syncHeaderHeight);
  }, []);

  useEffect(() => {
    if (activeView === 'public') {
      setAdminBellOpen(false);
      AOS.refresh();
      const pendingId = pendingScrollSectionRef.current;
      if (pendingId) {
        pendingScrollSectionRef.current = null;
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            performScrollToSection(pendingId);
          });
        });
      }
    }
  }, [activeView, performScrollToSection]);

  useEffect(() => {
    saveStorage(STORAGE_KEYS.theme, theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#222831' : '#EEEEEE');
    }
  }, [theme]);

  useEffect(() => {
    saveStorage(STORAGE_KEYS.appointments, appointments);
  }, [appointments]);

  useEffect(() => {
    saveStorage(STORAGE_KEYS.patients, patients);
  }, [patients]);

  useEffect(() => {
    saveStorage(STORAGE_KEYS.availability, availability);
  }, [availability]);

  useEffect(() => {
    saveStorage(STORAGE_KEYS.service, serviceConfig);
  }, [serviceConfig]);

  const activePackages = useMemo(() => {
    const active = serviceConfig.pacotes.filter((p) => p.ativo);
    return active.length > 0 ? active : serviceConfig.pacotes;
  }, [serviceConfig.pacotes]);

  const selectedPackage = useMemo(() => {
    return activePackages.find((p) => p.id === selectedPackageId) ?? activePackages[0];
  }, [activePackages, selectedPackageId]);

  const featuredHeaderPlan = useMemo(() => {
    const single = activePackages.find((p) => p.sessoes === 1);
    return single ?? activePackages[0] ?? null;
  }, [activePackages]);

  const singleSessionPrice = useMemo(() => {
    return featuredHeaderPlan ? featuredHeaderPlan.valorReais : serviceConfig.valorReais;
  }, [featuredHeaderPlan, serviceConfig.valorReais]);

  const dynamicFaqItems = useMemo(() => {
    const packageSummary = activePackages
      .map((pkg) =>
        pkg.sessoes > 1
          ? `${pkg.nome}: ${formatCurrencyBRL(pkg.valorReais)} (${formatCurrencyBRL(
              pkg.valorReais / pkg.sessoes
            )} por sessão)`
          : `${pkg.nome}: ${formatCurrencyBRL(pkg.valorReais)}`
      )
      .join(' • ');

    return FAQ_ITEMS.map((item, idx) =>
      idx === 1
        ? {
            ...item,
            resposta: `Cada sessão tem duração média de ${serviceConfig.duracaoMinutos} minutos, tanto para atendimentos presenciais quanto online. Valores disponíveis: ${packageSummary}.`,
          }
        : item
    );
  }, [activePackages, serviceConfig.duracaoMinutos]);

  useEffect(() => {
    saveStorage(STORAGE_KEYS.notifications, notifications);
  }, [notifications]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
        setPrivacyModalOpen(false);
        setAdminBellOpen(false);
      }
    };
    const onMouseDown = (event: MouseEvent) => {
      if (
        adminBellRef.current &&
        event.target instanceof Node &&
        !adminBellRef.current.contains(event.target)
      ) {
        setAdminBellOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, []);

  /* ---------- Lógica de Validação Real de Horários contra a Agenda ---------- */
  const computeDateSlots = useCallback(
    (dateISO: string, ignoreAppointment?: AppointmentRequest | null) => {
      const weekday = getWeekdayKeyFromISO(dateISO);
      if (!weekday || weekday === 'dom') {
        return { isSunday: weekday === 'dom', slots: [] as Array<{ time: string; occupied: boolean }> };
      }

      const dayRule = availability.find((item) => item.key === weekday);
      if (!dayRule || !dayRule.ativo) {
        return { isSunday: false, slots: [] as Array<{ time: string; occupied: boolean }> };
      }

      const occupiedSet =
        apiMode === 'cloud'
          ? new Set(
              occupiedSlots
                .filter(
                  (slot) =>
                    slot.dataISO === dateISO &&
                    !(
                      ignoreAppointment &&
                      ignoreAppointment.dataISO === dateISO &&
                      ignoreAppointment.horario === slot.horario
                    )
                )
                .map((slot) => slot.horario)
            )
          : new Set(
              appointments
                .filter(
                  (appt) =>
                    appt.id !== ignoreAppointment?.id &&
                    appt.dataISO === dateISO &&
                    (appt.status === 'pendente' ||
                      appt.status === 'confirmada' ||
                      appt.status === 'remarcada')
                )
                .map((appt) => appt.horario)
            );

      const sorted = [...dayRule.horarios].sort();
      return {
        isSunday: false,
        slots: sorted.map((time) => ({
          time,
          occupied: occupiedSet.has(time),
        })),
      };
    },
    [availability, appointments, apiMode, occupiedSlots]
  );

  const bookingSlotsInfo = useMemo(
    () => computeDateSlots(bookingDate),
    [computeDateSlots, bookingDate]
  );

  const rescheduleSlotsInfo = useMemo(
    () => computeDateSlots(rescheduleDate, foundAppointment),
    [computeDateSlots, rescheduleDate, foundAppointment]
  );

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.lida),
    [notifications]
  );

  const unreadNotificationsCount = unreadNotifications.length;

  /* ---------- Handlers de Navegação ---------- */
  const scrollToSection = (sectionId: string) => {
    setMobileMenuOpen(false);
    if (activeView !== 'public') {
      pendingScrollSectionRef.current = sectionId;
      setActiveView('public');
      return;
    }
    window.requestAnimationFrame(() => {
      performScrollToSection(sectionId);
    });
  };

  const pushAdminNotification = useCallback(
    (
      titulo: string,
      descricao: string,
      tipo: AdminNotification['tipo']
    ) => {
      const entry: AdminNotification = {
        id: generateId('notif'),
        titulo,
        descricao,
        tipo,
        lida: false,
        criadoEmISO: new Date().toISOString(),
      };
      setNotifications((prev) => [entry, ...prev]);
    },
    []
  );

  /* ---------- Handler de Solicitação de Agendamento ---------- */
  const handleBookingSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!serviceConfig.ativo) {
      notify('error', 'Os agendamentos estão temporariamente pausados.');
      return;
    }

    if (bookingSlotsInfo.isSunday) {
      notify('error', 'Os atendimentos ocorrem de Segunda a Sábado. Escolha outro dia.');
      return;
    }

    if (!bookingDate || !bookingTime) {
      notify('error', 'Selecione uma data e um horário disponível na agenda.');
      return;
    }

    const slotStillFree = bookingSlotsInfo.slots.some(
      (s) => s.time === bookingTime && !s.occupied
    );
    if (!slotStillFree) {
      notify('error', 'Este horário não está mais disponível. Selecione outro.');
      return;
    }

    if (!bookingName.trim() || !bookingPhone.trim() || !bookingEmail.trim()) {
      notify('error', 'Preencha nome completo, telefone/WhatsApp e e-mail.');
      return;
    }

    if (!bookingLgpd) {
      notify('error', 'Confirme o consentimento para uso dos dados de agendamento.');
      return;
    }

    setBookingSubmitting(true);

    try {
      if (apiMode === 'cloud') {
        const { ok, data } = await apiRequest<{ appointment?: AppointmentRequest }>(
          '/api/appointments',
          {
            method: 'POST',
            body: JSON.stringify({
              pacienteNome: bookingName.trim(),
              pacienteTelefone: bookingPhone.trim(),
              pacienteEmail: bookingEmail.trim(),
              publico: bookingAudience,
              modalidade: bookingModality,
              dataISO: bookingDate,
              horario: bookingTime,
              pacoteId: selectedPackage?.id,
              observacaoLogistica: bookingNote.trim(),
            }),
          }
        );

        if (!ok || !data.appointment) {
          await refreshPublicState();
          notify(
            'error',
            data.message || 'Não foi possível registrar sua solicitação. Tente novamente.'
          );
          return;
        }

        const created = data.appointment;
        setLastCreatedRequest(created);
        setBookingTime('');
        setBookingName('');
        setBookingPhone('');
        setBookingEmail('');
        setBookingNote('');
        setBookingLgpd(false);
        await refreshPublicState();
        if (adminUnlocked) {
          await refreshAdminData();
        }
        notify(
          'success',
          `Solicitação registrada na agenda (${created.protocolo}). Aguarde a confirmação manual do psicólogo.`
        );
        return;
      }

      // Modo de pré-visualização local (quando DATABASE_URL ainda não está configurada)
      const nowISO = new Date().toISOString();
      const created: AppointmentRequest = {
        id: generateId('appt'),
        protocolo: generateProtocolCode(),
        pacienteNome: bookingName.trim(),
        pacienteTelefone: bookingPhone.trim(),
        pacienteEmail: bookingEmail.trim(),
        publico: bookingAudience,
        modalidade: bookingModality,
        dataISO: bookingDate,
        horario: bookingTime,
        status: 'pendente',
        pagamentoStatus: 'pendente',
        valorReais: selectedPackage ? selectedPackage.valorReais : serviceConfig.valorReais,
        pacoteNome: selectedPackage ? selectedPackage.nome : 'Sessão individual',
        observacaoLogistica: bookingNote.trim(),
        criadoEmISO: nowISO,
        atualizadoEmISO: nowISO,
      };

      setAppointments((prev) => [created, ...prev]);
      setPatients((prev) => {
        const exists = prev.some(
          (p) =>
            p.email.toLowerCase() === created.pacienteEmail.toLowerCase() ||
            p.telefone === created.pacienteTelefone
        );
        if (exists) return prev;
        const patient: AdminPatient = {
          id: generateId('pat'),
          nome: created.pacienteNome,
          telefone: created.pacienteTelefone,
          email: created.pacienteEmail,
          publico: created.publico,
          modalidadePreferida: created.modalidade,
          cadastradoEmISO: nowISO,
        };
        return [patient, ...prev];
      });

      pushAdminNotification(
        'Nova solicitação de agendamento',
        `${created.pacienteNome} solicitou ${
          created.pacoteNome || 'Sessão individual'
        } (${created.modalidade}) em ${formatDateBR(created.dataISO)} às ${
          created.horario
        } (Protocolo ${created.protocolo}).`,
        'agendamento'
      );

      setLastCreatedRequest(created);
      setBookingTime('');
      setBookingName('');
      setBookingPhone('');
      setBookingEmail('');
      setBookingNote('');
      setBookingLgpd(false);

      notify(
        'success',
        `Solicitação registrada localmente (${created.protocolo}). Aguarde a confirmação manual.`
      );
    } catch {
      notify(
        'error',
        'Falha ao comunicar com o servidor de agendamento. Tente novamente ou fale pelo WhatsApp.'
      );
    } finally {
      setBookingSubmitting(false);
    }
  };

  /* ---------- Handlers de Remarcação e Cancelamento pelo Paciente ---------- */
  const handleLookupAppointment = async (event: React.FormEvent) => {
    event.preventDefault();
    const code = lookupProtocol.trim().toUpperCase();
    const contact = lookupContact.trim().toLowerCase();

    if (!code || !contact) {
      notify('error', 'Informe o código de protocolo e o e-mail ou telefone cadastrado.');
      return;
    }

    if (apiMode === 'cloud') {
      const { ok, data } = await apiRequest<{ appointment?: AppointmentRequest }>(
        '/api/appointments-manage',
        {
          method: 'POST',
          body: JSON.stringify({ action: 'lookup', protocolo: code, contato: contact }),
        }
      );
      if (!ok || !data.appointment) {
        setFoundAppointment(null);
        notify('error', data.message || 'Nenhuma solicitação encontrada para estes dados.');
        return;
      }
      setFoundAppointment(data.appointment);
      setRescheduleDate(data.appointment.dataISO);
      setRescheduleTime('');
      notify('info', `Solicitação ${data.appointment.protocolo} localizada.`);
      return;
    }

    const match = appointments.find((appt) => {
      const sameCode = appt.protocolo.toUpperCase() === code;
      const cleanPhone = appt.pacienteTelefone.replace(/\D/g, '');
      const cleanInputPhone = contact.replace(/\D/g, '');
      const matchEmail = appt.pacienteEmail.toLowerCase() === contact;
      const matchPhone = cleanInputPhone.length >= 6 && cleanPhone.includes(cleanInputPhone);
      return sameCode && (matchEmail || matchPhone);
    });

    if (!match) {
      setFoundAppointment(null);
      notify('error', 'Nenhuma solicitação encontrada com esses dados nesta sessão local.');
      return;
    }

    setFoundAppointment(match);
    setRescheduleDate(match.dataISO);
    setRescheduleTime('');
    notify('info', `Solicitação ${match.protocolo} localizada.`);
  };

  const handleRefreshLookupAppointment = async () => {
    if (!foundAppointment) return;
    if (apiMode === 'cloud') {
      const { ok, data } = await apiRequest<{ appointment?: AppointmentRequest }>(
        '/api/appointments-manage',
        {
          method: 'POST',
          body: JSON.stringify({
            action: 'lookup',
            protocolo: foundAppointment.protocolo,
            contato: lookupContact.trim() || foundAppointment.pacienteEmail,
          }),
        }
      );
      if (ok && data.appointment) {
        setFoundAppointment(data.appointment);
        notify('info', 'Status atualizado.');
      }
      return;
    }
    const localMatch = appointments.find((a) => a.id === foundAppointment.id);
    if (localMatch) {
      setFoundAppointment(localMatch);
      notify('info', 'Status atualizado.');
    }
  };

  const handlePayAppointment = async () => {
    if (!foundAppointment) return;
    if (foundAppointment.status !== 'confirmada') {
      notify(
        'info',
        'O pagamento é liberado somente após a confirmação manual do horário pelo psicólogo.'
      );
      return;
    }
    if (foundAppointment.pagamentoStatus === 'pago') {
      notify('success', 'Esta consulta já consta como paga.');
      return;
    }

    if (apiMode !== 'cloud') {
      notify(
        'info',
        'No modo de pré-visualização local, o checkout do Mercado Pago é ativado quando publicado com DATABASE_URL e MP_ACCESS_TOKEN.'
      );
      return;
    }

    if (foundAppointment.paymentUrl) {
      window.open(foundAppointment.paymentUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    setPaymentLoading(true);
    try {
      const { ok, data } = await apiRequest<{
        paymentUrl?: string;
        alreadyPaid?: boolean;
        appointment?: AppointmentRequest;
      }>('/api/payments-create', {
        method: 'POST',
        body: JSON.stringify({
          protocolo: foundAppointment.protocolo,
          contato: lookupContact.trim() || foundAppointment.pacienteEmail,
        }),
      });

      if (data.appointment) {
        setFoundAppointment(data.appointment);
      }

      if (data.alreadyPaid) {
        notify('success', 'Esta consulta já foi paga.');
        return;
      }

      if (!ok || !data.paymentUrl) {
        notify(
          'error',
          data.message || 'Não foi possível iniciar o pagamento online agora. Fale pelo WhatsApp.'
        );
        return;
      }

      window.location.href = data.paymentUrl;
    } catch {
      notify('error', 'Falha ao conectar com o serviço de pagamento.');
    } finally {
      setPaymentLoading(false);
    }
  };

  const handlePatientReschedule = async () => {
    if (!foundAppointment) return;
    if (foundAppointment.status === 'cancelada' || foundAppointment.status === 'realizada') {
      notify('error', 'Consultas já realizadas ou canceladas não podem ser remarcadas.');
      return;
    }
    if (!rescheduleDate || !rescheduleTime) {
      notify('error', 'Escolha a nova data e horário disponível para remarcar.');
      return;
    }
    const validSlot = rescheduleSlotsInfo.slots.some(
      (s) => s.time === rescheduleTime && !s.occupied
    );
    if (!validSlot) {
      notify('error', 'O horário escolhido não está disponível.');
      return;
    }

    if (apiMode === 'cloud') {
      const { ok, data } = await apiRequest<{ appointment?: AppointmentRequest }>(
        '/api/appointments-manage',
        {
          method: 'POST',
          body: JSON.stringify({
            action: 'reschedule',
            protocolo: foundAppointment.protocolo,
            contato: lookupContact.trim() || foundAppointment.pacienteEmail,
            novaDataISO: rescheduleDate,
            novoHorario: rescheduleTime,
          }),
        }
      );
      if (!ok || !data.appointment) {
        notify('error', data.message || 'Não foi possível remarcar este horário.');
        return;
      }
      setFoundAppointment(data.appointment);
      await refreshPublicState();
      if (adminUnlocked) await refreshAdminData();
      notify('success', 'Remarcação solicitada! Sujeita à confirmação manual do psicólogo.');
      return;
    }

    const updated: AppointmentRequest = {
      ...foundAppointment,
      dataISO: rescheduleDate,
      horario: rescheduleTime,
      status: 'remarcada',
      atualizadoEmISO: new Date().toISOString(),
    };

    setAppointments((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    setFoundAppointment(updated);
    pushAdminNotification(
      'Solicitação remarcada pelo paciente',
      `${updated.pacienteNome} (${updated.protocolo}) solicitou remarcação para ${formatDateBR(
        updated.dataISO
      )} às ${updated.horario}.`,
      'remarcacao'
    );
    notify('success', 'Remarcação solicitada! Sujeita à confirmação manual do psicólogo.');
  };

  const handlePatientCancel = async () => {
    if (!foundAppointment) return;
    if (foundAppointment.status === 'cancelada') {
      notify('info', 'Esta solicitação já está cancelada.');
      return;
    }

    if (apiMode === 'cloud') {
      const { ok, data } = await apiRequest<{ appointment?: AppointmentRequest }>(
        '/api/appointments-manage',
        {
          method: 'POST',
          body: JSON.stringify({
            action: 'cancel',
            protocolo: foundAppointment.protocolo,
            contato: lookupContact.trim() || foundAppointment.pacienteEmail,
          }),
        }
      );
      if (!ok || !data.appointment) {
        notify('error', data.message || 'Não foi possível cancelar a solicitação.');
        return;
      }
      setFoundAppointment(data.appointment);
      await refreshPublicState();
      if (adminUnlocked) await refreshAdminData();
      notify('info', 'Solicitação cancelada com sucesso.');
      return;
    }

    const updated: AppointmentRequest = {
      ...foundAppointment,
      status: 'cancelada',
      atualizadoEmISO: new Date().toISOString(),
    };
    setAppointments((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    setFoundAppointment(updated);
    pushAdminNotification(
      'Solicitação cancelada pelo paciente',
      `${updated.pacienteNome} cancelou a solicitação ${updated.protocolo} (${formatDateBR(
        updated.dataISO
      )} às ${updated.horario}).`,
      'cancelamento'
    );
    notify('info', 'Solicitação cancelada com sucesso.');
  };

  /* ---------- Handler do Formulário de Contato (Integração Real via API Serverless) ---------- */
  const handleContactSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!contactForm.nome.trim() || !contactForm.email.trim() || !contactForm.mensagem.trim()) {
      notify('error', 'Preencha nome, e-mail e mensagem antes de enviar.');
      return;
    }
    if (!contactForm.consentimentoLgpd) {
      notify('error', 'Aceite o termo de consentimento LGPD para enviar sua mensagem.');
      return;
    }

    setContactSubmitting(true);
    try {
      const { ok, data } = await apiRequest<{ sent?: boolean }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify({
          nome: contactForm.nome.trim(),
          email: contactForm.email.trim(),
          telefone: contactForm.telefone.trim(),
          assunto: contactForm.assunto,
          mensagem: contactForm.mensagem.trim(),
        }),
      });

      if (!ok || !data.sent) {
        setContactFallbackReady(true);
        notify(
          'error',
          data.message ||
            'Serviço de envio automático por e-mail ainda não configurado. Utilize o envio direto abaixo.'
        );
        return;
      }

      if (adminUnlocked && apiMode === 'cloud') {
        await refreshAdminData();
      } else {
        pushAdminNotification(
          'Nova mensagem de contato',
          `${contactForm.nome.trim()} enviou contato sobre "${contactForm.assunto}".`,
          'contato'
        );
      }

      setContactForm({
        nome: '',
        email: '',
        telefone: '',
        assunto: 'Informações sobre Psicoterapia',
        mensagem: '',
        consentimentoLgpd: false,
      });
      setContactFallbackReady(false);
      notify('success', 'Mensagem enviada com sucesso para o e-mail profissional!');
    } catch {
      setContactFallbackReady(true);
      notify(
        'error',
        'Falha na comunicação com o serviço de e-mail. Você pode concluir o envio pelo WhatsApp ou seu aplicativo de e-mail abaixo.'
      );
    } finally {
      setContactSubmitting(false);
    }
  };

  /* ---------- Handlers do Painel Administrativo ---------- */
  const handleAdminUnlock = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!adminAccessInput.trim()) {
      notify('error', 'Informe a senha administrativa para acessar.');
      return;
    }

    if (apiMode === 'cloud') {
      const { ok, data } = await apiRequest<{ authenticated?: boolean }>('/api/admin-auth', {
        method: 'POST',
        body: JSON.stringify({ password: adminAccessInput }),
      });
      if (!ok || !data.authenticated) {
        notify('error', data.message || 'Senha administrativa inválida.');
        return;
      }
      setAdminUnlocked(true);
      setAdminAccessInput('');
      await refreshAdminData();
      notify('success', 'Sessão administrativa autenticada.');
      return;
    }

    setAdminUnlocked(true);
    setAdminAccessInput('');
    notify('success', 'Painel aberto em modo de pré-visualização local.');
  };

  const handleAdminLock = async () => {
    setAdminBellOpen(false);
    if (apiMode === 'cloud') {
      await apiRequest('/api/admin-auth', { method: 'DELETE' }).catch(() => undefined);
    }
    setAdminUnlocked(false);
  };

  const updateAppointmentStatus = async (id: string, status: AppointmentStatus) => {
    if (apiMode === 'cloud') {
      const { ok, data } = await apiRequest<{
        appointment?: AppointmentRequest;
        paymentWarning?: string;
      }>('/api/admin-data', {
        method: 'PATCH',
        body: JSON.stringify({ action: 'update_appointment_status', id, status }),
      });
      if (!ok) {
        notify('error', data.message || 'Erro ao atualizar status no banco.');
        return;
      }
      await Promise.all([refreshAdminData(), refreshPublicState()]);
      if (data.paymentWarning) {
        notify('info', data.paymentWarning);
      } else if (status === 'confirmada' && data.appointment?.paymentUrl) {
        notify('success', 'Horário confirmado e link de pagamento gerado!');
      } else {
        notify('success', `Status atualizado para "${status}".`);
      }
      return;
    }

    setAppointments((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, status, atualizadoEmISO: new Date().toISOString() }
          : item
      )
    );
    notify('success', `Status atualizado para "${status}".`);
  };

  const handleGenerateAdminPaymentLink = async (id: string) => {
    if (apiMode !== 'cloud') {
      notify(
        'info',
        'A geração de links do Mercado Pago funciona no ambiente conectado ao banco e MP_ACCESS_TOKEN.'
      );
      return;
    }

    const { ok, data } = await apiRequest<{ appointment?: AppointmentRequest }>('/api/admin-data', {
      method: 'PATCH',
      body: JSON.stringify({ action: 'generate_payment_link', id }),
    });
    if (!ok || !data.appointment) {
      notify('error', data.message || 'Não foi possível gerar o link de pagamento.');
      return;
    }
    await refreshAdminData();
    if (data.appointment.paymentUrl && navigator.clipboard) {
      await navigator.clipboard.writeText(data.appointment.paymentUrl).catch(() => undefined);
      notify('success', 'Link do Mercado Pago gerado e copiado!');
    } else {
      notify('success', 'Link do Mercado Pago gerado!');
    }
  };

  const togglePaymentStatus = async (id: string) => {
    const current = appointments.find((a) => a.id === id);
    if (!current) return;
    const next: PaymentStatus = current.pagamentoStatus === 'pago' ? 'pendente' : 'pago';

    if (apiMode === 'cloud') {
      const { ok } = await apiRequest('/api/admin-data', {
        method: 'PATCH',
        body: JSON.stringify({
          action: 'toggle_payment_status',
          id,
          pagamentoStatus: next,
        }),
      });
      if (ok) {
        await refreshAdminData();
      }
      return;
    }

    setAppointments((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        return { ...item, pagamentoStatus: next, atualizadoEmISO: new Date().toISOString() };
      })
    );
  };

  const handleAddAdminPatient = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newPatientName.trim() || !newPatientPhone.trim()) {
      notify('error', 'Informe ao menos nome e telefone do paciente.');
      return;
    }

    if (apiMode === 'cloud') {
      const { ok, data } = await apiRequest<{ patient?: AdminPatient }>('/api/admin-data', {
        method: 'PATCH',
        body: JSON.stringify({
          action: 'add_patient',
          nome: newPatientName.trim(),
          telefone: newPatientPhone.trim(),
          email: newPatientEmail.trim(),
          publico: newPatientAudience,
          modalidadePreferida: newPatientModality,
        }),
      });
      if (!ok) {
        notify('error', data.message || 'Erro ao cadastrar paciente.');
        return;
      }
      setNewPatientName('');
      setNewPatientPhone('');
      setNewPatientEmail('');
      await refreshAdminData();
      notify('success', 'Paciente salvo no cadastro administrativo.');
      return;
    }

    const entry: AdminPatient = {
      id: generateId('pat'),
      nome: newPatientName.trim(),
      telefone: newPatientPhone.trim(),
      email: newPatientEmail.trim(),
      publico: newPatientAudience,
      modalidadePreferida: newPatientModality,
      cadastradoEmISO: new Date().toISOString(),
    };
    setPatients((prev) => [entry, ...prev]);
    setNewPatientName('');
    setNewPatientPhone('');
    setNewPatientEmail('');
    notify('success', 'Paciente adicionado ao cadastro administrativo.');
  };

  const syncAvailabilityWithBackend = async (nextAvailability: DayAvailability[]) => {
    setAvailability(nextAvailability);
    if (apiMode === 'cloud') {
      const { ok } = await apiRequest('/api/admin-data', {
        method: 'PATCH',
        body: JSON.stringify({
          action: 'update_availability',
          availability: nextAvailability,
        }),
      });
      if (ok) {
        await refreshPublicState();
      }
    }
  };

  const toggleDayActive = (dayKey: WeekdayKey) => {
    const next = availability.map((d) => (d.key === dayKey ? { ...d, ativo: !d.ativo } : d));
    void syncAvailabilityWithBackend(next);
  };

  const toggleDaySlot = (dayKey: WeekdayKey, slot: string) => {
    const next = availability.map((d) => {
      if (d.key !== dayKey) return d;
      const exists = d.horarios.includes(slot);
      const horarios = exists
        ? d.horarios.filter((h) => h !== slot)
        : [...d.horarios, slot].sort();
      return { ...d, horarios };
    });
    void syncAvailabilityWithBackend(next);
  };

  const addCustomDaySlot = (dayKey: WeekdayKey) => {
    const raw = customSlotInputs[dayKey]?.trim();
    if (!raw || !/^\d{2}:\d{2}$/.test(raw)) {
      notify('error', 'Digite um horário válido no formato HH:MM (ex.: 12:30).');
      return;
    }
    const next = availability.map((d) => {
      if (d.key !== dayKey) return d;
      if (d.horarios.includes(raw)) return d;
      return { ...d, horarios: [...d.horarios, raw].sort() };
    });
    void syncAvailabilityWithBackend(next);
    setCustomSlotInputs((prev) => ({ ...prev, [dayKey]: '' }));
    notify('success', `Horário ${raw} adicionado.`);
  };

  const handleSaveServiceConfig = async () => {
    if (!serviceConfig.nome.trim() || !serviceConfig.descricao.trim()) {
      notify('error', 'Preencha o nome e a descrição do serviço antes de salvar.');
      return;
    }

    if (serviceConfig.pacotes.length === 0) {
      notify('error', 'Cadastre pelo menos 1 plano de consulta.');
      return;
    }

    if (serviceConfig.pacotes.some((p) => !p.nome.trim())) {
      notify('error', 'Todos os planos precisam ter um nome preenchido.');
      return;
    }

    if (!serviceConfig.pacotes.some((p) => p.ativo)) {
      notify('error', 'Mantenha pelo menos 1 plano ativo para exibição no site.');
      return;
    }

    const sanitized = normalizeServiceConfig(serviceConfig);
    setServiceConfig(sanitized);

    if (apiMode === 'cloud') {
      setServiceSaving(true);
      try {
        const { ok, data } = await apiRequest<{
          ok?: boolean;
          serviceConfig?: ServiceConfig;
        }>('/api/admin-data', {
          method: 'PATCH',
          body: JSON.stringify({ action: 'update_service', service: sanitized }),
        });
        if (!ok) {
          notify('error', data.message || 'Erro ao salvar serviço.');
          return;
        }
        if (data.serviceConfig) {
          setServiceConfig(normalizeServiceConfig(data.serviceConfig));
        }
        await refreshPublicState();
        notify('success', 'Serviço e planos salvos no banco de dados.');
      } catch {
        notify('error', 'Falha de conexão ao salvar configurações do serviço.');
      } finally {
        setServiceSaving(false);
      }
      return;
    }
    notify('success', 'Serviço e planos atualizados localmente.');
  };

  const handleMarkNotificationsRead = async () => {
    if (apiMode === 'cloud') {
      await apiRequest('/api/admin-data', {
        method: 'PATCH',
        body: JSON.stringify({ action: 'mark_notifications_read' }),
      });
    }
    setNotifications((prev) => prev.map((n) => ({ ...n, lida: true })));
  };

  const exportFinancialCSV = () => {
    const header = [
      'Protocolo',
      'Paciente',
      'Publico',
      'Modalidade',
      'Data',
      'Horario',
      'Status',
      'Pagamento',
      'Valor_BRL',
    ];
    const rows = appointments.map((a) => [
      a.protocolo,
      `"${a.pacienteNome.replace(/"/g, '""')}"`,
      a.publico,
      a.modalidade,
      formatDateBR(a.dataISO),
      a.horario,
      a.status,
      a.pagamentoStatus,
      a.valorReais.toFixed(2),
    ]);
    const csv = [header.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `relatorio-atendimentos-${getTodayISO()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify('success', 'Relatório CSV exportado.');
  };

  /* ---------- Métricas Derivadas do Painel ---------- */
  const adminMetrics = useMemo(() => {
    const pendentes = appointments.filter(
      (a) => a.status === 'pendente' || a.status === 'remarcada'
    ).length;
    const confirmadas = appointments.filter((a) => a.status === 'confirmada').length;
    const realizadas = appointments.filter((a) => a.status === 'realizada').length;
    const canceladas = appointments.filter((a) => a.status === 'cancelada').length;
    const receitaPaga = appointments
      .filter((a) => a.pagamentoStatus === 'pago' && a.status !== 'cancelada')
      .reduce((sum, a) => sum + a.valorReais, 0);
    const receitaPrevista = appointments
      .filter((a) => a.status === 'confirmada' || a.status === 'realizada')
      .reduce((sum, a) => sum + a.valorReais, 0);

    return {
      total: appointments.length,
      pendentes,
      confirmadas,
      realizadas,
      canceladas,
      receitaPaga,
      receitaPrevista,
    };
  }, [appointments]);

  const filteredAppointments = useMemo(() => {
    if (agendaFilter === 'todas') return appointments;
    return appointments.filter((a) => a.status === agendaFilter);
  }, [appointments, agendaFilter]);

  const filteredPatients = useMemo(() => {
    const q = patientSearch.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter(
      (p) =>
        p.nome.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.telefone.toLowerCase().includes(q)
    );
  }, [patients, patientSearch]);

  const whatsappDirectLink = buildWhatsAppLink(
    `Olá, Hugo! Acessei seu site e gostaria de informações sobre agendamento de psicoterapia.`
  );

  const mailtoFallbackHref = `mailto:${PROFESSIONAL_INFO.emailProfissional}?subject=${encodeURIComponent(
    `[Site] ${contactForm.assunto}`
  )}&body=${encodeURIComponent(
    `Nome: ${contactForm.nome}\nTelefone: ${contactForm.telefone}\nE-mail: ${contactForm.email}\n\n${contactForm.mensagem}`
  )}`;

  /* ==========================================================================
     6. RENDERIZAÇÃO
     ========================================================================== */

  return (
    <div ref={appShellRef} className={styles.appShell} data-theme={theme}>
      <a href="#conteudo-principal" className={styles.skipLink}>
        Ir para o conteúdo principal
      </a>

      {/* ---------- HEADER GLOBAL ---------- */}
      <header ref={headerRef} className={styles.header}>
        <div className={styles.container}>
          <div className={styles.headerInner}>
            <BrandIdentity onClick={() => scrollToSection('inicio')} />

            <nav className={styles.desktopNav} aria-label="Navegação principal">
              <button type="button" className={styles.navLink} onClick={() => scrollToSection('inicio')}>
                Início
              </button>
              <button type="button" className={styles.navLink} onClick={() => scrollToSection('sobre')}>
                Sobre
              </button>
              <button type="button" className={styles.navLink} onClick={() => scrollToSection('servicos')}>
                Atendimento
              </button>
              <button type="button" className={styles.navLink} onClick={() => scrollToSection('agendamento')}>
                Agendamento
              </button>
              <button type="button" className={styles.navLink} onClick={() => scrollToSection('faq')}>
                Dúvidas
              </button>
              <button type="button" className={styles.navLink} onClick={() => scrollToSection('contato')}>
                Contato
              </button>
            </nav>

            <div className={styles.headerActions}>
              <button
                type="button"
                className={styles.iconBtn}
                onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
                aria-label={theme === 'light' ? 'Ativar tema escuro' : 'Ativar tema claro'}
                title={theme === 'light' ? 'Tema escuro' : 'Tema claro'}
              >
                <i className={theme === 'light' ? 'bx bx-moon' : 'bx bx-sun'} aria-hidden="true" />
              </button>

              <button
                type="button"
                className={`${styles.btn} ${
                  activeView === 'admin' ? styles.btnPrimary : styles.btnSecondary
                } ${styles.btnSm}`}
                onClick={() => {
                  setActiveView((prev) => (prev === 'public' ? 'admin' : 'public'));
                  setMobileMenuOpen(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                <i
                  className={activeView === 'admin' ? 'bx bx-globe' : 'bx bx-grid-alt'}
                  aria-hidden="true"
                />
                <span className={styles.adminLabelDesktop}>
                  {activeView === 'admin' ? 'Ver Site' : 'Painel'}
                </span>
              </button>

              <button
                type="button"
                className={`${styles.iconBtn} ${styles.mobileMenuBtn}`}
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Abrir menu de navegação"
                aria-expanded={mobileMenuOpen}
              >
                <i className="bx bx-menu" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* ---------- MENU MOBILE DRAWER ---------- */}
      {mobileMenuOpen && (
        <>
          <div
            className={styles.mobileBackdrop}
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className={styles.mobileDrawer} aria-label="Menu mobile">
            <div className={styles.mobileDrawerHeader}>
              <strong>Navegação</strong>
              <button
                type="button"
                className={styles.iconBtn}
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
              >
                <i className="bx bx-x" aria-hidden="true" />
              </button>
            </div>

            <nav className={styles.mobileNavList}>
              <button type="button" className={styles.mobileNavLink} onClick={() => scrollToSection('inicio')}>
                <i className="bx bx-home-alt" aria-hidden="true" /> Início
              </button>
              <button type="button" className={styles.mobileNavLink} onClick={() => scrollToSection('sobre')}>
                <i className="bx bx-user" aria-hidden="true" /> Sobre Hugo
              </button>
              <button type="button" className={styles.mobileNavLink} onClick={() => scrollToSection('servicos')}>
                <i className="bx bx-heart" aria-hidden="true" /> Atendimento e TCC
              </button>
              <button type="button" className={styles.mobileNavLink} onClick={() => scrollToSection('agendamento')}>
                <i className="bx bx-calendar-check" aria-hidden="true" /> Agendamento
              </button>
              <button type="button" className={styles.mobileNavLink} onClick={() => scrollToSection('faq')}>
                <i className="bx bx-help-circle" aria-hidden="true" /> Perguntas Frequentes
              </button>
              <button type="button" className={styles.mobileNavLink} onClick={() => scrollToSection('contato')}>
                <i className="bx bx-envelope" aria-hidden="true" /> Contato
              </button>
              <button
                type="button"
                className={styles.mobileNavLink}
                onClick={() => {
                  setActiveView(activeView === 'public' ? 'admin' : 'public');
                  setMobileMenuOpen(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                <i className="bx bx-grid-alt" aria-hidden="true" />{' '}
                {activeView === 'public' ? 'Painel Administrativo' : 'Voltar ao Site'}
              </button>
            </nav>

            <a
              href={whatsappDirectLink}
              target="_blank"
              rel="noopener noreferrer"
              className={`${styles.btn} ${styles.btnPrimary}`}
            >
              <i className="bx bxl-whatsapp" aria-hidden="true" /> Falar no WhatsApp
            </a>
          </aside>
        </>
      )}

      {/* ====================================================================
          VISÃO PÚBLICA (PORTFÓLIO + AGENDAMENTO + CONTATO)
         ==================================================================== */}
      {activeView === 'public' ? (
        <main id="conteudo-principal">
          {/* ---------- 5.1 HERO ---------- */}
          <section id="inicio" className={styles.heroSection}>
            <div className={styles.container}>
              <div className={styles.heroGrid}>
                <div className={styles.heroContent} data-aos="fade-up">
                  <span className={styles.eyebrow}>
                    <i className="bx bx-shield-quarter" aria-hidden="true" />
                    Psicologia Clínica • CRP {PROFESSIONAL_INFO.crp}
                  </span>

                  <h1 className={styles.heroTitle}>
                    Escuta qualificada, ética e{' '}
                    <span className={styles.heroHighlight}>acolhimento sem preconceitos</span>{' '}
                    para o seu cuidado emocional.
                  </h1>

                  <p className={styles.heroDescription}>
                    Olá, sou <strong>{PROFESSIONAL_INFO.nomeCompleto}</strong>. Atuo com{' '}
                    <strong>{PROFESSIONAL_INFO.abordagem}</strong>, oferecendo um espaço seguro
                    para que você se expresse livremente e construa estratégias saudáveis para sua
                    saúde mental.
                  </p>

                  <div className={styles.heroActions}>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnPrimary}`}
                      onClick={() => scrollToSection('agendamento')}
                    >
                      <i className="bx bx-calendar-plus" aria-hidden="true" />
                      Solicitar agendamento
                    </button>
                    <a
                      href={whatsappDirectLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`${styles.btn} ${styles.btnSecondary}`}
                    >
                      <i className="bx bxl-whatsapp" aria-hidden="true" />
                      Conversar no WhatsApp
                    </a>
                  </div>

                  <div className={styles.heroMetaGrid}>
                    <div className={styles.heroMetaCard}>
                      <span className={styles.heroMetaIcon}>
                        <i className="bx bx-brain" aria-hidden="true" />
                      </span>
                      <div>
                        <span className={styles.heroMetaLabel}>Abordagem</span>
                        <span className={styles.heroMetaValue}>TCC</span>
                      </div>
                    </div>

                    <div className={styles.heroMetaCard}>
                      <span className={styles.heroMetaIcon}>
                        <i className="bx bx-time-five" aria-hidden="true" />
                      </span>
                      <div>
                        <span className={styles.heroMetaLabel}>Sessão e valor</span>
                        <span className={styles.heroMetaValue}>
                          {serviceConfig.duracaoMinutos} min •{' '}
                          {formatCurrencyBRL(singleSessionPrice)}
                        </span>
                      </div>
                    </div>

                    <div className={styles.heroMetaCard}>
                      <span className={styles.heroMetaIcon}>
                        <i className="bx bx-map-pin" aria-hidden="true" />
                      </span>
                      <div>
                        <span className={styles.heroMetaLabel}>Modalidades</span>
                        <span className={styles.heroMetaValue}>Limoeiro-PE e Online</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className={styles.heroVisual} data-aos="fade-left" data-aos-delay="120">
                  <div className={styles.portraitStage}>
                    <div className={styles.portraitAura} aria-hidden="true" />
                    <img
                      src={PROFESSIONAL_INFO.fotoSemFundoUrl}
                      alt="Retrato profissional de Hugo Henrique Amâncio Nascimento, psicólogo"
                      className={styles.portraitImg}
                      width={681}
                      height={1024}
                    />
                    <div className={styles.portraitBadge}>
                      <div>
                        <span className={styles.portraitBadgeName}>
                          {PROFESSIONAL_INFO.nomeCurto}
                        </span>
                        <span className={styles.portraitBadgeSub}>
                          Psicólogo • CRP {PROFESSIONAL_INFO.crp}
                        </span>
                      </div>
                      <span className={styles.portraitBadgeTag}>Seg a Sáb</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ---------- 5.2 SOBRE O PROFISSIONAL ---------- */}
          <section id="sobre" className={`${styles.section} ${styles.sectionAlt}`}>
            <div className={styles.container}>
              <div className={styles.aboutGrid}>
                <div className={styles.aboutSquareStage} data-aos="fade-up">
                  <div className={styles.aboutSquareAccent} aria-hidden="true" />
                  <div
                    className={styles.aboutSquareCard}
                    style={{
                      transform: `rotateX(${aboutTilt.rotateX}deg) rotateY(${aboutTilt.rotateY}deg)`,
                    }}
                    onMouseMove={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const xRatio = (e.clientX - rect.left) / rect.width - 0.5;
                      const yRatio = (e.clientY - rect.top) / rect.height - 0.5;
                      setAboutTilt({
                        rotateX: Number((-yRatio * 8).toFixed(2)),
                        rotateY: Number((xRatio * 8).toFixed(2)),
                      });
                    }}
                    onMouseLeave={() => setAboutTilt({ rotateX: 0, rotateY: 0 })}
                  >
                    <div className={styles.aboutSquareImgWrap}>
                      {PROFESSIONAL_INFO.fotosSobre.map((foto, index) => (
                        <img
                          key={foto.url}
                          src={foto.url}
                          alt={foto.alt}
                          className={`${styles.aboutSquareImg} ${
                            index === aboutPhotoIndex ? styles.aboutSquareImgActive : ''
                          }`}
                          loading={index === 0 ? 'eager' : 'lazy'}
                          width={682}
                          height={1024}
                        />
                      ))}
                    </div>
                    <div className={styles.aboutSquareSheen} aria-hidden="true" />
                    <div className={styles.aboutSquareVignette} aria-hidden="true" />
                    <div className={styles.aboutSquareCaption}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                        <i className="bx bx-book-heart" aria-hidden="true" />
                        Escuta ativa e acolhimento
                      </span>
                      <span>CRP {PROFESSIONAL_INFO.crp}</span>
                    </div>
                  </div>
                </div>

                <div data-aos="fade-up" data-aos-delay="100">
                  <span className={styles.eyebrow}>
                    <i className="bx bx-user-voice" aria-hidden="true" />
                    Sobre o profissional
                  </span>
                  <h2 className={styles.sectionTitle}>
                    Atuação ética, científica e humanizada voltada ao cuidado integral
                  </h2>
                  <p className={styles.sectionSubtitle}>
                    {PROFESSIONAL_INFO.apresentacaoProfissional}
                  </p>

                  <blockquote className={styles.quoteBlock}>
                    “{PROFESSIONAL_INFO.formaAtendimento}”
                  </blockquote>

                  <p className={styles.sectionSubtitle}>{PROFESSIONAL_INFO.biografia}</p>

                  <div className={styles.credentialsRow}>
                    <span className={styles.credentialChip}>
                      <i className="bx bx-id-card" aria-hidden="true" />
                      CRP {PROFESSIONAL_INFO.crp}
                    </span>
                    <span className={styles.credentialChip}>
                      <i className="bx bxs-graduation" aria-hidden="true" />
                      Formação em {PROFESSIONAL_INFO.formacao}
                    </span>
                    <span className={styles.credentialChip}>
                      <i className="bx bx-briefcase-alt-2" aria-hidden="true" />
                      {PROFESSIONAL_INFO.tempoAtuacao} de atuação
                    </span>
                    <span className={styles.credentialChip}>
                      <i className="bx bx-book-open" aria-hidden="true" />
                      TCC (Terapia Cognitivo-Comportamental)
                    </span>
                  </div>

                  <div className={styles.aboutPillars}>
                    <article className={styles.pillarCard}>
                      <div className={styles.pillarHeader}>
                        <i className="bx bx-conversation" aria-hidden="true" />
                        Escuta Ativa e Construção Conjunta
                      </div>
                      <p className={styles.pillarText}>
                        Cada encontro respeita sua história e individualidade, favorecendo elaboração,
                        autonomia e estratégias práticas no dia a dia.
                      </p>
                    </article>

                    <article className={styles.pillarCard}>
                      <div className={styles.pillarHeader}>
                        <i className="bx bx-clinic" aria-hidden="true" />
                        Vivência Hospitalar e Breve
                      </div>
                      <p className={styles.pillarText}>
                        Experiência na área hospitalar e administrativa com estabelecimento de vínculos,
                        acolhimento e intervenções psicológicas breves.
                      </p>
                    </article>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ---------- 5.3 SERVIÇOS, PÚBLICO, MODALIDADES E PROCESSO ---------- */}
          <section id="servicos" className={styles.section}>
            <div className={styles.container}>
              <div className={styles.sectionHeader} data-aos="fade-up">
                <span className={styles.eyebrow}>
                  <i className="bx bx-layer" aria-hidden="true" />
                  Serviços e modalidades
                </span>
                <h2 className={styles.sectionTitle}>Psicoterapia com clareza e acolhimento</h2>
                <p className={styles.sectionSubtitle}>
                  Atendimento estruturado para diferentes fases da vida, com opção presencial em
                  Limoeiro-PE ou online com a mesma qualidade ética e sigilosa.
                </p>
              </div>

              <div className={styles.serviceShowcase}>
                <article className={styles.serviceMainCard} data-aos="fade-up">
                  <div className={styles.serviceTopBar}>
                    <div className={styles.serviceTitleGroup}>
                      <span className={styles.serviceIconBox}>
                        <i className="bx bx-spa" aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className={styles.serviceName}>{serviceConfig.nome}</h3>
                        <span className={styles.serviceApproach}>{serviceConfig.abordagem}</span>
                      </div>
                    </div>

                    <div className={styles.servicePriceTag}>
                      <span className={styles.servicePriceValue}>
                        {formatCurrencyBRL(singleSessionPrice)}
                      </span>
                      <span className={styles.servicePriceDuration}>
                        {featuredHeaderPlan && featuredHeaderPlan.sessoes > 1
                          ? `${featuredHeaderPlan.nome} • ${featuredHeaderPlan.sessoes} sessões`
                          : `Sessão avulsa • ${serviceConfig.duracaoMinutos} minutos`}
                      </span>
                    </div>
                  </div>

                  <p className={styles.sectionSubtitle}>{serviceConfig.descricao}</p>

                  <div>
                    <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.96rem' }}>
                      Planos e pacotes de consultas
                    </h4>
                    <div className={styles.packageGrid}>
                      {activePackages.map((pkg) => {
                        const perSession = pkg.valorReais / Math.max(1, pkg.sessoes);
                        const isSelected = selectedPackage?.id === pkg.id;
                        return (
                          <article
                            key={pkg.id}
                            className={`${styles.packageCard} ${
                              isSelected ? styles.packageCardFeatured : ''
                            }`}
                            onClick={() => setSelectedPackageId(pkg.id)}
                          >
                            <div>
                              <div className={styles.packageTopRow}>
                                <span className={styles.packageSessionsPill}>
                                  {pkg.sessoes === 1
                                    ? '1 sessão'
                                    : `${pkg.sessoes} sessões`}
                                </span>
                                {pkg.destaque && (
                                  <span className={styles.packageFeaturedBadge}>Recomendado</span>
                                )}
                              </div>
                              <h5 className={styles.packageTitle}>{pkg.nome}</h5>
                              <div className={styles.packagePrice}>
                                {formatCurrencyBRL(pkg.valorReais)}
                              </div>
                              <span className={styles.packagePerSession}>
                                {pkg.sessoes > 1
                                  ? `${formatCurrencyBRL(perSession)} por sessão`
                                  : `Sessão de ${serviceConfig.duracaoMinutos} minutos`}
                              </span>
                              {pkg.descricao && (
                                <p className={styles.packageDesc}>{pkg.descricao}</p>
                              )}
                            </div>
                            <button
                              type="button"
                              aria-pressed={isSelected}
                              className={`${styles.btn} ${
                                isSelected ? styles.btnPrimary : styles.btnSecondary
                              } ${styles.btnSm}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                setSelectedPackageId(pkg.id);
                                scrollToSection('agendamento');
                              }}
                            >
                              <i
                                className={`bx ${
                                  isSelected ? 'bx-check-circle' : 'bx-calendar-check'
                                }`}
                                aria-hidden="true"
                              />
                              {isSelected ? 'Plano selecionado' : 'Escolher plano'}
                            </button>
                          </article>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.96rem' }}>
                      Públicos atendidos
                    </h4>
                    <div className={styles.audienceGrid}>
                      {serviceConfig.publicosAtendidos.map((group) => (
                        <div key={group} className={styles.audienceCard}>
                          <h5 className={styles.audienceTitle}>
                            <i className={`bx ${AUDIENCE_DETAILS[group].icon}`} aria-hidden="true" />
                            {group}
                          </h5>
                          <p className={styles.audienceDesc}>{AUDIENCE_DETAILS[group].desc}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className={styles.actionRow}>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnPrimary}`}
                      onClick={() => scrollToSection('agendamento')}
                    >
                      <i className="bx bx-calendar-check" aria-hidden="true" />
                      Solicitar atendimento
                    </button>
                    <a
                      href={whatsappDirectLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`${styles.btn} ${styles.btnSecondary}`}
                    >
                      <i className="bx bxl-whatsapp" aria-hidden="true" />
                      Tirar dúvidas antes de agendar
                    </a>
                  </div>
                </article>

                <div className={styles.modalityColumns}>
                  {serviceConfig.modalidadesAtivas.includes('Presencial') && (
                    <article className={styles.modalityCard} data-aos="fade-up">
                      <div>
                        <div className={styles.pillarHeader}>
                          <i className="bx bx-buildings" aria-hidden="true" />
                          Atendimento Presencial
                        </div>
                        <p className={styles.pillarText}>
                          Realizado em consultório tranquilo e reservado em Limoeiro-PE:
                          <br />
                          <strong>{PROFESSIONAL_INFO.enderecoPresencial}</strong>
                        </p>
                      </div>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSm}`}
                        onClick={() => {
                          setBookingModality('Presencial');
                          scrollToSection('agendamento');
                        }}
                      >
                        Agendar Presencial
                      </button>
                    </article>
                  )}

                  {serviceConfig.modalidadesAtivas.includes('Online') && (
                    <article className={styles.modalityCard} data-aos="fade-up" data-aos-delay="90">
                      <div>
                        <div className={styles.pillarHeader}>
                          <i className="bx bx-laptop" aria-hidden="true" />
                          Atendimento Online
                        </div>
                        <p className={styles.pillarText}>
                          Sessões por videochamada com privacidade, conforto e flexibilidade para
                          quem prefere ou precisa de atendimento à distância.
                        </p>
                      </div>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSm}`}
                        onClick={() => {
                          setBookingModality('Online');
                          scrollToSection('agendamento');
                        }}
                      >
                        Agendar Online
                      </button>
                    </article>
                  )}
                </div>
              </div>

              {/* Diferencial destacado no briefing */}
              <div className={styles.differentialBanner} data-aos="fade-up">
                <div>
                  <strong style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.3rem' }}>
                    <i className="bx bx-star" style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
                    Diferencial de Atendimento
                  </strong>
                  <p className={styles.pillarText}>
                    <strong>{serviceConfig.diferencial}</strong> — um espaço acolhedor e livre de
                    estigmas para que homens possam falar abertamente sobre emoções, pressões e
                    saúde mental.
                  </p>
                </div>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                  onClick={() => scrollToSection('agendamento')}
                >
                  Solicitar horário
                </button>
              </div>

              {/* Como funciona o atendimento */}
              <div className={styles.processGrid}>
                <div className={styles.processCard} data-aos="fade-up">
                  <span className={styles.processStepNum}>1</span>
                  <h3 style={{ margin: '0 0 0.45rem', fontSize: '1.02rem' }}>
                    Solicitação de horário
                  </h3>
                  <p className={styles.pillarText}>
                    Você escolhe a modalidade, o público e um dos horários disponíveis na agenda
                    (Segunda a Sábado, 08h às 18h).
                  </p>
                </div>
                <div className={styles.processCard} data-aos="fade-up" data-aos-delay="80">
                  <span className={styles.processStepNum}>2</span>
                  <h3 style={{ margin: '0 0 0.45rem', fontSize: '1.02rem' }}>
                    Confirmação manual
                  </h3>
                  <p className={styles.pillarText}>
                    Hugo analisa a solicitação e confirma manualmente com você pelo WhatsApp ou
                    e-mail, alinhando os detalhes da primeira sessão.
                  </p>
                </div>
                <div className={styles.processCard} data-aos="fade-up" data-aos-delay="160">
                  <span className={styles.processStepNum}>3</span>
                  <h3 style={{ margin: '0 0 0.45rem', fontSize: '1.02rem' }}>
                    Início do cuidado
                  </h3>
                  <p className={styles.pillarText}>
                    Sessão de 60 minutos em ambiente ético, sigiloso e acolhedor, presencialmente
                    em Limoeiro ou por videochamada.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* ---------- 5.4 AGENDAMENTO, REMARCAÇÃO E CANCELAMENTO ---------- */}
          <section id="agendamento" className={`${styles.section} ${styles.sectionAlt}`}>
            <div className={styles.container}>
              <div className={styles.sectionHeader} data-aos="fade-up">
                <span className={styles.eyebrow}>
                  <i className="bx bx-calendar" aria-hidden="true" />
                  Agendamento online
                </span>
                <h2 className={styles.sectionTitle}>
                  Solicite seu horário ou gerencie uma solicitação
                </h2>
                <p className={styles.sectionSubtitle}>
                  Atendimento de {PROFESSIONAL_INFO.diasAtendimentoResumo}, das{' '}
                  {PROFESSIONAL_INFO.horariosAtendimentoResumo}. Os horários exibidos refletem a
                  disponibilidade configurada na agenda e dependem de confirmação manual.
                </p>
              </div>

              <div className={styles.bookingWrapper} data-aos="fade-up">
                <div className={styles.tabBar} role="tablist" aria-label="Opções de agendamento">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={bookingTab === 'solicitar'}
                    className={`${styles.tabBtn} ${
                      bookingTab === 'solicitar' ? styles.tabBtnActive : ''
                    }`}
                    onClick={() => setBookingTab('solicitar')}
                  >
                    <i className="bx bx-calendar-plus" aria-hidden="true" />
                    Solicitar horário
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={bookingTab === 'gerenciar'}
                    className={`${styles.tabBtn} ${
                      bookingTab === 'gerenciar' ? styles.tabBtnActive : ''
                    }`}
                    onClick={() => setBookingTab('gerenciar')}
                  >
                    <i className="bx bx-revision" aria-hidden="true" />
                    Acompanhar, Pagar ou Remarcar
                  </button>
                </div>

                {bookingTab === 'solicitar' ? (
                  <div className={styles.bookingGrid}>
                    <form onSubmit={handleBookingSubmit} noValidate>
                      <div className={styles.formGroup}>
                        <span className={styles.label}>1. Modalidade de atendimento</span>
                        <div className={styles.optionPills}>
                          {serviceConfig.modalidadesAtivas.map((mod) => (
                            <button
                              key={mod}
                              type="button"
                              className={`${styles.optionPill} ${
                                bookingModality === mod ? styles.optionPillActive : ''
                              }`}
                              onClick={() => setBookingModality(mod)}
                            >
                              {mod}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className={styles.formGroup}>
                        <span className={styles.label}>2. Público do atendimento</span>
                        <div className={styles.optionPills}>
                          {serviceConfig.publicosAtendidos.map((pub) => (
                            <button
                              key={pub}
                              type="button"
                              className={`${styles.optionPill} ${
                                bookingAudience === pub ? styles.optionPillActive : ''
                              }`}
                              onClick={() => setBookingAudience(pub)}
                            >
                              {pub}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className={styles.formGroup}>
                        <span className={styles.label}>Plano ou pacote desejado</span>
                        <div className={styles.optionPills}>
                          {activePackages.map((pkg) => (
                            <button
                              key={pkg.id}
                              type="button"
                              className={`${styles.optionPill} ${
                                selectedPackage?.id === pkg.id ? styles.optionPillActive : ''
                              }`}
                              onClick={() => setSelectedPackageId(pkg.id)}
                            >
                              {pkg.nome} • {formatCurrencyBRL(pkg.valorReais)}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className={styles.formRow}>
                        <div className={styles.formGroup}>
                          <label htmlFor="booking-date" className={styles.label}>
                            3. Data desejada (Seg a Sáb)
                          </label>
                          <input
                            id="booking-date"
                            type="date"
                            min={getTodayISO()}
                            value={bookingDate}
                            onChange={(e) => {
                              setBookingDate(e.target.value);
                              setBookingTime('');
                            }}
                            className={styles.input}
                            required
                          />
                        </div>

                        <div className={styles.formGroup}>
                          <label htmlFor="booking-phone" className={styles.label}>
                            Telefone / WhatsApp *
                          </label>
                          <input
                            id="booking-phone"
                            type="tel"
                            placeholder="(81) 99999-9999"
                            value={bookingPhone}
                            onChange={(e) => setBookingPhone(e.target.value)}
                            className={styles.input}
                            required
                          />
                        </div>
                      </div>

                      <div className={styles.formGroup}>
                        <span className={styles.label}>4. Horários disponíveis para a data</span>
                        {bookingSlotsInfo.isSunday ? (
                          <div className={styles.noticeCard}>
                            <i className="bx bx-info-circle" aria-hidden="true" />
                            <span>
                              Não há atendimentos aos domingos. Selecione uma data entre Segunda e
                              Sábado.
                            </span>
                          </div>
                        ) : bookingSlotsInfo.slots.length === 0 ? (
                          <div className={styles.noticeCard}>
                            <i className="bx bx-calendar-x" aria-hidden="true" />
                            <span>
                              Nenhum horário habilitado para este dia da semana na agenda atual.
                            </span>
                          </div>
                        ) : (
                          <div className={styles.slotGrid}>
                            {bookingSlotsInfo.slots.map((slot) => (
                              <button
                                key={slot.time}
                                type="button"
                                disabled={slot.occupied}
                                className={`${styles.slotBtn} ${
                                  bookingTime === slot.time ? styles.slotBtnSelected : ''
                                }`}
                                onClick={() => setBookingTime(slot.time)}
                                title={
                                  slot.occupied
                                    ? 'Horário já reservado/solicitado'
                                    : `Solicitar ${slot.time}`
                                }
                              >
                                {slot.time}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className={styles.formRow}>
                        <div className={styles.formGroup}>
                          <label htmlFor="booking-name" className={styles.label}>
                            Nome completo *
                          </label>
                          <input
                            id="booking-name"
                            type="text"
                            placeholder="Seu nome completo"
                            value={bookingName}
                            onChange={(e) => setBookingName(e.target.value)}
                            className={styles.input}
                            required
                          />
                        </div>

                        <div className={styles.formGroup}>
                          <label htmlFor="booking-email" className={styles.label}>
                            E-mail *
                          </label>
                          <input
                            id="booking-email"
                            type="email"
                            placeholder="voce@exemplo.com"
                            value={bookingEmail}
                            onChange={(e) => setBookingEmail(e.target.value)}
                            className={styles.input}
                            required
                          />
                        </div>
                      </div>

                      <div className={styles.formGroup}>
                        <label htmlFor="booking-note" className={styles.label}>
                          Preferência de contato ou dúvida prática (opcional)
                        </label>
                        <input
                          id="booking-note"
                          type="text"
                          placeholder="Ex.: Prefiro confirmação por WhatsApp. Não informe dados clínicos aqui."
                          value={bookingNote}
                          onChange={(e) => setBookingNote(e.target.value)}
                          className={styles.input}
                        />
                      </div>

                      <div className={styles.formGroup}>
                        <label className={styles.checkboxLabel}>
                          <input
                            type="checkbox"
                            checked={bookingLgpd}
                            onChange={(e) => setBookingLgpd(e.target.checked)}
                          />
                          <span>
                            Concordo com o uso dos meus dados de contato exclusivamente para
                            organização e confirmação desta solicitação de consulta (LGPD).
                          </span>
                        </label>
                      </div>

                      <button
                        type="submit"
                        disabled={bookingSubmitting}
                        className={`${styles.btn} ${styles.btnPrimary}`}
                      >
                        <i className="bx bx-send" aria-hidden="true" />
                        {bookingSubmitting ? 'Registrando...' : 'Solicitar horário'}
                      </button>
                    </form>

                    <div>
                      <div className={styles.summaryBox}>
                        <h3 style={{ margin: 0, fontSize: '1.08rem' }}>Resumo da Solicitação</h3>
                        <div className={styles.summaryRow}>
                          <span>Serviço</span>
                          <strong>{serviceConfig.nome}</strong>
                        </div>
                        <div className={styles.summaryRow}>
                          <span>Plano</span>
                          <strong>{selectedPackage?.nome || 'Sessão individual'}</strong>
                        </div>
                        <div className={styles.summaryRow}>
                          <span>Modalidade</span>
                          <strong>{bookingModality}</strong>
                        </div>
                        <div className={styles.summaryRow}>
                          <span>Público</span>
                          <strong>{bookingAudience}</strong>
                        </div>
                        <div className={styles.summaryRow}>
                          <span>Data e horário</span>
                          <strong>
                            {formatDateBR(bookingDate)} • {bookingTime || 'A selecionar'}
                          </strong>
                        </div>
                        <div className={styles.summaryRow}>
                          <span>Duração e valor</span>
                          <strong>
                            {serviceConfig.duracaoMinutos} min •{' '}
                            {formatCurrencyBRL(
                              selectedPackage ? selectedPackage.valorReais : serviceConfig.valorReais
                            )}
                          </strong>
                        </div>

                        <div className={styles.noticeCard}>
                          <i className="bx bx-check-shield" aria-hidden="true" />
                          <span>
                            <strong>Importante:</strong> esta solicitação não confirma a sessão
                            automaticamente. O horário é validado manualmente por Hugo Nascimento.
                          </span>
                        </div>

                        {lastCreatedRequest && (
                          <div className={styles.protocolBanner}>
                            <strong>Solicitação registrada!</strong>
                            <span>Guarde seu código para remarcar ou cancelar quando precisar:</span>
                            <span className={styles.protocolCode}>
                              {lastCreatedRequest.protocolo}
                            </span>
                            <a
                              href={buildWhatsAppLink(
                                `Olá, Hugo! Acabei de solicitar uma consulta pelo site.\nProtocolo: ${lastCreatedRequest.protocolo}\nPlano: ${
                                  lastCreatedRequest.pacoteNome || 'Sessão individual'
                                }\nModalidade: ${lastCreatedRequest.modalidade}\nData: ${formatDateBR(
                                  lastCreatedRequest.dataISO
                                )} às ${lastCreatedRequest.horario}\nNome: ${lastCreatedRequest.pacienteNome}`
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSm}`}
                            >
                              <i className="bx bxl-whatsapp" aria-hidden="true" />
                              Enviar resumo no WhatsApp
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Aba Remarcar ou Cancelar sem login de paciente */
                  <div className={styles.bookingGrid}>
                    <div>
                      <form onSubmit={handleLookupAppointment}>
                        <div className={styles.formRow}>
                          <div className={styles.formGroup}>
                            <label htmlFor="lookup-code" className={styles.label}>
                              Código de Protocolo *
                            </label>
                            <input
                              id="lookup-code"
                              type="text"
                              placeholder="Ex.: HH-2026-A1B2"
                              value={lookupProtocol}
                              onChange={(e) => setLookupProtocol(e.target.value)}
                              className={styles.input}
                            />
                          </div>
                          <div className={styles.formGroup}>
                            <label htmlFor="lookup-contact" className={styles.label}>
                              E-mail ou Telefone informado *
                            </label>
                            <input
                              id="lookup-contact"
                              type="text"
                              placeholder="E-mail ou dígitos do telefone"
                              value={lookupContact}
                              onChange={(e) => setLookupContact(e.target.value)}
                              className={styles.input}
                            />
                          </div>
                        </div>
                        <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                          <i className="bx bx-search-alt" aria-hidden="true" />
                          Localizar solicitação
                        </button>
                      </form>

                      {foundAppointment && (
                        <div style={{ marginTop: '1.5rem' }} className={styles.summaryBox}>
                          <div className={styles.serviceTopBar} style={{ paddingBottom: '0.7rem' }}>
                            <strong>Protocolo {foundAppointment.protocolo}</strong>
                            <div className={styles.actionRow}>
                              <span
                                className={`${styles.statusBadge} ${
                                  styles[`status_${foundAppointment.status}`]
                                }`}
                              >
                                {foundAppointment.status}
                              </span>
                              <span
                                className={`${styles.statusBadge} ${
                                  foundAppointment.pagamentoStatus === 'pago'
                                    ? styles.status_realizada
                                    : styles.status_pendente
                                }`}
                              >
                                Pagamento: {foundAppointment.pagamentoStatus}
                              </span>
                            </div>
                          </div>
                          <p className={styles.pillarText}>
                            Paciente: <strong>{foundAppointment.pacienteNome}</strong> •{' '}
                            {foundAppointment.pacoteNome || 'Sessão individual'} (
                            {formatCurrencyBRL(foundAppointment.valorReais)})
                            <br />
                            {foundAppointment.modalidade} em{' '}
                            <strong>
                              {formatDateBR(foundAppointment.dataISO)} às {foundAppointment.horario}
                            </strong>
                          </p>

                          {foundAppointment.pagamentoStatus === 'pago' ? (
                            <div className={styles.protocolBanner}>
                              <strong>
                                <i className="bx bx-check-circle" aria-hidden="true" /> Pagamento
                                confirmado!
                              </strong>
                              <span>
                                Sua consulta está garantida para {formatDateBR(foundAppointment.dataISO)} às{' '}
                                {foundAppointment.horario}.
                              </span>
                            </div>
                          ) : foundAppointment.status === 'confirmada' ? (
                            <div className={styles.protocolBanner}>
                              <strong>Horário confirmado! Pagamento liberado</strong>
                              <span>
                                Realize o pagamento de{' '}
                                <strong>{formatCurrencyBRL(foundAppointment.valorReais)}</strong> via{' '}
                                <strong>Pix ou Cartão</strong> com segurança pelo Mercado Pago (parcelamento com juros da operadora).
                              </span>
                              <div className={styles.actionRow}>
                                <button
                                  type="button"
                                  disabled={paymentLoading}
                                  className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                                  onClick={() => void handlePayAppointment()}
                                >
                                  <i className="bx bx-credit-card" aria-hidden="true" />
                                  {paymentLoading
                                    ? 'Abrindo pagamento...'
                                    : 'Pagar agora (Pix ou Cartão)'}
                                </button>
                                <button
                                  type="button"
                                  className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSm}`}
                                  onClick={() => void handleRefreshLookupAppointment()}
                                >
                                  <i className="bx bx-refresh" aria-hidden="true" />
                                  Atualizar status
                                </button>
                              </div>
                            </div>
                          ) : (
                            foundAppointment.status !== 'cancelada' &&
                            foundAppointment.status !== 'realizada' && (
                              <div className={styles.noticeCard}>
                                <i className="bx bx-time-five" aria-hidden="true" />
                                <span>
                                  Aguardando confirmação manual do psicólogo. Assim que o horário for
                                  confirmado, o pagamento via <strong>Pix ou Cartão</strong> será
                                  liberado aqui.
                                </span>
                              </div>
                            )
                          )}

                          {foundAppointment.status !== 'cancelada' &&
                            foundAppointment.status !== 'realizada' && (
                              <>
                                <div className={styles.formGroup}>
                                  <label htmlFor="reschedule-date" className={styles.label}>
                                    Nova data para remarcação
                                  </label>
                                  <input
                                    id="reschedule-date"
                                    type="date"
                                    min={getTodayISO()}
                                    value={rescheduleDate}
                                    onChange={(e) => {
                                      setRescheduleDate(e.target.value);
                                      setRescheduleTime('');
                                    }}
                                    className={styles.input}
                                  />
                                </div>

                                <div className={styles.slotGrid}>
                                  {rescheduleSlotsInfo.slots.map((slot) => (
                                    <button
                                      key={slot.time}
                                      type="button"
                                      disabled={slot.occupied}
                                      className={`${styles.slotBtn} ${
                                        rescheduleTime === slot.time ? styles.slotBtnSelected : ''
                                      }`}
                                      onClick={() => setRescheduleTime(slot.time)}
                                    >
                                      {slot.time}
                                    </button>
                                  ))}
                                </div>

                                <div className={styles.actionRow}>
                                  <button
                                    type="button"
                                    className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                                    onClick={handlePatientReschedule}
                                  >
                                    Confirmar remarcação
                                  </button>
                                  <button
                                    type="button"
                                    className={`${styles.btn} ${styles.btnDangerSoft} ${styles.btnSm}`}
                                    onClick={handlePatientCancel}
                                  >
                                    Cancelar solicitação
                                  </button>
                                </div>
                              </>
                            )}
                        </div>
                      )}
                    </div>

                    <div className={styles.summaryBox}>
                      <h3 style={{ margin: 0, fontSize: '1.05rem' }}>
                        Precisa de apoio direto?
                      </h3>
                      <p className={styles.pillarText}>
                        Caso não esteja com o código de protocolo em mãos ou prefira remarcar
                        diretamente, entre em contato pelo WhatsApp profissional.
                      </p>
                      <a
                        href={buildWhatsAppLink(
                          'Olá, Hugo! Gostaria de remarcar ou cancelar minha consulta.'
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`${styles.btn} ${styles.btnSecondary}`}
                      >
                        <i className="bx bxl-whatsapp" aria-hidden="true" />
                        Remarcar via WhatsApp
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* ---------- 5.5 PERGUNTAS FREQUENTES (FAQ) ---------- */}
          <section id="faq" className={styles.section}>
            <div className={styles.container}>
              <div
                className={`${styles.sectionHeader} ${styles.sectionHeaderCenter}`}
                data-aos="fade-up"
              >
                <span className={styles.eyebrow}>
                  <i className="bx bx-help-circle" aria-hidden="true" />
                  Dúvidas frequentes
                </span>
                <h2 className={styles.sectionTitle}>Informações importantes antes da sessão</h2>
                <p className={styles.sectionSubtitle}>
                  Esclarecimentos práticos sobre funcionamento da terapia, modalidades, valores e
                  privacidade.
                </p>
              </div>

              <div className={styles.faqList} data-aos="fade-up">
                {dynamicFaqItems.map((item, idx) => {
                  const isOpen = openFaqIndex === idx;
                  return (
                    <article key={item.pergunta} className={styles.faqItem}>
                      <button
                        type="button"
                        className={`${styles.faqTrigger} ${
                          isOpen ? styles.faqTriggerOpen : ''
                        }`}
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      >
                        <span>{item.pergunta}</span>
                        <i className="bx bx-chevron-down" aria-hidden="true" />
                      </button>
                      {isOpen && <p className={styles.faqAnswer}>{item.resposta}</p>}
                    </article>
                  );
                })}
              </div>
            </div>
          </section>

          {/* ---------- 5.6 CONTATO ---------- */}
          <section id="contato" className={`${styles.section} ${styles.sectionAlt}`}>
            <div className={styles.container}>
              <div className={styles.sectionHeader} data-aos="fade-up">
                <span className={styles.eyebrow}>
                  <i className="bx bx-message-rounded-dots" aria-hidden="true" />
                  Contato direto
                </span>
                <h2 className={styles.sectionTitle}>Converse diretamente com o psicólogo</h2>
                <p className={styles.sectionSubtitle}>
                  Fique à vontade para tirar dúvidas sobre o atendimento presencial em Limoeiro-PE ou
                  sessões online.
                </p>
              </div>

              <div className={styles.contactGrid}>
                <div className={styles.contactInfoStack} data-aos="fade-up">
                  <div className={styles.contactCard}>
                    <span className={styles.contactCardIcon}>
                      <i className="bx bxl-whatsapp" aria-hidden="true" />
                    </span>
                    <div>
                      <strong>WhatsApp Profissional</strong>
                      <p className={styles.pillarText}>
                        <a
                          href={whatsappDirectLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.contactLink}
                        >
                          {PROFESSIONAL_INFO.whatsappExibicao}
                        </a>
                      </p>
                    </div>
                  </div>

                  <div className={styles.contactCard}>
                    <span className={styles.contactCardIcon}>
                      <i className="bx bx-envelope" aria-hidden="true" />
                    </span>
                    <div>
                      <strong>E-mail Profissional</strong>
                      <p className={styles.pillarText}>
                        <a
                          href={`mailto:${PROFESSIONAL_INFO.emailProfissional}`}
                          className={styles.contactLink}
                        >
                          {PROFESSIONAL_INFO.emailProfissional}
                        </a>
                      </p>
                    </div>
                  </div>

                  <div className={styles.contactCard}>
                    <span className={styles.contactCardIcon}>
                      <i className="bx bx-map" aria-hidden="true" />
                    </span>
                    <div>
                      <strong>Consultório Presencial</strong>
                      <p className={styles.pillarText}>{PROFESSIONAL_INFO.enderecoPresencial}</p>
                    </div>
                  </div>

                  <div className={styles.contactCard}>
                    <span className={styles.contactCardIcon}>
                      <i className="bx bxl-instagram" aria-hidden="true" />
                    </span>
                    <div>
                      <strong>Instagram Profissional</strong>
                      <p className={styles.pillarText}>
                        <a
                          href={PROFESSIONAL_INFO.instagramUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.contactLink}
                        >
                          {PROFESSIONAL_INFO.instagramHandle}
                        </a>
                      </p>
                    </div>
                  </div>
                </div>

                <form
                  className={styles.contactFormCard}
                  onSubmit={handleContactSubmit}
                  noValidate
                  data-aos="fade-up"
                  data-aos-delay="100"
                >
                  <div className={styles.formRow}>
                    <div className={styles.formGroup}>
                      <label htmlFor="contact-name" className={styles.label}>
                        Nome *
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        placeholder="Como prefere ser chamado(a)"
                        value={contactForm.nome}
                        onChange={(e) =>
                          setContactForm((prev) => ({ ...prev, nome: e.target.value }))
                        }
                        className={styles.input}
                        required
                      />
                    </div>
                    <div className={styles.formGroup}>
                      <label htmlFor="contact-email" className={styles.label}>
                        E-mail *
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        placeholder="seu@email.com"
                        value={contactForm.email}
                        onChange={(e) =>
                          setContactForm((prev) => ({ ...prev, email: e.target.value }))
                        }
                        className={styles.input}
                        required
                      />
                    </div>
                  </div>

                  <div className={styles.formRow}>
                    <div className={styles.formGroup}>
                      <label htmlFor="contact-phone" className={styles.label}>
                        Telefone / WhatsApp
                      </label>
                      <input
                        id="contact-phone"
                        type="tel"
                        placeholder="(81) 99999-9999"
                        value={contactForm.telefone}
                        onChange={(e) =>
                          setContactForm((prev) => ({ ...prev, telefone: e.target.value }))
                        }
                        className={styles.input}
                      />
                    </div>
                    <div className={styles.formGroup}>
                      <label htmlFor="contact-subject" className={styles.label}>
                        Assunto
                      </label>
                      <select
                        id="contact-subject"
                        value={contactForm.assunto}
                        onChange={(e) =>
                          setContactForm((prev) => ({ ...prev, assunto: e.target.value }))
                        }
                        className={styles.select}
                      >
                        <option value="Informações sobre Psicoterapia">
                          Informações sobre Psicoterapia
                        </option>
                        <option value="Dúvida sobre Atendimento Online">
                          Dúvida sobre Atendimento Online
                        </option>
                        <option value="Dúvida sobre Atendimento Presencial">
                          Dúvida sobre Atendimento Presencial
                        </option>
                        <option value="Outro assunto administrativo">
                          Outro assunto administrativo
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className={styles.formGroup}>
                    <label htmlFor="contact-message" className={styles.label}>
                      Mensagem *
                    </label>
                    <textarea
                      id="contact-message"
                      placeholder="Escreva sua dúvida sobre horários, modalidade ou funcionamento. Evite enviar dados clínicos sensíveis."
                      value={contactForm.mensagem}
                      onChange={(e) =>
                        setContactForm((prev) => ({ ...prev, mensagem: e.target.value }))
                      }
                      className={styles.textarea}
                      required
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.checkboxLabel}>
                      <input
                        type="checkbox"
                        checked={contactForm.consentimentoLgpd}
                        onChange={(e) =>
                          setContactForm((prev) => ({
                            ...prev,
                            consentimentoLgpd: e.target.checked,
                          }))
                        }
                      />
                      <span>
                        Concordo com o tratamento dos meus dados apenas para resposta ao contato
                        (LGPD).
                      </span>
                    </label>
                  </div>

                  <div className={styles.actionRow}>
                    <button
                      type="submit"
                      disabled={contactSubmitting}
                      className={`${styles.btn} ${styles.btnPrimary}`}
                    >
                      <i className="bx bx-mail-send" aria-hidden="true" />
                      {contactSubmitting ? 'Enviando...' : 'Enviar mensagem'}
                    </button>
                  </div>

                  {contactFallbackReady && (
                    <div className={styles.noticeCard} style={{ marginTop: '1rem' }}>
                      <i className="bx bx-info-circle" aria-hidden="true" />
                      <div>
                        <p style={{ margin: '0 0 0.65rem' }}>
                          O envio automático por e-mail não pôde ser concluído agora. Envie
                          diretamente sem perder sua mensagem:
                        </p>
                        <div className={styles.actionRow}>
                          <a
                            href={mailtoFallbackHref}
                            className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSm}`}
                          >
                            <i className="bx bx-envelope" aria-hidden="true" />
                            Abrir aplicativo de e-mail
                          </a>
                          <a
                            href={buildWhatsAppLink(
                              `Olá, Hugo! Assunto: ${contactForm.assunto}\nNome: ${contactForm.nome}\nMensagem: ${contactForm.mensagem}`
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSm}`}
                          >
                            <i className="bx bxl-whatsapp" aria-hidden="true" />
                            Enviar pelo WhatsApp
                          </a>
                        </div>
                      </div>
                    </div>
                  )}
                </form>
              </div>
            </div>
          </section>
        </main>
      ) : (
        /* ==================================================================
           PAINEL ADMINISTRATIVO EXCLUSIVO (Q29 - Q32)
           ================================================================== */
        <main id="conteudo-principal" className={styles.adminShell}>
          <div className={styles.container}>
            {!adminUnlocked ? (
              <form className={styles.adminGateCard} onSubmit={handleAdminUnlock}>
                <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.25rem' }}>
                  Acesso Administrativo
                </h2>
                <p className={styles.pillarText} style={{ marginBottom: '1.15rem' }}>
                  Área exclusiva do psicólogo Hugo Nascimento.
                </p>
                <div className={styles.formGroup}>
                  <label htmlFor="admin-access" className={styles.label}>
                    Senha de acesso
                  </label>
                  <input
                    id="admin-access"
                    type="password"
                    value={adminAccessInput}
                    onChange={(e) => setAdminAccessInput(e.target.value)}
                    placeholder="Digite sua senha"
                    className={styles.input}
                  />
                </div>
                <div className={styles.actionRow}>
                  <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                    <i className="bx bx-log-in" aria-hidden="true" /> Acessar painel
                  </button>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSecondary}`}
                    onClick={() => setActiveView('public')}
                  >
                    <i className="bx bx-arrow-back" aria-hidden="true" /> Voltar ao site
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className={styles.adminTopBanner}>
                  <div>
                    <h1 className={styles.sectionTitle} style={{ marginBottom: '0.2rem', fontSize: '1.5rem' }}>
                      Gestão de Consultório — {PROFESSIONAL_INFO.nomeCurto}
                    </h1>
                    <p className={styles.pillarText}>
                      Área exclusiva do psicólogo Hugo Nascimento.
                    </p>
                  </div>

                  <div className={styles.actionRow}>
                    <div ref={adminBellRef} className={styles.adminBellWrap}>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        aria-label={`Notificações não lidas (${unreadNotificationsCount})`}
                        aria-expanded={adminBellOpen}
                        title="Notificações não vistas"
                        onClick={() => setAdminBellOpen((prev) => !prev)}
                      >
                        <i className="bx bx-bell" aria-hidden="true" />
                        {unreadNotificationsCount > 0 && (
                          <span className={styles.adminBadgeDot}>{unreadNotificationsCount}</span>
                        )}
                      </button>

                      {adminBellOpen && (
                        <div
                          className={styles.adminBellDropdown}
                          role="dialog"
                          aria-label="Notificações não vistas"
                        >
                          <div className={styles.adminBellHeader}>
                            <strong>Não vistas ({unreadNotificationsCount})</strong>
                            {unreadNotificationsCount > 0 && (
                              <button
                                type="button"
                                className={styles.footerTextBtn}
                                onClick={() => void handleMarkNotificationsRead()}
                              >
                                Marcar todas como lidas
                              </button>
                            )}
                          </div>

                          {unreadNotifications.length === 0 ? (
                            <p className={styles.pillarText} style={{ margin: '0.25rem 0' }}>
                              Nenhuma notificação não vista no momento.
                            </p>
                          ) : (
                            <div className={styles.adminBellList}>
                              {unreadNotifications.map((notif) => (
                                <div key={notif.id} className={styles.adminBellItem}>
                                  <span className={styles.adminBellItemTitle}>{notif.titulo}</span>
                                  <p className={styles.adminBellItemDesc}>{notif.descricao}</p>
                                </div>
                              ))}
                            </div>
                          )}

                          <div className={styles.adminBellFooter}>
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSm}`}
                              onClick={() => {
                                setAdminTab('notificacoes');
                                setAdminBellOpen(false);
                              }}
                            >
                              Ver todas as notificações
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnGhost} ${styles.btnSm}`}
                      onClick={() => void handleAdminLock()}
                    >
                      <i className="bx bx-lock" aria-hidden="true" /> Bloquear painel
                    </button>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSm}`}
                      onClick={() => setActiveView('public')}
                    >
                      <i className="bx bx-arrow-back" aria-hidden="true" /> Voltar ao site
                    </button>
                  </div>
                </div>

                <div className={styles.adminLayout}>
                <aside className={styles.adminSidebar} aria-label="Menu administrativo">
                  {(
                    [
                      ['dashboard', 'bx-home-smile', 'Dashboard'],
                      ['agenda', 'bx-calendar-event', 'Agenda e Histórico'],
                      ['pacientes', 'bx-group', 'Pacientes'],
                      ['financeiro', 'bx-wallet', 'Financeiro'],
                      ['horarios', 'bx-time', 'Horários'],
                      ['servicos', 'bx-slider-alt', 'Serviços'],
                      [
                        'notificacoes',
                        'bx-bell',
                        `Notificações (${unreadNotificationsCount})`,
                      ],
                      ['relatorios', 'bx-bar-chart-alt-2', 'Relatórios'],
                    ] as Array<[AdminTab, string, string]>
                  ).map(([tabKey, icon, label]) => (
                    <button
                      key={tabKey}
                      type="button"
                      className={`${styles.adminNavItem} ${
                        adminTab === tabKey ? styles.adminNavItemActive : ''
                      }`}
                      onClick={() => setAdminTab(tabKey)}
                    >
                      <i className={`bx ${icon}`} aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  ))}
                </aside>

                <section className={styles.adminContentCard}>
                  {/* 1. DASHBOARD */}
                  {adminTab === 'dashboard' && (
                    <div>
                      <h2 style={{ marginTop: 0 }}>Resumo dos Atendimentos</h2>
                      <div className={styles.kpiGrid}>
                        <div className={styles.kpiCard}>
                          <span className={styles.kpiLabel}>Solicitações pendentes</span>
                          <span className={styles.kpiValue}>{adminMetrics.pendentes}</span>
                        </div>
                        <div className={styles.kpiCard}>
                          <span className={styles.kpiLabel}>Confirmadas</span>
                          <span className={styles.kpiValue}>{adminMetrics.confirmadas}</span>
                        </div>
                        <div className={styles.kpiCard}>
                          <span className={styles.kpiLabel}>Realizadas / Canceladas</span>
                          <span className={styles.kpiValue}>
                            {adminMetrics.realizadas} / {adminMetrics.canceladas}
                          </span>
                        </div>
                        <div className={styles.kpiCard}>
                          <span className={styles.kpiLabel}>Receita registrada (paga)</span>
                          <span className={styles.kpiValue}>
                            {formatCurrencyBRL(adminMetrics.receitaPaga)}
                          </span>
                        </div>
                      </div>

                      <div className={styles.noticeCard}>
                        <i className="bx bx-calendar-star" aria-hidden="true" />
                        <span>
                          Novas solicitações feitas na página pública aparecem automaticamente na
                          aba <strong>Agenda e Histórico</strong>, prontas para confirmação manual e
                          envio direto ao <strong>Google Agenda</strong>.
                        </span>
                      </div>
                    </div>
                  )}

                  {/* 2. AGENDA E HISTÓRICO + GOOGLE CALENDAR */}
                  {adminTab === 'agenda' && (
                    <div>
                      <div
                        className={styles.serviceTopBar}
                        style={{ marginBottom: '1rem', paddingBottom: '0.85rem' }}
                      >
                        <h2 style={{ margin: 0 }}>Agenda e Histórico</h2>
                        <div className={styles.optionPills}>
                          {(
                            ['todas', 'pendente', 'confirmada', 'realizada', 'remarcada', 'cancelada'] as const
                          ).map((status) => (
                            <button
                              key={status}
                              type="button"
                              className={`${styles.optionPill} ${
                                agendaFilter === status ? styles.optionPillActive : ''
                              }`}
                              onClick={() => setAgendaFilter(status)}
                            >
                              {status}
                            </button>
                          ))}
                        </div>
                      </div>

                      {filteredAppointments.length === 0 ? (
                        <p className={styles.pillarText}>
                          Nenhuma solicitação neste filtro. As solicitações enviadas pelos
                          pacientes no formulário público aparecem aqui.
                        </p>
                      ) : (
                        <div className={styles.tableScroll}>
                          <table className={styles.table}>
                            <thead>
                              <tr>
                                <th>Protocolo / Paciente</th>
                                <th>Data e Hora</th>
                                <th>Modalidade</th>
                                <th>Status</th>
                                <th>Ações e Google Agenda</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredAppointments.map((appt) => (
                                <tr key={appt.id}>
                                  <td>
                                    <strong>{appt.pacienteNome}</strong>
                                    <br />
                                    <small>{appt.protocolo}</small> • <small>{appt.publico}</small>
                                    <br />
                                    <small>{appt.pacienteTelefone}</small>
                                  </td>
                                  <td>
                                    {formatDateBR(appt.dataISO)}
                                    <br />
                                    <strong>{appt.horario}</strong>
                                  </td>
                                  <td>
                                    {appt.modalidade}
                                    {appt.pacoteNome && (
                                      <>
                                        <br />
                                        <small>{appt.pacoteNome}</small>
                                      </>
                                    )}
                                  </td>
                                  <td>
                                    <span
                                      className={`${styles.statusBadge} ${
                                        styles[`status_${appt.status}`]
                                      }`}
                                    >
                                      {appt.status}
                                    </span>
                                  </td>
                                  <td>
                                    <div className={styles.actionRow}>
                                      {appt.status !== 'confirmada' && appt.status !== 'realizada' && (
                                        <button
                                          type="button"
                                          className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                                          onClick={() =>
                                            updateAppointmentStatus(appt.id, 'confirmada')
                                          }
                                        >
                                          Confirmar
                                        </button>
                                      )}
                                      {appt.status === 'confirmada' && (
                                        <button
                                          type="button"
                                          className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSm}`}
                                          onClick={() =>
                                            updateAppointmentStatus(appt.id, 'realizada')
                                          }
                                        >
                                          Realizada
                                        </button>
                                      )}
                                      {appt.status !== 'cancelada' && (
                                        <button
                                          type="button"
                                          className={`${styles.btn} ${styles.btnDangerSoft} ${styles.btnSm}`}
                                          onClick={() =>
                                            updateAppointmentStatus(appt.id, 'cancelada')
                                          }
                                        >
                                          Cancelar
                                        </button>
                                      )}
                                      <a
                                        href={buildGoogleCalendarUrl(
                                          appt,
                                          serviceConfig.duracaoMinutos
                                        )}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={`${styles.btn} ${styles.btnGhost} ${styles.btnSm}`}
                                      >
                                        <i className="bx bxl-google" aria-hidden="true" /> Agenda
                                      </a>
                                      <button
                                        type="button"
                                        className={`${styles.btn} ${styles.btnGhost} ${styles.btnSm}`}
                                        onClick={() =>
                                          downloadICSFile(appt, serviceConfig.duracaoMinutos)
                                        }
                                      >
                                        .ICS
                                      </button>
                                      {appt.status === 'confirmada' &&
                                        appt.pagamentoStatus !== 'pago' &&
                                        (appt.paymentUrl ? (
                                          <button
                                            type="button"
                                            className={`${styles.btn} ${styles.btnGhost} ${styles.btnSm}`}
                                            onClick={() => {
                                              if (navigator.clipboard && appt.paymentUrl) {
                                                void navigator.clipboard
                                                  .writeText(appt.paymentUrl)
                                                  .then(() =>
                                                    notify('success', 'Link de pagamento copiado!')
                                                  );
                                              }
                                            }}
                                          >
                                            <i className="bx bx-copy" aria-hidden="true" /> Copiar link
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            className={`${styles.btn} ${styles.btnGhost} ${styles.btnSm}`}
                                            onClick={() => void handleGenerateAdminPaymentLink(appt.id)}
                                          >
                                            <i className="bx bx-credit-card" aria-hidden="true" /> Gerar link MP
                                          </button>
                                        ))}
                                      <a
                                        href={buildWhatsAppLink(
                                          `Olá, ${appt.pacienteNome}! Sobre sua solicitação de psicoterapia (${appt.protocolo}) para ${formatDateBR(
                                            appt.dataISO
                                          )} às ${appt.horario} (${appt.modalidade})${
                                            appt.paymentUrl && appt.pagamentoStatus !== 'pago'
                                              ? `\n\nLink para pagamento (Pix ou Cartão): ${appt.paymentUrl}`
                                              : ':'
                                          }`
                                        )}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={`${styles.btn} ${styles.btnGhost} ${styles.btnSm}`}
                                      >
                                        <i className="bx bxl-whatsapp" aria-hidden="true" /> WhatsApp
                                      </a>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3. CADASTRO ADMINISTRATIVO DE PACIENTES (LGPD) */}
                  {adminTab === 'pacientes' && (
                    <div>
                      <h2 style={{ marginTop: 0 }}>Cadastro Administrativo de Pacientes</h2>
                      <p className={styles.pillarText} style={{ marginBottom: '1rem' }}>
                        Apenas informações cadastrais de contato e modalidade (LGPD — sem
                        prontuário clínico neste módulo).
                      </p>

                      <form onSubmit={handleAddAdminPatient} style={{ marginBottom: '1.5rem' }}>
                        <div className={styles.formRow}>
                          <div className={styles.formGroup}>
                            <label htmlFor="pat-name" className={styles.label}>
                              Nome
                            </label>
                            <input
                              id="pat-name"
                              className={styles.input}
                              value={newPatientName}
                              onChange={(e) => setNewPatientName(e.target.value)}
                              placeholder="Nome completo"
                            />
                          </div>
                          <div className={styles.formGroup}>
                            <label htmlFor="pat-phone" className={styles.label}>
                              Telefone
                            </label>
                            <input
                              id="pat-phone"
                              className={styles.input}
                              value={newPatientPhone}
                              onChange={(e) => setNewPatientPhone(e.target.value)}
                              placeholder="(81) 99999-9999"
                            />
                          </div>
                        </div>
                        <div className={styles.formRow}>
                          <div className={styles.formGroup}>
                            <label htmlFor="pat-email" className={styles.label}>
                              E-mail
                            </label>
                            <input
                              id="pat-email"
                              className={styles.input}
                              value={newPatientEmail}
                              onChange={(e) => setNewPatientEmail(e.target.value)}
                              placeholder="email@exemplo.com"
                            />
                          </div>
                          <div className={styles.formRow}>
                            <div className={styles.formGroup}>
                              <label htmlFor="pat-pub" className={styles.label}>
                                Público
                              </label>
                              <select
                                id="pat-pub"
                                className={styles.select}
                                value={newPatientAudience}
                                onChange={(e) =>
                                  setNewPatientAudience(e.target.value as AudienceGroup)
                                }
                              >
                                {serviceConfig.publicosAtendidos.map((g) => (
                                  <option key={g} value={g}>
                                    {g}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className={styles.formGroup}>
                              <label htmlFor="pat-mod" className={styles.label}>
                                Modalidade
                              </label>
                              <select
                                id="pat-mod"
                                className={styles.select}
                                value={newPatientModality}
                                onChange={(e) =>
                                  setNewPatientModality(e.target.value as Modality)
                                }
                              >
                                <option value="Online">Online</option>
                                <option value="Presencial">Presencial</option>
                              </select>
                            </div>
                          </div>
                        </div>
                        <button type="submit" className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}>
                          Cadastrar paciente
                        </button>
                      </form>

                      <div className={styles.formGroup}>
                        <input
                          type="search"
                          className={styles.input}
                          placeholder="Buscar paciente por nome, e-mail ou telefone..."
                          value={patientSearch}
                          onChange={(e) => setPatientSearch(e.target.value)}
                        />
                      </div>

                      {filteredPatients.length === 0 ? (
                        <p className={styles.pillarText}>Nenhum paciente cadastrado ainda.</p>
                      ) : (
                        <div className={styles.tableScroll}>
                          <table className={styles.table}>
                            <thead>
                              <tr>
                                <th>Nome</th>
                                <th>Contato</th>
                                <th>Público / Modalidade</th>
                                <th>Cadastro</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredPatients.map((pat) => (
                                <tr key={pat.id}>
                                  <td>
                                    <strong>{pat.nome}</strong>
                                  </td>
                                  <td>
                                    {pat.telefone}
                                    <br />
                                    <small>{pat.email || '—'}</small>
                                  </td>
                                  <td>
                                    {pat.publico} • {pat.modalidadePreferida}
                                  </td>
                                  <td>{formatDateBR(pat.cadastradoEmISO.split('T')[0])}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 4. CONTROLE FINANCEIRO */}
                  {adminTab === 'financeiro' && (
                    <div>
                      <h2 style={{ marginTop: 0 }}>Controle Financeiro</h2>
                      <div className={styles.kpiGrid}>
                        <div className={styles.kpiCard}>
                          <span className={styles.kpiLabel}>Receita paga</span>
                          <span className={styles.kpiValue}>
                            {formatCurrencyBRL(adminMetrics.receitaPaga)}
                          </span>
                        </div>
                        <div className={styles.kpiCard}>
                          <span className={styles.kpiLabel}>Previsto (Confirmadas + Realizadas)</span>
                          <span className={styles.kpiValue}>
                            {formatCurrencyBRL(adminMetrics.receitaPrevista)}
                          </span>
                        </div>
                      </div>

                      <p className={styles.pillarText} style={{ marginBottom: '1rem' }}>
                        Pagamentos via Mercado Pago (Pix ou Cartão após confirmação) são baixados
                        automaticamente pelo webhook; você também pode alternar manualmente abaixo.
                      </p>

                      {appointments.length > 0 && (
                        <div className={styles.tableScroll}>
                          <table className={styles.table}>
                            <thead>
                              <tr>
                                <th>Paciente</th>
                                <th>Data</th>
                                <th>Valor</th>
                                <th>Pagamento</th>
                                <th>Ação</th>
                              </tr>
                            </thead>
                            <tbody>
                              {appointments.map((appt) => (
                                <tr key={appt.id}>
                                  <td>
                                    <strong>{appt.pacienteNome}</strong>
                                    <br />
                                    <small>{appt.protocolo}</small>
                                    {appt.pacoteNome && (
                                      <>
                                        {' '}
                                        • <small>{appt.pacoteNome}</small>
                                      </>
                                    )}
                                  </td>
                                  <td>{formatDateBR(appt.dataISO)}</td>
                                  <td>{formatCurrencyBRL(appt.valorReais)}</td>
                                  <td>
                                    <span
                                      className={`${styles.statusBadge} ${
                                        appt.pagamentoStatus === 'pago'
                                          ? styles.status_realizada
                                          : styles.status_pendente
                                      }`}
                                    >
                                      {appt.pagamentoStatus}
                                    </span>
                                    {appt.paymentProvider && appt.pagamentoStatus === 'pago' && (
                                      <>
                                        <br />
                                        <small>via {appt.paymentProvider}</small>
                                      </>
                                    )}
                                  </td>
                                  <td>
                                    <div className={styles.actionRow}>
                                      <button
                                        type="button"
                                        className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSm}`}
                                        onClick={() => togglePaymentStatus(appt.id)}
                                      >
                                        Alternar pago/pendente
                                      </button>
                                      {appt.status === 'confirmada' &&
                                        appt.pagamentoStatus !== 'pago' && (
                                          <button
                                            type="button"
                                            className={`${styles.btn} ${styles.btnGhost} ${styles.btnSm}`}
                                            onClick={() => void handleGenerateAdminPaymentLink(appt.id)}
                                          >
                                            {appt.paymentUrl ? 'Atualizar link MP' : 'Gerar link MP'}
                                          </button>
                                        )}
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 5. GERENCIAMENTO DE HORÁRIOS DISPONÍVEIS (VARIÁVEIS) */}
                  {adminTab === 'horarios' && (
                    <div>
                      <h2 style={{ marginTop: 0 }}>Gerenciamento de Horários Variáveis</h2>
                      <p className={styles.pillarText} style={{ marginBottom: '1.2rem' }}>
                        Ative os dias (Segunda a Sábado) e selecione os horários que ficarão
                        disponíveis para solicitação na página pública.
                      </p>

                      <div className={styles.contactInfoStack}>
                        {availability.map((day) => (
                          <div key={day.key} className={styles.summaryBox}>
                            <div className={styles.serviceTopBar} style={{ paddingBottom: '0.6rem' }}>
                              <strong>{day.label}</strong>
                              <button
                                type="button"
                                className={`${styles.btn} ${
                                  day.ativo ? styles.btnPrimary : styles.btnGhost
                                } ${styles.btnSm}`}
                                onClick={() => toggleDayActive(day.key)}
                              >
                                {day.ativo ? 'Dia ativo' : 'Dia pausado'}
                              </button>
                            </div>

                            {day.ativo && (
                              <>
                                <div className={styles.optionPills}>
                                  {Array.from(
                                    new Set([...ALL_POSSIBLE_SLOTS, ...day.horarios])
                                  )
                                    .sort()
                                    .map((slot) => {
                                      const active = day.horarios.includes(slot);
                                      return (
                                        <button
                                          key={slot}
                                          type="button"
                                          className={`${styles.optionPill} ${
                                            active ? styles.optionPillActive : ''
                                          }`}
                                          onClick={() => toggleDaySlot(day.key, slot)}
                                        >
                                          {slot}
                                        </button>
                                      );
                                    })}
                                </div>
                                <div className={styles.actionRow}>
                                  <input
                                    type="text"
                                    placeholder="Horário extra (ex.: 12:30)"
                                    value={customSlotInputs[day.key] || ''}
                                    onChange={(e) =>
                                      setCustomSlotInputs((prev) => ({
                                        ...prev,
                                        [day.key]: e.target.value,
                                      }))
                                    }
                                    className={styles.input}
                                    style={{ maxWidth: '210px' }}
                                  />
                                  <button
                                    type="button"
                                    className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSm}`}
                                    onClick={() => addCustomDaySlot(day.key)}
                                  >
                                    Adicionar horário
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 6. GERENCIAMENTO DE SERVIÇOS */}
                  {adminTab === 'servicos' && (
                    <div>
                      <div
                        className={styles.serviceTopBar}
                        style={{ marginBottom: '1rem', paddingBottom: '0.8rem' }}
                      >
                        <h2 style={{ margin: 0 }}>Gerenciamento do Serviço e Planos</h2>
                        <button
                          type="button"
                          disabled={serviceSaving}
                          className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                          onClick={() => void handleSaveServiceConfig()}
                        >
                          <i className="bx bx-save" aria-hidden="true" />
                          {serviceSaving ? 'Salvando...' : 'Salvar alterações'}
                        </button>
                      </div>
                      <div className={styles.formGroup}>
                        <label htmlFor="srv-name" className={styles.label}>
                          Nome do serviço
                        </label>
                        <input
                          id="srv-name"
                          className={styles.input}
                          value={serviceConfig.nome}
                          onChange={(e) =>
                            setServiceConfig((prev) => ({ ...prev, nome: e.target.value }))
                          }
                        />
                      </div>
                      <div className={styles.formRow}>
                        <div className={styles.formGroup}>
                          <label htmlFor="srv-price" className={styles.label}>
                            Valor da sessão avulsa (R$)
                          </label>
                          <input
                            id="srv-price"
                            type="number"
                            min={0}
                            step="0.01"
                            className={styles.input}
                            value={serviceConfig.valorReais}
                            onChange={(e) => {
                              const nextVal = Math.max(0, Number(e.target.value) || 0);
                              setServiceConfig((prev) => ({
                                ...prev,
                                valorReais: nextVal,
                                pacotes: prev.pacotes.map((pkg) =>
                                  pkg.sessoes === 1 ? { ...pkg, valorReais: nextVal } : pkg
                                ),
                              }));
                            }}
                          />
                        </div>
                        <div className={styles.formGroup}>
                          <label htmlFor="srv-duration" className={styles.label}>
                            Duração (minutos)
                          </label>
                          <input
                            id="srv-duration"
                            type="number"
                            min={15}
                            className={styles.input}
                            value={serviceConfig.duracaoMinutos}
                            onChange={(e) =>
                              setServiceConfig((prev) => ({
                                ...prev,
                                duracaoMinutos: Number(e.target.value) || 60,
                              }))
                            }
                          />
                        </div>
                      </div>
                      <div className={styles.formGroup}>
                        <label htmlFor="srv-diff" className={styles.label}>
                          Diferencial de atendimento
                        </label>
                        <input
                          id="srv-diff"
                          className={styles.input}
                          value={serviceConfig.diferencial}
                          onChange={(e) =>
                            setServiceConfig((prev) => ({ ...prev, diferencial: e.target.value }))
                          }
                        />
                      </div>
                      <div className={styles.formGroup}>
                        <label htmlFor="srv-desc" className={styles.label}>
                          Descrição exibida no site
                        </label>
                        <textarea
                          id="srv-desc"
                          className={styles.textarea}
                          value={serviceConfig.descricao}
                          onChange={(e) =>
                            setServiceConfig((prev) => ({ ...prev, descricao: e.target.value }))
                          }
                        />
                      </div>

                      <div className={styles.formGroup}>
                        <div className={styles.adminPackageHeader} style={{ marginBottom: '0.5rem' }}>
                          <span className={styles.label}>Planos e pacotes de consultas</span>
                          <div className={styles.actionRow}>
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSm}`}
                              onClick={() =>
                                setServiceConfig((prev) => ({
                                  ...prev,
                                  pacotes: [
                                    ...prev.pacotes,
                                    {
                                      id: `pkg-${Date.now()}`,
                                      nome: `Novo pacote (${prev.pacotes.length + 1})`,
                                      sessoes: 4,
                                      valorReais: 400,
                                      descricao: 'Pacote personalizado de acompanhamento.',
                                      destaque: false,
                                      ativo: true,
                                    },
                                  ],
                                }))
                              }
                            >
                              <i className="bx bx-plus" aria-hidden="true" />
                              Adicionar pacote
                            </button>
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnGhost} ${styles.btnSm}`}
                              onClick={() =>
                                setServiceConfig((prev) => ({
                                  ...prev,
                                  valorReais: 120,
                                  pacotes: DEFAULT_SERVICE_PACKAGES.map((p) => ({ ...p })),
                                }))
                              }
                            >
                              Restaurar padrão
                            </button>
                          </div>
                        </div>

                        <div className={styles.adminPackageList}>
                          {serviceConfig.pacotes.map((pkg, pkgIdx) => {
                            const perSession = pkg.valorReais / Math.max(1, pkg.sessoes);
                            return (
                              <div key={pkg.id} className={styles.adminPackageCard}>
                                <div className={styles.adminPackageHeader}>
                                  <strong>
                                    Plano {pkgIdx + 1}: {pkg.nome || 'Sem nome'}
                                  </strong>
                                  <div className={styles.actionRow}>
                                    <span className={styles.adminPackageComputed}>
                                      {formatCurrencyBRL(perSession)} / sessão
                                    </span>
                                      <button
                                        type="button"
                                        disabled={serviceConfig.pacotes.length <= 1}
                                        title={
                                          serviceConfig.pacotes.length <= 1
                                            ? 'Mantenha pelo menos 1 plano cadastrado'
                                            : 'Excluir este plano'
                                        }
                                        className={`${styles.btn} ${styles.btnDangerSoft} ${styles.btnSm}`}
                                        onClick={() =>
                                          setServiceConfig((prev) => ({
                                            ...prev,
                                            pacotes: prev.pacotes.filter((p) => p.id !== pkg.id),
                                          }))
                                        }
                                      >
                                        Excluir
                                      </button>
                                  </div>
                                </div>

                                <div className={styles.formRow}>
                                  <div className={styles.formGroup} style={{ marginBottom: 0 }}>
                                    <label htmlFor={`pkg-name-${pkg.id}`} className={styles.label}>
                                      Nome do plano / pacote
                                    </label>
                                    <input
                                      id={`pkg-name-${pkg.id}`}
                                      className={styles.input}
                                      value={pkg.nome}
                                      onChange={(e) =>
                                        setServiceConfig((prev) => ({
                                          ...prev,
                                          pacotes: prev.pacotes.map((p) =>
                                            p.id === pkg.id ? { ...p, nome: e.target.value } : p
                                          ),
                                        }))
                                      }
                                    />
                                  </div>
                                  <div className={styles.formRow}>
                                    <div className={styles.formGroup} style={{ marginBottom: 0 }}>
                                      <label htmlFor={`pkg-sess-${pkg.id}`} className={styles.label}>
                                        Sessões
                                      </label>
                                      <input
                                        id={`pkg-sess-${pkg.id}`}
                                        type="number"
                                        min={1}
                                        className={styles.input}
                                        value={pkg.sessoes}
                                        onChange={(e) => {
                                          const sessoes = Math.max(
                                            1,
                                            Math.round(Number(e.target.value) || 1)
                                          );
                                          setServiceConfig((prev) => ({
                                            ...prev,
                                            pacotes: prev.pacotes.map((p) =>
                                              p.id === pkg.id ? { ...p, sessoes } : p
                                            ),
                                          }));
                                        }}
                                      />
                                    </div>
                                    <div className={styles.formGroup} style={{ marginBottom: 0 }}>
                                      <label htmlFor={`pkg-val-${pkg.id}`} className={styles.label}>
                                        Valor total (R$)
                                      </label>
                                      <input
                                        id={`pkg-val-${pkg.id}`}
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        className={styles.input}
                                        value={pkg.valorReais}
                                        onChange={(e) => {
                                          const valorReais = Math.max(
                                            0,
                                            Number(e.target.value) || 0
                                          );
                                          setServiceConfig((prev) => ({
                                            ...prev,
                                            valorReais:
                                              pkg.sessoes === 1 ? valorReais : prev.valorReais,
                                            pacotes: prev.pacotes.map((p) =>
                                              p.id === pkg.id ? { ...p, valorReais } : p
                                            ),
                                          }));
                                        }}
                                      />
                                    </div>
                                  </div>
                                </div>

                                <div className={styles.formGroup} style={{ marginBottom: 0 }}>
                                  <label htmlFor={`pkg-desc-${pkg.id}`} className={styles.label}>
                                    Descrição curta
                                  </label>
                                  <input
                                    id={`pkg-desc-${pkg.id}`}
                                    className={styles.input}
                                    value={pkg.descricao}
                                    onChange={(e) =>
                                      setServiceConfig((prev) => ({
                                        ...prev,
                                        pacotes: prev.pacotes.map((p) =>
                                          p.id === pkg.id ? { ...p, descricao: e.target.value } : p
                                        ),
                                      }))
                                    }
                                  />
                                </div>

                                <div className={styles.actionRow}>
                                  <label className={styles.checkboxLabel}>
                                    <input
                                      type="checkbox"
                                      checked={pkg.ativo}
                                      onChange={(e) =>
                                        setServiceConfig((prev) => ({
                                          ...prev,
                                          pacotes: prev.pacotes.map((p) =>
                                            p.id === pkg.id
                                              ? { ...p, ativo: e.target.checked }
                                              : p
                                          ),
                                        }))
                                      }
                                    />
                                    <span>Exibir este plano no site</span>
                                  </label>
                                  <label className={styles.checkboxLabel}>
                                    <input
                                      type="checkbox"
                                      checked={pkg.destaque}
                                      onChange={(e) =>
                                        setServiceConfig((prev) => ({
                                          ...prev,
                                          pacotes: prev.pacotes.map((p) =>
                                            p.id === pkg.id
                                              ? { ...p, destaque: e.target.checked }
                                              : p
                                          ),
                                        }))
                                      }
                                    />
                                    <span>Destacar como recomendado</span>
                                  </label>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className={styles.formGroup}>
                        <span className={styles.label}>Modalidades ativas</span>
                        <div className={styles.optionPills}>
                          {(['Presencial', 'Online'] as Modality[]).map((mod) => {
                            const active = serviceConfig.modalidadesAtivas.includes(mod);
                            return (
                              <button
                                key={mod}
                                type="button"
                                className={`${styles.optionPill} ${
                                  active ? styles.optionPillActive : ''
                                }`}
                                onClick={() =>
                                  setServiceConfig((prev) => {
                                    const exists = prev.modalidadesAtivas.includes(mod);
                                    const next = exists
                                      ? prev.modalidadesAtivas.filter((m) => m !== mod)
                                      : [...prev.modalidadesAtivas, mod];
                                    return {
                                      ...prev,
                                      modalidadesAtivas: next.length > 0 ? next : [mod],
                                    };
                                  })
                                }
                              >
                                {mod}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <label className={styles.checkboxLabel} style={{ marginBottom: '1.1rem' }}>
                        <input
                          type="checkbox"
                          checked={serviceConfig.ativo}
                          onChange={(e) =>
                            setServiceConfig((prev) => ({ ...prev, ativo: e.target.checked }))
                          }
                        />
                        <span>Receber novas solicitações de agendamento pelo site</span>
                      </label>
                      <button
                        type="button"
                        disabled={serviceSaving}
                        className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                        onClick={() => void handleSaveServiceConfig()}
                      >
                        <i className="bx bx-save" aria-hidden="true" />
                        {serviceSaving ? 'Salvando...' : 'Salvar alterações do serviço'}
                      </button>
                    </div>
                  )}

                  {/* 7. NOTIFICAÇÕES */}
                  {adminTab === 'notificacoes' && (
                    <div>
                      <div
                        className={styles.serviceTopBar}
                        style={{ marginBottom: '1rem', paddingBottom: '0.8rem' }}
                      >
                        <h2 style={{ margin: 0 }}>Notificações</h2>
                        {notifications.length > 0 && (
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSm}`}
                            onClick={() => void handleMarkNotificationsRead()}
                          >
                            Marcar todas como lidas
                          </button>
                        )}
                      </div>
                      {notifications.length === 0 ? (
                        <p className={styles.pillarText}>Nenhuma notificação registrada.</p>
                      ) : (
                        <div className={styles.contactInfoStack}>
                          {notifications.map((notif) => (
                            <div key={notif.id} className={styles.summaryBox}>
                              <div className={styles.serviceTopBar} style={{ paddingBottom: '0.4rem' }}>
                                <strong>{notif.titulo}</strong>
                                <span
                                  className={`${styles.statusBadge} ${
                                    notif.lida ? styles.status_realizada : styles.status_pendente
                                  }`}
                                >
                                  {notif.lida ? 'Lida' : 'Nova'}
                                </span>
                              </div>
                              <p className={styles.pillarText}>{notif.descricao}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 8. RELATÓRIOS */}
                  {adminTab === 'relatorios' && (
                    <div>
                      <h2 style={{ marginTop: 0 }}>Relatórios Operacionais</h2>
                      <p className={styles.pillarText} style={{ marginBottom: '1rem' }}>
                        Exporte os registros administrativos de agendamentos e pagamentos em formato
                        CSV compatível com Excel e Google Sheets.
                      </p>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnPrimary}`}
                        onClick={exportFinancialCSV}
                      >
                        <i className="bx bx-download" aria-hidden="true" />
                        Exportar Relatório CSV
                      </button>
                    </div>
                  )}
                </section>
              </div>
              </>
            )}
          </div>
        </main>
      )}

      {/* ---------- FOOTER ---------- */}
      <footer className={styles.footer}>
        <div className={styles.container}>
          <div className={styles.footerGrid}>
            <div>
              <strong style={{ fontSize: '1.05rem', display: 'block', marginBottom: '0.35rem' }}>
                {PROFESSIONAL_INFO.nomeCompleto}
              </strong>
              <p className={styles.pillarText}>
                Psicólogo • CRP {PROFESSIONAL_INFO.crp} • {PROFESSIONAL_INFO.abordagem}.
                <br />
                Atendimento presencial em Limoeiro-PE e online.
              </p>
            </div>

            <div>
              <strong style={{ display: 'block', marginBottom: '0.45rem' }}>Atendimento</strong>
              <p className={styles.pillarText}>
                {PROFESSIONAL_INFO.diasAtendimentoResumo}
                <br />
                {PROFESSIONAL_INFO.horariosAtendimentoResumo}
                <br />
                Sessão de {serviceConfig.duracaoMinutos} min ({formatCurrencyBRL(serviceConfig.valorReais)})
              </p>
            </div>

            <div>
              <strong style={{ display: 'block', marginBottom: '0.45rem' }}>Canais</strong>
              <p className={styles.pillarText}>
                WhatsApp: {PROFESSIONAL_INFO.whatsappExibicao}
                <br />
                E-mail: {PROFESSIONAL_INFO.emailProfissional}
                <br />
                Instagram:{' '}
                <a
                  href={PROFESSIONAL_INFO.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.contactLink}
                >
                  {PROFESSIONAL_INFO.instagramHandle}
                </a>
              </p>
            </div>
          </div>

          <div className={styles.footerBottom}>
            <span>
              © {new Date().getFullYear()} {PROFESSIONAL_INFO.nomeCompleto} • CRP{' '}
              {PROFESSIONAL_INFO.crp}
            </span>
            <div className={styles.footerLinks}>
              <button
                type="button"
                className={styles.footerTextBtn}
                onClick={() => setPrivacyModalOpen(true)}
              >
                Privacidade e LGPD
              </button>
              <button
                type="button"
                className={styles.footerTextBtn}
                onClick={() => {
                  setActiveView('admin');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                Painel Administrativo
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* ---------- BOTÃO FLUTUANTE WHATSAPP ---------- */}
      {activeView === 'public' && (
        <a
          href={whatsappDirectLink}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.floatingWhatsapp}
          aria-label="Falar pelo WhatsApp com Hugo Nascimento"
        >
          <i className="bx bxl-whatsapp" style={{ fontSize: '1.35rem' }} aria-hidden="true" />
          <span className={styles.floatingWhatsappLabel}>WhatsApp</span>
        </a>
      )}

      {/* ---------- MODAL POLÍTICA DE PRIVACIDADE E LGPD ---------- */}
      {privacyModalOpen && (
        <div
          className={styles.modalOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="privacy-modal-title"
          onClick={() => setPrivacyModalOpen(false)}
        >
          <div className={styles.modalDialog} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 id="privacy-modal-title" style={{ margin: 0, fontSize: '1.2rem' }}>
                Privacidade, LGPD e Ética Profissional
              </h2>
              <button
                type="button"
                className={styles.iconBtn}
                onClick={() => setPrivacyModalOpen(false)}
                aria-label="Fechar política de privacidade"
              >
                <i className="bx bx-x" aria-hidden="true" />
              </button>
            </div>
            <p className={styles.pillarText} style={{ marginBottom: '0.85rem' }}>
              Em conformidade com a Lei Geral de Proteção de Dados (LGPD — Lei nº 13.709/2018) e o
              Código de Ética Profissional do Psicólogo (CFP), esta plataforma coleta exclusivamente
              informações de contato e logística necessárias para responder dúvidas e gerenciar
              solicitações de agendamento.
            </p>
            <p className={styles.pillarText} style={{ marginBottom: '0.85rem' }}>
              Não são solicitados diagnósticos, prontuários ou informações clínicas sensíveis nos
              formulários públicos do site. Caso haja necessidade de evolução para prontuário
              eletrônico, esse módulo será tratado de forma isolada com autenticação robusta,
              criptografia e controle de acesso restrito.
            </p>
            <p className={styles.pillarText}>
              Contato do responsável: {PROFESSIONAL_INFO.nomeCompleto} (CRP {PROFESSIONAL_INFO.crp})
              — {PROFESSIONAL_INFO.emailProfissional}.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
