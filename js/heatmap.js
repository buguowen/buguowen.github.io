(function () {
  'use strict';

  var root = document.getElementById('sl-heatmap');
  if (!root) return;

  var dataUrl = root.getAttribute('data-heatmap-url') || '/heatmap.json';
  var defaultYear = Number(root.getAttribute('data-default-year')) || new Date().getFullYear();

  var gridEl = root.querySelector('[data-hm-grid]');
  var monthsEl = root.querySelector('[data-hm-months]');
  var summaryEl = root.querySelector('[data-hm-summary]');
  var yearSelect = root.querySelector('[data-hm-year]');
  var tabs = Array.prototype.slice.call(root.querySelectorAll('.sl-hm-tab'));
  var tooltipEl = root.querySelector('[data-hm-tooltip]');
  var detailEl = root.querySelector('[data-hm-detail]');
  var detailTitleEl = root.querySelector('[data-hm-detail-title]');
  var detailListEl = root.querySelector('[data-hm-detail-list]');
  var detailCloseBtn = root.querySelector('[data-hm-detail-close]');

  var KIND_META = {
    study: { label: '学习', badgeClass: 'sl-kind-badge--study' },
    thought: { label: '感想', badgeClass: 'sl-kind-badge--thought' },
    log: { label: '日常', badgeClass: 'sl-kind-badge--log' }
  };

  var state = {
    mode: 'all',
    year: defaultYear,
    selectedYmd: null,
    payload: { defaultYear: defaultYear, years: [defaultYear], days: {} }
  };

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function isLeapYear(y) {
    return (y % 4 === 0 && y % 100 !== 0) || (y % 400 === 0);
  }

  function daysInMonth(y, mIndex) {
    var lens = [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return lens[mIndex];
  }

  function getCountForMode(entry, mode) {
    if (!entry) return 0;
    if (mode === 'study') return entry.study || 0;
    if (mode === 'thought') return entry.thought || 0;
    if (mode === 'log') return entry.log || 0;
    return entry.all || 0;
  }

  function countToLevel(count) {
    if (count <= 0) return 0;
    if (count === 1) return 1;
    if (count === 2) return 2;
    if (count === 3) return 3;
    return 4;
  }

  function formatBreakdown(entry) {
    if (!entry || !entry.all) return '无记录';
    var parts = [];
    if (entry.study) parts.push('学习 ' + entry.study);
    if (entry.log) parts.push('日常 ' + entry.log);
    if (entry.thought) parts.push('感想 ' + entry.thought);
    return entry.all + ' 篇' + (parts.length ? '（' + parts.join('，') + '）' : '');
  }

  function formatMdLabel(ymd) {
    var parts = ymd.split('-');
    if (parts.length !== 3) return ymd;
    return Number(parts[1]) + '月' + Number(parts[2]) + '日';
  }

  function getCellStridePx() {
    var stage = root.querySelector('.sl-hm-stage');
    if (!stage || !window.getComputedStyle) return 17;
    var cs = window.getComputedStyle(stage);
    var cell = parseFloat(cs.getPropertyValue('--hm-cell')) || 14;
    var gap = parseFloat(cs.getPropertyValue('--hm-gap')) || 3;
    return cell + gap;
  }

  function buildYearCells(year) {
    var jan1 = new Date(year, 0, 1);
    var leadingEmpty = (jan1.getDay() + 6) % 7; // Monday = 0 .. Sunday = 6
    var cells = [];
    var monthStarts = [];

    for (var i = 0; i < leadingEmpty; i++) {
      cells.push({ outside: true });
    }

    for (var m = 0; m < 12; m++) {
      var dim = daysInMonth(year, m);
      for (var d = 1; d <= dim; d++) {
        var idx = cells.length;
        if (d === 1) {
          monthStarts.push({ month: m + 1, col: Math.floor(idx / 7) });
        }
        cells.push({
          outside: false,
          ymd: year + '-' + pad2(m + 1) + '-' + pad2(d)
        });
      }
    }

    while (cells.length % 7 !== 0) {
      cells.push({ outside: true });
    }

    return {
      cells: cells,
      totalCols: cells.length / 7,
      monthStarts: monthStarts
    };
  }

  function positionTooltip(clientX, clientY) {
    if (tooltipEl.hidden) return;
    var pad = 12;
    var rect = tooltipEl.getBoundingClientRect();
    var left = clientX + 14;
    var top = clientY - rect.height - 12;

    if (left + rect.width + pad > window.innerWidth) {
      left = Math.max(pad, window.innerWidth - rect.width - pad);
    }
    if (top < pad) {
      top = clientY + 18;
    }
    tooltipEl.style.left = left + 'px';
    tooltipEl.style.top = top + 'px';
  }

  function showTooltip(cellBtn, evt) {
    var ymd = cellBtn.getAttribute('data-ymd');
    if (!ymd) return;
    var entry = state.payload.days[ymd] || null;
    var md = formatMdLabel(ymd);
    tooltipEl.textContent = md + ' · ' + formatBreakdown(entry);
    tooltipEl.hidden = false;

    if (evt && typeof evt.clientX === 'number') {
      positionTooltip(evt.clientX, evt.clientY);
    } else {
      var rect = cellBtn.getBoundingClientRect();
      positionTooltip(rect.left + rect.width / 2, rect.top);
    }
  }

  function hideTooltip() {
    tooltipEl.hidden = true;
  }

  function renderDetail(ymd) {
    if (!ymd) {
      detailEl.hidden = true;
      return;
    }

    var entry = state.payload.days[ymd] || null;
    var items = entry && Array.isArray(entry.items) ? entry.items : [];
    var filtered = state.mode === 'all'
      ? items
      : items.filter(function (it) { return it.kind === state.mode; });

    detailTitleEl.textContent = ymd + '（' + formatMdLabel(ymd) + '）· ' + formatBreakdown(entry);
    detailListEl.innerHTML = '';

    if (!filtered.length) {
      var emptyLi = document.createElement('li');
      var p = document.createElement('p');
      p.className = 'sl-hm-detail-empty';
      p.textContent = items.length
        ? '当前筛选类型下无记录，切换到「全部 ALL」可查看当天其余记录。'
        : '当天无记录。';
      emptyLi.appendChild(p);
      detailListEl.appendChild(emptyLi);
    } else {
      filtered.forEach(function (item) {
        var li = document.createElement('li');
        li.className = 'sl-hm-detail-item';
        var a = document.createElement('a');
        a.href = item.url;

        var meta = KIND_META[item.kind] || KIND_META.study;
        var badge = document.createElement('span');
        badge.className = 'sl-kind-badge ' + meta.badgeClass;
        badge.textContent = meta.label + (item.logNumber ? ' #' + item.logNumber : '');

        var titleSpan = document.createElement('span');
        titleSpan.textContent = item.title || ymd;

        a.appendChild(badge);
        a.appendChild(titleSpan);
        li.appendChild(a);
        detailListEl.appendChild(li);
      });
    }

    detailEl.hidden = false;
  }

  function updateSummary() {
    var prefix = state.year + '-';
    var daysMap = state.payload.days || {};
    var activeDays = 0;
    var totalPosts = 0;

    Object.keys(daysMap).forEach(function (ymd) {
      if (ymd.indexOf(prefix) !== 0) return;
      var c = getCountForMode(daysMap[ymd], state.mode);
      if (c > 0) {
        activeDays += 1;
        totalPosts += c;
      }
    });

    summaryEl.textContent = '· ' + state.year + ' · 已记录 ' + activeDays + ' 天 · 共 ' + totalPosts + ' 篇';
  }

  function renderGrid() {
    root.setAttribute('data-hm-mode', state.mode);
    var layout = buildYearCells(state.year);
    var stride = getCellStridePx();
    var daysMap = state.payload.days || {};

    // Render month labels aligned strictly to week columns
    monthsEl.innerHTML = '';
    monthsEl.style.width = (layout.totalCols * stride) + 'px';
    var lastPlacedLeft = -999;
    layout.monthStarts.forEach(function (ms) {
      var left = ms.col * stride;
      if (left - lastPlacedLeft < 24) {
        left = lastPlacedLeft + 24;
      }
      var label = document.createElement('span');
      label.className = 'sl-hm-month-label';
      label.style.left = left + 'px';
      label.textContent = ms.month + '月';
      monthsEl.appendChild(label);
      lastPlacedLeft = left;
    });

    // Render day cells
    var frag = document.createDocumentFragment();
    layout.cells.forEach(function (cell) {
      if (cell.outside) {
        var spacer = document.createElement('span');
        spacer.className = 'sl-hm-cell is-outside';
        spacer.setAttribute('aria-hidden', 'true');
        frag.appendChild(spacer);
        return;
      }

      var entry = daysMap[cell.ymd] || null;
      var count = getCountForMode(entry, state.mode);
      var level = countToLevel(count);

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sl-hm-cell';
      if (state.selectedYmd === cell.ymd) {
        btn.className += ' is-selected';
      }
      btn.setAttribute('data-ymd', cell.ymd);
      btn.setAttribute('data-level', String(level));
      btn.setAttribute('aria-label', formatMdLabel(cell.ymd) + ' · ' + formatBreakdown(entry));
      frag.appendChild(btn);
    });

    gridEl.innerHTML = '';
    gridEl.appendChild(frag);

    updateSummary();
    if (state.selectedYmd && state.selectedYmd.indexOf(state.year + '-') === 0) {
      renderDetail(state.selectedYmd);
    } else if (state.selectedYmd) {
      state.selectedYmd = null;
      renderDetail(null);
    }
  }

  function populateYearSelect() {
    var years = Array.isArray(state.payload.years) && state.payload.years.length
      ? state.payload.years
      : [state.year];
    if (years.length <= 1) {
      yearSelect.hidden = true;
      return;
    }
    yearSelect.innerHTML = '';
    years.forEach(function (y) {
      var opt = document.createElement('option');
      opt.value = String(y);
      opt.textContent = y + ' 年';
      if (Number(y) === state.year) opt.selected = true;
      yearSelect.appendChild(opt);
    });
    yearSelect.hidden = false;
  }

  // Event delegation on grid
  gridEl.addEventListener('mouseover', function (e) {
    var btn = e.target.closest('button.sl-hm-cell');
    if (btn) showTooltip(btn, e);
  });

  gridEl.addEventListener('mousemove', function (e) {
    if (!tooltipEl.hidden) positionTooltip(e.clientX, e.clientY);
  });

  gridEl.addEventListener('mouseout', function (e) {
    if (!e.relatedTarget || !gridEl.contains(e.relatedTarget)) {
      hideTooltip();
    }
  });

  gridEl.addEventListener('focusin', function (e) {
    var btn = e.target.closest('button.sl-hm-cell');
    if (btn) showTooltip(btn, null);
  });

  gridEl.addEventListener('focusout', function () {
    hideTooltip();
  });

  gridEl.addEventListener('click', function (e) {
    var btn = e.target.closest('button.sl-hm-cell');
    if (!btn) return;
    var ymd = btn.getAttribute('data-ymd');
    var prev = gridEl.querySelector('.sl-hm-cell.is-selected');
    if (prev) prev.classList.remove('is-selected');

    if (state.selectedYmd === ymd) {
      state.selectedYmd = null;
      renderDetail(null);
    } else {
      state.selectedYmd = ymd;
      btn.classList.add('is-selected');
      renderDetail(ymd);
    }
  });

  if (detailCloseBtn) {
    detailCloseBtn.addEventListener('click', function () {
      var prev = gridEl.querySelector('.sl-hm-cell.is-selected');
      if (prev) prev.classList.remove('is-selected');
      state.selectedYmd = null;
      renderDetail(null);
    });
  }

  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      var mode = tab.getAttribute('data-mode') || 'all';
      if (mode === state.mode) return;
      state.mode = mode;
      tabs.forEach(function (t) {
        var active = t === tab;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      renderGrid();
    });
  });

  if (yearSelect) {
    yearSelect.addEventListener('change', function () {
      state.year = Number(yearSelect.value) || defaultYear;
      state.selectedYmd = null;
      renderGrid();
    });
  }

  // Initial render with empty state, then hydrate with /heatmap.json
  renderGrid();

  fetch(dataUrl)
    .then(function (res) {
      if (!res.ok) throw new Error('Failed to load heatmap.json');
      return res.json();
    })
    .then(function (json) {
      if (json && typeof json === 'object') {
        state.payload = json;
        if (json.defaultYear) state.year = Number(json.defaultYear);
        populateYearSelect();
        renderGrid();
      }
    })
    .catch(function () {
      // Keep rendered empty grid gracefully if offline/file protocol
    });
})();
