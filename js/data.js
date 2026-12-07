// アジングクエスト データ定義（釣り場・タックル・ワーム・魚種・クエスト・時間帯）

export const TIME_PRESETS = [
  { id: 'auto', name: 'リアル時刻連動', desc: '現在の時刻に合わせて空と活性が変化', light: 'auto' },
  { id: 'night', name: 'ナイト（常夜灯）', desc: '常夜灯の明暗にアジが集結！アジングの王道', hour: 21, activity: 1.25, light: 'night' },
  { id: 'dawn', name: '朝マズメ', desc: '回遊性の良型・尺アジが接岸するゴールデンタイム', hour: 5, activity: 1.4, light: 'dawn' },
  { id: 'dusk', name: '夕マズメ', desc: '表層〜中層で高活性！カマスやサバの回遊も', hour: 17, activity: 1.35, light: 'dusk' },
  { id: 'day', name: 'デイゲーム', desc: '見切られやすいが高比重・ボトムリアクションが効く', hour: 13, activity: 0.78, light: 'day' },
];

export const SPOTS = [
  {
    id: 'harbor',
    name: '常夜灯の漁港スロープ',
    subtitle: '初級・ナイトゲーム王道',
    desc: 'オレンジ色の常夜灯が海面を照らし、明暗の境目にプランクトンとアジの群れが溜まる定番ポイント。まずはここでカウントダウンとレンジキープを習得しよう。',
    maxDepth: 5.0,
    maxDist: 28,
    baseCurrent: 0.25,
    windRange: [0.5, 2.2],
    hasLamp: true,
    lampDist: 14, // 堤防から14m付近が明暗の境目
    unlockCost: 0,
    speciesWeights: {
      mame_aji: 42,
      chu_aji: 30,
      ryogata_aji: 10,
      shaku_aji: 2,
      mebaru: 9,
      kasago: 5,
      fugu: 2,
    },
  },
  {
    id: 'tetrapod',
    name: '外洋向き先端堤防',
    subtitle: '中級・潮目と尺アジ狙い',
    desc: '潮通しが抜群な外洋向きの先端部。沖の潮目（20m付近）を回遊する良型〜尺アジがメインターゲット。風と潮流を読み、ジグヘッドの重さを合わせるのが鍵。',
    maxDepth: 8.5,
    maxDist: 38,
    baseCurrent: 0.55,
    windRange: [1.5, 4.2],
    hasLamp: true,
    lampDist: 10,
    tideLineDist: 22,
    unlockCost: 2500,
    speciesWeights: {
      mame_aji: 14,
      chu_aji: 30,
      ryogata_aji: 22,
      shaku_aji: 15,
      giga_aji: 3,
      mebaru: 5,
      kasago: 5,
      saba: 3,
      kamasu: 3,
    },
  },
  {
    id: 'strait',
    name: '激流の海峡ディープ堤防',
    subtitle: '上級・ギガアジ＆大物挑戦',
    desc: '本流がぶつかる水深12mのディープエリア。重めのジグヘッドでボトム付近のドリフトを攻略すれば、夢の40cm超えギガアジやシーバスとのスリリングなファイトが待っている。',
    maxDepth: 12.0,
    maxDist: 46,
    baseCurrent: 0.95,
    windRange: [2.0, 5.5],
    hasLamp: false,
    tideLineDist: 28,
    unlockCost: 8000,
    speciesWeights: {
      chu_aji: 12,
      ryogata_aji: 24,
      shaku_aji: 28,
      giga_aji: 14,
      tera_aji: 3,
      kasago: 6,
      saba: 6,
      seabass: 5,
      kamasu: 2,
    },
  },
];

export const JIGHEADS = [
  { id: 'jh_04', name: '0.4g 超軽量', weight: 0.4, sinkRate: 0.16, castMod: 0.72, driftMod: 1.5, desc: '表層スロー・豆アジ特化。無風時にフワッと漂わせる。', cost: 0 },
  { id: 'jh_08', name: '0.8g スタンダード', weight: 0.8, sinkRate: 0.28, castMod: 0.95, driftMod: 1.0, desc: '漁港アジングの基準。まずはここからレンジを探る。', cost: 0 },
  { id: 'jh_13', name: '1.3g ミドル', weight: 1.3, sinkRate: 0.42, castMod: 1.15, driftMod: 0.72, desc: '風がある日や中層〜ボトム攻略、外洋堤防に最適。', cost: 600 },
  { id: 'jh_20', name: '2.0g ディープ＆遠投', weight: 2.0, sinkRate: 0.62, castMod: 1.35, driftMod: 0.48, desc: '激流・ディープ・強風攻略用。沖の潮目を直撃。', cost: 950 },
];

