const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const os = require('os');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// CONSTANTES DEL JUEGO
const CANVAS_WIDTH = 1200;
const CANVAS_HEIGHT = 700;
const PLAYER_SIZE = 20;
const BULLET_SPEED = 12;
const BULLET_LIFETIME = 5000; // ms
const DAMAGE_PER_HIT = 20;
const PLAYER_MAX_HP = 200;
const RESPAWN_TIME = 3000; // ms
const FIRE_RATE = 100; // ms entre disparos

// ESTRUCTURA DE DATOS DEL JUEGO
let players = {};
let gameRoom = {
  players: [],
  startTime: Date.now(),
  killLog: [],
  maxPlayers: 8
};

// HELPER: Obtener IP Local
function getLocalIP() {
  const networkInterfaces = os.networkInterfaces();
  for (const name of Object.keys(networkInterfaces)) {
    for (const iface of networkInterfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

// HELPER: Generar posición aleatoria
function getRandomPosition() {
  return {
    x: Math.random() * (CANVAS_WIDTH - PLAYER_SIZE),
    y: Math.random() * (CANVAS_HEIGHT - PLAYER_SIZE)
  };
}

// HELPER: Detectar colisión
function checkCollision(rect1, rect2) {
  return rect1.x < rect2.x + rect2.width &&
    rect1.x + rect1.width > rect2.x &&
    rect1.y < rect2.y + rect2.height &&
    rect1.y + rect1.height > rect2.y;
}

// CONEXIÓN DE JUGADORES
io.on('connection', (socket) => {
  console.log(`[✓] Jugador conectado: ${socket.id}`);

  // Verificar si hay espacio
  if (Object.keys(players).length >= gameRoom.maxPlayers) {
    socket.emit('error', { message: 'La sala está llena' });
    socket.disconnect();
    return;
  }

  // Crear jugador
  const position = getRandomPosition();
  players[socket.id] = {
    id: socket.id,
    x: position.x,
    y: position.y,
    width: PLAYER_SIZE,
    height: PLAYER_SIZE,
    hp: PLAYER_MAX_HP,
    kills: 0,
    deaths: 0,
    lastShotTime: 0,
    angle: 0,
    username: `Player_${Math.random().toString(36).substring(7)}`,
    bullets: [],
    isAlive: true,
    respawnTime: null,
    joinedAt: Date.now()
  };

  // Enviar estado actual al nuevo jugador
  socket.emit('gameState', {
    playerId: socket.id,
    players: players,
    gameState: gameRoom,
    canvasWidth: CANVAS_WIDTH,
    canvasHeight: CANVAS_HEIGHT,
    playerSize: PLAYER_SIZE
  });

  // Notificar a otros del nuevo jugador
  socket.broadcast.emit('playerJoined', {
    player: players[socket.id],
    totalPlayers: Object.keys(players).length
  });

  // Broadcast estado actualizado
  io.emit('playersUpdate', players);

  // MOVIMIENTO
  socket.on('move', (data) => {
    if (players[socket.id]) {
      players[socket.id].x = Math.max(0, Math.min(data.x, CANVAS_WIDTH - PLAYER_SIZE));
      players[socket.id].y = Math.max(0, Math.min(data.y, CANVAS_HEIGHT - PLAYER_SIZE));
      players[socket.id].angle = data.angle || 0;
    }
  });

  // DISPARO
  socket.on('shoot', (data) => {
    const player = players[socket.id];
    if (!player || !player.isAlive) return;

    const now = Date.now();
    if (now - player.lastShotTime < FIRE_RATE) return;

    player.lastShotTime = now;

    // Actualizar ángulo si viene del cliente
    if (data && typeof data.angle === 'number') {
      player.angle = data.angle;
    }

    const bullet = {
      id: `${socket.id}_${now}`,
      x: player.x + PLAYER_SIZE / 2,
      y: player.y + PLAYER_SIZE / 2,
      width: 8,
      height: 8,
      vx: Math.cos(player.angle) * BULLET_SPEED,
      vy: Math.sin(player.angle) * BULLET_SPEED,
      owner: socket.id,
      createdAt: now
    };

    player.bullets.push(bullet);

    // Broadcast del disparo
    io.emit('bulletFired', {
      playerId: socket.id,
      bullet: bullet
    });
  });

  // DEATH/RESPAWN
  socket.on('playerDied', (data) => {
    const player = players[socket.id];
    if (player) {
      player.isAlive = false;
      player.deaths++;
      player.respawnTime = Date.now() + RESPAWN_TIME;
      player.bullets = [];

      // Registrar kill
      if (data.killedBy && players[data.killedBy]) {
        players[data.killedBy].kills++;
        gameRoom.killLog.push({
          killer: players[data.killedBy].username,
          victim: player.username,
          timestamp: Date.now()
        });
      }

      // Respawn automático
      setTimeout(() => {
        if (players[socket.id]) {
          const newPos = getRandomPosition();
          players[socket.id].x = newPos.x;
          players[socket.id].y = newPos.y;
          players[socket.id].hp = PLAYER_MAX_HP;
          players[socket.id].isAlive = true;
          players[socket.id].bullets = [];

          io.emit('playerRespawned', {
            playerId: socket.id,
            player: players[socket.id]
          });
        }
      }, RESPAWN_TIME);

      io.emit('playersUpdate', players);
    }
  });

  // CHAT
  socket.on('chat', (data) => {
    io.emit('chatMessage', {
      username: players[socket.id]?.username || 'Unknown',
      message: data.message,
      timestamp: Date.now()
    });
  });

  // DESCONEXIÓN
  socket.on('disconnect', () => {
    if (players[socket.id]) {
      const username = players[socket.id].username;
      delete players[socket.id];
      
      console.log(`[×] Jugador desconectado: ${socket.id}`);

      io.emit('playerLeft', {
        playerId: socket.id,
        username: username,
        totalPlayers: Object.keys(players).length
      });

      io.emit('playersUpdate', players);
    }
  });

  // ACTUALIZACIÓN DEL GAME LOOP (Servidor)
  socket.on('gameUpdate', (data) => {
    // Procesar datos del cliente
    if (players[socket.id]) {
      players[socket.id].x = data.x;
      players[socket.id].y = data.y;
      players[socket.id].bullets = data.bullets || [];
    }
  });
});

// GAME LOOP DEL SERVIDOR
// GAME LOOP DEL SERVIDOR
setInterval(() => {
  const now = Date.now();

  // Actualizar balas: mover, caducidad, colisiones
  for (const pid in players) {
    const player = players[pid];
    if (!player || !player.bullets || player.bullets.length === 0) continue;

    const remainingBullets = [];

    for (const bullet of player.bullets) {
      // Mover la bala
      bullet.x += bullet.vx;
      bullet.y += bullet.vy;

      // Comprobar vida útil y límites
      if (now - bullet.createdAt > BULLET_LIFETIME) continue;
      if (bullet.x < -100 || bullet.x > CANVAS_WIDTH + 100 || bullet.y < -100 || bullet.y > CANVAS_HEIGHT + 100) continue;

      let hit = false;

      // Verificar colisión contra otros jugadores
      for (const otherId in players) {
        if (otherId === bullet.owner) continue;
        const other = players[otherId];
        if (!other || !other.isAlive) continue;

        if (checkCollision({ x: bullet.x, y: bullet.y, width: bullet.width, height: bullet.height }, other)) {
          // Aplicar daño
          other.hp -= DAMAGE_PER_HIT;
          hit = true;

          // Si muere, actualizar estadísticas y programar respawn
          if (other.hp <= 0) {
            other.isAlive = false;
            other.deaths = (other.deaths || 0) + 1;
            other.respawnTime = now + RESPAWN_TIME;

            if (players[bullet.owner]) {
              players[bullet.owner].kills = (players[bullet.owner].kills || 0) + 1;
            }

            gameRoom.killLog.push({
              killer: players[bullet.owner] ? players[bullet.owner].username : bullet.owner,
              victim: other.username,
              timestamp: now
            });

            io.emit('playerDied', { victimId: other.id, killedBy: bullet.owner });

            // Respawn después de RESPAWN_TIME
            setTimeout(() => {
              if (players[otherId]) {
                const newPos = getRandomPosition();
                players[otherId].x = newPos.x;
                players[otherId].y = newPos.y;
                players[otherId].hp = PLAYER_MAX_HP;
                players[otherId].isAlive = true;
                players[otherId].bullets = [];
                players[otherId].respawnTime = null;

                io.emit('playerRespawned', { playerId: otherId, player: players[otherId] });
                io.emit('playersUpdate', players);
              }
            }, RESPAWN_TIME);
          }

          break; // la bala impactó a un jugador, no sigue
        }
      }

      if (!hit) {
        remainingBullets.push(bullet);
      }
    }

    // Reemplazar lista de balas del propietario
    player.bullets = remainingBullets;
  }

  const gameState = {
    players: players,
    timestamp: now
  };

  io.emit('serverUpdate', gameState);
}, 1000 / 60); // 60 FPS

// RUTAS HTTP
app.get('/status', (req, res) => {
  res.json({
    players: Object.keys(players).length,
    gameState: gameRoom,
    timestamp: Date.now()
  });
});

// INICIAR SERVIDOR
const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0';
const localIP = getLocalIP();

// Manejar error EADDRINUSE reintentando con el siguiente puerto
server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    const nextPort = (parseInt(PORT, 10) || 3000) + 1;
    console.warn(`Puerto ${PORT} en uso, intentando ${nextPort}...`);
    server.listen(nextPort, HOST);
  } else {
    console.error('Error del servidor:', err);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`
╔═══════════════════════════════════════════╗
║        🎮 ARENA SHOOTER SERVIDOR 🎮      ║
╚═══════════════════════════════════════════╝

📍 Direcciones de conexión:
  Local:    http://localhost:${PORT}
  Red LAN:  http://${localIP}:${PORT}

🚀 Servidor iniciado en puerto ${PORT}
⚙️  Máximo de jugadores: ${gameRoom.maxPlayers}

Espera conexiones...
═══════════════════════════════════════════
  `);
});