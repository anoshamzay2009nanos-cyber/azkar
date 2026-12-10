(function () {
  var app = document.getElementById('app');
  var au = document.getElementById('au');
  var IDX = window.AZKAR_INDEX;

  /* fallback: an older cached index.html loads the single data.js bundle */
  if (!IDX && window.AZKAR) {
    var A = window.AZKAR;
    IDX = { categories: A.categories, meta: A.meta };
    window.AZKAR_CHUNKS = {};
    A.categories.forEach(function (c) {
      window.AZKAR_CHUNKS[c.k] = A.chapters.filter(function (ch) { return c.chapters.indexOf(ch.n) > -1; });
    });
  }

  if (!IDX) {
    fail('تعذر تحميل الموقع', 'تحقق من الاتصال ثم أعد المحاولة.');
    return;
  }

  var D = { categories: IDX.categories, meta: IDX.meta };
  var cats = {};
  D.categories.forEach(function (c) { cats[c.k] = c; });

  var chapters = {};        // chapter number -> chapter (filled as chunks arrive)
  var items = {};           // category key -> flat item list
  var loading = {};         // category key -> Promise
  var CHUNKS = window.AZKAR_CHUNKS || (window.AZKAR_CHUNKS = {});

  var theme = 'light';
  try { theme = localStorage.getItem('azkar-theme') || 'light'; } catch (e) {}
  document.documentElement.setAttribute('data-theme', theme);

  var counts = {};
  var queue = [], qi = 0, cur = null, playing = false;
  var fontAsked = false;

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function ar(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }); }
  function parse() {
    var h = location.hash.slice(1) || '/';
    var p = h.split('?');
    return { path: p[0] || '/', q: new URLSearchParams(p[1] || '') };
  }

  /* ---------- loading states ---------- */
  function placeholder(text, hint, retry) {
    return '<div id="boot" role="status" aria-live="polite"><div class="spin"></div><div>' + esc(text) + '</div>' +
      (hint ? '<div class="hint">' + esc(hint) + '</div>' : '') +
      (retry ? '<button id="retry">إعادة المحاولة</button>' : '') + '</div>';
  }
  function fail(text, hint) {
    app.innerHTML = placeholder(text, hint, true);
    var b = document.getElementById('retry');
    if (b) b.onclick = function () { location.reload(); };
  }

  /* ---------- data chunks ---------- */
  function adopt(key, list) {
    list.forEach(function (ch) {
      chapters[ch.n] = ch;
    });
    items[key] = [];
    cats[key].chapters.forEach(function (n) {
      var ch = chapters[n];
      if (ch) ch.items.forEach(function (it) { items[key].push(it); });
    });
  }
  function loadChunk(key) {
    if (items[key]) return Promise.resolve();
    if (loading[key]) return loading[key];
    loading[key] = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'data-c-' + key + '.js';
      s.async = true;
      s.onload = function () {
        if (CHUNKS[key]) { adopt(key, CHUNKS[key]); resolve(); }
        else { delete loading[key]; reject(new Error('empty chunk')); }
      };
      s.onerror = function () { delete loading[key]; reject(new Error('chunk failed')); };
      document.head.appendChild(s);
    });
    return loading[key];
  }
  function loadAll() {
    var jobs = D.categories.map(function (c) { return loadChunk(c.k); });
    return Promise.all(jobs);
  }
  function allReady() {
    return D.categories.every(function (c) { return !!items[c.k]; });
  }

  /* ---------- theme ---------- */
  function setTheme(t) {
    theme = t;
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('azkar-theme', t); } catch (e) {}
    var b = document.getElementById('theme');
    if (b) b.textContent = t === 'dark' ? 'نهاري' : 'ليلي';
    var meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#0F1211' : '#FAF8F3');
  }
  function bindTheme() {
    var b = document.getElementById('theme');
    if (b) b.onclick = function () { setTheme(theme === 'dark' ? 'light' : 'dark'); };
  }

  /* ---------- font: swapped in after the text is already readable ---------- */
  function askFont() {
    if (fontAsked) return;
    fontAsked = true;
    setTimeout(function () {
      document.documentElement.className += ' font-amiri';
    }, 1200);
  }

  function header() {
    return '<header class="top"><div class="brand">أذكار</div>' +
      '<button class="pill" id="theme">' + (theme === 'dark' ? 'نهاري' : 'ليلي') + '</button></header>';
  }

  /* ---------- views ---------- */
  function home() {
    var m = D.categories[0];
    var rows = D.categories.slice(1).map(function (c) {
      return '<a class="row" data-k="' + c.k + '" href="#/k/' + c.k + '"><div><div class="t">' + esc(c.t) + '</div>' +
        '<div class="c">' + ar(c.count) + ' ذكر' + (c.acount ? ' · ' + ar(c.acount) + ' بصوت' : '') + '</div></div>' +
        '<div class="ch">‹</div></a>';
    }).join('');
    app.innerHTML = '<div class="wrap">' + header() +
      '<div class="sub">اختر القسم الذي تريده</div>' +
      '<a class="hero" data-k="' + m.k + '" href="#/k/' + m.k + '"><div><div class="t">' + esc(m.t) + '</div>' +
      '<div class="c">' + ar(m.count) + ' ذكر · ' + ar(m.acount) + ' بصوت</div></div><div class="go">ابدأ</div></a>' +
      '<div class="list">' + rows + '</div>' +
      '<a class="row searchrow" href="#/search"><div class="t">ابحث في الأذكار</div><div class="ch">‹</div></a>' +
      '<a class="creditslink" href="#/credits">المصادر والتراخيص</a></div>';
    bindTheme();
    askFont();
  }

  function dhikr(key, i) {
    var c = cats[key];
    if (!c) return home();
    if (!items[key]) {
      app.innerHTML = placeholder('جاري التحميل…', esc(c.t));
      loadChunk(key).then(render, function () { fail('تعذر تحميل القسم', 'الاتصال ضعيف. أعد المحاولة.'); });
      return;
    }
    var list = items[key];
    if (i < 0) i = 0;
    if (i > list.length - 1) i = list.length - 1;
    var it = list[i];
    var n = counts[it.id] || 0;
    var rep = it.repeat || 1;
    var done = n >= rep;
    var pct = Math.round(((i + 1) / list.length) * 100);
    var listen = it.audio ? '<button class="listen" id="listen">استمع</button>' : '';
    app.innerHTML = '<div class="dh">' +
      '<header class="top"><button class="back" id="back">‹ رجوع</button>' +
      '<div class="hgroup"><div class="cat">' + esc(c.t) + '</div>' + listen + '</div></header>' +
      '<div class="prog"><i style="width:' + pct + '%"></i></div>' +
      '<div class="pos">' + ar(i + 1) + ' من ' + ar(list.length) + '</div>' +
      '<main><div class="txt">' + esc(it.text) + '</div></main>' +
      '<div class="bar">' +
      '<button class="nav" id="prev"' + (i === 0 ? ' disabled' : '') + '>›</button>' +
      '<button class="bigbtn' + (done ? ' done' : '') + '" id="count">' +
      (done ? 'تم ✓' : 'عدّ<em>' + ar(n) + ' من ' + ar(rep) + '</em>') + '</button>' +
      '<button class="nav" id="next"' + (i === list.length - 1 ? ' disabled' : '') + '>‹</button>' +
      '</div></div>';
    bindTheme();
    document.getElementById('back').onclick = function () { location.hash = '#/'; };
    document.getElementById('prev').onclick = function () { if (i > 0) location.hash = '#/k/' + key + '?i=' + (i - 1); };
    document.getElementById('next').onclick = function () { if (i < list.length - 1) location.hash = '#/k/' + key + '?i=' + (i + 1); };
    document.getElementById('count').onclick = function () {
      var cur2 = counts[it.id] || 0;
      if (cur2 >= rep) { counts[it.id] = 0; } else { counts[it.id] = cur2 + 1; }
      dhikr(key, i);
    };
    var lb = document.getElementById('listen');
    if (lb) {
      lb.onclick = function () {
        if (cur === it.id && playing) { stopAudio(); return; }
        play(it);
      };
      if (cur === it.id && playing) lb.textContent = 'إيقاف';
    }
    askFont();
  }

  function search(q) {
    q = (q || '').trim();
    if (!allReady()) {
      app.innerHTML = placeholder('جاري تحميل البحث…', 'يُحمَّل البحث كاملًا مرة واحدة.');
      loadAll().then(render, function () { fail('تعذر تحميل البحث', 'الاتصال ضعيف. أعد المحاولة.'); });
      return;
    }
    var hits = [];
    if (q.length > 1) {
      var needle = q.replace(/[\u064B-\u0652\u0670\u06D6-\u06ED]/g, '');
      D.categories.forEach(function (c) {
        (items[c.k] || []).forEach(function (it) {
          var t = it.text.replace(/[\u064B-\u0652\u0670\u06D6-\u06ED]/g, '');
          if (t.indexOf(needle) > -1) hits.push({ it: it, c: c });
        });
      });
    }
    var body = hits.slice(0, 60).map(function (h) {
      var idx = items[h.c.k].findIndex(function (x) { return x.id === h.it.id; });
      return '<a class="hit" href="#/k/' + h.c.k + '?i=' + idx + '"><div class="t">' + esc(h.it.text) + '</div>' +
        '<div class="m">' + esc(h.c.t) + '</div></a>';
    }).join('');
    if (q.length > 1 && !hits.length) body = '<div class="empty">لا توجد نتيجة</div>';
    app.innerHTML = '<div class="wrap">' + header() +
      '<div class="sub">ابحث في الأذكار</div>' +
      '<div class="searchbox"><input id="q" type="search" placeholder="اكتب كلمة" value="' + esc(q) + '"></div>' +
      '<div id="hits">' + body + '</div></div>';
    bindTheme();
    var inp = document.getElementById('q');
    var t;
    inp.oninput = function () {
      clearTimeout(t);
      t = setTimeout(function () { location.hash = '#/search?q=' + encodeURIComponent(inp.value); }, 260);
    };
    askFont();
  }

  function credits() {
    app.innerHTML = '<div class="wrap">' + header() +
      '<div class="doc">' +
      '<h2>المصادر والتراخيص</h2>' +
      '<p class="muted">هذا الموقع مجاني، بلا إعلانات ولا تتبّع، وليس فيه أي تحقيق ربح.</p>' +
      '<h2>نصوص الأذكار</h2>' +
      '<p>من كتاب «حصن المسلم من أذكار الكتاب والسنة» للشيخ سعيد بن علي بن وهف القحطاني، والعدد الكلي ٢٦٧ ذكرًا في ١٣٢ بابًا.</p>' +
      '<h2>تلاوة الأذكار</h2>' +
      '<div class="lic"><b>محمد جمعة</b> — تسجيلات عبر موقع OpenDua<br>' +
      '<span class="muted">الرخصة تسمح بإعادة نشر التسجيلات واستخدامها في التطبيقات والمواقع، وشرطها الوحيد ذكر المصدر.</span>' +
      '<div class="ltr">Recitation by Muhammad Jumah for OpenDua.</div>' +
      '<div class="ltr">Licensed CC BY 4.0 — https://opendua.org/licence/audio</div></div>' +
      '<h2>تلاوة الآيات القرآنية</h2>' +
      '<div class="lic"><b>الشيخ محمد صديق المنشاوي</b> — تسجيلات آية بآية عبر موقع EveryAyah<br>' +
      '<span class="muted">الرخصة تسمح بالاستخدام غير التجاري مع ذكر المصدر، وهذا الموقع غير تجاري. بيان الرخصة محفوظ في نسخة أرشيفية من صفحة شروط الموقع تعود إلى ٢٠١٥، وقد تحقّقت منه عبر سجل التراخيص في quranor.</span>' +
      '<div class="ltr">Ayah audio: EveryAyah.com</div>' +
      '<div class="ltr">Licensed CC BY-NC 2.5 Canada — https://everyayah.com</div>' +
      '<div class="ltr">Licence registry: https://www.quranor.com/sources/</div></div>' +
      '<h2>الخط</h2>' +
      '<p class="muted">خط أميري، مضمَّن داخل الموقع.</p>' +
      '<div class="ltr">Amiri font — SIL Open Font License 1.1</div>' +
      '<h2>ملاحظة</h2>' +
      '<p class="muted">الصوت يُبَثّ من خوادم المصدر مباشرة ولا يُخزَّن داخل الموقع، فيحتاج الاتصال بالإنترنت للاستماع. بعض الأذكار ليس لها تسجيل متاح، ولا يظهر لها زر استماع.</p>' +
      '<a class="creditslink" href="#/">رجوع</a>' +
      '</div></div>';
    bindTheme();
  }

  /* ---------- audio ---------- */
  function play(it) {
    if (!it.audio) return;
    stopAudio();
    cur = it.id;
    queue = it.audio.f.map(function (f) { return (it.audio.t === 'm' ? D.meta.ea : D.meta.od) + f; });
    qi = 0;
    next();
  }
  function next() {
    if (qi >= queue.length) { playing = false; sync(); return; }
    au.src = queue[qi++];
    var p = au.play();
    if (p && p.then) p.then(function () { playing = true; sync(); }).catch(function () { playing = false; sync(); });
    else { playing = true; sync(); }
  }
  function stopAudio() {
    try { au.pause(); } catch (e) {}
    au.removeAttribute('src');
    au.load();
    playing = false;
    queue = [];
    sync();
  }
  function sync() {
    var lb = document.getElementById('listen');
    if (lb) lb.textContent = (cur && playing) ? 'إيقاف' : 'استمع';
  }
  au.addEventListener('ended', function () {
    if (qi < queue.length) next();
    else { playing = false; sync(); }
  });
  au.addEventListener('error', function () {
    if (queue.length) { playing = false; sync(); }
  });

  /* ---------- router ---------- */
  function render() {
    var r = parse();
    if (r.q.get('theme')) setTheme(r.q.get('theme'));
    var m;
    if (r.path === '/' || r.path === '') return home();
    if ((m = r.path.match(/^\/k\/([a-z]+)$/))) return dhikr(m[1], parseInt(r.q.get('i') || '0', 10));
    if (r.path === '/search') return search(r.q.get('q') || '');
    if (r.path === '/credits') return credits();
    home();
  }

  /* warm the chunk on tap/hover so the next screen is already there */
  function warm(ev) {
    var el = ev.target && ev.target.closest ? ev.target.closest('[data-k]') : null;
    if (el) loadChunk(el.getAttribute('data-k'));
  }
  document.addEventListener('pointerdown', warm, { passive: true });
  document.addEventListener('mouseover', warm, { passive: true });

  window.addEventListener('hashchange', function () { stopAudio(); render(); });
  render();
})();
