import { SPECIES } from './data.js';

export class FishingWorld {
  constructor() {
    this.fishPool = [];
    this.schoolDepthRatio = 0.42; // 現在のアジ群れの中心レンジ比率
    this.particles = []; // プランクトン粒子
  }

  initSpot(spot, env) {
    this.spot = spot;
    this.env = env;
    this.fishPool = [];
    if (env.light === 'day') {
      this.schoolDepthRatio = 0.62 + Math.random() * 0.18;
    } else if (env.light === 'night') {
      this.schoolDepthRatio = 0.25 + Math.random() * 0.30;
    } else {
      this.schoolDepthRatio = 0.35 + Math.random() * 0.28;
    }

    const count = 15;
    for (let i = 0; i < count; i++) {
      this.fishPool.push(this.spawnFish(spot, env));
    }

    this.particles = [];
    for (let i = 0; i < 45; i++) {
      this.particles.push({
        dist: Math.random() * spot.maxDist,
        depth: Math.random() * spot.maxDepth,
        size: 1 + Math.random() * 1.8,
        alpha: 0.15 + Math.random() * 0.35,
      });
    }
  }

  pickSpeciesId(spot, env) {
    const weights = { ...spot.speciesWeights };
    if (env.light === 'dawn' || env.light === 'dusk') {
      if (weights.ryogata_aji) weights.ryogata_aji *= 1.4;
      if (weights.shaku_aji) weights.shaku_aji *= 1.6;
      if (weights.kamasu) weights.kamasu *= 1.8;
    }
    const entries = Object.entries(weights);
    const total = entries.reduce((sum, [, w]) => sum + w, 0);
    let r = Math.random() * total;
    for (const [id, w] of entries) {
      r -= w;
      if (r <= 0) return id;
    }
    return 'mame_aji';
  }

  spawnFish(spot, env) {
    const spId = this.pickSpeciesId(spot, env);
    const sp = SPECIES[spId];
    const size = +(sp.sizeRange[0] + Math.random() * (sp.sizeRange[1] - sp.sizeRange[0])).toFixed(1);
    const weight = Math.round(Math.pow(size, 3) * sp.weightFactor);

    let depthRatio;
    if (sp.isAji) {
      depthRatio = clamp(
        this.schoolDepthRatio + (Math.random() - 0.5) * 0.24,
        sp.depthPref[0],
        sp.depthPref[1]
      );
    } else {
      depthRatio = sp.depthPref[0] + Math.random() * (sp.depthPref[1] - sp.depthPref[0]);
    }

    let dist;
    if (sp.isAji && spot.hasLamp && env.light === 'night' && Math.random() < 0.65) {
      dist = spot.lampDist + (Math.random() - 0.35) * 8;
    } else if (spot.tideLineDist && Math.random() < 0.5) {
      dist = spot.tideLineDist + (Math.random() - 0.5) * 10;
    } else {
      dist = 4 + Math.random() * (spot.maxDist - 6);
    }
    dist = clamp(dist, 3.5, spot.maxDist - 2);

    return {
      uid: Math.random().toString(36).slice(2, 9),
      speciesId: spId,
      species: sp,
      size,
      weight,
      dist,
      depth: depthRatio * spot.maxDepth,
      vx: (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.6),
      vy: 0,
      interest: 0,
      state: 'cruise',
      phase: Math.random() * Math.PI * 2,
    };
  }

  nudgeSchoolRange() {
    this.schoolDepthRatio = clamp(this.schoolDepthRatio + (Math.random() - 0.5) * 0.14, 0.18, 0.85);
  }

