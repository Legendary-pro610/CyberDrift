/**
 * CYBER DRIFT 3D - High-Octane Synthwave Highway Racing
 * Three.js 3D Engine: infinite scrolling neon grid, traffic dodging,
 * nitro boost warp mechanics, dynamic camera lerping, and arcade scoring.
 */

// --- CONFIGURATION CONSTANTS ---
const ROAD_WIDTH = 22;
const LANE_COUNT = 4;
const LANE_WIDTH = ROAD_WIDTH / LANE_COUNT;
const ROAD_LENGTH = 450;
const SEGMENT_COUNT = 30;

// --- GARAGE UPGRADE CATALOG ---
const UPGRADES = [
  { id: 'hyperboost', label: 'Hyper Boost', maxLevel: 1, costs: [1000], icon: '🚀', desc: 'Extreme speed burst +50% top speed and +30% nitro capacity' },
  { id: 'engine',    label: 'Engine',      maxLevel: 5, costs: [50, 100, 200, 400, 800],   icon: '⚡', desc: 'Base & cruise speed' },
  { id: 'topspeed',  label: 'Top Speed',   maxLevel: 5, costs: [80, 150, 300, 600, 1200],  icon: '🏎️', desc: 'Nitro max velocity' },
  { id: 'nitrotank', label: 'Nitro Tank',  maxLevel: 5, costs: [40, 80,  160, 320, 640],   icon: '🚀', desc: 'Nitro capacity' },
  { id: 'recharge',  label: 'Recharge',    maxLevel: 5, costs: [30, 60,  120, 240, 480],   icon: '⚗️', desc: 'Nitro refill rate' },
  { id: 'handling',  label: 'Handling',    maxLevel: 5, costs: [60, 120, 240, 480, 960],   icon: '🎮', desc: 'Steering agility' },
];

// --- ENSURE ONLINERACE IS DEFINED (Self-Contained Safeguard) ---
if (typeof OnlineRace === 'undefined') {
  window.OnlineRace = class OnlineRace {
    constructor(game) {
      this.game = game;
      this.peer = null;
      this.conn = null;
      this.sendInterval = null;
      this.isHost = false;
    }

    hostRoom() {
      if (typeof Peer === 'undefined') {
        this._setStatus('⚠️ PeerJS not loaded. Online race requires internet.');
        return;
      }
      const code = Math.random().toString(36).substring(2, 6).toUpperCase();
      this._setStatus('Initializing connection...');
      try {
        this.peer = new Peer('CDRIFT-' + code, { debug: 0 });
      } catch (e) {
        this._setStatus('⚠️ Connection error: ' + (e.message || e));
        return;
      }
      this.peer.on('open', (id) => {
        const displayCode = id.replace('CDRIFT-', '');
        this._setStatus('Waiting for opponent to join...');
        const rcDisplay = document.getElementById('roomCodeDisplay');
        if (rcDisplay) {
          rcDisplay.textContent = displayCode;
          rcDisplay.style.display = 'block';
        }
      });
      this.peer.on('connection', (conn) => {
        this.conn = conn;
        this.isHost = true;
        this._setupConn(true);
        this._setStatus('Opponent connected! Starting race in 2 seconds...');
        setTimeout(() => {
          if (this.game && this.game.startOnlineRace) this.game.startOnlineRace(true);
        }, 2000);
      });
      this.peer.on('error', (err) => {
        let msg = (err && err.message) || String(err);
        if (msg.includes('unavailable')) msg = 'Room code taken. Try hosting again.';
        this._setStatus('⚠️ ' + msg);
      });
    }

    joinRoom(code) {
      const cleanCode = (code || '').trim().toUpperCase();
      if (!cleanCode || cleanCode.length < 1) {
        this._setStatus('⚠️ Please enter a valid room code.');
        return;
      }
      if (typeof Peer === 'undefined') {
        this._setStatus('⚠️ PeerJS not loaded. Online race requires internet.');
        return;
      }
      this._setStatus('Connecting to room ' + cleanCode + '...');
      try {
        this.peer = new Peer({ debug: 0 });
      } catch (e) {
        this._setStatus('⚠️ Could not connect: ' + (e.message || e));
        return;
      }
      this.peer.on('open', () => {
        try {
          this.conn = this.peer.connect('CDRIFT-' + cleanCode, { reliable: false });
          if (!this.conn) {
            this._setStatus('⚠️ Could not connect. Check the code and try again.');
            return;
          }
          this.isHost = false;
          this._setupConn(false);
        } catch (e) {
          this._setStatus('⚠️ Connect error: ' + (e.message || e));
        }
      });
      this.peer.on('error', () => {
        this._setStatus('⚠️ Could not connect. Check the code and try again.');
      });
    }

    _setupConn(isHost) {
      if (!this.conn) return;
      this.conn.on('open', () => {
        this._setStatus('Connected! Race starting...');
        if (this.sendInterval) clearInterval(this.sendInterval);
        this.sendInterval = setInterval(() => this.sendState(), 50);
        if (!isHost) {
          setTimeout(() => {
            if (this.game && this.game.startOnlineRace) this.game.startOnlineRace(false);
          }, 2000);
        }
      });
      this.conn.on('data', (data) => {
        if (data && typeof data === 'object' && this.game && this.game.updateGhostCar) {
          this.game.updateGhostCar(data);
        }
      });
      this.conn.on('close', () => {
        clearInterval(this.sendInterval);
        this.sendInterval = null;
        this._setStatus('Opponent disconnected.');
        if (this.game && this.game.state === 'PLAYING' && this.game.gameMode === 'ONLINE') {
          this.game.showWinnerOverlay('🌐 OPPONENT LEFT', '#ffe600');
          setTimeout(() => {
            if (this.game && this.game.triggerCrash) this.game.triggerCrash();
          }, 1500);
        }
      });
      this.conn.on('error', (err) => {
        this._setStatus('⚠️ Connection error: ' + ((err && err.message) || err));
      });
    }

    sendState() {
      if (this.conn && this.conn.open && this.game) {
        try {
          this.conn.send({
            x: this.game.carX,
            speed: this.game.speed,
            nitro: this.game.nitro,
            crashed: this.game.state === 'GAMEOVER'
          });
        } catch (e) {}
      }
    }

    cleanup() {
      if (this.sendInterval) {
        clearInterval(this.sendInterval);
        this.sendInterval = null;
      }
      if (this.peer) {
        try { this.peer.destroy(); } catch (e) {}
      }
      this.peer = null;
      this.conn = null;
    }

    _setStatus(text) {
      const el = document.getElementById('onlineStatusText');
      if (el) el.textContent = text;
    }
  };
}

class CyberDriftGame {
  constructor() {
    this.container = document.getElementById('game-canvas-container');
    this.scoreDisplay = document.getElementById('scoreDisplay');
    this.coinsDisplay = document.getElementById('coinsDisplay');
    this.highScoreDisplay = document.getElementById('highScoreDisplay');
    this.multiplierDisplay = document.getElementById('multiplierDisplay');
    this.speedDisplay = document.getElementById('speedDisplay');
    this.speedBar = document.getElementById('speedBar');
    this.nitroFill = document.getElementById('nitroFill');
    this.nitroStateText = document.getElementById('nitroStateText');

    this.startScreen = document.getElementById('startScreen');
    this.gameOverScreen = document.getElementById('gameOverScreen');
    this.hud = document.getElementById('hud');

    // Game State
    this.state = 'START'; // 'START' | 'PLAYING' | 'GAMEOVER' | 'GARAGE'
    this.score = 0;
    this.multiplier = 1.0;
    this.distance = 0;
    this.shardsCount = 0;
    this.maxSpeedAchieved = 0;

    // Safe Persistent coins & upgrades (survive restarts & storage glitches)
    try {
      this.highScore = parseInt(localStorage.getItem('cyberdrift_high') || '0', 10);
      if (isNaN(this.highScore)) this.highScore = 0;
    } catch (e) {
      this.highScore = 0;
    }

    try {
      this.totalCoins = parseInt(localStorage.getItem('cyberdrift_totalcoins') || '0', 10);
      if (isNaN(this.totalCoins)) this.totalCoins = 0;
    } catch (e) {
      this.totalCoins = 0;
    }

    try {
      this.upgrades = JSON.parse(localStorage.getItem('cyberdrift_upgrades') || '{}');
      if (!this.upgrades || typeof this.upgrades !== 'object') this.upgrades = {};
    } catch (e) {
      this.upgrades = {};
    }

    // Movement & Speed Variables
    this.speed = 130; // km/h
    this.baseSpeed = 130;
    this.maxNormalSpeed = 240;
    this.minSpeed = 0; // Slowest speed: 0 KM/H (full stop brake)
    this.nitroSpeed = 365; // Top Speed requested: 365 KM/H!
    this.carX = 0; // -ROAD_WIDTH/2 to ROAD_WIDTH/2
    this.lateralVelocity = 0; // Smooth lateral inertia
    this.carRoll = 0;
    this.carYaw = 0;
    this.carPitch = 0;
    this.steerAngle = 0;

    // Tunnel & Road State
    this.inTunnel = false;
    this.tunnelAlert = document.getElementById('tunnelAlert');
    this.tunnelSegments = [];
    this.roadSegments = 100;

    // Nitro
    this.nitro = 100; // 0 to 100%
    this.nitroMax = 100;
    this.nitroRecharge = 4;
    this.maxLatSpeed = 22;
    this.isNitroActive = false;

    // Camera Mode: 0 = Chase Cam, 1 = Hood Cam
    this.cameraMode = 0;
    this.cameraShake = 0;
    this.crashTime = 0;

    // Controls input state
    this.keys = {
      left: false,
      right: false,
      up: false,
      down: false,
      nitro: false
    };

    // --- MULTIPLAYER STATE ---
    this.gameMode = 'SOLO'; // 'SOLO' | 'LOCAL' | 'ONLINE'

    // P2 state (local multiplayer)
    this.p2keys = { left: false, right: false, up: false, down: false, nitro: false };
    this.p2carX = 2;
    this.p2lateralVelocity = 0;
    this.p2speed = 130;
    this.p2nitro = 100;
    this.p2score = 0;
    this.p2crashed = false;
    this.p2carRoll = 0;
    this.p2carYaw = 0;
    this.p2carPitch = 0;
    this.p2steerAngle = 0;

    // Online ghost car state
    this.ghostCarX = -3;
    this.ghostSpeed = 130;
    this.ghostCrashed = false;

    // Arrays for dynamic entities
    this.traffic = [];
    this.shards = [];
    this.particles = [];
    this.roadDecorations = [];

    this.clock = new THREE.Clock();

    this.initThree();
    this.buildWorld();
    this.buildPlayerCar();
    this.buildP2Car();
    this.buildGhostCar();
    this.setupInputs();
    this.setupUI();
    this.applyUpgrades();
    this.updateHUD();

    // Start render loop
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  initThree() {
    // Scene setup
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x06020f);
    this.scene.fog = new THREE.FogExp2(0x06020f, 0.0035);

    // Camera setup
    this.camera = new THREE.PerspectiveCamera(
      65,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    this.camera.position.set(0, 4.5, 9);
    this.camera.lookAt(0, 1.5, -15);

    // Renderer setup
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.container.appendChild(this.renderer.domElement);

    // Responsive resize
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.45);
    this.scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xff007f, 1.2);
    dirLight.position.set(0, 20, 10);
    this.scene.add(dirLight);

