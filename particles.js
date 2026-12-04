// Motor de Partículas, Chispas, Fuegos Artificiales y Confeti Delta Awards 2026
class DeltaParticlesEngine {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');
    this.particles = [];
    this.ambientMode = 'curtain'; // 'curtain' | 'suspense' | 'tension' | 'celebration' | 'off'
    this.palette = ['#FF5500', '#FF8533', '#5C358A', '#7C45B8', '#B23A6F', '#C89B2B', '#FFFFFF'];
    this.rafId = null;
    this.lastTime = 0;

    this._resize = this._resize.bind(this);
    this._loop = this._loop.bind(this);
    window.addEventListener('resize', this._resize);
    this._resize();
    this.rafId = requestAnimationFrame(this._loop);
  }

  _resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.floor(this.w * dpr);
    this.canvas.height = Math.floor(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setAmbientMode(mode) {
    this.ambientMode = mode;
  }

  burstConfetti(originX = this.w * 0.65, originY = this.h * 0.48, count = 135) {
    for (let i = 0; i < count; i++) {
      const fromSide = i % 3 === 0 ? (i % 2 === 0 ? 0.05 * this.w : 0.95 * this.w) : originX;
      const fromY = i % 3 === 0 ? this.h * 0.72 : originY;
      const angle = i % 3 === 0
        ? (fromSide < this.w * 0.5 ? -Math.PI * (0.15 + Math.random() * 0.3) : -Math.PI * (0.55 + Math.random() * 0.3))
        : Math.random() * Math.PI * 2;
      const speed = (i % 3 === 0 ? 11 : 6) + Math.random() * 14;

      this.particles.push({
        kind: 'confetti',
        x: fromSide + (Math.random() - 0.5) * 40,
        y: fromY + (Math.random() - 0.5) * 30,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (i % 3 === 0 ? 6 : 3),
        w: 7 + Math.random() * 8,
        h: 5 + Math.random() * 7,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.28,
        tilt: Math.random() * Math.PI,
        vTilt: 0.08 + Math.random() * 0.14,
        color: this.palette[Math.floor(Math.random() * this.palette.length)],
        life: 0,
        maxLife: 130 + Math.random() * 85,
        gravity: 0.25,
        drag: 0.975
      });
    }
  }

  burstSparks(cx = this.w * 0.68, cy = this.h * 0.5, count = 42, color = '#FF6A1A') {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 11;
      this.particles.push({
        kind: 'spark',
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 2 + Math.random() * 3.5,
        color: i % 3 === 0 ? '#FFFFFF' : color,
        life: 0,
        maxLife: 34 + Math.random() * 26,
        gravity: 0.08,
        drag: 0.94
      });
    }
  }

  burstFirework(cx, cy) {
    const c1 = this.palette[Math.floor(Math.random() * this.palette.length)];
    const c2 = '#FF5500';
    for (let i = 0; i < 68; i++) {
      const ang = (i / 68) * Math.PI * 2 + (Math.random() - 0.5) * 0.1;
      const spd = 3 + Math.random() * 8;
      this.particles.push({
        kind: 'spark',
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 2 + Math.random() * 3,
        color: i % 2 === 0 ? c1 : c2,
        life: 0,
        maxLife: 55 + Math.random() * 30,
        gravity: 0.11,
        drag: 0.96
      });
    }
  }

  _spawnAmbient() {
    if (this.ambientMode === 'off') return;
    if (this.particles.length > 260) return;

    if (this.ambientMode === 'curtain' || this.ambientMode === 'suspense' || this.ambientMode === 'tension') {
      const chance = this.ambientMode === 'tension' ? 0.58 : 0.3;
      if (Math.random() < chance) {
        this.particles.push({
          kind: 'ember',
          x: Math.random() * this.w,
          y: this.h + 10,
          vx: (Math.random() - 0.5) * (this.ambientMode === 'tension' ? 1.8 : 0.7),
          vy: -(1.2 + Math.random() * (this.ambientMode === 'tension' ? 3.8 : 1.6)),
          r: 1.5 + Math.random() * 3,
          color: Math.random() < 0.65 ? '#FF5500' : '#9B7AD6',
          life: 0,
          maxLife: 110 + Math.random() * 90,
          gravity: -0.01,
          drag: 0.995
        });
      }
    } else if (this.ambientMode === 'celebration') {
      if (Math.random() < 0.16) {
        this.particles.push({
          kind: 'ember',
          x: Math.random() * this.w,
          y: this.h + 10,
          vx: (Math.random() - 0.5) * 0.9,
          vy: -(1.0 + Math.random() * 1.4),
          r: 2 + Math.random() * 2.8,
          color: Math.random() < 0.5 ? '#FF5500' : '#C89B2B',
          life: 0,
          maxLife: 120 + Math.random() * 60,
          gravity: 0,
          drag: 0.995
        });
      }
    }
  }

  _loop(ts) {
    this.rafId = requestAnimationFrame(this._loop);
    if (!this.lastTime) this.lastTime = ts;
    const dt = Math.min(2.2, (ts - this.lastTime) / 16.67);
    this.lastTime = ts;

    this._spawnAmbient();

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }

      p.vx *= Math.pow(p.drag, dt);
      p.vy *= Math.pow(p.drag, dt);
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const alpha = Math.max(0, 1 - Math.pow(p.life / p.maxLife, 2));
      ctx.save();
      ctx.globalAlpha = alpha;

      if (p.kind === 'confetti') {
        p.rot += p.vRot * dt;
        p.tilt += p.vTilt * dt;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(p.tilt));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      } else if (p.kind === 'spark') {
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'ember') {
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }
}

window.deltaParticles = new DeltaParticlesEngine('fx-canvas');
