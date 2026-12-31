import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { generateLiveCommentary, synthesizeCommentarySpeech } from './src/server/commentary.ts';
import { MultiplayerRoomManager } from './src/server/multiplayerRooms.ts';
import { retrieveWimbledonContext } from './src/server/wimbledonRag.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const port = Number(process.env.PORT ?? 3000);
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json({ limit: '128kb' }));

  const rooms = new MultiplayerRoomManager();
  rooms.attach(server);

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      activeRooms: rooms.getActiveRoomCount(),
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: rooms.getPublicRooms() });
  });

  app.get('/api/rag/query', (req, res) => {
    const q = String(req.query.q ?? 'wimbledon grass physics');
    const docs = retrieveWimbledonContext(q, 3);
    res.json({ query: q, results: docs });
  });

  app.post('/api/commentary', async (req, res) => {
    const body = req.body ?? {};
    const eventType = String(body.eventType ?? 'rally_point').slice(0, 64);
    const scoreText = String(body.scoreText ?? 'Love all').slice(0, 64);
    const nearName = String(body.nearName ?? 'Player 1').slice(0, 64);
    const farName = String(body.farName ?? 'AI Opponent').slice(0, 64);
    const setsText = String(body.setsText ?? '0-0').slice(0, 16);
    const gamesText = String(body.gamesText ?? '0-0').slice(0, 16);

    const result = await generateLiveCommentary({
      eventType,
      scoreText,
      nearName,
      farName,
      setsText,
      gamesText,
      rallyLength: Number.isFinite(body.rallyLength) ? Number(body.rallyLength) : undefined,
      shotType: body.shotType ? String(body.shotType).slice(0, 24) : undefined,
      ballSpeedKmh: Number.isFinite(body.ballSpeedKmh) ? Number(body.ballSpeedKmh) : undefined,
      server: body.server ? String(body.server).slice(0, 48) : undefined,
    });

    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
        ragSources: result.ragSources,
      });
      return;
    }

    res.json(result.data);
  });

  app.post('/api/commentary/speak', async (req, res) => {
    const body = req.body ?? {};
    const text = String(body.text ?? '').slice(0, 320);
    const lang: 'en' | 'hi' = body.lang === 'hi' ? 'hi' : 'en';

    const result = await synthesizeCommentarySpeech(text, lang);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.json({
      audioBase64: result.audioBase64,
      mimeType: result.mimeType,
      model: result.model,
    });
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(port, '0.0.0.0', () => {
    console.log(`Wimbledon Championship server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
