/* =====================================================================
   Screenshot untuk dibagikan ke grup WA
   - Tombol kamera di header → MODE SCREENSHOT:
       tiap bagian halaman diberi tombol "✕ Sembunyikan" (klik lagi untuk tampilkan),
       lalu "Lihat hasil" → pratinjau gambar → Bagikan (HP) / Unduh / Salin (PC)
   - Shot.capture(el, opt) → canvas · Shot.preview(canvases, nama) · Shot.deliver(canvases, nama)
   ===================================================================== */
(function () {
  var URLS = ['https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js'], _l = null;
  function need() {
    if (window.html2canvas) return Promise.resolve(true);
    return _l || (_l = new Promise(function (res) {
      var i = 0; (function next() { if (i >= URLS.length) { _l = null; res(false); return; } var s = document.createElement('script'); s.src = URLS[i++]; s.onload = function () { res(!!window.html2canvas); }; s.onerror = next; document.head.appendChild(s); })();
    }));
  }
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function stamp() { return new Date().toLocaleString('id-ID', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  function toast(m, t) { if (window.toast) window.toast(m, t); }
  var MOBILE = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

  /* html2canvas 1.4 belum paham color()/color-mix → ubah ke rgba() di salinan */
  var CPROPS = ['color', 'background-color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'outline-color', 'box-shadow', 'background-image', 'text-decoration-color', 'fill', 'stroke'];
  function rgbaOf(str) {
    return str.replace(/color\(srgb\s+([\d.e-]+)\s+([\d.e-]+)\s+([\d.e-]+)(?:\s*\/\s*([\d.e-]+))?\)/g, function (m, r, g, b, a) {
      var f = function (v) { return Math.round(Math.max(0, Math.min(1, +v)) * 255); };
      return 'rgba(' + f(r) + ',' + f(g) + ',' + f(b) + ',' + (a == null ? 1 : +a) + ')';
    }).replace(/(oklch|oklab|lab|lch|color)\([^)]*\)/g, 'rgba(0,0,0,0)');
  }
  function fixColors(root) {
    var els = [root].concat(Array.prototype.slice.call(root.querySelectorAll('*')));
    els.forEach(function (el) {
      var cs = getComputedStyle(el);
      CPROPS.forEach(function (p) { var v = cs.getPropertyValue(p); if (v && /(color|oklch|oklab|lab|lch)\(/.test(v)) el.style.setProperty(p, rgbaOf(v), 'important'); });
    });
  }
  /* salin elemen ke panggung tersembunyi (lebar tetap, tanpa scroll) + kepala & kaki bermerek, lalu potret */
  async function capture(el, opt) {
    opt = opt || {};
    if (!(await need())) throw new Error('Alat screenshot gagal dimuat. Cek koneksi internet.');
    var W = opt.width || Math.min(Math.max((el && el.scrollWidth) || 0, 420), 960);
    // animasi halaman (muncul pelan / fade) dimatikan di salinan, supaya hasil tidak pudar
    if (!document.getElementById('shotNoAnim')) { var ns = document.createElement('style'); ns.id = 'shotNoAnim'; ns.textContent = '.shot-stage,.shot-stage *{animation:none!important;transition:none!important}.shot-stage .vin>*{opacity:1!important;transform:none!important}'; document.head.appendChild(ns); }
    var st = document.createElement('div'); st.className = 'shot-stage'; st.style.width = W + 'px';
    st.innerHTML = '<div class="shot-hd"><img src="img/logo-white.png" alt=""><div><b>' + esc(opt.title || document.title) + '</b>' + (opt.sub ? '<span>' + esc(opt.sub) + '</span>' : '') + '</div></div>';
    var body = opt.html != null ? (function () { var d = document.createElement('div'); d.innerHTML = opt.html; return d; })() : el.cloneNode(true);
    body.classList.add('shot-body'); body.classList.remove('shot-root', 'vin');
    // isi kolom input ikut tampil (dipasangkan sebelum elemen lain dibuang, supaya urutannya sama)
    if (opt.html == null) {
      var src = el.querySelectorAll('input,select,textarea'), dst = body.querySelectorAll('input,select,textarea');
      Array.prototype.forEach.call(dst, function (d, i) {
        var s = src[i]; if (!s || s.tagName !== d.tagName) return;
        if (d.type === 'checkbox' || d.type === 'radio') { d.checked = s.checked; if (s.checked) d.setAttribute('checked', ''); else d.removeAttribute('checked'); return; }
        if (d.type === 'file' || d.type === 'hidden') return;
        var v = s.tagName === 'SELECT' ? (s.options[s.selectedIndex] || {}).text || '' : s.value;
        if (!v) { d.setAttribute('data-noshot', ''); return; }
        var sp = document.createElement('span'); sp.className = 'shot-val'; sp.textContent = v; d.replaceWith(sp);
      });
    }
    body.querySelectorAll('.mp-bar,.mp-pick,.mp-fl,[data-shot-off],.shot-x,.shot-veil,[data-noshot],.shot-btn,button.ibtn,.dtop,.grab,input[type=file],[data-close],.dclose,.sl-tg').forEach(function (x) { x.remove(); });
    body.querySelectorAll('[hidden]').forEach(function (x) { x.remove(); });
    body.querySelectorAll('.shot-sec').forEach(function (x) { x.classList.remove('shot-sec'); if (x.getAttribute('data-shot-pos')) { x.style.position = ''; x.removeAttribute('data-shot-pos'); } });
    st.appendChild(body);
    var ft = document.createElement('div'); ft.className = 'shot-ft'; ft.innerHTML = '<span>' + esc(opt.who || '') + '</span><span>' + esc(stamp()) + '</span>'; st.appendChild(ft);
    document.body.appendChild(st);
    fixColors(st);
    await new Promise(function (r) { setTimeout(r, 60); });
    try {
      return await window.html2canvas(st, { backgroundColor: '#F1F5F9', scale: 2, useCORS: true, logging: false, windowWidth: W + 40,
        ignoreElements: function (n) { return n.tagName === 'IFRAME' || n.tagName === 'VIDEO'; } });
    } finally { st.remove(); }
  }

  /* ---------------- kirim hasil */
  function blobOf(cv) { return new Promise(function (r) { cv.toBlob(r, 'image/png'); }); }
  function baseName(name) { return String(name || 'Promo-Eigerindo').replace(/[^\w\-]+/g, '_').slice(0, 60) + '_' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-'); }
  async function filesOf(canvases, name) {
    var base = baseName(name), files = [];
    for (var i = 0; i < canvases.length; i++) { var b = await blobOf(canvases[i]); files.push(new File([b], base + (canvases.length > 1 ? '_' + (i + 1) : '') + '.png', { type: 'image/png' })); }
    return files;
  }
  function download(files) { files.forEach(function (f) { var a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }); }
  async function share(files, name) {
    if (!(navigator.canShare && navigator.canShare({ files: files }))) return null;
    try { await navigator.share({ files: files, title: name || 'Promo Eigerindo' }); return 'share'; } catch (e) { return e && e.name === 'AbortError' ? 'batal' : null; }
  }
  async function copy(file) {
    if (!(navigator.clipboard && window.ClipboardItem)) return false;
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]); return true; } catch (e) { return false; }
  }
  async function deliver(canvases, name) {
    canvases = [].concat(canvases);
    var files = await filesOf(canvases, name);
    if (MOBILE) { var s = await share(files, name); if (s) return s; }
    download(files);
    if (files.length === 1 && await copy(files[0])) return 'copy';
    return 'download';
  }
  function done(how, n) {
    toast(how === 'share' ? 'Dibagikan.' : how === 'copy' ? 'Gambar diunduh & disalin. Tinggal Ctrl+V di WhatsApp.' : how === 'batal' ? 'Dibatalkan.' : (n > 1 ? n + ' gambar' : 'Gambar') + ' diunduh. Kirim ke grup WA dari folder Unduhan.', 5000);
  }

  /* ---------------- pratinjau hasil sebelum dikirim */
  function preview(canvases, name, onBack) {
    canvases = [].concat(canvases);
    var old = document.querySelector('.shot-pv'); if (old) old.remove();
    var pv = document.createElement('div'); pv.className = 'shot-pv'; pv.setAttribute('data-noshot', '');
    var n = canvases.length, canShare = MOBILE && !!navigator.canShare;
    pv.innerHTML = '<div class="shot-pvb" role="dialog" aria-label="Pratinjau screenshot"><div class="shot-pvh"><span><b>Pratinjau screenshot</b><small>' + (n > 1 ? n + ' gambar · ' : '') + 'cek dulu sebelum dikirim</small></span><button class="shot-pvx" aria-label="Tutup" data-pv="close">✕</button></div>'
      + '<div class="shot-pvi"></div><div class="shot-pvf">'
      + (onBack ? '<button class="btn" data-pv="back">← Ubah bagian</button>' : '<button class="btn" data-pv="close">Batal</button>')
      + '<span class="sp"></span>'
      + (canShare ? '<button class="btn primary" data-pv="share">Bagikan ke WA</button>' : '')
      + '<button class="btn' + (canShare ? '' : ' primary') + '" data-pv="dl">⬇ Unduh</button>'
      + (!MOBILE && n === 1 ? '<button class="btn" data-pv="copy">Salin gambar</button>' : '')
      + '</div></div>';
    var box = pv.querySelector('.shot-pvi');
    canvases.forEach(function (c, i) { var im = new Image(); im.src = c.toDataURL('image/png'); im.alt = 'Screenshot ' + (i + 1); box.appendChild(im); });
    document.body.appendChild(pv);
    var filesP = filesOf(canvases, name);
    pv.addEventListener('click', async function (e) {
      var b = e.target.closest('[data-pv]'); if (!b && e.target !== pv) return;
      var a = b ? b.dataset.pv : 'close';
      if (a === 'close') { pv.remove(); return; }
      if (a === 'back') { pv.remove(); if (onBack) onBack(); return; }
      var files = await filesP;
      if (a === 'share') { var s = await share(files, name); if (s === 'share') { pv.remove(); done('share'); } else if (!s) { download(files); done('download', files.length); } return; }
      if (a === 'dl') { download(files); done('download', files.length); return; }
      if (a === 'copy') { if (await copy(files[0])) { toast('Gambar disalin. Tinggal Ctrl+V di WhatsApp.', 4000); b.textContent = 'Tersalin ✓'; } else toast('Browser tidak mengizinkan salin gambar. Pakai Unduh.', 5000); }
    });
  }

  /* ================================================= MODE SCREENSHOT */
  var M = null; // { root, bar, mo, t }
  var NOHOST = /^(TABLE|THEAD|TBODY|TFOOT|TR|TD|TH|IMG|SVG|CANVAS|IFRAME|VIDEO|INPUT|TEXTAREA|SELECT|OPTION|HR|BR|SCRIPT|STYLE|LABEL|COL|COLGROUP|svg|path)$/;
  function cardish(el) {
    var cs = getComputedStyle(el);
    var bg = cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent';
    var bd = parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none' && parseFloat(cs.borderBottomWidth) > 0;
    var sh = cs.boxShadow && cs.boxShadow !== 'none';
    return !!(bg || bd || sh || cs.backgroundImage !== 'none');
  }
  function okEl(el) {
    if (NOHOST.test(el.tagName) || el.closest('[data-noshot]') || el.classList.contains('shot-x') || el.classList.contains('shot-veil')) return false;
    if (el.hidden || (!el.offsetParent && getComputedStyle(el).position !== 'fixed')) return false;
    var r = el.getBoundingClientRect(); if ((el.tagName === 'BUTTON' || el.tagName === 'A') && r.height < 56) return false; return r.height >= 30 && r.width >= 60;
  }
  function mark(el) {
    if (el.classList.contains('shot-sec')) return;
    el.classList.add('shot-sec');
    if (getComputedStyle(el).position === 'static') { el.style.position = 'relative'; el.setAttribute('data-shot-pos', '1'); }
    var r = el.getBoundingClientRect(), sm = r.width < 300 || r.height < 80;
    var v = document.createElement('span'); v.className = 'shot-veil'; v.setAttribute('data-noshot', ''); el.appendChild(v);
    var x = document.createElement('button'); x.type = 'button'; x.className = 'shot-x' + (sm ? ' sm' : ''); x.setAttribute('data-noshot', ''); x.title = 'Sembunyikan / tampilkan bagian ini';
    chip(x, el.hasAttribute('data-shot-off'));
    el.appendChild(x);
  }
  function chip(x, off) { x.textContent = x.classList.contains('sm') ? (off ? '↺' : '✕') : (off ? '↺ Tampilkan' : '✕ Sembunyikan'); }
  // cari kartu (bagian ber-latar/berbingkai) di dalam el, menembus pembungkus polos sampai 4 tingkat
  function cardsIn(el, depth, out) {
    Array.prototype.forEach.call(el.children, function (c) {
      if (!okEl(c)) return;
      if (cardish(c)) out.push(c); else if (depth < 4) cardsIn(c, depth + 1, out);
    });
    return out;
  }
  function scan() {
    if (!M) return;
    if (M.mo) M.mo.disconnect();
    // hanya bagian BESAR yang bisa disembunyikan (panel/kartu utama), bukan tiap kotak kecil.
    var RW = M.root.getBoundingClientRect().width || 1;
    var big = function (el, pw) { var r = el.getBoundingClientRect(); return r.height >= 110 && r.width >= Math.max(220, pw * 0.42); };
    var skip = function (el) { return el.matches('.pagehead,.vcredit,.slfoot,.mp-bar,.mp-fl,.mp-pick,.seg,.ph,h1,h2,h3,p,[data-shot-keep]'); };
    var marks = [];
    (function level(box, depth) {
      var top = Array.prototype.filter.call(box.children, okEl);
      while (top.length === 1 && !cardish(top[0]) && top[0].children.length) { var inner = Array.prototype.filter.call(top[0].children, okEl); if (!inner.length) break; top = inner; }
      top.forEach(function (s) {
        if (skip(s)) return;
        var H = s.getBoundingClientRect().height;
        // bagian yang sangat panjang dan berisi beberapa kartu besar → pecah ke kartunya
        var sub = cardsIn(s, 0, []).filter(function (c) { return !skip(c) && big(c, s.getBoundingClientRect().width); });
        if (depth < 2 && H > window.innerHeight * 0.9 && sub.length >= 2) { sub.forEach(function (c) { marks.push(c); }); return; }
        if (depth < 2 && sub.length === 1 && sub[0].getBoundingClientRect().height >= H * 0.6) { level(sub[0], depth + 1); return; }
        if (big(s, depth ? box.getBoundingClientRect().width : RW)) marks.push(s);
      });
    })(M.root, 0);
    // hanya 1 bagian (mis. detail promo) → pecah ke kolom/blok di dalamnya; kalau tidak ada, tanpa tombol sembunyikan
    if (marks.length <= 1) {
      var box = marks[0] || M.root, kids = [];
      for (var d = 0; d < 5 && box; d++) {
        var W0 = box.getBoundingClientRect().width;
        kids = Array.prototype.filter.call(box.children, function (c) { if (!okEl(c) || skip(c)) return false; var r = c.getBoundingClientRect(); return r.height >= 70 && r.width >= W0 * 0.25; });
        if (kids.length >= 2) break;
        box = kids[0]; kids = [];
      }
      marks = kids;
    }
    marks.slice(0, 14).forEach(mark);
    var root = M.root;
    if (M.mo) M.mo.observe(root, { childList: true, subtree: true });
  }
  function target() { var dr = document.querySelector('#ov .drawer'); return dr || document.getElementById('view'); }
  function clean(root) {
    (root || document).querySelectorAll('.shot-x,.shot-veil').forEach(function (x) { x.remove(); });
    (root || document).querySelectorAll('.shot-sec').forEach(function (x) { x.classList.remove('shot-sec'); x.removeAttribute('data-shot-off'); if (x.getAttribute('data-shot-pos')) { x.style.position = ''; x.removeAttribute('data-shot-pos'); } });
  }
  function titles() {
    var dr = document.querySelector('#ov .drawer');
    var tb = document.getElementById('tbTitle'), sm = tb && tb.querySelector('small');
    var t = tb ? Array.prototype.filter.call(tb.childNodes, function (n) { return n !== sm; }).map(function (n) { return n.textContent; }).join('').trim() : document.title;
    var tsub = sm ? sm.textContent.trim() : '';
    var h = dr && (dr.querySelector('h2,h1,.dh b,.xh h3') || {}).textContent;
    return { title: (h || t || 'Promo Eigerindo').trim(), sub: dr ? t : tsub, name: h || t };
  }
  function enter() {
    var root = target(); if (!root) return;
    if (M) { var same = M.root === root; exit(); if (same) return; }
    M = { root: root };
    root.classList.add('shot-root'); document.body.classList.add('shot-mode');
    var bar = document.createElement('div'); bar.className = 'shot-bar'; bar.setAttribute('data-noshot', '');
    bar.innerHTML = '<span class="shot-bt"><b>📷 Mode screenshot</b><small>Semua bagian ikut. Klik ✕ pada bagian yang tidak perlu, lalu Lihat hasil</small></span>'
      + '<span class="shot-bb"><button class="btn" data-sm="all">Tampilkan semua</button><button class="btn primary" data-sm="go">Lihat hasil ›</button><button class="btn" data-sm="exit">✕ Selesai</button></span>';
    document.body.appendChild(bar); M.bar = bar;
    if (window.MutationObserver) M.mo = new MutationObserver(function () { clearTimeout(M.t); M.t = setTimeout(scan, 250); });
    scan();
    need();
    var cam = document.getElementById('tbShot'); if (cam) cam.classList.add('on');
  }
  function exit() {
    if (!M) return;
    if (M.mo) M.mo.disconnect(); clearTimeout(M.t);
    clean(M.root); M.root.classList.remove('shot-root'); document.body.classList.remove('shot-mode');
    if (M.bar) M.bar.remove(); M = null;
    var cam = document.getElementById('tbShot'); if (cam) cam.classList.remove('on');
  }
  async function shoot(btn) {
    if (!M) return;
    var root = M.root, T = titles();
    if (!root.querySelector('.shot-sec:not([data-shot-off])')) { toast('Semua bagian disembunyikan. Tampilkan minimal 1 bagian.'); return; }
    btn.disabled = true; var lab = btn.innerHTML; btn.innerHTML = '<span class="spin"></span> Menyiapkan…';
    try {
      var cv = await capture(root, { title: T.title, sub: T.sub, who: window.Shot.who ? window.Shot.who() : '' });
      preview(cv, T.name, function () {});
    } catch (e) { toast(e.message || 'Screenshot gagal.', 6000); }
    btn.disabled = false; btn.innerHTML = lab;
  }
  // klik di mode screenshot: tombol sembunyikan / bar / kamera
  document.addEventListener('click', function (e) {
    var x = e.target.closest && e.target.closest('.shot-x');
    if (x) {
      e.preventDefault(); e.stopPropagation();
      var sec = x.parentElement, off = !sec.hasAttribute('data-shot-off');
      if (off) sec.setAttribute('data-shot-off', ''); else sec.removeAttribute('data-shot-off');
      chip(x, off);
      return;
    }
    var b = e.target.closest && e.target.closest('[data-sm]');
    if (b) {
      var a = b.dataset.sm;
      if (a === 'exit') exit();
      else if (a === 'all' && M) M.root.querySelectorAll('[data-shot-off]').forEach(function (s) { s.removeAttribute('data-shot-off'); var k = s.querySelector(':scope > .shot-x'); if (k) chip(k, false); });
      else if (a === 'go') shoot(b);
      return;
    }
    var c = e.target.closest && e.target.closest('[data-shot]');
    if (c) { e.preventDefault(); enter(); }
  }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && M && !document.querySelector('.shot-pv')) exit(); });
  // pindah menu / buka-tutup detail → keluar dari mode
  window.addEventListener('hashchange', exit);
  setInterval(function () {
    if (M && (target() !== M.root || !document.body.contains(M.root))) exit();
    // halaman Monitoring materi punya tombol "Screenshot progress" sendiri → kamera di header disembunyikan
    var mon = !!document.querySelector('#view [data-mpmon], #main [data-mpmon]') && !document.querySelector('#ov .drawer');
    document.querySelectorAll('#tbShot').forEach(function (b) { b.style.display = mon ? 'none' : ''; });
  }, 500);

  // detail yang terbuka (drawer) menutupi header → beri tombol kamera sendiri di kepala detail
  function camBtn() {
    var dr = document.querySelector('#ov .drawer'); if (!dr || dr.querySelector('.shot-cam')) return;
    var close = dr.querySelector('.sld-hd [data-close], .dtop [data-close]'); if (!close) return;
    var b = document.createElement('button'); b.type = 'button'; b.setAttribute('data-shot', ''); b.setAttribute('data-noshot', '');
    b.className = (close.className || '') + ' shot-cam'; b.title = 'Screenshot'; b.setAttribute('aria-label', 'Screenshot');
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>' + (close.classList.contains('btn') ? ' Screenshot' : '');
    close.parentNode.insertBefore(b, close);
  }
  if (window.MutationObserver) new MutationObserver(function () { camBtn(); }).observe(document.body, { childList: true });

  window.Shot = { capture: capture, deliver: deliver, preview: preview, done: done, page: enter, exit: exit, need: need, who: null };
})();
