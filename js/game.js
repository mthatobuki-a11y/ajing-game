import {
  TIME_PRESETS,
  SPOTS,
  JIGHEADS,
  WORM_SHAPES,
  WORM_COLORS,
  RODS,
  REELS,
  LINES,
  SPECIES,
  QUESTS,
  getTideState,
} from './data.js';
import { SoundEngine, vibrate } from './audio.js';
import { FishingWorld, FightSession, determineBiteType, clamp } from './physics.js';
import { GameRenderer, createFishSvg } from './renderer.js';

const SAVE_KEY = 'ajing_quest_save_v1';
const fmtPt = (n) => Math.round(n).toLocaleString('ja-JP');

class AjingQuestGame {
  constructor() {
    this.sound = new SoundEngine();
    this.world = new FishingWorld();
    this.canvas = document.getElementById('gameCanvas');
    this.renderer = new GameRenderer(this.canvas);

    this.save = this.loadSave();
    this.gameState = 'idle'; // idle | casting | countdown | action | bite | fight | landing | result
    this.time = 0;
    this.lastFrame = performance.now();
    this.viewMode = 'angler'; // 'angler' (釣り人目線・デフォルト) | 'underwater' (水中断面)

    this.env = this.buildEnvironment();
    this.spot = SPOTS.find((s) => s.id === this.save.spotId) || SPOTS[0];
    this.tackle = this.resolveTackle();

    this.rig = {
      dist: 0,
      targetDist: 16,
      lateral: 0,
      depth: 0,
      airHeight: 0,
      castProgress: 0,
      countSec: 0,
      lastTickSec: 0,
      actionState: 'tension_fall', // free_fall | tension_fall | twitch | retrieve | bottom_stay
      twitchTimer: 0,
      isReeling: false,
      hitCount: 0,
      hitDepth: 0,
    };

    this.biteInfo = null;
    this.fight = null;
    this.landing = { pos: 0, dir: 1, speed: 1.45, zoneStart: 0.36, zoneWidth: 0.26 };
    this.aimPreview = { active: false, startX: 0, startY: 0, targetDist: 15, lateral: 0, power: 0.5 };
    this.lastHitMemo = null;
    this.toastTimer = null;

    // モーションセンサー（スマホしゃくりアワセ）状態
    this.motionEnabled = false;
    this.motionListenerBound = false;
    this.lastMotionTrigger = 0;
    this.prevAccG = null;

    this.cacheDom();
    this.bindEvents();
    this.world.initSpot(this.spot, this.env);
    this.updateAllHud();
    this.checkQuestBadge();

    requestAnimationFrame((now) => this.loop(now));
  }

