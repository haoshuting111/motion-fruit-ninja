// Core Motion Fruit Ninja Game Engine (3D-Tumbling Fruits + High-Sensitivity Slicing + Explosive VFX)

import { FRUIT_CATALOG, SPECIAL_CATALOG, SpriteBank } from './sprites.js';
import { POSE_CONNECTIONS } from './pose.js';

const GRAVITY = 1220; // px/s^2 (slightly floatier so large fruits are super fun to hit)
const BLADE_LIFE = 0.26; // seconds
const MAX_TRAIL_POINTS = 22;
const LIMB_SLICE_SPEED = 75; // px/s high-sensitivity threshold
const MENU_SLICE_SPEED = 140; // px/s deliberate swing required for menu buttons

function distToSegmentSq(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return (px - x1) ** 2 + (py - y1) ** 2;
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return (px - projX) ** 2 + (py - projY) ** 2;
}

export class FruitNinjaGame {
  constructor(canvas, video, poseTracker, soundEngine, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.video = video;
    this.poseTracker = poseTracker;
    this.sound = soundEngine;
    this.callbacks = callbacks;
    this.sprites = new SpriteBank();

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.state = 'LOADING';
    this.gameMode = 'classic';
    this.trackingMode = 'full';
    this.showSkeleton = false;

    this.score = 0;
    this.bestScores = this._loadBestScores();
    this.lives = 3;
    this.maxLives = 3;
    this.timeLeft = 60;
    this.lastWholeSecond = 60;
    this.elapsedPlayTime = 0;
    this.fruitsSliced = 0;
    this.maxCombo = 0;
    this.handSlices = 0;
    this.footSlices = 0;

    // Special status & impact juice
    this.freezeTimer = 0;
    this.doubleTimer = 0;
    this.bombFlash = 0;
    this.missFlash = 0;
    this.sliceFlash = 0;
    this.sliceFlashColor = '#ffffff';
    this.shakeTime = 0;
    this.shakeDuration = 0.25;
    this.shakeIntensity = 0;
    this.hitStopTimer = 0;

    // Combo tracking
    this.comboCount = 0;
    this.comboTimer = 0;
    this.comboLastPos = { x: 0, y: 0 };

    // Entities
    this.fruits = [];
    this.halves = [];
    this.particles = [];
    this.splatters = [];
    this.slashLines = [];
    this.shockwaves = [];
    this.starbursts = [];
    this.popups = [];
    this.missMarks = [];
    this.menuTargets = [];

    this.spawnTimer = 0.7;
    this.menuLockTimer = 1.0;

    this.trails = new Map();
    this.activePoints = [];
    this.latestLandmarks = null;
    this.feetHintTimer = 0;

    this.pointerDown = false;
    this.pointerPos = null;

    this.lastFrameTime = performance.now();
    this.rafId = null;

    this.resize();
    this._setupMenuTargets();
  }