export const WORM_SHAPES = [
  { id: 'pintail', name: 'ピンテール 1.8"', desc: '微波動ストレート系。プランクトンパターン最強の定番。', appeal: 1.0, fallMod: 1.0, bigBonus: 1.0, cost: 0 },
  { id: 'rib', name: 'リブファット 2.0"', desc: '水噛みが良くスローフォール。ドリフト＆レンジキープ特化。', appeal: 1.12, fallMod: 0.84, bigBonus: 1.15, cost: 750 },
  { id: 'shad', name: 'シャッドテール 2.5"', desc: '強波動でベイトフィッシュを演出。マズメ・尺アジ・青物に効く。', appeal: 1.25, fallMod: 1.08, bigBonus: 1.4, cost: 980 },
];

export const WORM_COLORS = [
  { id: 'clear_lame', name: 'クリアラメ', hex: '#d8f4ff', bestTime: ['night', 'day'], desc: '常夜灯の明暗で最強の定番。迷ったらコレ。', cost: 0 },
  { id: 'chart_glow', name: 'チャートグロー', hex: '#d8ff4d', bestTime: ['night', 'dawn'], desc: '暗闇や濁り潮で圧倒的アピール。サーチベイトに◎。', cost: 0 },
  { id: 'ami_pink', name: 'アミピンク', hex: '#ff8fb8', bestTime: ['night', 'dusk'], desc: 'プランクトン・アミ偏食時の切り札。', cost: 550 },
  { id: 'okiami', name: 'オキアミオレンジ', hex: '#ff8533', bestTime: ['dawn', 'dusk'], desc: '朝夕のマズメ時に抜群のシルエット。', cost: 680 },
  { id: 'solid_black', name: 'ソリッドブラック', hex: '#283040', bestTime: ['night', 'day'], desc: '月夜や澄み潮でくっきりシルエットを出す玄人カラー。', cost: 850 },
];

export const RODS = [
  { id: 'rod_ul', name: '5.5ft UL ソリッド', grade: 'ENTRY', desc: '漁港ショートロッド。しなやかな穂先で豆アジの口切れを防ぐ。', sensitivity: 1.0, castMod: 0.92, mouthGuard: 1.25, power: 0.9, cost: 0 },
  { id: 'rod_l', name: '6.4ft L 掛け調子', grade: 'MIDDLE', desc: '高弾性オールラウンダー。「コンッ」の手感度と即アワセ性能◎。', sensitivity: 1.25, castMod: 1.08, mouthGuard: 1.08, power: 1.18, cost: 12800 },
  { id: 'rod_ml', name: '7.2ft ML 尺スペシャル', grade: 'HI-MID', desc: '遠投性能とバットパワーを両立。尺アジの突っ込みを余裕で制す。', sensitivity: 1.22, castMod: 1.25, mouthGuard: 1.24, power: 1.5, cost: 24800 },
  { id: 'rod_ti', name: '6.1ft チタンティップ極感度', grade: 'HIGH-END', desc: '形状記憶チタン穂先搭載。抜けアタリが鮮明に伝わり、口切れも大幅軽減。', sensitivity: 1.55, castMod: 1.18, mouthGuard: 1.48, power: 1.65, cost: 48000 },
  { id: 'rod_flagship', name: '6.8ft T1100G モノコック', grade: 'FLAGSHIP', desc: '最高峰カーボン＆モノコックグリップ。自重48gでギガアジを浮かせる異次元の一本。', sensitivity: 1.7, castMod: 1.38, mouthGuard: 1.68, power: 1.95, cost: 79800 },
  { id: 'rod_legend', name: '7.4ft 匠カスタム「蒼海・極」', grade: 'CUSTOM', desc: '職人が1本ずつ削り出した至高の特注ロッド。超遠投・異次元の反響感度と魔法の追従性でテラアジをねじ伏せる。', sensitivity: 1.95, castMod: 1.52, mouthGuard: 2.05, power: 2.35, cost: 180000 },
];

