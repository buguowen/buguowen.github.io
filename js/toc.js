(function () {
  'use strict';

  // 1. Expand / Collapse All controls for /study/ directory tree
  var toggleBtns = document.querySelectorAll('[data-tree-toggle]');
  if (toggleBtns.length) {
    toggleBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var action = btn.getAttribute('data-tree-toggle');
        var scope = document.querySelector('[data-tree-scope]') || document;
        var detailsList = scope.querySelectorAll('details.sl-tree-details');
        detailsList.forEach(function (d) {
          d.open = action === 'open';
        });
      });
    });
  }

  // 2. Post TOC active heading highlight with IntersectionObserver
  var prose = document.querySelector('[data-prose-content]');
  var tocContainers = Array.prototype.slice.call(document.querySelectorAll('[data-toc-container]'));
  if (!prose || !tocContainers.length) return;

  var mobileToc = document.querySelector('[data-mobile-toc]');
  var linksById = new Map();
  var orderedIds = [];

  tocContainers.forEach(function (container) {
    var anchors = container.querySelectorAll('a[href^="#"]');
    anchors.forEach(function (a) {
      var rawHash = a.getAttribute('href').slice(1);
      var decodedId = rawHash;
      try {
        decodedId = decodeURIComponent(rawHash);
      } catch (e) {
        decodedId = rawHash;
      }
      if (!decodedId) return;

      if (!linksById.has(decodedId)) {
        linksById.set(decodedId, []);
        orderedIds.push(decodedId);
      }
      linksById.get(decodedId).push(a);

      a.addEventListener('click', function () {
        if (mobileToc && mobileToc.open && mobileToc.contains(a)) {
          mobileToc.open = false;
        }
      });
    });
  });

  var headings = [];
  orderedIds.forEach(function (id) {
    var el = document.getElementById(id);
    if (el) headings.push(el);
  });

  if (!headings.length) return;

  var activeId = null;

  function setActive(id) {
    if (!id || id === activeId) return;
    activeId = id;
    linksById.forEach(function (anchors, key) {
      var match = key === id;
      anchors.forEach(function (a) {
        a.classList.toggle('is-active', match);
      });
    });
  }

  // Default highlight first heading
  setActive(headings[0].id);

  if ('IntersectionObserver' in window) {
    var visibleSet = new Set();
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          visibleSet.add(entry.target.id);
        } else {
          visibleSet.delete(entry.target.id);
        }
      });

      if (visibleSet.size > 0) {
        for (var i = 0; i < headings.length; i++) {
          if (visibleSet.has(headings[i].id)) {
            setActive(headings[i].id);
            return;
          }
        }
      } else {
        // Fallback: pick the last heading above the top threshold
        var current = headings[0].id;
        for (var j = 0; j < headings.length; j++) {
          var rect = headings[j].getBoundingClientRect();
          if (rect.top <= 120) {
            current = headings[j].id;
          } else {
            break;
          }
        }
        setActive(current);
      }
    }, {
      rootMargin: '-12% 0px -70% 0px',
      threshold: 0
    });

    headings.forEach(function (h) {
      observer.observe(h);
    });
  } else {
    window.addEventListener('scroll', function () {
      var current = headings[0].id;
      for (var i = 0; i < headings.length; i++) {
        if (headings[i].getBoundingClientRect().top <= 120) {
          current = headings[i].id;
        }
      }
      setActive(current);
    }, { passive: true });
  }
})();
