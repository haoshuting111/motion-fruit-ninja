// High-resolution procedural fruit, sliced-half, and special item sprite generator
// Renders crisp vector artwork onto offscreen canvases so there are zero CORS/broken-image issues.

export const FRUIT_CATALOG = [
  {
    id: 'watermelon',
    name: '西瓜',
    radius: 82,
    score: 1,
    juiceColor: '#ff3b5c',
    rindColor: '#1f8a4c',
    special: null,
  },
  {
    id: 'orange',
    name: '香橙',
    radius: 68,
    score: 1,
    juiceColor: '#ff9500',
    rindColor: '#ff7b00',
    special: null,
  },
  {
    id: 'apple',
    name: '红苹果',
    radius: 66,
    score: 1,
    juiceColor: '#ff4757',
    rindColor: '#d92638',
    special: null,
  },
  {
    id: 'kiwi',
    name: '猕猴桃',
    radius: 62,
    score: 1,
    juiceColor: '#7bed3b',
    rindColor: '#8d6e48',
    special: null,
  },
  {
    id: 'strawberry',
    name: '草莓',
    radius: 60,
    score: 1,
    juiceColor: '#ff2e63',
    rindColor: '#ff1e56',
    special: null,
  },
  {
    id: 'pineapple',
    name: '菠萝',
    radius: 78,
    score: 2,
    juiceColor: '#ffd32a',
    rindColor: '#e59819',
    special: null,
  },
  {
    id: 'dragonfruit',
    name: '火龙果',
    radius: 74,
    score: 2,
    juiceColor: '#ff4db8',
    rindColor: '#e61c7e',
    special: null,
  },
  {
    id: 'banana',
    name: '香蕉',
    radius: 68,
    score: 1,
    juiceColor: '#ffe14d',
    rindColor: '#f7c927',
    special: null,
  },
];

export const SPECIAL_CATALOG = {
  freeze: {
    id: 'freeze',
    name: '冰冻果',
    radius: 72,
    score: 2,
    juiceColor: '#6be5ff',
    rindColor: '#12c2e9',
    special: 'freeze',
  },
  double: {
    id: 'double',
    name: '双倍金果',
    radius: 74,
    score: 3,
    juiceColor: '#ffe066',
    rindColor: '#ffb703',
    special: 'double',
  },
  bomb: {
    id: 'bomb',
    name: '炸弹',
    radius: 66,
    score: 0,
    juiceColor: '#ff5500',
    rindColor: '#222222',
    special: 'bomb',
  },
};

const SPRITE_SIZE = 240;
const HALF = SPRITE_SIZE / 2;
const ART_SCALE = SPRITE_SIZE / 160;

function createOffscreen() {
  const c = document.createElement('canvas');
  c.width = SPRITE_SIZE;
  c.height = SPRITE_SIZE;
  return c;
}