  update(dt, rig, gameState, tackle, env) {
    const driftSpeed = this.spot.baseCurrent * env.tide.speed * env.tide.direction * 0.6;
    for (const p of this.particles) {
      p.dist += driftSpeed * dt;
      if (p.dist < 0) p.dist = this.spot.maxDist;
      if (p.dist > this.spot.maxDist) p.dist = 0;
    }

    let bitingFish = null;
    const isLureActive = gameState === 'countdown' || gameState === 'action';

    for (const f of this.fishPool) {
      f.phase += dt * (f.state === 'chase' ? 11 : 4.5);

      if (!isLureActive) {
        f.state = 'cruise';
        f.interest = Math.max(0, f.interest - dt * 25);
        this.cruiseFish(f, dt);
        continue;
      }

      const dx = rig.dist - f.dist;
      const dy = rig.depth - f.depth;
      const distToLure = Math.hypot(dx, dy);

      const colorMatch = tackle.wormColor.bestTime.includes(env.light) ? 1.28 : 0.95;
      const senseRadius = (3.8 + tackle.wormShape.appeal * 1.2) * colorMatch;

      if (distToLure < senseRadius && f.state !== 'spooked') {
        let actionAppeal = 1.0;
        if (rig.actionState === 'tension_fall') actionAppeal = 1.7;
        else if (rig.actionState === 'twitch') actionAppeal = 1.5;
        else if (rig.actionState === 'retrieve') actionAppeal = f.species.id === 'mebaru' ? 1.55 : 1.2;
        else if (rig.actionState === 'bottom_stay') actionAppeal = f.species.id === 'kasago' ? 2.1 : 0.55;
        else if (rig.actionState === 'free_fall') actionAppeal = 0.85;

        let zoneBonus = 1.0;
        if (this.spot.hasLamp && env.light === 'night' && Math.abs(rig.dist - this.spot.lampDist) < 4.8) {
          zoneBonus = 1.35;
        } else if (this.spot.tideLineDist && Math.abs(rig.dist - this.spot.tideLineDist) < 5.2) {
          zoneBonus = 1.3;
        }

        const sizeMatch = f.size >= 28 ? tackle.wormShape.bigBonus : 1.0;

        const gain =
          dt *
          28 *
          actionAppeal *
          zoneBonus *
          colorMatch *
          sizeMatch *
          env.activity *
          env.tide.activityBonus *
          (1 - distToLure / (senseRadius + 0.5));

        f.interest = Math.min(100, f.interest + gain);

        if (f.interest > 22) {
          f.state = 'chase';
          const chaseSpeed = 1.6 + f.species.fightPower * 0.9;
          const len = Math.max(0.01, distToLure);
          f.dist += (dx / len) * chaseSpeed * dt;
          f.depth += (dy / len) * chaseSpeed * 0.85 * dt;
        } else {
          this.cruiseFish(f, dt);
        }

        if (distToLure < 0.8 && f.interest >= 68 && !bitingFish) {
          const biteChance = (rig.actionState === 'tension_fall' ? 1.9 : 1.1) * dt * 2.4;
          if (Math.random() < biteChance) {
            f.state = 'bite';
            bitingFish = f;
          }
        }
      } else {
        f.interest = Math.max(0, f.interest - dt * 18);
        if (f.state !== 'spooked') f.state = 'cruise';
        this.cruiseFish(f, dt);
      }
    }

    return bitingFish;
  }

  cruiseFish(f, dt) {
    f.dist += f.vx * dt;
    if (f.dist < 3) {
      f.dist = 3;
      f.vx = Math.abs(f.vx);
    } else if (f.dist > this.spot.maxDist - 2) {
      f.dist = this.spot.maxDist - 2;
      f.vx = -Math.abs(f.vx);
    }

    const targetDepth = f.species.isAji
      ? clamp(this.schoolDepthRatio * this.spot.maxDepth, 0.7, this.spot.maxDepth - 0.4)
      : ((f.species.depthPref[0] + f.species.depthPref[1]) * 0.5) * this.spot.maxDepth;
    f.depth += (targetDepth - f.depth) * dt * 0.25 + Math.sin(f.phase * 0.3) * 0.08 * dt;
    f.depth = clamp(f.depth, 0.4, this.spot.maxDepth - 0.25);
  }

  respawnFish(uid) {
    const idx = this.fishPool.findIndex((f) => f.uid === uid);
    if (idx !== -1) {
      this.fishPool[idx] = this.spawnFish(this.spot, this.env);
    }
  }
}

// バイト種別の決定（コンッ / 抜けアタリ / モゾッ）
export function determineBiteType(rig, fish) {
  if (!fish.species.isAji) {
    return fish.species.id === 'kasago' ? 'kon' : Math.random() < 0.7 ? 'kon' : 'mozo';
  }
  if (rig.actionState === 'tension_fall') {
    const r = Math.random();
    if (r < 0.42) return 'nuke';
    if (r < 0.85) return 'kon';
    return 'mozo';
  }
  if (rig.actionState === 'retrieve') {
    return Math.random() < 0.72 ? 'kon' : 'mozo';
  }
  return Math.random() < 0.55 ? 'kon' : 'nuke';
}

