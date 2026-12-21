import { existsSync, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, resolve } from 'node:path';
import type { ActorIdentity, VenuePermission, VenueRole } from '../src/types.ts';
import {
  commitZeroSumTableRound,
  evaluateActorPermission,
  exportAuditCsvWithGuard,
  getWorkspaceState,
  processNfcCheckIn,
  StoreHttpError,
} from './store/jadetileStore.ts';

const DIST_DIR = resolve(process.cwd(), 'dist');

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

function sendJson(res: ServerResponse, statusCode: number, data: unknown) {
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

async function readJsonBody<T = Record<string, any>>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {} as T;
  return JSON.parse(raw) as T;
}

function parseActorFromRequest(req: IncomingMessage, url: URL): ActorIdentity {
  const role = (req.headers['x-actor-role'] || url.searchParams.get('role') || 'owner') as VenueRole;
  const userId = String(req.headers['x-actor-user'] || `actor-${role}`);
  const venuesRaw = String(req.headers['x-assigned-venues'] || url.searchParams.get('venues') || 'venue-shibuya');
  return {
    userId,
    role,
    assignedVenueIds: venuesRaw.split(',').map((s) => s.trim()).filter(Boolean),
  };
}

function serveStaticAsset(pathname: string, res: ServerResponse): boolean {
  if (!existsSync(DIST_DIR)) return false;
  const normalized = pathname === '/' ? '/index.html' : pathname;
  const candidate = resolve(join(DIST_DIR, normalized.replace(/^\/+/, '')));
  if (!candidate.startsWith(DIST_DIR)) return false;

  const target = existsSync(candidate) && statSync(candidate).isFile()
    ? candidate
    : join(DIST_DIR, 'index.html');

  if (!existsSync(target)) return false;
  const mime = MIME_MAP[extname(target)] || 'application/octet-stream';
  res.writeHead(200, { 'content-type': mime });
  res.end(readFileSync(target));
  return true;
}

export async function handleJadeTileRequest(req: IncomingMessage, res: ServerResponse) {
  const method = (req.method || 'GET').toUpperCase();
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  const rewrittenPath = url.searchParams.get('__kb_path');
  const pathname = rewrittenPath !== null ? `/api/${rewrittenPath.replace(/^\/+/, '')}` : url.pathname;
  const actor = parseActorFromRequest(req, url);

  try {
    if (method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, {
        status: 'ok',
        service: 'jadetile-club-dummy-backend',
        permissionsCount: 27,
        mode: 'synthetic-in-memory',
        timestamp: new Date().toISOString(),
      });
    }

    if (method === 'GET' && pathname === '/api/venue/workspace') {
      const venueId = url.searchParams.get('venueId') || 'venue-shibuya';
      return sendJson(res, 200, getWorkspaceState(venueId));
    }

    if (method === 'POST' && pathname === '/api/checkin/nfc-tap') {
      const body = await readJsonBody<any>(req);
      return sendJson(res, 200, processNfcCheckIn(actor, {
        venueId: body.venueId || 'venue-shibuya',
        rawUid: String(body.rawUid || ''),
        records: body.records,
      }));
    }

    if (method === 'POST' && pathname === '/api/tables/round') {
      const body = await readJsonBody<any>(req);
      return sendJson(res, 200, commitZeroSumTableRound(actor, {
        venueId: body.venueId || 'venue-shibuya',
        mutationId: body.mutationId,
        tableId: String(body.tableId || 'TBL-01'),
        deltas: body.deltas,
        rotateDealer: Boolean(body.rotateDealer),
      }));
    }

    if (method === 'POST' && pathname === '/api/rbac/check') {
      const body = await readJsonBody<{ permission?: VenuePermission; venueId?: string }>(req);
      const decision = evaluateActorPermission(
        actor,
        body.permission || 'leaderboard.public.read',
        body.venueId || 'venue-shibuya',
      );
      return sendJson(res, 200, { decision });
    }

    if (method === 'GET' && pathname === '/api/audit/export.csv') {
      const venueId = url.searchParams.get('venueId') || 'venue-shibuya';
      const csv = exportAuditCsvWithGuard(actor, venueId);
      res.writeHead(200, {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': 'attachment; filename="jadetile-audit-log.csv"',
      });
      res.end(csv);
      return;
    }

    if (!pathname.startsWith('/api/') && serveStaticAsset(pathname, res)) {
      return;
    }

    return sendJson(res, 404, { error: 'Not Found', path: pathname });
  } catch (err: any) {
    if (err instanceof StoreHttpError) {
      return sendJson(res, err.statusCode, { error: err.code, message: err.message });
    }
    return sendJson(res, 500, { error: 'ERR_INTERNAL', message: err?.message || 'Internal Server Error' });
  }
}