export const REELS = [
  { id: 'reel_entry', name: '2000S エントリーモデル', grade: 'ENTRY', desc: 'まずはここから。樹脂スプール仕様のベーシックスピニング。', dragSmooth: 1.0, reelPower: 1.0, castMod: 1.0, dragTone: 'entry', cost: 0 },
  { id: 'reel_mid', name: 'C2000SS マグナムライト級', grade: 'MIDDLE', desc: '軽快な巻き出しと安定したフェルトドラグ。アジングの頼れる標準機。', dragSmooth: 1.16, reelPower: 1.14, castMod: 1.05, dragTone: 'mid', cost: 19800 },
  { id: 'reel_high', name: 'LT2000S-P エアローター機', grade: 'HIGH-END', desc: '引きに追従して滑らかに効くATD系ドラグ。尺アジの急な突っ込みでも口切れを激減！', dragSmooth: 1.35, reelPower: 1.28, castMod: 1.12, dragTone: 'high', cost: 46000 },
  { id: 'reel_flagship', name: 'C2000S フラッグシップ', grade: 'FLAGSHIP', desc: 'ステラ／イグジスト級の精密鍛造ギア＆密巻き。澄み渡る高音アルミドラグ音と極上の追従性！', dragSmooth: 1.6, reelPower: 1.46, castMod: 1.2, dragTone: 'flagship', cost: 98000 },
  { id: 'reel_custom', name: '1000SSS 工房カスタム「極・響」', grade: 'CUSTOM', desc: 'チタン切削スプール＆セラミックベアリング換装の夢の特注機。極上のベルのように響くドラグ音でテラアジを完全掌握！', dragSmooth: 1.95, reelPower: 1.72, castMod: 1.28, dragTone: 'custom', cost: 250000 },
];

export const LINES = [
  { id: 'ester', name: 'エステル 0.3号', desc: '伸びが極小で超高感度！アタリが明確だがドラグ設定が命。', sensitivity: 1.3, castMod: 1.05, windResist: 1.05, strength: 0.9, cost: 0 },
  { id: 'fluoro', name: 'フロロ 2.0lb', desc: '比重が高く風に強い。レンジキープしやすく初心者にも扱いやすい。', sensitivity: 0.95, castMod: 0.92, windResist: 1.3, strength: 1.1, cost: 1400 },
  { id: 'pe', name: 'PE 0.3号 + リーダー', desc: '圧倒的な飛距離と強度。ディープや尺・ギガアジ狙いに必須。', sensitivity: 1.15, castMod: 1.25, windResist: 0.78, strength: 1.5, cost: 3200 },
  { id: 'pe_ult', name: '極細8本撚りPE 0.2号', grade: 'HIGH-END', desc: '最高級8ブレイド極細PE。エステル並みの高感度と驚異の飛距離・強度を両立。', sensitivity: 1.38, castMod: 1.38, windResist: 0.92, strength: 1.75, cost: 5800 },
];

