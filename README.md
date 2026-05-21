# 🎮 Arena Shooter

Un videojuego multiplayer en tiempo real basado en navegador desarrollado con **Angular** (frontend) y **Express + Socket.io** (backend). Los jugadores compiten en una arena, disparando y moviéndose para sobrevivir.

## 📖 Descripción del Proyecto

**Arena Shooter** es un juego de acción multijugador donde:

- **Múltiples jugadores** se conectan al mismo servidor a través de Socket.io
- Cada jugador controla un avatar (cuadrado cian) en un canvas 2D
- **Mecánica de combate**: dispara con clic del ratón para eliminar enemigos (cuadrados rojos)
- **Sistema de vida**: recibes daño al ser golpeado por balas, respawneas al morir
- **Ranking en vivo**: visualiza tu HP y cantidad de kills en tiempo real
- **Sincronización en red**: todas las acciones se sincronizan con los demás jugadores

## ✨ Características Principales

### Frontend (Angular)
- ✅ **Canvas 2D**: renderizado de gráficos del juego
- ✅ **Socket.io Client**: comunicación en tiempo real con otros jugadores
- ✅ **Web Workers**: cálculo de colisiones en paralelo (no bloquea la interfaz)
- ✅ **Standalone Components**: arquitectura moderna de Angular
- ✅ **RxJS Observables**: manejo de eventos (teclado, movimiento)

### Backend (Express + Socket.io)
- ✅ **Servidor multiplayer**: soporta múltiples jugadores conectados simultáneamente
- ✅ **Sincronización en tiempo real**: emite actualizaciones de posición y estado
- ✅ **CORS habilitado**: acepta conexiones de diferentes orígenes
- ✅ **Gestión de sesiones**: asigna socket ID único a cada jugador

## 🏗️ Arquitectura

```
arena-shooter/
├── frontend/                          # Cliente Angular
│   └── src/
│       ├── main.ts                   # Punto de entrada
│       ├── app.ts                    # Componente raíz (router outlet)
│       ├── app.routes.ts             # Configuración de rutas
│       ├── app/
│       │   ├── app.component.ts      # Componente del juego (lógica principal)
│       │   ├── app.component.html    # Template (canvas)
│       │   ├── socket.service.ts     # Servicio Socket.io
│       │   └── workers/
│       │       └── game.worker.ts    # Web Worker (colisiones)
│       └── styles.css                # Estilos globales
│
├── backend/                           # Servidor Express
│   ├── server.js                     # Servidor con Socket.io
│   └── package.json
│
└── package.json                      # Dependencias principales
```

## 🚀 Instalación y Setup

### Requisitos
- **Node.js** 18+ y **npm**
- Navegador moderno con soporte para Web Workers

### Paso 1: Instalar dependencias

```bash
# Instalar dependencias del frontend
npm install

# Instalar dependencias del backend
cd backend
npm install
```

### Paso 2: Iniciar el servidor backend

```bash
# Desde la carpeta backend/
node server.js
```

El servidor escuchará en `http://localhost:3000` y mostrará tu **IP local** para conectarte desde otros dispositivos.

Ejemplo de salida:
```
🎮 Servidor Arena Shooter iniciado
📍 Escuchando en http://192.168.1.100:3000
🌐 O en http://localhost:3000
```

### Paso 3: Iniciar el cliente frontend

```bash
# Desde la raíz del proyecto
ng serve -o
```

La aplicación se abrirá automáticamente en `http://localhost:4200`

## 🌐 Conectarse desde Otro Dispositivo (Multiplayer)

### En la misma red WiFi/LAN:

1. **Asegúrate de que el servidor backend está corriendo** (Paso 2)
2. **Anota la IP local** mostrada en la consola (ej: `192.168.1.100`)
3. **En otro dispositivo**, abre el navegador y ve a:
   ```
   http://IP_DEL_SERVIDOR:4200
   ```
   
   Ejemplo: `http://192.168.1.100:4200`

4. **El cliente se conectará automáticamente** al servidor en `http://IP_DEL_SERVIDOR:3000`

### Encontrar tu IP local:

#### En Windows (PowerShell):
```powershell
ipconfig
```
Busca la línea `IPv4 Address` bajo tu conexión activa (ej: `192.168.x.x` o `10.0.x.x`)

#### En macOS/Linux:
```bash
ifconfig
# o
hostname -I
```

### Ejemplo de Setup Multiplayer:

**Dispositivo 1 (Server):**
- IP local: `192.168.1.100`
- Terminal: `node backend/server.js`
- Navegador: `http://localhost:4200`

**Dispositivo 2 (Cliente):**
- En el navegador: `http://192.168.1.100:4200`
- Se conecta automáticamente al servidor

**Dispositivo 3 (Cliente):**
- En el navegador: `http://192.168.1.100:4200`
- Se conecta automáticamente al servidor

✅ **¡Ahora están los 3 jugadores conectados en la misma arena!**

### 🔧 Conexión Automática

El cliente detecta automáticamente si se accede desde:
- **localhost/127.0.0.1**: Se conecta a `http://localhost:3000`
- **Cualquier otra IP**: Se conecta a `http://[esa-IP]:3000`

