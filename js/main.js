import { SoundEngine } from './audio.js';
import { PoseTracker } from './pose.js';
import { FruitNinjaGame } from './game.js';

const videoEl = document.getElementById('webcam');
const canvasEl = document.getElementById('gameCanvas');

const hudEl = document.getElementById('hud');
const scoreCardEl = document.querySelector('.score-card');
const scoreValueEl = document.getElementById('scoreValue');
const bestValueEl = document.getElementById('bestValue');
const modeBadgeEl = document.getElementById('modeBadge');
const livesDisplayEl = document.getElementById('livesDisplay');
const timerDisplayEl = document.getElementById('timerDisplay');
const timerValueEl = document.getElementById('timerValue');
const freezeBadgeEl = document.getElementById('freezeBadge');
const doubleBadgeEl = document.getElementById('doubleBadge');

const btnRules = document.getElementById('btnRules');
const btnTrackingMode = document.getElementById('btnTrackingMode');
const trackingIconEl = document.getElementById('trackingIcon');
const trackingLabelEl = document.getElementById('trackingLabel');
const btnSkeleton = document.getElementById('btnSkeleton');
const btnMute = document.getElementById('btnMute');
const btnPause = document.getElementById('btnPause');

const menuBannerEl = document.getElementById('menuBanner');
const gameOverCardEl = document.getElementById('gameOverCard');
const gameOverBadgeEl = document.getElementById('gameOverBadge');
const finalScoreEl = document.getElementById('finalScore');
const newBestTagEl = document.getElementById('newBestTag');
const statFruitsEl = document.getElementById('statFruits');
const statComboEl = document.getElementById('statCombo');
const statHandsEl = document.getElementById('statHands');
const statFeetEl = document.getElementById('statFeet');
const btnGoRetry = document.getElementById('btnGoRetry');
const btnGoMenu = document.getElementById('btnGoMenu');

const pauseOverlayEl = document.getElementById('pauseOverlay');
const btnResume = document.getElementById('btnResume');
const btnPauseRules = document.getElementById('btnPauseRules');
const btnRestart = document.getElementById('btnRestart');
const btnBackMenu = document.getElementById('btnBackMenu');

const rulesOverlayEl = document.getElementById('rulesOverlay');
const btnCloseRules = document.getElementById('btnCloseRules');
let pausedByRules = false;

const loadingOverlayEl = document.getElementById('loadingOverlay');
const loadingStatusEl = document.getElementById('loadingStatus');
const errorBoxEl = document.getElementById('errorBox');
const errorTextEl = document.getElementById('errorText');
const btnRetryCam = document.getElementById('btnRetryCam');
const btnMouseOnly = document.getElementById('btnMouseOnly');

const feetHintEl = document.getElementById('feetHint');

const sound = new SoundEngine();
const poseTracker = new PoseTracker();

function renderHearts(lives, maxLives) {
  let html = '';
  for (let i = 0; i < maxLives; i++) {
    html += `<span class="heart ${i >= lives ? 'lost' : ''}">❤️</span>`;
  }
  livesDisplayEl.innerHTML = html;
}

const game = new FruitNinjaGame(canvasEl, videoEl, poseTracker, sound, {
  onHudUpdate: ({ score, best, lives, maxLives, timeLeft, mode, freezeActive, doubleActive, scorePop }) => {
    scoreValueEl.textContent = String(score);
    bestValueEl.textContent = String(best);

    if (scorePop && scoreCardEl) {
      scoreCardEl.classList.remove('pop');
      void scoreCardEl.offsetWidth;
      scoreCardEl.classList.add('pop');
    }

    if (game.state === 'PLAYING' || game.state === 'PAUSED') {
      modeBadgeEl.classList.remove('hidden');
      if (mode === 'classic') {
        modeBadgeEl.textContent = '🍉 经典模式';
        livesDisplayEl.classList.remove('hidden');
        timerDisplayEl.classList.add('hidden');
        renderHearts(lives, maxLives);
      } else {
        modeBadgeEl.textContent = '⏱️ 60秒限时';
        livesDisplayEl.classList.add('hidden');
        timerDisplayEl.classList.remove('hidden');
        timerValueEl.textContent = String(timeLeft);
        timerDisplayEl.classList.toggle('urgent', timeLeft <= 10);
      }
    }

    freezeBadgeEl.classList.toggle('hidden', !freezeActive);
    doubleBadgeEl.classList.toggle('hidden', !doubleActive);
  },

  onStateChange: (state, payload = {}) => {
    menuBannerEl.classList.toggle('hidden', state !== 'MENU');
    gameOverCardEl.classList.toggle('hidden', state !== 'GAMEOVER');
    pauseOverlayEl.classList.toggle('hidden', state !== 'PAUSED');
    btnPause.classList.toggle('hidden', state !== 'PLAYING' && state !== 'PAUSED');

    if (state === 'MENU' || state === 'GAMEOVER') {
      modeBadgeEl.classList.add('hidden');
      livesDisplayEl.classList.add('hidden');
      timerDisplayEl.classList.add('hidden');
    }
    if (state === 'GAMEOVER') {
      gameOverBadgeEl.textContent =
        payload.reason === 'bomb'
          ? '💥 切到炸弹！'
          : payload.reason === 'timeout'
          ? '⏱️ 时间到！'
          : '🍉 游戏结束';
      finalScoreEl.textContent = String(payload.score ?? 0);
      newBestTagEl.classList.toggle('hidden', !payload.isNewBest);
      statFruitsEl.textContent = String(payload.fruitsSliced ?? 0);
      statComboEl.textContent = `${payload.maxCombo ?? 0}x`;
      statHandsEl.textContent = String(payload.handSlices ?? 0);
      statFeetEl.textContent = String(payload.footSlices ?? 0);
    }
  },

  onFeetHint: (show) => {
    feetHintEl.classList.toggle('hidden', !show || game.state === 'LOADING');
  },
});