function drawGloss(ctx, x, y, rx, ry, rot = -0.5, alpha = 0.35) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWholeSprite(id) {
  const canvas = createOffscreen();
  const ctx = canvas.getContext('2d');
  ctx.translate(HALF, HALF);
  ctx.scale(ART_SCALE, ART_SCALE);

  // Subtle drop shadow
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 5;

  switch (id) {
    case 'watermelon': {
      const grad = ctx.createRadialGradient(-16, -16, 10, 0, 0, 62);
      grad.addColorStop(0, '#38c172');
      grad.addColorStop(0.75, '#1e824c');
      grad.addColorStop(1, '#0f4d2c');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 58, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowColor = 'transparent';
      // Stripes
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, 58, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = '#0d3d22';
      ctx.lineWidth = 7;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 22, -64);
        ctx.quadraticCurveTo(i * 28 + 10, 0, i * 22, 64);
        ctx.stroke();
      }
      ctx.restore();
      drawGloss(ctx, -20, -22, 18, 9, -0.6, 0.32);
      break;
    }

    case 'orange': {
      const grad = ctx.createRadialGradient(-15, -16, 8, 0, 0, 52);
      grad.addColorStop(0, '#ffc34d');
      grad.addColorStop(0.6, '#ff8c00');
      grad.addColorStop(1, '#d95300');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 50, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowColor = 'transparent';
      // Pores
      ctx.fillStyle = 'rgba(180, 65, 0, 0.28)';
      for (let i = 0; i < 18; i++) {
        const a = i * 2.39996;
        const r = Math.sqrt(i) * 9.5;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      // Stem + leaf
      ctx.fillStyle = '#38b000';
      ctx.beginPath();
      ctx.ellipse(12, -52, 14, 7, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6c4a2a';
      ctx.fillRect(-3, -58, 6, 10);
      drawGloss(ctx, -18, -18, 15, 8, -0.6, 0.35);
      break;
    }

    case 'apple': {
      const grad = ctx.createRadialGradient(-14, -14, 8, 0, 4, 54);
      grad.addColorStop(0, '#ff6b7a');
      grad.addColorStop(0.55, '#e62239');
      grad.addColorStop(1, '#8f0d1e');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -40);
      ctx.bezierCurveTo(32, -56, 56, -22, 46, 18);
      ctx.bezierCurveTo(38, 52, 12, 54, 0, 44);
      ctx.bezierCurveTo(-12, 54, -38, 52, -46, 18);
      ctx.bezierCurveTo(-56, -22, -32, -56, 0, -40);
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#6b4226';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -38);
      ctx.quadraticCurveTo(4, -54, 9, -60);
      ctx.stroke();

      ctx.fillStyle = '#40c057';
      ctx.beginPath();
      ctx.ellipse(17, -50, 14, 7, -0.45, 0, Math.PI * 2);
      ctx.fill();
      drawGloss(ctx, -19, -15, 13, 20, -0.35, 0.32);
      break;
    }

    case 'kiwi': {
      const grad = ctx.createRadialGradient(-10, -10, 6, 0, 0, 48);
      grad.addColorStop(0, '#b58d5b');
      grad.addColorStop(0.7, '#876038');
      grad.addColorStop(1, '#573a1f');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 44, 50, 0.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowColor = 'transparent';
      // Green peek slice badge
      ctx.fillStyle = '#70e000';
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e9ffba';
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 14, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1b1b1b';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 19, Math.sin(a) * 21, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      drawGloss(ctx, -14, -18, 12, 6, -0.5, 0.28);
      break;
    }

    case 'strawberry': {
      const grad = ctx.createRadialGradient(-12, -10, 6, 0, 8, 52);
      grad.addColorStop(0, '#ff5c8a');
      grad.addColorStop(0.55, '#ff1744');
      grad.addColorStop(1, '#9e0028');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 50);
      ctx.bezierCurveTo(38, 30, 48, -16, 26, -34);
      ctx.bezierCurveTo(12, -44, -12, -44, -26, -34);
      ctx.bezierCurveTo(-48, -16, -38, 30, 0, 50);
      ctx.fill();

      ctx.shadowColor = 'transparent';
      // Seeds
      ctx.fillStyle = '#ffe082';
      const seeds = [
        [-18, -12], [0, -14], [18, -12],
        [-22, 6], [-7, 4], [7, 4], [22, 6],
        [-12, 24], [0, 22], [12, 24], [0, 36],
      ];
      for (const [sx, sy] of seeds) {
        ctx.beginPath();
        ctx.ellipse(sx, sy, 2.2, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Crown leaves
      ctx.fillStyle = '#2ec456';
      for (let i = -2; i <= 2; i++) {
        ctx.save();
        ctx.translate(i * 9, -38);
        ctx.rotate(i * 0.35);
        ctx.beginPath();
        ctx.ellipse(0, 0, 11, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      drawGloss(ctx, -14, -18, 10, 14, -0.4, 0.26);
      break;
    }

    case 'pineapple': {
      // Crown leaves
      ctx.fillStyle = '#2dc653';
      for (let i = -2; i <= 2; i++) {
        ctx.save();
        ctx.translate(i * 8, -42);
        ctx.rotate(i * 0.28);
        ctx.beginPath();
        ctx.moveTo(0, 8);
        ctx.quadraticCurveTo(9, -18, 0, -32);
        ctx.quadraticCurveTo(-9, -18, 0, 8);
        ctx.fill();
        ctx.restore();
      }
      // Body
      const grad = ctx.createRadialGradient(-14, -4, 8, 0, 10, 52);
      grad.addColorStop(0, '#ffe14d');
      grad.addColorStop(0.65, '#f59f00');
      grad.addColorStop(1, '#b86200');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 12, 42, 48, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, 12, 42, 48, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = 'rgba(130, 60, 0, 0.45)';
      ctx.lineWidth = 3;
      for (let i = -5; i <= 5; i++) {
        ctx.beginPath();
        ctx.moveTo(-60, i * 18 - 30);
        ctx.lineTo(60, i * 18 + 50);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(60, i * 18 - 30);
        ctx.lineTo(-60, i * 18 + 50);
        ctx.stroke();
      }
      ctx.restore();
      drawGloss(ctx, -16, -6, 12, 18, -0.35, 0.3);
      break;
    }

    case 'dragonfruit': {
      const grad = ctx.createRadialGradient(-14, -14, 8, 0, 0, 54);
      grad.addColorStop(0, '#ff6ec7');
      grad.addColorStop(0.6, '#e61c7e');
      grad.addColorStop(1, '#8c0d4d');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 46, 54, 0.15, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowColor = 'transparent';
      // Green tips / scales
      const scales = [
        [-38, -22, -0.8], [38, -18, 0.8], [-42, 14, -1.2], [42, 18, 1.2], [0, -54, 0],
      ];
      for (const [x, y, r] of scales) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(r);
        ctx.fillStyle = '#80ed99';
        ctx.beginPath();
        ctx.moveTo(-8, 10);
        ctx.quadraticCurveTo(0, -14, 8, 10);
        ctx.fill();
        ctx.restore();
      }
      // White flesh preview
      ctx.fillStyle = '#fff5fa';
      ctx.beginPath();
      ctx.ellipse(0, 0, 31, 38, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#222';
      for (let i = 0; i < 20; i++) {
        const a = i * 2.39996;
        const r = Math.sqrt(i) * 6.5;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'banana': {
      ctx.rotate(-0.35);
      const grad = ctx.createLinearGradient(-45, -30, 45, 35);
      grad.addColorStop(0, '#fff37a');
      grad.addColorStop(0.55, '#ffd426');
      grad.addColorStop(1, '#d99b00');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-48, -18);
      ctx.quadraticCurveTo(-5, 48, 52, -8);
      ctx.quadraticCurveTo(10, 12, -48, -18);
      ctx.closePath();
      // Fuller banana crescent
      ctx.beginPath();
      ctx.moveTo(-46, -24);
      ctx.bezierCurveTo(-18, 38, 28, 36, 52, -16);
      ctx.bezierCurveTo(40, 2, -6, 10, -40, -30);
      ctx.closePath();
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#5c4028';
      ctx.beginPath();
      ctx.arc(-44, -27, 5, 0, Math.PI * 2);
      ctx.arc(51, -15, 4, 0, Math.PI * 2);
      ctx.fill();
      drawGloss(ctx, -4, 6, 22, 5, 0.1, 0.35);
      break;
    }

    case 'freeze': {
      // Glowing icy crystal fruit
      ctx.shadowColor = '#00e5ff';
      ctx.shadowBlur = 22;
      const grad = ctx.createRadialGradient(-14, -14, 6, 0, 0, 52);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.35, '#80f5ff');
      grad.addColorStop(0.75, '#00b4d8');
      grad.addColorStop(1, '#005f99');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 48, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowColor = 'transparent';
      // Snowflake icon in center
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -28);
        ctx.moveTo(0, -16);
        ctx.lineTo(-7, -22);
        ctx.moveTo(0, -16);
        ctx.lineTo(7, -22);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'double': {
      // Golden 2X Star Fruit
      ctx.shadowColor = '#ffd000';
      ctx.shadowBlur = 24;
      const grad = ctx.createRadialGradient(-10, -10, 6, 0, 0, 54);
      grad.addColorStop(0, '#fff9c4');
      grad.addColorStop(0.45, '#ffd60a');
      grad.addColorStop(0.85, '#ff9e00');
      grad.addColorStop(1, '#b85d00');
      ctx.fillStyle = grad;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const r = i % 2 === 0 ? 54 : 28;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#7a3500';
      ctx.font = '900 28px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('2X', 0, 3);
      break;
    }

    case 'bomb': {
      // Menacing glossy black bomb with red danger aura & fuse
      ctx.shadowColor = 'rgba(255, 45, 45, 0.75)';
      ctx.shadowBlur = 22;
      const grad = ctx.createRadialGradient(-16, -16, 6, 0, 4, 52);
      grad.addColorStop(0, '#5a5f6b');
      grad.addColorStop(0.4, '#23262d');
      grad.addColorStop(1, '#0b0c10');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 6, 46, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowColor = 'transparent';
      // Metallic fuse cap
      ctx.fillStyle = '#4a4e59';
      ctx.fillRect(-11, -46, 22, 12);

      // Curved fuse
      ctx.strokeStyle = '#d4a373';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -46);
      ctx.quadraticCurveTo(14, -64, 28, -56);
      ctx.stroke();

      // Spark
      ctx.fillStyle = '#ffea00';
      ctx.beginPath();
      ctx.arc(30, -55, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff3d00';
      ctx.beginPath();
      ctx.arc(30, -55, 4, 0, Math.PI * 2);
      ctx.fill();

      // Red warning X
      ctx.strokeStyle = '#ff2a3c';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-16, -10);
      ctx.lineTo(16, 22);
      ctx.moveTo(16, -10);
      ctx.lineTo(-16, 22);
      ctx.stroke();

      drawGloss(ctx, -18, -14, 12, 7, -0.6, 0.25);
      break;
    }
  }

  return canvas;
}

// Create left/right sliced halves from the whole sprite with bright inner flesh cut-edge
function createHalfSprite(wholeCanvas, side, fleshColor) {
  const canvas = createOffscreen();
  const ctx = canvas.getContext('2d');

  ctx.save();
  ctx.beginPath();
  if (side === 'left') {
    ctx.rect(0, 0, HALF, SPRITE_SIZE);
  } else {
    ctx.rect(HALF, 0, HALF, SPRITE_SIZE);
  }
  ctx.clip();
  ctx.drawImage(wholeCanvas, 0, 0);

  // Subtle bright cut edge highlight
  ctx.fillStyle = fleshColor;
  ctx.globalAlpha = 0.72;
  ctx.fillRect(side === 'left' ? HALF - 6 : HALF, 38, 6, SPRITE_SIZE - 76);
  ctx.restore();

  return canvas;
}

export class SpriteBank {
  constructor() {
    this.whole = {};
    this.left = {};
    this.right = {};
    this._buildAll();
  }

  _buildAll() {
    const allItems = [...FRUIT_CATALOG, ...Object.values(SPECIAL_CATALOG)];
    for (const item of allItems) {
      const whole = drawWholeSprite(item.id);
      this.whole[item.id] = whole;
      this.left[item.id] = createHalfSprite(whole, 'left', item.juiceColor);
      this.right[item.id] = createHalfSprite(whole, 'right', item.juiceColor);
    }
  }
}
