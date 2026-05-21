import { Component, OnInit, OnDestroy, ViewChild, ElementRef, HostListener, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SocketService, Player, GameState, Bullet } from './socket.service';
import { GameService } from './game.service';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

@Component({
  selector: 'app-game',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
  standalone: true,
  imports: [CommonModule, FormsModule]
})
export class AppComponent implements OnInit, OnDestroy, AfterViewInit {
  @ViewChild('gameCanvas', { static: false }) canvasRef!: ElementRef<HTMLCanvasElement>;

  private ctx!: CanvasRenderingContext2D;
  private destroy$ = new Subject<void>();
  private gameLoopId: any;

  // Estado del juego
  players: { [key: string]: Player } = {};
  currentPlayerId: string = '';
  myPlayer: Player | null = null;
  gameState: GameState = { players: {}, timestamp: 0 };

  // UI
  isConnected: boolean = false;
  errorMessage: string = '';
  showChat: boolean = false;
  chatInput: string = '';
  isHit: boolean = false;

  // Chat
  chatMessages: { username: string; message: string; timestamp: number }[] = [];
  @ViewChild('chatMessagesContainer', { static: false }) chatMessagesContainer!: ElementRef<HTMLDivElement>;

  // Web Worker
  private physicsWorker: Worker | null = null;

  // Stats
  fps: number = 0;
  playerCount: number = 0;

  constructor(
    private socketService: SocketService,
    private gameService: GameService
  ) {}

  ngOnInit(): void {
    this.setupSubscriptions();
  }

  ngAfterViewInit(): void {
    this.setupCanvas();
    this.setupWorker();
    this.startGameLoop();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    if (this.gameLoopId) {
      cancelAnimationFrame(this.gameLoopId);
    }
    if (this.physicsWorker) {
      this.physicsWorker.terminate();
    }
  }

  private setupWorker(): void {
    if (typeof Worker !== 'undefined') {
      try {
        this.physicsWorker = new Worker(new URL('./workers/game.worker', import.meta.url), { type: 'module' });
        this.physicsWorker.onmessage = ({ data }) => {
          this.handleWorkerMessage(data);
        };
        console.log('✓ Web Worker de Física inicializado con éxito');
      } catch (err) {
        console.error('❌ Error al instanciar Web Worker:', err);
      }
    } else {
      console.warn('⚠️ Web Workers no son soportados en este navegador');
    }
  }

  private handleWorkerMessage(data: any): void {
    const { updatedBullets, collisions } = data;

    const bulletsByOwner: { [playerId: string]: Bullet[] } = {};
    for (const bullet of updatedBullets) {
      if (!bulletsByOwner[bullet.owner]) {
        bulletsByOwner[bullet.owner] = [];
      }
      bulletsByOwner[bullet.owner].push(bullet);
    }

    for (const playerId in this.players) {
      if (this.players[playerId]) {
        this.players[playerId].bullets = bulletsByOwner[playerId] || [];
      }
    }

    if (collisions && collisions.length > 0) {
      for (const collision of collisions) {
        if (collision.targetId === this.currentPlayerId && this.myPlayer && this.myPlayer.isAlive) {
          this.triggerHitEffect();
          this.myPlayer.hp = Math.max(0, this.myPlayer.hp - 25);
          if (this.myPlayer.hp <= 0) {
            this.myPlayer.isAlive = false;
            this.socketService.playerDied(collision.bulletOwner);
          }
        }
      }
    }
  }

  private triggerHitEffect(): void {
    this.isHit = true;
    setTimeout(() => {
      this.isHit = false;
    }, 150);
  }

  // ==========================================
  // SETUP Y INICIALIZACIÓN
  // ==========================================