No necesitas cambiar código, funciona automáticamente.

## 🎯 Cómo Jugar

### Controles

| Tecla | Acción |
|-------|--------|
| **W** | Mover arriba |
| **A** | Mover izquierda |
| **S** | Mover abajo |
| **D** | Mover derecha |
| **Clic Izquierdo** | Disparar |
| **P** | Prueba de daño (debug) |

### Objetivos

1. **Sobrevive**: evita las balas de otros jugadores
2. **Dispara**: elimina a tus enemigos haciendo clic
3. **Acumula kills**: gana puntos por cada enemigo derrotado
4. **Respawnea**: al morir, reapareces en una posición aleatoria con 100 HP

## 🛠️ Tecnologías Utilizadas

### Frontend
- **Angular 21.2**: framework web progresivo
- **TypeScript**: lenguaje tipado
- **RxJS**: programación reactiva
- **Socket.io Client**: comunicación en tiempo real
- **Canvas API**: renderizado 2D
- **Web Workers API**: procesamiento paralelo

### Backend
- **Express 5.2**: servidor web
- **Socket.io 4.8**: comunicación bidireccional en tiempo real
- **CORS 2.8**: compartir recursos entre orígenes
- **Node.js**: runtime de JavaScript en servidor

## 📡 Comunicación en Tiempo Real

### Eventos Socket.io

#### Cliente → Servidor
- **`move`**: envía la nueva posición del jugador
  ```javascript
  {x: 250, y: 180}
  ```

#### Servidor → Cliente
- **`currentPlayers`**: lista de todos los jugadores conectados
- **`newPlayer`**: notifica cuando un nuevo jugador se conecta
- **`playersUpdate`**: actualiza las posiciones de todos los jugadores
  ```javascript
  {
    "socket-id-1": {x: 100, y: 100, hp: 100, kills: 0},
    "socket-id-2": {x: 200, y: 150, hp: 85, kills: 2}
  }
  ```

## ⚙️ Game Loop

El juego ejecuta un ciclo 60 FPS (60 veces por segundo):

```
1. Recibir entrada del usuario (teclado, ratón)
2. Actualizar posición del jugador
3. Enviar posición al servidor (Socket.io)
4. Enviar datos al Web Worker (balas, jugadores)
5. Recibir colisiones del Web Worker
6. Aplicar daño si colisionó
7. Limpiar canvas
8. Dibujar:
   - Jugador principal (cian)
   - Otros jugadores (rojo)
   - Balas (amarillo)
   - UI (HP, kills)
```

## 🔄 Web Workers (Paralelismo)

El **Web Worker** (`game.worker.ts`) calcula las colisiones entre:
- Balas del jugador
- Enemigos (otros jugadores)

**Ventaja**: Los cálculos pesados se ejecutan en un thread paralelo sin bloquear la interfaz.

## 🎨 Gráficos

| Elemento | Color | Tamaño |
|----------|-------|--------|
| Tu jugador | Cian `#00FFFF` | 40x40 px |
| Enemigos | Rojo `#FF0000` | 40x40 px |
| Balas | Amarillo `#FFFF00` | 10x10 px |
| Canvas | Negro (fondo) | 1000x600 px |

## 📊 Estadísticas

- **HP**: puntos de vida del jugador (0-100)
- **Kills**: cantidad de enemigos eliminados
- Mostradas en la esquina superior izquierda

## 🐛 Debugging

### Tecla P (Prueba de Daño)
- Presiona **P** para recibir 20 de daño (útil para probar respawn)

### Consola del Navegador
```javascript
// Ver eventos en tiempo real
console.log('Tecla:', event.key);
console.log('Colisiones:', data);
console.log('Vida:', this.player.hp);
```

## 📁 Archivos Clave

| Archivo | Descripción |
|---------|-------------|
| `frontend/src/app/app.component.ts` | Lógica principal del juego |
| `backend/server.js` | Servidor multiplayer |
| `frontend/src/app/socket.service.ts` | Conexión con Socket.io |
| `frontend/src/app/workers/game.worker.ts` | Cálculo de colisiones |
| `angular.json` | Configuración de Angular |

## 🎓 Objetivos de Aprendizaje

Este proyecto demuestra conceptos de **Programación Paralela**:

1. **Web Workers**: paralelismo en navegador (thread separado)
2. **Async/Await y Promises**: operaciones asincrónicas
3. **RxJS Observables**: streams de datos reactivos
4. **Socket.io**: comunicación en tiempo real (bidireccional)
5. **Event-Driven Architecture**: manejo basado en eventos

## ✅ Estado del Proyecto

- ✅ Sistema multiplayer básico
- ✅ Movimiento sincronizado
- ✅ Sistema de disparos
- ✅ Cálculo de colisiones con Web Worker
- ✅ Sistema de vida y respawn
- ✅ Ranking (kills y HP)

---

**¿Preguntas?** Revisa los archivos principales o ejecuta el proyecto en modo debug con la consola del navegador abierta.

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
