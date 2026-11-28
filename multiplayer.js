/**
 * multiplayer.js — PeerJS Online Race Manager for CYBER DRIFT 3D
 * Handles WebRTC peer-to-peer connections via PeerJS CDN.
 * No server required — signaling goes through PeerJS cloud.
 */

class OnlineRace {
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
      this._setStatus(`Waiting for opponent to join...`);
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
        if (this.game && this.game.startOnlineRace) {
          this.game.startOnlineRace(true);
        }
      }, 2000);
    });

    this.peer.on('error', (err) => {
      let msg = (err && err.message) || String(err);
      if (msg.includes('unavailable')) {
        msg = 'Room code taken. Try hosting again.';
      }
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

    this.peer.on('error', (err) => {
      this._setStatus('⚠️ Could not connect. Check the code and try again.');
    });
  }

  _setupConn(isHost) {
    if (!this.conn) return;

    this.conn.on('open', () => {
      this._setStatus('Connected! Race starting...');
      // Start sending state at ~20 Hz
      if (this.sendInterval) clearInterval(this.sendInterval);
      this.sendInterval = setInterval(() => this.sendState(), 50);

      // Joiner starts the race
      if (!isHost) {
        setTimeout(() => {
          if (this.game && this.game.startOnlineRace) {
            this.game.startOnlineRace(false);
          }
        }, 2000);
      }
    });

    this.conn.on('data', (data) => {
      if (data && typeof data === 'object' && this.game && this.game.updateGhostCar) {
        this.game.updateGhostCar(data);
      } else if (data && data.type === 'chat' && data.msg) {
        // Forward chat message to UI
        if (typeof window !== 'undefined' && window.receiveChatMessage) {
          window.receiveChatMessage(data.msg);
        }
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

  sendChat(msg) {
    if (this.conn && this.conn.open) {
      try { this.conn.send({type: 'chat', msg}); } catch(e) {}
    }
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
}

// Attach to window so it is always globally available
window.OnlineRace = OnlineRace;
