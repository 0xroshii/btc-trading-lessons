/*
 * Bitcoin Trading Lessons - read-only renderer.
 *
 * Security rules for this file (enforced by tests/test_static_security.py):
 *   - DOM is built only with createElement / textContent / setAttribute.
 *   - No HTML-string sinks, no dynamic code evaluation, no inline styles.
 *   - No client storage of any kind, no cookies. The theme choice lives only
 *     in memory (document.documentElement.dataset.theme) for this page view.
 *   - Only same-origin requests (data/lessons.json). External links are
 *     limited to @astronomer_zero on X and always open with
 *     rel="noopener noreferrer".
 *   - No performance statistics are shipped or rendered: this is an
 *     educational archive, and no figure tables or number formatting exist here.
 */
'use strict';

(function () {
  var X_PROFILE = 'https://x.com/astronomer_zero';
  var X_STATUS_PREFIX = X_PROFILE + '/status/';
  var STATUS_ID_RE = /^[0-9]+$/;
  var UTC_RE = /^([0-9]{4}-[0-9]{2}-[0-9]{2})T([0-9]{2}:[0-9]{2}):[0-9]{2}Z$/;
  var BLOCKED_ATTR_RE = /^(on|style$|srcdoc$)/i;

  var state = {
    total: 0,
    activeModule: 'all',
    query: '',
    cards: [],
    sections: [],
    navButtons: []
  };

  // ------------------------------------------------------------------ helpers

  function el(tag, opts, children) {
    var node = document.createElement(tag);
    var o = opts || {};
    if (o.className) {
      node.className = o.className;
    }
    if (o.text !== undefined && o.text !== null) {
      node.textContent = String(o.text);
    }
    if (o.attrs) {
      Object.keys(o.attrs).forEach(function (name) {
        if (BLOCKED_ATTR_RE.test(name)) {
          throw new Error('blocked attribute: ' + name);
        }
        node.setAttribute(name, String(o.attrs[name]));
      });
    }
    (children || []).forEach(function (child) {
      if (child) {
        node.appendChild(child);
      }
    });
    return node;
  }

  function clear(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function byId(id) {
    return document.getElementById(id);
  }

  function pad2(n) {
    var s = String(n);
    return s.length < 2 ? '0' + s : s;
  }

  function utcLabel(iso) {
    var m = UTC_RE.exec(String(iso || ''));
    if (!m) {
      return 'unknown date';
    }
    return m[1] + ' ' + m[2] + ' UTC';
  }

  function utcDateOnly(iso) {
    var m = UTC_RE.exec(String(iso || ''));
    return m ? m[1] + ' UTC' : 'unknown date';
  }

  function timeEl(iso, label) {
    var attrs = {};
    if (UTC_RE.test(String(iso || ''))) {
      attrs.datetime = iso;
    }
    return el('time', { text: label, attrs: attrs });
  }

  function safeStatusUrl(url) {
    var s = String(url || '');
    if (s.indexOf(X_STATUS_PREFIX) !== 0) {
      return null;
    }
    return STATUS_ID_RE.test(s.slice(X_STATUS_PREFIX.length)) ? s : null;
  }

  function externalLink(href, children, extraClass) {
    return el('a', {
      className: extraClass || '',
      attrs: { href: href, target: '_blank', rel: 'noopener noreferrer' }
    }, children);
  }

  function getJSON(path) {
    return fetch(path, { credentials: 'same-origin', cache: 'no-store', redirect: 'error' })
      .then(function (res) {
        if (!res.ok) {
          throw new Error(path + ' returned HTTP ' + res.status);
        }
        return res.json();
      });
  }

  // -------------------------------------------------------------------- theme
  // In-memory only: toggles document.documentElement.dataset.theme. With no
  // explicit choice the stylesheet follows prefers-color-scheme (dark default).

  var lightQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;

  function effectiveTheme() {
    var chosen = document.documentElement.dataset.theme;
    if (chosen === 'light' || chosen === 'dark') {
      return chosen;
    }
    return lightQuery && lightQuery.matches ? 'light' : 'dark';
  }

  function syncThemeToggle() {
    var btn = byId('theme-toggle');
    var label = byId('theme-toggle-label');
    var next = effectiveTheme() === 'dark' ? 'light' : 'dark';
    btn.setAttribute('aria-label', 'Switch to ' + next + ' theme');
    btn.setAttribute('data-current', effectiveTheme());
    label.textContent = next === 'light' ? 'Light' : 'Dark';
  }

  function wireTheme() {
    var btn = byId('theme-toggle');
    if (!btn) {
      return;
    }
    btn.addEventListener('click', function () {
      document.documentElement.dataset.theme = effectiveTheme() === 'dark' ? 'light' : 'dark';
      syncThemeToggle();
    });
    if (lightQuery && lightQuery.addEventListener) {
      lightQuery.addEventListener('change', syncThemeToggle);
    }
    syncThemeToggle();
  }

  // ------------------------------------------------------------------ lessons

  function block(className, heading, text) {
    return el('div', { className: 'lesson-block ' + className }, [
      el('h4', { className: 'block-label', text: heading }),
      el('p', { text: text })
    ]);
  }

  function renderSources(lesson) {
    var list = el('ol', { className: 'source-list' });
    (lesson.sources || []).forEach(function (src) {
      var href = safeStatusUrl(src.url);
      if (!href) {
        return;
      }
      list.appendChild(el('li', null, [
        externalLink(href, [
          el('span', { className: 'source-kind', text: 'X post' }),
          timeEl(src.published_utc, utcLabel(src.published_utc))
        ], 'source-link')
      ]));
    });
    return list;
  }

  function renderLesson(lesson, doc) {
    var attribution = doc.attribution || {};
    var profileOk = attribution.profile_url === X_PROFILE;
    var handle = el('span', { className: 'handle', text: attribution.handle || '@astronomer_zero' });
    var index = pad2(lesson.module_order) + '.' + pad2(lesson.position);

    var pointList = el('ul', { className: 'points' });
    (lesson.points || []).forEach(function (p) {
      pointList.appendChild(el('li', { text: p }));
    });

    var card = el('article', {
      className: 'lesson-card data-card',
      attrs: {
        id: 'lesson-' + lesson.id,
        'data-module': lesson.module_id,
        'data-lesson': lesson.id,
        'aria-labelledby': 'lesson-title-' + lesson.id
      }
    }, [
      el('header', { className: 'card-head' }, [
        el('span', { className: 'lesson-index', attrs: { 'aria-label': 'Lesson ' + index }, text: index }),
        el('span', { className: 'tag tag-topic', text: lesson.topic }),
        el('span', { className: 'tag tag-module', text: lesson.module_title })
      ]),
      el('h3', { className: 'lesson-title', attrs: { id: 'lesson-title-' + lesson.id }, text: lesson.title }),
      el('p', { className: 'framing-label', text: doc.framing_label }),
      el('p', { className: 'lesson-summary', text: lesson.summary }),
      el('div', { className: 'lesson-block points-block' }, [
        el('h4', { className: 'block-label', text: 'Key points' }),
        pointList
      ]),
      el('div', { className: 'block-grid' }, [
        block('context-block', 'Historical context', lesson.context),
        block('caveat-block', 'Caveat', lesson.caveat)
      ]),
      block('reflection-block', 'Reflection prompt', lesson.reflection),
      el('footer', { className: 'card-footer' }, [
        el('div', { className: 'card-meta' }, [
          el('p', { className: 'attribution' }, [
            el('span', { text: 'Framing by ' }),
            profileOk ? externalLink(X_PROFILE, [handle], 'handle-link') : handle
          ]),
          el('p', { className: 'revised' }, [
            el('span', { text: 'Revised ' }),
            timeEl(lesson.summary_revised_utc, utcLabel(lesson.summary_revised_utc))
          ])
        ]),
        el('h4', { className: 'block-label sources-heading', text: 'Source posts on X' }),
        renderSources(lesson)
      ])
    ]);

    var haystack = [
      lesson.title, lesson.topic, lesson.module_title, lesson.summary,
      (lesson.points || []).join(' '), lesson.context, lesson.caveat, lesson.reflection
    ].join(' ').toLowerCase();

    state.cards.push({ node: card, module: lesson.module_id, haystack: haystack });
    return card;
  }

  function renderLessons(doc) {
    var container = byId('lessons');
    var status = byId('lessons-status');
    if (status) {
      status.remove();
    }
    var byModule = {};
    (doc.lessons || []).forEach(function (lesson) {
      (byModule[lesson.module_id] = byModule[lesson.module_id] || []).push(lesson);
    });

    (doc.modules || []).forEach(function (mod) {
      var lessons = byModule[mod.id] || [];
      var list = el('div', { className: 'card-list' });
      lessons.forEach(function (lesson) {
        list.appendChild(renderLesson(lesson, doc));
      });
      var section = el('section', {
        className: 'module-section',
        attrs: { id: 'module-' + mod.id, 'data-module': mod.id, 'aria-labelledby': 'module-title-' + mod.id }
      }, [
        el('header', { className: 'section-head module-header' }, [
          el('p', { className: 'eyebrow module-kicker' }, [
            el('span', { className: 'num', text: 'Module ' + pad2(mod.order) }),
            el('span', { className: 'sep', attrs: { 'aria-hidden': 'true' }, text: '/' }),
            el('span', { className: 'num', text: pad2(lessons.length) + ' lessons' })
          ]),
          el('h2', { className: 'module-title', attrs: { id: 'module-title-' + mod.id }, text: mod.title }),
          el('p', { className: 'module-description', text: mod.description })
        ]),
        list
      ]);
      state.sections.push({ node: section, module: mod.id });
      container.appendChild(section);
    });

    container.appendChild(el('p', {
      className: 'status-message empty-state',
      attrs: { id: 'empty-state', hidden: '' },
      text: 'No lessons match this search. Try fewer or different words.'
    }));
  }

  // --------------------------------------------------------------- navigation

  function renderNav(doc) {
    var nav = byId('module-nav');
    clear(nav);
    var items = [{ id: 'all', index: '', label: 'All modules', count: (doc.lessons || []).length }];
    (doc.modules || []).forEach(function (mod) {
      items.push({ id: mod.id, index: pad2(mod.order), label: mod.title, count: mod.lesson_count });
    });
    items.forEach(function (item) {
      var btn = el('button', {
        className: 'module-button',
        attrs: {
          type: 'button',
          'data-module': item.id,
          'aria-pressed': item.id === state.activeModule ? 'true' : 'false'
        }
      }, [
        item.index ? el('span', { className: 'module-button-index', text: item.index }) : null,
        el('span', { className: 'module-button-label', text: item.label }),
        el('span', { className: 'module-button-count', text: String(item.count) })
      ]);
      btn.addEventListener('click', function () {
        state.activeModule = item.id;
        applyFilters();
        var lessons = byId('lessons');
        var bar = byId('filterbar');
        if (lessons && bar && lessons.getBoundingClientRect().top < bar.getBoundingClientRect().bottom) {
          lessons.scrollIntoView({ block: 'start' });
        }
      });
      state.navButtons.push(btn);
      nav.appendChild(btn);
    });
  }

  function applyFilters() {
    var terms = state.query.toLowerCase().split(/\s+/).filter(Boolean);
    var shown = 0;
    var visibleByModule = {};
    state.cards.forEach(function (card) {
      var moduleOk = state.activeModule === 'all' || card.module === state.activeModule;
      var queryOk = terms.every(function (t) { return card.haystack.indexOf(t) !== -1; });
      var visible = moduleOk && queryOk;
      card.node.hidden = !visible;
      if (visible) {
        shown += 1;
        visibleByModule[card.module] = true;
      }
    });
    state.sections.forEach(function (s) {
      s.node.hidden = !visibleByModule[s.module];
    });
    state.navButtons.forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-module') === state.activeModule ? 'true' : 'false');
    });
    var empty = byId('empty-state');
    if (empty) {
      empty.hidden = shown !== 0;
    }
    byId('result-count').textContent = 'Showing ' + shown + ' of ' + state.total + ' lessons';
  }

  function isTypingTarget(node) {
    if (!node) {
      return false;
    }
    var tag = (node.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || node.isContentEditable;
  }

  function wireSearch() {
    var input = byId('search');
    input.disabled = false;
    input.addEventListener('input', function () {
      state.query = input.value.trim();
      applyFilters();
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        input.value = '';
        state.query = '';
        applyFilters();
        input.blur();
      }
    });
    document.addEventListener('keydown', function (e) {
      var cmdK = (e.metaKey || e.ctrlKey) && !e.altKey && (e.key === 'k' || e.key === 'K');
      var slash = e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !isTypingTarget(e.target);
      if (cmdK || slash) {
        e.preventDefault();
        input.focus();
        input.select();
      }
    });
  }

  function renderMeta(doc) {
    var lessons = doc.lessons || [];
    var unique = {};
    lessons.forEach(function (lesson) {
      (lesson.sources || []).forEach(function (src) {
        unique[src.id] = true;
      });
    });
    byId('kpi-modules').textContent = String((doc.modules || []).length);
    byId('kpi-lessons').textContent = String(lessons.length);
    byId('kpi-sources').textContent = String(Object.keys(unique).length);
    byId('data-meta').textContent = 'Framings by ' + ((doc.attribution || {}).handle || '@astronomer_zero') +
      ' · summaries revised through ' + utcDateOnly(doc.data_as_of_utc);
  }

  function showError(id, message) {
    var node = byId(id);
    if (node) {
      node.textContent = message;
      node.classList.add('is-error');
    }
  }

  // --------------------------------------------------------------------- boot

  function boot() {
    wireTheme();
    getJSON('data/lessons.json').then(function (doc) {
      state.total = (doc.lessons || []).length;
      renderMeta(doc);
      renderNav(doc);
      renderLessons(doc);
      wireSearch();
      applyFilters();
      if (doc.lesson_count !== state.total) {
        showError('result-count', 'Lesson data looks incomplete; please re-run the export.');
      }
    }).catch(function () {
      showError('lessons-status', 'Could not load the lessons.');
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
