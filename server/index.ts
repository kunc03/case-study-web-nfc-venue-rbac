import { createServer } from 'node:http';
import { handleJadeTileRequest } from './app.ts';

const PORT = Number(process.env.PORT || 4300);
const HOST = process.env.HOST || '0.0.0.0';

const server = createServer((req, res) => {
  void handleJadeTileRequest(req, res);
});

server.listen(PORT, HOST, () => {
  console.log(`[JadeTile Club Suite Dummy Backend] listening at http://${HOST}:${PORT}`);
});