// ==================== CONTROLS ====================
btnTrackingMode.addEventListener('click', () => {
  const next = game.trackingMode === 'full' ? 'hands' : 'full';
  game.setTrackingMode(next);
  trackingIconEl.textContent = next === 'full' ? '🤸' : '✋';
  trackingLabelEl.textContent = next === 'full' ? '手脚全开' : '仅双手';
  btnTrackingMode.classList.toggle('active', next === 'hands');
});

btnSkeleton.addEventListener('click', () => {
  const next = !game.showSkeleton;
  game.setShowSkeleton(next);
  btnSkeleton.classList.toggle('active', next);
});

btnMute.addEventListener('click', () => {
  const next = !sound.muted;
  sound.setMuted(next);
  btnMute.textContent = next ? '🔇' : '🔊';
});

function openRules() {
  if (game.state === 'PLAYING') {
    pausedByRules = true;
    game.togglePause();
    pauseOverlayEl.classList.add('hidden');
  } else {
    pausedByRules = false;
  }
  rulesOverlayEl.classList.remove('hidden');
}

function closeRules() {
  rulesOverlayEl.classList.add('hidden');
  if (pausedByRules && game.state === 'PAUSED') {
    pausedByRules = false;
    game.togglePause();
  }
}

btnRules.addEventListener('click', openRules);
btnPauseRules.addEventListener('click', () => {
  pauseOverlayEl.classList.add('hidden');
  pausedByRules = false;
  rulesOverlayEl.classList.remove('hidden');
});
btnCloseRules.addEventListener('click', () => {
  const wasPaused = !pausedByRules && game.state === 'PAUSED';
  closeRules();
  if (wasPaused) {
    pauseOverlayEl.classList.remove('hidden');
  }
});

btnPause.addEventListener('click', () => game.togglePause());
btnResume.addEventListener('click', () => game.togglePause());
btnRestart.addEventListener('click', () => game.startGame(game.gameMode));
btnBackMenu.addEventListener('click', () => game.enterMenu());
btnGoRetry.addEventListener('click', () => game.startGame(game.gameMode));
btnGoMenu.addEventListener('click', () => game.enterMenu());

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' || e.code === 'Escape') {
    if (game.state === 'PLAYING' || game.state === 'PAUSED') {
      e.preventDefault();
      game.togglePause();
    }
  } else if (e.key.toLowerCase() === 'm') {
    btnMute.click();
  }
});

// Mouse & Touch fallback blade
canvasEl.addEventListener('pointerdown', (e) => {
  game.onPointerStart(e.clientX, e.clientY);
});
canvasEl.addEventListener('pointermove', (e) => {
  game.onPointerMove(e.clientX, e.clientY);
});
window.addEventListener('pointerup', () => game.onPointerEnd());
window.addEventListener('pointercancel', () => game.onPointerEnd());

window.addEventListener('resize', () => game.resize());

// ==================== BOOTSTRAP ====================
async function bootCameraAndPose() {
  errorBoxEl.classList.add('hidden');
  loadingOverlayEl.classList.remove('hidden');
  loadingStatusEl.textContent = '正在启动摄像头与 AI 动作识别引擎...';

  try {
    await poseTracker.init(videoEl, (msg) => {
      loadingStatusEl.textContent = msg;
    });
    loadingOverlayEl.classList.add('hidden');
    hudEl.classList.remove('hidden');
    game.enterMenu();
  } catch (err) {
    console.error(err);
    loadingStatusEl.textContent = '无法启用摄像头体感识别';
    errorTextEl.textContent =
      err?.name === 'NotAllowedError'
        ? '摄像头权限被拒绝，请在浏览器地址栏允许使用摄像头后点击重试。'
        : err?.message || '初始化摄像头或姿态模型失败，请检查网络连接与摄像头状态。';
    errorBoxEl.classList.remove('hidden');
  }
}

btnRetryCam.addEventListener('click', () => bootCameraAndPose());
btnMouseOnly.addEventListener('click', () => {
  loadingOverlayEl.classList.add('hidden');
  hudEl.classList.remove('hidden');
  game.enterMenu();
});

game.startLoop();
bootCameraAndPose();