// リアルなドラグ物理を備えたファイトセッション
// ・ドラグが緩すぎると、巻いてもスプールが空転し、良型〜大型アジはどんどんラインを出して逃げていく！
// ・ドラグを適正に締めると、突っ込み時だけ「ジィィー！」と滑って口切れを防ぎ、止んだ隙に寄せられる！
// ・ドラグを締めすぎると、突っ込み時に滑らずテンションが赤ゾーンへ跳ね上がり口切れする！
export class FightSession {
  constructor(fish, rig, tackle, hookQuality, dragSetting) {
    this.fish = fish;
    this.dist = Math.max(5.0, rig.dist);
    this.maxLineDist = 60.0; // これ以上出されると根ズレ・ライン出され切り
    this.depth = rig.depth;
    this.lateralOffset = 0; // 釣り人目線での左右の走り (-1.0 〜 +1.0)
    this.lateralDir = Math.random() < 0.5 ? -1 : 1;
    this.hookQuality = hookQuality; // 'upper_jaw' | 'thin_skin'
    this.drag = dragSetting; // 10〜90 (%)
    this.tension = 36;
    this.mouthHp = 100;
    this.slackTimer = 0;
    this.stamina = 100;
    this.isBursting = false;
    this.burstTimer = 0.6 + Math.random() * 0.8;
    this.headShakePhase = 0;
    this.dragSlipping = false;
    this.dragTooLoose = false; // 緩すぎて寄せられない状態フラグ
    this.lineOutSpeed = 0; // 現在のライン放出速度 (m/s) — リアルドラグ音連動用
    this.tackle = tackle;
  }

