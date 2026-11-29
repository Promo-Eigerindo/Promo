/* =====================================================================
   Screenshot untuk dibagikan ke grup WA
   - Tombol kamera di header: memotret halaman / detail yang sedang terbuka (seluruh isi, bukan hanya layar)
   - Hasil: di HP langsung muncul menu Bagikan (pilih WhatsApp); di PC diunduh sebagai PNG + disalin ke clipboard
   Shot.capture(el, opt) → canvas · Shot.deliver(canvases, nama) · Shot.page()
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

  /* salin elemen ke panggung tersembunyi (lebar tetap, tanpa scroll) + kepala & kaki bermerek, lalu potret */
  async function capture(el, opt) {
    opt = opt || {};
    if (!(await need())) throw new Error('Alat screenshot gagal dimuat. Cek koneksi internet.');
    var W = opt.width || Math.min(Math.max((el && el.scrollWidth) || 0, 420), 960);
    var st = document.createElement('div'); st.className = 'shot-stage'; st.style.width = W + 'px';
    st.innerHTML = '<div class="shot-hd"><img src="img/logo-white.png" alt=""><div><b>' + esc(opt.title || document.title) + '</b>' + (opt.sub ? '<span>' + esc(opt.sub) + '</span>' : '') + '</div></div>';
    var body = opt.html != null ? (function () { var d = document.createElement('div'); d.innerHTML = opt.html; return d; })() : el.cloneNode(true);
    body.classList.add('shot-body');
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
    body.querySelectorAll('[data-noshot],.shot-btn,button.ibtn,.dtop,.grab,input[type=file],[data-close],.dclose,.sl-tg').forEach(function (x) { x.remove(); });
    body.querySelectorAll('[hidden]').forEach(function (x) { x.remove(); });
    st.appendChild(body);
    var ft = document.createElement('div'); ft.className = 'shot-ft'; ft.innerHTML = '<span>' + esc(opt.who || '') + '</span><span>' + esc(stamp()) + '</span>'; st.appendChild(ft);
    document.body.appendChild(st);
    await new Promise(function (r) { setTimeout(r, 60); });
    try {
      return await window.html2canvas(st, { backgroundColor: '#F1F5F9', scale: Math.min(2, Math.max(1.5, window.devicePixelRatio || 1)), useCORS: true, logging: false, windowWidth: W + 40,
        ignoreElements: function (n) { return n.tagName === 'IFRAME' || n.tagName === 'VIDEO'; } });
    } finally { st.remove(); }
  }
  function blobOf(cv) { return new Promise(function (r) { cv.toBlob(r, 'image/png'); }); }
  async function deliver(canvases, name) {
    canvases = [].concat(canvases);
    var base = String(name || 'Promo-Eigerindo').replace(/[^\w\-]+/g, '_').slice(0, 60) + '_' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    var files = [];
    for (var i = 0; i < canvases.length; i++) { var b = await blobOf(canvases[i]); files.push(new File([b], base + (canvases.length > 1 ? '_' + (i + 1) : '') + '.png', { type: 'image/png' })); }
    var mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    if (mobile && navigator.canShare && navigator.canShare({ files: files })) {
      try { await navigator.share({ files: files, title: name || 'Promo Eigerindo' }); return 'share'; } catch (e) { if (e && e.name === 'AbortError') return 'batal'; }
    }
    files.forEach(function (f) { var a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000); });
    if (files.length === 1 && navigator.clipboard && window.ClipboardItem) { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': files[0] })]); return 'copy'; } catch (e) {} }
    return 'download';
  }
  function done(how, n) {
    toast(how === 'share' ? 'Dibagikan.' : how === 'copy' ? 'Gambar diunduh & disalin. Tinggal Ctrl+V di WhatsApp.' : how === 'batal' ? 'Dibatalkan.' : (n > 1 ? n + ' gambar' : 'Gambar') + ' diunduh. Kirim ke grup WA dari folder Unduhan.', 5000);
  }
  /* tombol kamera umum: potret detail yang terbuka, atau isi halaman */
  async function page() {
    var dr = document.querySelector('#ov .drawer'), el = dr || document.getElementById('view');
    if (!el) return;
    var tb = document.getElementById('tbTitle'), sm = tb && tb.querySelector('small');
    var t = tb ? Array.prototype.filter.call(tb.childNodes, function (n) { return n !== sm; }).map(function (n) { return n.textContent; }).join('').trim() : document.title;
    var tsub = sm ? sm.textContent.trim() : '';
    var h = dr && (dr.querySelector('h2,h1,.dh b,.xh h3') || {}).textContent;
    toast('Menyiapkan screenshot…', 8000);
    try {
      var cv = await capture(el, { title: (h || t || 'Promo Eigerindo').trim(), sub: dr ? t : tsub, who: window.Shot.who ? window.Shot.who() : '' });
      done(await window.Shot.deliver(cv, h || t));
    } catch (e) { toast(e.message || 'Screenshot gagal.', 6000); }
  }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-shot]'); if (b) { e.preventDefault(); page(); } });
  window.Shot = { capture: capture, deliver: deliver, done: done, page: page, need: need, who: null };
})();
