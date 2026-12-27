// MediaPipe PoseLandmarker wrapper for real-time full-body (hands + feet) motion tracking

const VISION_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';

// Skeleton connections for optional visual guide
export const POSE_CONNECTIONS = [
  [11, 12], // shoulders
  [11, 13], [13, 15], // left arm
  [12, 14], [14, 16], // right arm
  [11, 23], [12, 24], [23, 24], // torso
  [23, 25], [25, 27], [27, 31], // left leg
  [24, 26], [26, 28], [28, 32], // right leg
];

export class PoseTracker {
  constructor() {
    this.landmarker = null;
    this.video = null;
    this.stream = null;
    this.ready = false;
    this.lastVideoTime = -1;
    this.smoothed = {
      leftHand: null,
      rightHand: null,
      leftFoot: null,
      rightFoot: null,
    };
    this.landmarks = null;
    this.feetVisible = false;
    this.handsVisible = false;
  }

  async init(videoEl, onStatus = () => {}) {
    this.video = videoEl;

    // 1. Request webcam
    onStatus('正在请求摄像头权限...');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('当前浏览器不支持摄像头访问，请使用新版 Chrome / Edge 浏览器。');
    }

    this.stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: 'user',
      },
      audio: false,
    });

    this.video.srcObject = this.stream;
    await new Promise((resolve) => {
      this.video.onloadedmetadata = () => {
        this.video.play().then(resolve).catch(resolve);
      };
    });

    // 2. Load MediaPipe Vision bundle dynamically
    onStatus('正在加载 AI 肢体识别引擎...');
    const visionModule = await import(`${VISION_CDN}/vision_bundle.mjs`);
    const { FilesetResolver, PoseLandmarker } = visionModule;

    const fileset = await FilesetResolver.forVisionTasks(`${VISION_CDN}/wasm`);

    onStatus('正在初始化全身姿态模型...');
    try {
      this.landmarker = await PoseLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: MODEL_URL,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.45,
        minPosePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
    } catch (gpuErr) {
      console.warn('GPU delegate failed, falling back to CPU:', gpuErr);
      this.landmarker = await PoseLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: MODEL_URL,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.45,
        minPosePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
    }

    this.ready = true;
    onStatus('准备就绪！');
  }

  // Convert normalized video coordinates (0..1) into canvas pixel coordinates,
  // accounting for object-fit: cover cropping and horizontal mirroring.
  mapToCanvas(normX, normY, canvasW, canvasH) {
    const vw = this.video?.videoWidth || 1280;
    const vh = this.video?.videoHeight || 720;
    const videoAspect = vw / vh;
    const canvasAspect = canvasW / canvasH;

    let drawW = canvasW;
    let drawH = canvasH;
    let offsetX = 0;
    let offsetY = 0;

    if (videoAspect > canvasAspect) {
      drawH = canvasH;
      drawW = canvasH * videoAspect;
      offsetX = (canvasW - drawW) / 2;
    } else {
      drawW = canvasW;
      drawH = canvasW / videoAspect;
      offsetY = (canvasH - drawH) / 2;
    }

    // Mirror horizontally so movement feels like looking in a mirror
    const mirroredX = 1 - normX;
    return {
      x: offsetX + mirroredX * drawW,
      y: offsetY + normY * drawH,
    };
  }

  // Extrapolate from wrist -> index finger so the tracking point lands right on the fingertip
  _pickFingerTipPoint(lms, indexIdx, wristIdx, minVis = 0.35) {
    const idx = lms[indexIdx];
    const wrist = lms[wristIdx];
    const idxOk = idx && (idx.visibility ?? 1) >= minVis;
    const wristOk = wrist && (wrist.visibility ?? 1) >= minVis;

    if (idxOk && wristOk) {
      const dx = idx.x - wrist.x;
      const dy = idx.y - wrist.y;
      const len = Math.hypot(dx, dy);
      // Cap extension to avoid noisy jumps when hand is very close to camera
      const ext = len > 0.005 ? Math.min(0.45, 0.075 / len) : 0;
      return {
        x: idx.x + dx * ext,
        y: idx.y + dy * ext,
        vis: idx.visibility ?? 1,
      };
    }
    if (idxOk) return { x: idx.x, y: idx.y, vis: idx.visibility ?? 1 };
    if (wristOk) return { x: wrist.x, y: wrist.y, vis: wrist.visibility ?? 1 };
    return null;
  }

  _pickWeightedPoint(lms, primaryIdx, fallbackIdx, minVis = 0.45) {
    const p = lms[primaryIdx];
    const f = lms[fallbackIdx];
    const pOk = p && (p.visibility ?? 1) >= minVis;
    const fOk = f && (f.visibility ?? 1) >= minVis;

    if (pOk && fOk) {
      return {
        x: p.x * 0.65 + f.x * 0.35,
        y: p.y * 0.65 + f.y * 0.35,
        vis: Math.max(p.visibility ?? 1, f.visibility ?? 1),
      };
    }
    if (pOk) return { x: p.x, y: p.y, vis: p.visibility ?? 1 };
    if (fOk) return { x: f.x, y: f.y, vis: f.visibility ?? 1 };
    return null;
  }

  _smoothPoint(key, rawPt, canvasW, canvasH, alpha = 0.68) {
    if (!rawPt) {
      this.smoothed[key] = null;
      return null;
    }
    const mapped = this.mapToCanvas(rawPt.x, rawPt.y, canvasW, canvasH);
    const prev = this.smoothed[key];
    if (!prev) {
      this.smoothed[key] = { x: mapped.x, y: mapped.y, vis: rawPt.vis };
    } else {
      // Ultra-snappy adaptive smoothing: near-zero lag during slashes
      const dist = Math.hypot(mapped.x - prev.x, mapped.y - prev.y);
      const dynamicAlpha = Math.min(0.96, alpha + dist / 140);
      this.smoothed[key] = {
        x: prev.x + (mapped.x - prev.x) * dynamicAlpha,
        y: prev.y + (mapped.y - prev.y) * dynamicAlpha,
        vis: rawPt.vis,
      };
    }
    return this.smoothed[key];
  }

  detect(nowMs, canvasW, canvasH, trackingMode = 'full') {
    if (!this.ready || !this.landmarker || !this.video || this.video.readyState < 2) {
      return { points: [], landmarks: null, feetVisible: false, handsVisible: false };
    }

    if (this.video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = this.video.currentTime;
      const result = this.landmarker.detectForVideo(this.video, nowMs);
      this.landmarks = result?.landmarks?.[0] || null;
    }

    const lms = this.landmarks;
    if (!lms) {
      this.smoothed.leftHand = null;
      this.smoothed.rightHand = null;
      this.smoothed.leftFoot = null;
      this.smoothed.rightFoot = null;
      this.feetVisible = false;
      this.handsVisible = false;
      return { points: [], landmarks: null, feetVisible: false, handsVisible: false };
    }

    // Hands: positioned on fingertips (extrapolated along wrist -> index finger)
    const rawLH = this._pickFingerTipPoint(lms, 19, 15, 0.35);
    const rawRH = this._pickFingerTipPoint(lms, 20, 16, 0.35);
    // Feet: foot index/toe (31/32) blended with ankle (27/28)
    const rawLF = this._pickWeightedPoint(lms, 31, 27, 0.42);
    const rawRF = this._pickWeightedPoint(lms, 32, 28, 0.42);

    const lh = this._smoothPoint('leftHand', rawLH, canvasW, canvasH);
    const rh = this._smoothPoint('rightHand', rawRH, canvasW, canvasH);
    const lf = trackingMode === 'full' ? this._smoothPoint('leftFoot', rawLF, canvasW, canvasH) : null;
    const rf = trackingMode === 'full' ? this._smoothPoint('rightFoot', rawRF, canvasW, canvasH) : null;

    // Check if feet are actually inside the visible frame bounds (0..1)
    const inFrame = (pt) => pt && pt.x >= -0.05 && pt.x <= 1.05 && pt.y >= 0 && pt.y <= 1.02;
    this.handsVisible = Boolean(inFrame(rawLH) || inFrame(rawRH));
    this.feetVisible = Boolean(inFrame(rawLF) || inFrame(rawRF));

    const points = [];
    if (lh) points.push({ id: 'leftHand', kind: 'hand', label: '手', ...lh });
    if (rh) points.push({ id: 'rightHand', kind: 'hand', label: '手', ...rh });
    if (lf) points.push({ id: 'leftFoot', kind: 'foot', label: '脚', ...lf });
    if (rf) points.push({ id: 'rightFoot', kind: 'foot', label: '脚', ...rf });

    const mappedLandmarks = lms.map((lm) => {
      const m = this.mapToCanvas(lm.x, lm.y, canvasW, canvasH);
      return { x: m.x, y: m.y, visibility: lm.visibility ?? 1 };
    });

    return {
      points,
      landmarks: mappedLandmarks,
      feetVisible: this.feetVisible,
      handsVisible: this.handsVisible,
    };
  }

  destroy() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
  }
}
