const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

app.disable('x-powered-by');
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Endpoint rápido para health checks / verificación de vida en Render
app.get('/healthz', (_req, res) => {
  res.status(200).json({ ok: true, uptime: process.uptime() });
});

// Montaje aislado de cada juego (Express Router + Socket.IO Namespace propio)
const games = [
  { id: 'burako', modulePath: './games-server/burako' },
  { id: 'batalla-naval', modulePath: './games-server/batalla-naval' },
  { id: 'truko', modulePath: './games-server/truko' },
  { id: 'chinchon', modulePath: './games-server/chinchon' },
];

for (const game of games) {
  try {
    const register = require(game.modulePath);
    if (typeof register !== 'function') {
      console.error(`✖ Módulo inválido en ${game.modulePath}: se esperaba una función.`);
      continue;
    }

    const router = express.Router();
    router.use(express.json());
    const namespace = io.of(`/${game.id}`);
    register(router, namespace);
    app.use(`/games/${game.id}`, router);
    console.log(`✔ Juego montado: /games/${game.id}/  (namespace Socket.IO: /${game.id})`);
  } catch (err) {
    console.error(`✖ Error cargando ${game.id} (${game.modulePath}):`, err);
  }
}

// Captura de errores globales para evitar silencios durante el deploy
process.on('unhandledRejection', (reason) => {
  console.error('✖ unhandledRejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('✖ uncaughtException:', err);
});

const PORT = Number(process.env.PORT) || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🎮 Hub de Juegos activo en puerto ${PORT}`);
});
