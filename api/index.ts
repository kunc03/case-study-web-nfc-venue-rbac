import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleJadeTileRequest } from '../server/app.ts';

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return handleJadeTileRequest(req, res);
}
