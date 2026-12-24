import type { MaterialLevel, GameConfig } from '@/types'
import matterRaw from 'matter-js/build/matter.min.js?raw'

interface OfflineBuildOptions {
  title?: string
  levels?: MaterialLevel[]
  config?: Partial<GameConfig>
  authorName?: string
}

export function buildOfflineGame(options: OfflineBuildOptions = {}): string {
  const {
    title = 'MergeCraft 离线版',
    levels = [],
    config = {},
    authorName = '',
  } = options

  const levelsJson = JSON.stringify(levels)
  const configJson = JSON.stringify(config)

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no" />
<title>${title} · MergeCraft 离线版</title>
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', sans-serif;
  background: linear-gradient(135deg, #0ea5e9 0%, #d946ef 100%);
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  color: #18181b;
}
.wrap {
  background: white;
  border-radius: 24px;
  padding: 24px;
  width: 100%;
  max-width: 440px;
  box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25);
}
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}
.title {
  font-size: 20px;
  font-weight: 700;
  color: #0f172a;
  display: flex;
  align-items: center;
  gap: 8px;
}
.logo {
  width: 32px; height: 32px;
  border-radius: 10px;
  background: linear-gradient(135deg, #0ea5e9, #d946ef);
  color: white;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
}
.hud {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  padding: 0 4px;
}
.hud-item { display: flex; flex-direction: column; }
.hud-label { font-size: 11px; color: #71717a; }
.hud-value { font-size: 22px; font-weight: 700; color: #0ea5e9; font-variant-numeric: tabular-nums; }
.hud-high { font-size: 16px; color: #d97706; font-variant-numeric: tabular-nums; }
.next-box {
  display: flex;
  align-items: center;
  gap: 8px;
  background: #f4f4f5;
  padding: 6px 12px;
  border-radius: 12px;
  font-size: 12px;
  color: #52525b;
}
.next-ball {
  width: 28px; height: 28px;
  border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  color: rgba(255,255,255,0.9);
  font-size: 12px; font-weight: 700;
  box-shadow: inset 0 -3px 6px rgba(0,0,0,0.15);
}
.buttons { display: flex; gap: 8px; }
.icon-btn {
  width: 36px; height: 36px;
  border: none; border-radius: 10px;
  background: #f4f4f5; color: #52525b;
  cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center;
  transition: all 0.15s;
}
.icon-btn:hover { background: #e4e4e7; }
.canvas-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 5;
  background: #fafafa;
  border-radius: 18px;
  overflow: hidden;
  box-shadow: inset 0 0 0 1px #e4e4e7;
}
canvas { width: 100%; height: 100%; display: block; touch-action: none; cursor: crosshair; }
.overlay {
  position: absolute; inset: 0;
  background: rgba(0,0,0,0.55);
  backdrop-filter: blur(6px);
  display: none;
  align-items: center;
  justify-content: center;
  padding: 24px;
  text-align: center;
}
.overlay.show { display: flex; }
.dialog {
  background: white;
  padding: 28px 24px;
  border-radius: 20px;
  max-width: 100%;
  width: 280px;
  animation: pop 0.25s ease-out;
}
@keyframes pop {
  0% { transform: scale(0.8); opacity: 0; }
  60% { transform: scale(1.04); }
  100% { transform: scale(1); opacity: 1; }
}
.emoji { font-size: 40px; margin-bottom: 8px; }
.dialog h3 { font-size: 20px; margin-bottom: 8px; color: #18181b; }
.dialog .final {
  font-size: 40px; font-weight: 800; color: #0ea5e9;
  margin: 8px 0 4px; font-variant-numeric: tabular-nums;
}
.dialog .sub { color: #71717a; font-size: 13px; margin-bottom: 16px; }
.badge {
  display: inline-block;
  padding: 4px 10px;
  background: #fef3c7;
  color: #92400e;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  margin-bottom: 14px;
}
.btn-primary {
  width: 100%;
  padding: 12px;
  border: none;
  border-radius: 12px;
  background: linear-gradient(135deg, #0ea5e9, #d946ef);
  color: white;
  font-weight: 600;
  font-size: 15px;
  cursor: pointer;
  transition: transform 0.1s, box-shadow 0.15s;
  box-shadow: 0 6px 14px rgba(14,165,233,0.35);
}
.btn-primary:hover { transform: translateY(-1px); box-shadow: 0 8px 18px rgba(14,165,233,0.4); }
.btn-primary:active { transform: translateY(0); }
.hint { margin-top: 12px; text-align: center; font-size: 12px; color: #71717a; }
.footer {
  margin-top: 14px; text-align: center; font-size: 11px; color: #a1a1aa;
}
.paused {
  position: absolute; inset: 0;
  background: rgba(0,0,0,0.45); backdrop-filter: blur(4px);
  display: none; align-items: center; justify-content: center;
  color: white; font-size: 26px; font-weight: 700;
}
.paused.show { display: flex; }
.author { color: #a1a1aa; font-size: 11px; text-align: center; margin-top: 4px; }
</style>
</head>
<body>
<div class="wrap">
  <div class="header">
    <div class="title"><span class="logo">M</span>${title}</div>
    <div class="buttons">
      <button class="icon-btn" id="pauseBtn" title="暂停/继续">⏸</button>
      <button class="icon-btn" id="restartBtn" title="重新开始">↻</button>
    </div>
  </div>
  ${authorName ? `<div class="author">作者：${authorName} · MergeCraft 离线版</div>` : ''}
  <div class="hud">
    <div style="display:flex;gap:20px;">
      <div class="hud-item"><span class="hud-label">分数</span><span class="hud-value" id="score">0</span></div>
      <div class="hud-item"><span class="hud-label">🏆 最高</span><span class="hud-value hud-high" id="highScore">0</span></div>
    </div>
    <div class="next-box">
      <span>下一个:</span>
      <div class="next-ball" id="nextBall" style="background:#94a3b8">?</div>
    </div>
  </div>
  <div class="canvas-wrap">
    <canvas id="game"></canvas>
    <div class="paused" id="pausedMask">已暂停</div>
    <div class="overlay" id="gameOverOverlay">
      <div class="dialog">
        <div class="emoji">🎮</div>
        <h3>游戏结束</h3>
        <div class="sub">最终得分</div>
        <div class="final" id="finalScore">0</div>
        <div class="badge" id="newRecord" style="display:none">🏆 新纪录！</div>
        <div class="sub" id="finalSub">再接再厉，挑战更高分！</div>
        <button class="btn-primary" id="retryBtn">再来一局</button>
      </div>
    </div>
  </div>
  <div class="hint">点击或按空格投放 · ← → 调整位置</div>
  <div class="footer">MergeCraft 离线版 · 无需联网，双击文件即可游玩</div>
</div>
<script>/*__MATTER_JS__*/</script>
<script>
(function(){
  'use strict';
  const LEVELS = ${levelsJson}.length ? ${levelsJson} : [
    { level:1,name:'樱桃',radius:12,score:1,color:'#E74040' },
    { level:2,name:'草莓',radius:17,score:3,color:'#FF4757' },
    { level:3,name:'葡萄',radius:24,score:6,color:'#8E44AD' },
    { level:4,name:'橙子',radius:32,score:10,color:'#FF7F50' },
    { level:5,name:'柠檬',radius:40,score:15,color:'#F1C40F' },
    { level:6,name:'猕猴桃',radius:48,score:21,color:'#27AE60' },
    { level:7,name:'番茄',radius:56,score:28,color:'#E74C3C' },
    { level:8,name:'桃子',radius:64,score:36,color:'#FFB6C1' },
    { level:9,name:'菠萝',radius:72,score:45,color:'#F39C12' },
    { level:10,name:'椰子',radius:80,score:55,color:'#8B4513' },
    { level:11,name:'西瓜',radius:92,score:66,color:'#2ECC71' }
  ];
  const CFG = Object.assign({
    gravity: 1.2, wallBounciness: 0.1, friction: 0.5,
    deadLineY: 100, maxLevel: LEVELS.length
  }, ${configJson});

  const { Engine, World, Bodies, Body, Events } = Matter;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.getElementById('score');
  const highEl = document.getElementById('highScore');
  const nextBallEl = document.getElementById('nextBall');
  const overlay = document.getElementById('gameOverOverlay');
  const finalScoreEl = document.getElementById('finalScore');
  const newRecordEl = document.getElementById('newRecord');
  const finalSubEl = document.getElementById('finalSub');
  const pausedMask = document.getElementById('pausedMask');
  const retryBtn = document.getElementById('retryBtn');
  const restartBtn = document.getElementById('restartBtn');
  const pauseBtn = document.getElementById('pauseBtn');

  let canvasW, canvasH, dpr;
  function resize() {
    const rect = canvas.getBoundingClientRect();
    canvasW = rect.width; canvasH = rect.height;
    dpr = window.devicePixelRatio || 1;
    canvas.width = canvasW * dpr;
    canvas.height = canvasH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildWalls();
  }

  const engine = Engine.create({ gravity: { x: 0, y: CFG.gravity }, enableSleeping: true });
  const world = engine.world;
  // 墙/地板：用"重建"而不是 setPosition。原版宽高写反成 10×20 / 20×10 的细柱，球直接掉穿底部
  let walls = [];
  function buildWalls() {
    if (walls.length) World.remove(world, walls);
    const fw = Math.max(canvasW * 2, 2000);
    const fh = Math.max(canvasH * 2, 2000);
    const f = Bodies.rectangle(canvasW / 2, canvasH + 10, fw, 20, { isStatic: true, restitution: CFG.wallBounciness, friction: CFG.friction });
    const l = Bodies.rectangle(-10, canvasH / 2, 20, fh, { isStatic: true, restitution: CFG.wallBounciness, friction: CFG.friction });
    const r = Bodies.rectangle(canvasW + 10, canvasH / 2, 20, fh, { isStatic: true, restitution: CFG.wallBounciness, friction: CFG.friction });
    walls = [f, l, r];
    World.add(world, walls);
  }

  resize();
  window.addEventListener('resize', resize);

  let fruits = [];
  let score = 0;
  let highScore = parseInt(localStorage.getItem('mc_offline_high') || '0', 10) || 0;
  let currentIdx = randStart();
  let nextIdx = randStart();
  let gameOver = false;
  let paused = false;
  let canDrop = true;
  let lastDrop = 0;
  let previewX = canvasW / 2;
  let previewY = CFG.deadLineY - 10;
  let images = {};
  preloadImages();
  updateHUD();

  function preloadImages() {
    for (const lvl of LEVELS) {
      if (lvl.imageUrl) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = lvl.imageUrl;
        images[lvl.imageUrl] = img;
      }
    }
  }

  function randStart() {
    const max = Math.min(4, LEVELS.length - 2);
    return Math.floor(Math.random() * (max + 1));
  }

  function createBody(idx, x, y) {
    const lvl = LEVELS[idx];
    let b;
    if (lvl.vertices && lvl.vertices.length >= 3) {
      const scaled = lvl.vertices.map(v => ({ x: v.x * lvl.radius, y: v.y * lvl.radius }));
      b = Bodies.fromVertices(x, y, [scaled], {
        restitution: 0.2, friction: CFG.friction, frictionAir: 0.005,
        density: 0.002, label: 'fruit', slop: 0.02
      });
    } else {
      b = Bodies.circle(x, y, lvl.radius, {
        restitution: 0.2, friction: CFG.friction, frictionAir: 0.005,
        density: 0.002, label: 'fruit', slop: 0.02
      });
    }
    b.fruitIndex = idx;
    b.released = false;
    b.merging = false;
    b.age = 0;
    return b;
  }

  function drop() {
    const now = Date.now();
    if (!canDrop || gameOver || paused || now - lastDrop < 480) return;
    canDrop = false; lastDrop = now;
    const body = createBody(currentIdx, previewX, previewY);
    World.add(world, body);
    fruits.push(body);
    setTimeout(() => { body.released = true; }, 50);
    currentIdx = nextIdx;
    nextIdx = randStart();
    updateHUD();
    setTimeout(() => { canDrop = true; }, 480);
  }

  function addScore(delta) {
    score += delta;
    if (score > highScore) {
      highScore = score;
      try { localStorage.setItem('mc_offline_high', String(highScore)); } catch (_) {}
    }
    scoreEl.textContent = score.toLocaleString();
    highEl.textContent = highScore.toLocaleString();
  }

  function updateHUD() {
    scoreEl.textContent = score.toLocaleString();
    highEl.textContent = highScore.toLocaleString();
    const lvl = LEVELS[nextIdx];
    nextBallEl.style.background = lvl.color || '#94a3b8';
    // 优先显示真 SVG 图（preloadImages 已加载），否则回退到首字
    const img = lvl.imageUrl ? images[lvl.imageUrl] : null;
    if (img && img.complete && img.naturalWidth > 0 && typeof img.naturalWidth === 'number') {
      nextBallEl.innerHTML = '<img src="' + img.src + '" style="width:100%;height:100%;object-fit:contain;display:block;border-radius:50%;">';
    } else {
      nextBallEl.textContent = (lvl.name || '?').slice(0,1);
    }
  }

  Events.on(engine, 'collisionStart', (ev) => {
    for (const p of ev.pairs) {
      const a = p.bodyA, b = p.bodyB;
      if (a.label !== 'fruit' || b.label !== 'fruit') continue;
      if (a.fruitIndex !== b.fruitIndex) continue;
      if (a.merging || b.merging || !a.released || !b.released) continue;
      if (a.age < 3 || b.age < 3) continue;
      a.merging = true; b.merging = true;
      const midX = (a.position.x + b.position.x)/2;
      const midY = (a.position.y + b.position.y)/2;
      const next = a.fruitIndex + 1;
      setTimeout(() => {
        World.remove(world, a);
        World.remove(world, b);
        fruits = fruits.filter(f => f !== a && f !== b);
        if (next < LEVELS.length) {
          const nb = createBody(next, midX, midY);
          nb.released = true;
          World.add(world, nb);
          fruits.push(nb);
        }
        addScore(LEVELS[a.fruitIndex].score || 0);
      }, 100);
    }
  });

  function checkGameOver() {
    if (gameOver) return;
    for (const f of fruits) {
      if (f.released && !f.merging && f.age > 60) {
        const lvl = LEVELS[f.fruitIndex];
        const topY = (lvl.vertices && lvl.vertices.length >= 3) ? f.bounds.min.y : f.position.y - lvl.radius;
        if (topY < CFG.deadLineY) {
          triggerGameOver();
          return;
        }
      }
    }
  }

  function triggerGameOver() {
    gameOver = true;
    finalScoreEl.textContent = score.toLocaleString();
    const isRecord = score >= highScore && score > 0;
    newRecordEl.style.display = isRecord ? 'inline-block' : 'none';
    finalSubEl.textContent = isRecord ? '你打破了自己的最高纪录！' : '再接再厉，挑战更高分！';
    overlay.classList.add('show');
  }

  // 与主引擎 MergeGameEngine.drawFruitShape 一致：不裁剪、contain 模式、centroid 对齐
  function drawFruitShape(x, y, r, idx, angle) {
    const lvl = LEVELS[idx];
    const img = lvl.imageUrl ? images[lvl.imageUrl] : null;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle || 0);
    // vertices 已按重心归零用于物理，但 SVG 视觉以 viewBox 中心为基准，旋转时需反向平移对齐
    if (lvl.vertices && lvl.vertices.length >= 3) {
      const cx = lvl.vertices.reduce((s, v) => s + v.x, 0) / lvl.vertices.length;
      const cy = lvl.vertices.reduce((s, v) => s + v.y, 0) / lvl.vertices.length;
      ctx.translate(-cx * r, -cy * r);
    }
    const isLoaded =
      img &&
      img.complete &&
      img.naturalWidth > 0 &&
      typeof img.naturalWidth === 'number';
    if (isLoaded && img) {
      // contain 模式：保持 SVG 比例，不拉伸
      const imgW = img.naturalWidth;
      const imgH = img.naturalHeight;
      const box = r * 2;
      const fitScale = Math.min(box / imgW, box / imgH);
      const w = imgW * fitScale;
      const h = imgH * fitScale;
      try {
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
      } catch (err) {
        drawFallbackFruit(0, 0, r, lvl);
      }
    } else {
      drawFallbackFruit(0, 0, r, lvl);
    }
    ctx.restore();
  }

  function drawFallbackFruit(x, y, r, lvl) {
    ctx.beginPath();
    if (lvl.vertices && lvl.vertices.length >= 3) {
      const v0 = lvl.vertices[0];
      ctx.moveTo(x + v0.x * r, y + v0.y * r);
      for (let i = 1; i < lvl.vertices.length; i++) {
        ctx.lineTo(x + lvl.vertices[i].x * r, y + lvl.vertices[i].y * r);
      }
      ctx.closePath();
    } else {
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fillStyle = lvl.color || '#94a3b8';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.15)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (lvl.name) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = 'bold ' + Math.max(10, r * 0.4) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lvl.name.slice(0, 1), x, y);
    }
  }

  function render() {
    ctx.clearRect(0, 0, canvasW, canvasH);
    ctx.save();
    ctx.strokeStyle = gameOver ? '#EF4444' : 'rgba(239,68,68,0.5)';
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, CFG.deadLineY);
    ctx.lineTo(canvasW, CFG.deadLineY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    if (!gameOver && !paused) {
      const lvl = LEVELS[currentIdx];
      const r = lvl.radius;
      previewX = Math.max(r + 4, Math.min(canvasW - r - 4, previewX));
      ctx.save();
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(100,116,139,0.5)';
      ctx.moveTo(previewX, previewY);
      ctx.lineTo(previewX, canvasH);
      ctx.stroke();
      ctx.setLineDash([]);
      drawFruitShape(previewX, previewY, r, currentIdx, 0);
      ctx.restore();
    }

    for (const f of fruits) {
      drawFruitShape(f.position.x, f.position.y, LEVELS[f.fruitIndex].radius, f.fruitIndex, f.angle);
    }
  }

  function loop() {
    if (!paused && !gameOver) {
      Engine.update(engine, 1000 / 60);
      for (const f of fruits) f.age++;
      checkGameOver();
    }
    render();
    requestAnimationFrame(loop);
  }
  loop();

  function getCanvasX(clientX) {
    const rect = canvas.getBoundingClientRect();
    return clientX - rect.left;
  }

  canvas.addEventListener('pointermove', (e) => { previewX = getCanvasX(e.clientX); });
  canvas.addEventListener('pointerdown', () => drop());
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'ArrowDown') { e.preventDefault(); drop(); }
    if (e.code === 'ArrowLeft') previewX -= 30;
    if (e.code === 'ArrowRight') previewX += 30;
    if (e.code === 'KeyP') togglePause();
  });

  function togglePause() {
    if (gameOver) return;
    paused = !paused;
    pausedMask.classList.toggle('show', paused);
    pauseBtn.textContent = paused ? '▶' : '⏸';
  }

  function restart() {
    for (const f of fruits) World.remove(world, f);
    fruits = [];
    score = 0;
    gameOver = false;
    paused = false;
    canDrop = true;
    currentIdx = randStart();
    nextIdx = randStart();
    previewX = canvasW / 2;
    overlay.classList.remove('show');
    pausedMask.classList.remove('show');
    pauseBtn.textContent = '⏸';
    updateHUD();
  }

  pauseBtn.addEventListener('click', togglePause);
  restartBtn.addEventListener('click', restart);
  retryBtn.addEventListener('click', restart);
})();
</script>
</body>
</html>`
  return html.replace('/*__MATTER_JS__*/', () => matterRaw)
}
