// ==========================================
// WEB WORKER - CÁLCULOS DE FÍSICA DEL JUEGO
// ==========================================
// Este worker ejecuta en un thread separado
// para no bloquear el renderizado del canvas

interface Bullet {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  vx: number;
  vy: number;
  owner: string;
  createdAt: number;
}

interface Player {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hp: number;
  isAlive: boolean;
}

interface GameData {
  bullets: Bullet[];
  players: Player[];
  canvasWidth: number;
  canvasHeight: number;
  deltaTime: number;
  timestamp: number;
}

interface CollisionResult {
  bulletId: string;
  bulletOwner: string;
  targetId: string;
  targetName: string;
}

// ==========================================
// UTILIDADES
// ==========================================

function checkCollision(rect1: any, rect2: any): boolean {
  return rect1.x < rect2.x + rect2.width &&
    rect1.x + rect1.width > rect2.x &&
    rect1.y < rect2.y + rect2.height &&
    rect1.y + rect1.height > rect2.y;
}

function updateBulletPosition(bullet: Bullet, deltaTime: number): Bullet {
  return {
    ...bullet,
    x: bullet.x + bullet.vx,
    y: bullet.y + bullet.vy
  };
}

function isOutOfBounds(bullet: Bullet, canvasWidth: number, canvasHeight: number): boolean {
  const margin = 100;
  return bullet.x < -margin ||
    bullet.x > canvasWidth + margin ||
    bullet.y < -margin ||
    bullet.y > canvasHeight + margin;
}

function isBulletExpired(bullet: Bullet, currentTime: number): boolean {
  return currentTime - bullet.createdAt > 5000; // 5 segundos de vida
}

// ==========================================
// MENSAJE DEL WORKER
// ==========================================

self.addEventListener('message', ({ data }: { data: GameData }) => {
  const gameData = data as GameData;
  
  // Actualizar posiciones de balas
  let updatedBullets: Bullet[] = gameData.bullets
    .map(bullet => updateBulletPosition(bullet, gameData.deltaTime))
    .filter(bullet => 
      !isOutOfBounds(bullet, gameData.canvasWidth, gameData.canvasHeight) &&
      !isBulletExpired(bullet, gameData.timestamp)
    );

  // Detectar colisiones
  const collisions: CollisionResult[] = [];
  const bulletsToRemove = new Set<string>();

  for (const bullet of updatedBullets) {
    for (const player of gameData.players) {
      // No colisionar con el dueño de la bala
      if (bullet.owner === player.id) continue;
      if (!player.isAlive) continue;

      if (checkCollision(bullet, player)) {
        collisions.push({
          bulletId: bullet.id,
          bulletOwner: bullet.owner,
          targetId: player.id,
          targetName: player.id // Se puede mejorar
        });

        bulletsToRemove.add(bullet.id);
        break; // Una bala no puede golpear a múltiples jugadores
      }
    }
  }

  // Remover balas que colisionaron
  updatedBullets = updatedBullets.filter(b => !bulletsToRemove.has(b.id));

  // Enviar resultados al componente
  self.postMessage({
    updatedBullets: updatedBullets,
    collisions: collisions,
    timestamp: gameData.timestamp
  });
});