export const SPECIES = {
  mame_aji: {
    id: 'mame_aji',
    name: '豆アジ',
    rank: 'MAME AJI',
    isAji: true,
    sizeRange: [11, 16.5],
    weightFactor: 0.0095,
    points: 350,
    depthPref: [0.15, 0.55], // 水深比率 (表層〜中層)
    fightPower: 0.45,
    mouthFragility: 1.25, // 豆アジは口が特に薄い
    needNet: false,
    colorBody: '#b8d8e8',
    colorBack: '#2d5c78',
    comment: '常夜灯の下で群れる豆アジ。「コンッ」という小気味よいアタリを掛けるのがアジングの原点！',
  },
  chu_aji: {
    id: 'chu_aji',
    name: '中アジ',
    rank: 'NICE AJI',
    isAji: true,
    sizeRange: [17, 24.5],
    weightFactor: 0.0105,
    points: 800,
    depthPref: [0.3, 0.72],
    fightPower: 0.75,
    mouthFragility: 1.05,
    needNet: false,
    colorBody: '#c8e4f0',
    colorBack: '#23516e',
    comment: '刺身でもなめろうでも絶品のサイズ！同じカウント（レンジ）に群れがいるので連発を狙おう。',
  },
  ryogata_aji: {
    id: 'ryogata_aji',
    name: '良型マアジ',
    rank: 'GOOD AJI!',
    isAji: true,
    sizeRange: [25, 29.8],
    weightFactor: 0.0115,
    points: 1800,
    depthPref: [0.45, 0.85],
    fightPower: 1.1,
    mouthFragility: 1.0,
    needNet: true,
    colorBody: '#d4eef5',
    colorBack: '#1c4a63',
    comment: '尺に迫る体高のある良型！足元での突っ込みが強いので、タモ入れで確実にキャッチしよう。',
  },
  shaku_aji: {
    id: 'shaku_aji',
    name: '尺アジ',
    rank: 'SHAKU AJI!!',
    isAji: true,
    sizeRange: [30, 39.5],
    weightFactor: 0.0128,
    points: 4500,
    depthPref: [0.55, 0.92],
    fightPower: 1.55,
    mouthFragility: 0.95,
    needNet: true,
    colorBody: '#e4f5f0',
    colorBack: '#1b5563',
    comment: 'アジンガー憧れの30cm超え「尺アジ」！ドラグを鳴らす強烈な引きを制した会心の一尾！',
  },
  giga_aji: {
    id: 'giga_aji',
    name: 'ギガアジ',
    rank: 'GIGA AJI!!!',
    isAji: true,
    sizeRange: [40, 49.5],
    weightFactor: 0.014,
    points: 12000,
    depthPref: [0.65, 0.96],
    fightPower: 2.05,
    mouthFragility: 0.9,
    needNet: true,
    colorBody: '#f0f7e6',
    colorBack: '#184b4d',
    comment: '40cmオーバーの化け物クラス「ギガアジ」！ライトタックルの限界に挑む極上のファイト！',
  },
  tera_aji: {
    id: 'tera_aji',
    name: '幻のテラアジ',
    rank: 'LEGENDARY TERA',
    isAji: true,
    sizeRange: [50, 56.0],
    weightFactor: 0.0155,
    points: 35000,
    depthPref: [0.75, 0.98],
    fightPower: 2.55,
    mouthFragility: 0.88,
    needNet: true,
    colorBody: '#fff6cc',
    colorBack: '#2b5e4c',
    comment: '50cmを超える伝説の「テラアジ」！全国の釣り人が一生に一度は夢見る奇跡のメモリアルフィッシュ！',
  },
  mebaru: {
    id: 'mebaru',
    name: 'メバル',
    rank: 'GUEST',
    isAji: false,
    sizeRange: [15, 26],
    weightFactor: 0.014,
    points: 650,
    depthPref: [0.1, 0.45],
    fightPower: 0.85,
    mouthFragility: 0.55,
    needNet: false,
    colorBody: '#a89070',
    colorBack: '#3c2e22',
    comment: '常夜灯の表層・スローリトリーブで定番の好ゲスト。大きな瞳と力強い引きが楽しい！',
  },
  kasago: {
    id: 'kasago',
    name: 'カサゴ（ガシラ）',
    rank: 'GUEST',
    isAji: false,
    sizeRange: [14, 25],
    weightFactor: 0.016,
    points: 600,
    depthPref: [0.82, 1.0],
    fightPower: 0.8,
    mouthFragility: 0.4,
    needNet: false,
    colorBody: '#c96548',
    colorBack: '#6b2517',
    comment: 'ボトム（底）付近でステイさせるとガツンと食ってくる根魚。底取りができている証拠！',
  },
  saba: {
    id: 'saba',
    name: 'マサバ',
    rank: 'BLUE RUNNER',
    isAji: false,
    sizeRange: [24, 36],
    weightFactor: 0.011,
    points: 1200,
    depthPref: [0.2, 0.65],
    fightPower: 1.75,
    mouthFragility: 0.65,
    needNet: true,
    colorBody: '#b8d4e8',
    colorBack: '#1b3f6b',
    comment: '中層を猛スピードで横走りする青物ゲスト！ドラグが一気に出るスリル満点のファイト！',
  },
  kamasu: {
    id: 'kamasu',
    name: 'カマス',
    rank: 'GUEST',
    isAji: false,
    sizeRange: [22, 34],
    weightFactor: 0.0055,
    points: 900,
    depthPref: [0.15, 0.5],
    fightPower: 0.9,
    mouthFragility: 0.7,
    needNet: false,
    colorBody: '#d8e4ec',
    colorBack: '#536878',
    comment: '鋭い歯を持つワーム切り裂き魔。マズメ時の早いアクションに好反応！',
  },
  fugu: {
    id: 'fugu',
    name: 'クサフグ',
    rank: 'TROUBLE',
    isAji: false,
    sizeRange: [10, 16],
    weightFactor: 0.022,
    points: 150,
    depthPref: [0.5, 0.95],
    fightPower: 0.4,
    mouthFragility: 0.3,
    needNet: false,
    colorBody: '#e8e4c8',
    colorBack: '#6d704c',
    comment: 'アジンガーの天敵フグ！ワームのテールを噛みちぎっていく厄介者だが、憎めない顔。',
  },
  seabass: {
    id: 'seabass',
    name: 'シーバス（フッコ）',
    rank: 'BIG GUEST!',
    isAji: false,
    sizeRange: [38, 62],
    weightFactor: 0.009,
    points: 3500,
    depthPref: [0.15, 0.6],
    fightPower: 2.3,
    mouthFragility: 0.5,
    needNet: true,
    colorBody: '#d0dce4',
    colorBack: '#354954',
    comment: '常夜灯の明暗に潜んでいた大物ゲスト！ライトラインで獲れたら自慢できる一尾！',
  },
};

