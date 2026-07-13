/**
 * colorEngine.js
 * 「資料用カラー設計アドバイザー」の配色設計ロジック(GPTs版 Instructions / 配色設計ルール を移植)
 * すべてクライアントサイドで完結する純関数群。
 */

/* ===================== 基本カラー変換 ===================== */

function normalizeHex(input) {
  if (!input) return null;
  let s = String(input).trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(s)) {
    s = s.split('').map(c => c + c).join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
  return '#' + s.toUpperCase();
}

function hexToRgb(hex) {
  const h = normalizeHex(hex);
  if (!h) return null;
  const num = parseInt(h.slice(1), 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function rgbToHex({ r, g, b }) {
  const c = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return ('#' + c(r) + c(g) + c(b)).toUpperCase();
}

function srgbToLinear(c) {
  const cs = c / 255;
  return cs <= 0.04045 ? cs / 12.92 : Math.pow((cs + 0.055) / 1.055, 2.4);
}

function relativeLuminance(rgb) {
  const R = srgbToLinear(rgb.r), G = srgbToLinear(rgb.g), B = srgbToLinear(rgb.b);
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

function contrastRatio(hexA, hexB) {
  const La = relativeLuminance(hexToRgb(hexA));
  const Lb = relativeLuminance(hexToRgb(hexB));
  const L1 = Math.max(La, Lb), L2 = Math.min(La, Lb);
  return (L1 + 0.05) / (L2 + 0.05);
}

function rgbToHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h, s, l = (max + min) / 2;
  const d = max - min;
  if (d === 0) { h = 0; s = 0; }
  else {
    s = d / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case r: h = 60 * (((g - b) / d) % 6); break;
      case g: h = 60 * ((b - r) / d + 2); break;
      default: h = 60 * ((r - g) / d + 4);
    }
  }
  if (h < 0) h += 360;
  return { h, s: s * 100, l: l * 100 };
}

function hslToRgb({ h, s, l }) {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(100, s)) / 100;
  l = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  const m = l - c / 2;
  let r1, g1, b1;
  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return { r: (r1 + m) * 255, g: (g1 + m) * 255, b: (b1 + m) * 255 };
}

function hexToHsl(hex) { return rgbToHsl(hexToRgb(hex)); }
function hslToHex(hsl) { return rgbToHex(hslToRgb(hsl)); }

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

/** HSLの一部を絶対値または相対値で調整して新しいHEXを返す */
function adjustHsl(hex, { h, s, l, dh, ds, dl } = {}) {
  const hsl = hexToHsl(hex);
  const nh = h !== undefined ? h : hsl.h + (dh || 0);
  const ns = clamp(s !== undefined ? s : hsl.s + (ds || 0), 0, 100);
  const nl = clamp(l !== undefined ? l : hsl.l + (dl || 0), 0, 100);
  return hslToHex({ h: nh, s: ns, l: nl });
}

/* ===================== コントラスト調整 ===================== */

/**
 * fgHex を bgHex に対して目標コントラスト比まで、色相を保ったまま明度を調整する。
 * 明るい背景なら暗く、暗い背景なら明るくする方向に自動で動く。
 */
function ensureContrast(fgHex, bgHex, target = 4.5, maxIter = 60) {
  let hsl = hexToHsl(fgHex);
  const bgL = relativeLuminance(hexToRgb(bgHex));
  const fgL = relativeLuminance(hexToRgb(fgHex));
  const direction = fgL >= bgL ? 1 : -1; // 1: 明るくする方向が同じ側なら継続, まず現状評価
  let current = fgHex;
  let ratio = contrastRatio(current, bgHex);
  if (ratio >= target) return { hex: current, ratio, changed: false };

  // 背景が明るい(輝度高い)場合は文字色を暗くする。背景が暗い場合は明るくする。
  const darken = bgL > 0.5;
  let iter = 0;
  while (ratio < target && iter < maxIter) {
    hsl.l = clamp(hsl.l + (darken ? -2 : 2), 0, 100);
    current = hslToHex(hsl);
    ratio = contrastRatio(current, bgHex);
    iter++;
    if ((darken && hsl.l <= 0) || (!darken && hsl.l >= 100)) break;
  }
  return { hex: current, ratio, changed: true, reachedLimit: ratio < target };
}