    const cyanLight = new THREE.DirectionalLight(0x00f3ff, 1.0);
    cyanLight.position.set(0, 5, -50);
    this.scene.add(cyanLight);
  }

  // --- PROCEDURAL HIGHWAY: TURNS & HILLS ---
  getRoadCurve(wDist) {
    // TURNS (Horizontal X-curves):
    // Smooth highway curves with harmonic wavelengths
    const turn = Math.sin(wDist * 0.005) * 26.0 + Math.sin(wDist * 0.012) * 11.0;

    // HILLS (Elevation Y-crests and dips):
    // Height up to ±13 meters creating exciting roller-coaster crests & plunges
    const hill = Math.sin(wDist * 0.007) * 8.5 + Math.sin(wDist * 0.0028) * 5.0;

    return { turn, hill };
  }

  getRoadOffset(relZ) {
    const current = this.getRoadCurve(this.distance);
    const ahead = this.getRoadCurve(this.distance - relZ);

    const x = ahead.turn - current.turn;
    const y = ahead.hill - current.hill;

    // Tangent derivative at relZ
    const step = 2.0;
    const nextAhead = this.getRoadCurve(this.distance - relZ + step);
    const dx = (nextAhead.turn - ahead.turn) / step;
    const dy = (nextAhead.hill - ahead.hill) / step;

    const pitch = -Math.atan(dy);
    const yaw = -Math.atan(dx);
    const roll = -dx * 0.14; // Bank into turns

    return { x, y, dx, dy, pitch, yaw, roll };
  }

  buildWorld() {
    // 1. Synthwave Horizon Giant Sun
    const sunGeom = new THREE.CircleGeometry(55, 32);
    const sunMat = new THREE.MeshBasicMaterial({
      color: 0xff007f,
      fog: false
    });
    this.sunMesh = new THREE.Mesh(sunGeom, sunMat);
    this.sunMesh.position.set(0, 25, -280);
    this.scene.add(this.sunMesh);

    // Horizontal scanline stripes across the sun
    for (let i = -15; i < 20; i += 3.5) {
      const stripeGeom = new THREE.PlaneGeometry(120, 0.8 + (i + 15) * 0.05);
      const stripeMat = new THREE.MeshBasicMaterial({ color: 0x06020f, fog: false });
      const stripe = new THREE.Mesh(stripeGeom, stripeMat);
      stripe.position.set(0, 25 + i, -279);
      this.scene.add(stripe);
    }

    // 2. Infinite Road Grid with Hills and Turns
    this.roadSegments = 100;
    const segs = this.roadSegments;
    const vertexCount = (segs + 1) * 2;

    // Custom Road Buffer Geometry
    this.roadGeom = new THREE.BufferGeometry();
    const roadPositions = new Float32Array(vertexCount * 3);
    const roadUvs = new Float32Array(vertexCount * 2);
    const roadIndices = [];

    // Custom Border Geometries (Left = Cyan, Right = Magenta)
    this.leftBorderGeom = new THREE.BufferGeometry();
    const lBorderPositions = new Float32Array(vertexCount * 3);

    this.rightBorderGeom = new THREE.BufferGeometry();
    const rBorderPositions = new Float32Array(vertexCount * 3);

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const z = 15 - t * (ROAD_LENGTH + 30);
      const row = i * 2;

      // UVs
      roadUvs[row * 2 + 0] = 0;
      roadUvs[row * 2 + 1] = t * 30;
      roadUvs[(row + 1) * 2 + 0] = 1;
      roadUvs[(row + 1) * 2 + 1] = t * 30;

      // Initial positions
      roadPositions[row * 3 + 0] = -ROAD_WIDTH / 2;
      roadPositions[row * 3 + 1] = 0;
      roadPositions[row * 3 + 2] = z;

      roadPositions[(row + 1) * 3 + 0] = ROAD_WIDTH / 2;
      roadPositions[(row + 1) * 3 + 1] = 0;
      roadPositions[(row + 1) * 3 + 2] = z;

      // Left Border (Curb)
      lBorderPositions[row * 3 + 0] = -ROAD_WIDTH / 2;
      lBorderPositions[row * 3 + 1] = 0.05;
      lBorderPositions[row * 3 + 2] = z;

      lBorderPositions[(row + 1) * 3 + 0] = -ROAD_WIDTH / 2 - 0.45;
      lBorderPositions[(row + 1) * 3 + 1] = 0.35;
      lBorderPositions[(row + 1) * 3 + 2] = z;

      // Right Border (Curb)
      rBorderPositions[row * 3 + 0] = ROAD_WIDTH / 2;
      rBorderPositions[row * 3 + 1] = 0.05;
      rBorderPositions[row * 3 + 2] = z;

      rBorderPositions[(row + 1) * 3 + 0] = ROAD_WIDTH / 2 + 0.45;
      rBorderPositions[(row + 1) * 3 + 1] = 0.35;
      rBorderPositions[(row + 1) * 3 + 2] = z;

      if (i < segs) {
        const v0 = row;
        const v1 = row + 1;
        const v2 = row + 2;
        const v3 = row + 3;
        roadIndices.push(v0, v1, v2);
        roadIndices.push(v1, v3, v2);
      }
    }

    this.roadGeom.setAttribute('position', new THREE.BufferAttribute(roadPositions, 3));
    this.roadGeom.setAttribute('uv', new THREE.BufferAttribute(roadUvs, 2));
    this.roadGeom.setIndex(roadIndices);
    this.roadGeom.computeVertexNormals();

    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x0b0618,
      roughness: 0.6,
      metalness: 0.2,
      side: THREE.DoubleSide
    });
    this.roadMesh = new THREE.Mesh(this.roadGeom, roadMat);
    this.scene.add(this.roadMesh);

    // Left Border Mesh
    this.leftBorderGeom.setAttribute('position', new THREE.BufferAttribute(lBorderPositions, 3));
    this.leftBorderGeom.setIndex(roadIndices);
    const borderMatLeft = new THREE.MeshBasicMaterial({ color: 0x00f3ff, side: THREE.DoubleSide });
    this.leftBorderMesh = new THREE.Mesh(this.leftBorderGeom, borderMatLeft);
    this.scene.add(this.leftBorderMesh);

    // Right Border Mesh
    this.rightBorderGeom.setAttribute('position', new THREE.BufferAttribute(rBorderPositions, 3));
    this.rightBorderGeom.setIndex(roadIndices);
    const borderMatRight = new THREE.MeshBasicMaterial({ color: 0xff007f, side: THREE.DoubleSide });
    this.rightBorderMesh = new THREE.Mesh(this.rightBorderGeom, borderMatRight);
    this.scene.add(this.rightBorderMesh);

    // Ground Side Grids (Synthwave wireframe terrain)
    const gridHelperLeft = new THREE.GridHelper(300, 30, 0xff007f, 0x3d0c4d);
    gridHelperLeft.position.set(-ROAD_WIDTH / 2 - 150, -1.5, -ROAD_LENGTH / 2);
    this.scene.add(gridHelperLeft);

    const gridHelperRight = new THREE.GridHelper(300, 30, 0x00f3ff, 0x0a3b5c);
    gridHelperRight.position.set(ROAD_WIDTH / 2 + 150, -1.5, -ROAD_LENGTH / 2);
    this.scene.add(gridHelperRight);

    // Road dashed lane stripes
    this.laneDashes = [];
    const dashGeom = new THREE.PlaneGeometry(0.2, 4.5);
    const dashMat = new THREE.MeshBasicMaterial({ color: 0x8855ff });

    for (let lane = 1; lane < LANE_COUNT; lane++) {
      const laneOffset = -ROAD_WIDTH / 2 + lane * LANE_WIDTH;
      for (let z = 15; z > -ROAD_LENGTH; z -= 11) {
        const dash = new THREE.Mesh(dashGeom, dashMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(laneOffset, 0.02, z);
        dash.laneOffset = laneOffset;
        this.scene.add(dash);
        this.laneDashes.push(dash);
      }
    }

    // Roadside Cyber Palm Trees / Pylons
    this.spawnRoadsideDecorations();

    // 3. Futuristic Cyber Tunnels with Solid Roofs
    this.buildTunnels();

    // Initial road and tunnel update
    this.updateRoad();
    this.updateTunnels(0);
  }

  spawnRoadsideDecorations() {
    for (let z = 10; z > -ROAD_LENGTH; z -= 25) {
      // Left side neon tower
      this.createPylon(-ROAD_WIDTH / 2 - 6, z, 0x00f3ff);
      // Right side neon tower
      this.createPylon(ROAD_WIDTH / 2 + 6, z, 0xff007f);
    }
  }

  createPylon(x, z, color) {
    const group = new THREE.Group();
    // Trunk / column
    const colGeom = new THREE.BoxGeometry(0.5, 12, 0.5);
    const colMat = new THREE.MeshStandardMaterial({ color: 0x1a0933, metalness: 0.8 });
    const col = new THREE.Mesh(colGeom, colMat);
    col.position.y = 6;
    group.add(col);

    // Glowing top ring
    const ringGeom = new THREE.TorusGeometry(1.2, 0.1, 8, 16);
    const ringMat = new THREE.MeshBasicMaterial({ color: color });
    const ring = new THREE.Mesh(ringGeom, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 11;
    group.add(ring);

    group.baseSideX = x;
    group.position.set(x, 0, z);
    this.scene.add(group);
    this.roadDecorations.push(group);
  }

  // --- CYBER TUNNEL SYSTEM WITH SOLID ROOF & OVERHEAD LIGHTS ---
  buildTunnels() {
    this.tunnelSegments = [];
    this.tunnelCycle = 750;   // Tunnel appears every 750 meters
    this.tunnelStart = 350;   // Enters tunnel at 350m
    this.tunnelLength = 200;  // 200 meters long
    const segCount = 14;
    const segLen = this.tunnelLength / segCount;

    // Materials
    const roofMat = new THREE.MeshStandardMaterial({
      color: 0x080417,
      roughness: 0.35,
      metalness: 0.85
    });
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x0d0624,
      roughness: 0.5,
      metalness: 0.8
    });
    const neonPink = new THREE.MeshBasicMaterial({ color: 0xff007f });
    const neonCyan = new THREE.MeshBasicMaterial({ color: 0x00f3ff });
    const neonYellow = new THREE.MeshBasicMaterial({ color: 0xffe600 });
    const archMat = new THREE.MeshStandardMaterial({
      color: 0x180a33,
      roughness: 0.2,
      metalness: 0.9
    });

    // Reusable Geometries
    const roofGeom = new THREE.BoxGeometry(ROAD_WIDTH + 3.0, 0.45, segLen + 0.3);
    const wallGeom = new THREE.BoxGeometry(0.7, 6.2, segLen + 0.3);
    const wallPipeGeom = new THREE.BoxGeometry(0.15, 0.15, segLen + 0.3);
    const centerLightGeom = new THREE.BoxGeometry(0.4, 0.15, segLen + 0.3);
    const sideLightGeom = new THREE.BoxGeometry(0.25, 0.1, segLen + 0.3);

    // Arch Rib Geometries
    const pillarGeom = new THREE.BoxGeometry(0.9, 6.4, 1.2);
    const lintelGeom = new THREE.BoxGeometry(ROAD_WIDTH + 3.4, 0.9, 1.2);
    const archTrimGeom = new THREE.BoxGeometry(ROAD_WIDTH + 3.6, 0.18, 1.25);
    const pillarTrimGeom = new THREE.BoxGeometry(0.18, 6.4, 1.25);

    for (let i = 0; i < segCount; i++) {
      const segGroup = new THREE.Group();
      const isEntrance = (i === 0);
      const isExit = (i === segCount - 1);

      // 1. SOLID OVERHEAD ROOF (Covers the road overhead!)
      const roof = new THREE.Mesh(roofGeom, roofMat);
      roof.position.set(0, 6.0, 0);
      segGroup.add(roof);

      // 2. CEILING NEON STRIP LIGHTS (running along underside of roof)
      // Center Hot Magenta Strip
      const centerLight = new THREE.Mesh(centerLightGeom, neonPink);
      centerLight.position.set(0, 5.75, 0);
      segGroup.add(centerLight);

      // Left Cyan Strip
      const leftLight = new THREE.Mesh(sideLightGeom, neonCyan);
      leftLight.position.set(-6.5, 5.75, 0);
      segGroup.add(leftLight);

      // Right Cyan Strip
      const rightLight = new THREE.Mesh(sideLightGeom, neonCyan);
      rightLight.position.set(6.5, 5.75, 0);
      segGroup.add(rightLight);

      // 3. SIDE CYBER WALLS
      // Left Wall
      const leftWall = new THREE.Mesh(wallGeom, wallMat);
      leftWall.position.set(-ROAD_WIDTH / 2 - 1.2, 3.1, 0);
      segGroup.add(leftWall);

      // Left Wall Conduit
      const leftPipe = new THREE.Mesh(wallPipeGeom, neonCyan);
      leftPipe.position.set(-ROAD_WIDTH / 2 - 0.75, 2.5, 0);
      segGroup.add(leftPipe);

      // Right Wall
      const rightWall = new THREE.Mesh(wallGeom, wallMat);
      rightWall.position.set(ROAD_WIDTH / 2 + 1.2, 3.1, 0);
      segGroup.add(rightWall);

      // Right Wall Conduit
      const rightPipe = new THREE.Mesh(wallPipeGeom, neonPink);
      rightPipe.position.set(ROAD_WIDTH / 2 + 0.75, 2.5, 0);
      segGroup.add(rightPipe);

      // 4. ARCHWAY RIB (at front edge of segment)
      const archGroup = new THREE.Group();
      archGroup.position.set(0, 0, segLen / 2);

      // Left Pillar
      const lPillar = new THREE.Mesh(pillarGeom, archMat);
      lPillar.position.set(-ROAD_WIDTH / 2 - 1.2, 3.2, 0);
      archGroup.add(lPillar);

      const lPillarTrim = new THREE.Mesh(pillarTrimGeom, isEntrance ? neonYellow : neonCyan);
      lPillarTrim.position.set(-ROAD_WIDTH / 2 - 0.7, 3.2, 0);
      archGroup.add(lPillarTrim);

      // Right Pillar
      const rPillar = new THREE.Mesh(pillarGeom, archMat);
      rPillar.position.set(ROAD_WIDTH / 2 + 1.2, 3.2, 0);
      archGroup.add(rPillar);

      const rPillarTrim = new THREE.Mesh(pillarTrimGeom, isEntrance ? neonYellow : neonPink);
      rPillarTrim.position.set(ROAD_WIDTH / 2 + 0.7, 3.2, 0);
      archGroup.add(rPillarTrim);

      // Overhead Roof Lintel Beam
      const lintel = new THREE.Mesh(lintelGeom, archMat);
      lintel.position.set(0, 6.3, 0);
      archGroup.add(lintel);

      const lintelTrim = new THREE.Mesh(archTrimGeom, isEntrance ? neonYellow : neonCyan);
      lintelTrim.position.set(0, 5.8, 0);
      archGroup.add(lintelTrim);

      // 5. GRAND PORTAL OVERHEAD SIGN on Entrance Arch!
      if (isEntrance) {
        const signBoardGeom = new THREE.BoxGeometry(14, 1.2, 0.4);
        const signBoardMat = new THREE.MeshStandardMaterial({ color: 0x080215, roughness: 0.2 });
        const signBoard = new THREE.Mesh(signBoardGeom, signBoardMat);
        signBoard.position.set(0, 7.5, 0);
        archGroup.add(signBoard);

        const signFrameGeom = new THREE.BoxGeometry(14.4, 1.4, 0.35);
        const signFrame = new THREE.Mesh(signFrameGeom, neonYellow);
        signFrame.position.set(0, 7.5, 0);
        archGroup.add(signFrame);

        // Flashing overhead portal beacon lights
        const beaconL = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.4, 0.5), neonPink);
        beaconL.position.set(-7.5, 7.5, 0);
        archGroup.add(beaconL);

        const beaconR = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.4, 0.5), neonPink);
        beaconR.position.set(7.5, 7.5, 0);
        archGroup.add(beaconR);
      }

      segGroup.add(archGroup);

      // Initial track distance
      segGroup.baseTrackZ = this.tunnelStart + i * segLen;
      segGroup.segIndex = i;

      this.scene.add(segGroup);
      this.tunnelSegments.push(segGroup);
    }
  }

  // --- DYNAMIC ROAD DEFORMATION (HILLS & TURNS) ---
  updateRoad() {
    if (!this.roadGeom) return;
    const pos = this.roadGeom.attributes.position.array;
    const lBorderPos = this.leftBorderGeom.attributes.position.array;
    const rBorderPos = this.rightBorderGeom.attributes.position.array;
    const segs = this.roadSegments;

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const z = 15 - t * (ROAD_LENGTH + 30);
      const curve = this.getRoadOffset(z);

      const idx = i * 2 * 3;
      // Road surface
      pos[idx + 0] = curve.x - ROAD_WIDTH / 2;
      pos[idx + 1] = curve.y;
      pos[idx + 2] = z;

      pos[idx + 3] = curve.x + ROAD_WIDTH / 2;
      pos[idx + 4] = curve.y;
      pos[idx + 5] = z;

      // Left Neon Curb (slanted 3D glowing rail)
      lBorderPos[idx + 0] = curve.x - ROAD_WIDTH / 2;
      lBorderPos[idx + 1] = curve.y + 0.05;
      lBorderPos[idx + 2] = z;

      lBorderPos[idx + 3] = curve.x - ROAD_WIDTH / 2 - 0.45;
      lBorderPos[idx + 4] = curve.y + 0.35;
      lBorderPos[idx + 5] = z;

      // Right Neon Curb
      rBorderPos[idx + 0] = curve.x + ROAD_WIDTH / 2;
      rBorderPos[idx + 1] = curve.y + 0.05;
      rBorderPos[idx + 2] = z;

      rBorderPos[idx + 3] = curve.x + ROAD_WIDTH / 2 + 0.45;
      rBorderPos[idx + 4] = curve.y + 0.35;
      rBorderPos[idx + 5] = z;
    }

    this.roadGeom.attributes.position.needsUpdate = true;
    this.roadGeom.computeVertexNormals();
    this.leftBorderGeom.attributes.position.needsUpdate = true;
    this.rightBorderGeom.attributes.position.needsUpdate = true;
  }

  // --- TUNNEL SCROLLING & POSITIONING ---
  updateTunnels(dt) {
    if (!this.tunnelSegments || this.tunnelSegments.length === 0) return;

    // Check if player is currently inside a tunnel
    const cycleDist = (this.distance % this.tunnelCycle);
    const currentlyInTunnel = (cycleDist >= this.tunnelStart - 5 && cycleDist <= this.tunnelStart + this.tunnelLength + 5);

    if (currentlyInTunnel !== this.inTunnel) {
      this.inTunnel = currentlyInTunnel;
      if (this.tunnelAlert) {
        if (this.inTunnel) {
          this.tunnelAlert.classList.remove('hidden');
        } else {
          this.tunnelAlert.classList.add('hidden');
        }
      }
    }

    // Update position and curvature of each tunnel segment
    this.tunnelSegments.forEach(seg => {
      let relZ = -(seg.baseTrackZ - this.distance);
      // Recycle forward when passed behind camera
      while (relZ > 40) {
        seg.baseTrackZ += this.tunnelCycle;
        relZ = -(seg.baseTrackZ - this.distance);
      }
      // Wrap back if jumped (e.g. game restart)
      while (relZ < -ROAD_LENGTH - 100) {
        seg.baseTrackZ -= this.tunnelCycle;
        relZ = -(seg.baseTrackZ - this.distance);
      }

      if (relZ > -ROAD_LENGTH - 30 && relZ < 40) {
        seg.visible = true;
        const curve = this.getRoadOffset(relZ);
        seg.position.set(curve.x, curve.y, relZ);
        seg.rotation.x = curve.pitch;
        seg.rotation.y = curve.yaw;
        seg.rotation.z = curve.roll;
      } else {
        seg.visible = false;
      }
    });
  }

  // --- PLAYER 3D SPORTS CAR ---
  buildPlayerCar() {
    this.car = new THREE.Group();

    // 1. Sleek Chassis Body
    const bodyGeom = new THREE.BoxGeometry(2.1, 0.5, 4.4);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x0c0721,
      roughness: 0.2,
      metalness: 0.9
    });
    const body = new THREE.Mesh(bodyGeom, bodyMat);
    body.position.y = 0.45;
    this.car.add(body);

    // 2. Cockpit Canopy (Tinted Glass)
    const cabinGeom = new THREE.BoxGeometry(1.5, 0.45, 2.0);
    const cabinMat = new THREE.MeshStandardMaterial({
      color: 0x00f3ff,
      roughness: 0.1,
      metalness: 0.5,
      transparent: true,
      opacity: 0.85
    });
    const cabin = new THREE.Mesh(cabinGeom, cabinMat);
    cabin.position.set(0, 0.85, -0.2);
    this.car.add(cabin);

    // 3. Front Wedge Hood
    const hoodGeom = new THREE.BoxGeometry(1.9, 0.25, 1.2);
    const hood = new THREE.Mesh(hoodGeom, bodyMat);
    hood.position.set(0, 0.4, -1.8);
    this.car.add(hood);

    // 4. Rear Spoiler
    const spoilerWingGeom = new THREE.BoxGeometry(2.0, 0.08, 0.4);
    const spoilerMat = new THREE.MeshStandardMaterial({ color: 0xff007f });
    const spoilerWing = new THREE.Mesh(spoilerWingGeom, spoilerMat);
    spoilerWing.position.set(0, 1.05, 1.8);
    this.car.add(spoilerWing);

    const spoilerStandL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.1), bodyMat);
    spoilerStandL.position.set(-0.7, 0.8, 1.8);
    const spoilerStandR = spoilerStandL.clone();
    spoilerStandR.position.x = 0.7;
    this.car.add(spoilerStandL);
    this.car.add(spoilerStandR);

    // 5. LED Headlights & Taillights
    const headMat = new THREE.MeshBasicMaterial({ color: 0x00f3ff });
    const headL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.1), headMat);
    headL.position.set(-0.7, 0.45, -2.2);
    const headR = headL.clone();
    headR.position.x = 0.7;
    this.car.add(headL);
    this.car.add(headR);

    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff007f });
    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.1), tailMat);
    tailL.position.set(-0.6, 0.55, 2.2);
    const tailR = tailL.clone();
    tailR.position.x = 0.6;
    this.car.add(tailL);
    this.car.add(tailR);

    // 6. Dual Exhaust Thrusters (For Nitro Flame)
    const exhaustGeom = new THREE.CylinderGeometry(0.15, 0.15, 0.3, 16);
    const exhaustMat = new THREE.MeshBasicMaterial({ color: 0xff5500 });
    this.exhaustL = new THREE.Mesh(exhaustGeom, exhaustMat);
    this.exhaustL.rotation.x = Math.PI / 2;
    this.exhaustL.position.set(-0.35, 0.35, 2.25);
    this.exhaustR = this.exhaustL.clone();
    this.exhaustR.position.x = 0.35;
    this.car.add(this.exhaustL);
    this.car.add(this.exhaustR);

    // 7. Neon Underglow Light
    this.underglowLight = new THREE.PointLight(0x00f3ff, 2.0, 6);
    this.underglowLight.position.set(0, 0.1, 0);
    this.car.add(this.underglowLight);

    // 8. BIG VISIBLE WHEELS WITH ALLOY SPOKES & BRAKE CALIPERS
    this.wheels = [];
    const tireGeom = new THREE.CylinderGeometry(0.48, 0.48, 0.42, 24);
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x1a1a1e,
      roughness: 0.9,
      metalness: 0.1
    });

    const rimHubGeom = new THREE.CylinderGeometry(0.34, 0.34, 0.44, 16);
    const rimHubMat = new THREE.MeshStandardMaterial({
      color: 0xd4d4d8,
      metalness: 0.95,
      roughness: 0.15
    });

    const spokeGeom = new THREE.BoxGeometry(0.08, 0.58, 0.45);
    const spokeMat = new THREE.MeshBasicMaterial({ color: 0x00f3ff });

    const caliperGeom = new THREE.BoxGeometry(0.14, 0.24, 0.22);
    const caliperMat = new THREE.MeshBasicMaterial({ color: 0xff0044 });

    const fenderGeom = new THREE.BoxGeometry(0.44, 0.12, 0.85);
    const fenderMat = new THREE.MeshStandardMaterial({
      color: 0x1f1147,
      metalness: 0.8,
      roughness: 0.3
    });

    const wheelPositions = [
      [-1.25, 0.44, -1.35], // Front Left
      [1.25, 0.44, -1.35],  // Front Right
      [-1.25, 0.44, 1.35],  // Rear Left
      [1.25, 0.44, 1.35]    // Rear Right
    ];

    wheelPositions.forEach(([x, y, z]) => {
      // 1. Aerodynamic Wheel Fender Arch above tire
      const fender = new THREE.Mesh(fenderGeom, fenderMat);
      fender.position.set(x * 0.92, y + 0.38, z);
      this.car.add(fender);

      // Glowing fender accent stripe
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.04, 0.82),
        new THREE.MeshBasicMaterial({ color: 0x00f3ff })
      );
      stripe.position.set(x * 1.05, y + 0.42, z);
      this.car.add(stripe);

      // 2. Fixed Brake Caliper (stays upright while wheel spins)
      const caliper = new THREE.Mesh(caliperGeom, caliperMat);
      caliper.position.set(x * 0.94, y + 0.18, z);
      this.car.add(caliper);

      // 3. Wheel Assembly (Mount steers on Y, inner roll spins on X)
      const mount = new THREE.Group();
      mount.position.set(x, y, z);

      const roll = new THREE.Group();

      // Outer Rubber Tire
      const tire = new THREE.Mesh(tireGeom, tireMat);
      tire.rotation.z = Math.PI / 2;
      roll.add(tire);

      // Silver Alloy Rim Hub
      const rimHub = new THREE.Mesh(rimHubGeom, rimHubMat);
      rimHub.rotation.z = Math.PI / 2;
      roll.add(rimHub);

      // Glowing Neon Spokes (Cross Pattern)
      const spoke1 = new THREE.Mesh(spokeGeom, spokeMat);
      const spoke2 = new THREE.Mesh(spokeGeom, spokeMat);
      spoke2.rotation.x = Math.PI / 2;
      const spoke3 = new THREE.Mesh(spokeGeom, spokeMat);
      spoke3.rotation.x = Math.PI / 4;
      roll.add(spoke1);
      roll.add(spoke2);
      roll.add(spoke3);

      mount.add(roll);
      this.car.add(mount);
      this.wheels.push({ mount, roll });
    });

    this.car.position.set(0, 0, 0);
    this.scene.add(this.car);
  }

  // --- PLAYER 2 CAR (Magenta / Pink variant) ---
  buildP2Car() {
    this.car2 = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0c0721, roughness: 0.2, metalness: 0.9 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.5, 4.4), bodyMat);
    body.position.y = 0.45;
    this.car2.add(body);

    // Cockpit — magenta tint
    const cabinMat = new THREE.MeshStandardMaterial({
      color: 0xff007f, roughness: 0.1, metalness: 0.5, transparent: true, opacity: 0.85
    });
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 2.0), cabinMat);
    cabin.position.set(0, 0.85, -0.2);
    this.car2.add(cabin);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.25, 1.2), bodyMat);
    hood.position.set(0, 0.4, -1.8);
    this.car2.add(hood);

    // Rear Spoiler — cyan (inverted colors)
    const spoilerWing = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x00f3ff }));
    spoilerWing.position.set(0, 1.05, 1.8);
    this.car2.add(spoilerWing);

    // Headlights — magenta
    const headMat = new THREE.MeshBasicMaterial({ color: 0xff007f });
    const headL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.1), headMat);
    headL.position.set(-0.7, 0.45, -2.2);
    const headR = headL.clone(); headR.position.x = 0.7;
    this.car2.add(headL); this.car2.add(headR);

    // Taillights — cyan
    const tailMat = new THREE.MeshBasicMaterial({ color: 0x00f3ff });
    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.1), tailMat);
    tailL.position.set(-0.6, 0.55, 2.2);
    const tailR = tailL.clone(); tailR.position.x = 0.6;
    this.car2.add(tailL); this.car2.add(tailR);

    // Underglow — magenta
    const underglow2 = new THREE.PointLight(0xff007f, 1.8, 6);
    underglow2.position.set(0, 0.1, 0);
    this.car2.add(underglow2);

    // Wheels
    this.wheels2 = [];
    const tireGeom2 = new THREE.CylinderGeometry(0.48, 0.48, 0.42, 24);
    const tireMat2 = new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 0.9, metalness: 0.1 });
    const rimMat2 = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.95, roughness: 0.15 });
    const spokeMat2 = new THREE.MeshBasicMaterial({ color: 0xff007f });
    const wheelPositions2 = [
      [-1.25, 0.44, -1.35], [1.25, 0.44, -1.35],
      [-1.25, 0.44, 1.35],  [1.25, 0.44, 1.35]
    ];
    wheelPositions2.forEach(([x, y, z]) => {
      const mount = new THREE.Group();
      mount.position.set(x, y, z);
      const roll = new THREE.Group();
      const tire = new THREE.Mesh(tireGeom2, tireMat2);
      tire.rotation.z = Math.PI / 2;
      roll.add(tire);
      const rimHub = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.44, 16), rimMat2);
      rimHub.rotation.z = Math.PI / 2;
      roll.add(rimHub);
      const spoke1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.45), spokeMat2);
      const spoke2b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.45), spokeMat2);
      spoke2b.rotation.x = Math.PI / 2;
      roll.add(spoke1); roll.add(spoke2b);
      mount.add(roll);
      this.car2.add(mount);
      this.wheels2.push({ mount, roll });
    });

    this.car2.position.set(3, 0, 0);
    this.car2.visible = false; // Hidden until local MP starts
    this.scene.add(this.car2);
  }

  // --- GHOST CAR (semi-transparent purple for online mode) ---
  buildGhostCar() {
    this.ghostCar = new THREE.Group();

    const ghostMat = new THREE.MeshStandardMaterial({
      color: 0x9900cc, roughness: 0.3, metalness: 0.6, transparent: true, opacity: 0.55
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.5, 4.4), ghostMat);
    body.position.y = 0.45;
    this.ghostCar.add(body);

    const cabinMat = new THREE.MeshStandardMaterial({
      color: 0xaa00ff, roughness: 0.1, metalness: 0.5, transparent: true, opacity: 0.5
    });
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 2.0), cabinMat);
    cabin.position.set(0, 0.85, -0.2);
    this.ghostCar.add(cabin);

    const glowMat = new THREE.MeshBasicMaterial({ color: 0xaa00ff, transparent: true, opacity: 0.7 });
    const ghostHeadL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.1), glowMat);
    ghostHeadL.position.set(-0.7, 0.45, -2.2);
    const ghostHeadR = ghostHeadL.clone(); ghostHeadR.position.x = 0.7;
    this.ghostCar.add(ghostHeadL); this.ghostCar.add(ghostHeadR);

    const ghostGlow = new THREE.PointLight(0xaa00ff, 1.5, 7);
    ghostGlow.position.set(0, 0.5, 0);
    this.ghostCar.add(ghostGlow);

    this.ghostCar.position.set(-3, 0, -5);
    this.ghostCar.visible = false; // Hidden until online race
    this.scene.add(this.ghostCar);
  }

  // --- TRAFFIC CAR BUILDER (WITH 4 VISIBLE SPINNING WHEELS) ---
  createTrafficCar(colorHex) {
    const carGroup = new THREE.Group();
    const wheels = [];

    // 1. Aerodynamic Body
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.55, 4.0),
      new THREE.MeshStandardMaterial({ color: 0x120826, metalness: 0.8, roughness: 0.3 })
    );
    body.position.y = 0.45;
    carGroup.add(body);

    // 2. Tinted Cabin
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.45, 1.8),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.1, metalness: 0.5 })
    );
    cabin.position.set(0, 0.85, -0.1);
    carGroup.add(cabin);

    // 3. Glowing LED Headlights
    const headMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const headL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, 0.1), headMat);
    headL.position.set(-0.65, 0.45, -2.02);
    const headR = headL.clone();
    headR.position.x = 0.65;
    carGroup.add(headL);
    carGroup.add(headR);

    // 4. Glowing Taillights
    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.14, 0.1),
      new THREE.MeshBasicMaterial({ color: colorHex })
    );
    tail.position.set(0, 0.5, 2.02);
    carGroup.add(tail);

    // 5. FOUR BIG WIDE WHEELS (SPINNING & VISIBLE)
    const tTireGeom = new THREE.CylinderGeometry(0.46, 0.46, 0.38, 20);
    const tTireMat = new THREE.MeshStandardMaterial({ color: 0x1c1c22, roughness: 0.9 });
    const tHubMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.9, roughness: 0.2 });
    const tSpokeMat = new THREE.MeshBasicMaterial({ color: colorHex });

    const wheelPositions = [
      [-1.22, 0.44, -1.25], // Front Left
      [1.22, 0.44, -1.25],  // Front Right
      [-1.22, 0.44, 1.25],  // Rear Left
      [1.22, 0.44, 1.25]    // Rear Right
    ];

    wheelPositions.forEach(([x, y, z]) => {
      // Flared wheel fender arch
      const fender = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.1, 0.8),
        new THREE.MeshStandardMaterial({ color: 0x1f1147, metalness: 0.8 })
      );
      fender.position.set(x * 0.92, y + 0.36, z);
      carGroup.add(fender);

      // Rotating Wheel
      const wGroup = new THREE.Group();

      const tire = new THREE.Mesh(tTireGeom, tTireMat);
      tire.rotation.z = Math.PI / 2;
      wGroup.add(tire);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.40, 12), tHubMat);
      hub.rotation.z = Math.PI / 2;
      wGroup.add(hub);

      // Star spokes in car's theme color
      const spokeA = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.41), tSpokeMat);
      const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.41), tSpokeMat);
      spokeB.rotation.x = Math.PI / 2;
      wGroup.add(spokeA);
      wGroup.add(spokeB);

      wGroup.position.set(x, y, z);
      carGroup.add(wGroup);
      wheels.push(wGroup);
    });

    return { group: carGroup, wheels };
  }

  // --- COLLECTIBLE 3D GOLDEN COINS ---
  createCoinMesh() {
    const coinGroup = new THREE.Group();

    // 1. Main Golden Coin Disc
    const discGeom = new THREE.CylinderGeometry(0.75, 0.75, 0.16, 32);
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd700,
      metalness: 0.9,
      roughness: 0.2,
      emissive: 0xffaa00,
      emissiveIntensity: 0.35
    });
    const disc = new THREE.Mesh(discGeom, goldMat);
    disc.rotation.x = Math.PI / 2; // Face forward upright
    coinGroup.add(disc);

    // 2. Shiny Outer Rim
    const rimGeom = new THREE.TorusGeometry(0.75, 0.06, 12, 32);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xfffa65,
      metalness: 0.95,
      roughness: 0.1,
      emissive: 0xffa500,
      emissiveIntensity: 0.5
    });
    const rim = new THREE.Mesh(rimGeom, rimMat);
    coinGroup.add(rim);

    // 3. Embossed Star Center
    const starGeom = new THREE.OctahedronGeometry(0.28, 0);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const star = new THREE.Mesh(starGeom, starMat);
    coinGroup.add(star);

    coinGroup.position.y = 1.0;
    return coinGroup;
  }

  // --- INPUT CONTROLS ---
  setupInputs() {
    window.addEventListener('keydown', (e) => {
      if (this.state === 'START' && (e.key === 'Enter' || e.code === 'Space')) {
        this.startGame();
        return;
      }
      if (this.state === 'GAMEOVER') {
        // Prevent accidental instant restart if Space was being held down
        if ((e.key === 'Enter' || e.code === 'Space') && Date.now() - this.crashTime > 600) {
          this.restartGame();
        }
        return;
      }

      // --- P2 controls in LOCAL mode (Arrow keys + Enter) ---
      if (this.gameMode === 'LOCAL' && this.state === 'PLAYING') {
        if (e.key === 'ArrowLeft')  { this.p2keys.left  = true; e.preventDefault(); return; }
        if (e.key === 'ArrowRight') { this.p2keys.right = true; e.preventDefault(); return; }
        if (e.key === 'ArrowUp')    { this.p2keys.up    = true; e.preventDefault(); return; }
        if (e.key === 'ArrowDown')  { this.p2keys.down  = true; e.preventDefault(); return; }
        if (e.key === 'Enter')      { this.p2keys.nitro = true; e.preventDefault(); return; }
      }

      // --- P1 controls (WASD + Space; in SOLO mode arrows also work for P1) ---
      if (this.gameMode !== 'LOCAL') {
        if (e.key === 'ArrowLeft')  this.keys.left  = true;
        if (e.key === 'ArrowRight') this.keys.right = true;
        if (e.key === 'ArrowUp')    this.keys.up    = true;
        if (e.key === 'ArrowDown')  this.keys.down  = true;
      }
      if (e.key === 'a' || e.key === 'A') this.keys.left  = true;
      if (e.key === 'd' || e.key === 'D') this.keys.right = true;
      if (e.key === 'w' || e.key === 'W') this.keys.up    = true;
      if (e.key === 's' || e.key === 'S') this.keys.down  = true;
      if (e.code === 'Space') {
        this.keys.nitro = true;
        e.preventDefault();
      }
      if (e.key === 'c' || e.key === 'C') {
        this.toggleCamera();
      }
    });

    window.addEventListener('keyup', (e) => {
      // P2 key releases
      if (e.key === 'ArrowLeft')  { this.p2keys.left  = false; if (this.gameMode === 'LOCAL') return; }
      if (e.key === 'ArrowRight') { this.p2keys.right = false; if (this.gameMode === 'LOCAL') return; }
      if (e.key === 'ArrowUp')    { this.p2keys.up    = false; if (this.gameMode === 'LOCAL') return; }
      if (e.key === 'ArrowDown')  { this.p2keys.down  = false; if (this.gameMode === 'LOCAL') return; }
      if (e.key === 'Enter')      { this.p2keys.nitro = false; }

      // P1 key releases
      if (e.key === 'ArrowLeft'  && this.gameMode !== 'LOCAL') this.keys.left  = false;
      if (e.key === 'ArrowRight' && this.gameMode !== 'LOCAL') this.keys.right = false;
      if (e.key === 'ArrowUp'    && this.gameMode !== 'LOCAL') this.keys.up    = false;
      if (e.key === 'ArrowDown'  && this.gameMode !== 'LOCAL') this.keys.down  = false;
      if (e.key === 'a' || e.key === 'A') this.keys.left  = false;
      if (e.key === 'd' || e.key === 'D') this.keys.right = false;
      if (e.key === 'w' || e.key === 'W') this.keys.up    = false;
      if (e.key === 's' || e.key === 'S') this.keys.down  = false;
      if (e.code === 'Space') this.keys.nitro = false;
    });

    // Touch controls for mobile / tablet
    const bindTouch = (id, keyName) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('touchstart', (e) => { e.preventDefault(); this.keys[keyName] = true; });
      btn.addEventListener('touchend', (e) => { e.preventDefault(); this.keys[keyName] = false; });
      btn.addEventListener('mousedown', () => { this.keys[keyName] = true; });
      btn.addEventListener('mouseup', () => { this.keys[keyName] = false; });
      btn.addEventListener('mouseleave', () => { this.keys[keyName] = false; });
    };

    bindTouch('touchLeft', 'left');
    bindTouch('touchRight', 'right');
    bindTouch('touchNitro', 'nitro');
  }

  setupUI() {
    const safeOn = (id, event, handler) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener(event, handler);
    };

    safeOn('startBtn', 'click', (e) => {
      e.preventDefault();
      this.startGame();
    });
    safeOn('restartBtn', 'click', (e) => {
      e.preventDefault();
      this.restartGame();
    });

    safeOn('openGarageBtn', 'click', (e) => {
      e.preventDefault();
      this.openGarage();
    });
    safeOn('garageFromGameoverBtn', 'click', (e) => {
      e.preventDefault();
      this.openGarage();
    });
    safeOn('closeGarageBtn', 'click', (e) => {
      e.preventDefault();
      this.closeGarage();
    });

    // Multiplayer buttons on start screen
    safeOn('openLocalMPBtn', 'click', (e) => {
      e.preventDefault();
      this.openMPScreen('local');
    });
    safeOn('openOnlineBtn', 'click', (e) => {
      e.preventDefault();
      this.openMPScreen('online');
    });

    // Multiplayer screen tabs & actions
    safeOn('tabLocal', 'click', (e) => {
      e.preventDefault();
      this.switchMPTab('local');
    });
    safeOn('tabOnline', 'click', (e) => {
      e.preventDefault();
      this.switchMPTab('online');
    });
    safeOn('startLocalRaceBtn', 'click', (e) => {
      e.preventDefault();
      this.startLocalMultiplayer();
    });
    safeOn('hostRoomBtn', 'click', (e) => {
      e.preventDefault();
      if (this.onlineRace) this.onlineRace.hostRoom();
    });
    safeOn('joinRoomBtn', 'click', (e) => {
      e.preventDefault();
      this.doJoinRoom();
    });
    safeOn('closeMpBtn', 'click', (e) => {
      e.preventDefault();
      this.closeMPScreen();
    });

    // Create the OnlineRace manager safely
    try {
      if (typeof OnlineRace !== 'undefined') {
        this.onlineRace = new OnlineRace(this);
      }
    } catch (e) {
      console.warn('OnlineRace init notice:', e);
    }

    safeOn('soundToggleBtn', 'click', () => {
      let isMuted = false;
      if (window.soundEngine && window.soundEngine.toggleMute) {
        try {
          isMuted = window.soundEngine.toggleMute();
        } catch (e) {}
      }
      const soundIcon = document.getElementById('soundIcon');
      if (soundIcon) {
        soundIcon.setAttribute('data-lucide', isMuted ? 'volume-x' : 'volume-2');
      }
      if (typeof lucide !== 'undefined' && lucide.createIcons) {
        try { lucide.createIcons(); } catch (e) {}
      }
    });

    safeOn('camToggleBtn', 'click', () => {
      this.toggleCamera();
    });

    if (this.highScoreDisplay) {
      this.highScoreDisplay.textContent = this.highScore;
    }

    if (typeof lucide !== 'undefined' && lucide.createIcons) {
      try { lucide.createIcons(); } catch (e) {}
    }
  }

  toggleCamera() {
    this.cameraMode = (this.cameraMode + 1) % 2;
  }

  // --- MULTIPLAYER SCREEN MANAGEMENT ---
  openMPScreen(tab) {
    document.getElementById('startScreen').classList.add('hidden');
    document.getElementById('multiplayerScreen').classList.remove('hidden');
    this.switchMPTab(tab || 'local');
  }

  closeMPScreen() {
    document.getElementById('multiplayerScreen').classList.add('hidden');
    document.getElementById('startScreen').classList.remove('hidden');
  }

  switchMPTab(tab) {
    const localPanel  = document.getElementById('mpLocalPanel');
    const onlinePanel = document.getElementById('mpOnlinePanel');
    const tabLocal    = document.getElementById('tabLocal');
    const tabOnline   = document.getElementById('tabOnline');
    if (tab === 'local') {
      localPanel.classList.remove('hidden');
      onlinePanel.classList.add('hidden');
      tabLocal.classList.add('active');
      tabOnline.classList.remove('active');
    } else {
      localPanel.classList.add('hidden');
      onlinePanel.classList.remove('hidden');
      tabLocal.classList.remove('active');
      tabOnline.classList.add('active');
    }
  }

  doJoinRoom() {
    const input = document.getElementById('roomCodeInput');
    if (input) this.onlineRace.joinRoom(input.value);
  }

  // --- LOCAL MULTIPLAYER START ---
  startLocalMultiplayer() {
    this.gameMode = 'LOCAL';
    document.getElementById('multiplayerScreen').classList.add('hidden');

    // Reset P2 state
    this.p2crashed = false;
    this.p2score = 0;
    this.p2carX = 3;
    this.p2lateralVelocity = 0;
    this.p2speed = this.baseSpeed;
    this.p2nitro = this.nitroMax;
    this.p2carRoll = 0;
    this.p2carYaw = 0;
    this.p2carPitch = 0;
    this.p2steerAngle = 0;
    Object.keys(this.p2keys).forEach(k => this.p2keys[k] = false);

    // Show P2 car
    if (this.car2) {
      this.car2.visible = true;
      this.car2.position.set(3, 0, 0);
      this.car2.rotation.set(0, 0, 0);
    }

    // Show P2 HUD
    const p2Hud = document.getElementById('p2Hud');
    if (p2Hud) p2Hud.classList.remove('hidden');

    this.startGame();
  }

  // --- ONLINE RACE START ---
  startOnlineRace(isHost) {
    this.gameMode = 'ONLINE';
    this.ghostCrashed = false;
    this.ghostCarX = isHost ? -3 : 3;

    // Show ghost car
    if (this.ghostCar) {
      this.ghostCar.visible = true;
      this.ghostCar.position.set(this.ghostCarX, 0, -5);
    }

    document.getElementById('multiplayerScreen').classList.add('hidden');
    this.startGame();
  }

  // Show a winner overlay banner
  showWinnerOverlay(text, color) {
    const overlay = document.getElementById('winnerOverlay');
    const textEl  = document.getElementById('winnerText');
    if (!overlay || !textEl) return;
    textEl.textContent = text;
    textEl.style.color = color || '#00f3ff';
    textEl.style.textShadow = `0 0 30px ${color || '#00f3ff'}, 0 0 60px ${color || '#00f3ff'}`;
    overlay.classList.remove('hidden');
  }

  hideWinnerOverlay() {
    const overlay = document.getElementById('winnerOverlay');
    if (overlay) overlay.classList.add('hidden');
  }

  startGame() {
    this.state = 'PLAYING';
    this.startScreen.classList.add('hidden');
    this.gameOverScreen.classList.add('hidden');
    this.hud.classList.remove('hidden');
    this.hideWinnerOverlay();

    this.score = 0;
    this.distance = 0;
    this.shardsCount = 0;
    this.multiplier = 1.0;
    this.speed = this.baseSpeed;
    this.nitro = this.nitroMax;
    this.maxSpeedAchieved = this.speed;

    // In SOLO/ONLINE: P1 starts centered; in LOCAL: P1 starts at -1.5 offset, P2 at +3
    const p1StartX = (this.gameMode === 'LOCAL') ? -1.5 : 0;
    this.car.position.set(p1StartX, 0, 0);
    this.car.rotation.set(0, 0, 0);
    this.carX = p1StartX;
    this.lateralVelocity = 0;
    this.carRoll = 0;
    this.carYaw = 0;
    this.carPitch = 0;
    this.steerAngle = 0;

    // Tunnel & Road State
    this.inTunnel = false;
    if (this.tunnelAlert) this.tunnelAlert.classList.add('hidden');
    if (this.tunnelSegments && this.tunnelSegments.length > 0) {
      const segLen = this.tunnelLength / this.tunnelSegments.length;
      this.tunnelSegments.forEach((seg, i) => {
        seg.baseTrackZ = this.tunnelStart + i * segLen;
      });
    }

    // Hide P2 / ghost if switching back to solo
    if (this.gameMode === 'SOLO') {
      if (this.car2)     this.car2.visible     = false;
      if (this.ghostCar) this.ghostCar.visible  = false;
      const p2Hud = document.getElementById('p2Hud');
      if (p2Hud) p2Hud.classList.add('hidden');
    }

    // Clear dynamic objects
    this.traffic.forEach(t => this.scene.remove(t.mesh));
    this.traffic = [];
    this.shards.forEach(s => this.scene.remove(s.mesh));
    this.shards = [];

    // Spawn initial entities ahead
    for (let i = 0; i < 6; i++) {
      this.spawnTraffic(-60 - i * 40);
    }
    for (let i = 0; i < 4; i++) {
      this.spawnShard(-40 - i * 60);
    }

    if (window.soundEngine && window.soundEngine.startAudio) {
      try { window.soundEngine.startAudio(); } catch (e) {}
    }
  }

  restartGame() {
    // On restart from gameover, go back to SOLO mode
    this.gameMode = 'SOLO';
    if (this.onlineRace) this.onlineRace.cleanup();
    if (this.car2)     this.car2.visible     = false;
    if (this.ghostCar) this.ghostCar.visible  = false;
    const p2Hud = document.getElementById('p2Hud');
    if (p2Hud) p2Hud.classList.add('hidden');
    this.startGame();
  }

  triggerCrash() {
    if (this.state === 'GAMEOVER') return;
    this.state = 'GAMEOVER';
    this.crashTime = Date.now();
    if (window.soundEngine) {
      try { window.soundEngine.playCrash(); } catch (e) {}
      try { window.soundEngine.stopAudio(); } catch (e) {}
    }

    // Trigger Camera Shake & Crash Particles
    this.cameraShake = 1.2;
    this.spawnCrashExplosion(this.car.position);

    // --- MULTIPLAYER CRASH HANDLING ---
    if (this.gameMode === 'LOCAL') {
      if (this.p2crashed) {
        // Both crashed → draw
        this.showWinnerOverlay('💥 DRAW!', '#ffe600');
      } else {
        // P1 crashed, P2 wins
        this.showWinnerOverlay('🏆 P2 WINS!', '#ff007f');
      }
      setTimeout(() => { this.hideWinnerOverlay(); this._showGameOver(); }, 3000);
      return;
    }

    if (this.gameMode === 'ONLINE') {
      this.showWinnerOverlay('💀 YOU LOSE', '#ff007f');
      // Signal crash to peer
      if (this.onlineRace) this.onlineRace.sendState();
      setTimeout(() => { this.hideWinnerOverlay(); this._showGameOver(); }, 3000);
      return;
    }

    // SOLO crash — show game over immediately
    this._showGameOver();
  }

  _showGameOver() {
    // Check High Score
    const isNewRecord = this.score > this.highScore;
    if (isNewRecord) {
      this.highScore = Math.floor(this.score);
      try { localStorage.setItem('cyberdrift_high', this.highScore); } catch (e) {}
    }

    // Populate Game Over stats
    const finalScoreEl = document.getElementById('finalScore');
    if (finalScoreEl) finalScoreEl.textContent = Math.floor(this.score);
    const maxSpeedEl = document.getElementById('maxSpeed');
    if (maxSpeedEl) maxSpeedEl.textContent = `${Math.floor(this.maxSpeedAchieved)} KM/H`;
    const shardsColEl = document.getElementById('shardsCollected');
    if (shardsColEl) shardsColEl.textContent = this.shardsCount;
    const distEl = document.getElementById('distanceTraveled');
    if (distEl) distEl.textContent = `${Math.floor(this.distance)} M`;

    const recordNotice = document.getElementById('newHighScoreNotice');
    if (recordNotice) {
      if (isNewRecord) {
        recordNotice.classList.remove('hidden');
      } else {
        recordNotice.classList.add('hidden');
      }
    }

    // Hide P2 HUD
    const p2Hud = document.getElementById('p2Hud');
    if (p2Hud) p2Hud.classList.add('hidden');

    this.hud.classList.add('hidden');
    this.gameOverScreen.classList.remove('hidden');
    if (typeof lucide !== 'undefined' && lucide.createIcons) {
      try { lucide.createIcons(); } catch (e) {}
    }
  }

  // --- P2 CRASH (LOCAL mode) ---
  triggerP2Crash() {
    if (this.p2crashed) return;
    this.p2crashed = true;
    this.cameraShake = 0.6;
    this.spawnCrashExplosion(this.car2.position);

    if (this.state !== 'PLAYING') return;

    this.showWinnerOverlay('🏆 P1 WINS!', '#00f3ff');
    // End the game after the banner
    this.state = 'GAMEOVER';
    this.crashTime = Date.now();
    if (window.soundEngine) {
      try { window.soundEngine.playCrash(); } catch (e) {}
      try { window.soundEngine.stopAudio(); } catch (e) {}
    }
    setTimeout(() => { this.hideWinnerOverlay(); this._showGameOver(); }, 3000);
  }

  // --- GHOST CAR POSITION UPDATE (called by OnlineRace on data receive) ---
  updateGhostCar(data) {
    if (!data) return;

    // If opponent crashed and we're still going → we win
    if (data.crashed && this.state === 'PLAYING' && this.gameMode === 'ONLINE') {
      this.showWinnerOverlay('🏆 YOU WIN!', '#00ff88');
      setTimeout(() => {
        this.hideWinnerOverlay();
        // End game gracefully (no crash for us — just show game over with our score)
        this.state = 'GAMEOVER';
        this.crashTime = Date.now();
        window.soundEngine.stopAudio();
        this._showGameOver();
      }, 3000);
      return;
    }

    // Smoothly lerp ghost car X position
    if (this.ghostCar && this.ghostCar.visible) {
      const targetX = data.x !== undefined ? data.x : this.ghostCarX;
      this.ghostCarX = THREE.MathUtils.lerp(this.ghostCarX, targetX, 0.18);
      this.ghostCar.position.x = this.ghostCarX;
    }
  }

  spawnTraffic(zPos) {
    const laneIdx = Math.floor(Math.random() * LANE_COUNT);
    const laneX = -ROAD_WIDTH / 2 + (laneIdx + 0.5) * LANE_WIDTH;

    const neonColors = [0xff007f, 0x00f3ff, 0xffaa00, 0x00ff88, 0xaa00ff];
    const pickedColor = neonColors[Math.floor(Math.random() * neonColors.length)];

    const { group: mesh, wheels } = this.createTrafficCar(pickedColor);
    const curve = this.getRoadOffset(zPos);
    mesh.position.set(laneX + curve.x, curve.y, zPos);
    mesh.rotation.x = curve.pitch;
    mesh.rotation.y = curve.yaw;
    mesh.rotation.z = curve.roll;
    this.scene.add(mesh);

    // Traffic travels forward (slower than player)
    const trafficSpeed = 60 + Math.random() * 40;
    this.traffic.push({ mesh, wheels, speed: trafficSpeed, laneIdx, laneX });
  }

  spawnShard(zPos) {
    const laneIdx = Math.floor(Math.random() * LANE_COUNT);
    const laneX = -ROAD_WIDTH / 2 + (laneIdx + 0.5) * LANE_WIDTH;

    const mesh = this.createCoinMesh();
    const curve = this.getRoadOffset(zPos);
    mesh.position.set(laneX + curve.x, curve.y + 1.0, zPos);
    mesh.rotation.x = curve.pitch;
    mesh.rotation.z = curve.roll;
    this.scene.add(mesh);

    this.shards.push({ mesh, laneX });
  }

  spawnCrashExplosion(pos) {
    for (let i = 0; i < 40; i++) {
      const geom = new THREE.BoxGeometry(0.2, 0.2, 0.2);
      const mat = new THREE.MeshBasicMaterial({
        color: Math.random() > 0.5 ? 0xff007f : 0x00f3ff
      });
      const p = new THREE.Mesh(geom, mat);
      p.position.copy(pos);
      p.velocity = new THREE.Vector3(
        (Math.random() - 0.5) * 18,
        Math.random() * 15 + 2,
        (Math.random() - 0.5) * 18
      );
      this.scene.add(p);
      this.particles.push(p);
    }
  }

  // --- GAME LOOP & UPDATES ---
  animate() {
    requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.1);

    if (this.state === 'PLAYING') {
      this.updatePhysics(dt);
      if (this.gameMode === 'LOCAL' && !this.p2crashed) {
        this.updateP2Physics(dt);
      }
      this.updateEntities(dt);
      this.checkCollisions();
      if (this.gameMode === 'LOCAL' && !this.p2crashed) {
        this.checkP2Collisions();
      }
      this.updateHUD();
    }

    this.updateParticles(dt);
    this.updateCamera(dt);

    this.renderer.render(this.scene, this.camera);
  }

  updatePhysics(dt) {
    // 1. Acceleration / Deceleration / Nitro
    let targetSpeed = this.baseSpeed;

    if (this.keys.up) targetSpeed = this.maxNormalSpeed;
    if (this.keys.down) targetSpeed = this.minSpeed;

    // Nitro handling
    if (this.keys.nitro && this.nitro > 0) {
      targetSpeed = this.nitroSpeed;
      this.nitro = Math.max(0, this.nitro - dt * 35);
      if (!this.isNitroActive) {
        this.isNitroActive = true;
        if (window.soundEngine && window.soundEngine.playNitro) {
          try { window.soundEngine.playNitro(); } catch (e) {}
        }
      }
      this.exhaustL.material.color.setHex(0x00f3ff);
      this.exhaustR.material.color.setHex(0x00f3ff);
      this.cameraShake = Math.max(this.cameraShake, 0.15);
    } else {
      this.isNitroActive = false;
      this.exhaustL.material.color.setHex(0xff5500);
      this.exhaustR.material.color.setHex(0xff5500);
      // Slow passive nitro recharge
      this.nitro = Math.min(this.nitroMax, this.nitro + dt * this.nitroRecharge);
    }

    // Smooth speed lerp with responsive braking down to full stop (0 KM/H)
    const lerpRate = this.keys.down ? 4.8 : 3.5;
    this.speed += (targetSpeed - this.speed) * (dt * lerpRate);
    if (this.keys.down && this.speed < 1.0) this.speed = 0;
    this.speed = Math.max(0, this.speed);
    if (this.speed > this.maxSpeedAchieved) this.maxSpeedAchieved = this.speed;

    // Audio engine pitch (idle purr at 0 KM/H up to nitro roar)
    if (window.soundEngine && window.soundEngine.updateEngineSpeed) {
      const speedRatio = Math.max(0, this.speed / this.nitroSpeed);
      try { window.soundEngine.updateEngineSpeed(speedRatio); } catch (e) {}
    }

    // 2. Lateral Steering (Smooth Momentum, Organic Yaw & Lean)
    let steerInput = 0;
    if (this.keys.left) steerInput -= 1;
    if (this.keys.right) steerInput += 1;

    // Road curve & slope at player position (z = 0)
    const roadCurve = this.getRoadOffset(0);

    // Natural centrifugal drift on turns:
    // If road curves right (dx > 0), car drifts left unless steered into turn
    const centrifugal = -roadCurve.dx * (this.speed / 130) * 16.0;

    // Smooth progressive lateral velocity acceleration and damping
    const maxLatSpeed = this.maxLatSpeed;
    if (steerInput !== 0) {
      // Accelerate into the turn with silky ease-in curve
      this.lateralVelocity = THREE.MathUtils.lerp(this.lateralVelocity, steerInput * maxLatSpeed + centrifugal, dt * 9.5);
    } else {
      // Graceful deceleration & center damping + centrifugal drift
      this.lateralVelocity = THREE.MathUtils.lerp(this.lateralVelocity, centrifugal, dt * 7.5);
    }

    // Apply lateral movement
    this.carX += this.lateralVelocity * dt;

    // Smooth road boundary (glides smoothly along the neon barrier without jitter or bouncing)
    const roadBoundary = ROAD_WIDTH / 2 - 1.7;
    if (this.carX <= -roadBoundary) {
      this.carX = -roadBoundary;
      if (this.lateralVelocity < 0) this.lateralVelocity = 0;
    } else if (this.carX >= roadBoundary) {
      this.carX = roadBoundary;
      if (this.lateralVelocity > 0) this.lateralVelocity = 0;
    }

    // Pitch along hill slope (nose points up when climbing, down when plunging)
    this.carPitch = THREE.MathUtils.lerp(this.carPitch, roadCurve.pitch * 0.9, dt * 10);

    // Organic Yaw (Car nose points into turn direction + road tangent)
    const targetYaw = -(this.lateralVelocity / maxLatSpeed) * 0.16 + roadCurve.yaw * 0.45;
    this.carYaw = THREE.MathUtils.lerp(this.carYaw, targetYaw, dt * 10);

    // Realistic Chassis Roll (Leans naturally into drift + road banking)
    const targetRoll = -(this.lateralVelocity / maxLatSpeed) * 0.14 + roadCurve.roll * 0.7;
    this.carRoll = THREE.MathUtils.lerp(this.carRoll, targetRoll, dt * 8.5);

    // Front Wheel Steering Angle
    const targetSteer = (this.lateralVelocity / maxLatSpeed) * 0.38;
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, targetSteer, dt * 12);

    // Apply transformations
    this.car.position.x = this.carX;
    this.car.rotation.x = this.carPitch;
    this.car.rotation.y = this.carYaw;
    this.car.rotation.z = this.carRoll;

    // Steer front wheels
    if (this.wheels && this.wheels.length >= 2) {
      this.wheels[0].mount.rotation.y = this.steerAngle;
      this.wheels[1].mount.rotation.y = this.steerAngle;
    }

    // Spin wheels
    const wheelSpin = (this.speed / 10) * dt;
    this.wheels.forEach(w => {
      if (w.roll) w.roll.rotation.x += wheelSpin;
      else if (w.rotation) w.rotation.x += wheelSpin;
    });

    // Distance & Score progression
    const mps = (this.speed * 1000) / 3600;
    this.distance += mps * dt;
    this.score += (mps * 0.8 * this.multiplier) * dt;
  }

  // --- P2 PHYSICS (Local Multiplayer) ---
  updateP2Physics(dt) {
    if (!this.car2 || !this.car2.visible) return;

    let p2TargetSpeed = this.baseSpeed;
    if (this.p2keys.up)   p2TargetSpeed = this.maxNormalSpeed;
    if (this.p2keys.down) p2TargetSpeed = this.minSpeed;

    // P2 Nitro
    if (this.p2keys.nitro && this.p2nitro > 0) {
      p2TargetSpeed = this.nitroSpeed;
      this.p2nitro = Math.max(0, this.p2nitro - dt * 35);
    } else {
      this.p2nitro = Math.min(this.nitroMax, this.p2nitro + dt * this.nitroRecharge);
    }

    const p2LerpRate = this.p2keys.down ? 4.8 : 3.5;
    this.p2speed += (p2TargetSpeed - this.p2speed) * (dt * p2LerpRate);
    if (this.p2keys.down && this.p2speed < 1.0) this.p2speed = 0;
    this.p2speed = Math.max(0, this.p2speed);

    // P2 Score
    const p2mps = (this.p2speed * 1000) / 3600;
    this.p2score += (p2mps * 0.8 * this.multiplier) * dt;

    // P2 Lateral Steering
    let p2steerInput = 0;
    if (this.p2keys.left)  p2steerInput -= 1;
    if (this.p2keys.right) p2steerInput += 1;

    const roadCurve = this.getRoadOffset(0);
    const p2Centrifugal = -roadCurve.dx * (this.p2speed / 130) * 16.0;

    const maxLatSpeed = this.maxLatSpeed;
    if (p2steerInput !== 0) {
      this.p2lateralVelocity = THREE.MathUtils.lerp(this.p2lateralVelocity, p2steerInput * maxLatSpeed + p2Centrifugal, dt * 9.5);
    } else {
      this.p2lateralVelocity = THREE.MathUtils.lerp(this.p2lateralVelocity, p2Centrifugal, dt * 7.5);
    }

    this.p2carX += this.p2lateralVelocity * dt;

    const roadBoundary = ROAD_WIDTH / 2 - 1.7;
    if (this.p2carX <= -roadBoundary) {
      this.p2carX = -roadBoundary;
      if (this.p2lateralVelocity < 0) this.p2lateralVelocity = 0;
    } else if (this.p2carX >= roadBoundary) {
      this.p2carX = roadBoundary;
      if (this.p2lateralVelocity > 0) this.p2lateralVelocity = 0;
    }

    // P2 Pitch, Yaw & Roll
    this.p2carPitch = THREE.MathUtils.lerp(this.p2carPitch, roadCurve.pitch * 0.9, dt * 10);
    const targetP2Yaw = -(this.p2lateralVelocity / maxLatSpeed) * 0.16 + roadCurve.yaw * 0.45;
    this.p2carYaw = THREE.MathUtils.lerp(this.p2carYaw, targetP2Yaw, dt * 10);
    const targetP2Roll = -(this.p2lateralVelocity / maxLatSpeed) * 0.14 + roadCurve.roll * 0.7;
    this.p2carRoll = THREE.MathUtils.lerp(this.p2carRoll, targetP2Roll, dt * 8.5);

    this.car2.position.x = this.p2carX;
    this.car2.rotation.x = this.p2carPitch;
    this.car2.rotation.y = this.p2carYaw;
    this.car2.rotation.z = this.p2carRoll;

    // Spin P2 wheels
    const p2WheelSpin = (this.p2speed / 10) * dt;
    if (this.wheels2) {
      this.wheels2.forEach(w => { if (w.roll) w.roll.rotation.x += p2WheelSpin; });
    }
  }

  // --- P2 COLLISION CHECK (Local Multiplayer) ---
  checkP2Collisions() {
    if (!this.car2 || !this.car2.visible) return;
    const p2Box = new THREE.Box3().setFromObject(this.car2);
    p2Box.expandByScalar(-0.3);

    for (const t of this.traffic) {
      const trafficBox = new THREE.Box3().setFromObject(t.mesh);
      trafficBox.expandByScalar(-0.3);
      if (p2Box.intersectsBox(trafficBox)) {
        this.triggerP2Crash();
        return;
      }
    }

    // P2 coin collection
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      const shardBox = new THREE.Box3().setFromObject(s.mesh);
      if (p2Box.intersectsBox(shardBox)) {
        if (window.soundEngine && window.soundEngine.playShardCollect) {
          try { window.soundEngine.playShardCollect(); } catch (e) {}
        }
        this.p2score += 250 * this.multiplier;
        this.totalCoins++;
        try { localStorage.setItem('cyberdrift_totalcoins', this.totalCoins); } catch (e) {}
        this.scene.remove(s.mesh);
        this.shards.splice(i, 1);
        this.spawnShard(-240 - Math.random() * 80);
      }
    }
  }

  updateEntities(dt) {
    const playerMps = (this.speed * 1000) / 3600;

    // 0. Update Road Surface & Neon Curbs along Hills & Turns
    this.updateRoad();

    // 1. Scroll Road Dashes along curved road
    this.laneDashes.forEach(dash => {
      dash.position.z += playerMps * dt;
      if (dash.position.z > 20) {
        dash.position.z -= (ROAD_LENGTH + 20);
      }
      const curve = this.getRoadOffset(dash.position.z);
      dash.position.x = curve.x + (dash.laneOffset || 0);
      dash.position.y = curve.y + 0.03;
      dash.rotation.x = -Math.PI / 2 + curve.pitch;
      dash.rotation.y = curve.yaw;
      dash.rotation.z = curve.roll;
    });

    // 2. Scroll Roadside Pylons along hills & turns
    this.roadDecorations.forEach(dec => {
      dec.position.z += playerMps * dt;
      if (dec.position.z > 25) {
        dec.position.z -= (ROAD_LENGTH + 25);
      }
      const curve = this.getRoadOffset(dec.position.z);
      dec.position.x = curve.x + (dec.baseSideX || 0);
      dec.position.y = curve.y;
      dec.rotation.x = curve.pitch;
      dec.rotation.z = curve.roll;
    });

    // 3. Update Cyber Tunnels with Solid Roofs
    this.updateTunnels(dt);

    // 4. Move Traffic along Hills & Turns
    for (let i = this.traffic.length - 1; i >= 0; i--) {
      const t = this.traffic[i];
      const trafficMps = (t.speed * 1000) / 3600;
      t.mesh.position.z += (playerMps - trafficMps) * dt;

      // Position along hills and turns
      const curve = this.getRoadOffset(t.mesh.position.z);
      const laneX = (t.laneX !== undefined) ? t.laneX : (-ROAD_WIDTH / 2 + (t.laneIdx + 0.5) * LANE_WIDTH);
      t.mesh.position.x = curve.x + laneX;
      t.mesh.position.y = curve.y;
      t.mesh.rotation.x = curve.pitch;
      t.mesh.rotation.y = curve.yaw;
      t.mesh.rotation.z = curve.roll;

      // Actively spin traffic car wheels!
      if (t.wheels) {
        const tSpin = (t.speed / 10) * dt;
        t.wheels.forEach(w => w.rotation.x += tSpin);
      }

      // If passed player or spawned too far behind
      if (t.mesh.position.z > 25) {
        this.scene.remove(t.mesh);
        this.traffic.splice(i, 1);
        this.spawnTraffic(-240 - Math.random() * 80);

        // Near-miss reward
        this.score += 50 * this.multiplier;
        this.multiplier = Math.min(4.0, +(this.multiplier + 0.1).toFixed(1));
      }
    }

    // 5. Update Golden Coins along Hills & Turns
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.mesh.position.z += playerMps * dt;

      const curve = this.getRoadOffset(s.mesh.position.z);
      const laneX = (s.laneX !== undefined) ? s.laneX : 0;
      s.mesh.position.x = curve.x + laneX;
      s.mesh.position.y = curve.y + 1.0;
      s.mesh.rotation.x = curve.pitch;
      s.mesh.rotation.y += dt * 4.2; // Classic upright arcade coin spin!
      s.mesh.rotation.z = curve.roll;

      if (s.mesh.position.z > 25) {
        this.scene.remove(s.mesh);
        this.shards.splice(i, 1);
        this.spawnShard(-220 - Math.random() * 80);
      }
    }

    // 6. Ghost car (Online Mode) elevation & slope
    if (this.ghostCar && this.ghostCar.visible) {
      const ghostCurve = this.getRoadOffset(this.ghostCar.position.z);
      this.ghostCar.position.y = ghostCurve.y;
      this.ghostCar.rotation.x = ghostCurve.pitch;
      this.ghostCar.rotation.z = ghostCurve.roll;
    }
  }

  checkCollisions() {
    const playerBox = new THREE.Box3().setFromObject(this.car);
    // Slight shrink for forgiving arcade hitbox
    playerBox.expandByScalar(-0.3);

    // 1. Traffic Car Collisions
    for (const t of this.traffic) {
      const trafficBox = new THREE.Box3().setFromObject(t.mesh);
      trafficBox.expandByScalar(-0.3);

      if (playerBox.intersectsBox(trafficBox)) {
        this.triggerCrash();
        return;
      }
    }

    // 2. Collect Shard Collisions
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      const shardBox = new THREE.Box3().setFromObject(s.mesh);

      if (playerBox.intersectsBox(shardBox)) {
        // Collect!
        if (window.soundEngine && window.soundEngine.playShardCollect) {
          try { window.soundEngine.playShardCollect(); } catch (e) {}
        }
        this.shardsCount++;
        this.totalCoins++;
        try { localStorage.setItem('cyberdrift_totalcoins', this.totalCoins); } catch (e) {}
        if (this.coinsDisplay) {
          this.coinsDisplay.classList.add('coin-pop');
          setTimeout(() => this.coinsDisplay.classList.remove('coin-pop'), 250);
        }
        this.score += 250 * this.multiplier;
        this.nitro = Math.min(this.nitroMax, this.nitro + 25);
        this.multiplier = Math.min(4.0, +(this.multiplier + 0.2).toFixed(1));

        this.scene.remove(s.mesh);
        this.shards.splice(i, 1);
        this.spawnShard(-240 - Math.random() * 80);
      }
    }
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.position.addScaledVector(p.velocity, dt);
      p.velocity.y -= 25 * dt; // gravity
      p.rotation.x += 5 * dt;
      p.rotation.y += 5 * dt;

      if (p.position.y < -1) {
        this.scene.remove(p);
        this.particles.splice(i, 1);
      }
    }
  }

  updateCamera(dt) {
    // Camera shake decay
    let shakeOffset = new THREE.Vector3(0, 0, 0);
    if (this.cameraShake > 0) {
      shakeOffset.set(
        (Math.random() - 0.5) * this.cameraShake,
        (Math.random() - 0.5) * this.cameraShake,
        0
      );
      this.cameraShake = Math.max(0, this.cameraShake - dt * 2.5);
    }

    // In LOCAL mode, camera follows the midpoint between both cars
    const focusX = (this.gameMode === 'LOCAL' && this.car2 && this.car2.visible)
      ? (this.car.position.x + this.car2.position.x) / 2
      : this.car.position.x;

    const roadAhead = this.getRoadOffset(-25);

    if (this.cameraMode === 0) {
      // Third-person Chase Camera (smooth follow + apex anticipation)
      const targetCamX = focusX * 0.65;
      const baseCamY = this.inTunnel ? 3.8 : 4.0;
      const targetCamY = baseCamY + (this.speed / 100) * 0.35;
      const targetCamZ = 8.5 + (this.speed > 200 ? 1.5 : 0); // FOV / distance stretch on nitro

      this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, targetCamX, dt * 6.5) + shakeOffset.x;
      this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, targetCamY, dt * 8) + shakeOffset.y;
      this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, targetCamZ, dt * 8);

      // Look ahead slightly toward the apex of the turn & crest of the hill
      const lookAheadX = focusX * 0.35 + (this.lateralVelocity / 22) * 1.5 + roadAhead.x * 0.45;
      const lookAheadY = 1.2 + roadAhead.y * 0.55;
      this.camera.lookAt(lookAheadX, lookAheadY, -22);
    } else {
      // Hood / Cockpit Camera (dynamic look-ahead)
      this.camera.position.set(
        this.car.position.x + shakeOffset.x,
        1.1 + shakeOffset.y,
        -0.5
      );
      this.camera.lookAt(
        this.car.position.x + (this.lateralVelocity / 22) * 2.5 + roadAhead.x * 0.5,
        1.0 + roadAhead.y * 0.6,
        -50
      );
    }
  }

  updateHUD() {
    this.scoreDisplay.textContent = Math.floor(this.score);
    if (this.coinsDisplay) this.coinsDisplay.textContent = this.totalCoins;
    this.multiplierDisplay.textContent = `x${this.multiplier.toFixed(1)}`;
    this.speedDisplay.textContent = Math.floor(this.speed);

    // Speedometer percentage gauge (0 KM/H to 365+ KM/H)
    const speedPct = Math.min(100, Math.max(0, (this.speed / this.nitroSpeed) * 100));
    this.speedBar.style.width = `${speedPct}%`;

    // Nitro Fill bar
    this.nitroFill.style.width = `${Math.floor((this.nitro / this.nitroMax) * 100)}%`;
    if (this.nitro >= this.nitroMax) {
      this.nitroStateText.textContent = '[NITRO FULL - HIT SPACE]';
      this.nitroStateText.style.color = '#00f3ff';
    } else if (this.nitro <= 0) {
      this.nitroStateText.textContent = '[RECHARGING...]';
      this.nitroStateText.style.color = '#8b9bb4';
    } else {
      this.nitroStateText.textContent = `${Math.floor(this.nitro)}%`;
      this.nitroStateText.style.color = '#ff007f';
    }

    // P2 HUD (local multiplayer)
    if (this.gameMode === 'LOCAL') {
      const p2ScoreEl  = document.getElementById('p2ScoreDisplay');
      const p2NitroEl  = document.getElementById('p2NitroFill');
      if (p2ScoreEl)  p2ScoreEl.textContent = Math.floor(this.p2score);
      if (p2NitroEl)  p2NitroEl.style.width  = `${Math.floor((this.p2nitro / this.nitroMax) * 100)}%`;
    }
  }

  // --- GARAGE SYSTEM ---

  applyUpgrades() {
    const u = this.upgrades;
    this.baseSpeed      = 130 + (u.engine    || 0) * 12;
    this.maxNormalSpeed = 240 + (u.engine    || 0) * 18;
    this.nitroSpeed     = 365 + (u.topspeed  || 0) * 25;
    this.nitroMax       = 100 + (u.nitrotank || 0) * 25;
    this.nitroRecharge  =   4 + (u.recharge  || 0) * 2;
    this.maxLatSpeed    =  22 + (u.handling  || 0) * 3;
    // Also clamp nitro to new max
    this.nitro = Math.min(this.nitro, this.nitroMax);
  }

  openGarage() {
    // Can open from START or GAMEOVER states
    this.prevState = this.state;
    this.state = 'GARAGE';

    document.getElementById('startScreen').classList.add('hidden');
    document.getElementById('gameOverScreen').classList.add('hidden');
    document.getElementById('garageScreen').classList.remove('hidden');

    this.renderUpgradeCards();
  }

  closeGarage() {
    document.getElementById('garageScreen').classList.add('hidden');

    if (this.prevState === 'GAMEOVER') {
      this.state = 'GAMEOVER';
      document.getElementById('gameOverScreen').classList.remove('hidden');
    } else {
      this.state = 'START';
      document.getElementById('startScreen').classList.remove('hidden');
    }
  }

  renderUpgradeCards() {
    const grid = document.getElementById('upgradeGrid');
    const coinDisplay = document.getElementById('garageCoinCount');
    if (coinDisplay) coinDisplay.textContent = this.totalCoins;

    grid.innerHTML = '';

    UPGRADES.forEach(upg => {
      const currentLevel = this.upgrades[upg.id] || 0;
      const isMaxed = currentLevel >= upg.maxLevel;
      const nextCost = isMaxed ? null : upg.costs[currentLevel];
      const canAfford = !isMaxed && this.totalCoins >= nextCost;

      const card = document.createElement('div');
      card.className = 'upgrade-item' + (isMaxed ? ' maxed' : '');

      // Pips
      let pipsHTML = '<div class="upgrade-pips">';
      for (let i = 0; i < upg.maxLevel; i++) {
        const filled = i < currentLevel;
        pipsHTML += `<div class="pip ${filled ? (isMaxed ? 'maxed-pip' : 'filled') : ''}"></div>`;
      }
      pipsHTML += '</div>';

      const costText = isMaxed
        ? 'MAX LEVEL'
        : `🪙 ${nextCost} COINS`;

      const btnLabel = isMaxed ? '✓ MAXED' : `UPGRADE`;
      const btnClass = isMaxed ? 'upgrade-buy-btn maxed-btn' : 'upgrade-buy-btn';

      card.innerHTML = `
        <span class="upgrade-icon">${upg.icon}</span>
        <span class="upgrade-name">${upg.label}</span>
        ${pipsHTML}
        <span class="upgrade-cost">${costText}</span>
        <button class="${btnClass}" data-id="${upg.id}" ${isMaxed || !canAfford ? 'disabled' : ''}>${btnLabel}</button>
      `;

      grid.appendChild(card);
    });

    // Wire buy buttons
    grid.querySelectorAll('.upgrade-buy-btn:not([disabled])').forEach(btn => {
      btn.addEventListener('click', () => this.purchaseUpgrade(btn.dataset.id));
    });
  }

  purchaseUpgrade(id) {
    const upg = UPGRADES.find(u => u.id === id);
    if (!upg) return;

    this.upgrades = this.upgrades || {};
    const currentLevel = this.upgrades[id] || 0;
    if (currentLevel >= upg.maxLevel) return;

    const cost = upg.costs[currentLevel];
    if (this.totalCoins < cost) return;

    // Deduct coins
    this.totalCoins -= cost;
    try { localStorage.setItem('cyberdrift_totalcoins', this.totalCoins); } catch (e) {}

    // Level up
    this.upgrades[id] = currentLevel + 1;
    try { localStorage.setItem('cyberdrift_upgrades', JSON.stringify(this.upgrades)); } catch (e) {}

    // Re-apply to current game values
    this.applyUpgrades();

    // Re-render cards with updated state
    this.renderUpgradeCards();
  }
}

// Instantiate game safely whether DOM is already loaded or pending
function bootCyberDrift() {
  if (!window.game) {
    try {
      window.game = new CyberDriftGame();
    } catch (err) {
      console.error("Critical error starting CyberDriftGame:", err);
    }
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootCyberDrift);
} else {
  bootCyberDrift();
}
