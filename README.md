# Plataforma Digital — Hugo Henrique Amâncio Nascimento (CRP 02/34808)

Plataforma profissional e painel administrativo desenvolvida em **React + TypeScript (Single-File Architecture)** com **CSS Modules puro (`App.module.css`)**, **Boxicons**, **AOS**, **Notyf** e **API Serverless (Vercel) + PostgreSQL (Neon / Supabase)**.

---

## 1. Análise do Briefing

### Requisitos Confirmados
- **Profissional:** Hugo Henrique Amâncio Nascimento — Psicólogo (`CRP 02/34808`), formação em Psicologia, 1 ano e 2 meses de atuação, abordagem **Terapia Cognitivo-Comportamental (TCC)**, experiência prévia na área hospitalar e administrativa.
- **Serviço e Público:** Psicoterapia individual (60 minutos, R$ 120,00) para crianças, adolescentes, adultos e idosos, com destaque para experiência voltada ao **público masculino**.
- **Modalidades:** Presencial (`Rua Coronel Manoel de Aquino, 359, Em frente à AABB, Limoeiro - PE`) e Online.
- **Agendamento:** Solicitação online com confirmação manual pelo psicólogo; atendimento de Segunda a Sábado, das 08:00 às 18:00 (horários variáveis); cancelamento e remarcação via código de protocolo na própria plataforma (sem login de paciente).
- **Painel Administrativo Exclusivo:** Protegido por sessão `HttpOnly` assinada (`ADMIN_PASSWORD`), com Dashboard, gerenciamento de agenda e histórico, cadastro administrativo de pacientes (sem prontuário clínico por conformidade LGPD), controle financeiro, relatórios com exportação CSV, gerenciamento de horários variáveis, gestão de serviço, notificações e integração com Google Agenda (template oficial + exportação `.ICS`).
- **Identidade Visual:** Paleta `rgb(34, 40, 49)`, `rgb(49, 54, 63)`, `rgb(118, 171, 174)`, `rgb(238, 238, 238)`, alternância entre tema **Claro** e **Escuro**, **sem uso de cor rosa**, com retrato profissional sem fundo (`/hugo-sem-fundo.png`).

### Requisitos Pendentes / Segunda Etapa
- **Instagram profissional:** Perfil `@` / URL ainda não informado (`VITE_INSTAGRAM_URL` no `.env`).
- **Logotipo definitivo:** Monograma tipográfico `HN` utilizado provisoriamente (`BrandIdentity` em `src/App.tsx`).
- **Pagamentos online:** Integrados via Mercado Pago Checkout Pro (Pix e Cartão após confirmação manual do psicólogo) quando `MP_ACCESS_TOKEN` estiver configurado.
- **Domínio próprio:** Ainda não contratado pelo cliente.

---

## 2. Como Publicar na Web (Netlify ou Vercel + Neon/Supabase Postgres)

1. **Banco PostgreSQL (`Neon` ou `Supabase`):**
   - Crie uma conta gratuita e copie a **Connection String** (`postgresql://...`).
   - As tabelas de [api/schema.sql](file:///d:/Projetos/Portif%C3%B3lio-Hugo/api/schema.sql) são criadas automaticamente na primeira requisição.
2. **Publicando pelo GitHub no Netlify (já configurado em `netlify.toml` + `netlify/functions/api.ts`):**
   - Suba o repositório para o GitHub (o `.gitignore` já protege o `.env` local).
   - No Netlify, conecte o repositório do GitHub (build `npm run build`, publish `dist`, functions `netlify/functions` já definidos no `netlify.toml`).
   - Em **Site configuration -> Environment variables**, adicione:
     - `DATABASE_URL`: string de conexão do Neon/Supabase.
     - `ADMIN_PASSWORD`: senha forte do painel administrativo do psicólogo.
     - `ADMIN_SESSION_SECRET`: texto aleatório longo para assinatura dos cookies.
     - `RESEND_API_KEY`: (opcional) chave para envio automático de e-mails ao `hugohpsicologo@gmail.com`.
     - `NOTIFICATION_TO_EMAIL`: `hugohpsicologo@gmail.com`
     - `MP_ACCESS_TOKEN`: (opcional) Access Token de produção do Mercado Pago para liberar Pix e Cartão após confirmação.
     - `MP_WEBHOOK_SECRET`: (opcional) chave secreta de assinatura do webhook do Mercado Pago.
     - `PUBLIC_SITE_URL`: URL pública do site (ex.: `https://hugopsicologo.netlify.app`).
     - `VITE_INSTAGRAM_URL`: URL do Instagram profissional quando definido.
3. **Alternativa na Vercel:** funciona nativamente com `api/*.ts` e `vercel.json` usando as mesmas variáveis de ambiente.

---

## 3. Como Testar Localmente

```bash
npm.cmd install
copy .env.example .env
# Preencha DATABASE_URL e ADMIN_PASSWORD no .env (opcional: sem DATABASE_URL funciona em pré-visualização local)
npm.cmd run dev
```

Build de produção com checagem estrita de TypeScript (`src` + `api`):

```bash
npm.cmd run build
```