  private setupSubscriptions(): void {
    this.socketService.connected$
      .pipe(takeUntil(this.destroy$))
      .subscribe(connected => {
        this.isConnected = connected;
        if (!connected) {
          setTimeout(() => this.socketService.reconnect(), 3000);
        }
      });

    this.socketService.error$
      .pipe(takeUntil(this.destroy$))
      .subscribe(error => this.errorMessage = error);

    this.socketService.players$
      .pipe(takeUntil(this.destroy$))
      .subscribe(players => {
        this.players = players;
        this.currentPlayerId = this.socketService.getPlayerId();
        this.myPlayer = players[this.currentPlayerId] || null;
        this.playerCount = Object.keys(players).length;
      });

    this.socketService.gameState$
      .pipe(takeUntil(this.destroy$))
      .subscribe(state => this.gameState = state);

    this.socketService.chatMessages$
      .pipe(takeUntil(this.destroy$))
      .subscribe(messages => {
        this.chatMessages = messages;
        this.scrollToBottom();
      });
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      if (this.chatMessagesContainer) {
        const element = this.chatMessagesContainer.nativeElement;
        element.scrollTop = element.scrollHeight;
      }
    }, 50);
  }

  private setupCanvas(): void {
    if (!this.canvasRef) return;

    const canvas = this.canvasRef.nativeElement;
    this.ctx = canvas.getContext('2d')!;

    if (!this.ctx) {
      console.error('No se pudo obtener contexto 2D del canvas');
      return;
    }

    canvas.width = this.gameService.CANVAS_WIDTH;
    canvas.height = this.gameService.CANVAS_HEIGHT;
  }

  // ==========================================
  // GAME LOOP
  // ==========================================

  private startGameLoop(): void {
    let lastTime = performance.now();
    let frameCount = 0;
    let lastFpsUpdate = lastTime;

    const gameLoop = (currentTime: number) => {
      frameCount++;
      const deltaTime = currentTime - lastTime;
      lastTime = currentTime;

      if (currentTime - lastFpsUpdate >= 1000) {
        this.fps = frameCount;
        frameCount = 0;
        lastFpsUpdate = currentTime;
      }

      this.update(deltaTime);
      this.render();

      this.gameLoopId = requestAnimationFrame(gameLoop);
    };

    this.gameLoopId = requestAnimationFrame(gameLoop);
  }

  private update(deltaTime: number): void {
    if (!this.myPlayer || !this.isConnected || !this.myPlayer.isAlive) return;

    const movement = this.gameService.getMovementInput();
    let newX = this.myPlayer.x + movement.dx;
    let newY = this.myPlayer.y + movement.dy;

    const clamped = this.gameService.clampPosition(newX, newY);
    newX = clamped.x;
    newY = clamped.y;

    if (this.canvasRef) {
      const angle = this.gameService.getPlayerAngle(
        newX,
        newY,
        this.canvasRef.nativeElement.getBoundingClientRect()
      );
      this.myPlayer.angle = angle;
    }

    this.socketService.sendMove(newX, newY, this.myPlayer.angle);

    if (this.physicsWorker) {
      const bulletsList: Bullet[] = [];
      const playersList: Player[] = [];

      for (const id in this.players) {
        const player = this.players[id];
        playersList.push(player);
        if (player.bullets) {
          bulletsList.push(...player.bullets);
        }
      }

      this.physicsWorker.postMessage({
        bullets: bulletsList,
        players: playersList,
        canvasWidth: this.gameService.CANVAS_WIDTH,
        canvasHeight: this.gameService.CANVAS_HEIGHT,
        deltaTime: deltaTime,
        timestamp: Date.now()
      });
    }
  }

  private render(): void {
    if (!this.ctx) return;

    // Limpiar canvas con degradado
    const gradient = this.ctx.createLinearGradient(0, 0, 0, this.gameService.CANVAS_HEIGHT);
    gradient.addColorStop(0, '#0a0a0a');
    gradient.addColorStop(1, '#1a1a1a');
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(0, 0, this.gameService.CANVAS_WIDTH, this.gameService.CANVAS_HEIGHT);

    this.drawGrid();
    this.drawPlayers();
    this.drawUI();
  }

  private drawGrid(): void {
    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    this.ctx.lineWidth = 1;

    for (let i = 0; i <= this.gameService.CANVAS_WIDTH; i += this.gameService.GRID_SIZE) {
      this.ctx.beginPath();
      this.ctx.moveTo(i, 0);
      this.ctx.lineTo(i, this.gameService.CANVAS_HEIGHT);
      this.ctx.stroke();
    }

    for (let i = 0; i <= this.gameService.CANVAS_HEIGHT; i += this.gameService.GRID_SIZE) {
      this.ctx.beginPath();
      this.ctx.moveTo(0, i);
      this.ctx.lineTo(this.gameService.CANVAS_WIDTH, i);
      this.ctx.stroke();
    }
  }

  private drawPlayers(): void {
    for (const id in this.players) {
      const player = this.players[id];
      this.drawPlayer(player, id === this.currentPlayerId);

      if (player.bullets) {
        for (const bullet of player.bullets) {
          this.drawBullet(bullet);
        }
      }
    }
  }

  private drawPlayer(player: Player, isSelf: boolean): void {
    const isAlive = player.isAlive;
    const centerX = player.x + player.width / 2;
    const centerY = player.y + player.height / 2;

    this.ctx.save();

    if (isAlive) {
      // 1. Efecto Aura / Escudo de energía pulsante
      const pulseFactor = 1 + 0.1 * Math.sin(Date.now() / 150);
      const shieldRadius = (player.width / 2) * 1.65 * pulseFactor;
      
      const shieldGrad = this.ctx.createRadialGradient(
        centerX, centerY, player.width / 2,
        centerX, centerY, shieldRadius
      );
      
      if (isSelf) {
        shieldGrad.addColorStop(0, 'rgba(0, 243, 255, 0.15)');
        shieldGrad.addColorStop(0.7, 'rgba(0, 243, 255, 0.05)');
        shieldGrad.addColorStop(1, 'rgba(0, 243, 255, 0)');
      } else {
        shieldGrad.addColorStop(0, 'rgba(255, 0, 127, 0.15)');
        shieldGrad.addColorStop(0.7, 'rgba(255, 0, 127, 0.05)');
        shieldGrad.addColorStop(1, 'rgba(255, 0, 127, 0)');
      }
      
      this.ctx.fillStyle = shieldGrad;
      this.ctx.beginPath();
      this.ctx.arc(centerX, centerY, shieldRadius, 0, Math.PI * 2);
      this.ctx.fill();

      // 2. Glow para el cuerpo
      this.ctx.shadowColor = isSelf ? '#00f3ff' : '#ff007f';
      this.ctx.shadowBlur = 15;

      // 3. Cuerpo con degradado metálico / energía
      const playerGrad = this.ctx.createRadialGradient(
        centerX, centerY, 2,
        centerX, centerY, player.width / 2
      );
      
      if (isSelf) {
        playerGrad.addColorStop(0, '#e0ffff');
        playerGrad.addColorStop(0.4, '#00f3ff');
        playerGrad.addColorStop(1, '#004488');
      } else {
        playerGrad.addColorStop(0, '#ffe0f0');
        playerGrad.addColorStop(0.4, '#ff007f');
        playerGrad.addColorStop(1, '#880044');
      }

      this.ctx.fillStyle = playerGrad;
      this.ctx.strokeStyle = isSelf ? '#00f3ff' : '#ff007f';
      this.ctx.lineWidth = 3;

      // Dibujar avatar como rectángulo redondeado futurista
      const r = 8;
      const x = player.x;
      const y = player.y;
      const w = player.width;
      const h = player.height;

      this.ctx.beginPath();
      this.ctx.moveTo(x + r, y);
      this.ctx.lineTo(x + w - r, y);
      this.ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      this.ctx.lineTo(x + w, y + h - r);
      this.ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      this.ctx.lineTo(x + r, y + h);
      this.ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      this.ctx.lineTo(x, y + r);
      this.ctx.quadraticCurveTo(x, y, x + r, y);
      this.ctx.closePath();
      this.ctx.fill();
      this.ctx.stroke();

      this.ctx.restore(); // Limpiar sombras para el resto de elementos

      // 4. Arma / Cañón del jugador
      this.ctx.save();
      this.ctx.translate(centerX, centerY);
      this.ctx.rotate(player.angle);

      // Cuerpo del cañón
      this.ctx.fillStyle = '#16161f';
      this.ctx.strokeStyle = isSelf ? '#00f3ff' : '#ff007f';
      this.ctx.lineWidth = 2;
      this.ctx.fillRect(0, -5, 22, 10);
      this.ctx.strokeRect(0, -5, 22, 10);

      // Línea de energía central en el cañón
      this.ctx.strokeStyle = isSelf ? '#00f3ff' : '#ff007f';
      this.ctx.lineWidth = 2;
      this.ctx.beginPath();
      this.ctx.moveTo(2, 0);
      this.ctx.lineTo(18, 0);
      this.ctx.stroke();

      // Punta con brillo de energía
      this.ctx.fillStyle = isSelf ? '#00f3ff' : '#ff007f';
      this.ctx.shadowColor = isSelf ? '#00f3ff' : '#ff007f';
      this.ctx.shadowBlur = 8;
      this.ctx.fillRect(20, -3, 4, 6);

      this.ctx.restore();

      // 5. Nombre y Barra de salud (Sleek sci-fi look)
      this.ctx.save();
      this.ctx.fillStyle = '#ffffff';
      this.ctx.font = 'bold 11px "Orbitron", sans-serif';
      this.ctx.textAlign = 'center';
      this.ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
      this.ctx.shadowBlur = 4;
      this.ctx.fillText(player.username, centerX, player.y - 16);

      // Barra de escudo/salud estilizada
      const barWidth = player.width + 10;
      const barHeight = 4;
      const barX = centerX - barWidth / 2;
      const barY = player.y - 9;
      const hpPercent = Math.max(0, player.hp / 100);

      // Fondo oscuro
      this.ctx.fillStyle = 'rgba(10, 10, 15, 0.7)';
      this.ctx.fillRect(barX, barY, barWidth, barHeight);

      // Degradado para la salud
      const healthGrad = this.ctx.createLinearGradient(barX, 0, barX + barWidth, 0);
      if (hpPercent > 0.3) {
        healthGrad.addColorStop(0, isSelf ? '#00ffff' : '#00ffaa');
        healthGrad.addColorStop(1, '#00ff66');
      } else {
        healthGrad.addColorStop(0, '#ff3366');
        healthGrad.addColorStop(1, '#ff0000');
      }

      this.ctx.fillStyle = healthGrad;
      this.ctx.fillRect(barX, barY, barWidth * hpPercent, barHeight);

      // Borde del contenedor de vida
      this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      this.ctx.lineWidth = 1;
      this.ctx.strokeRect(barX, barY, barWidth, barHeight);
      this.ctx.restore();

    } else {
      // Dibujar jugador descompuesto (scrap)
      this.ctx.fillStyle = 'rgba(30, 30, 35, 0.6)';
      this.ctx.strokeStyle = 'rgba(80, 80, 90, 0.4)';
      this.ctx.lineWidth = 2;

      const r = 8;
      const x = player.x;
      const y = player.y;
      const w = player.width;
      const h = player.height;

      this.ctx.beginPath();
      this.ctx.moveTo(x + r, y);
      this.ctx.lineTo(x + w - r, y);
      this.ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      this.ctx.lineTo(x + w, y + h - r);
      this.ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      this.ctx.lineTo(x + r, y + h);
      this.ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      this.ctx.lineTo(x, y + r);
      this.ctx.quadraticCurveTo(x, y, x + r, y);
      this.ctx.closePath();
      this.ctx.fill();
      this.ctx.stroke();

      // Cañón desactivado
      this.ctx.save();
      this.ctx.translate(centerX, centerY);
      this.ctx.rotate(player.angle);
      this.ctx.fillStyle = 'rgba(20, 20, 25, 0.5)';
      this.ctx.fillRect(0, -4, 18, 8);
      this.ctx.restore();

      // Nombre en gris
      this.ctx.fillStyle = '#666677';
      this.ctx.font = 'italic 10px "Orbitron", sans-serif';
      this.ctx.textAlign = 'center';
      this.ctx.fillText(player.username, centerX, player.y - 12);
      this.ctx.restore();
    }
  }

  private drawBullet(bullet: any): void {
    const centerX = bullet.x + bullet.width / 2;
    const centerY = bullet.y + bullet.height / 2;
    const radius = bullet.width / 2;

    this.ctx.save();
    
    // Plasma Glow
    const grad = this.ctx.createRadialGradient(
      centerX, centerY, 1,
      centerX, centerY, radius + 2
    );
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.3, '#ffff55');
    grad.addColorStop(0.8, '#ff6600');
    grad.addColorStop(1, 'rgba(255, 102, 0, 0)');

    this.ctx.fillStyle = grad;
    this.ctx.shadowColor = '#ff6600';
    this.ctx.shadowBlur = 12;

    this.ctx.beginPath();
    this.ctx.arc(centerX, centerY, radius + 3, 0, Math.PI * 2);
    this.ctx.fill();

    this.ctx.restore();
  }

  private drawUI(): void {
    // La interfaz del usuario ahora está completamente en HTML/CSS para mayor fluidez, nitidez y responsividad.
  }

  private drawRanking(): void {
    // Rendereado por Angular en el DOM con estilos Glassmorphism Premium.
  }

  private drawInstructions(): void {
    // Mostrado con diseño futurista flotante en el panel HTML.
  }

  // ==========================================
  // INPUT - EVENTOS
  // ==========================================

  @HostListener('window:click', ['$event'])
  onMouseClick(event: MouseEvent): void {
    if (!this.isConnected || !this.myPlayer?.isAlive) return;

    if (this.canvasRef) {
      const rect = this.canvasRef.nativeElement.getBoundingClientRect();
      const angle = this.gameService.getPlayerAngle(
        this.myPlayer.x,
        this.myPlayer.y,
        rect
      );

      this.socketService.sendShoot(angle);
    }
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    const isInputActive = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
    const key = event.key.toLowerCase();

    if (key === 'c' && !isInputActive) {
      this.showChat = !this.showChat;
      event.preventDefault();
    }

    if (key === 'enter') {
      if (isInputActive) {
        if (this.chatInput.trim()) {
          this.socketService.sendChat(this.chatInput);
          this.chatInput = '';
        }
        this.showChat = false;
        target.blur();
        event.preventDefault();
      } else {
        this.showChat = true;
        event.preventDefault();
      }
    }

    if (key === 'p' && !isInputActive && this.myPlayer && this.myPlayer.isAlive) {
      this.triggerHitEffect();
      this.myPlayer.hp = Math.max(0, this.myPlayer.hp - 20);
      if (this.myPlayer.hp <= 0) {
        this.myPlayer.isAlive = false;
        this.socketService.playerDied();
      }
      event.preventDefault();
    }
  }

  // ==========================================
  // ACCIONES
  // ==========================================

  sendChatMessage(): void {
    if (this.chatInput.trim()) {
      this.socketService.sendChat(this.chatInput);
      this.chatInput = '';
    }
  }

  reconnect(): void {
    this.socketService.reconnect();
  }

  getRanking(): Player[] {
    return Object.values(this.players)
      .sort((a, b) => b.kills - a.kills)
      .slice(0, 5);
  }
}