export const QUESTS = [
  {
    id: 'q_first_aji',
    title: '最初の一尾',
    desc: 'マアジを1匹キャッチする',
    target: 1,
    reward: 1200,
    type: 'catch_aji',
  },
  {
    id: 'q_nuke_bite',
    title: 'アジングの醍醐味「抜けアタリ」',
    desc: 'フッと軽くなる「抜けアタリ」をアワセてキャッチする',
    target: 1,
    reward: 2500,
    type: 'catch_nuke',
  },
  {
    id: 'q_lamp_edge',
    title: '常夜灯の明暗マスター',
    desc: '常夜灯の明暗境界付近でアジを3匹キャッチする',
    target: 3,
    reward: 3500,
    type: 'catch_lamp',
  },
  {
    id: 'q_range_repeat',
    title: 'レンジの再現性',
    desc: 'カウントダウンで狙った層からアジを合計5匹キャッチする',
    target: 5,
    reward: 5000,
    type: 'catch_aji',
  },
  {
    id: 'q_shaku',
    title: '憧れの尺アジ',
    desc: '30cm以上の尺アジをタモ入れしてキャッチする',
    target: 1,
    reward: 15000,
    type: 'catch_shaku',
  },
  {
    id: 'q_shaku_master',
    title: '尺アジハンター',
    desc: '30cm以上の尺アジを合計5匹キャッチする',
    target: 5,
    reward: 45000,
    type: 'catch_shaku',
  },
  {
    id: 'q_giga',
    title: '伝説のギガアジハンター',
    desc: '40cm以上のギガアジをキャッチする',
    target: 1,
    reward: 35000,
    type: 'catch_giga',
  },
  {
    id: 'q_tera',
    title: '奇跡のテラアジ制覇',
    desc: '50cm以上の幻のテラアジをキャッチする',
    target: 1,
    reward: 120000,
    type: 'catch_tera',
  },
];

export function getTideState(date = new Date()) {
  // 現実時刻から疑似的な潮汐サイクル（約6.2時間周期）を計算
  const hours = date.getHours() + date.getMinutes() / 60;
  const phase = ((hours % 12.4) / 12.4) * Math.PI * 2;
  const speed = Math.abs(Math.sin(phase)); // 0=潮止まり, 1=激流
  const rising = Math.cos(phase) >= 0;
  const level = Math.round(((Math.sin(phase - Math.PI / 2) + 1) / 2) * 10);
  const tideTypes = ['大潮', '中潮', '小潮', '長潮', '若潮'];
  const tideType = tideTypes[date.getDate() % tideTypes.length];

  let label = '';
  if (speed < 0.22) {
    label = rising ? '干潮・潮止まり' : '満潮・潮止まり';
  } else {
    const bu = Math.max(1, Math.min(9, rising ? level : 10 - level));
    label = `${rising ? '上げ' : '下げ'}${bu}分`;
  }

  return {
    tideType,
    label,
    speed: Math.max(0.18, speed), // ゲーム性のため最低限の潮は残す
    direction: rising ? 1 : -1, // 1=右へ, -1=左へ
    activityBonus: 0.85 + speed * 0.45,
  };
}