/** 与えられた候補色の中で、bgHex に対し最もコントラストが高いものを選ぶ */
function pickBestText(bgHex, candidates) {
  let best = null;
  candidates.forEach(c => {
    const r = contrastRatio(c, bgHex);
    if (!best || r > best.ratio) best = { hex: c, ratio: r };
  });
  return best;
}

function wcagLabel(ratio) {
  if (ratio >= 4.5) return { label: 'AA適合(本文可)', level: 'pass' };
  if (ratio >= 3) return { label: 'AA大文字のみ', level: 'warn' };
  return { label: 'AA不適合', level: 'fail' };
}

/* ===================== 色名(簡易日本語ネーミング) ===================== */

function colorNameJa(hex) {
  const { h, s, l } = hexToHsl(hex);
  if (s < 8) {
    if (l >= 92) return 'オフホワイト';
    if (l >= 75) return 'ライトグレー';
    if (l >= 40) return 'グレー';
    if (l >= 18) return 'チャコールグレー';
    return 'ブラック';
  }
  const bands = [
    [0, 12, '赤'], [12, 28, 'オレンジ'], [28, 45, '琥珀'], [45, 65, '黄'],
    [65, 90, '黄緑'], [90, 150, '緑'], [150, 175, 'エメラルド'], [175, 200, 'ターコイズ'],
    [200, 225, 'シアン'], [225, 250, '青'], [250, 275, 'インディゴ'], [275, 300, '紫'],
    [300, 325, 'マゼンタ'], [325, 345, 'ピンク'], [345, 360, '赤']
  ];
  let base = '';
  for (const [from, to, name] of bands) { if (h >= from && h < to) { base = name; break; } }
  let tone = '';
  if (l >= 85) tone = 'ペール';
  else if (l >= 68) tone = 'ライト';
  else if (l <= 25) tone = 'ダーク';
  else if (l <= 40) tone = 'ディープ';
  if (s < 30 && l >= 40 && l < 85) tone = 'グレイッシュ' + (tone ? tone : '');
  return (tone ? tone : '') + base;
}

/* ===================== 系統判定 ===================== */

function classify(hex) {
  const hsl = hexToHsl(hex);
  let type;
  if (hsl.s < 15 || hsl.l > 93 || hsl.l < 7) type = 'neutral';
  else if (hsl.l >= 62) type = 'light';
  else if (hsl.l <= 42) type = 'dark';
  else type = 'mid';
  return { ...hsl, type };
}

function determineCase(textHex, bgHex) {
  const bg = classify(bgHex);
  const text = classify(textHex);
  if (bg.type === 'light' || (bg.type === 'mid' && bg.l >= 52)) {
    return { caseType: 'A', anchor: 'background', bg, text };
  }
  if (bg.type === 'dark' || (bg.type === 'mid' && bg.l < 52)) {
    return { caseType: 'B', anchor: 'background', bg, text };
  }
  // bg is neutral
  if (text.s >= 25 && text.type !== 'neutral') {
    return { caseType: 'C', anchor: 'text', bg, text };
  }
  return { caseType: 'D', anchor: 'default', bg, text };
}

/* ===================== 役割色パレット生成 ===================== */

const ROLE_META = [
  ['signatureBg', 'シグネチャー背景', '表紙・扉・強調ページ'],
  ['normalBg', '通常背景', '本文スライド・表・グラフ背景'],
  ['lightBg', '薄背景色', 'カード・囲み・補助背景'],
  ['cardBg', 'カード背景', '情報カード・ボックス'],
  ['body', '本文色', '本文・ラベル'],
  ['heading', '見出し色', '大見出し・章タイトル'],
  ['subText', '補助テキスト色', '注釈・脚注'],
  ['primary', '主役色', '図解主役・グラフ主系列'],
  ['secondary', '比較色', '比較系列・サブ要素'],
  ['tertiary', '補助色', '第3系列・背景的要素'],
  ['accent', '強調色', '重要ラベル・差分・注目点'],
  ['warning', '注意色', '注意・リスク・悪化'],
  ['success', '成功色', '達成・改善・ポジティブ'],
  ['border', '罫線色', '表罫線・カード枠線'],
  ['reverseText', '反転文字色', '濃色背景上の文字'],
];