  _loadBestScores() {
    try {
      const raw = localStorage.getItem('motion_fruit_ninja_best_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          classic: Number(parsed.classic) || 0,
          timed: Number(parsed.timed) || 0,
        };
      }
    } catch (_) {}
    return { classic: 0, timed: 0 };
  }

  _saveBestScores() {
    try {
      localStorage.setItem('motion_fruit_ninja_best_v1', JSON.stringify(this.bestScores));
    } catch (_) {}
  }

  resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    if (this.state === 'MENU') {
      this._setupMenuTargets();
    } else if (this.state === 'GAMEOVER') {
      this._setupGameOverTargets();
    }
  }

  setTrackingMode(mode) {
    this.trackingMode = mode;
    if (mode === 'hands') {
      this.trails.delete('leftFoot');
      this.trails.delete('rightFoot');
    }
  }

  setShowSkeleton(show) {
    this.showSkeleton = show;
  }

  enterMenu() {
    this.state = 'MENU';
    this.menuLockTimer = 1.0;
    this.trails.clear();
    this.fruits = [];
    this.halves = [];
    this.missMarks = [];
    this.freezeTimer = 0;
    this.doubleTimer = 0;
    this._setupMenuTargets();
    this._emitHud();
    this.callbacks.onStateChange?.('MENU');
  }

  _setupMenuTargets() {
    const cy = Math.min(this.height * 0.64, this.height - 150);
    const spread = Math.min(260, this.width * 0.27);
    const cx = this.width / 2;
    this.menuTargets = [
      {
        action: 'start_classic',
        spriteId: 'watermelon',
        label: '经典模式',
        sublabel: '3条命 · 躲避炸弹',
        x: cx - spread,
        y: cy,
        radius: 84,
        ringColor: '#38d39f',
        rotation: 0,
        rotSpeed: 0.8,
        bobOffset: 0,
      },
      {
        action: 'start_timed',
        spriteId: 'pineapple',
        label: '60秒限时',
        sublabel: '畅快连击 · 疯狂刷分',
        x: cx + spread,
        y: cy,
        radius: 84,
        ringColor: '#ffbe0b',
        rotation: 0,
        rotSpeed: -0.8,
        bobOffset: Math.PI,
      },
    ];
  }

  _setupGameOverTargets() {
    const cy = Math.min(this.height * 0.78, this.height - 125);
    const spread = Math.min(210, this.width * 0.23);
    const cx = this.width / 2;
    this.menuTargets = [
      {
        action: 'retry',
        spriteId: 'orange',
        label: '再来一局',
        sublabel: '挥手切开重玩',
        x: cx - spread,
        y: cy,
        radius: 72,
        ringColor: '#ff9500',
        rotation: 0,
        rotSpeed: 0.95,
        bobOffset: 0,
      },
      {
        action: 'menu',
        spriteId: 'apple',
        label: '返回主页',
        sublabel: '切换游戏模式',
        x: cx + spread,
        y: cy,
        radius: 72,
        ringColor: '#ff4757',
        rotation: 0,
        rotSpeed: -0.95,
        bobOffset: Math.PI,
      },
    ];
  }

  startGame(mode = 'classic') {
    this.sound.ensureContext();
    this.gameMode = mode;
    this.state = 'PLAYING';
    this.score = 0;
    this.lives = this.maxLives;
    this.timeLeft = 60;
    this.lastWholeSecond = 60;
    this.elapsedPlayTime = 0;
    this.fruitsSliced = 0;
    this.maxCombo = 0;
    this.handSlices = 0;
    this.footSlices = 0;
    this.freezeTimer = 0;
    this.doubleTimer = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.fruits = [];
    this.halves = [];
    this.splatters = [];
    this.missMarks = [];
    this.shockwaves = [];
    this.starbursts = [];
    this.popups = [];
    this.menuTargets = [];
    this.spawnTimer = 0.65;

    this._emitHud();
    this.callbacks.onStateChange?.('PLAYING', { mode });
  }

  togglePause() {
    if (this.state === 'PLAYING') {
      this.state = 'PAUSED';
      this.callbacks.onStateChange?.('PAUSED');
    } else if (this.state === 'PAUSED') {
      this.state = 'PLAYING';
      this.lastFrameTime = performance.now();
      this.callbacks.onStateChange?.('PLAYING', { mode: this.gameMode });
    }
  }

  endGame(reason = 'normal') {
    if (this.state === 'GAMEOVER') return;
    this.state = 'GAMEOVER';
    this.menuLockTimer = 2.2; // Prevent lingering hand/foot movement from instantly slicing "Retry"
    this.trails.clear();
    this.fruits = [];
    this.comboCount = 0;
    this.comboTimer = 0;

    const isNewBest = this.score > this.bestScores[this.gameMode];
    if (isNewBest) {
      this.bestScores[this.gameMode] = this.score;
      this._saveBestScores();
    }

    if (reason !== 'bomb') {
      this.sound.playGameOver();
    }

    this._setupGameOverTargets();
    this._emitHud();
    this.callbacks.onStateChange?.('GAMEOVER', {
      mode: this.gameMode,
      score: this.score,
      best: this.bestScores[this.gameMode],
      isNewBest,
      fruitsSliced: this.fruitsSliced,
      maxCombo: this.maxCombo,
      handSlices: this.handSlices,
      footSlices: this.footSlices,
      reason,
    });
  }

  onPointerStart(x, y) {
    this.sound.ensureContext();
    this.pointerDown = true;
    this.pointerPos = { x, y };

    if (this.state === 'MENU' || this.state === 'GAMEOVER') {
      for (const target of this.menuTargets) {
        if (Math.hypot(x - target.x, y - target.y) <= target.radius + 18) {
          this._triggerMenuTarget(target, -Math.PI / 4);
          return;
        }
      }
    }
  }

  onPointerMove(x, y) {
    if (!this.pointerDown) return;
    this.pointerPos = { x, y };
  }

  onPointerEnd() {
    this.pointerDown = false;
    this.pointerPos = null;
    this.trails.delete('pointer');
  }

  startLoop() {
    this.lastFrameTime = performance.now();
    const tick = (now) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;
      this._update(rawDt, now);
      this._render(now);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _triggerShake(intensity, duration = 0.22) {
    if (intensity >= this.shakeIntensity || this.shakeTime <= 0) {
      this.shakeIntensity = intensity;
      this.shakeDuration = duration;
      this.shakeTime = duration;
    }
  }

  _update(dt, nowMs) {
    // 1. Detect body pose points
    const poseRes = this.poseTracker.detect(nowMs, this.width, this.height, this.trackingMode);
    this.latestLandmarks = poseRes.landmarks;

    const currentPoints = [...poseRes.points];
    if (this.pointerDown && this.pointerPos) {
      currentPoints.push({
        id: 'pointer',
        kind: 'hand',
        label: '刃',
        x: this.pointerPos.x,
        y: this.pointerPos.y,
        vis: 1,
      });
    }
    this.activePoints = currentPoints;

    if (this.trackingMode === 'full' && this.poseTracker.ready) {
      if (!poseRes.feetVisible) {
        this.feetHintTimer += dt;
        if (this.feetHintTimer > 1.2) this.callbacks.onFeetHint?.(true);
      } else {
        this.feetHintTimer = 0;
        this.callbacks.onFeetHint?.(false);
      }
    } else {
      this.feetHintTimer = 0;
      this.callbacks.onFeetHint?.(false);
    }

    // 2. Update blade trails & compute segment velocities
    const seenIds = new Set();
    const activeSegments = [];

    for (const pt of currentPoints) {
      seenIds.add(pt.id);
      let trail = this.trails.get(pt.id);
      if (!trail) {
        trail = { kind: pt.kind, points: [] };
        this.trails.set(pt.id, trail);
      }
      const prev = trail.points[trail.points.length - 1];
      if (prev) {
        const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);
        const segDt = Math.max(0.008, (nowMs - prev.time) / 1000);
        const speed = dist / segDt;
        if (dist > 2) {
          activeSegments.push({
            id: pt.id,
            kind: pt.kind,
            x1: prev.x,
            y1: prev.y,
            x2: pt.x,
            y2: pt.y,
            speed,
            angle: Math.atan2(pt.y - prev.y, pt.x - prev.x),
          });
          if (speed > 620 && this.state === 'PLAYING') {
            this.sound.playWhoosh(Math.min(1, speed / 1800));
            // Emit subtle energy sparks along fast blades
            if (Math.random() < 0.45) {
              this.particles.push({
                x: pt.x,
                y: pt.y,
                vx: (Math.random() - 0.5) * 140,
                vy: (Math.random() - 0.5) * 140,
                size: 2.5 + Math.random() * 3,
                color: pt.kind === 'foot' ? '#ffcf40' : '#7ef9ff',
                gravity: 160,
                life: 0.22,
                maxLife: 0.22,
                glow: true,
              });
            }
          }
        }
      }
      trail.points.push({ x: pt.x, y: pt.y, time: nowMs });
      if (trail.points.length > MAX_TRAIL_POINTS) {
        trail.points.shift();
      }
    }

    for (const [id, trail] of this.trails.entries()) {
      trail.points = trail.points.filter((p) => (nowMs - p.time) / 1000 < BLADE_LIFE);
      if (!seenIds.has(id) && trail.points.length === 0) {
        this.trails.delete(id);
      }
    }

    // Visual impact decays
    if (this.bombFlash > 0) this.bombFlash = Math.max(0, this.bombFlash - dt * 1.8);
    if (this.missFlash > 0) this.missFlash = Math.max(0, this.missFlash - dt * 2.4);
    if (this.sliceFlash > 0) this.sliceFlash = Math.max(0, this.sliceFlash - dt * 6.5);
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);

    if (this.state === 'PAUSED') return;

    // Brief hit-stop freeze frame for juicy impact punch
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }

    // 3. Menu / GameOver rotating target slicing (with safety lock cooldown)
    if (this.state === 'MENU' || this.state === 'GAMEOVER') {
      if (this.menuLockTimer > 0) {
        this.menuLockTimer = Math.max(0, this.menuLockTimer - dt);
      }
      for (const target of this.menuTargets) {
        target.rotation += target.rotSpeed * dt;
        if (this.menuLockTimer > 0) continue;
        const bobY = target.y + Math.sin(nowMs * 0.0032 + target.bobOffset) * 10;
        for (const seg of activeSegments) {
          const minSpeed = seg.id === 'pointer' ? 35 : MENU_SLICE_SPEED;
          if (seg.speed < minSpeed) continue;
          const dSq = distToSegmentSq(target.x, bobY, seg.x1, seg.y1, seg.x2, seg.y2);
          if (dSq <= (target.radius + 16) ** 2) {
            this._triggerMenuTarget(target, seg.angle);
            break;
          }
        }
      }
    }

    // 4. Playing state logic
    if (this.state === 'PLAYING') {
      this.elapsedPlayTime += dt;

      if (this.freezeTimer > 0) this.freezeTimer = Math.max(0, this.freezeTimer - dt);
      if (this.doubleTimer > 0) this.doubleTimer = Math.max(0, this.doubleTimer - dt);

      if (this.gameMode === 'timed') {
        this.timeLeft = Math.max(0, this.timeLeft - dt);
        const whole = Math.ceil(this.timeLeft);
        if (whole !== this.lastWholeSecond) {
          this.lastWholeSecond = whole;
          if (whole <= 10 && whole > 0) this.sound.playTick(whole <= 3);
          this._emitHud();
        }
        if (this.timeLeft <= 0) {
          this.endGame('timeout');
          return;
        }
      }

      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) {
          if (this.comboCount >= 3) {
            this._awardCombo(this.comboCount, this.comboLastPos.x, this.comboLastPos.y);
          }
          this.comboCount = 0;
        }
      }

      const simScale = this.freezeTimer > 0 ? 0.42 : 1.0;
      const simDt = dt * simScale;

      this.spawnTimer -= simDt;
      if (this.spawnTimer <= 0) {
        this._spawnWave();
        const difficulty = Math.min(1, this.elapsedPlayTime / 65);
        const minInterval = this.gameMode === 'timed' ? 0.72 : 0.85;
        const maxInterval = this.gameMode === 'timed' ? 1.32 : 1.7;
        this.spawnTimer = maxInterval - difficulty * (maxInterval - minInterval) + Math.random() * 0.28;
      }

      for (let i = this.fruits.length - 1; i >= 0; i--) {
        const f = this.fruits[i];
        f.x += f.vx * simDt;
        f.y += f.vy * simDt;
        f.vy += GRAVITY * simDt;
        f.rotation += f.rotSpeed * simDt;
        f.rotX += f.rotXSpeed * simDt;
        f.age += simDt;

        // 3D depth arc: fruit appears slightly closer (larger) near peak of its throw
        const heightProgress = Math.max(0, Math.min(1, 1 - f.y / this.height));
        f.depthScale = 0.94 + heightProgress * 0.22;

        let sliced = false;
        for (const seg of activeSegments) {
          const minSpeed = seg.id === 'pointer' ? 40 : LIMB_SLICE_SPEED;
          if (seg.speed < minSpeed) continue;
          // Generous hit padding scaled with 3D size
          const pad = seg.kind === 'foot' ? 34 : 28;
          const hitRadius = f.radius * f.depthScale + pad;
          const dSq = distToSegmentSq(f.x, f.y, seg.x1, seg.y1, seg.x2, seg.y2);
          if (dSq <= hitRadius * hitRadius) {
            this._sliceFruit(f, seg);
            this.fruits.splice(i, 1);
            sliced = true;
            break;
          }
        }
        if (sliced) continue;

        if (f.y > this.height + f.radius + 90 && f.vy > 0) {
          this.fruits.splice(i, 1);
          if (this.gameMode === 'classic' && !f.special) {
            this._handleMiss(f.x);
          }
        }
      }
    }

    // 5. Update sliced halves (with 3D tumble)
    const fxScale = this.freezeTimer > 0 && this.state === 'PLAYING' ? 0.55 : 1.0;
    const fxDt = dt * fxScale;
    for (let i = this.halves.length - 1; i >= 0; i--) {
      const h = this.halves[i];
      h.x += h.vx * fxDt;
      h.y += h.vy * fxDt;
      h.vy += GRAVITY * fxDt;
      h.rotation += h.rotSpeed * fxDt;
      h.rotX += h.rotXSpeed * fxDt;
      h.depthScale += h.vz * fxDt;
      h.alpha = Math.max(0, h.alpha - dt * 0.36);
      if (h.y > this.height + 180 || h.alpha <= 0) {
        this.halves.splice(i, 1);
      }
    }

    // 6. Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    // 7. Update screen juice splatters
    for (let i = this.splatters.length - 1; i >= 0; i--) {
      const s = this.splatters[i];
      s.life -= dt;
      s.y += s.dripSpeed * dt;
      if (s.life <= 0) this.splatters.splice(i, 1);
    }

    // 8. Update slash lines, shockwaves, starbursts
    for (let i = this.slashLines.length - 1; i >= 0; i--) {
      this.slashLines[i].life -= dt;
      if (this.slashLines[i].life <= 0) this.slashLines.splice(i, 1);
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      sw.radius += sw.expandSpeed * dt;
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
    }
    for (let i = this.starbursts.length - 1; i >= 0; i--) {
      this.starbursts[i].life -= dt;
      this.starbursts[i].rotation += dt * 3.5;
      if (this.starbursts[i].life <= 0) this.starbursts.splice(i, 1);
    }

    // 9. Update floating text popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.y += p.vy * dt;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) this.popups.splice(i, 1);
    }

    // 10. Update miss marks
    for (let i = this.missMarks.length - 1; i >= 0; i--) {
      this.missMarks[i].life -= dt;
      if (this.missMarks[i].life <= 0) this.missMarks.splice(i, 1);
    }
  }

  _triggerMenuTarget(target, angle) {
    this.sound.playSlice(1.12, false);
    this._triggerShake(10, 0.22);
    this._spawnFruitHalves(target.x, target.y, target.spriteId, target.radius, angle, 1.0);
    this._spawnJuiceBurst(target.x, target.y, target.ringColor, 34);
    this._spawnShockwave(target.x, target.y, target.ringColor, 180);
    this._spawnStarburst(target.x, target.y, '#ffffff', target.ringColor, 95);
    this._spawnSlashLine(target.x, target.y, angle, '#ffffff');

    if (target.action === 'start_classic') {
      this.startGame('classic');
    } else if (target.action === 'start_timed') {
      this.startGame('timed');
    } else if (target.action === 'retry') {
      this.startGame(this.gameMode);
    } else if (target.action === 'menu') {
      this.enterMenu();
    }
  }

  _spawnWave() {
    const difficulty = Math.min(1, this.elapsedPlayTime / 60);
    const maxCount = this.gameMode === 'timed' ? 5 : 4;
    const count = 1 + Math.floor(Math.random() * (1.8 + difficulty * (maxCount - 1)));
    const bombChance = this.elapsedPlayTime < 3.5 ? 0 : (this.gameMode === 'classic' ? 0.13 + difficulty * 0.08 : 0.11);

    let bombsInWave = 0;

    for (let i = 0; i < count; i++) {
      const roll = Math.random();
      let def;
      if (roll < bombChance && bombsInWave < 1) {
        def = SPECIAL_CATALOG.bomb;
        bombsInWave++;
      } else if (roll > 0.94) {
        def = SPECIAL_CATALOG.freeze;
      } else if (roll > 0.885) {
        def = SPECIAL_CATALOG.double;
      } else {
        def = FRUIT_CATALOG[Math.floor(Math.random() * FRUIT_CATALOG.length)];
      }

      const margin = Math.max(60, this.width * 0.06);
      const x = margin + Math.random() * (this.width - margin * 2);
      const y = this.height + def.radius + 16 + i * 24;

      // High dramatic arcs reaching the top 8% ~ 26% of the viewport
      const targetPeakY = this.height * (0.08 + Math.random() * 0.18);
      const riseHeight = Math.max(320, y - targetPeakY);
      const vy = -Math.sqrt(2 * GRAVITY * riseHeight);

      // Wide sweeping horizontal trajectories across 10% ~ 90% of screen width
      const timeToPeak = Math.abs(vy) / GRAVITY;
      const targetApexX = this.width * (0.1 + Math.random() * 0.8);
      const vx = (targetApexX - x) / Math.max(0.65, timeToPeak);

      this.fruits.push({
        ...def,
        x,
        y,
        vx,
        vy,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 4.2,
        rotX: Math.random() * Math.PI * 2,
        rotXSpeed: (Math.random() - 0.5) * 3.6,
        depthScale: 1,
        age: 0,
      });
    }
  }

  _sliceFruit(fruit, seg) {
    const isFoot = seg.kind === 'foot';

    if (fruit.special === 'bomb') {
      this.sound.playBomb();
      this.bombFlash = 1.0;
      this._triggerShake(28, 0.65);
      this.hitStopTimer = 0.045;
      this.comboCount = 0;
      this.comboTimer = 0;
      this._spawnExplosion(fruit.x, fruit.y);
      this._spawnShockwave(fruit.x, fruit.y, '#ff3b30', 340);
      this._spawnShockwave(fruit.x, fruit.y, '#ffea00', 240);

      if (this.gameMode === 'classic') {
        this._spawnPopup(fruit.x, fruit.y, '💥 炸弹引爆!', '#ff3b30', 42);
        this.endGame('bomb');
      } else {
        this.score = Math.max(0, this.score - 10);
        this._spawnPopup(fruit.x, fruit.y, '💥 -10', '#ff3b30', 42);
        this._emitHud();
      }
      return;
    }

    this.fruitsSliced++;
    if (isFoot) this.footSlices++;
    else this.handSlices++;

    // Explosive audio + hit-stop + screen shake
    if (fruit.special === 'freeze') {
      this.freezeTimer = 5.5;
      this.sound.playFreeze();
      this.hitStopTimer = 0.028;
      this._triggerShake(14, 0.3);
      this.sliceFlash = 0.35;
      this.sliceFlashColor = '#6be5ff';
      this._spawnPopup(fruit.x, fruit.y - 26, '❄️ 冰冻慢动作!', '#6be5ff', 38);
      this._spawnShockwave(fruit.x, fruit.y, '#6be5ff', 280);
    } else if (fruit.special === 'double') {
      this.doubleTimer = 8.0;
      this.sound.playDouble();
      this.hitStopTimer = 0.028;
      this._triggerShake(14, 0.3);
      this.sliceFlash = 0.35;
      this.sliceFlashColor = '#ffe066';
      this._spawnPopup(fruit.x, fruit.y - 26, '⭐ 双倍得分 ×2!', '#ffe066', 38);
      this._spawnShockwave(fruit.x, fruit.y, '#ffe066', 280);
    } else {
      const pitch = 0.9 + Math.random() * 0.25 + Math.min(0.4, this.comboCount * 0.06);
      this.sound.playSlice(pitch, isFoot);
      this._triggerShake(isFoot ? 13 : 7, isFoot ? 0.24 : 0.16);
      if (isFoot) {
        this.sliceFlash = 0.22;
        this.sliceFlashColor = '#ffae00';
      }
    }

    const multiplier = this.doubleTimer > 0 ? 2 : 1;
    const footBonus = isFoot ? 1 : 0;
    const gained = (fruit.score + footBonus) * multiplier;
    this.score += gained;

    const scoreText = isFoot
      ? `⚡ +${gained} 爆裂踢击!`
      : multiplier > 1
      ? `+${gained} ×2`
      : `+${gained}`;
    this._spawnPopup(
      fruit.x,
      fruit.y,
      scoreText,
      isFoot ? '#ffbe0b' : multiplier > 1 ? '#ffe066' : '#ffffff',
      isFoot ? 36 : 30
    );

    this.comboCount++;
    this.comboTimer = 0.42;
    this.comboLastPos = { x: fruit.x, y: fruit.y };

    // Rich explosive hit visuals
    const accentColor = isFoot ? '#ffae00' : '#4df0ff';
    this._spawnFruitHalves(fruit.x, fruit.y, fruit.id, fruit.radius, seg.angle, fruit.depthScale);
    this._spawnJuiceBurst(fruit.x, fruit.y, fruit.juiceColor, isFoot ? 42 : 32);
    this._spawnSplatter(fruit.x, fruit.y, fruit.juiceColor);
    this._spawnSlashLine(fruit.x, fruit.y, seg.angle, accentColor);
    this._spawnShockwave(fruit.x, fruit.y, fruit.juiceColor, isFoot ? 220 : 165);
    this._spawnStarburst(fruit.x, fruit.y, '#ffffff', accentColor, isFoot ? 105 : 80);

    if (this.score > this.bestScores[this.gameMode]) {
      this.bestScores[this.gameMode] = this.score;
      this._saveBestScores();
    }

    this._emitHud(true);
  }

  _awardCombo(count, x, y) {
    if (count > this.maxCombo) this.maxCombo = count;
    const multiplier = this.doubleTimer > 0 ? 2 : 1;
    const bonus = count * multiplier;
    this.score += bonus;
    this.sound.playCombo(count);
    this._triggerShake(18, 0.32);
    this.sliceFlash = 0.28;
    this.sliceFlashColor = '#ffde59';

    const clampedX = Math.max(130, Math.min(this.width - 130, x));
    const clampedY = Math.max(140, Math.min(this.height - 140, y - 40));
    this._spawnShockwave(clampedX, clampedY, '#ffde59', 260);
    this._spawnStarburst(clampedX, clampedY, '#ffffff', '#ffbe0b', 120);
    this._spawnPopup(clampedX, clampedY, `🔥 ${count} 连击! +${bonus}`, '#ffde59', 46);

    if (this.score > this.bestScores[this.gameMode]) {
      this.bestScores[this.gameMode] = this.score;
      this._saveBestScores();
    }
    this._emitHud(true);
  }

  _handleMiss(x) {
    this.lives = Math.max(0, this.lives - 1);
    this.sound.playMiss();
    this.missFlash = 0.85;
    this._triggerShake(12, 0.25);
    const clampedX = Math.max(85, Math.min(this.width - 85, x));
    this.missMarks.push({
      x: clampedX,
      y: this.height - 60,
      life: 1.35,
      maxLife: 1.35,
    });
    this._spawnPopup(clampedX, this.height - 110, '漏切! -1 ❤️', '#ff4757', 30);
    this._emitHud();
    if (this.lives <= 0) {
      this.endGame('lives');
    }
  }

  _spawnFruitHalves(x, y, id, radius, angle, depthScale = 1) {
    const perp = angle + Math.PI / 2;
    const push = 220;
    this.halves.push(
      {
        id,
        side: 'left',
        x,
        y,
        radius,
        vx: -Math.cos(perp) * push - 60,
        vy: -Math.sin(perp) * push - 180,
        rotation: angle,
        rotSpeed: -5.4,
        rotX: 0,
        rotXSpeed: 6.2,
        depthScale,
        vz: 0.45, // flies slightly toward the camera in 3D!
        alpha: 1,
      },
      {
        id,
        side: 'right',
        x,
        y,
        radius,
        vx: Math.cos(perp) * push + 60,
        vy: Math.sin(perp) * push - 180,
        rotation: angle,
        rotSpeed: 5.4,
        rotX: 0,
        rotXSpeed: -6.2,
        depthScale,
        vz: -0.25, // flies slightly away in 3D!
        alpha: 1,
      }
    );
  }

  _spawnJuiceBurst(x, y, color, count = 30) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 160 + Math.random() * 680;
      const isSpark = i % 4 === 0;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 120,
        size: isSpark ? 3 + Math.random() * 4 : 4.5 + Math.random() * 9.5,
        color: isSpark ? '#ffffff' : color,
        gravity: isSpark ? 450 : 980,
        life: 0.48 + Math.random() * 0.42,
        maxLife: 0.9,
        glow: isSpark,
      });
    }
  }

  _spawnExplosion(x, y) {
    const colors = ['#ffffff', '#ffea00', '#ff6d00', '#ff1744', '#1f1f1f'];
    for (let i = 0; i < 68; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 220 + Math.random() * 920;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 5 + Math.random() * 13,
        color: colors[i % colors.length],
        gravity: 320,
        life: 0.65 + Math.random() * 0.5,
        maxLife: 1.15,
        glow: i % 2 === 0,
      });
    }
  }

  _spawnSplatter(x, y, color) {
    const blobs = [];
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * 54;
      blobs.push({ dx: Math.cos(a) * d, dy: Math.sin(a) * d, r: 10 + Math.random() * 24 });
    }
    this.splatters.push({
      x,
      y,
      color,
      blobs,
      life: 2.5,
      maxLife: 2.5,
      dripSpeed: 12 + Math.random() * 14,
    });
    if (this.splatters.length > 16) this.splatters.shift();
  }

  _spawnSlashLine(x, y, angle, color) {
    this.slashLines.push({
      x,
      y,
      angle,
      color,
      life: 0.28,
      maxLife: 0.28,
    });
  }

  _spawnShockwave(x, y, color, maxRadius = 180) {
    this.shockwaves.push({
      x,
      y,
      color,
      radius: 18,
      expandSpeed: maxRadius * 3.4,
      life: 0.32,
      maxLife: 0.32,
    });
  }

  _spawnStarburst(x, y, coreColor, outerColor, size = 85) {
    this.starbursts.push({
      x,
      y,
      coreColor,
      outerColor,
      size,
      rotation: Math.random() * Math.PI,
      life: 0.24,
      maxLife: 0.24,
    });
  }

  _spawnPopup(x, y, text, color = '#ffffff', size = 30) {
    this.popups.push({
      x,
      y,
      text,
      color,
      size,
      vy: -120,
      life: 1.05,
      maxLife: 1.05,
    });
  }

  _emitHud(scorePop = false) {
    this.callbacks.onHudUpdate?.({
      score: this.score,
      best: this.bestScores[this.gameMode],
      lives: this.lives,
      maxLives: this.maxLives,
      timeLeft: Math.ceil(this.timeLeft),
      mode: this.gameMode,
      freezeActive: this.freezeTimer > 0,
      doubleActive: this.doubleTimer > 0,
      scorePop,
    });
  }

  // ==================== RENDERING ====================
  _render(nowMs) {
    const ctx = this.ctx;
    ctx.save();

    if (this.shakeTime > 0) {
      const mag = this.shakeIntensity * (this.shakeTime / Math.max(0.05, this.shakeDuration));
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    // 1. Mirrored live camera background
    this._renderCamera(ctx);

    // 2. Subtle atmospheric vignette
    const vig = ctx.createRadialGradient(
      this.width / 2,
      this.height / 2,
      Math.min(this.width, this.height) * 0.28,
      this.width / 2,
      this.height / 2,
      Math.max(this.width, this.height) * 0.78
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0.03)');
    vig.addColorStop(1, 'rgba(8, 12, 26, 0.48)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, this.width, this.height);

    // 3. Optional pose skeleton overlay
    if (this.showSkeleton && this.latestLandmarks) {
      this._renderSkeleton(ctx, this.latestLandmarks);
    }

    // 4. Translucent juice splatters
    for (const s of this.splatters) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.42, (s.life / s.maxLife) * 0.48);
      ctx.fillStyle = s.color;
      for (const b of s.blobs) {
        ctx.beginPath();
        ctx.arc(s.x + b.dx, s.y + b.dy, b.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. 3D Menu / GameOver sliceable targets
    if (this.state === 'MENU' || this.state === 'GAMEOVER') {
      this._renderMenuTargets(ctx, nowMs);
    }

    // 6. Active fruits (3D-tumbling + depth scaling)
    for (const f of this.fruits) {
      this._renderFruit3D(ctx, f, nowMs);
    }

    // 7. Sliced fruit halves (3D flying apart)
    for (const h of this.halves) {
      const img = h.side === 'left' ? this.sprites.left[h.id] : this.sprites.right[h.id];
      if (!img) continue;
      ctx.save();
      ctx.globalAlpha = h.alpha;
      ctx.translate(h.x, h.y);
      ctx.rotate(h.rotation);
      const tiltY = 0.72 + 0.28 * Math.abs(Math.cos(h.rotX));
      const sc = Math.max(0.4, Math.min(1.8, h.depthScale));
      ctx.scale(sc, sc * tiltY);
      const drawSize = h.radius * 2.55;
      ctx.drawImage(img, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
      ctx.restore();
    }

    // 8. Expanding 3D shockwave rings
    for (const sw of this.shockwaves) {
      const ratio = sw.life / sw.maxLife;
      ctx.save();
      ctx.translate(sw.x, sw.y);
      ctx.globalAlpha = ratio * 0.85;
      ctx.strokeStyle = sw.color;
      ctx.shadowColor = sw.color;
      ctx.shadowBlur = 22;
      ctx.lineWidth = 10 * ratio;
      ctx.beginPath();
      ctx.ellipse(0, 0, sw.radius, sw.radius * 0.78, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 9. Impact starburst flares
    for (const sb of this.starbursts) {
      const ratio = sb.life / sb.maxLife;
      const r = sb.size * (1.25 - ratio * 0.4);
      ctx.save();
      ctx.translate(sb.x, sb.y);
      ctx.rotate(sb.rotation);
      ctx.globalAlpha = ratio;
      ctx.fillStyle = sb.coreColor;
      ctx.shadowColor = sb.outerColor;
      ctx.shadowBlur = 24;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const rad = i % 2 === 0 ? r : r * 0.22;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 10. Particles
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      if (p.glow) {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 12;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 11. Dramatic slash flash streaks
    for (const sl of this.slashLines) {
      const ratio = sl.life / sl.maxLife;
      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.rotate(sl.angle);
      ctx.globalAlpha = ratio;
      ctx.strokeStyle = sl.color;
      ctx.shadowColor = sl.color;
      ctx.shadowBlur = 24;
      ctx.lineWidth = 10 * ratio;
      ctx.beginPath();
      ctx.moveTo(-135, 0);
      ctx.lineTo(135, 0);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.shadowBlur = 0;
      ctx.lineWidth = 4 * ratio;
      ctx.beginPath();
      ctx.moveTo(-115, 0);
      ctx.lineTo(115, 0);
      ctx.stroke();
      ctx.restore();
    }

    // 12. Blade trails & glowing trackers
    this._renderTrailsAndTrackers(ctx, nowMs);

    // 13. Spring-bounce floating popups
    for (const p of this.popups) {
      const elapsed = p.maxLife - p.life;
      const ratio = Math.max(0, p.life / p.maxLife);
      // Punchy pop-in overshoot curve
      const popScale = elapsed < 0.12 ? 0.45 + (elapsed / 0.12) * 0.85 : Math.max(1, 1.3 - (elapsed - 0.12) * 1.4);

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(popScale, popScale);
      ctx.globalAlpha = Math.min(1, ratio * 1.5);
      ctx.font = `900 ${p.size}px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.82)';
      ctx.strokeText(p.text, 0, 0);
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, 0, 0);
      ctx.restore();
    }

    // 14. Missed fruit red X marks
    for (const m of this.missMarks) {
      const ratio = m.life / m.maxLife;
      ctx.save();
      ctx.globalAlpha = ratio;
      ctx.strokeStyle = '#ff2a3c';
      ctx.shadowColor = '#ff2a3c';
      ctx.shadowBlur = 18;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      const s = 22 + (1 - ratio) * 10;
      ctx.beginPath();
      ctx.moveTo(m.x - s, m.y - s);
      ctx.lineTo(m.x + s, m.y + s);
      ctx.moveTo(m.x + s, m.y - s);
      ctx.lineTo(m.x - s, m.y + s);
      ctx.stroke();
      ctx.restore();
    }

    // 15. Edge & impact flash overlays
    if (this.sliceFlash > 0) {
      ctx.save();
      ctx.globalAlpha = this.sliceFlash * 0.4;
      ctx.fillStyle = this.sliceFlashColor;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }
    if (this.freezeTimer > 0 && this.state === 'PLAYING') {
      const pulse = 0.3 + Math.sin(nowMs * 0.008) * 0.1;
      ctx.save();
      ctx.strokeStyle = `rgba(107, 229, 255, ${pulse + 0.38})`;
      ctx.lineWidth = 24;
      ctx.strokeRect(0, 0, this.width, this.height);
      ctx.restore();
    }
    if (this.doubleTimer > 0 && this.state === 'PLAYING') {
      const pulse = 0.28 + Math.sin(nowMs * 0.01) * 0.1;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 214, 10, ${pulse + 0.38})`;
      ctx.lineWidth = 16;
      ctx.strokeRect(10, 10, this.width - 20, this.height - 20);
      ctx.restore();
    }
    if (this.missFlash > 0) {
      ctx.save();
      const grad = ctx.createLinearGradient(0, this.height - 180, 0, this.height);
      grad.addColorStop(0, 'rgba(255, 42, 60, 0)');
      grad.addColorStop(1, `rgba(255, 42, 60, ${this.missFlash * 0.55})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, this.height - 180, this.width, 180);
      ctx.restore();
    }
    if (this.bombFlash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${this.bombFlash})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    ctx.restore();
  }

  _renderCamera(ctx) {
    if (this.video && this.video.readyState >= 2 && this.video.videoWidth > 0) {
      const vw = this.video.videoWidth;
      const vh = this.video.videoHeight;
      const videoAspect = vw / vh;
      const canvasAspect = this.width / this.height;

      let drawW = this.width;
      let drawH = this.height;
      let offsetX = 0;
      let offsetY = 0;

      if (videoAspect > canvasAspect) {
        drawH = this.height;
        drawW = this.height * videoAspect;
        offsetX = (this.width - drawW) / 2;
      } else {
        drawW = this.width;
        drawH = this.width / videoAspect;
        offsetY = (this.height - drawH) / 2;
      }

      ctx.save();
      ctx.translate(this.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(this.video, this.width - offsetX - drawW, offsetY, drawW, drawH);
      ctx.restore();
    } else {
      const bg = ctx.createLinearGradient(0, 0, 0, this.height);
      bg.addColorStop(0, '#0f172a');
      bg.addColorStop(1, '#1e1b4b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, this.width, this.height);
    }
  }

  _renderSkeleton(ctx, landmarks) {
    ctx.save();
    ctx.strokeStyle = 'rgba(77, 240, 255, 0.55)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const [a, b] of POSE_CONNECTIONS) {
      const la = landmarks[a];
      const lb = landmarks[b];
      if (!la || !lb || la.visibility < 0.35 || lb.visibility < 0.35) continue;
      ctx.beginPath();
      ctx.moveTo(la.x, la.y);
      ctx.lineTo(lb.x, lb.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderFruit3D(ctx, f, nowMs) {
    const img = this.sprites.whole[f.id];
    if (!img) return;
    ctx.save();
    ctx.translate(f.x, f.y);

    // 3D depth cast shadow
    const sc = f.depthScale || 1;
    ctx.save();
    ctx.translate(10 * sc, 16 * sc);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 0, f.radius * sc * 0.85, f.radius * sc * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.rotate(f.rotation);
    // Subtle 3D tumbling perspective foreshortening
    const tiltY = 0.86 + 0.14 * Math.cos(f.rotX);
    ctx.scale(sc, sc * tiltY);

    if (f.special === 'bomb') {
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.028);
      ctx.beginPath();
      ctx.arc(0, 4, f.radius + 10 + pulse * 8, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 45, 60, ${0.45 + pulse * 0.5})`;
      ctx.lineWidth = 5;
      ctx.stroke();
    } else if (f.special === 'freeze' || f.special === 'double') {
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.015);
      const auraColor = f.special === 'freeze' ? '#6be5ff' : '#ffd60a';
      ctx.beginPath();
      ctx.arc(0, 0, f.radius + 10 + pulse * 7, 0, Math.PI * 2);
      ctx.strokeStyle = auraColor;
      ctx.globalAlpha = 0.55 + pulse * 0.35;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    const drawSize = f.radius * 2.55;
    ctx.drawImage(img, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
    ctx.restore();
  }

  _renderMenuTargets(ctx, nowMs) {
    const locked = this.menuLockTimer > 0;
    for (const t of this.menuTargets) {
      const bobY = t.y + Math.sin(nowMs * 0.0032 + t.bobOffset) * 10;
      const tilt3D = 0.88 + 0.12 * Math.cos(nowMs * 0.0025 + t.bobOffset);

      ctx.save();
      ctx.translate(t.x, bobY);
      if (locked) ctx.globalAlpha = 0.55;

      // 3D Gyroscopic outer orbital rings
      ctx.save();
      ctx.rotate(nowMs * 0.0012);
      ctx.strokeStyle = t.ringColor;
      ctx.shadowColor = t.ringColor;
      ctx.shadowBlur = 22;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 0, t.radius + 26, (t.radius + 26) * 0.55, 0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.rotate(-nowMs * 0.0015);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.ellipse(0, 0, t.radius + 22, (t.radius + 22) * 0.62, -0.45, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Frosted 3D pedestal disc
      ctx.fillStyle = 'rgba(10, 15, 28, 0.58)';
      ctx.beginPath();
      ctx.arc(0, 0, t.radius + 10, 0, Math.PI * 2);
      ctx.fill();

      // 3D tumbling fruit icon
      const img = this.sprites.whole[t.spriteId];
      if (img) {
        ctx.save();
        ctx.rotate(t.rotation);
        ctx.scale(1, tilt3D);
        const s = t.radius * 2.15;
        ctx.drawImage(img, -s / 2, -s / 2, s, s);
        ctx.restore();
      }

      // Label below
      ctx.font = '900 26px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.88)';
      ctx.strokeText(t.label, 0, t.radius + 50);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(t.label, 0, t.radius + 50);

      ctx.font = '700 14px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.lineWidth = 4;
      const subText = locked ? `${Math.ceil(this.menuLockTimer)}秒后可挥手切开` : t.sublabel;
      ctx.strokeText(subText, 0, t.radius + 76);
      ctx.fillStyle = locked ? '#ffde59' : 'rgba(255, 255, 255, 0.9)';
      ctx.fillText(subText, 0, t.radius + 76);

      ctx.restore();
    }
  }

  _renderTrailsAndTrackers(ctx, nowMs) {
    // 1. Thick plasma neon blade trails
    for (const trail of this.trails.values()) {
      const pts = trail.points;
      if (pts.length < 2) continue;

      const isFoot = trail.kind === 'foot';
      const outerColor = isFoot ? '#ff9f1c' : '#00f5ff';
      const glowColor = isFoot ? '#ff4d00' : '#00b4d8';

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[i - 1];
        const p1 = pts[i];
        const progress = i / pts.length;
        const ageAlpha = Math.max(0, 1 - (nowMs - p1.time) / 1000 / BLADE_LIFE);
        const alpha = progress * ageAlpha;

        ctx.strokeStyle = outerColor;
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = 24;
        ctx.globalAlpha = alpha * 0.9;
        ctx.lineWidth = Math.max(3, progress * 24);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.shadowBlur = 0;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = Math.max(1.5, progress * 9);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Glowing 3D tracking rings on hands & feet
    for (const pt of this.activePoints) {
      if (pt.id === 'pointer') continue;
      const isFoot = pt.kind === 'foot';
      const color = isFoot ? '#ffae00' : '#4df0ff';
      const pulse = 1 + Math.sin(nowMs * 0.012) * 0.14;

      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 18;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 24 * pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = isFoot ? 'rgba(255, 174, 0, 0.28)' : 'rgba(77, 240, 255, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 14px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pt.label, 0, 1);
      ctx.restore();
    }
  }
}