  update(dt, isReeling) {
    this.headShakePhase += dt * 19;
    this.burstTimer -= dt;
    if (this.burstTimer <= 0) {
      this.isBursting = !this.isBursting;
      if (this.isBursting) {
        this.lateralDir = Math.random() < 0.5 ? -1 : 1;
        this.burstTimer = 0.65 + Math.random() * (0.55 + this.fish.species.fightPower * 0.4);
      } else {
        this.burstTimer = 1.0 + Math.random() * 1.1;
      }
    }

    // 魚の左右の走り（一人称ビューの臨場感用）
    const latSpeed = this.isBursting ? 0.9 * this.fish.species.fightPower : 0.25;
    this.lateralOffset = clamp(this.lateralOffset + this.lateralDir * latSpeed * dt, -0.85, 0.85);
    if (Math.abs(this.lateralOffset) >= 0.82) this.lateralDir *= -1;

    // リール性能の参照（旧セーブ互換のためフォールバック付き）
    const reel = this.tackle.reel || { dragSmooth: 1.0, reelPower: 1.0 };
    const dragSmooth = reel.dragSmooth || 1.0;
    const reelPower = reel.reelPower || 1.0;

    // 魚の現在引き力（サイズ＆スタミナ連動：粘っていなすほど弱る）
    // 豆アジ: 0.45, 中アジ: 0.75, 良型: 1.1, 尺アジ: 1.55, ギガアジ: 2.05, テラアジ: 2.55
    const staminaFactor = 0.45 + (this.stamina / 100) * 0.55;
    const basePull = this.fish.species.fightPower * staminaFactor;
    const currentPull = this.isBursting ? basePull * 1.72 : basePull * 0.85;

    // 魚の引きに抗うのに必要なドラグ力 (10〜90スケール)
    // 例: 豆アジ→通常10/突っ込み21, 良型→通常25/突っ込み51, 尺アジ→通常36/突っ込み72, ギガ→通常47/突っ込み95
    const requiredDrag = currentPull * 27;
    const rodAssist = (this.tackle.rod.power - 0.9) * 14;
    const reelAssist = (reelPower - 1.0) * 16;
    const effectiveDrag = this.drag + rodAssist + reelAssist;

    // ドラグの滑り量（魚の引きがドラグ設定を上回るとラインが引き出される！）
    const slipDelta = requiredDrag - effectiveDrag;
    this.dragSlipping = false;
    this.dragTooLoose = false;
    this.lineOutSpeed = 0;

    const headShake = (Math.sin(this.headShakePhase) * 4.5 * basePull) / Math.sqrt(dragSmooth);
    // ドラグ上限張力（ドラグを締めるほど上限が上がり、締めすぎると赤ゾーンに入りやすくなる）
    const dragTensionCap = 20 + this.drag * 0.66;

    let targetTension;
    if (slipDelta > 0) {
      // ★ドラグが魚の引きに負けて滑っている！（適正ドラグなら口切れを防ぎつつ「ジィィー！」）
      this.dragSlipping = true;
      const outSpeed = clamp(
        (0.55 + slipDelta * 0.068) * (this.isBursting ? 1.25 : 0.72),
        0.35,
        5.2
      );
      this.lineOutSpeed = outSpeed;
      this.dist += outSpeed * dt;

      // 通常時に巻いていてもドラグが滑る場合は緩すぎサイン
      if (isReeling && !this.isBursting) {
        this.dragTooLoose = true;
      }

      // 滑っている間もしっかり抵抗がかかり魚が疲れていく
      this.stamina = Math.max(10, this.stamina - dt * (4.2 + this.drag * 0.08));

      // 突っ込み中に無理に巻き続けるとテンションスパイクが発生（ハイエンドリールほど抑制）
      const forceReelSpike = isReeling && this.isBursting ? (16 + basePull * 6) / dragSmooth : 0;
      targetTension =
        dragTensionCap +
        Math.min(12, (slipDelta * 0.14) / dragSmooth) +
        forceReelSpike +
        headShake * 0.5;
    } else {
      // ★ドラグが魚の引きを受け止めている！
      const margin = -slipDelta;
      if (isReeling) {
        if (this.isBursting) {
          // 突っ込みをドラグで止めたまま強引に巻くとテンションが跳ね上がる（危険！）
          targetTension = Math.min(104, dragTensionCap + 18 + (basePull * 11) / dragSmooth + headShake);
        } else {
          // 通常時の巻き寄せ：適正ドラグなら安全圏（45〜68%）でスムーズに寄る！
          targetTension = clamp(
            20 + currentPull * 12 + this.drag * 0.32 + headShake * 0.55,
            22,
            Math.max(66, dragTensionCap + 8)
          );
        }

        // 巻き上げ速度（ロッド・リールのパワーとドラグ余裕度でグイグイ寄る）
        const reelSpeed = clamp(
          (1.25 + margin * 0.085) * reelPower * (this.isBursting ? 0.38 : 1.0),
          0.6,
          5.6
        );
        this.dist = Math.max(0, this.dist - reelSpeed * dt);
        this.stamina = Math.max(8, this.stamina - dt * (11.5 + this.drag * 0.09) * reelPower);
      } else {
        // 巻かずにロッドで耐えている状態
        targetTension = 16 + currentPull * 20 + headShake * 0.7;
        if (this.isBursting) {
          this.dist += basePull * 0.22 * dt;
        }
        this.stamina = Math.max(8, this.stamina - dt * 6.5);
      }
    }

    // テンションのスムージング
    this.tension += (targetTension - this.tension) * Math.min(1, dt * 9);
    this.tension = clamp(this.tension, 0, 105);

    // 水深は近づくにつれ海面へ浮いてくる
    if (isReeling && !this.dragSlipping) {
      this.depth = Math.max(0.25, this.depth - dt * 0.72 * reelPower);
    } else if (this.dragSlipping && this.isBursting) {
      this.depth = Math.min(this.depth + dt * 0.3, 8.0);
    }

    // 口切れダメージ（張力74%超えで危険域！ロッドの口切れガード＆リールのドラグ追従性が効く）
    const hookFactor = this.hookQuality === 'upper_jaw' ? 0.65 : 1.38;
    const fragility =
      this.fish.species.mouthFragility / (this.tackle.rod.mouthGuard * Math.pow(dragSmooth, 0.55));

    if (this.tension > 74) {
      const over = (this.tension - 74) / 26;
      const dmg = (24 + over * 68) * hookFactor * fragility * dt;
      this.mouthHp = Math.max(0, this.mouthHp - dmg);
    }

    // 1. ライン出され切り（ドラグ緩すぎで大型に逃げられた！）
    if (this.dist >= this.maxLineDist) {
      return { status: 'spooled' };
    }

    // 2. ラインブレイク（エステル細糸でドラグガチ締め時）
    if (this.tension > 96 && this.tackle.line.strength < 1.0 && Math.random() < dt * 1.4) {
      return { status: 'line_break' };
    }

    // 3. 口切れバラシ
    if (this.mouthHp <= 0) {
      return { status: 'mouth_tear' };
    }

    // 4. テンション低すぎによるフックアウト
    if (this.tension < 13 && !isReeling) {
      this.slackTimer += dt;
      if (this.slackTimer > 2.4) {
        return { status: 'hook_out' };
      }
    } else {
      this.slackTimer = Math.max(0, this.slackTimer - dt * 1.5);
    }

    // 5. 足元到達！
    if (this.dist <= 1.5) {
      return { status: this.fish.species.needNet ? 'need_net' : 'landed' };
    }

    return { status: 'fighting' };
  }
}

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}