const AREA_TOLERANCE = {
  signatureBg: '中面積OK(表紙・扉限定)', normalBg: '大面積OK', lightBg: '大面積OK',
  cardBg: '中面積OK', body: '文字専用', heading: '文字専用', subText: '文字専用',
  primary: '小〜中面積', secondary: '小〜中面積', tertiary: '中面積OK',
  accent: '小面積向き', warning: '小面積向き', success: '小面積向き',
  border: '小面積(線)', reverseText: '文字専用(濃色背景)'
};

function buildRolesForCase(info, textHex, bgHex) {
  const { caseType } = info;
  let hue, baseS, roles = {};

  if (caseType === 'A') {
    const bg = info.bg;
    hue = bg.h; baseS = bg.s;
    roles.signatureBg = bgHex;
    roles.normalBg = hslToHex({ h: hue, s: clamp(baseS - 15, 6, 60), l: clamp(bg.l + 7, 90, 97) });
    roles.lightBg = hslToHex({ h: hue, s: clamp(baseS - 8, 8, 60), l: clamp(bg.l + 2, 85, 95) });
    roles.cardBg = hslToHex({ h: hue, s: clamp(baseS * 0.25, 0, 15), l: 98 });
    roles.primary = hslToHex({ h: hue, s: clamp(baseS + 15, 55, 90), l: clamp(bg.l - 48, 26, 40) });
    roles.secondary = hslToHex({ h: hue + 25, s: clamp(baseS, 40, 70), l: 50 });
    roles.tertiary = hslToHex({ h: hue, s: clamp(baseS - 22, 18, 50), l: 80 });
    roles.border = hslToHex({ h: hue, s: clamp(baseS - 25, 5, 30), l: clamp(bg.l - 12, 68, 85) });
  } else if (caseType === 'B') {
    const bg = info.bg;
    hue = bg.h; baseS = bg.s;
    roles.signatureBg = bgHex;
    roles.primary = hslToHex({ h: hue, s: clamp(baseS + 5, 50, 88), l: clamp(bg.l, 28, 42) });
    roles.normalBg = hslToHex({ h: hue, s: clamp(baseS - 30, 5, 20), l: 96 });
    roles.lightBg = hslToHex({ h: hue, s: clamp(baseS - 25, 5, 25), l: 92 });
    roles.cardBg = hslToHex({ h: hue, s: clamp(baseS * 0.15, 0, 12), l: 98 });
    roles.secondary = hslToHex({ h: hue + 25, s: clamp(baseS - 5, 35, 65), l: 50 });
    roles.tertiary = hslToHex({ h: hue, s: clamp(baseS - 30, 15, 45), l: 82 });
    roles.border = hslToHex({ h: hue, s: clamp(baseS - 35, 5, 25), l: 84 });
  } else if (caseType === 'C') {
    const text = info.text;
    hue = text.h; baseS = text.s;
    roles.primary = hslToHex({ h: hue, s: clamp(baseS + 10, 50, 85), l: clamp(text.l, 28, 42) });
    roles.signatureBg = hslToHex({ h: hue, s: clamp(baseS * 0.35, 6, 28), l: 94 });
    roles.normalBg = normalizeHex(bgHex); // 元の背景(ニュートラル)をそのまま活用
    roles.lightBg = hslToHex({ h: hue, s: clamp(baseS * 0.2, 4, 18), l: 95 });
    roles.cardBg = hslToHex({ h: hue, s: clamp(baseS * 0.1, 0, 10), l: 99 });
    roles.secondary = hslToHex({ h: hue + 25, s: clamp(baseS - 5, 35, 65), l: 48 });
    roles.tertiary = hslToHex({ h: hue, s: clamp(baseS - 20, 15, 45), l: 82 });
    roles.border = hslToHex({ h: hue, s: clamp(baseS - 30, 5, 25), l: 82 });
  } else {
    // Case D: 無彩色フォールバック。プロフェッショナルな既定アクセント(藍青)を採用
    hue = 205; baseS = 55;
    roles.primary = hslToHex({ h: hue, s: 55, l: 34 });
    roles.signatureBg = hslToHex({ h: hue, s: 20, l: 92 });
    roles.normalBg = normalizeHex(bgHex) || '#F5F6F7';
    roles.lightBg = hslToHex({ h: hue, s: 10, l: 95 });
    roles.cardBg = '#FFFFFF';
    roles.secondary = hslToHex({ h: hue + 30, s: 40, l: 48 });
    roles.tertiary = hslToHex({ h: hue, s: 15, l: 82 });
    roles.border = hslToHex({ h: hue, s: 10, l: 84 });
  }

  // 本文・見出し・補助テキスト(共通ロジック: 色相は元Textを尊重しつつ通常背景でコントラスト確保)
  const baseTextHex = normalizeHex(textHex);
  const bodyFit = ensureContrast(baseTextHex, roles.normalBg, 4.5);
  roles.body = bodyFit.hex;

  const headingCandidate = adjustHsl(roles.primary, { l: hexToHsl(roles.primary).l - 6 });
  const headingFit = ensureContrast(headingCandidate, roles.normalBg, 4.5);
  roles.heading = headingFit.hex;

  const subTextCandidate = adjustHsl(roles.body, { s: hexToHsl(roles.body).s - 15, l: hexToHsl(roles.body).l + 15 });
  const subTextFit = ensureContrast(subTextCandidate, roles.normalBg, 3.2);
  roles.subText = subTextFit.hex;

  // 強調・注意・成功(主役色相と衝突しない位置へ回避)
  const accentHue = (hue + 150) % 360;
  roles.accent = hslToHex({ h: accentHue, s: 68, l: 46 });

  let warnHue = 6;
  if (Math.abs(((hue - warnHue + 540) % 360) - 180) < 160 && Math.abs(hue - warnHue) < 25) warnHue = 350;
  roles.warning = hslToHex({ h: warnHue, s: 62, l: 47 });

  let successHue = 142;
  if (Math.abs(hue - successHue) < 28) successHue = 168; // 主役が緑系なら成功色をずらす
  roles.success = hslToHex({ h: successHue, s: 42, l: 36 });

  // 反転文字色(白 or 濃色テキストのうち、主役色/シグネチャー背景で最良のもの)
  const reverseBg = (caseType === 'B') ? roles.signatureBg : roles.primary;
  roles.reverseText = pickBestText(reverseBg, ['#FFFFFF', '#111111', roles.normalBg]).hex;

  // 表ヘッダー・交互行・グラフ系
  roles.tableHeader = roles.primary;
  roles.tableAltRow = adjustHsl(roles.normalBg, { l: hexToHsl(roles.normalBg).l - 3 });
  roles.nonEmphasis = hslToHex({ h: hue, s: 10, l: 78 });
  roles.gridLine = hslToHex({ h: hue, s: 8, l: 90 });
  roles.axisLabel = roles.subText;
  roles.chartBg = roles.cardBg;

  return { roles, hue, baseS };
}

