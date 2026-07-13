/**
 * app.js
 * 資料用カラー設計アドバイザー(Colorable Convert) UIロジック
 */
(function () {
  const CE = window.ColorEngine;
  let state = { result: null, aspect: '16:9' };
  const charts = {};

  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));

  /* ===================== サンプル ===================== */
  const SAMPLES = [
    { text: '#320730', bg: '#D0FAD2', label: 'ミント×プラム(GPT既定例)' },
    { text: '#1B263B', bg: '#E9EEF5', label: 'コーポレートブルー' },
    { text: '#FFFFFF', bg: '#0F3D3E', label: 'ディープグリーン(濃色背景)' },
    { text: '#7A2E2E', bg: '#F7F3EC', label: 'テラコッタ×ベージュ' },
  ];

  function renderSampleButtons() {
    const wrap = $('#sample-buttons');
    wrap.innerHTML = SAMPLES.map((s, i) => `
      <button type="button" data-sample-index="${i}" class="w-full flex items-center gap-3 text-left border border-slate-200 rounded-lg px-3 py-2 hover:bg-slate-50 transition">
        <span class="flex gap-1">
          <span class="w-5 h-5 rounded-md border border-slate-200" style="background:${s.text}"></span>
          <span class="w-5 h-5 rounded-md border border-slate-200" style="background:${s.bg}"></span>
        </span>
        <span class="text-xs font-semibold text-slate-600">${s.label}</span>
      </button>
    `).join('');
    wrap.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        const s = SAMPLES[Number(btn.dataset.sampleIndex)];
        setColorInputs(s.text, s.bg);
      });
    });
  }

  function setColorInputs(textHex, bgHex) {
    $('#text-color-hex').value = textHex;
    $('#text-color-picker').value = textHex;
    $('#bg-color-hex').value = bgHex;
    $('#bg-color-picker').value = bgHex;
  }

  /* ===================== 入力同期 ===================== */
  function syncPickerFromText(hexInput, pickerInput) {
    const norm = CE.normalizeHex(hexInput.value);
    if (norm) pickerInput.value = norm;
  }

  function initInputSync() {
    const tHex = $('#text-color-hex'), tPick = $('#text-color-picker');
    const bHex = $('#bg-color-hex'), bPick = $('#bg-color-picker');
    tPick.addEventListener('input', () => { tHex.value = tPick.value.toUpperCase(); });
    bPick.addEventListener('input', () => { bHex.value = bPick.value.toUpperCase(); });
    tHex.addEventListener('input', () => syncPickerFromText(tHex, tPick));
    bHex.addEventListener('input', () => syncPickerFromText(bHex, bPick));

    $$('.aspect-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        $$('.aspect-btn').forEach(b => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        state.aspect = btn.dataset.aspect;
        if (state.result) renderSlides(state.result);
      });
    });
  }

  /* ===================== トースト ===================== */
  let toastTimer;
  function showToast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.remove('opacity-0');
    t.classList.add('opacity-100');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      t.classList.remove('opacity-100');
      t.classList.add('opacity-0');
    }, 1800);
  }

  /* ===================== レンダリング: 診断 ===================== */
  function chip(hex, subtitle) {
    return `<span class="color-chip"><span class="color-swatch" style="background:${hex}"></span><span class="hex-code">${hex}</span>${subtitle ? `<span class="text-slate-400 text-[11px]">${subtitle}</span>` : ''}</span>`;
  }

  function wcagBadge(wcag) {
    const cls = wcag.level === 'pass' ? 'wcag-pass' : wcag.level === 'warn' ? 'wcag-warn' : 'wcag-fail';
    return `<span class="wcag-badge ${cls}">${wcag.label}</span>`;
  }

  function renderConclusion(r) {
    const { diagnosis } = r;
    const text = `入力配色(Text ${diagnosis.text} / Background ${diagnosis.background})はコントラスト比 ${diagnosis.contrastRatio}:1(${diagnosis.wcag.label})です。${diagnosis.caseReason}。${diagnosis.primaryPolicy} ${diagnosis.fullBgFit}`;
    $('#conclusion-text').textContent = text;
  }

  function renderDiagnosis(r) {
    const { diagnosis } = r;
    const grid = $('#diagnosis-grid');
    grid.innerHTML = `
      <div class="diag-box"><div class="diag-label">入力Text</div><div class="diag-value">${chip(diagnosis.text)}</div></div>
      <div class="diag-box"><div class="diag-label">入力Background</div><div class="diag-value">${chip(diagnosis.background)}</div></div>
      <div class="diag-box"><div class="diag-label">コントラスト比</div><div class="diag-value">${diagnosis.contrastRatio}:1 &nbsp;${wcagBadge(diagnosis.wcag)}</div></div>
      <div class="diag-box"><div class="diag-label">メインカラー系統</div><div class="diag-value">色相 ${diagnosis.mainHue}° 系(判定: ケース${diagnosis.caseType})</div></div>
    `;
    const notes = $('#diagnosis-notes');
    notes.innerHTML = `
      <div class="diag-box"><div class="diag-label">判定理由</div><div class="diag-value">${diagnosis.caseReason}</div></div>
      <div class="diag-box"><div class="diag-label">元配色を活かせる場面</div><div class="diag-value">${diagnosis.goodZone}</div></div>
      <div class="diag-box"><div class="diag-label">危険な場面</div><div class="diag-value">${diagnosis.dangerZone}</div></div>
    `;
  }

  /* ===================== 基本カラー設計表 ===================== */
  function renderRoleTable(r) {
    const table = $('#role-table');
    table.innerHTML = `
      <thead><tr>
        <th>役割</th><th>カラー</th><th>色名</th><th>用途</th><th>推奨文字色</th><th>コントラスト目安</th><th>面積耐性</th>
      </tr></thead>
      <tbody>
        ${r.roleRows.map(row => `
          <tr>
            <td class="font-bold text-slate-700 whitespace-nowrap">${row.name}</td>
            <td>${chip(row.hex)}</td>
            <td class="whitespace-nowrap text-slate-500">${row.colorName}</td>
            <td class="text-slate-500">${row.usage}</td>
            <td>${row.recommendedText === '(自身が文字色)' ? '<span class="text-slate-400">-</span>' : chip(row.recommendedText)}</td>
            <td class="whitespace-nowrap">${row.contrastRatio}:1 ${wcagBadge(row.wcag)}</td>
            <td class="whitespace-nowrap text-slate-500">${row.areaTolerance}</td>
          </tr>
        `).join('')}
      </tbody>
    `;
  }

  function renderPartsTable(r) {
    const table = $('#parts-table');
    table.innerHTML = `
      <thead><tr><th>パーツ</th><th>推奨カラー</th><th>色名</th><th>使い方</th></tr></thead>
      <tbody>
        ${r.parts.map(p => `
          <tr>
            <td class="font-semibold text-slate-700 whitespace-nowrap">${p.name}</td>
            <td>${chip(p.hex)}</td>
            <td class="text-slate-500 whitespace-nowrap">${p.colorName}</td>
            <td class="text-slate-500">通常運用時の既定カラーとして使用</td>
          </tr>
        `).join('')}
      </tbody>
    `;
  }

  /* ===================== グラフ変換表 & サンプルグラフ ===================== */
  function renderGraphTable(r) {
    const table = $('#graph-table');
    table.innerHTML = `
      <thead><tr><th>グラフ役割</th><th>推奨カラー</th><th>用途</th></tr></thead>
      <tbody>
        ${r.graphRoles.map(g => `
          <tr>
            <td class="font-semibold text-slate-700 whitespace-nowrap">${g.name}</td>
            <td>${chip(g.hex, g.colorName)}</td>
            <td class="text-slate-500">${g.usage}</td>
          </tr>
        `).join('')}
      </tbody>
    `;
  }

  function destroySampleCharts() {
    Object.values(charts).forEach(c => c && c.destroy && c.destroy());
  }

  function renderSampleCharts(r) {
    destroySampleCharts();
    const wrap = $('#sample-charts');
    wrap.innerHTML = `
      <div class="border border-slate-200 rounded-xl p-4"><p class="text-xs font-bold text-slate-500 mb-2">縦棒グラフ例</p><div style="height:220px"><canvas id="chart-bar"></canvas></div></div>
      <div class="border border-slate-200 rounded-xl p-4"><p class="text-xs font-bold text-slate-500 mb-2">折れ線グラフ例</p><div style="height:220px"><canvas id="chart-line"></canvas></div></div>
      <div class="border border-slate-200 rounded-xl p-4"><p class="text-xs font-bold text-slate-500 mb-2">ドーナツグラフ例</p><div style="height:220px"><canvas id="chart-donut"></canvas></div></div>
    `;
    const roles = r.roles;
    const labels = ['4月', '5月', '6月', '7月', '8月'];

    charts.bar = new Chart($('#chart-bar').getContext('2d'), {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: '主役データ', data: [42, 48, 51, 58, 63], backgroundColor: roles.primary },
          { label: '比較データ', data: [38, 40, 42, 44, 47], backgroundColor: roles.secondary }
        ]
      },
      options: baseChartOptions(roles)
    });

    charts.line = new Chart($('#chart-line').getContext('2d'), {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: '主役データ', data: [12, 19, 22, 28, 35], borderColor: roles.primary, backgroundColor: roles.primary, tension: 0.35, pointRadius: 3 },
          { label: '補助データ', data: [15, 16, 15, 17, 18], borderColor: roles.tertiary, backgroundColor: roles.tertiary, tension: 0.35, pointRadius: 3 }
        ]
      },
      options: baseChartOptions(roles)
    });

    charts.donut = new Chart($('#chart-donut').getContext('2d'), {
      type: 'doughnut',
      data: {
        labels: ['主役', '比較', '補助', '非強調'],
        datasets: [{ data: [40, 25, 20, 15], backgroundColor: [roles.primary, roles.secondary, roles.tertiary, roles.nonEmphasis] }]
      },
      options: { plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } } }
    });
  }

  function baseChartOptions(roles) {
    return {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } },
      scales: {
        x: { grid: { color: roles.gridLine }, ticks: { color: roles.axisLabel, font: { size: 10 } } },
        y: { grid: { color: roles.gridLine }, ticks: { color: roles.axisLabel, font: { size: 10 } } }
      }
    };
  }

  /* ===================== グラフ別の使い分け表 ===================== */
  function renderChartUsageTable(r) {
    const table = $('#chart-usage-table');
    table.innerHTML = `
      <thead><tr><th>グラフ形式</th><th>主役色</th><th>比較色</th><th>補助色</th><th>強調色</th><th>背景・線</th></tr></thead>
      <tbody>
        ${r.chartUsage.map(c => `
          <tr>
            <td class="font-semibold text-slate-700 whitespace-nowrap">${c.name}</td>
            <td>${chip(c.primary)}</td>
            <td>${chip(c.secondary)}</td>
            <td>${chip(c.tertiary)}</td>
            <td>${chip(c.accent)}</td>
            <td>${chip(c.bgline)}</td>
          </tr>
        `).join('')}
      </tbody>
    `;
  }

  /* ===================== 使用比率 ===================== */
  function renderRatio(r) {
    const bar = $('#ratio-bar');
    bar.innerHTML = r.ratios.map(seg => `<div class="ratio-segment" style="width:${seg.percent}%;background:${seg.hex}"></div>`).join('');
    const legend = $('#ratio-legend');
    legend.innerHTML = r.ratios.map(seg => `
      <span class="inline-flex items-center gap-1.5 font-semibold text-slate-600">
        <span class="w-3 h-3 rounded-sm inline-block" style="background:${seg.hex}"></span>${seg.label} ${seg.percent}% <span class="text-slate-400 font-mono">${seg.hex}</span>
      </span>
    `).join('');
  }

  /* ===================== NG配色 ===================== */
  function renderNg(r) {
    $('#ng-list').innerHTML = r.ng.map(n => `
      <div class="ng-item">
        <div class="ng-combo"><i class="fa-solid fa-xmark mr-1"></i>${n.combo}</div>
        <div class="ng-reason">${n.reason}</div>
        <div class="ng-alt"><i class="fa-solid fa-arrow-right-long mr-1"></i>${n.alt}</div>
      </div>
    `).join('');
  }

  function renderTips(r) {
    $('#tips-list').innerHTML = r.tips.map(t => `<li class="tip-card"><i class="fa-solid fa-check text-amber-500 mt-0.5"></i><span>${t}</span></li>`).join('');
  }

  /* ===================== Markdown出力 ===================== */
  function buildMarkdown(r) {
    const d = r.diagnosis;
    let md = `# ${r.brand} 配色設計結果\n\n`;
    md += `## 1. 元配色の診断\n`;
    md += `- 入力Text: ${d.text}\n- 入力Background: ${d.background}\n- コントラスト比: ${d.contrastRatio}:1(${d.wcag.label})\n`;
    md += `- メインカラー系統: 色相${d.mainHue}°系(ケース${d.caseType})\n- 判定理由: ${d.caseReason}\n`;
    md += `- 主役色方針: ${d.primaryPolicy}\n- 活かせる場面: ${d.goodZone}\n- 危険な場面: ${d.dangerZone}\n- 全面背景適性: ${d.fullBgFit}\n\n`;

    md += `## 2. 基本カラー設計表\n\n| 役割 | HEX | 色名 | 用途 | 推奨文字色 | コントラスト目安 | 面積耐性 |\n|---|---|---|---|---|---|---|\n`;
    r.roleRows.forEach(row => {
      md += `| ${row.name} | ${row.hex} | ${row.colorName} | ${row.usage} | ${row.recommendedText === '(自身が文字色)' ? '-' : row.recommendedText} | ${row.contrastRatio}:1(${row.wcag.label}) | ${row.areaTolerance} |\n`;
    });

    md += `\n## 3. パーツ別カラー\n\n| パーツ | HEX | 色名 |\n|---|---|---|\n`;
    r.parts.forEach(p => { md += `| ${p.name} | ${p.hex} | ${p.colorName} |\n`; });

    md += `\n## 4. グラフ変換表\n\n| グラフ役割 | HEX | 用途 |\n|---|---|---|\n`;
    r.graphRoles.forEach(g => { md += `| ${g.name} | ${g.hex} | ${g.usage} |\n`; });

    md += `\n## 5. 使用比率\n\n| 分類 | 比率 | HEX |\n|---|---|---|\n`;
    r.ratios.forEach(seg => { md += `| ${seg.label} | ${seg.percent}% | ${seg.hex} |\n`; });

    md += `\n## 6. NG配色\n\n| NG組み合わせ | 理由 | 代替案 |\n|---|---|---|\n`;
    r.ng.forEach(n => { md += `| ${n.combo} | ${n.reason} | ${n.alt} |\n`; });

    md += `\n## 7. 実務メモ\n\n`;
    r.tips.forEach(t => { md += `- ${t}\n`; });

    return md;
  }

  /* ===================== スライド(画像化) ===================== */
  function slideBase(aspect) {
    return aspect === '4:3' ? 'aspect-4-3' : '';
  }

  function renderSlide1(r) {
    const roles = r.roles;
    const el = $('#slide1-export');
    el.className = 'slide-canvas ' + slideBase(state.aspect);
    const paletteOrder = ['signatureBg', 'normalBg', 'lightBg', 'cardBg', 'body', 'heading', 'primary', 'secondary', 'tertiary', 'accent', 'warning', 'success'];
    const paletteChips = paletteOrder.map(key => {
      const row = r.roleRows.find(x => x.key === key);
      return `<div class="slide-chip">
        <div class="chip-swatch" style="background:${row.hex}"></div>
        <div class="chip-name">${row.name}</div>
        <div class="chip-hex">${row.hex}</div>
        <div class="chip-usage">${row.usage}</div>
      </div>`;
    }).join('');

    el.innerHTML = `
      <div class="slide-title">${escapeHtml(r.brand)} 基本カラー設計表</div>
      <div class="slide-subtitle">文字色と背景色をもとに、資料全体の印象をつくる基本カラーを設計する。</div>

      <div class="slide-section-label">元配色の診断</div>
      <div class="grid" style="grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:20px;">
        <div class="slide-card"><div style="font-size:10px;color:#94a3b8;font-weight:700;">元Text</div><div style="display:flex;align-items:center;gap:6px;margin-top:4px;"><span style="width:16px;height:16px;border-radius:4px;background:${r.textHex};display:inline-block;border:1px solid #e2e8f0;"></span><span style="font-family:'JetBrains Mono';font-size:12px;font-weight:700;">${r.textHex}</span></div></div>
        <div class="slide-card"><div style="font-size:10px;color:#94a3b8;font-weight:700;">元Background</div><div style="display:flex;align-items:center;gap:6px;margin-top:4px;"><span style="width:16px;height:16px;border-radius:4px;background:${r.bgHex};display:inline-block;border:1px solid #e2e8f0;"></span><span style="font-family:'JetBrains Mono';font-size:12px;font-weight:700;">${r.bgHex}</span></div></div>
        <div class="slide-card"><div style="font-size:10px;color:#94a3b8;font-weight:700;">コントラスト比</div><div style="font-size:14px;font-weight:800;margin-top:4px;">${r.diagnosis.contrastRatio}:1</div></div>
        <div class="slide-card"><div style="font-size:10px;color:#94a3b8;font-weight:700;">メイン系統</div><div style="font-size:13px;font-weight:800;margin-top:4px;">色相${r.diagnosis.mainHue}°系</div></div>
      </div>

      <div class="slide-section-label">基本カラーパレット</div>
      <div class="grid" style="grid-template-columns:repeat(6,1fr);gap:10px;margin-bottom:22px;">${paletteChips}</div>

      <div style="display:grid;grid-template-columns:1.1fr 1fr;gap:22px;">
        <div>
          <div class="slide-section-label">メインカラー(淡色/主役色)</div>
          <div style="display:flex;gap:14px;">
            <div style="flex:1;border-radius:16px;padding:18px;background:${roles.normalBg};border:1px solid #e2e8f0;">
              <div style="font-size:11px;font-weight:800;color:${roles.body};">通常背景</div>
              <div style="font-family:'JetBrains Mono';font-size:12px;font-weight:700;color:${roles.body};margin-top:4px;">${roles.normalBg}</div>
              <div style="font-size:9.5px;color:${roles.subText};margin-top:6px;">本文・スライド背景に使用</div>
            </div>
            <div style="flex:1;border-radius:16px;padding:18px;background:${roles.primary};">
              <div style="font-size:11px;font-weight:800;color:${roles.reverseText};">主役色</div>
              <div style="font-family:'JetBrains Mono';font-size:12px;font-weight:700;color:${roles.reverseText};margin-top:4px;">${roles.primary}</div>
              <div style="font-size:9.5px;color:${roles.reverseText};opacity:0.85;margin-top:6px;">図解主役・グラフ主系列</div>
            </div>
          </div>
        </div>
        <div class="slide-card" style="background:${roles.cardBg};">
          <div style="font-size:11px;font-weight:800;color:${roles.heading};margin-bottom:8px;">サンプルスライド: KPIカード</div>
          <div style="display:flex;gap:10px;margin-bottom:10px;">
            <div style="flex:1;background:${roles.lightBg};border-radius:10px;padding:8px;">
              <div style="font-size:9px;color:${roles.subText};">売上成長率</div>
              <div style="font-size:16px;font-weight:900;color:${roles.primary};">+18.4%</div>
            </div>
            <div style="flex:1;background:${roles.lightBg};border-radius:10px;padding:8px;">
              <div style="font-size:9px;color:${roles.subText};">CVR</div>
              <div style="font-size:16px;font-weight:900;color:${roles.success};">3.2%</div>
            </div>
          </div>
          <div style="display:flex;align-items:flex-end;gap:5px;height:46px;">
            ${[30, 48, 40, 62, 55, 70].map(h => `<div style="flex:1;background:${roles.primary};height:${h}%;border-radius:3px 3px 0 0;"></div>`).join('')}
          </div>
          <div style="margin-top:8px;display:inline-block;background:${roles.accent};color:${roles.reverseText};font-size:9px;font-weight:800;padding:3px 8px;border-radius:999px;">要注目ポイント</div>
        </div>
      </div>

      <div class="slide-section-label" style="margin-top:22px;">使用比率</div>
      <div style="display:flex;height:26px;border-radius:999px;overflow:hidden;border:1px solid #e2e8f0;">
        ${r.ratios.map(seg => `<div style="width:${seg.percent}%;background:${seg.hex};"></div>`).join('')}
      </div>
      <div style="display:flex;gap:14px;margin-top:8px;font-size:9.5px;color:#64748b;font-weight:700;">
        ${r.ratios.map(seg => `<span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${seg.hex};margin-right:3px;"></span>${seg.label} ${seg.percent}%</span>`).join('')}
      </div>

      <div class="slide-footer-note">Text: ${r.textHex} / Background: ${r.bgHex} / メインカラー系統: 色相${r.diagnosis.mainHue}°系 &mdash; 資料用カラー設計アドバイザー(Colorable Convert)</div>
    `;
  }

  function renderSlide2(r) {
    const el = $('#slide2-export');
    el.className = 'slide-canvas ' + slideBase(state.aspect);
    const legendChips = r.graphRoles.map(g => `
      <div class="slide-chip">
        <div class="chip-swatch" style="background:${g.hex}"></div>
        <div class="chip-name">${g.name}</div>
        <div class="chip-hex">${g.hex}</div>
      </div>`).join('');

    const rows = r.chartUsage.map(c => `
      <tr>
        <td style="padding:8px 6px;font-size:10.5px;font-weight:700;color:#0f172a;white-space:nowrap;border-bottom:1px solid #eef2f7;">${c.name}</td>
        <td style="padding:8px 6px;border-bottom:1px solid #eef2f7;"><span style="display:inline-flex;align-items:center;gap:4px;"><span style="width:12px;height:12px;border-radius:3px;background:${c.primary};display:inline-block;"></span><span style="font-family:'JetBrains Mono';font-size:9.5px;">${c.primary}</span></span></td>
        <td style="padding:8px 6px;border-bottom:1px solid #eef2f7;"><span style="display:inline-flex;align-items:center;gap:4px;"><span style="width:12px;height:12px;border-radius:3px;background:${c.secondary};display:inline-block;"></span><span style="font-family:'JetBrains Mono';font-size:9.5px;">${c.secondary}</span></span></td>
        <td style="padding:8px 6px;border-bottom:1px solid #eef2f7;"><span style="display:inline-flex;align-items:center;gap:4px;"><span style="width:12px;height:12px;border-radius:3px;background:${c.tertiary};display:inline-block;"></span><span style="font-family:'JetBrains Mono';font-size:9.5px;">${c.tertiary}</span></span></td>
        <td style="padding:8px 6px;border-bottom:1px solid #eef2f7;"><span style="display:inline-flex;align-items:center;gap:4px;"><span style="width:12px;height:12px;border-radius:3px;background:${c.accent};display:inline-block;"></span><span style="font-family:'JetBrains Mono';font-size:9.5px;">${c.accent}</span></span></td>
      </tr>`).join('');

    el.innerHTML = `
      <div class="slide-title">${escapeHtml(r.brand)} グラフ変換表</div>
      <div class="slide-subtitle">主役色・補助色・強調色を、グラフ形式ごとに使い分ける。</div>

      <div class="slide-section-label">使用カラー凡例</div>
      <div class="grid" style="grid-template-columns:repeat(5,1fr);gap:10px;margin-bottom:22px;">${legendChips}</div>

      <div class="slide-section-label">グラフ別変換カタログ</div>
      <table style="width:100%;border-collapse:collapse;margin-bottom:22px;">
        <thead><tr>
          <th style="text-align:left;padding:8px 6px;font-size:10px;color:#64748b;border-bottom:2px solid #e2e8f0;">グラフ形式</th>
          <th style="text-align:left;padding:8px 6px;font-size:10px;color:#64748b;border-bottom:2px solid #e2e8f0;">主役色</th>
          <th style="text-align:left;padding:8px 6px;font-size:10px;color:#64748b;border-bottom:2px solid #e2e8f0;">比較色</th>
          <th style="text-align:left;padding:8px 6px;font-size:10px;color:#64748b;border-bottom:2px solid #e2e8f0;">補助色</th>
          <th style="text-align:left;padding:8px 6px;font-size:10px;color:#64748b;border-bottom:2px solid #e2e8f0;">強調色</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;">
        <div class="slide-card">
          <div style="font-size:11px;font-weight:800;color:#0f172a;margin-bottom:8px;">面積・用途別の強調ルール</div>
          <ul style="font-size:10px;color:#475569;line-height:1.7;padding-left:14px;margin:0;">
            <li>大面積: 背景・グリッド線は淡色・低彩度に限定</li>
            <li>中面積: 主役・比較データの系列に使用</li>
            <li>小面積: 強調色・注意色はラベルや差分表示のみ</li>
            <li>点・線: グリッド線は控えめな補助線として使用</li>
          </ul>
        </div>
        <div class="slide-card">
          <div style="font-size:11px;font-weight:800;color:#0f172a;margin-bottom:8px;">使い分けルール</div>
          <ul style="font-size:10px;color:#475569;line-height:1.7;padding-left:14px;margin:0;">
            <li>主役データは資料全体で同じ色に固定する</li>
            <li>比較データは前年・平均などの対比にのみ使う</li>
            <li>補助データは目立たせず文脈情報として扱う</li>
            <li>注意色は悪化・リスクのみに限定して使う</li>
            <li>凡例の色と意味を全スライドで統一する</li>
          </ul>
        </div>
      </div>

      <div class="slide-footer-note">Text: ${r.textHex} / Background: ${r.bgHex} / メインカラー系統: 色相${r.diagnosis.mainHue}°系 &mdash; 資料用カラー設計アドバイザー(Colorable Convert)</div>
    `;
  }

  function renderSlides(r) {
    renderSlide1(r);
    renderSlide2(r);
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* ===================== 画像ダウンロード ===================== */
  async function downloadSlide(elementId, filename) {
    const target = document.getElementById(elementId);
    showToast('画像を生成しています...');
    try {
      const canvas = await html2canvas(target, { scale: 2, backgroundColor: '#ffffff' });
      const link = document.createElement('a');
      link.download = filename;
      link.href = canvas.toDataURL('image/png');
      link.click();
      showToast('画像をダウンロードしました');
    } catch (e) {
      console.error(e);
      showToast('画像生成に失敗しました');
    }
  }

  /* ===================== メイン実行 ===================== */
  function runGenerate(e) {
    if (e) e.preventDefault();
    const textHex = $('#text-color-hex').value;
    const bgHex = $('#bg-color-hex').value;
    const brand = $('#brand-name').value.trim();

    const result = CE.generatePalette(textHex, bgHex, { brand: brand || undefined });
    const errorEl = $('#hex-error');
    if (result.error) {
      errorEl.textContent = result.error;
      errorEl.classList.remove('hidden');
      return;
    }
    errorEl.classList.add('hidden');
    state.result = result;

    renderConclusion(result);
    renderDiagnosis(result);
    renderRoleTable(result);
    renderPartsTable(result);
    renderGraphTable(result);
    renderSampleCharts(result);
    renderChartUsageTable(result);
    renderRatio(result);
    renderNg(result);
    renderTips(result);
    $('#markdown-output').value = buildMarkdown(result);
    renderSlides(result);

    $('#results-section').classList.remove('hidden');
    $('#empty-state').classList.add('hidden');
    $('#results-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ===================== コピー機能 ===================== */
  function initCopyButtons() {
    $('#copy-markdown-btn').addEventListener('click', () => {
      navigator.clipboard.writeText($('#markdown-output').value).then(() => showToast('Markdownをコピーしました'));
    });
    document.body.addEventListener('click', e => {
      const btn = e.target.closest('[data-copy-target]');
      if (!btn || !state.result) return;
      const lines = state.result.roleRows.map(r => `${r.name}\t${r.hex}`).join('\n');
      navigator.clipboard.writeText(lines).then(() => showToast('役割色のHEX一覧をコピーしました'));
    });
  }

  /* ===================== 初期化 ===================== */
  function init() {
    renderSampleButtons();
    initInputSync();
    initCopyButtons();
    $('#color-form').addEventListener('submit', runGenerate);
    $('#download-slide1-btn').addEventListener('click', () => downloadSlide('slide1-export', 'basic-color-table.png'));
    $('#download-slide2-btn').addEventListener('click', () => downloadSlide('slide2-export', 'graph-conversion-table.png'));
    // 初回はサンプル値で自動生成
    runGenerate();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
