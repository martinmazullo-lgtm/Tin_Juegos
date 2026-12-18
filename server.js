const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Montaje aislado de cada juego (Express Router + Socket.IO Namespace propio)
const games = [
  { id: 'burako', register: require('./games-server/burako') },
  { id: 'batalla-naval', register: require('./games-server/batalla-naval') },
  { id: 'truko', register: require('./games-server/truko') },
  { id: 'chinchon', register: require('./games-server/chinchon') },
];

for (const game of games) {
  const router = express.Router();
  router.use(express.json());
  const namespace = io.of(`/${game.id}`);
  game.register(router, namespace);
  app.use(`/games/${game.id}`, router);
  console.log(`✔ Juego montado: /games/${game.id}/  (namespace Socket.IO: /${game.id})`);
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🎮 Hub de Juegos activo en http://localhost:${PORT}`);
});
