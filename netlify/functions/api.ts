import type { VercelRequest, VercelResponse } from '@vercel/node';
import publicStateHandler from '../../api/public-state';
import appointmentsHandler from '../../api/appointments';
import appointmentsManageHandler from '../../api/appointments-manage';
import contactHandler from '../../api/contact';
import adminAuthHandler from '../../api/admin-auth';
import adminDataHandler from '../../api/admin-data';
import paymentsCreateHandler from '../../api/payments-create';
import paymentsWebhookHandler from '../../api/payments-webhook';

type ApiHandler = (req: VercelRequest, res: VercelResponse) => Promise<void> | void;

const ROUTES: Record<string, ApiHandler> = {
  'public-state': publicStateHandler,
  appointments: appointmentsHandler,
  'appointments-manage': appointmentsManageHandler,
  contact: contactHandler,
  'admin-auth': adminAuthHandler,
  'admin-data': adminDataHandler,
  'payments-create': paymentsCreateHandler,
  'payments-webhook': paymentsWebhookHandler,
};

function extractRouteName(pathname: string): string {
  return pathname
    .replace(/^\/\.netlify\/functions\/api\/?/, '')
    .replace(/^\/api\/?/, '')
    .replace(/\/$/, '');
}

export default async function netlifyApiHandler(req: Request): Promise<Response> {
  const urlObj = new URL(req.url);
  const routeName = extractRouteName(urlObj.pathname);
  const targetHandler = ROUTES[routeName];

  if (!targetHandler) {
    return new Response(JSON.stringify({ error: 'API_ROUTE_NOT_FOUND' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  let parsedBody: unknown = {};
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const rawText = await req.text();
    if (rawText) {
      try {
        parsedBody = JSON.parse(rawText);
      } catch {
        parsedBody = {};
      }
    }
  }

  const query: Record<string, string> = {};
  urlObj.searchParams.forEach((value, key) => {
    query[key] = value;
  });

  const headersObj: Record<string, string> = {};
  req.headers.forEach((value, key) => {
    headersObj[key.toLowerCase()] = value;
  });

  const reqAdapter = {
    method: req.method,
    url: req.url,
    headers: headersObj,
    query,
    body: parsedBody,
  } as unknown as VercelRequest;

  let statusCode = 200;
  let responseBody = '';
  const responseHeaders = new Headers();

  const resAdapter = {
    status(code: number) {
      statusCode = code;
      return resAdapter;
    },
    setHeader(name: string, value: string | number | readonly string[]) {
      if (Array.isArray(value)) {
        for (const item of value) {
          responseHeaders.append(name, String(item));
        }
      } else {
        responseHeaders.set(name, String(value));
      }
      return resAdapter;
    },
    json(payload: unknown) {
      if (!responseHeaders.has('Content-Type')) {
        responseHeaders.set('Content-Type', 'application/json; charset=utf-8');
      }
      responseBody = JSON.stringify(payload);
      return resAdapter;
    },
    send(payload: unknown) {
      if (typeof payload === 'object' && payload !== null) {
        return resAdapter.json(payload);
      }
      responseBody = String(payload ?? '');
      return resAdapter;
    },
  } as unknown as VercelResponse;

  await targetHandler(reqAdapter, resAdapter);

  return new Response(responseBody, {
    status: statusCode,
    headers: responseHeaders,
  });
}
