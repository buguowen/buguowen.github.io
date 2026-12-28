(function () {
  'use strict';

  var KIND_META = {
    study: { label: '学习 STUDY', badgeClass: 'sl-kind-badge--study' },
    thought: { label: '感想 THOUGHT', badgeClass: 'sl-kind-badge--thought' },
    log: { label: '日常 LOG', badgeClass: 'sl-kind-badge--log' }
  };

  var indexCache = null;
  var indexPromise = null;

  function loadSearchIndex(url) {
    if (indexCache) return Promise.resolve(indexCache);
    if (indexPromise) return indexPromise;
    indexPromise = fetch(url || '/search.json')
      .then(function (res) {
        if (!res.ok) throw new Error('Failed to fetch search.json');
        return res.json();
      })
      .then(function (data) {
        indexCache = Array.isArray(data) ? data : [];
        return indexCache;
      })
      .catch(function () {
        indexPromise = null;
        return [];
      });
    return indexPromise;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function highlightText(text, terms) {
    var safe = escapeHtml(text || '');
    if (!terms || !terms.length) return safe;
    var pattern = terms.map(escapeRegExp).filter(Boolean).join('|');
    if (!pattern) return safe;
    return safe.replace(new RegExp('(' + pattern + ')', 'gi'), '<mark>$1</mark>');
  }

  function parseTerms(query) {
    return String(query || '')
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
  }

  function matchesTerms(item, terms) {
    if (!terms.length) return true;
    var haystack = [
      item.title || '',
      (item.categories || []).join(' '),
      (item.tags || []).join(' '),
      item.excerpt || '',
      item.date || '',
      item.kind || ''
    ].join(' ').toLowerCase();

    for (var i = 0; i < terms.length; i++) {
      if (haystack.indexOf(terms[i]) === -1) return false;
    }
    return true;
  }

  /* ========================================================================
     1. Global Search Modal (Ctrl/Cmd + K, /, Esc)
     ======================================================================== */
  var modal = document.getElementById('sl-search-modal');
  if (modal) {
    var searchUrl = modal.getAttribute('data-search-url') || '/search.json';
    var inputEl = document.getElementById('sl-search-input');
    var resultsEl = document.getElementById('sl-search-results');
    var countEl = document.getElementById('sl-search-count');
    var selectedIdx = -1;
    var lastHits = [];

    function renderModalResults(query) {
      var terms = parseTerms(query);
      var records = indexCache || [];
      lastHits = terms.length
        ? records.filter(function (item) { return matchesTerms(item, terms); }).slice(0, 30)
        : records.slice(0, 10);

      selectedIdx = lastHits.length ? 0 : -1;
      resultsEl.innerHTML = '';

      if (!lastHits.length) {
        var empty = document.createElement('p');
        empty.className = 'sl-hm-detail-empty';
        empty.style.padding = '12px 4px';
        empty.textContent = terms.length ? '未找到匹配内容，请尝试其他关键词。' : '暂无可检索记录。';
        resultsEl.appendChild(empty);
        countEl.textContent = '0 条结果';
        return;
      }

      var frag = document.createDocumentFragment();
      lastHits.forEach(function (item, idx) {
        var a = document.createElement('a');
        a.className = 'sl-search-hit' + (idx === selectedIdx ? ' is-selected' : '');
        a.href = item.url;
        a.setAttribute('role', 'option');

        var meta = KIND_META[item.kind] || KIND_META.study;
        var badgeText = meta.label + (item.logNumber ? ' #' + item.logNumber : '');
        var catsText = (item.categories || []).length ? ' · ' + item.categories.join(' / ') : '';

        a.innerHTML =
          '<div class="sl-archive-meta" style="margin-bottom:4px;">' +
            '<span class="sl-kind-badge ' + meta.badgeClass + '">' + escapeHtml(badgeText) + '</span>' +
            '<span>' + escapeHtml(item.date) + escapeHtml(catsText) + '</span>' +
          '</div>' +
          '<div class="sl-search-hit-title">' + highlightText(item.title || item.date, terms) + '</div>' +
          (item.excerpt
            ? '<div class="sl-search-hit-excerpt">' + highlightText(item.excerpt.slice(0, 120), terms) + '</div>'
            : '');

        frag.appendChild(a);
      });

      resultsEl.appendChild(frag);
      countEl.textContent = terms.length
        ? '匹配 ' + lastHits.length + ' 条'
        : '最近 ' + lastHits.length + ' 条记录';
    }

    function updateSelection(nextIdx) {
      var nodes = resultsEl.querySelectorAll('.sl-search-hit');
      if (!nodes.length) return;
      if (nextIdx < 0) nextIdx = nodes.length - 1;
      if (nextIdx >= nodes.length) nextIdx = 0;
      selectedIdx = nextIdx;
      nodes.forEach(function (n, idx) {
        var active = idx === selectedIdx;
        n.classList.toggle('is-selected', active);
        if (active) n.scrollIntoView({ block: 'nearest' });
      });
    }

    function openModal() {
      modal.hidden = false;
      document.body.style.overflow = 'hidden';
      inputEl.focus();
      inputEl.select();
      countEl.textContent = '加载索引中…';
      loadSearchIndex(searchUrl).then(function () {
        renderModalResults(inputEl.value);
      });
    }

    function closeModal() {
      modal.hidden = true;
      document.body.style.overflow = '';
    }

    document.querySelectorAll('[data-open-search]').forEach(function (btn) {
      btn.addEventListener('click', openModal);
    });

    document.querySelectorAll('[data-close-search]').forEach(function (btn) {
      btn.addEventListener('click', closeModal);
    });

    modal.addEventListener('click', function (e) {
      if (e.target === modal) closeModal();
    });

    inputEl.addEventListener('input', function () {
      renderModalResults(inputEl.value);
    });

    inputEl.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        updateSelection(selectedIdx + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        updateSelection(selectedIdx - 1);
      } else if (e.key === 'Enter' && selectedIdx >= 0 && lastHits[selectedIdx]) {
        e.preventDefault();
        window.location.href = lastHits[selectedIdx].url;
      }
    });

    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (modal.hidden) openModal();
        else closeModal();
        return;
      }
      if (e.key === 'Escape' && !modal.hidden) {
        e.preventDefault();
        closeModal();
        return;
      }
      if (e.key === '/' && modal.hidden && !e.ctrlKey && !e.metaKey && !e.altKey) {
        var tag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
        var isEditable = tag === 'input' || tag === 'textarea' || tag === 'select' ||
          (document.activeElement && document.activeElement.isContentEditable);
        if (!isEditable) {
          e.preventDefault();
          openModal();
        }
      }
    });
  }

  /* ========================================================================
     2. Unified /archives/ Faceted Filter Workbench
     ======================================================================== */
  var archiveApp = document.getElementById('sl-archive-app');
  if (!archiveApp) return;

  var archiveUrl = archiveApp.getAttribute('data-search-url') || '/search.json';
  var qInput = document.getElementById('sl-archive-q');
  var yearSel = document.getElementById('sl-archive-year');
  var catSel = document.getElementById('sl-archive-cat');
  var resetBtn = document.getElementById('sl-archive-reset');
  var countSpan = document.getElementById('sl-archive-count');
  var activeSpan = document.getElementById('sl-archive-active-filters');
  var listEl = document.getElementById('sl-archive-list');
  var kindBtns = Array.prototype.slice.call(archiveApp.querySelectorAll('[data-filter-kind]'));
  var tagBtns = Array.prototype.slice.call(archiveApp.querySelectorAll('[data-filter-tag]'));

  var filterState = {
    kind: 'all',
    year: '',
    cat: '',
    tag: '',
    q: ''
  };

  function readQueryParams() {
    var params = new URLSearchParams(window.location.search);
    var k = (params.get('kind') || 'all').toLowerCase();
    filterState.kind = (k === 'study' || k === 'thought' || k === 'log') ? k : 'all';
    filterState.year = params.get('year') || '';
    filterState.cat = params.get('cat') || '';
    filterState.tag = params.get('tag') || '';
    filterState.q = params.get('q') || '';
  }

  function syncUrlParams() {
    var params = new URLSearchParams();
    if (filterState.kind && filterState.kind !== 'all') params.set('kind', filterState.kind);
    if (filterState.year) params.set('year', filterState.year);
    if (filterState.cat) params.set('cat', filterState.cat);
    if (filterState.tag) params.set('tag', filterState.tag);
    if (filterState.q.trim()) params.set('q', filterState.q.trim());
    var qs = params.toString();
    var nextUrl = window.location.pathname + (qs ? '?' + qs : '');
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, '', nextUrl);
    }
  }

  function syncControlsFromState() {
    kindBtns.forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-filter-kind') === filterState.kind);
    });
    tagBtns.forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-filter-tag') === filterState.tag);
    });
    if (yearSel) yearSel.value = filterState.year;
    if (catSel) catSel.value = filterState.cat;
    if (qInput) qInput.value = filterState.q;
  }

  function renderArchive(records) {
    var terms = parseTerms(filterState.q);
    var hits = records.filter(function (item) {
      if (filterState.kind !== 'all' && item.kind !== filterState.kind) return false;
      if (filterState.year && item.year !== filterState.year) return false;
      if (filterState.cat && (item.categories || []).indexOf(filterState.cat) === -1) return false;
      if (filterState.tag && (item.tags || []).indexOf(filterState.tag) === -1) return false;
      if (!matchesTerms(item, terms)) return false;
      return true;
    });

    countSpan.textContent = '共找到 ' + hits.length + ' 篇记录';

    var activeDesc = [];
    if (filterState.kind !== 'all') activeDesc.push('类型:' + filterState.kind);
    if (filterState.year) activeDesc.push('年份:' + filterState.year);
    if (filterState.cat) activeDesc.push('分类:' + filterState.cat);
    if (filterState.tag) activeDesc.push('标签:#' + filterState.tag);
    if (filterState.q.trim()) activeDesc.push('关键词:' + filterState.q.trim());
    activeSpan.textContent = activeDesc.length ? activeDesc.join(' · ') : '';

    listEl.innerHTML = '';

    if (!hits.length) {
      var empty = document.createElement('div');
      empty.className = 'sl-empty-card';
      empty.innerHTML = '<h3 class="sl-empty-title">没有符合筛选条件的记录</h3><p class="sl-empty-desc">尝试清空关键词或点击「重置筛选」查看全部内容。</p>';
      listEl.appendChild(empty);
      return;
    }

    var frag = document.createDocumentFragment();
    hits.forEach(function (item) {
      var article = document.createElement('article');
      article.className = 'sl-archive-item';

      var meta = KIND_META[item.kind] || KIND_META.study;
      var badgeText = meta.label + (item.logNumber ? ' #' + item.logNumber : '');
      var catsHtml = (item.categories || []).length
        ? '<span>· ' + escapeHtml(item.categories.join(' / ')) + '</span>'
        : '';

      var tagsHtml = '';
      if (item.tags && item.tags.length) {
        tagsHtml = '<div class="sl-chip-group">' +
          item.tags.map(function (t) {
            return '<button type="button" class="sl-chip" data-inline-tag="' + escapeHtml(t) + '">#' + escapeHtml(t) + '</button>';
          }).join('') +
          '</div>';
      }

      article.innerHTML =
        '<div class="sl-archive-meta">' +
          '<span class="sl-kind-badge ' + meta.badgeClass + '">' + escapeHtml(badgeText) + '</span>' +
          '<span>' + escapeHtml(item.date) + '</span>' +
          catsHtml +
        '</div>' +
        '<a class="sl-archive-title" href="' + escapeHtml(item.url) + '">' + highlightText(item.title || item.date, terms) + '</a>' +
        (item.excerpt
          ? '<p class="sl-card-excerpt">' + highlightText(item.excerpt.slice(0, 150), terms) + '</p>'
          : '') +
        tagsHtml;

      frag.appendChild(article);
    });

    listEl.appendChild(frag);
  }

  function applyFilters() {
    syncControlsFromState();
    syncUrlParams();
    loadSearchIndex(archiveUrl).then(function (records) {
      renderArchive(records);
    });
  }

  kindBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      filterState.kind = btn.getAttribute('data-filter-kind') || 'all';
      applyFilters();
    });
  });

  tagBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var t = btn.getAttribute('data-filter-tag') || '';
      filterState.tag = filterState.tag === t ? '' : t;
      applyFilters();
    });
  });

  if (yearSel) {
    yearSel.addEventListener('change', function () {
      filterState.year = yearSel.value;
      applyFilters();
    });
  }

  if (catSel) {
    catSel.addEventListener('change', function () {
      filterState.cat = catSel.value;
      applyFilters();
    });
  }

  if (qInput) {
    qInput.addEventListener('input', function () {
      filterState.q = qInput.value;
      applyFilters();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', function () {
      filterState.kind = 'all';
      filterState.year = '';
      filterState.cat = '';
      filterState.tag = '';
      filterState.q = '';
      applyFilters();
    });
  }

  listEl.addEventListener('click', function (e) {
    var tagBtn = e.target.closest('[data-inline-tag]');
    if (!tagBtn) return;
    var t = tagBtn.getAttribute('data-inline-tag') || '';
    filterState.tag = filterState.tag === t ? '' : t;
    applyFilters();
  });

  readQueryParams();
  syncControlsFromState();
  loadSearchIndex(archiveUrl).then(function (records) {
    var hasParam = filterState.kind !== 'all' || filterState.year || filterState.cat || filterState.tag || filterState.q;
    if (hasParam) {
      renderArchive(records);
    }
  });
})();