  loadSave() {
    const def = {
      version: 2,
      points: 1000,
      spotId: 'harbor',
      timePresetId: 'night',
      dragSetting: 35,
      unlockedSpots: ['harbor'],
      unlockedJigheads: ['jh_04', 'jh_08'],
      unlockedShapes: ['pintail'],
      unlockedColors: ['clear_lame', 'chart_glow'],
      unlockedRods: ['rod_ul'],
      unlockedReels: ['reel_entry'],
      unlockedLines: ['ester'],
      equipped: {
        jighead: 'jh_08',
        shape: 'pintail',
        color: 'clear_lame',
        rod: 'rod_ul',
        reel: 'reel_entry',
        line: 'ester',
      },
      book: {}, // speciesId -> { count, maxSize, maxWeight }
      questProgress: {}, // questId -> number
      claimedQuests: [],
      totalCatches: 0,
    };
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      const merged = {
        ...def,
        ...parsed,
        unlockedReels: parsed.unlockedReels || ['reel_entry'],
        equipped: { ...def.equipped, ...(parsed.equipped || {}) },
        book: parsed.book || {},
        questProgress: parsed.questProgress || {},
        claimedQuests: parsed.claimedQuests || [],
      };
      // 旧バージョン(v1)からの自動マイグレーション：実売価格スケールに合わせて所持ptを10倍化
      if (!parsed.version || parsed.version < 2) {
        merged.points = Math.round((merged.points || 0) * 10);
        merged.version = 2;
      }
      return merged;
    } catch (_) {
      return def;
    }
  }

  persist() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.save));
    } catch (_) {
      // ignore storage quota errors
    }
  }

  resolveTackle() {
    return {
      jighead: JIGHEADS.find((x) => x.id === this.save.equipped.jighead) || JIGHEADS[1],
      wormShape: WORM_SHAPES.find((x) => x.id === this.save.equipped.shape) || WORM_SHAPES[0],
      wormColor: WORM_COLORS.find((x) => x.id === this.save.equipped.color) || WORM_COLORS[0],
      rod: RODS.find((x) => x.id === this.save.equipped.rod) || RODS[0],
      reel: REELS.find((x) => x.id === this.save.equipped.reel) || REELS[0],
      line: LINES.find((x) => x.id === this.save.equipped.line) || LINES[0],
    };
  }

  buildEnvironment() {
    const now = new Date();
    const preset = TIME_PRESETS.find((t) => t.id === this.save.timePresetId) || TIME_PRESETS[1];
    let hour = now.getHours();
    let minute = now.getMinutes();
    let light = preset.light;
    let activity = preset.activity || 1.1;

    if (preset.id === 'auto') {
      if (hour >= 4 && hour <= 6) {
        light = 'dawn';
        activity = 1.4;
      } else if (hour >= 16 && hour <= 18) {
        light = 'dusk';
        activity = 1.35;
      } else if (hour >= 7 && hour <= 15) {
        light = 'day';
        activity = 0.8;
      } else {
        light = 'night';
        activity = 1.25;
      }
    } else {
      hour = preset.hour;
      minute = 30;
    }

    const tide = getTideState(now);
    const spot = SPOTS.find((s) => s.id === this.save.spotId) || SPOTS[0];
    const wind = +(spot.windRange[0] + Math.random() * (spot.windRange[1] - spot.windRange[0])).toFixed(1);

    const lightNames = { night: 'ナイト', dawn: '朝マズメ', dusk: '夕マズメ', day: 'デイ' };
    return {
      preset,
      light,
      lightName: lightNames[light],
      timeStr: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      activity,
      tide,
      wind,
    };
  }

  cacheDom() {
    const $ = (id) => document.getElementById(id);
    this.el = {
      hudSpotName: $('hudSpotName'),
      hudEnv: $('hudEnv'),
      hudPoints: $('hudPoints'),
      hudLastHit: $('hudLastHit'),
      hudCurrent: $('hudCurrent'),
      hudTime: $('hudTime'),
      btnMotion: $('btnMotion'),
      btnCameraMode: $('btnCameraMode'),
      btnSound: $('btnSound'),
      btnSpotOpen: $('btnSpotOpen'),
      btnEnvModal: $('btnEnvModal'),
      countPanel: $('countPanel'),
      countNumber: $('countNumber'),
      countDepth: $('countDepth'),
      countMaxDepth: $('countMaxDepth'),
      actionTelemetry: $('actionTelemetry'),
      teleDepth: $('teleDepth'),
      teleDist: $('teleDist'),
      teleState: $('teleState'),
      biteAlert: $('biteAlert'),
      biteText: $('biteText'),
      biteSub: $('biteSub'),
      fightHud: $('fightHud'),
      fightHookBadge: $('fightHookBadge'),
      fightDist: $('fightDist'),
      fightTensionText: $('fightTensionText'),
      tensionFill: $('tensionFill'),
      fightMouthText: $('fightMouthText'),
      mouthFill: $('mouthFill'),
      dragSlider: $('dragSlider'),
      dragValLabel: $('dragValLabel'),
      btnDragDown: $('btnDragDown'),
      btnDragUp: $('btnDragUp'),
      landingHud: $('landingHud'),
      landingZone: $('landingZone'),
      landingCursor: $('landingCursor'),
      toastMsg: $('toastMsg'),
      touchPad: $('touchPad'),
      gestureHint: $('gestureHint'),
      actionControls: $('actionControls'),
      btnTwitch: $('btnTwitch'),
      btnReel: $('btnReel'),
      btnHook: $('btnHook'),
      fightControls: $('fightControls'),
      btnFightReel: $('btnFightReel'),
      landingControls: $('landingControls'),
      btnNet: $('btnNet'),
      bottomNav: $('bottomNav'),
      rigBar: $('rigBar'),
      rigSummary: $('rigSummary'),
      questBadge: $('questBadge'),
      resultModal: $('resultModal'),
      resultRankBadge: $('resultRankBadge'),
      resultFishName: $('resultFishName'),
      resultVisual: $('resultVisual'),
      resultSize: $('resultSize'),
      resultWeight: $('resultWeight'),
      resultPoints: $('resultPoints'),
      resultMeta: $('resultMeta'),
      resultNewRecord: $('resultNewRecord'),
      resultComment: $('resultComment'),
      btnResultClose: $('btnResultClose'),
      missModal: $('missModal'),
      missIcon: $('missIcon'),
      missTitle: $('missTitle'),
      missDesc: $('missDesc'),
      btnMissClose: $('btnMissClose'),
      sheetOverlay: $('sheetOverlay'),
      sheetTitle: $('sheetTitle'),
      sheetBody: $('sheetBody'),
      btnSheetClose: $('btnSheetClose'),
      navTackle: $('navTackle'),
      navSpots: $('navSpots'),
      navQuests: $('navQuests'),
      navBook: $('navBook'),
      navGuide: $('navGuide'),
    };
  }

  bindEvents() {
    window.addEventListener('resize', () => this.renderer.resize());

    // オーディオ初回アンロック
    const unlockOnce = () => {
      this.sound.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });

    // モーションセンサー（スマホしゃくりアワセ）切替
    this.el.btnMotion.addEventListener('click', () => {
      this.sound.unlock();
      this.toggleMotionSensor();
    });

    // 上部ボタン（釣り人目線 ⇄ 水中カメラ切替）
    this.el.btnCameraMode.addEventListener('click', () => {
      this.viewMode = this.viewMode === 'angler' ? 'underwater' : 'angler';
      this.el.btnCameraMode.classList.toggle('active', this.viewMode === 'underwater');
      this.showToast(
        this.viewMode === 'angler'
          ? '🎣 釣り人目線（穂先と海面で感じるリアル視点）'
          : '👁️ 水中ソナー視点（魚群の追尾とレンジが見えます）'
      );
    });

    this.el.btnSound.addEventListener('click', () => {
      const next = !this.sound.enabled;
      this.sound.setEnabled(next);
      this.el.btnSound.textContent = next ? '🔊' : '🔇';
    });

    this.el.btnSpotOpen.addEventListener('click', () => this.openSpotsSheet());
    this.el.btnEnvModal.addEventListener('click', () => this.openEnvSheet());

    // ボトムナビ
    this.el.navTackle.addEventListener('click', () => this.openTackleSheet());
    this.el.navSpots.addEventListener('click', () => this.openSpotsSheet());
    this.el.navQuests.addEventListener('click', () => this.openQuestsSheet());
    this.el.navBook.addEventListener('click', () => this.openBookSheet());
    this.el.navGuide.addEventListener('click', () => this.openGuideSheet());
    this.el.btnSheetClose.addEventListener('click', () => this.closeSheet());
    this.el.sheetOverlay.addEventListener('click', (e) => {
      if (e.target === this.el.sheetOverlay) this.closeSheet();
    });

    // リザルト・ミスモーダル
    this.el.btnResultClose.addEventListener('click', () => {
      this.el.resultModal.classList.add('hidden');
      this.resetToIdle();
    });
    this.el.btnMissClose.addEventListener('click', () => {
      this.el.missModal.classList.add('hidden');
      this.resetToIdle();
    });

    // ドラグスライダー＆「−／＋」ライブ調整ボタン
    const applyDrag = (val, playClick = true, up = true) => {
      const clamped = clamp(Math.round(val / 5) * 5, 10, 90);
      this.save.dragSetting = clamped;
      this.el.dragSlider.value = clamped;
      if (this.fight) this.fight.drag = clamped;
      this.updateDragLabel(clamped);
      if (playClick) {
        this.sound.playDragKnobClick(up);
        vibrate(8);
      }
      this.persist();
    };
    applyDrag(this.save.dragSetting, false);

    this.el.dragSlider.addEventListener('input', (e) => {
      const prev = this.save.dragSetting;
      const next = Number(e.target.value);
      applyDrag(next, next !== prev, next > prev);
    });
    this.el.btnDragDown.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      applyDrag(this.save.dragSetting - 5, true, false);
    });
    this.el.btnDragUp.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      applyDrag(this.save.dragSetting + 5, true, true);
    });

    // アクション操作ボタン
    this.el.btnTwitch.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.triggerTwitch();
    });

    const startReel = (e) => {
      e.preventDefault();
      if (this.gameState === 'action') {
        this.rig.isReeling = true;
        this.el.btnReel.classList.add('pressed');
      }
    };
    const stopReel = () => {
      this.rig.isReeling = false;
      this.el.btnReel.classList.remove('pressed');
    };
    this.el.btnReel.addEventListener('pointerdown', startReel);
    this.el.btnReel.addEventListener('pointerup', stopReel);
    this.el.btnReel.addEventListener('pointerleave', stopReel);
    this.el.btnReel.addEventListener('pointercancel', stopReel);

    this.el.btnHook.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.attemptHookSet();
    });

    // ファイトリールボタン
    const startFightReel = (e) => {
      e.preventDefault();
      this.rig.isReeling = true;
      this.el.btnFightReel.classList.add('pressed');
    };
    const stopFightReel = () => {
      this.rig.isReeling = false;
      this.el.btnFightReel.classList.remove('pressed');
    };
    this.el.btnFightReel.addEventListener('pointerdown', startFightReel);
    this.el.btnFightReel.addEventListener('pointerup', stopFightReel);
    this.el.btnFightReel.addEventListener('pointerleave', stopFightReel);
    this.el.btnFightReel.addEventListener('pointercancel', stopFightReel);

    // タモ入れボタン
    this.el.btnNet.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.attemptNetLanding();
    });

    // メインタッチパッド（スワイプキャスト・カウント停止・上フリックアワセ）
    let pointerActive = false;
    let startX = 0;
    let startY = 0;
    let lastY = 0;

    this.el.touchPad.addEventListener('pointerdown', (e) => {
      this.sound.unlock();
      if (this.gameState === 'bite') {
        // バイト中は画面のどこをタップしても即アワセ！
        this.attemptHookSet();
        return;
      }
      if (this.gameState === 'countdown') {
        this.startActionPhase();
        return;
      }
      if (this.gameState === 'landing') {
        this.attemptNetLanding();
        return;
      }
      pointerActive = true;
      startX = e.clientX;
      startY = e.clientY;
      lastY = e.clientY;
      if (this.gameState === 'idle') {
        this.aimPreview.active = true;
        this.updateAimFromDrag(0, 0);
      }
    });

    this.el.touchPad.addEventListener('pointermove', (e) => {
      if (!pointerActive) return;
      const dx = e.clientX - startX;
      const dy = startY - e.clientY; // 上方向が正
      lastY = e.clientY;

      if (this.gameState === 'idle') {
        this.updateAimFromDrag(dx, dy);
      } else if (this.gameState === 'bite' && dy > 34) {
        pointerActive = false;
        this.attemptHookSet();
      } else if (this.gameState === 'action' && dy > 42) {
        pointerActive = false;
        this.triggerTwitch();
      }
    });

    const endTouch = (e) => {
      if (!pointerActive) return;
      pointerActive = false;
      if (this.gameState === 'idle' && this.aimPreview.active) {
        const dy = startY - (e.clientY ?? lastY);
        this.aimPreview.active = false;
        if (dy > 24) {
          this.startCast(this.aimPreview.targetDist);
        }
      }
    };

    this.el.touchPad.addEventListener('pointerup', endTouch);
    this.el.touchPad.addEventListener('pointercancel', endTouch);
  }

  async toggleMotionSensor() {
    if (this.motionEnabled) {
      this.motionEnabled = false;
      this.el.btnMotion.classList.remove('active');
      this.showToast('📱 モーションアワセ OFF');
      return;
    }

    if (typeof window.DeviceMotionEvent === 'undefined') {
      this.showToast('📱 この端末・ブラウザはモーションセンサー非対応です');
      return;
    }

    // iOS 13+ Safari 向け：ユーザージェスチャー起点で許可をリクエスト
    if (typeof window.DeviceMotionEvent.requestPermission === 'function') {
      try {
        const res = await window.DeviceMotionEvent.requestPermission();
        if (res !== 'granted') {
          this.showToast('📱 モーションセンサーの許可が必要です（ブラウザ設定を確認）');
          return;
        }
      } catch (_) {
        this.showToast('📱 HTTPS接続のスマホブラウザでご利用ください');
        return;
      }
    }

    if (!this.motionListenerBound) {
      window.addEventListener('devicemotion', (e) => this.handleDeviceMotion(e));
      this.motionListenerBound = true;
    }

    this.motionEnabled = true;
    this.prevAccG = null;
    this.el.btnMotion.classList.add('active');
    vibrate([20, 20, 20]);
    this.showToast('📱 モーションアワセ ON！バイト時にスマホを上にしゃくろう！');
  }

  handleDeviceMotion(e) {
    if (!this.motionEnabled) return;
    if (this.gameState !== 'bite' && this.gameState !== 'action') return;

    const now = performance.now();
    if (now - this.lastMotionTrigger < 460) return;

    // 重力除去済みの線形加速度を優先し、非対応端末では重力込み加速度の急変量で判定
    let jerk = 0;
    const acc = e.acceleration;
    if (acc && (acc.x !== null || acc.y !== null || acc.z !== null)) {
      jerk = Math.hypot(acc.x || 0, acc.y || 0, acc.z || 0);
    } else if (e.accelerationIncludingGravity) {
      const g = e.accelerationIncludingGravity;
      const gx = g.x || 0;
      const gy = g.y || 0;
      const gz = g.z || 0;
      if (this.prevAccG) {
        jerk = Math.hypot(gx - this.prevAccG.x, gy - this.prevAccG.y, gz - this.prevAccG.z);
      }
      this.prevAccG = { x: gx, y: gy, z: gz };
    }

    if (this.gameState === 'bite' && jerk >= 10.2) {
      this.lastMotionTrigger = now;
      this.attemptHookSet(true);
    } else if (this.gameState === 'action' && jerk >= 14.8) {
      this.lastMotionTrigger = now;
      this.triggerTwitch();
    }
  }

  updateAimFromDrag(dx, dy) {
    // ドラッグ量から飛距離を計算（ジグヘッド重量・ロッド・リール・ライン・向かい風の影響を受ける！）
    const reelCast = this.tackle.reel?.castMod || 1.0;
    const maxCap =
      this.spot.maxDist *
      clamp(
        0.72 *
          this.tackle.jighead.castMod *
          this.tackle.rod.castMod *
          reelCast *
          this.tackle.line.castMod -
          (this.env.wind * 0.03) / this.tackle.line.windResist,
        0.48,
        1.0
      );
    const power = clamp(dy / 160, 0.15, 1.0);
    const lateral = clamp(dx / 120, -0.75, 0.75);
    this.aimPreview.power = power;
    this.aimPreview.lateral = lateral;
    this.aimPreview.targetDist = clamp(5 + power * (maxCap - 5), 5, this.spot.maxDist - 1.5);
  }

  startCast(targetDist) {
    this.gameState = 'casting';
    this.rig.dist = 1.5;
    this.rig.targetDist = targetDist;
    this.rig.lateral = this.aimPreview.lateral || 0;
    this.rig.depth = 0;
    this.rig.castProgress = 0;
    this.rig.airHeight = 0;
    this.rig.countSec = 0;
    this.rig.lastTickSec = 0;
    this.rig.isReeling = false;
    this.sound.playCast();
    vibrate(15);
    this.syncPhaseUi();

    // 明暗・潮目ピタリ着水ボーナス演出
    if (this.spot.hasLamp && this.env.light === 'night' && Math.abs(targetDist - this.spot.lampDist) < 3.0) {
      this.showToast('✨ ナイスキャスト！常夜灯の明暗にピタリ！');
    } else if (this.spot.tideLineDist && Math.abs(targetDist - this.spot.tideLineDist) < 3.5) {
      this.showToast('🌊 ナイスキャスト！沖の潮目を直撃！');
    }
  }

  startCountdownPhase() {
    this.gameState = 'countdown';
    this.rig.depth = 0.05;
    this.rig.countSec = 0;
    this.rig.lastTickSec = 0;
    this.rig.actionState = 'free_fall';
    this.renderer.addRipple(this.rig.dist, this.rig.lateral);
    this.renderer.addSplash(this.rig.dist, 5, this.rig.lateral);
    this.sound.playSplash(0.5 + this.tackle.jighead.weight * 0.25);
    this.el.countMaxDepth.textContent = this.spot.maxDepth.toFixed(1);
    this.syncPhaseUi();
  }

  startActionPhase(hitBottom = false) {
    if (this.gameState !== 'countdown') return;
    this.gameState = 'action';
    this.rig.actionState = hitBottom ? 'bottom_stay' : 'tension_fall';
    this.rig.twitchTimer = 0;
    this.rig.isReeling = false;
    if (hitBottom) {
      this.showToast('⚓ ボトム着底！チョンチョンで跳ね上げて誘おう');
    }
    this.syncPhaseUi();
  }

  triggerTwitch() {
    if (this.gameState === 'bite') {
      this.attemptHookSet();
      return;
    }
    if (this.gameState !== 'action') return;
    this.rig.twitchTimer = 0.36;
    this.rig.actionState = 'twitch';
    // ジグヘッドがスッと上＆少し手前に跳ねる
    this.rig.depth = Math.max(0.25, this.rig.depth - (0.42 + this.tackle.jighead.weight * 0.08));
    this.rig.dist = Math.max(1.5, this.rig.dist - 0.55);
    this.sound.playTwitch();
    vibrate(10);
  }

  triggerBite(fish) {
    this.clearToast();
    const type = determineBiteType(this.rig, fish);
    this.gameState = 'bite';
    this.rig.hitCount = this.rig.countSec;
    this.rig.hitDepth = this.rig.depth;

    // 感度が高いタックルほど反応猶予が長く、最初のアタリも確実に掛けやすいゆとり設計
    const sens = this.tackle.rod.sensitivity * this.tackle.line.sensitivity;
    const windowSec = clamp(1.65 + sens * 0.55, 1.85, 2.65);

    this.biteInfo = {
      fish,
      type,
      timer: windowSec,
      maxTimer: windowSec,
    };

    this.sound.playBite(type);
    vibrate(type === 'kon' ? [35, 25, 35] : type === 'nuke' ? 20 : [20, 40, 20]);

    // バイト表示
    this.el.biteAlert.classList.remove('nuke');
    const hookPrompt = this.motionEnabled ? '📱 スマホをしゃくる or タップでアワセ！' : '今だ！画面タップ or アワセ！';
    if (type === 'nuke') {
      this.el.biteAlert.classList.add('nuke');
      this.el.biteText.textContent = 'フッ…(抜けアタリ!)';
      this.el.biteSub.textContent = this.motionEnabled ? '📱 しゃくってアワセ！' : '画面タップ or アワセ！';
    } else if (type === 'kon') {
      this.el.biteText.textContent = 'コンッ!!';
      this.el.biteSub.textContent = hookPrompt;
    } else {
      this.el.biteText.textContent = 'モゾッ…';
      this.el.biteSub.textContent = this.motionEnabled ? '違和感！📱しゃくってアワセ！' : '違和感！画面タップ or アワセ！';
    }
    this.el.btnHook.classList.add('ready');
    this.syncPhaseUi();
  }

  attemptHookSet(fromMotion = false) {
    if (this.gameState !== 'bite' || !this.biteInfo) {
      if (this.gameState === 'action') {
        this.triggerTwitch();
      }
      return;
    }

    const { fish, type, timer, maxTimer } = this.biteInfo;
    const elapsedRatio = 1 - timer / maxTimer; // 0に近いほど即アワセ

    // 反応が早ければ「上顎フッキング」、遅めだと「薄皮フッキング」
    const hookQuality = elapsedRatio < 0.72 ? 'upper_jaw' : 'thin_skin';
    this.lastBiteType = type;

    this.sound.playHookSet();
    vibrate([40, 20, 60]);
    this.clearToast();
    if (fromMotion) {
      this.showToast('📱 ナイスしゃくりアワセ！');
    }
    this.el.btnHook.classList.remove('ready');

    this.fight = new FightSession(fish, this.rig, this.tackle, hookQuality, this.save.dragSetting);
    this.gameState = 'fight';
    this.rig.isReeling = false;

    this.el.fightHookBadge.textContent =
      hookQuality === 'upper_jaw' ? '✨ 上顎フッキング (安定)' : '⚠️ 薄皮フッキング (口切れ注意)';
    this.el.fightHookBadge.classList.toggle('fragile', hookQuality !== 'upper_jaw');
    this.syncPhaseUi();
  }

  startLandingPhase() {
    this.gameState = 'landing';
    this.rig.isReeling = false;
    this.landing.pos = 0.08;
    this.landing.dir = 1;
    // 大物ほど少し速く、ゾーンが狭い
    const diff = clamp(this.fight.fish.species.fightPower, 0.8, 2.5);
    this.landing.speed = 0.95 + diff * 0.35;
    this.landing.zoneWidth = clamp(0.3 - diff * 0.05, 0.16, 0.28);
    this.landing.zoneStart = 0.5 - this.landing.zoneWidth * 0.5;
    this.el.landingZone.style.left = `${this.landing.zoneStart * 100}%`;
    this.el.landingZone.style.width = `${this.landing.zoneWidth * 100}%`;
    this.renderer.addSplash(1.5, 10);
    this.sound.playSplash(1.0);
    this.syncPhaseUi();
  }

  attemptNetLanding() {
    if (this.gameState !== 'landing') return;
    const { pos, zoneStart, zoneWidth } = this.landing;
    if (pos >= zoneStart && pos <= zoneStart + zoneWidth) {
      this.handleCatchSuccess();
    } else {
      this.handleMiss(
        'タモ入れ失敗…足元ポロリ！',
        '足元まで寄せた大物をタモで掬い損ねてしまいました！マーカーが緑ゾーンに入った瞬間にタップしましょう。',
        '🥅'
      );
    }
  }

  handleCatchSuccess() {
    const fish = this.fight.fish;
    const sp = fish.species;
    this.gameState = 'result';
    this.syncPhaseUi();

    const isBig = fish.size >= 30 || sp.id === 'seabass';
    this.sound.playCatch(isBig);
    vibrate(isBig ? [60, 40, 60, 40, 120] : [50, 30, 80]);

    // ポイント計算（抜けアタリボーナス・明暗ボーナス）
    let pts = Math.round(sp.points * (0.85 + (fish.size / sp.sizeRange[1]) * 0.35));
    if (this.lastBiteType === 'nuke') pts = Math.round(pts * 1.2);

    this.save.points += pts;
    this.save.totalCatches += 1;

    // 図鑑＆自己ベスト更新
    const prev = this.save.book[sp.id];
    const isNewRecord = !prev || fish.size > prev.maxSize;
    this.save.book[sp.id] = {
      count: (prev ? prev.count : 0) + 1,
      maxSize: prev ? Math.max(prev.maxSize, fish.size) : fish.size,
      maxWeight: prev ? Math.max(prev.maxWeight, fish.weight) : fish.weight,
    };

    // 前回HITレンジメモ更新
    this.lastHitMemo = {
      count: this.rig.hitCount.toFixed(1),
      depth: this.rig.hitDepth.toFixed(1),
    };
    this.el.hudLastHit.textContent = `${this.lastHitMemo.count}秒 / ${this.lastHitMemo.depth}m`;

    // クエスト進捗更新
    this.updateQuestsOnCatch(fish);

    // 魚をリスポーンし、数匹ごとに群れレンジを微変動
    this.world.respawnFish(fish.uid);
    if (this.save.totalCatches % 3 === 0) {
      this.world.nudgeSchoolRange();
    }

    this.persist();
    this.updateAllHud();
    this.checkQuestBadge();

    // リザルトモーダル表示
    const biteLabel =
      this.lastBiteType === 'nuke' ? '抜けアタリ' : this.lastBiteType === 'kon' ? 'コンッ(吸い込み)' : 'モゾッ(居食い)';
    this.el.resultRankBadge.textContent = sp.rank;
    this.el.resultFishName.textContent = sp.name;
    this.el.resultVisual.innerHTML = createFishSvg(sp);
    this.el.resultSize.textContent = `${fish.size.toFixed(1)} cm`;
    this.el.resultWeight.textContent = `${fish.weight} g`;
    this.el.resultPoints.textContent = `+${fmtPt(pts)} pt`;
    this.el.resultMeta.textContent = `ヒットレンジ: ${this.rig.hitDepth.toFixed(1)}m (${this.rig.hitCount.toFixed(1)}カウント) / ${biteLabel} / ${this.tackle.wormColor.name}`;
    this.el.resultNewRecord.classList.toggle('hidden', !isNewRecord);
    this.el.resultComment.textContent = sp.comment;
    this.el.resultModal.classList.remove('hidden');
  }

  handleMiss(title, desc, icon = '💦') {
    this.gameState = 'result';
    this.sound.playMiss();
    vibrate([80, 40, 80]);
    if (this.fight) {
      this.world.respawnFish(this.fight.fish.uid);
    }
    this.syncPhaseUi();
    this.el.missIcon.textContent = icon;
    this.el.missTitle.textContent = title;
    this.el.missDesc.textContent = desc;
    this.el.missModal.classList.remove('hidden');
  }

  resetToIdle() {
    this.gameState = 'idle';
    this.biteInfo = null;
    this.fight = null;
    this.rig.isReeling = false;
    this.el.btnHook.classList.remove('ready');
    this.syncPhaseUi();
  }

  updateQuestsOnCatch(fish) {
    const sp = fish.species;
    const isNearLamp =
      this.spot.hasLamp && this.env.light === 'night' && Math.abs(this.rig.dist - this.spot.lampDist) < 5.5;

    for (const q of QUESTS) {
      const cur = this.save.questProgress[q.id] || 0;
      if (cur >= q.target) continue;
      let inc = false;
      if (q.type === 'catch_aji' && sp.isAji) inc = true;
      if (q.type === 'catch_nuke' && this.lastBiteType === 'nuke') inc = true;
      if (q.type === 'catch_lamp' && sp.isAji && isNearLamp) inc = true;
      if (q.type === 'catch_shaku' && sp.isAji && fish.size >= 30) inc = true;
      if (q.type === 'catch_giga' && sp.isAji && fish.size >= 40) inc = true;
      if (q.type === 'catch_tera' && sp.isAji && fish.size >= 50) inc = true;
      if (inc) {
        this.save.questProgress[q.id] = cur + 1;
        if (cur + 1 >= q.target) {
          this.showToast(`🎯 クエスト達成！「${q.title}」報酬を受け取ろう`);
        }
      }
    }
  }

  checkQuestBadge() {
    const hasClaimable = QUESTS.some(
      (q) => (this.save.questProgress[q.id] || 0) >= q.target && !this.save.claimedQuests.includes(q.id)
    );
    this.el.questBadge.classList.toggle('hidden', !hasClaimable);
  }

  // ===== メインループ =====
  loop(now) {
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.time += dt;

    this.update(dt);
    this.renderer.render(dt, {
      spot: this.spot,
      env: this.env,
      world: this.world,
      rig: this.rig,
      gameState: this.gameState,
      tackle: this.tackle,
      fight: this.fight,
      viewMode: this.viewMode,
      time: this.time,
      aimPreview: this.aimPreview,
      biteInfo: this.biteInfo,
      lastHitMemo: this.lastHitMemo,
    });

    requestAnimationFrame((t) => this.loop(t));
  }

  update(dt) {
    // 1. キャスト飛翔
    if (this.gameState === 'casting') {
      this.rig.castProgress += dt * 1.85;
      const p = Math.min(1, this.rig.castProgress);
      this.rig.dist = 1.5 + (this.rig.targetDist - 1.5) * p;
      this.rig.airHeight = Math.sin(p * Math.PI) * 1.4;
      if (p >= 1) {
        this.startCountdownPhase();
      }
    }

    // 2. カウントダウン（フリーフォール）
    if (this.gameState === 'countdown') {
      this.rig.countSec += dt;
      const wholeSec = Math.floor(this.rig.countSec);
      if (wholeSec > this.rig.lastTickSec) {
        this.rig.lastTickSec = wholeSec;
        this.sound.playCountTick();
      }
      // 沈下速度（潮が速いほど沈みにくい）
      const sinkSpeed =
        this.tackle.jighead.sinkRate *
        this.tackle.wormShape.fallMod *
        (1 / (0.85 + this.env.tide.speed * this.spot.baseCurrent * 0.4));
      this.rig.depth += sinkSpeed * dt;
      // 潮によるドリフト
      this.rig.dist = clamp(
        this.rig.dist + this.spot.baseCurrent * this.env.tide.speed * this.env.tide.direction * this.tackle.jighead.driftMod * 0.35 * dt,
        2,
        this.spot.maxDist - 1
      );

      this.el.countNumber.textContent = this.rig.countSec.toFixed(1);
      this.el.countDepth.textContent = Math.min(this.spot.maxDepth, this.rig.depth).toFixed(1);

      if (this.rig.depth >= this.spot.maxDepth - 0.08) {
        this.rig.depth = this.spot.maxDepth - 0.08;
        this.startActionPhase(true);
      }
    }

    // 3. アクション＆レンジキープ
    if (this.gameState === 'action') {
      if (this.rig.twitchTimer > 0) {
        this.rig.twitchTimer -= dt;
        this.rig.actionState = 'twitch';
      } else if (this.rig.isReeling) {
        this.rig.actionState = 'retrieve';
        // ただ巻き：レンジをほぼキープしつつ手前へ引く
        const speed = 1.45;
        this.rig.dist -= speed * dt;
        // 軽量ジグヘッドは巻きでわずかに浮き、重いジグヘッドは微沈下
        const lift = (0.9 - this.tackle.jighead.weight) * 0.08;
        this.rig.depth = clamp(this.rig.depth - lift * dt, 0.2, this.spot.maxDepth - 0.1);
      } else {
        // テンションフォール（カーブフォール：ゆっくり手前に寄りながら沈む）
        if (this.rig.depth >= this.spot.maxDepth - 0.12) {
          this.rig.actionState = 'bottom_stay';
        } else {
          this.rig.actionState = 'tension_fall';
          const tensionSink = this.tackle.jighead.sinkRate * this.tackle.wormShape.fallMod * 0.62;
          this.rig.depth = Math.min(this.spot.maxDepth - 0.08, this.rig.depth + tensionSink * dt);
          this.rig.dist = Math.max(1.5, this.rig.dist - 0.38 * dt);
        }
      }

      // テレメトリ表示更新
      const stateLabels = {
        tension_fall: 'テンションフォール',
        twitch: 'チョンチョン誘い',
        retrieve: 'ただ巻きキープ',
        bottom_stay: 'ボトムステイ',
      };
      this.el.teleDepth.textContent = `${this.rig.depth.toFixed(1)}m`;
      this.el.teleDist.textContent = `${this.rig.dist.toFixed(0)}m`;
      this.el.teleState.textContent = stateLabels[this.rig.actionState] || 'フォール';

      // 手前まで回収したら待機へ
      if (this.rig.dist <= 2.1) {
        this.showToast('回収完了！次のレンジを探ろう');
        this.resetToIdle();
      }
    }

    // 4. 魚群AI更新＆バイト判定
    const bitingFish = this.world.update(dt, this.rig, this.gameState, this.tackle, this.env);
    if (bitingFish && (this.gameState === 'action' || this.gameState === 'countdown')) {
      this.triggerBite(bitingFish);
    }

    // 5. バイト反応ウィンドウ
    if (this.gameState === 'bite' && this.biteInfo) {
      this.biteInfo.timer -= dt;
      if (this.biteInfo.timer <= 0) {
        // アワセ遅れで吐き出された！
        this.biteInfo.fish.state = 'spooked';
        this.biteInfo.fish.interest = 0;
        this.biteInfo = null;
        this.el.btnHook.classList.remove('ready');
        this.gameState = 'action';
        this.showToast('💦 吐き出された！バイトの瞬間に即アワセしよう');
        this.syncPhaseUi();
      }
    }

    // 6. ファイト更新
    if (this.gameState === 'fight' && this.fight) {
      const res = this.fight.update(dt, this.rig.isReeling);

      if (this.fight.dragSlipping) {
        const tone = this.tackle.reel?.dragTone || 'entry';
        this.sound.playDragStream(dt, this.fight.lineOutSpeed, tone);
        if (Math.random() < dt * 4) vibrate(12);
      }
      if (this.fight.isBursting && this.fight.depth < 1.8 && Math.random() < dt * 5) {
        this.renderer.addSplash(this.fight.dist, 4, this.fight.lateralOffset);
      }

      // ファイトHUD更新
      this.el.fightDist.textContent = this.fight.dist.toFixed(1);
      this.el.tensionFill.style.width = `${clamp(this.fight.tension, 0, 100)}%`;
      this.el.mouthFill.style.width = `${clamp(this.fight.mouthHp, 0, 100)}%`;
      this.el.fightMouthText.textContent = `${Math.round(this.fight.mouthHp)}%`;

      if (this.fight.tension > 74) {
        this.el.fightTensionText.textContent = '⚠️ 危険！緩めるか巻くのを止めろ';
        this.el.fightTensionText.style.color = '#ff4d6d';
      } else if (this.fight.dragTooLoose) {
        this.el.fightTensionText.textContent = '⚠️ ドラグ緩すぎ！＋で締めて寄せよう';
        this.el.fightTensionText.style.color = '#ffb84d';
      } else if (this.fight.dragSlipping) {
        this.el.fightTensionText.textContent = '🎵 ジィィー！大物にラインを出されている';
        this.el.fightTensionText.style.color = '#ffb84d';
      } else if (this.fight.tension < 18) {
        this.el.fightTensionText.textContent = 'ゆるみ注意(巻こう)';
        this.el.fightTensionText.style.color = '#38e8ff';
      } else {
        this.el.fightTensionText.textContent = '適正テンション（寄せチャンス）';
        this.el.fightTensionText.style.color = '#38e08d';
      }

      if (res.status === 'landed') {
        this.handleCatchSuccess();
      } else if (res.status === 'need_net') {
        this.startLandingPhase();
      } else if (res.status === 'spooled') {
        this.handleMiss(
          'ラインを出され切った…！',
          'ドラグが緩すぎて大型の引きを止められず、沖の根へ走られてしまいました！ファイト中に「＋ 締める」でドラグを上げ、突っ込みが止んだ隙に寄せましょう。',
          '🌊'
        );
      } else if (res.status === 'mouth_tear') {
        this.handleMiss(
          '口切れでバラシ…！',
          'アジの口は紙のように薄く、テンションが赤ゾーンに入ると簡単に切れてしまいます。ドラグを緩め（20〜35%）にして突っ込みをいなしましょう！',
          '💔'
        );
      } else if (res.status === 'line_break') {
        this.handleMiss(
          'ラインブレイク！',
          '細いエステルラインに過度な負荷がかかり高切れしました。ドラグを緩めるか、大物狙いならPEラインやフロロを検討しましょう。',
          '⚡'
        );
      } else if (res.status === 'hook_out') {
        this.handleMiss(
          'フックアウト（針外れ）…',
          'ラインがたるみすぎて針が外れてしまいました。突っ込みが止んだらテンションを保ちながら巻きましょう。',
          '🪝'
        );
      }
    }

    // 7. ランディング（タモ入れ）バー更新
    if (this.gameState === 'landing') {
      this.landing.pos += this.landing.dir * this.landing.speed * dt;
      if (this.landing.pos >= 0.96) {
        this.landing.pos = 0.96;
        this.landing.dir = -1;
      } else if (this.landing.pos <= 0.04) {
        this.landing.pos = 0.04;
        this.landing.dir = 1;
      }
      this.el.landingCursor.style.left = `calc(${this.landing.pos * 100}% - 4px)`;
    }
  }

  // ===== UI状態同期 =====
  syncPhaseUi() {
    const s = this.gameState;
    this.el.gestureHint.classList.toggle('hidden', s !== 'idle');
    this.el.bottomNav.classList.toggle('hidden', s !== 'idle');
    this.el.rigBar.classList.toggle('hidden', s !== 'idle');

    this.el.countPanel.classList.toggle('hidden', s !== 'countdown');
    this.el.actionTelemetry.classList.toggle('hidden', s !== 'action' && s !== 'bite');
    this.el.actionControls.classList.toggle('hidden', s !== 'action' && s !== 'bite');
    this.el.biteAlert.classList.toggle('hidden', s !== 'bite');

    this.el.fightHud.classList.toggle('hidden', s !== 'fight');
    this.el.fightControls.classList.toggle('hidden', s !== 'fight');

    this.el.landingHud.classList.toggle('hidden', s !== 'landing');
    this.el.landingControls.classList.toggle('hidden', s !== 'landing');
  }

  updateAllHud() {
    this.el.hudSpotName.textContent = this.spot.name;
    this.el.hudEnv.textContent = `${this.env.lightName}・${this.env.tide.tideType} ${this.env.tide.label}・風${this.env.wind}m`;
    this.el.hudPoints.textContent = fmtPt(this.save.points);
    const flowStr = this.env.tide.speed > 0.7 ? '速流' : this.env.tide.speed > 0.4 ? '中流' : '緩流';
    this.el.hudCurrent.textContent = `${flowStr} ${this.env.tide.direction > 0 ? '→' : '←'}`;
    this.el.hudTime.textContent = `${this.env.timeStr} ${this.env.lightName}`;
    this.el.rigSummary.textContent = `${this.tackle.jighead.name} / ${this.tackle.rod.name} / ${this.tackle.reel.name}`;
  }

  updateDragLabel(val) {
    const desc = val <= 20 ? '超緩め(豆アジ)' : val <= 40 ? '緩め(中アジ)' : val <= 60 ? '標準(良型〜尺)' : '強め(大物・注意)';
    this.el.dragValLabel.textContent = `${desc} ${val}%`;
  }

  clearToast() {
    clearTimeout(this.toastTimer);
    this.el.toastMsg.classList.add('hidden');
  }

  showToast(msg) {
    this.el.toastMsg.textContent = msg;
    this.el.toastMsg.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.el.toastMsg.classList.add('hidden');
    }, 2600);
  }

  // ===== ボトムシートUI群 =====
  openSheet(title, html) {
    this.el.sheetTitle.textContent = title;
    this.el.sheetBody.innerHTML = html;
    this.el.sheetOverlay.classList.remove('hidden');
  }

  closeSheet() {
    this.el.sheetOverlay.classList.add('hidden');
  }

  openTackleSheet() {
    const buildSpecs = (item, equipKey) => {
      if (equipKey === 'rod') {
        return `<div class="item-specs">感度×${item.sensitivity.toFixed(2)} / パワー×${item.power.toFixed(2)} / 口切れ防×${item.mouthGuard.toFixed(2)}</div>`;
      }
      if (equipKey === 'reel') {
        return `<div class="item-specs">ドラグ追従×${item.dragSmooth.toFixed(2)} / 巻上×${item.reelPower.toFixed(2)} / 飛距離×${item.castMod.toFixed(2)}</div>`;
      }
      if (equipKey === 'line') {
        return `<div class="item-specs">感度×${item.sensitivity.toFixed(2)} / 強度×${item.strength.toFixed(2)} / 飛距離×${item.castMod.toFixed(2)}</div>`;
      }
      return '';
    };

    const renderSection = (title, items, unlockedKey, equipKey, isColor = false) => {
      const cards = items
        .map((item) => {
          const unlocked = this.save[unlockedKey].includes(item.id);
          const selected = this.save.equipped[equipKey] === item.id;
          const swatch = isColor ? `<span class="color-swatch" style="background:${item.hex}"></span>` : '';
          const gradeSlug = item.grade ? item.grade.toLowerCase().replace(/[^a-z0-9]+/g, '-') : '';
          const gradeBadge = item.grade ? `<span class="grade-badge grade-${gradeSlug}">${item.grade}</span>` : '';
          const cardGradeClass = gradeSlug === 'flagship' || gradeSlug === 'custom' ? `grade-${gradeSlug}` : '';
          const specs = buildSpecs(item, equipKey);
          return `
            <button class="item-card ${selected ? 'selected' : ''} ${unlocked ? '' : 'locked'} ${cardGradeClass}"
              data-group="${equipKey}" data-unlock="${unlockedKey}" data-id="${item.id}" data-cost="${item.cost}">
              ${gradeBadge}
              <div class="item-title">
                <span>${swatch}${item.name}</span>
                <span class="item-tag">${selected ? '装備中' : unlocked ? '' : `${fmtPt(item.cost)}pt`}</span>
              </div>
              <div class="item-desc">${item.desc}</div>
              ${specs}
            </button>
          `;
        })
        .join('');
      return `<div class="sheet-section-title">${title}</div><div class="card-grid">${cards}</div>`;
    };

    const html =
      renderSection('アジングロッド（感度・パワー・口切れ防止）', RODS, 'unlockedRods', 'rod') +
      renderSection('スピニングリール（ドラグ性能・巻き上げ・ドラグ音色）', REELS, 'unlockedReels', 'reel') +
      renderSection('メインライン（感度・飛距離・強度）', LINES, 'unlockedLines', 'line') +
      renderSection('ジグヘッド（重さ・沈下速度）', JIGHEADS, 'unlockedJigheads', 'jighead') +
      renderSection('ワーム形状（波動・サイズ）', WORM_SHAPES, 'unlockedShapes', 'shape') +
      renderSection('ワームカラー（時間帯・明暗）', WORM_COLORS, 'unlockedColors', 'color', true);

    this.openSheet(`🪝 タックルボックス (所持: ${fmtPt(this.save.points)}pt)`, html);

    this.el.sheetBody.querySelectorAll('.item-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const group = btn.dataset.group;
        const unlockKey = btn.dataset.unlock;
        const id = btn.dataset.id;
        const cost = Number(btn.dataset.cost);
        const unlocked = this.save[unlockKey].includes(id);

        if (!unlocked) {
          if (this.save.points < cost) {
            this.showToast(`アジptが足りません（必要: ${fmtPt(cost)}pt）`);
            return;
          }
          this.save.points -= cost;
          this.save[unlockKey].push(id);
          this.showToast('🎉 新しいタックルを購入・装備しました！');
        }
        this.save.equipped[group] = id;
        this.tackle = this.resolveTackle();
        if (group === 'reel' && this.tackle.reel) {
          this.sound.unlock();
          this.sound.playDragPreview(this.tackle.reel.dragTone);
        }
        this.persist();
        this.updateAllHud();
        this.openTackleSheet();
      });
    });
  }

  openSpotsSheet() {
    const html = SPOTS.map((sp) => {
      const unlocked = this.save.unlockedSpots.includes(sp.id);
      const selected = this.spot.id === sp.id;
      return `
        <div class="list-card ${selected ? 'done' : ''}">
          <div class="list-row">
            <strong>${sp.name}</strong>
            <span class="badge-pill ${selected ? 'green' : 'gold'}">${selected ? '釣行中' : unlocked ? sp.subtitle : `解放 ${fmtPt(sp.unlockCost)}pt`}</span>
          </div>
          <div class="item-desc">水深 ${sp.maxDepth}m / 最大飛距離 ${sp.maxDist}m ・ ${sp.desc}</div>
          <div class="list-row" style="margin-top:4px;">
            <span class="item-tag">${sp.hasLamp ? '💡常夜灯あり' : '🌊外洋ディープ'}</span>
            ${
              selected
                ? ''
                : `<button class="small-btn" data-spot="${sp.id}">${unlocked ? 'ここへ移動' : `${fmtPt(sp.unlockCost)}ptで解放`}</button>`
            }
          </div>
        </div>
      `;
    }).join('');

    this.openSheet(`🌊 釣り場選択 (所持: ${fmtPt(this.save.points)}pt)`, html);

    this.el.sheetBody.querySelectorAll('[data-spot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.spot;
        const sp = SPOTS.find((x) => x.id === id);
        if (!this.save.unlockedSpots.includes(id)) {
          if (this.save.points < sp.unlockCost) {
            this.showToast(`アジptが足りません（必要: ${fmtPt(sp.unlockCost)}pt）`);
            return;
          }
          this.save.points -= sp.unlockCost;
          this.save.unlockedSpots.push(id);
        }
        this.save.spotId = id;
        this.spot = sp;
        this.env = this.buildEnvironment();
        this.world.initSpot(this.spot, this.env);
        this.lastHitMemo = null;
        this.el.hudLastHit.textContent = '--';
        this.persist();
        this.updateAllHud();
        this.closeSheet();
        this.showToast(`📍 ${sp.name} に移動しました！`);
      });
    });
  }

  openEnvSheet() {
    const html = TIME_PRESETS.map((t) => {
      const selected = this.save.timePresetId === t.id;
      return `
        <button class="item-card ${selected ? 'selected' : ''}" data-time="${t.id}" style="width:100%;">
          <div class="item-title">
            <span>${t.name}</span>
            <span class="item-tag">${selected ? '適用中' : ''}</span>
          </div>
          <div class="item-desc">${t.desc}</div>
        </button>
      `;
    }).join('');

    this.openSheet('🕒 時間帯・コンディション設定', html);
    this.el.sheetBody.querySelectorAll('[data-time]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.save.timePresetId = btn.dataset.time;
        this.env = this.buildEnvironment();
        this.world.initSpot(this.spot, this.env);
        this.persist();
        this.updateAllHud();
        this.closeSheet();
        this.showToast(`🕒 ${this.env.preset.name} に切り替えました`);
      });
    });
  }

  openQuestsSheet() {
    const html = QUESTS.map((q) => {
      const prog = Math.min(q.target, this.save.questProgress[q.id] || 0);
      const done = prog >= q.target;
      const claimed = this.save.claimedQuests.includes(q.id);
      return `
        <div class="list-card ${done ? 'done' : ''}">
          <div class="list-row">
            <strong>${q.title}</strong>
            <span class="badge-pill gold">報酬 +${fmtPt(q.reward)}pt</span>
          </div>
          <div class="item-desc">${q.desc}</div>
          <div class="list-row">
            <span class="item-tag">進捗: ${prog} / ${q.target}</span>
            ${
              claimed
                ? '<span class="badge-pill green">受取済</span>'
                : done
                ? `<button class="small-btn" data-claim="${q.id}">報酬を受け取る</button>`
                : ''
            }
          </div>
        </div>
      `;
    }).join('');

    this.openSheet('🎯 アジングクエスト', html);
    this.el.sheetBody.querySelectorAll('[data-claim]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.claim;
        const q = QUESTS.find((x) => x.id === id);
        if (!q || this.save.claimedQuests.includes(id)) return;
        this.save.claimedQuests.push(id);
        this.save.points += q.reward;
        this.sound.playCatch(true);
        this.persist();
        this.updateAllHud();
        this.checkQuestBadge();
        this.openQuestsSheet();
      });
    });
  }

  openBookSheet() {
    const entries = Object.values(SPECIES);
    const caughtTypes = entries.filter((sp) => this.save.book[sp.id]).length;
    const cards = entries
      .map((sp) => {
        const rec = this.save.book[sp.id];
        return `
          <div class="list-card ${rec ? 'done' : ''}">
            <div class="list-row">
              <strong>${rec ? sp.name : '？？？'}</strong>
              <span class="badge-pill ${sp.isAji ? 'gold' : ''}">${sp.isAji ? '本命アジ' : 'ゲスト'}</span>
            </div>
            ${
              rec
                ? `<div class="item-desc">釣果: ${rec.count}匹 / 最大: <strong>${rec.maxSize.toFixed(1)}cm</strong> (${rec.maxWeight}g)</div>
                   <div class="item-desc">${sp.comment}</div>`
                : `<div class="item-desc">まだ釣っていません（生息水深帯を探ってみよう）</div>`
            }
          </div>
        `;
      })
      .join('');

    this.openSheet(`📖 釣果図鑑 (${caughtTypes}/${entries.length}種 ・ 累計${this.save.totalCatches}匹)`, cards);
  }

  openGuideSheet() {
    const html = `
      <div class="guide-block">
        <h4>1. 明暗の境目＆潮目を狙え！</h4>
        <p>夜のアジは常夜灯の光が当たる明るいエリアと暗いエリアの「明暗の境目」に潜んでいます。上にスワイプして着水マーカーを境目にピタリと落としましょう。</p>
      </div>
      <div class="guide-block">
        <h4>2. カウントダウンで「レンジ」を再現！</h4>
        <p>着水したら秒数（カウント）を数え、狙う水深まで沈めてから画面タップでアクション開始！前回ヒットしたカウントは画面上部にメモされるので、同じ層を直撃して連発させましょう。</p>
      </div>
      <div class="guide-block">
        <h4>3. チョンチョン → テンションフォールが王道</h4>
        <p>「チョンチョン」でワームを跳ね上げてアジの興味を引き、指を離して「テンションフォール（ゆっくり沈める）」に入ると最もバイトが集中します。</p>
      </div>
      <div class="guide-block">
        <h4>4. 「コンッ！」と「抜けアタリ」に即アワセ！</h4>
        <p>明確な「コンッ！」だけでなく、穂先の重みがフッと消える「抜けアタリ」はアジング最大の醍醐味。上スワイプか「アワセ！」ボタンで素早く掛けると、口切れしにくい「上顎フッキング」が決まります。</p>
      </div>
      <div class="guide-block">
        <h4>5. ドラグ調整＆ハイエンドタックル</h4>
        <p>尺アジ以上はドラグを35〜55%前後に調整し、突っ込みは巻かずに「ジィィィー！」とドラグでいなし、止んだ隙に巻き寄せましょう。ハイエンドの竿やスピニングリールを揃えると、口切れ防止・ドラグ追従性・澄んだ金属ドラグ音が劇的に進化します！</p>
      </div>
      <div class="guide-block">
        <h4>6. スマホのモーションセンサーで「しゃくりアワセ」！</h4>
        <p>画面右上の「📱」ボタンをONにすると、スマホの加速度センサーが有効になります。バイトの瞬間に本物の竿のように手首でスッとスマホを上にしゃくると即アワセ！（アクション中に強めにしゃくるとチョンチョン誘いもできます。※HTTPS接続のスマホブラウザ対応）</p>
      </div>
    `;
    this.openSheet('💡 アジングの極意（遊び方）', html);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new AjingQuestGame();
});
