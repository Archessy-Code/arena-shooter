import { Injectable } from '@angular/core';

export interface GameConfig {
  canvasWidth: number;
  canvasHeight: number;
  playerSize: number;
  bulletSpeed: number;
}

@Injectable({
  providedIn: 'root'
})
export class GameService {
  // Constantes
  readonly CANVAS_WIDTH = 1200;
  readonly CANVAS_HEIGHT = 700;
  readonly PLAYER_SIZE = 25;
  readonly BULLET_SPEED = 8;
  readonly GRID_SIZE = 50;

  // Input tracking
  private keysPressed: { [key: string]: boolean } = {};
  private mousePos = { x: 0, y: 0 };
  private mouseAngle = 0;

  constructor() {
    this.initializeInputListeners();
  }

  private initializeInputListeners(): void {
    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      this.keysPressed[e.key.toLowerCase()] = true;
    });
    window.addEventListener('keyup', (e) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      this.keysPressed[e.key.toLowerCase()] = false;
    });
    window.addEventListener('mousemove', (e) => this.updateMousePosition(e));
  }

  private updateMousePosition(e: MouseEvent): void {
    this.mousePos = { x: e.clientX, y: e.clientY };
  }

  getMovementInput(): { dx: number; dy: number } {
    const speed = 5;
    let dx = 0;
    let dy = 0;

    if (this.keysPressed['w'] || this.keysPressed['arrowup']) dy -= speed;
    if (this.keysPressed['s'] || this.keysPressed['arrowdown']) dy += speed;
    if (this.keysPressed['a'] || this.keysPressed['arrowleft']) dx -= speed;
    if (this.keysPressed['d'] || this.keysPressed['arrowright']) dx += speed;

    return { dx, dy };
  }

  getPlayerAngle(playerX: number, playerY: number, canvasRect: DOMRect): number {
    const centerX = playerX + this.PLAYER_SIZE / 2;
    const centerY = playerY + this.PLAYER_SIZE / 2;
    const dx = this.mousePos.x - canvasRect.left - centerX;
    const dy = this.mousePos.y - canvasRect.top - centerY;
    return Math.atan2(dy, dx);
  }

  // ==========================================
  // COLISIONES
  // ==========================================

  checkCollision(rect1: any, rect2: any): boolean {
    return rect1.x < rect2.x + rect2.width &&
      rect1.x + rect1.width > rect2.x &&
      rect1.y < rect2.y + rect2.height &&
      rect1.y + rect1.height > rect2.y;
  }

  // ==========================================
  // UTILIDADES
  // ==========================================

  clampPosition(x: number, y: number): { x: number; y: number } {
    return {
      x: Math.max(0, Math.min(x, this.CANVAS_WIDTH - this.PLAYER_SIZE)),
      y: Math.max(0, Math.min(y, this.CANVAS_HEIGHT - this.PLAYER_SIZE))
    };
  }

  distance(x1: number, y1: number, x2: number, y2: number): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return Math.sqrt(dx * dx + dy * dy);
  }

  isOutOfBounds(x: number, y: number, width: number, height: number): boolean {
    return x < -width || x > this.CANVAS_WIDTH || y < -height || y > this.CANVAS_HEIGHT;
  }
}
