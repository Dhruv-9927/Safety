(function () {
  window.SafeRoute = window.SafeRoute || {};
  window.GARUDA = window.GARUDA || window.SafeRoute;

  let canvas, ctx;
  let animId = null;
  let isRunning = false;
  let width, height;

  // Radar sweep angle
  let radarAngle = 0;

  // Warp-Drive mode & particles
  let isWarping = false;
  let warpProgress = 0;
  const warpStars = [];
  const warpCount = 180;

  // Moving target blips in Neon Rose & Violet
  const blips = [
    { distance: 0.22, angle: 0.8, color: '#FF2E93', label: '🌸 SAFE_HAVEN_01' },
    { distance: 0.38, angle: 2.3, color: '#A855F7', label: '📹 CCTV_SEC_A' },
    { distance: 0.55, angle: 4.1, color: '#38BDF8', label: '⚡ METRO_HUB' },
    { distance: 0.30, angle: 5.2, color: '#FF2E93', label: '🌸 SAFE_HAVEN_02' },
    { distance: 0.68, angle: 1.5, color: '#EC4899', label: '👭 HERWALK_PAIR' },
    { distance: 0.45, angle: 3.4, color: '#A855F7', label: '🛡️ ESCORT_POST' },
  ];

  // Ambient Starfield & Rose Constellations
  const stars = [];
  const starCount = 65;

  let telemetryTick = 0;

  function resize() {
    if (!canvas) return;
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  }

  function initAmbientStars() {
    stars.length = 0;
    for (let i = 0; i < starCount; i++) {
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.7,
        vy: (Math.random() - 0.5) * 0.7,
        radius: Math.random() * 2 + 1,
        color: Math.random() > 0.4 ? '#FF2E93' : Math.random() > 0.5 ? '#A855F7' : '#38BDF8',
      });
    }
  }

  function initWarpStars() {
    warpStars.length = 0;
    for (let i = 0; i < warpCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 14 + 10;
      warpStars.push({
        x: width / 2,
        y: height / 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        length: Math.random() * 80 + 40,
        color: Math.random() > 0.35 ? '#FF2E93' : Math.random() > 0.5 ? '#A855F7' : '#38BDF8',
        alpha: Math.random() * 0.8 + 0.2,
      });
    }
  }

  function drawRadarChamber(cx, cy) {
    const maxRadius = Math.min(width, height) * 0.48;

    ctx.save();

    // 1. Concentric Range Rings in Violet & Rose
    const rings = [0.25, 0.5, 0.75, 1.0];
    rings.forEach((ratio, idx) => {
      const r = maxRadius * ratio;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = idx === 3 ? 'rgba(255, 46, 147, 0.5)' : 'rgba(168, 85, 247, 0.22)';
      ctx.lineWidth = idx === 3 ? 2 : 1;
      if (idx % 2 === 1) {
        ctx.setLineDash([4, 6]);
      } else {
        ctx.setLineDash([]);
      }
      ctx.stroke();

      // Range labels
      ctx.font = '10px monospace';
      ctx.fillStyle = 'rgba(255, 46, 147, 0.7)';
      ctx.fillText(`${(ratio * 50).toFixed(0)} KM`, cx + r + 4, cy - 4);
    });

    // 2. Crosshair Axes (Violet Glow)
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.3)';
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.moveTo(cx - maxRadius - 20, cy);
    ctx.lineTo(cx + maxRadius + 20, cy);
    ctx.moveTo(cx, cy - maxRadius - 20);
    ctx.lineTo(cx, cy + maxRadius + 20);
    ctx.stroke();

    // 3. Compass Bearing Ticks
    for (let deg = 0; deg < 360; deg += 30) {
      const rad = (deg * Math.PI) / 180;
      const x1 = cx + Math.cos(rad) * maxRadius;
      const y1 = cy + Math.sin(rad) * maxRadius;
      const x2 = cx + Math.cos(rad) * (maxRadius - (deg % 90 === 0 ? 16 : 8));
      const y2 = cy + Math.sin(rad) * (maxRadius - (deg % 90 === 0 ? 16 : 8));

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = deg % 90 === 0 ? '#FF2E93' : 'rgba(168, 85, 247, 0.4)';
      ctx.lineWidth = deg % 90 === 0 ? 2 : 1;
      ctx.stroke();

      if (deg % 90 === 0) {
        const lx = cx + Math.cos(rad) * (maxRadius + 22);
        const ly = cy + Math.sin(rad) * (maxRadius + 22);
        ctx.font = 'bold 12px monospace';
        ctx.fillStyle = '#FF2E93';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const label = deg === 0 ? '090° E' : deg === 90 ? '180° S' : deg === 180 ? '270° W' : '000° N';
        ctx.fillText(label, lx, ly);
      }
    }

    // 4. Rotating Sweeping Radar Cone in Neon Rose & Ultraviolet
    const sweepSegments = 45;
    for (let i = 0; i < sweepSegments; i++) {
      const segAngle = radarAngle - (i * 0.025);
      const alpha = (1 - i / sweepSegments) * 0.28;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, maxRadius, segAngle - 0.025, segAngle, false);
      ctx.closePath();
      ctx.fillStyle = `rgba(255, 46, 147, ${alpha})`;
      ctx.fill();
    }

    // Leading Laser Sweep Line (Electric Violet/Rose)
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(radarAngle) * maxRadius, cy + Math.sin(radarAngle) * maxRadius);
    ctx.strokeStyle = '#FF2E93';
    ctx.lineWidth = 2.5;
    ctx.shadowColor = '#FF2E93';
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 5. Target Blips with Angle Proximity Reaction
    blips.forEach((blip) => {
      const bx = cx + Math.cos(blip.angle) * (maxRadius * blip.distance);
      const by = cy + Math.sin(blip.angle) * (maxRadius * blip.distance);

      let angleDiff = (radarAngle - blip.angle) % (Math.PI * 2);
      if (angleDiff < 0) angleDiff += Math.PI * 2;

      const intensity = angleDiff < 0.6 ? 1 - angleDiff / 0.6 : 0.25;

      ctx.beginPath();
      ctx.arc(bx, by, 4 + intensity * 3, 0, Math.PI * 2);
      ctx.fillStyle = blip.color;
      ctx.shadowColor = blip.color;
      ctx.shadowBlur = intensity > 0.5 ? 18 : 0;
      ctx.globalAlpha = intensity;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;

      // Detection Ping Ring
      if (angleDiff < 0.2) {
        ctx.beginPath();
        ctx.arc(bx, by, 16 * (1 - angleDiff / 0.2), 0, Math.PI * 2);
        ctx.strokeStyle = blip.color;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Blip Label
      if (intensity > 0.4) {
        ctx.font = '9px monospace';
        ctx.fillStyle = blip.color;
        ctx.fillText(blip.label, bx + 8, by - 6);
      }
    });

    ctx.restore();
  }

  function drawWarpDrive(cx, cy) {
    ctx.save();
    warpStars.forEach((star) => {
      star.x += star.vx;
      star.y += star.vy;

      const tailX = star.x - star.vx * (star.length / 10);
      const tailY = star.y - star.vy * (star.length / 10);

      const grad = ctx.createLinearGradient(tailX, tailY, star.x, star.y);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, star.color);

      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(star.x, star.y);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = star.color;
      ctx.shadowBlur = 10;
      ctx.stroke();

      // Glowing head
      ctx.beginPath();
      ctx.arc(star.x, star.y, 2, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
    });
    ctx.restore();
  }

  function drawTelemetryHUD() {
    ctx.save();
    telemetryTick++;

    // Top-Left System Diagnostics in Neon Rose & Violet
    ctx.font = '11px monospace';
    ctx.fillStyle = '#FF2E93';
    ctx.fillText('🌸 GARUDA HERWALK DEFENSE RADAR // ACTIVE', 28, 38);
    ctx.fillStyle = '#A855F7';
    ctx.fillText(`BEARING: ${(radarAngle * 180 / Math.PI % 360).toFixed(1)}° | NIGHT_DEFENSE: 100%`, 28, 54);
    ctx.fillStyle = '#38BDF8';
    ctx.fillText(`HERWALK_MESH: ONLINE | ZERO_KNOWLEDGE_TRUST: ACTIVE`, 28, 70);

    // Corner HUD Brackets
    const bSize = 30;
    const pad = 24;
    ctx.strokeStyle = 'rgba(255, 46, 147, 0.4)';
    ctx.lineWidth = 1.5;

    // TL
    ctx.beginPath();
    ctx.moveTo(pad, pad + bSize); ctx.lineTo(pad, pad); ctx.lineTo(pad + bSize, pad); ctx.stroke();
    // TR
    ctx.beginPath();
    ctx.moveTo(width - pad - bSize, pad); ctx.lineTo(width - pad, pad); ctx.lineTo(width - pad, pad + bSize); ctx.stroke();
    // BL
    ctx.beginPath();
    ctx.moveTo(pad, height - pad - bSize); ctx.lineTo(pad, height - pad); ctx.lineTo(pad + bSize, height - pad); ctx.stroke();
    // BR
    ctx.beginPath();
    ctx.moveTo(width - pad - bSize, height - pad); ctx.lineTo(width - pad, height - pad); ctx.lineTo(width - pad, height - pad - bSize); ctx.stroke();

    ctx.restore();
  }

  function draw() {
    if (!isRunning) return;

    ctx.clearRect(0, 0, width, height);

    const cx = width / 2;
    const cy = height / 2;

    if (isWarping) {
      drawWarpDrive(cx, cy);
    } else {
      radarAngle = (radarAngle + 0.035) % (Math.PI * 2);
      drawRadarChamber(cx, cy);
      drawTelemetryHUD();
    }

    animId = requestAnimationFrame(draw);
  }

  function start() {
    if (isRunning) return;
    isRunning = true;
    isWarping = false;
    if (!canvas) {
      canvas = document.getElementById('garuda-laser-canvas') || document.getElementById('garuda-fx-canvas');
      if (canvas) {
        ctx = canvas.getContext('2d');
        window.addEventListener('resize', resize);
        resize();
        initAmbientStars();
      }
    }
    draw();
  }

  function triggerWarpSpeed(onComplete) {
    isWarping = true;
    initWarpStars();

    setTimeout(() => {
      if (onComplete) onComplete();
      setTimeout(() => {
        stop();
      }, 600);
    }, 2200);
  }

  function stop() {
    isRunning = false;
    isWarping = false;
    if (animId) {
      cancelAnimationFrame(animId);
      animId = null;
    }
    if (ctx && canvas) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  window.GARUDA.MapFX = {
    start,
    stop,
    triggerWarpSpeed,
  };
})();