function contrastAgainst(hex, bgHex) {
  return Math.round(contrastRatio(hex, bgHex) * 100) / 100;
}

function generatePalette(textHexRaw, bgHexRaw, options = {}) {
  const textHex = normalizeHex(textHexRaw);
  const bgHex = normalizeHex(bgHexRaw);
  if (!textHex || !bgHex) {
    return { error: '文字色または背景色のHEXが正しくありません。#RRGGBB または #RGB 形式で入力してください。' };
  }

  const info = determineCase(textHex, bgHex);
  const { roles, hue } = buildRolesForCase(info, textHex, bgHex);
  const originalRatio = contrastRatio(textHex, bgHex);

  const caseLabelMap = {
    A: '背景が淡い有彩色 → 背景を起点にメインカラー系統を決定',
    B: '背景が濃い有彩色 → 背景を主役／シグネチャーとして起点化',
    C: '背景が無彩色でTextにブランド性 → 文字色を起点にメインカラー系統を決定',
    D: '文字色・背景色ともに無彩色 → 既定のプロフェッショナルアクセント(藍青)を採用'
  };

  const roleRows = ROLE_META.map(([key, name, usage]) => {
    const hex = roles[key];
    const isTextRole = ['body', 'heading', 'subText'].includes(key);
    const isReverse = key === 'reverseText';
    let refBg = roles.normalBg;
    if (isReverse) refBg = (info.caseType === 'B') ? roles.signatureBg : roles.primary;
    const ratio = contrastAgainst(hex, refBg);
    const wcag = wcagLabel(ratio);
    let recommendedText = '-';
    if (!isTextRole && !isReverse) {
      recommendedText = pickBestText(hex, ['#FFFFFF', roles.body, '#111111']).hex;
    }
    return {
      key, name, usage, hex,
      colorName: colorNameJa(hex),
      recommendedText: isTextRole || isReverse ? '(自身が文字色)' : recommendedText,
      contrastRatio: ratio,
      wcag,
      areaTolerance: AREA_TOLERANCE[key]
    };
  });

  // 全面背景適性・危険な場面・活かせる場面
  const bgClass = classify(bgHex);
  let fullBgFit, dangerZone, goodZone;
  if (bgClass.type === 'dark' || (bgClass.s > 45 && bgClass.type !== 'neutral')) {
    fullBgFit = '扉・強調ページ向き。長文本文の全面背景には非推奨';
    dangerZone = '文字量の多い本文ページ、細かい表・注釈の全面背景';
    goodZone = '表紙、扉、強調カード、CTA帯、ブランドタッチポイント';
  } else if (bgClass.type === 'neutral') {
    fullBgFit = '本文全面の背景として問題なく利用可能';
    goodZone = '本文スライド全体、表・グラフの背景、資料全体';
    dangerZone = '特筆すべき制約は少ないが、ブランド感を出す面積は限定的';
  } else {
    fullBgFit = '本文スライドの通常背景としても使用可(彩度・明度を微調整済み)';
    goodZone = '表紙、本文スライド背景、カード、図解の背景面';
    dangerZone = '彩度が高いまま情報量の多い表・グラフの全面背景に使うと視認性が下がる';
  }

  const diagnosis = {
    text: textHex, background: bgHex,
    contrastRatio: Math.round(originalRatio * 100) / 100,
    wcag: wcagLabel(originalRatio),
    caseType: info.caseType,
    caseReason: caseLabelMap[info.caseType],
    mainHue: Math.round(hue),
    primaryPolicy: `主役色はメインカラー系統(色相${Math.round(hue)}°付近)の濃色・高彩度・低明度版として派生しています。`,
    goodZone, dangerZone, fullBgFit
  };

  // グラフ用途ロール
  const graphRoles = [
    ['primary', '主役データ', '主系列', roles.primary],
    ['secondary', '比較データ', '比較系列・前年・平均との差', roles.secondary],
    ['tertiary', '補助データ', '第3系列・参考値', roles.tertiary],
    ['accent', '強調データ', '注目点・差分・異常値', roles.accent],
    ['success', 'ポジティブ', '改善・達成・増加', roles.success],
    ['warning', 'ネガティブ／注意', '悪化・リスク・注意', roles.warning],
    ['nonEmphasis', '非強調データ', '目立たせない系列', roles.nonEmphasis],
    ['gridLine', 'グリッド線', '補助線・軸線', roles.gridLine],
    ['axisLabel', '軸ラベル', '軸・凡例・データラベル', roles.axisLabel],
    ['chartBg', 'グラフ背景', 'グラフエリア背景', roles.chartBg],
  ].map(([key, name, usage, hex]) => ({ key, name, usage, hex, colorName: colorNameJa(hex) }));

  // パーツ別カラー
  const parts = [
    ['スライド背景', roles.normalBg], ['表紙背景', roles.signatureBg], ['セクション背景', roles.lightBg],
    ['大見出し', roles.heading], ['小見出し', roles.primary], ['本文', roles.body], ['注釈', roles.subText],
    ['強調テキスト', roles.accent], ['カード背景', roles.cardBg], ['カード枠線', roles.border],
    ['アイコン', roles.primary], ['ボタン', roles.primary], ['表ヘッダー背景', roles.tableHeader],
    ['表通常行', roles.cardBg], ['表交互行', roles.tableAltRow], ['表罫線', roles.border]
  ].map(([name, hex]) => ({ name, hex, colorName: colorNameJa(hex) }));

  // グラフ別の使い分け
  const chartUsage = ['縦棒グラフ', '横棒グラフ', '折れ線グラフ', '複合グラフ', '100%積み上げ棒', 'ドーナツグラフ', '散布図', 'KPI表']
    .map(name => ({
      name, primary: roles.primary, secondary: roles.secondary, tertiary: roles.tertiary,
      accent: roles.accent, bgline: roles.gridLine
    }));

  // 使用比率(ルール8の中央値を採用)
  const ratios = [
    { label: '背景系', percent: 68, hex: roles.normalBg },
    { label: '本文・見出し系', percent: 15, hex: roles.body },
    { label: '主役色', percent: 10, hex: roles.primary },
    { label: '比較・補助色', percent: 5, hex: roles.secondary },
    { label: '強調色', percent: 2, hex: roles.accent }
  ];

  // NG配色(動的+固定)
  const ng = [];
  if (originalRatio < 4.5) {
    ng.push({
      combo: `元Text ${textHex} × 元Background ${bgHex}`,
      reason: `コントラスト比 ${diagnosis.contrastRatio}:1 で本文用途の基準(4.5:1)未達。長文本文に使うと読みにくい。`,
      alt: '見出し・装飾・表紙などの短文・大きな文字、または面積の小さいラベルに限定する。'
    });
  }
  if (bgClass.s > 45 && bgClass.type !== 'neutral') {
    ng.push({
      combo: `元Background ${bgHex} を本文スライドの全面背景に使用`,
      reason: '彩度が高く、長時間の閲覧で疲労しやすく、情報量の多いページでは可読性が下がる。',
      alt: `通常背景色 ${roles.normalBg} を本文全面に使い、元Backgroundは表紙・扉・強調カードに限定する。`
    });
  }
  ng.push({
    combo: `注意色 ${roles.warning} × 成功色 ${roles.success} のみで良否を表現`,
    reason: '色だけで意味を伝えると、色の識別が難しい人には伝わらない可能性がある。',
    alt: '△/○のアイコン、矢印、ラベル文字など形状・テキストを併用する。'
  });
  ng.push({
    combo: `薄背景色 ${roles.lightBg} 上に補助テキスト色 ${roles.subText}`,
    reason: 'コントラスト比が不足しやすく、注釈が読みにくくなる可能性がある。',
    alt: '注釈は通常背景またはカード背景の上に配置し、コントラストを確認する。'
  });

  const tips = [
    `元配色(${textHex} / ${bgHex})は表紙・扉・強調カードで活かす。`,
    `主役色 ${roles.primary} はメインカラー系統(色相${Math.round(hue)}°)から派生させ、無関係な色相にしない。`,
    `通常スライドは ${roles.normalBg} のような淡い背景で情報量に耐えさせる。`,
    'グラフでは主役・比較・補助・強調の意味を資料全体で固定する。',
    `注意色 ${roles.warning} と強調色 ${roles.accent} は小面積(ラベル・アイコン程度)に限定する。`
  ];

  return {
    textHex, bgHex, info, roles, roleRows, diagnosis, graphRoles, parts, chartUsage, ratios, ng, tips,
    brand: options.brand || 'Colorable Convert'
  };
}

window.ColorEngine = {
  normalizeHex, hexToRgb, rgbToHex, contrastRatio, hexToHsl, hslToHex, adjustHsl,
  ensureContrast, pickBestText, wcagLabel, colorNameJa, determineCase, generatePalette
};
