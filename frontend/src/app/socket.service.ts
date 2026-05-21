import { Injectable } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { BehaviorSubject, Observable } from 'rxjs';

export interface Player {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hp: number;
  kills: number;
  deaths: number;
  angle: number;
  username: string;
  bullets: Bullet[];
  isAlive: boolean;
  respawnTime?: number | null;
}

export interface Bullet {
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

export interface GameState {
  players: { [key: string]: Player };
  timestamp: number;
}

@Injectable({
  providedIn: 'root'
})
export class SocketService {
  private socket!: Socket;
  private gameStateSubject = new BehaviorSubject<GameState>({ players: {}, timestamp: 0 });
  private playersSubject = new BehaviorSubject<{ [key: string]: Player }>({});
  private connectStatusSubject = new BehaviorSubject<boolean>(false);
  private errorSubject = new BehaviorSubject<string>('');
  private chatMessagesSubject = new BehaviorSubject<{ username: string; message: string; timestamp: number }[]>([]);

  gameState$ = this.gameStateSubject.asObservable();
  players$ = this.playersSubject.asObservable();
  connected$ = this.connectStatusSubject.asObservable();
  error$ = this.errorSubject.asObservable();
  chatMessages$ = this.chatMessagesSubject.asObservable();

  currentPlayerId: string = '';
  gameConfig: any = {};

  constructor() {
    this.initializeConnection();
  }

  private initializeConnection(): void {
    const serverURL = this.getServerURL();
    console.log('🔗 Conectando a:', serverURL);

    this.socket = io(serverURL, {
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: 5
    });

    // Eventos de conexión
    this.socket.on('connect', () => {
      console.log('✓ Conectado al servidor');
      this.connectStatusSubject.next(true);
      this.errorSubject.next('');
    });

    this.socket.on('disconnect', (reason) => {
      console.log('✗ Desconectado:', reason);
      this.connectStatusSubject.next(false);
      this.errorSubject.next(`Desconectado: ${reason}`);
    });

    this.socket.on('connect_error', (error) => {
      console.error('❌ Error de conexión:', error);
      this.errorSubject.next(`Error: ${error.message}`);
    });

    // Eventos del juego
    this.socket.on('gameState', (data: any) => {
      this.currentPlayerId = data.playerId;
      this.gameConfig = {
        canvasWidth: data.canvasWidth,
        canvasHeight: data.canvasHeight,
        playerSize: data.playerSize
      };
      this.playersSubject.next(data.players);
      console.log('✓ Estado del juego recibido');
    });

    this.socket.on('playersUpdate', (players: { [key: string]: Player }) => {
      this.playersSubject.next(players);
    });

    this.socket.on('serverUpdate', (gameState: GameState) => {
      // Actualizamos ambos: estado global y lista de players para render inmediato
      this.gameStateSubject.next(gameState);
      if (gameState && gameState.players) {
        this.playersSubject.next(gameState.players);
      }
    });

    this.socket.on('playerJoined', (data: any) => {
      console.log(`➕ ${data.player.username} se unió (${data.totalPlayers} jugadores)`);
    });

    this.socket.on('playerLeft', (data: any) => {
      console.log(`➖ ${data.username} se desconectó`);
    });

    this.socket.on('playerRespawned', (data: any) => {
      console.log(`♻️  ${data.playerId} respawneó`);
    });

    this.socket.on('bulletFired', (data: any) => {
      // Añadir la bala al estado local de players para que se renderice inmediatamente
      try {
        const players = { ...this.playersSubject.value };
        if (data && data.bullet && data.bullet.owner && players[data.bullet.owner]) {
          const owner = players[data.bullet.owner];
          owner.bullets = owner.bullets || [];
          owner.bullets = [...owner.bullets, data.bullet];
          players[data.bullet.owner] = owner;
          this.playersSubject.next(players);
        }
      } catch (err) {
        console.warn('Error handling bulletFired', err);
      }
    });

    this.socket.on('chatMessage', (data: any) => {
      console.log(`💬 ${data.username}: ${data.message}`);
      const current = this.chatMessagesSubject.value;
      const msg = {
        username: data.username || 'Unknown',
        message: data.message || '',
        timestamp: data.timestamp || Date.now()
      };
      this.chatMessagesSubject.next([...current, msg].slice(-50));
    });

    this.socket.on('error', (error: any) => {
      console.error('⚠️  Error del servidor:', error.message);
      this.errorSubject.next(error.message);
    });
  }

  private getServerURL(): string {
    const hostname = window.location.hostname;
    const protocol = window.location.protocol;

    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return 'http://localhost:3000';
    }

    return `${protocol}//${hostname}:3000`;
  }

  // ==========================================
  // MÉTODOS DE COMUNICACIÓN
  // ==========================================

  sendMove(x: number, y: number, angle: number): void {
    if (this.socket.connected) {
      this.socket.emit('move', { x, y, angle });
    }
  }

  sendShoot(angle: number): void {
    if (this.socket.connected) {
      this.socket.emit('shoot', { angle });
    }
  }

  playerDied(killedBy?: string): void {
    if (this.socket.connected) {
      this.socket.emit('playerDied', { killedBy });
    }
  }

  sendChat(message: string): void {
    if (this.socket.connected) {
      this.socket.emit('chat', { message });
    }
  }

  sendGameUpdate(playerData: any): void {
    if (this.socket.connected) {
      this.socket.emit('gameUpdate', playerData);
    }
  }

  // Reconectar
  reconnect(): void {
    if (this.socket && !this.socket.connected) {
      this.socket.connect();
    }
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
    }
  }

  // Getters
  isConnected(): boolean {
    return this.connectStatusSubject.value;
  }

  getPlayerId(): string {
    return this.currentPlayerId;
  }

  getGameConfig(): any {
    return this.gameConfig;
  }
}