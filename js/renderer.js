// HTML5 Canvas 2D レンダラー
// モード1: 釣り人目線（一人称パースペクティブビュー：デフォルト）
// モード2: 水中カメラ断面ビュー（サイドビュー：👁️ボタンで切替）

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.stars = Array.from({ length: 42 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.30,
      r: 0.6 + Math.random() * 1.3,
      twinkle: Math.random() * Math.PI * 2,
    }));
    this.ripples = [];
    this.splashes = [];
    this.resize();
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = rect.width;
    this.height = rect.height;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  addRipple(dist, lateral = 0) {
    this.ripples.push({ dist, lateral, r: 3, alpha: 0.92 });
  }

  addSplash(dist, count = 8, lateral = 0) {
    for (let i = 0; i < count; i++) {
      this.splashes.push({
        dist,
        lateral,
        vx: (Math.random() - 0.5) * 55,
        vy: -28 - Math.random() * 52,
        xOff: 0,
        yOff: 0,
        life: 0.42 + Math.random() * 0.25,
        maxLife: 0.67,
      });
    }
  }

  // ===== 座標変換 =====
  // サイドビュー用
  distToX(dist, spot) {
    const pierX = this.width * 0.14;
    const usableW = this.width * 0.82;
    return pierX + (dist / spot.maxDist) * usableW;
  }

  depthToY(depth, spot) {
    const waterY = this.height * 0.35;
    const bottomY = this.height * 0.80;
    return waterY + (depth / spot.maxDepth) * (bottomY - waterY);
  }

  // 一人称（釣り人目線）用：距離(m) & 横ずれ(-1〜1) -> 海面スクリーン座標 (x, y, scale)
  projectSeaPoint(dist, lateral, spot) {
    const horizonY = this.height * 0.34;
    const nearY = this.height * 0.86;
    // 手前ほど大きく動く非線形パース
    const t = Math.max(0, Math.min(1, dist / spot.maxDist));
    const persp = Math.pow(1 - t, 1.35); // 1=足元, 0=水平線
    const y = horizonY + persp * (nearY - horizonY);
    const halfSpread = this.width * (0.14 + persp * 0.36);
    const x = this.width * 0.5 + lateral * halfSpread;
    const scale = 0.28 + persp * 0.95;
    return { x, y, scale, persp };
  }

  render(dt, state) {
    if (state.viewMode === 'underwater') {
      this.renderUnderwaterView(dt, state);
    } else {
      this.renderAnglerView(dt, state);
    }
  }

  // =========================================================================
  // モード1：釣り人目線（一人称パースペクティブビュー）
  // =========================================================================
  renderAnglerView(dt, state) {
    const { ctx, width, height } = this;
    const { spot, env, rig, gameState, tackle, fight, time, aimPreview, biteInfo, lastHitMemo } = state;

    const horizonY = height * 0.34;

    // 1. 空・星・遠景
    this.drawSky(ctx, width, horizonY, env.light, time);

    // 2. パース付き海面
    this.drawAnglerSea(ctx, width, height, horizonY, spot, env, time);

    // 3. 常夜灯ポール（左側）と海面の明暗反射
    if (spot.hasLamp) {
      this.drawAnglerLamp(ctx, width, height, horizonY, spot, env.light, time);
    }

    // 4. 沖の潮目
    if (spot.tideLineDist) {
      this.drawAnglerTideLine(ctx, width, spot, time);
    }

    // 5. 水面下の魚影（ファイト中・足元付近）
    if ((gameState === 'fight' || gameState === 'landing') && fight) {
      this.drawAnglerHookedFish(ctx, spot, fight, time);
    }

    // 6. 波紋・水しぶき（一人称座標）
    this.updateAndDrawAnglerEffects(ctx, dt, spot);

    // 7. キャストエイム予測線（手前→奥の海面へ）
    if (gameState === 'idle' && aimPreview && aimPreview.active) {
      this.drawAnglerAim(ctx, width, height, spot, aimPreview);
    }

    // 8. 画面最下部の堤防エッジ
    ctx.fillStyle = '#182433';
    ctx.fillRect(0, height * 0.92, width, height * 0.08);
    ctx.fillStyle = '#2d4054';
    ctx.fillRect(0, height * 0.92, width, 4);

    // 9. 手前から伸びるアジングロッド＆ライン（ソリッドティップの繊細な動き！）
    this.drawAnglerRodAndLine(ctx, width, height, spot, rig, gameState, tackle, fight, biteInfo, time);

    // 10. 右端の縦型デプスゲージ（レンジ＆前回HITメモ表示）
    if (gameState === 'countdown' || gameState === 'action' || gameState === 'bite' || gameState === 'fight') {
      this.drawDepthGauge(ctx, width, height, spot, rig, fight, gameState, lastHitMemo);
    }
  }

  drawAnglerSea(ctx, w, h, horizonY, spot, env, time) {
    const seaGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    if (env.light === 'night') {
      seaGrad.addColorStop(0, '#071324');
      seaGrad.addColorStop(0.35, '#0b2038');
      seaGrad.addColorStop(1, '#040e1c');
    } else if (env.light === 'day') {
      seaGrad.addColorStop(0, '#1e6e9e');
      seaGrad.addColorStop(0.45, '#12507a');
      seaGrad.addColorStop(1, '#082942');
    } else {
      seaGrad.addColorStop(0, '#2a3352');
      seaGrad.addColorStop(0.3, '#172d4a');
      seaGrad.addColorStop(1, '#061121');
    }
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // パース付きのさざ波きらめき
    const waveRows = 14;
    for (let i = 0; i < waveRows; i++) {
      const p = i / waveRows;
      const y = horizonY + Math.pow(p, 1.55) * (h * 0.58);
      const waveW = 14 + p * 46;
      const drift = (time * (12 + p * 28) * env.tide.speed * env.tide.direction) % (waveW * 2.4);
      const alpha = (env.light === 'night' ? 0.14 : 0.24) * (0.4 + p * 0.6);
      ctx.strokeStyle =
        env.light === 'dawn' || env.light === 'dusk'
          ? `rgba(255, 195, 130, ${alpha})`
          : `rgba(150, 220, 255, ${alpha})`;
      ctx.lineWidth = 1 + p * 1.2;
      for (let x = -waveW * 2; x < w + waveW * 2; x += waveW * 2.4) {
        const sx = x + drift + Math.sin(i * 2.1 + time) * 8;
        ctx.beginPath();
        ctx.moveTo(sx, y);
        ctx.lineTo(sx + waveW, y);
        ctx.stroke();
      }
    }
  }

  drawAnglerLamp(ctx, w, h, horizonY, spot, light, time) {
    // 左側手前〜中距離に常夜灯ポール
    const poleX = w * 0.08;
    const bulbX = w * 0.16;
    const bulbY = horizonY - 62;

    ctx.strokeStyle = '#334659';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(poleX, h * 0.92);
    ctx.lineTo(poleX, bulbY - 8);
    ctx.lineTo(bulbX, bulbY);
    ctx.stroke();

    ctx.fillStyle = light === 'day' ? '#9ab0c4' : '#ffe08a';
    ctx.beginPath();
    ctx.arc(bulbX, bulbY + 3, 5.5, 0, Math.PI * 2);
    ctx.fill();

    if (light === 'day') return;

    const intensity = light === 'night' ? 0.34 : 0.16;
    const edgePt = this.projectSeaPoint(spot.lampDist, 0, spot);

    // ランプ周辺のグロー
    const halo = ctx.createRadialGradient(bulbX, bulbY + 3, 2, bulbX, bulbY + 3, 55);
    halo.addColorStop(0, `rgba(255, 210, 110, ${intensity * 1.4})`);
    halo.addColorStop(1, 'rgba(255, 180, 70, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(bulbX, bulbY + 3, 55, 0, Math.PI * 2);
    ctx.fill();

    // 海面に映る常夜灯の明部ゾーン（手前〜明暗の境目まで）
    const poolGrad = ctx.createRadialGradient(
      w * 0.42,
      edgePt.y + 70,
      15,
      w * 0.45,
      edgePt.y + 40,
      w * 0.62
    );
    poolGrad.addColorStop(0, `rgba(255, 195, 95, ${intensity * 1.1})`);
    poolGrad.addColorStop(0.55, `rgba(255, 165, 65, ${intensity * 0.45})`);
    poolGrad.addColorStop(1, 'rgba(255, 140, 40, 0)');
    ctx.fillStyle = poolGrad;
    ctx.fillRect(0, edgePt.y - 10, w, h - edgePt.y);

    // 明暗の境目ライン（水平方向の緩やかな弧）
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = 'rgba(255, 205, 110, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.08, edgePt.y + 8);
    ctx.quadraticCurveTo(w * 0.5, edgePt.y - 8 + Math.sin(time * 1.5) * 2, w * 0.92, edgePt.y + 10);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(255, 216, 130, 0.85)';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`💡 明暗の境目 (${spot.lampDist}m)`, w * 0.5, edgePt.y - 8);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  drawAnglerTideLine(ctx, w, spot, time) {
    const pt = this.projectSeaPoint(spot.tideLineDist, 0, spot);
    ctx.save();
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.38)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.06, pt.y);
    ctx.quadraticCurveTo(w * 0.5, pt.y + Math.sin(time * 2) * 3, w * 0.94, pt.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(110, 235, 255, 0.82)';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`🌊 潮目 (${spot.tideLineDist}m)`, w * 0.5, pt.y - 6);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  drawAnglerHookedFish(ctx, spot, fight, time) {
    const pt = this.projectSeaPoint(fight.dist, fight.lateralOffset, spot);
    const sizeScale = Math.max(0.55, Math.min(2.0, fight.fish.size / 24)) * pt.scale;

    ctx.save();
    ctx.translate(pt.x, pt.y + fight.depth * 3.5);
    // 水面下の銀色のギラつき＆魚影
    const shimmer = 0.45 + 0.4 * Math.abs(Math.sin(time * 12));
    ctx.fillStyle = `rgba(180, 235, 255, ${shimmer * (1 - Math.min(0.65, fight.depth / 8))})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 18 * sizeScale, 6 * sizeScale, fight.lateralDir * 0.25, 0, Math.PI * 2);
    ctx.fill();

    // ファイト中の波紋
    ctx.strokeStyle = 'rgba(210, 245, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, (22 + Math.sin(time * 18) * 5) * pt.scale, 7 * pt.scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawAnglerRodAndLine(ctx, w, h, spot, rig, gameState, tackle, fight, biteInfo, time) {
    // 釣り人の手元（右下〜中央下）
    const buttX = w * 0.64;
    const buttY = h * 0.99;

    // 基本の穂先位置（画面中央やや上、海面を見渡す位置）
    let tipX = w * 0.52;
    let tipY = h * 0.57;

    if (gameState === 'idle') {
      tipX += Math.sin(time * 1.4) * 3;
      tipY += Math.cos(time * 1.2) * 2;
    } else if (gameState === 'casting') {
      tipY -= 38 * Math.sin(rig.castProgress * Math.PI);
    } else if (gameState === 'action') {
      if (rig.actionState === 'twitch') {
        // チョンチョン：ティップがクイッと上に跳ねる！
        tipY -= 32;
        tipX -= 6;
      } else if (rig.actionState === 'tension_fall' || rig.actionState === 'retrieve') {
        // テンションがかかりわずかに穂先がお辞儀
        tipY += 8 + tackle.jighead.weight * 4;
      }
    } else if (gameState === 'bite' && biteInfo) {
      if (biteInfo.type === 'nuke') {
        // ★抜けアタリ：穂先の重みが抜けてピッと上に跳ね戻る！
        tipY -= 26;
      } else if (biteInfo.type === 'kon') {
        // ★コンッ！：鋭くガクンと下に引き込まれる！
        tipY += 34 + Math.sin(time * 55) * 9;
      } else {
        // ★モゾッ：じわっと重く押さえ込まれる
        tipY += 20 + Math.sin(time * 26) * 4;
      }
    } else if (gameState === 'fight' && fight) {
      // ファイト中：張力と魚の左右の走りに合わせてロッドが大きく弓なりにしなる！
      const tNorm = Math.min(1, fight.tension / 100);
      tipX = w * 0.5 + fight.lateralOffset * (w * 0.24);
      tipY = h * 0.56 + tNorm * 72 + (fight.isBursting ? Math.sin(fight.headShakePhase) * 9 : 0);
    }

    // 曲がり制御点（ブランクスのしなり表現）
    const ctrlX = (buttX + tipX) * 0.52 + (gameState === 'fight' ? (tipX - buttX) * 0.15 : 14);
    const ctrlY = (buttY + tipY) * 0.48 - (gameState === 'fight' ? 35 : 12);

    // ライン描画（ロッドより奥へ）
    if (gameState !== 'idle') {
      let seaPt;
      if (gameState === 'casting') {
        seaPt = this.projectSeaPoint(rig.dist, rig.lateral || 0, spot);
        seaPt.y -= rig.airHeight * 85;
      } else if ((gameState === 'fight' || gameState === 'landing') && fight) {
        seaPt = this.projectSeaPoint(fight.dist, fight.lateralOffset, spot);
      } else {
        seaPt = this.projectSeaPoint(rig.dist, rig.lateral || 0, spot);
      }

      const isSlack =
        gameState === 'countdown' ||
        (gameState === 'bite' && biteInfo && biteInfo.type === 'nuke') ||
        (gameState === 'action' && rig.actionState === 'bottom_stay');

      ctx.strokeStyle =
        tackle.line.id === 'pe'
          ? 'rgba(130, 255, 190, 0.72)'
          : tackle.line.id === 'ester'
          ? 'rgba(255, 155, 210, 0.65)'
          : 'rgba(215, 240, 255, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      if (isSlack) {
        // 糸ふけ（ラインスラッグ）がフワッとたわむ！
        ctx.quadraticCurveTo((tipX + seaPt.x) * 0.5 + 16, Math.max(tipY, seaPt.y) + 26, seaPt.x, seaPt.y);
      } else if (gameState === 'casting') {
        ctx.quadraticCurveTo((tipX + seaPt.x) * 0.5, Math.min(tipY, seaPt.y) - 25, seaPt.x, seaPt.y);
      } else {
        ctx.lineTo(seaPt.x, seaPt.y);
      }
      ctx.stroke();

      // キャスト中の飛翔ワーム点
      if (gameState === 'casting') {
        ctx.fillStyle = tackle.wormColor.hex;
        ctx.beginPath();
        ctx.arc(seaPt.x, seaPt.y, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (gameState !== 'fight' && gameState !== 'landing') {
        // 海面のライン入水点マーカー
        ctx.strokeStyle = 'rgba(160, 230, 255, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(seaPt.x, seaPt.y, 8 * seaPt.scale, 2.8 * seaPt.scale, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // ロッドの影＆カーボンブランクス（手前は太く、先端は繊細に）
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0e1722';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(buttX, buttY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, (ctrlX + tipX) * 0.5, (ctrlY + tipY) * 0.5);
    ctx.stroke();

    ctx.strokeStyle = '#24364a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(buttX, buttY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
    ctx.stroke();

    // 高視認性ソリッドティップ（白＋先端蛍光オレンジ）
    const midX = (ctrlX + tipX) * 0.5;
    const midY = (ctrlY + tipY) * 0.5;
    ctx.strokeStyle = '#eef7ff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(midX, midY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.fillStyle = '#ff6b3d';
    ctx.beginPath();
    ctx.arc(tipX, tipY, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // バイト時の穂先フラッシュ演出！
    if (gameState === 'bite' && biteInfo) {
      ctx.fillStyle = biteInfo.type === 'nuke' ? 'rgba(56, 232, 255, 0.85)' : 'rgba(255, 85, 110, 0.9)';
      ctx.beginPath();
      ctx.arc(tipX, tipY, 10 + Math.sin(time * 32) * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawAnglerAim(ctx, w, h, spot, aim) {
    const startX = w * 0.52;
    const startY = h * 0.57;
    const pt = this.projectSeaPoint(aim.targetDist, aim.lateral || 0, spot);
    const peakY = Math.min(startY, pt.y) - 65 - aim.power * 55;

    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.82)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo((startX + pt.x) * 0.5, peakY, pt.x, pt.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // 着水リング
    ctx.strokeStyle = '#38e8ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y, 18 * pt.scale, 6 * pt.scale, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${aim.targetDist.toFixed(0)}m`, pt.x, pt.y - 12);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  drawDepthGauge(ctx, w, h, spot, rig, fight, gameState, lastHitMemo) {
    const gx = w - 24;
    const topY = h * 0.36;
    const botY = h * 0.72;
    const gh = botY - topY;
    const curDepth = gameState === 'fight' && fight ? fight.depth : rig.depth;
    const ratio = Math.max(0, Math.min(1, curDepth / spot.maxDepth));

    ctx.save();
    // バー背景
    ctx.fillStyle = 'rgba(6, 16, 30, 0.72)';
    ctx.strokeStyle = 'rgba(130, 185, 255, 0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(gx - 8, topY - 4, 16, gh + 8, 8);
    ctx.fill();
    ctx.stroke();

    // 水深グラデーション
    const grad = ctx.createLinearGradient(0, topY, 0, botY);
    grad.addColorStop(0, '#38e8ff');
    grad.addColorStop(1, '#123659');
    ctx.fillStyle = grad;
    ctx.fillRect(gx - 3, topY, 6, gh);

    // 前回HITレンジマーカー（黄金三角）
    if (lastHitMemo) {
      const hr = Math.max(0, Math.min(1, Number(lastHitMemo.depth) / spot.maxDepth));
      const hy = topY + hr * gh;
      ctx.fillStyle = '#ffb84d';
      ctx.beginPath();
      ctx.moveTo(gx - 9, hy);
      ctx.lineTo(gx - 17, hy - 5);
      ctx.lineTo(gx - 17, hy + 5);
      ctx.closePath();
      ctx.fill();
    }

    // 現在のワーム位置
    const ly = topY + ratio * gh;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#38e8ff';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(gx, ly, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // 数値ラベル
    ctx.fillStyle = '#eef6ff';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${curDepth.toFixed(1)}m`, gx - 12, ly + 3);
    ctx.fillStyle = 'rgba(170, 205, 235, 0.7)';
    ctx.font = '9px monospace';
    ctx.fillText('0m', gx - 12, topY + 4);
    ctx.fillText(`${spot.maxDepth.toFixed(0)}m`, gx - 12, botY + 3);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  updateAndDrawAnglerEffects(ctx, dt, spot) {
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += dt * 42;
      rp.alpha -= dt * 1.1;
      if (rp.alpha <= 0) {
        this.ripples.splice(i, 1);
        continue;
      }
      const pt = this.projectSeaPoint(rp.dist, rp.lateral || 0, spot);
      ctx.strokeStyle = `rgba(180, 235, 255, ${rp.alpha})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, rp.r * pt.scale, rp.r * 0.3 * pt.scale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const sp = this.splashes[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        this.splashes.splice(i, 1);
        continue;
      }
      sp.xOff += sp.vx * dt;
      sp.yOff += sp.vy * dt;
      sp.vy += 155 * dt;
      const pt = this.projectSeaPoint(sp.dist, sp.lateral || 0, spot);
      ctx.fillStyle = `rgba(215, 245, 255, ${sp.life / sp.maxLife})`;
      ctx.beginPath();
      ctx.arc(pt.x + sp.xOff * pt.scale, pt.y + sp.yOff * pt.scale, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // =========================================================================
  // モード2：水中カメラ断面ビュー（サイドビュー）
  // =========================================================================
  renderUnderwaterView(dt, state) {
    const { ctx, width, height } = this;
    const { spot, env, world, rig, gameState, tackle, fight, time, aimPreview, biteInfo } = state;

    const waterY = height * 0.35;
    const bottomY = height * 0.80;
    const pierX = width * 0.14;

    this.drawSky(ctx, width, waterY, env.light, time);
    this.drawWater(ctx, width, height, waterY, bottomY, spot, env, time);
    if (spot.hasLamp) this.drawLampLight(ctx, width, waterY, bottomY, spot, env.light);
    if (spot.tideLineDist) this.drawTideLine(ctx, waterY, bottomY, spot, time);
    this.drawDepthScaleAndBottom(ctx, width, height, waterY, bottomY, spot);
    this.drawPlankton(ctx, world, spot, env.light);
    this.drawFishPool(ctx, world, spot, true, fight, gameState);
    this.drawPier(ctx, pierX, waterY, bottomY, spot, env.light);
    this.drawRodAndRig(ctx, pierX, waterY, spot, rig, gameState, tackle, fight, biteInfo, time);
    if (gameState === 'idle' && aimPreview && aimPreview.active) {
      this.drawAimPreview(ctx, pierX, waterY, spot, aimPreview);
    }
    this.updateAndDrawSideEffects(ctx, dt, waterY, spot);
  }

  drawSky(ctx, w, waterY, light, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, waterY);
    if (light === 'night') {
      grad.addColorStop(0, '#040914');
      grad.addColorStop(0.65, '#0b192f');
      grad.addColorStop(1, '#132844');
    } else if (light === 'dawn') {
      grad.addColorStop(0, '#102142');
      grad.addColorStop(0.55, '#4c4668');
      grad.addColorStop(0.85, '#c97268');
      grad.addColorStop(1, '#f4b572');
    } else if (light === 'dusk') {
      grad.addColorStop(0, '#141a38');
      grad.addColorStop(0.5, '#593354');
      grad.addColorStop(0.82, '#c85842');
      grad.addColorStop(1, '#f0944d');
    } else {
      grad.addColorStop(0, '#2a6bb0');
      grad.addColorStop(0.65, '#66a9dc');
      grad.addColorStop(1, '#b5dff5');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, waterY);

    if (light === 'night' || light === 'dusk') {
      for (const s of this.stars) {
        const a = (light === 'night' ? 0.65 : 0.25) * (0.6 + 0.4 * Math.sin(time * 2 + s.twinkle));
        ctx.fillStyle = `rgba(220, 240, 255, ${a})`;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * w, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = light === 'day' ? 'rgba(40, 75, 110, 0.35)' : 'rgba(5, 12, 24, 0.72)';
    ctx.beginPath();
    ctx.moveTo(0, waterY);
    ctx.lineTo(w * 0.2, waterY - 14);
    ctx.lineTo(w * 0.48, waterY - 22);
    ctx.lineTo(w * 0.72, waterY - 10);
    ctx.lineTo(w, waterY - 18);
    ctx.lineTo(w, waterY);
    ctx.closePath();
    ctx.fill();

    if (light !== 'day') {
      const lights = [0.28, 0.44, 0.56, 0.69, 0.81, 0.91];
      lights.forEach((lx, i) => {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 196, 100, 0.78)' : 'rgba(255, 110, 90, 0.6)';
        ctx.beginPath();
        ctx.arc(w * lx, waterY - 4, 1.8, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  drawWater(ctx, w, h, waterY, bottomY, spot, env, time) {
    const grad = ctx.createLinearGradient(0, waterY, 0, h);
    if (env.light === 'night') {
      grad.addColorStop(0, '#0a223d');
      grad.addColorStop(0.5, '#061529');
      grad.addColorStop(1, '#030a14');
    } else if (env.light === 'day') {
      grad.addColorStop(0, '#186794');
      grad.addColorStop(0.55, '#0d4368');
      grad.addColorStop(1, '#072238');
    } else {
      grad.addColorStop(0, '#193552');
      grad.addColorStop(0.5, '#0b1e36');
      grad.addColorStop(1, '#040d1a');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, waterY, w, h - waterY);

    ctx.strokeStyle = env.light === 'night' ? 'rgba(130, 210, 255, 0.45)' : 'rgba(255, 240, 220, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 12) {
      const y = waterY + Math.sin(x * 0.03 + time * 2.4 * env.tide.direction) * (1.8 + env.wind * 0.45);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(100, 210, 255, 0.07)';
    ctx.lineWidth = 1;
    const flowOffset = (time * 30 * env.tide.speed * env.tide.direction) % 80;
    for (let row = 0; row < 5; row++) {
      const ry = waterY + 35 + row * ((bottomY - waterY - 50) / 5);
      for (let x = -80; x < w + 80; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x + flowOffset, ry);
        ctx.lineTo(x + flowOffset + 32, ry);
        ctx.stroke();
      }
    }
  }

  drawLampLight(ctx, w, waterY, bottomY, spot, light) {
    if (light === 'day') return;
    const lampBaseX = w * 0.13;
    const lampTopY = waterY - 82;
    const edgeX = this.distToX(spot.lampDist, spot);
    const intensity = light === 'night' ? 0.28 : 0.14;

    const airGrad = ctx.createRadialGradient(lampBaseX + 12, lampTopY, 4, edgeX * 0.65, waterY, edgeX);
    airGrad.addColorStop(0, `rgba(255, 198, 92, ${intensity * 1.4})`);
    airGrad.addColorStop(0.55, `rgba(255, 175, 70, ${intensity * 0.55})`);
    airGrad.addColorStop(1, 'rgba(255, 160, 50, 0)');
    ctx.fillStyle = airGrad;
    ctx.beginPath();
    ctx.moveTo(lampBaseX + 10, lampTopY);
    ctx.lineTo(edgeX + 25, waterY);
    ctx.lineTo(lampBaseX - 10, waterY);
    ctx.closePath();
    ctx.fill();

    const waterGrad = ctx.createLinearGradient(lampBaseX, waterY, edgeX + 20, bottomY);
    waterGrad.addColorStop(0, `rgba(255, 195, 95, ${intensity * 0.85})`);
    waterGrad.addColorStop(0.65, `rgba(255, 170, 70, ${intensity * 0.28})`);
    waterGrad.addColorStop(1, 'rgba(255, 150, 50, 0)');
    ctx.fillStyle = waterGrad;
    ctx.beginPath();
    ctx.moveTo(lampBaseX, waterY);
    ctx.lineTo(edgeX, waterY);
    ctx.lineTo(edgeX + 24, bottomY);
    ctx.lineTo(lampBaseX, bottomY);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = 'rgba(255, 195, 95, 0.32)';
    ctx.beginPath();
    ctx.moveTo(edgeX, waterY);
    ctx.lineTo(edgeX + 18, bottomY - 12);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255, 208, 120, 0.72)';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('明暗の境目', edgeX - 24, waterY + 15);
    ctx.restore();
  }

  drawTideLine(ctx, waterY, bottomY, spot, time) {
    const tx = this.distToX(spot.tideLineDist, spot);
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.25)';
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(tx, waterY);
    ctx.lineTo(tx + Math.sin(time) * 6, bottomY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(110, 235, 255, 0.75)';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('潮目', tx - 10, waterY + 15);
    ctx.restore();
  }

  drawDepthScaleAndBottom(ctx, w, h, waterY, bottomY, spot) {
    const bGrad = ctx.createLinearGradient(0, bottomY, 0, h);
    bGrad.addColorStop(0, '#132436');
    bGrad.addColorStop(1, '#08111c');
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.moveTo(0, bottomY);
    for (let x = 0; x <= w; x += 28) {
      ctx.lineTo(x, bottomY + Math.sin(x * 0.04) * 3.5);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(110, 170, 220, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, bottomY);
    ctx.lineTo(w, bottomY);
    ctx.stroke();

    ctx.fillStyle = 'rgba(160, 200, 235, 0.5)';
    ctx.font = '10px monospace';
    ctx.textAlign = 'right';
    const steps = 4;
    for (let i = 1; i <= steps; i++) {
      const d = (spot.maxDepth * i) / steps;
      const y = this.depthToY(d, spot);
      ctx.fillText(`${d.toFixed(1)}m`, w - 8, y - 2);
      ctx.strokeStyle = 'rgba(160, 200, 235, 0.1)';
      ctx.beginPath();
      ctx.moveTo(w * 0.15, y);
      ctx.lineTo(w - 38, y);
      ctx.stroke();
    }
    ctx.textAlign = 'left';
  }

  drawPlankton(ctx, world, spot, light) {
    for (const p of world.particles) {
      const x = this.distToX(p.dist, spot);
      const y = this.depthToY(p.depth, spot);
      const nearLamp = spot.hasLamp && light === 'night' && p.dist < spot.lampDist + 2;
      ctx.fillStyle = nearLamp
        ? `rgba(255, 225, 150, ${p.alpha * 1.1})`
        : `rgba(140, 220, 255, ${p.alpha * 0.55})`;
      ctx.beginPath();
      ctx.arc(x, y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawFishPool(ctx, world, spot, cameraUnderwater, fight, gameState) {
    for (const f of world.fishPool) {
      const isHooked = fight && fight.fish.uid === f.uid && (gameState === 'fight' || gameState === 'landing');
      if (!cameraUnderwater && !isHooked) continue;

      const x = isHooked ? this.distToX(fight.dist, spot) : this.distToX(f.dist, spot);
      const y = isHooked ? this.depthToY(fight.depth, spot) : this.depthToY(f.depth, spot);
      const dir = isHooked ? 1 : f.vx >= 0 ? 1 : -1;
      const scale = Math.max(0.65, Math.min(2.1, f.size / 22));

      ctx.save();
      ctx.translate(x, y);
      if (isHooked && fight.isBursting) {
        ctx.rotate(Math.sin(fight.headShakePhase) * 0.25);
      }
      ctx.scale(dir * scale, scale);

      const alpha = isHooked ? 0.96 : f.state === 'chase' ? 0.88 : 0.62;
      ctx.globalAlpha = alpha;

      const tailWag = Math.sin(f.phase) * 3.5;
      ctx.fillStyle = f.species.colorBack;
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(-18, -6 + tailWag * 0.4);
      ctx.lineTo(-15, tailWag * 0.2);
      ctx.lineTo(-18, 6 + tailWag * 0.4);
      ctx.closePath();
      ctx.fill();

      const bodyGrad = ctx.createLinearGradient(0, -6, 0, 6);
      bodyGrad.addColorStop(0, f.species.colorBack);
      bodyGrad.addColorStop(0.5, f.species.colorBody);
      bodyGrad.addColorStop(1, '#ffffff');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, f.species.id === 'fugu' ? 6.5 : 4.6, 0, 0, Math.PI * 2);
      ctx.fill();

      if (f.species.isAji) {
        ctx.strokeStyle = 'rgba(255, 240, 150, 0.7)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.lineTo(4, -0.5);
        ctx.stroke();
      }

      ctx.fillStyle = '#08101a';
      ctx.beginPath();
      ctx.arc(7.5, -1, 1.5, 0, Math.PI * 2);
      ctx.fill();

      if (f.state === 'chase' && !isHooked && f.interest > 48) {
        ctx.scale(dir, 1);
        ctx.fillStyle = '#ffb84d';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText('!', -2, -10);
      }
      ctx.restore();
    }
  }

  drawPier(ctx, pierX, waterY, bottomY, spot, light) {
    const pierGrad = ctx.createLinearGradient(0, waterY - 30, pierX, waterY - 30);
    pierGrad.addColorStop(0, '#1e2c3d');
    pierGrad.addColorStop(1, '#314459');
    ctx.fillStyle = pierGrad;
    ctx.fillRect(0, waterY - 32, pierX, bottomY - waterY + 36);

    ctx.fillStyle = '#475f78';
    ctx.fillRect(0, waterY - 34, pierX + 2, 5);

    if (spot.hasLamp) {
      ctx.strokeStyle = '#4d6075';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pierX * 0.75, waterY - 34);
      ctx.lineTo(pierX * 0.75, waterY - 92);
      ctx.lineTo(pierX * 0.95 + 10, waterY - 86);
      ctx.stroke();

      ctx.fillStyle = light === 'day' ? '#9ab0c4' : '#ffd578';
      ctx.beginPath();
      ctx.arc(pierX * 0.95 + 10, waterY - 84, 5, 0, Math.PI * 2);
      ctx.fill();
      if (light !== 'day') {
        ctx.fillStyle = 'rgba(255, 200, 90, 0.35)';
        ctx.beginPath();
        ctx.arc(pierX * 0.95 + 10, waterY - 84, 15, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawRodAndRig(ctx, pierX, waterY, spot, rig, gameState, tackle, fight, biteInfo, time) {
    const buttX = pierX * 0.55;
    const buttY = waterY - 40;
    const baseTipX = pierX + 44;
    const baseTipY = waterY - 88;

    let bendY = 0;
    let bendX = 0;
    if (gameState === 'action') {
      if (rig.actionState === 'twitch') bendY = -12;
      else if (rig.actionState === 'tension_fall' || rig.actionState === 'retrieve') {
        bendY = 6 + tackle.jighead.weight * 3.5;
      }
    } else if (gameState === 'bite' && biteInfo) {
      if (biteInfo.type === 'nuke') bendY = -12;
      else if (biteInfo.type === 'kon') bendY = 20 + Math.sin(time * 50) * 6;
      else bendY = 12 + Math.sin(time * 24) * 3;
    } else if (gameState === 'fight' && fight) {
      const tNorm = fight.tension / 100;
      bendY = 18 + tNorm * 46 + (fight.isBursting ? Math.sin(fight.headShakePhase) * 6 : 0);
      bendX = tNorm * 14;
    }

    const tipX = baseTipX + bendX;
    const tipY = baseTipY + bendY;
    const ctrlX = (buttX + tipX) * 0.52;
    const ctrlY = (buttY + tipY) * 0.5 - 12 + bendY * 0.25;

    ctx.strokeStyle = '#182433';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(buttX, buttY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
    ctx.stroke();

    ctx.strokeStyle = '#e8f6ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo((ctrlX + tipX) * 0.5, (ctrlY + tipY) * 0.5);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    if (gameState === 'bite' && biteInfo) {
      ctx.fillStyle = biteInfo.type === 'nuke' ? 'rgba(56, 232, 255, 0.85)' : 'rgba(255, 90, 110, 0.9)';
      ctx.beginPath();
      ctx.arc(tipX, tipY, 7 + Math.sin(time * 30) * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    if (gameState === 'idle') return;

    let lureX, lureY;
    if (gameState === 'casting') {
      lureX = this.distToX(rig.dist, spot);
      lureY = waterY - rig.airHeight * 55;
    } else if ((gameState === 'fight' || gameState === 'landing') && fight) {
      lureX = this.distToX(fight.dist, spot);
      lureY = this.depthToY(fight.depth, spot);
    } else {
      lureX = this.distToX(rig.dist, spot);
      lureY = this.depthToY(rig.depth, spot);
    }

    const isSlack =
      gameState === 'countdown' ||
      (gameState === 'bite' && biteInfo && biteInfo.type === 'nuke') ||
      (gameState === 'action' && rig.actionState === 'bottom_stay');

    ctx.strokeStyle =
      tackle.line.id === 'pe'
        ? 'rgba(130, 255, 190, 0.65)'
        : tackle.line.id === 'ester'
        ? 'rgba(255, 145, 200, 0.55)'
        : 'rgba(210, 235, 255, 0.45)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    if (isSlack) {
      const midX = (tipX + lureX) * 0.48;
      const midY = Math.min(waterY + 18, (tipY + lureY) * 0.5 + 32);
      ctx.quadraticCurveTo(midX, midY, lureX, lureY);
    } else if (gameState === 'casting') {
      ctx.quadraticCurveTo((tipX + lureX) * 0.5, Math.min(tipY, lureY) - 18, lureX, lureY);
    } else {
      ctx.lineTo(lureX, lureY);
    }
    ctx.stroke();

    if (gameState !== 'fight' && gameState !== 'landing') {
      this.drawJigheadWorm(ctx, lureX, lureY, tackle, rig, time);
    }
  }

  drawJigheadWorm(ctx, x, y, tackle, rig, time) {
    ctx.save();
    ctx.translate(x, y);
    if (tackle.wormColor.id === 'chart_glow') {
      ctx.fillStyle = 'rgba(216, 255, 77, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    const wave = Math.sin(time * 14) * (rig.actionState === 'retrieve' ? 2.5 : 1.2);
    ctx.strokeStyle = tackle.wormColor.hex;
    ctx.lineWidth = tackle.wormShape.id === 'rib' ? 4.2 : 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, 0);
    ctx.quadraticCurveTo(6, wave, 14, -wave * 0.8);
    ctx.stroke();

    if (tackle.wormShape.id === 'shad') {
      ctx.fillStyle = tackle.wormColor.hex;
      ctx.beginPath();
      ctx.arc(15, -wave * 0.8, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#dce8f2';
    ctx.beginPath();
    ctx.arc(-3, 0, 2.2 + tackle.jighead.weight * 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawAimPreview(ctx, pierX, waterY, spot, aim) {
    const targetX = this.distToX(aim.targetDist, spot);
    const startX = pierX + 44;
    const startY = waterY - 88;
    const peakY = waterY - 125 - aim.power * 45;

    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.78)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo((startX + targetX) * 0.5, peakY, targetX, waterY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#38e8ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(targetX, waterY, 14, 4.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${aim.targetDist.toFixed(0)}m`, targetX, waterY - 12);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  updateAndDrawSideEffects(ctx, dt, waterY, spot) {
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += dt * 36;
      rp.alpha -= dt * 1.1;
      if (rp.alpha <= 0) {
        this.ripples.splice(i, 1);
        continue;
      }
      const x = this.distToX(rp.dist, spot);
      ctx.strokeStyle = `rgba(180, 235, 255, ${rp.alpha})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(x, waterY, rp.r, rp.r * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const sp = this.splashes[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        this.splashes.splice(i, 1);
        continue;
      }
      sp.xOff += sp.vx * dt;
      sp.yOff += sp.vy * dt;
      sp.vy += 140 * dt;
      const x = this.distToX(sp.dist, spot) + sp.xOff;
      const y = waterY + sp.yOff;
      ctx.fillStyle = `rgba(210, 245, 255, ${sp.life / sp.maxLife})`;
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function createFishSvg(species) {
  const isLong = species.id === 'kamasu';
  const isRound = species.id === 'fugu';
  const ry = isLong ? 14 : isRound ? 28 : 22;
  const rx = isLong ? 74 : isRound ? 48 : 64;
  return `
    <svg viewBox="0 0 200 90" width="200" height="90" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="fishGrad_${species.id}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${species.colorBack}" />
          <stop offset="52%" stop-color="${species.colorBody}" />
          <stop offset="100%" stop-color="#f7fbff" />
        </linearGradient>
      </defs>
      <path d="M 38 45 L 12 20 L 24 45 L 12 70 Z" fill="${species.colorBack}" opacity="0.9"/>
      <path d="M 78 24 Q 108 6 132 25 Z" fill="${species.colorBack}" opacity="0.75"/>
      <path d="M 92 64 Q 106 78 118 65 Z" fill="${species.colorBody}" opacity="0.8"/>
      <ellipse cx="105" cy="45" rx="${rx}" ry="${ry}" fill="url(#fishGrad_${species.id})" stroke="rgba(255,255,255,0.4)" stroke-width="1.2"/>
      ${
        species.isAji
          ? `<path d="M 46 46 Q 95 45 128 38" stroke="#ffe47a" stroke-width="2.4" fill="none" stroke-dasharray="4 2" opacity="0.9"/>`
          : ''
      }
      <path d="M 140 31 Q 134 45 140 59" stroke="rgba(20,40,60,0.45)" stroke-width="2" fill="none"/>
      <circle cx="152" cy="40" r="6" fill="#fff"/>
      <circle cx="153" cy="40" r="3.4" fill="#07101c"/>
      <circle cx="154.5" cy="38.5" r="1.2" fill="#fff"/>
    </svg>
  `;
}
