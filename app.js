(function () {
  var D = window.AZKAR;
  var app = document.getElementById('app');

  var AR = function (n) {
    return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; });
  };

  /* ---------- storage ---------- */
  function read(key, fallback) {
    try { var v = localStorage.getItem(key); return v === null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
  }
  function getCounts() {
    try { return JSON.parse(read('azkar.counts', '{}')) || {}; } catch (e) { return {}; }
  }
  function setCounts(c) { write('azkar.counts', JSON.stringify(c)); }

  /* ---------- search normalisation ---------- */
  function norm(s) {
    return s
      .replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/[\uFD3E\uFD3F]/g, ' ')
      .replace(/[^\w\u0600-\u06FF ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* ---------- indexes ---------- */
  var chapters = {};
  var items = {};
  var catOfChapter = {};

  D.chapters.forEach(function (ch) {
    chapters[ch.n] = ch;
    ch.items.forEach(function (it) {
      it.chapter = ch;
      it.s = norm(it.text);
      items[it.id] = it;
    });
  });
  D.categories.forEach(function (cat) {
    cat.chapters.forEach(function (n) { catOfChapter[n] = cat; });
  });

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function catByKey(k) {
    for (var i = 0; i < D.categories.length; i++) {
      if (D.categories[i].k === k) { return D.categories[i]; }
    }
    return null;
  }
  function countText(done, total) {
    if (done >= total) { return 'تم ✓'; }
    return AR(done) + ' من ' + AR(total);
  }
  function counterHTML(it) {
    var done = (getCounts()[it.id] || 0) >= it.repeat;
    return '<div class="counter' + (done ? ' done' : '') + '" data-id="' + it.id + '" data-total="' + it.repeat + '">' +
      '<button type="button" class="count-btn">عدّ</button>' +
      '<span class="count-state" aria-live="polite">' + countText(done ? it.repeat : (getCounts()[it.id] || 0), it.repeat) + '</span>' +
      '<button type="button" class="ghost-btn reset-btn">تصفير</button>' +
      '</div>';
  }
  function dhikrCard(it) {
    var badge = it.repeat > 1 ? '<span class="badge">تُقال ' + AR(it.repeat) + ' مرات</span>' : '';
    var tag = '';
    if (it.tag === 'm') { tag = '<span class="tag">صباح</span>'; }
    if (it.tag === 'e') { tag = '<span class="tag">مساء</span>'; }
    if (it.tag === 'b' && it.chapter && it.chapter.n === 27) { tag = '<span class="tag">صباح ومساء</span>'; }
    var ref = it.ref
      ? '<p class="ref"><span class="ref-label">المصدر</span><span class="ref-text" dir="ltr">' + esc(it.ref) + '</span></p>'
      : '<p class="ref"><span class="ref-label">المصدر</span><span class="ref-text">المرجع مش مذكور في النسخة المنشورة من المصدر لهذا الذكر.</span></p>';
    return '<article class="dhikr" id="d' + it.id + '">' +
      '<p class="dhikr-text">' + esc(it.text) + '</p>' +
      '<div class="dhikr-bar">' + badge + tag +
        '<button type="button" class="ghost-btn copy-btn" data-id="' + it.id + '">نسخ</button>' +
      '</div>' +
      counterHTML(it) +
      ref +
      '</article>';
  }

  /* ---------- views ---------- */
  function renderHome() {
    var cats = D.categories.map(function (c) {
      return '<a class="cat" href="#/k/' + c.k + '">' +
        '<span class="cat-title">' + esc(c.t) + '</span>' +
        '<span class="cat-sub">' + esc(c.sub) + '</span>' +
        '<span class="cat-count">' + AR(c.count) + ' ذكر</span>' +
        '</a>';
    }).join('');

    app.innerHTML =
      '<section class="hero">' +
        '<h1>اختار القسم اللي انت فيه</h1>' +
        '<p>' + AR(D.chapterCount) + ' بابًا و' + AR(D.itemCount) + ' ذكرًا من حصن المسلم، بالنص والمرجع وعدد التكرار.</p>' +
      '</section>' +
      '<div class="search-box"><input type="search" id="q" placeholder="ابحث في نص الأذكار" autocomplete="off"></div>' +
      '<div id="results"></div>' +
      '<div class="cats" id="cats">' + cats + '</div>' +
      '<a class="all-link" href="#/all">فهرس الأبواب كلها (' + AR(D.chapterCount) + ' باب)</a>';

    var input = document.getElementById('q');
    var results = document.getElementById('results');
    var catsEl = document.getElementById('cats');
    input.addEventListener('input', function () {
      var q = norm(input.value);
      if (q.length < 2) {
        results.innerHTML = '';
        catsEl.style.display = '';
        return;
      }
      catsEl.style.display = 'none';
      var hits = [];
      var count = 0;
      D.chapters.forEach(function (ch) {
        ch.items.forEach(function (it) {
          if (count < 40 && it.s.indexOf(q) !== -1) {
            count++;
            var cat = catOfChapter[ch.n];
            hits.push('<a class="result" href="#/k/' + cat.k + '/' + it.id + '">' +
              '<span class="result-ch">' + esc(cat.t) + ' · ' + esc(ch.title) + '</span>' +
              '<span class="result-text">' + esc(it.text.slice(0, 130)) + (it.text.length > 130 ? '…' : '') + '</span></a>');
          }
        });
      });
      results.innerHTML = hits.length ? hits.join('') : '<p class="hint">مفيش نتائج للبحث ده.</p>';
    });
  }

  function renderAllChapters() {
    var rows = D.chapters.map(function (ch) {
      var cat = catOfChapter[ch.n];
      return '<a class="result" href="#/c/' + ch.n + '">' +
        '<span class="result-ch">' + esc(cat.t) + '</span>' +
        '<span class="result-text" style="font-family:inherit;font-size:1rem">' + AR(ch.n) + '. ' + esc(ch.title) +
        ' <span style="color:var(--muted);font-size:0.8rem">(' + AR(ch.items.length) + ')</span></span></a>';
    }).join('');
    app.innerHTML =
      '<div class="head"><a class="back" href="#/">→ الأقسام</a><h1>فهرس الأبواب</h1>' +
      '<p class="head-meta">' + AR(D.chapterCount) + ' بابًا بترتيب الكتاب</p></div>' + rows;
  }

  function renderCategory(key, focusId) {
    var cat = catByKey(key);
    if (!cat) { location.hash = '#/'; return; }
    var filter = (key === 'morning') ? state.morning : 'all';
    var body = '';
    cat.chapters.forEach(function (n) {
      var ch = chapters[n];
      var list = ch.items.filter(function (it) {
        if (filter === 'all' || !it.tag) { return true; }
        if (filter === 'm') { return it.tag === 'm' || it.tag === 'b'; }
        if (filter === 'e') { return it.tag === 'e' || it.tag === 'b'; }
        return true;
      });
      if (!list.length) { return; }
      if (cat.chapters.length > 1 && ch.title !== cat.t) {
        body += '<div class="chapter-head"><h2>' + esc(ch.title) + '</h2><span>باب ' + AR(ch.n) + ' · ' + AR(list.length) + ' ذكر</span></div>';
      }
      body += list.map(dhikrCard).join('');
    });

    var filtersHTML = '';
    if (key === 'morning') {
      filtersHTML =
        '<div class="filters" role="group" aria-label="وقت الذكر">' +
          '<button type="button" data-filter="all" aria-pressed="' + (filter === 'all') + '">الكل</button>' +
          '<button type="button" data-filter="m" aria-pressed="' + (filter === 'm') + '">الصباح</button>' +
          '<button type="button" data-filter="e" aria-pressed="' + (filter === 'e') + '">المساء</button>' +
        '</div>' +
        '<p class="filter-note">الكتاب بيقول إن الأذكار دي تُقال في الصباح والمساء. الأذكار اللي في نصها «إذا أصبح» مكتوبة للصباح، واللي فيها «إذا أمسى» للمساء، والباقي بيتقال في الصباح والمساء.</p>';
    }

    app.innerHTML =
      '<div class="head">' +
        '<a class="back" href="#/">→ الأقسام</a>' +
        '<h1>' + esc(cat.t) + '</h1>' +
        '<p class="head-meta">' + AR(cat.count) + ' ذكر · ' + AR(cat.chapters.length) + ' باب</p>' +
      '</div>' + filtersHTML + body;

    if (focusId) {
      var el = document.getElementById('d' + focusId);
      if (el) {
        el.classList.add('focus');
        setTimeout(function () { el.scrollIntoView({ block: 'center' }); }, 60);
      }
    }
  }

  function renderChapter(n) {
    var ch = chapters[n];
    if (!ch) { location.hash = '#/'; return; }
    var cat = catOfChapter[n];
    app.innerHTML =
      '<div class="head">' +
        '<a class="back" href="#/k/' + cat.k + '">→ ' + esc(cat.t) + '</a>' +
        '<h1>' + esc(ch.title) + '</h1>' +
        '<p class="head-meta">باب ' + AR(ch.n) + ' من ' + AR(D.chapterCount) + ' · ' + AR(ch.items.length) + ' ذكر</p>' +
      '</div>' + ch.items.map(dhikrCard).join('');
  }

  /* ---------- interactions ---------- */
  var state = { morning: 'all' };

  app.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.classList) { return; }

    if (t.classList.contains('count-btn')) {
      var box = t.parentNode;
      var id = box.getAttribute('data-id');
      var total = parseInt(box.getAttribute('data-total'), 10) || 1;
      var counts = getCounts();
      var cur = counts[id] || 0;
      if (cur >= total) { return; }
      counts[id] = cur + 1;
      setCounts(counts);
      box.querySelector('.count-state').textContent = countText(counts[id], total);
      if (counts[id] >= total) { box.classList.add('done'); }
      return;
    }

    if (t.classList.contains('reset-btn')) {
      var box2 = t.parentNode;
      var id2 = box2.getAttribute('data-id');
      var total2 = parseInt(box2.getAttribute('data-total'), 10) || 1;
      var counts2 = getCounts();
      delete counts2[id2];
      setCounts(counts2);
      box2.classList.remove('done');
      box2.querySelector('.count-state').textContent = countText(0, total2);
      return;
    }

    if (t.classList.contains('copy-btn')) {
      var item = items[t.getAttribute('data-id')];
      if (!item) { return; }
      var btn = t;
      var label = btn.textContent;
      var done = function () {
        btn.textContent = 'تم النسخ';
        setTimeout(function () { btn.textContent = label; }, 1500);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(item.text).then(done, function () { done(); });
      } else {
        var ta = document.createElement('textarea');
        ta.value = item.text;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (err) {}
        document.body.removeChild(ta);
        done();
      }
      return;
    }

    if (t.hasAttribute && t.hasAttribute('data-filter')) {
      state.morning = t.getAttribute('data-filter');
      var m = location.hash.match(/^#\/k\/morning(?:\/(\d+))?/);
      renderCategory('morning', m && m[1] ? parseInt(m[1], 10) : null);
    }
  });

  /* ---------- settings ---------- */
  function applyFont(v) { document.documentElement.setAttribute('data-font', String(v)); }
  function applyTheme(v) {
    document.documentElement.setAttribute('data-theme', v === 'dark' ? 'dark' : 'light');
    var btn = document.getElementById('theme-btn');
    if (btn) { btn.textContent = v === 'dark' ? 'نهاري' : 'ليلي'; }
  }

  var font = parseInt(read('azkar.font', '2'), 10) || 2;
  var theme = read('azkar.theme', 'light');
  applyFont(font);
  applyTheme(theme);

  document.getElementById('font-inc').addEventListener('click', function () {
    font = Math.min(3, font + 1); write('azkar.font', String(font)); applyFont(font);
  });
  document.getElementById('font-dec').addEventListener('click', function () {
    font = Math.max(1, font - 1); write('azkar.font', String(font)); applyFont(font);
  });
  document.getElementById('theme-btn').addEventListener('click', function () {
    theme = theme === 'dark' ? 'light' : 'dark';
    write('azkar.theme', theme); applyTheme(theme);
  });

  /* ---------- routing ---------- */
  function render() {
    var h = location.hash || '#/';
    var m;
    if ((m = h.match(/^#\/k\/([a-z]+)(?:\/(\d+))?/))) {
      renderCategory(m[1], m[2] ? parseInt(m[2], 10) : null);
    } else if ((m = h.match(/^#\/c\/(\d+)/))) {
      renderChapter(parseInt(m[1], 10));
    } else if (h === '#/all') {
      renderAllChapters();
    } else {
      renderHome();
    }
    if (!m || !m[2]) { window.scrollTo(0, 0); }
  }

  window.addEventListener('hashchange', render);
  render();
})();
