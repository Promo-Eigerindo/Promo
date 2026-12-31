/* =====================================================================
   Monitoring pemasangan materi promo
   - Toko   : lapor per materi → foto (dikompres otomatis di HP) atau "Tidak pasang" + alasan
   - HO/Admin/toko : rekap % per toko → branch → regional, foto bukti, export Excel
   Dipakai oleh index.html (toko & HO) dan admin.html.  MP.setup({...}) dipanggil oleh halaman.
   Elemen <div data-mpstore>, <div data-mpmon>, <div data-mpban> otomatis diisi saat muncul.
   ===================================================================== */
(function () {
  var C = null;                                   // konfigurasi dari halaman
  var OPEN = {}, FIRST = '', MYST = null, MINE = {}, MINE_AT = {}, REKAP = {}, IMG = {}, BUSY = {}, REASONS = [], PUB = true;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var MONL = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  function fmtM(m) { return m ? MONL[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4) : ''; }
  function fmtD(d) { return d ? (+d.slice(8, 10)) + ' ' + MON[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4) : ''; }
  function fmtT(iso) { if (!iso) return ''; var d = new Date(iso); if (isNaN(d)) return String(iso).slice(0, 10); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + ('0' + d.getHours()).slice(-2) + '.' + ('0' + d.getMinutes()).slice(-2); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function daysTo(d) { if (!d) return null; return Math.round((new Date(d + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 86400000); }
  function pct(x) { return x == null || isNaN(x) ? '–' : Math.round(x * 100) + '%'; }
  function tone(x) { return x == null ? 'n' : x >= 0.9 ? 'g' : x >= 0.7 ? 'a' : 'r'; }
  function svg(n) { return window.svg ? window.svg(n) : ''; }
  // link pendek monitoring: …/#monitor/<slug>; slug dari admin, atau otomatis dari nama promo
  function autoSlug(n) { return String(n || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); }
  function slugOf(c) { return (c && (c.slug || autoSlug(c.name))) || ''; }
  function campBySlug(s) { s = decodeURIComponent(String(s || '')).toLowerCase(); return camps().filter(function (c) { return c.id === s || String(c.slug || '').toLowerCase() === s; })[0] || camps().filter(function (c) { return autoSlug(c.name) === s; })[0] || null; }
  function monLink(c) { return location.href.split('#')[0] + '#monitor/' + slugOf(c); }
  function syncHash(c) { if (c && /^#monitor(\/|$)/.test(location.hash) && location.hash !== '#monitor/' + slugOf(c)) history.replaceState(null, '', '#monitor/' + slugOf(c)); }
  function camps() { return (C && C.camps() || []); }
  function active() { return camps().filter(function (c) { return c.aktif; }); }
  function role() { return C ? C.role() : 'site'; }

  /* ------------------------------------------------ kompres foto di HP (±1280px, JPEG ±150 KB) */
  function loadImg(file) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () { res({ im: im, u: u }); }; im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('File bukan gambar.')); };
      im.src = u;
    });
  }
  async function compress(file, stamp) {
    var o = await loadImg(file), im = o.im, W0 = im.naturalWidth, H0 = im.naturalHeight, out = null;
    var tries = [[1280, 0.72], [1280, 0.6], [1024, 0.58], [900, 0.5]];
    for (var i = 0; i < tries.length; i++) {
      var s = Math.min(1, tries[i][0] / Math.max(W0, H0)), W = Math.round(W0 * s), H = Math.round(H0 * s);
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      var x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(im, 0, 0, W, H);
      if (stamp) {                                  // cap waktu & No Site di foto (bukti asli, bukan foto lama)
        var fs = Math.max(14, Math.round(W / 42)); x.font = '700 ' + fs + 'px Arial, sans-serif';
        var tw = x.measureText(stamp).width; x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, H - fs * 1.9, tw + fs * 1.4, fs * 1.9);
        x.fillStyle = '#fff'; x.fillText(stamp, fs * 0.7, H - fs * 0.62);
      }
      out = cv.toDataURL('image/jpeg', tries[i][1]);
      if (out.length * 0.75 < 300 * 1024) break;
    }
    URL.revokeObjectURL(o.u);
    return { data: out, kb: Math.round(out.length * 0.75 / 1024), orig: Math.round(file.size / 1024) };
  }

  /* ------------------------------------------------ foto: thumbnail Drive, cadangan lewat server */
  function thumbUrl(id, big) { return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w' + (big ? 1600 : 360); }
  function imgTag(id, big, local) {
    if (local) return '<img src="' + local + '" alt="Foto materi">';
    if (IMG[id]) return '<img src="' + IMG[id] + '" alt="Foto materi">';
    return '<img data-mpimg="' + esc(id) + '" src="' + (PUB ? thumbUrl(id, big) : 'data:image/gif;base64,R0lGODlhAQABAAAAACw=') + '" alt="Foto materi" loading="lazy" referrerpolicy="no-referrer">';
  }
  function fetchImg(el) {
    var id = el.getAttribute('data-mpimg'); if (!id || el._mpf) return; el._mpf = 1;
    if (IMG[id]) { el.src = IMG[id]; return; }
    C.api('mpImg', { id: id }).then(function (r) { IMG[id] = r.data; document.querySelectorAll('img[data-mpimg="' + id + '"]').forEach(function (x) { x.src = r.data; }); }).catch(function () { el.alt = 'Foto tidak bisa dimuat'; });
  }
  document.addEventListener('error', function (e) { var t = e.target; if (t && t.tagName === 'IMG' && t.hasAttribute('data-mpimg')) fetchImg(t); }, true);
  function hydrateImgs(root) { if (!PUB) (root || document).querySelectorAll('img[data-mpimg]').forEach(fetchImg); }

  /* ------------------------------------------------ hitung status */
  var NZ = function (v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toUpperCase(); };
  /* grup media mengikuti urutan materi: Offline, Online, Media lokal, KOL, … (bebas diisi admin) */
  function groupsOf(c) { var g = []; (c.items || []).forEach(function (x) { var n = x.grp || 'Offline'; if (g.indexOf(n) < 0) g.push(n); }); return g; }
  /* materi berlaku untuk toko? scope kosong = semua; "REG 03, JATIM 01, 2038" = regional / branch / No Site */
  function inScope(it, st) {
    if (!it.scope) return true; if (!st) return false;
    var me = [String(st[0]).trim(), NZ(st[2]), NZ(st[3])];
    return String(it.scope).split(',').some(function (t) { t = NZ(t); return t && me.indexOf(t) >= 0; });
  }
  function itemsFor(c, st, g) { return (c.items || []).filter(function (x) { return inScope(x, st) && (!g || (x.grp || 'Offline') === g); }); }
  function storeScore(c, map, st) {                // map: item → row · st: [code, name, branch, regional]
    var r = { g: {}, all: [0, 0], lapor: 0, no: 0, need: 0, q: {} };
    groupsOf(c).forEach(function (g) { r.g[g] = [0, 0]; });
    itemsFor(c, st).forEach(function (it) {
      var row = map && map[it.k], ok = row ? 1 : 0, g = it.grp || 'Offline';      // DONE = terpasang ATAU tidak pasang dengan alasan; yang dihitung kurang hanya yang tidak lapor
      r.g[g][1]++; r.g[g][0] += ok; r.all[1]++; r.all[0] += ok; r.need++; if (row) r.lapor++; if (row && row.status === 'no') r.no++; if (row && row.status === 'ok' && +row.qty) r.q[it.k] = +row.qty;
    });
    return r;
  }
  function shortG(g) { var m = { OFFLINE: 'Off', ONLINE: 'On', 'MEDIA LOKAL': 'Lokal' }; return m[NZ(g)] || String(g).split(' ')[0].slice(0, 6); }
  function ratio(a) { return a[1] ? a[0] / a[1] : null; }

  /* ================================================= TOKO: lapor pemasangan */
  function loadMine(cid, force) {
    if (!force && MINE[cid] && Date.now() - MINE_AT[cid] < 120000) return Promise.resolve(MINE[cid]);
    return C.api('mpMine', { cid: cid }).then(function (r) {
      var m = {}; (r.rows || []).forEach(function (x) { m[x[1]] = { status: x[2], reason: x[3], note: x[4], file: x[5], at: x[6], link: x[7] || '', qty: +x[8] || '' }; });
      if (r.reasons) REASONS = r.reasons; PUB = r.pub !== false;
      if (r.st) MYST = r.st;
      MINE[cid] = m; MINE_AT[cid] = Date.now(); return m;
    });
  }
  /* materi mentahan (desain siap cetak): link di tugas → kalau kosong, link Materi promo bulan / tahun promo itu */
  function rawOf(c) {
    if (/^https:\/\//i.test(c.link || '')) return { url: c.link, own: 1 };
    var L = C && C.materi ? C.materi() : [], m = String(c.month || ''), x = L.filter(function (y) { return y.key === m; })[0] || L.filter(function (y) { return y.key === m.slice(0, 4); })[0];
    return x && /^https:\/\//i.test(x.url || '') ? { url: x.url, own: 0, label: x.label || (x.key.length === 4 ? 'Materi Promo ' + x.key : fmtM(x.key)) } : null;
  }
  function rawBtn(c) {
    var w = rawOf(c); if (!w) return '';
    return '<a class="mp-raw" href="' + esc(w.url) + '" target="_blank" rel="noopener"><i>' + svg('folder') + '</i><span><b>Buka materi mentahan</b><small>' + (w.own ? 'Desain & file siap cetak untuk promo ini' : 'Folder ' + esc(w.label) + ', cari nama promo ini') + '</small></span>' + svg('ext') + '</a>';
  }
  function storeCard(c) {
    var m = MINE[c.id] || {}, sc = storeScore(c, m, MYST), dl = daysTo(c.deadline), tot = sc.need;
    if (!tot) return '<section class="panel mp-c" data-mpc="' + esc(c.id) + '" hidden></section>';      // tidak ada materi untuk toko ini
    var dTxt = c.deadline ? 'Batas lapor ' + fmtD(c.deadline) + (dl == null ? '' : dl > 1 ? ' · ' + dl + ' hari lagi' : dl === 1 ? ' · besok' : dl === 0 ? ' · hari ini' : ' · lewat ' + (-dl) + ' hari') : 'Lapor setelah materi terpasang';
    if (sc.lapor === tot && c.deadline) dTxt = 'Batas lapor ' + fmtD(c.deadline);      // sudah lengkap → tidak perlu hitung mundur
    var done = sc.lapor === tot, open = OPEN[c.id] != null ? OPEN[c.id] : (!done && c.id === FIRST);     // hanya promo prioritas (belum lengkap, batas terdekat) yang terbuka; lainnya diringkas
    var stat = done ? '<span class="mp-stat ok">✓ Lengkap' + (sc.no ? ' · ' + sc.no + ' tidak pasang' : '') + '</span>' : '<span class="mp-stat need">' + (tot - sc.lapor) + ' materi belum dilapor</span>';
    var h = '<section class="panel mp-c' + (done ? ' done' : '') + (open ? ' open' : '') + '" data-mpc="' + esc(c.id) + '">'
      + '<div class="mp-h" data-mptog="' + esc(c.id) + '" role="button" tabindex="0" aria-expanded="' + open + '"><div><small class="' + (dl != null && dl <= 1 && !done ? 'late' : '') + '">' + esc(dTxt) + '</small><b>' + esc(c.name) + '</b>'
      + stat + (c.note && open ? '<p>' + esc(c.note) + '</p>' : '') + '</div>'
      + '<div class="mp-ring" style="--p:' + (tot ? sc.lapor / tot * 100 : 0) + '"><span><b>' + sc.lapor + '/' + tot + '</b><small>dilapor</small></span></div>'
      + '<span class="mp-chev">' + svg('next') + '</span></div>';
    if (!open) return h + '</section>';
    h += rawBtn(c);
    groupsOf(c).forEach(function (g) {
      var L = itemsFor(c, MYST, g); if (!L.length) return;
      h += '<h4 class="mp-g">' + g + '</h4>' + L.map(function (it) { return itemRow(c, it, m[it.k]); }).join('');
    });
    h += '<div class="mp-foot">' + (done ? '<span class="mp-ok">✓ Semua materi sudah dilaporkan. Terima kasih!</span>' : '<span class="small muted">Foto otomatis dikecilkan sebelum dikirim, jadi hemat kuota.</span>')
      + '<button class="btn sm" data-mpmonopen="' + esc(c.id) + '">Lihat rekap branch</button></div></section>';
    return h;
  }
  function platform(u) {
    var m = String(u || '').toLowerCase();
    return /instagram\.com/.test(m) ? 'Instagram' : /tiktok\.com/.test(m) ? 'TikTok' : /youtu\.?be/.test(m) ? 'YouTube' : /facebook\.com|fb\.watch/.test(m) ? 'Facebook'
      : /x\.com|twitter\.com/.test(m) ? 'X/Twitter' : /wa\.me|whatsapp/.test(m) ? 'WhatsApp' : /drive\.google/.test(m) ? 'Google Drive' : m.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
  }
  /* ---- jumlah pemasangan (qty): wajib mulai promo Januari 2027 */
  var QTY_FROM = '2027-01', QTY = {};              // QTY = isian yang belum dikirim, per cid|materi
  function needQty(c) { return String(c && c.month || '') >= QTY_FROM; }
  function unitOf(it) { return (it.bukti === 'link' || /online|kol|sosmed|digital/i.test(it.grp || '')) ? 'posting' : 'titik'; }
  function nf(n) { return Number(n || 0).toLocaleString('id-ID'); }
  function qtyVal(key, row) { var v = QTY[key] != null ? QTY[key] : (row && row.qty) || ''; return /^\d{1,3}$/.test(String(v)) && +v >= 1 ? +v : 0; }
  function qtyBox(key, it, row) {
    var v = QTY[key] != null ? QTY[key] : (row && row.qty) || '', u = unitOf(it);
    return '<div class="mp-q" data-mpqbox="' + esc(key) + '"><span class="mp-ql">' + (u === 'posting' ? 'Berapa posting?' : 'Dipasang di berapa titik?') + '</span><span class="mp-qs"><button type="button" data-mpqs="-1" aria-label="Kurangi">−</button>'
      + '<input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" data-mpqty placeholder="0" aria-label="Jumlah ' + esc(it.label) + ' (' + u + ')" value="' + esc(v) + '"><button type="button" data-mpqs="1" aria-label="Tambah">+</button></span><span class="mp-qu">' + u + '</span></div>';
  }
  /* sebelum foto / link dikirim: jumlah harus sudah diisi */
  function qtyOk(key) {
    var c = camps().filter(function (x) { return x.id === key.split('|')[0]; })[0]; if (!needQty(c)) return true;
    if (qtyVal(key, (MINE[c.id] || {})[key.split('|')[1]])) return true;
    var b = document.querySelector('[data-mpqbox="' + key + '"]');
    if (b) { b.classList.remove('err'); void b.offsetWidth; b.classList.add('err'); b.querySelector('input').focus(); }
    C.toast('Isi jumlah pemasangan dulu, baru kirim buktinya.'); return false;
  }
  function qtySaved(r, q) { if (q && r.qty == null) C.toast('Bukti terkirim, tapi jumlahnya belum tersimpan karena server belum diperbarui. Hubungi admin.', 8000); return r.qty || ''; }
  document.addEventListener('input', function (e) {
    var t = e.target; if (!t.matches || !t.matches('[data-mpqty]')) return;
    t.value = t.value.replace(/\D+/g, '').replace(/^0+/, ''); var b = t.closest('[data-mpqbox]'); QTY[b.dataset.mpqbox] = t.value; b.classList.remove('err');
  });
  document.addEventListener('click', function (e) {
    var s = e.target.closest && e.target.closest('[data-mpqs]');
    if (s) { var b = s.closest('[data-mpqbox]'), i = b.querySelector('input'), n = Math.max(0, Math.min(999, (+i.value || 0) + (+s.dataset.mpqs))); i.value = n || ''; QTY[b.dataset.mpqbox] = i.value; b.classList.remove('err'); return; }
    var cam = e.target.closest && e.target.closest('label.mp-cam'), f = cam && cam.querySelector('[data-mpfile]');
    if (f && !qtyOk(f.dataset.mpfile)) e.preventDefault();
  });
  function itemRow(c, it, row) {
    var key = c.id + '|' + it.k, b = BUSY[key], bk = it.bukti || 'foto', nq = needQty(c), u = unitOf(it), q1 = nq ? qtyBox(key, it, row) : '';
    var qTxt = nq ? (row && row.qty ? ' · ' + nf(row.qty) + ' ' + u : ' · <em class="mp-qmiss">jumlah belum diisi</em>') : (row && row.qty ? ' · ' + nf(row.qty) + ' ' + u : '');
    var qBtn = nq ? '<button class="btn sm" data-mpqform="' + esc(key) + '">' + (row && row.qty ? 'Ubah jumlah' : 'Isi jumlah') + '</button>' : '';
    var okFoto = row && row.status === 'ok' && row.file, okLink = row && row.status === 'ok' && row.link;
    var file = bk === 'link' ? '' : '<label class="btn primary sm mp-cam">' + svg('image') + (okFoto ? 'Ganti foto' : bk === 'bebas' ? 'Foto' : 'Terpasang · foto') + '<input type="file" accept="image/*" data-mpfile="' + esc(key) + '" hidden></label>';
    var link = bk === 'foto' ? '' : '<button class="btn ' + (bk === 'link' ? 'primary ' : '') + 'sm mp-cam" data-mplinkform="' + esc(key) + '">' + svg('ext') + (okLink ? 'Ganti link' : bk === 'bebas' ? 'Link posting' : 'Terpasang · link posting') + '</button>';
    var need = bk === 'link' ? 'link postingan (IG / TikTok / dll.)' : bk === 'bebas' ? 'foto atau link postingan' : 'foto';
    var h = '<div class="mp-i' + (row ? ' s-' + row.status : '') + '" data-mpi="' + esc(key) + '"><div class="mp-l"><b>' + esc(it.label) + '</b>';
    if (b && b.t === 'up') return h + '<small><span class="spin"></span>Mengirim foto (' + b.kb + ' KB, asli ' + b.orig + ' KB)…</small></div><div class="mp-th">' + imgTag('', 0, b.data) + '</div></div>';
    if (b && b.t === 'qty') return h + '</div><div class="mp-no">' + q1 + '<div class="mp-a"><button class="btn primary sm" data-mpqsave="' + esc(key) + '">Simpan jumlah</button><button class="btn sm" data-mpcancel="' + esc(key) + '">Batal</button></div></div></div>';
    if (b && b.t === 'link') {
      return h + '</div><div class="mp-no">' + q1
        + '<input class="inp" type="url" inputmode="url" data-mpurl placeholder="Tempel link postingan, mis. https://www.instagram.com/p/…" value="' + esc(row && row.link || '') + '">'
        + '<small class="muted">Buka postingan di aplikasi → Bagikan/Share → Salin link → tempel di sini.</small>'
        + '<div class="mp-a"><button class="btn primary sm" data-mplinksave="' + esc(key) + '">Simpan link</button><button class="btn sm" data-mpcancel="' + esc(key) + '">Batal</button></div></div></div>';
    }
    if (b && b.t === 'form') {
      return h + '</div><div class="mp-no">'
        + '<select class="inp" data-mpreason>' + '<option value="">— Pilih alasan tidak pasang —</option>' + REASONS.map(function (r) { return '<option' + (row && row.reason === r ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') + '</select>'
        + '<input class="inp" data-mpnote maxlength="200" placeholder="Keterangan (wajib bila Lainnya)" value="' + esc(row && row.note || '') + '">'
        + '<div class="mp-a"><button class="btn primary sm" data-mpnosave="' + esc(key) + '">Simpan</button><button class="btn sm" data-mpcancel="' + esc(key) + '">Batal</button></div></div></div>';
    }
    if (!row) return h + '<small class="muted">Belum dilaporkan · bukti: ' + need + '</small>' + q1 + '</div><div class="mp-a">' + file + link + '<button class="btn sm" data-mpnoform="' + esc(key) + '">Tidak pasang</button></div></div>';
    if (okLink) return h + '<small class="ok">✓ Terpasang · ' + esc(fmtT(row.at)) + qTxt + '</small><div class="mp-a">' + qBtn + file + link + '<button class="btn sm ghost" data-mpclear="' + esc(key) + '">Batalkan</button></div></div>'
      + '<a class="mp-lk" href="' + esc(row.link) + '" target="_blank" rel="noopener">' + svg('ext') + '<span><b>' + esc(platform(row.link)) + '</b><small>' + esc(row.link) + '</small></span></a></div>';
    if (row.status === 'ok') return h + '<small class="ok">✓ Terpasang · ' + esc(fmtT(row.at)) + qTxt + '</small><div class="mp-a">' + qBtn + file + link + '<button class="btn sm ghost" data-mpclear="' + esc(key) + '">Batalkan</button></div></div>'
      + '<button class="mp-th" data-mpview="' + esc(row.file) + '" data-cap="' + esc(it.label) + '">' + imgTag(row.file, 0, row.local) + '</button></div>';
    return h + '<small class="bad">✕ Tidak dipasang: ' + esc(row.reason) + (row.note ? ' — ' + esc(row.note) : '') + '</small>' + q1 + '<div class="mp-a">' + file + link + '<button class="btn sm" data-mpnoform="' + esc(key) + '">Ubah alasan</button></div></div></div>';
  }
  function paintStore(cid) {
    if (OPEN[cid] == null) OPEN[cid] = true;                  // sedang diisi → tetap terbuka walau sudah lengkap
    document.querySelectorAll('[data-mpc="' + cid + '"]').forEach(function (el) {
      var c = camps().filter(function (x) { return x.id === cid; })[0]; if (c) { el.outerHTML = storeCard(c); }
    });
    hydrateImgs(); paintBanners();
  }
  /* urutan: yang belum lengkap dulu (batas lapor terdekat di atas), lalu yang sudah lengkap */
  function sortCamps(L) {
    var info = function (c) { var s = storeScore(c, MINE[c.id] || {}, MYST); return { need: s.need, done: s.need > 0 && s.lapor === s.need }; };
    return L.map(function (c) { return { c: c, i: info(c) }; }).filter(function (x) { return x.i.need > 0 || !MINE[x.c.id]; })
      .sort(function (a, b) {
        if (a.i.done !== b.i.done) return a.i.done ? 1 : -1;
        var da = a.c.deadline || '9999', db = b.c.deadline || '9999';
        return a.i.done ? db.localeCompare(da) : da.localeCompare(db);
      }).map(function (x) { return x.c; });
  }
  /* dikelompokkan per bulan: bulan yang masih ada promo belum dilapor di atas (batas terdekat dulu), lalu bulan yang sudah lengkap (terbaru dulu) */
  function storeList(el) {
    var L = sortCamps(active()), isNeed = function (c) { var s = storeScore(c, MINE[c.id] || {}, MYST); return s.lapor < s.need; };
    var need = L.filter(isNeed), M = {}, order = [];
    FIRST = need[0] ? need[0].id : '';
    L.forEach(function (c) { var k = c.month || '-'; if (!M[k]) { M[k] = []; order.push(k); } M[k].push(c); });
    var firstDl = function (k) { var d = M[k].filter(isNeed).map(function (c) { return c.deadline || '9999'; }).sort()[0]; return d || null; };
    order.sort(function (a, b) {
      var da = firstDl(a), db = firstDl(b);
      if (!!da !== !!db) return da ? -1 : 1;
      return da ? da.localeCompare(db) : b.localeCompare(a);
    });
    var h = '<div class="mp-wrap"><div class="ph"><h2>Lapor pemasangan materi</h2><span class="sub">' + (need.length ? need.length + ' promo perlu dilapor' : 'semua sudah dilapor') + '</span></div>';
    if (!need.length) h += '<div class="mp-alldone">✓ Semua materi promo sudah dilaporkan. Terima kasih!</div>';
    order.forEach(function (k, i) {
      var list = M[k], n = list.filter(isNeed).length, open = OPEN['m:' + k] != null ? OPEN['m:' + k] : (n > 0 || (i === 0 && !need.length));
      h += '<button class="mp-mh' + (n ? ' need' : '') + '" data-mpmonth="' + esc(k) + '" aria-expanded="' + open + '">' + svg('next')
        + '<b>' + esc(fmtM(k) || 'Tanpa bulan') + '</b><span>' + list.length + ' promo · ' + (n ? '<i>' + n + ' perlu dilapor</i>' : '✓ lengkap') + '</span></button>';
      if (open) h += '<div class="mp-mb">' + list.filter(isNeed).concat(list.filter(function (c) { return !isNeed(c); })).map(storeCard).join('') + '</div>';
    });
    el.innerHTML = h + '</div>';
    hydrateImgs(el);
  }
  function mountStore(el) {
    var L = active(); paintHero();
    if (!L.length) { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="mp-wrap"><div class="ph"><h2>Lapor pemasangan materi</h2></div><section class="panel"><span class="spin"></span>Memuat…</section></div>';
    Promise.all(L.map(function (c) { return loadMine(c.id).catch(function () {}); }))
      .then(function () { storeList(el); paintBanners(); })
      .catch(function (e) { el.innerHTML = '<div class="empty">Gagal memuat: ' + esc(e.message || e) + '</div>'; });
  }
  /* banner di beranda toko: masih ada materi yang belum dilapor */
  /* kartu pembuka toko: apa yang harus dikerjakan sekarang, paling dekat batasnya, tombol langsung ke tugasnya */
  function paintHero() {
    if (role() !== 'site') { window.MP.need = 0; return; }
    var need = 0, tot = 0, near = null, nearLeft = 0, known = 0, L = active();
    L.forEach(function (c) {
      var m = MINE[c.id]; if (!m) return; known++;
      var s = storeScore(c, m, MYST), left = s.need - s.lapor; tot += s.need;
      if (left > 0) { need += left; if (!near || (c.deadline || '9999') < (near.deadline || '9999')) { near = c; nearLeft = left; } }
    });
    if (known) window.MP.need = need;
    document.querySelectorAll('[data-mpneed]').forEach(function (b) { b.hidden = !window.MP.need; b.textContent = window.MP.need || ''; });
    document.querySelectorAll('[data-mphero]').forEach(function (el) {
      var me = C.me(), hi = '<small>' + esc(me.code || '') + ' · ' + esc(me.name || '') + '</small>';
      if (L.length && !known) { el.innerHTML = '<div class="th">' + hi + '<h1><span class="spin"></span> Memuat tugas…</h1></div>'; return; }
      if (!need) { el.innerHTML = '<div class="th ok"><div class="tt">' + hi + '<h1>' + (tot ? 'Semua materi sudah dilapor' : 'Belum ada tugas pemasangan') + '</h1><p>' + (tot ? 'Terima kasih! Cek hasilnya di menu Monitoring.' : 'Tugas baru akan muncul di sini.') + '</p></div><span class="tk">✓</span></div>'; return; }
      var d = daysTo(near.deadline), late = d != null && d < 0, dt = d == null ? '' : d > 1 ? d + ' hari lagi' : d === 1 ? 'besok' : d === 0 ? 'hari ini' : 'lewat ' + (-d) + ' hari';
      el.innerHTML = '<div class="th"><div class="tt">' + hi + '<h1><b>' + need + '</b> materi belum dilapor</h1></div>'
        + '<div class="mp-ring tr" style="--p:' + ((tot - need) / tot * 100) + '"><span><b>' + (tot - need) + '/' + tot + '</b><small>selesai</small></span></div>'
        + '<button class="tb" data-mpjump="' + esc(near.id) + '"><span><small>Kerjakan dulu' + (dt ? ' · <i class="' + (late ? 'late' : '') + '">batas ' + esc(fmtD(near.deadline)) + ', ' + dt + '</i>' : '') + '</small><b>' + esc(near.name) + '</b></span><em>Lapor ' + svg('next') + '</em></button>'
        + '<ol class="ts"><li><b>1</b>Ambil desain</li><li><b>2</b>' + (needQty(near) ? 'Isi jumlah' : 'Pasang') + '</li><li><b>3</b>Kirim bukti</li></ol></div>';
    });
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-mpjump]'); if (!t) return;
    var id = t.dataset.mpjump, c = camps().filter(function (x) { return x.id === id; })[0], el = document.querySelector('[data-mpstore]'); if (!c || !el) return;
    OPEN[id] = true; OPEN['m:' + (c.month || '-')] = true; storeList(el);
    var k = document.querySelector('[data-mpc="' + id + '"]'); if (k) k.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  });
  function paintBanners() {
    paintBell(); paintHero();
    document.querySelectorAll('[data-mpban]').forEach(function (el) {
      var L = active(), need = 0, near = null;
      L.forEach(function (c) { var m = MINE[c.id]; if (!m) return; var s = storeScore(c, m, MYST), left = s.need - s.lapor; if (left > 0) { need += left; if (!near || (c.deadline && c.deadline < near.deadline)) near = c; } });
      if (!need) { el.innerHTML = ''; return; }
      var dl = near && daysTo(near.deadline);
      el.innerHTML = '<button class="mp-ban" data-mpgo="1"><span class="mp-bi">' + svg('image') + '</span><span><b>' + need + ' materi promo belum dilaporkan</b><small>' + esc(near ? near.name : '') + (dl != null ? ' · batas ' + (dl > 0 ? dl + ' hari lagi' : dl === 0 ? 'hari ini' : 'sudah lewat') : '') + '</small></span><span class="go">' + svg('next') + '</span></button>';
    });
  }
  function mountBanner(el) {
    if (role() !== 'site') { el.innerHTML = ''; return; }
    var L = active(); if (!L.length) return;
    Promise.all(L.map(function (c) { return loadMine(c.id).catch(function () {}); })).then(paintBanners);
  }

  /* ------------------------------------------------ aksi toko */
  document.addEventListener('change', async function (e) {
    var t = e.target; if (!t.matches || !t.matches('input[data-mpfile]')) return;
    var f = t.files && t.files[0]; if (!f) return;
    var p = t.getAttribute('data-mpfile').split('|'), cid = p[0], k = p[1], key = cid + '|' + k;
    if (!qtyOk(key)) { t.value = ''; return; }
    var qn = needQty(camps().filter(function (x) { return x.id === cid; })[0]) ? qtyVal(key, (MINE[cid] || {})[k]) : '';
    var me = C.me(), stamp = (me.code || '') + ' · ' + new Date().toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    try {
      var z = await compress(f, stamp);
      BUSY[key] = { t: 'up', data: z.data, kb: z.kb, orig: z.orig }; paintStore(cid);
      var r = await C.post({ a: 'mpUp', cid: cid, item: k, data: z.data, qty: qn });
      MINE[cid] = MINE[cid] || {}; MINE[cid][k] = { status: 'ok', file: r.file, at: new Date().toISOString(), local: z.data, qty: qtySaved(r, qn) }; delete QTY[key];
      IMG[r.file] = z.data; if (!qn || r.qty) C.toast('Foto terkirim (' + z.kb + ' KB)' + (qn ? ', jumlah ' + qn : '') + '.');
    } catch (er) { C.toast('Gagal mengirim foto: ' + (er.message || er.code || er) + '. Coba lagi.', 6000); }
    delete BUSY[key]; paintStore(cid);
  });
  document.addEventListener('click', async function (e) {
    var tg = e.target.closest && e.target.closest('[data-mptog],[data-mpmonth]');
    if (tg && !e.target.closest('button:not([data-mpmonth]),a,label,input,select')) {
      if (tg.dataset.mpmonth) { OPEN['m:' + tg.dataset.mpmonth] = tg.getAttribute('aria-expanded') !== 'true'; }
      else { var id = tg.dataset.mptog, cur = tg.closest('.mp-c').classList.contains('open'); OPEN[id] = !cur; }
      document.querySelectorAll('[data-mpstore]').forEach(storeList); return;
    }
    var t = e.target.closest && e.target.closest('[data-mpnoform],[data-mpcancel],[data-mpnosave],[data-mpclear],[data-mpview],[data-mpgo],[data-mpmonopen],[data-mplinkform],[data-mplinksave],[data-mpqform],[data-mpqsave]'); if (!t) return;
    var a = t.dataset;
    if (a.mpgo) { C.go('materi'); return; }
    if (a.mpmonopen) { C.openMonitor(a.mpmonopen); return; }
    if (a.mpview) { viewer(a.mpview, a.cap || ''); return; }
    var key = a.mpnoform || a.mpcancel || a.mpnosave || a.mpclear || a.mplinkform || a.mplinksave || a.mpqform || a.mpqsave, cid = key.split('|')[0], k = key.split('|')[1];
    if (a.mpqform) { delete QTY[key]; BUSY[key] = { t: 'qty' }; paintStore(cid); var qi = document.querySelector('[data-mpqbox="' + key + '"] input'); if (qi) { qi.focus(); qi.select(); } return; }
    if (a.mpqsave) {
      if (!qtyOk(key)) return;
      var nq2 = qtyVal(key, MINE[cid][k]); t.disabled = true;
      try { await C.post({ a: 'mpQty', cid: cid, item: k, qty: nq2 }); MINE[cid][k].qty = nq2; delete QTY[key]; delete BUSY[key]; C.toast('Jumlah tersimpan.'); }
      catch (er) { t.disabled = false; C.toast('Gagal: ' + (er.message || er.code), 6000); return; }
      paintStore(cid); return;
    }
    if (a.mplinkform) { BUSY[key] = { t: 'link' }; paintStore(cid); var u = document.querySelector('[data-mpi="' + key + '"] [data-mpurl]'); if (u) u.focus(); return; }
    if (a.mplinksave) {
      var bx = t.closest('.mp-i'), url = bx.querySelector('[data-mpurl]').value.trim();
      var mm = url.match(/https?:\/\/\S+/i); url = mm ? mm[0] : url;                 // teks bagikan IG/TikTok sering berisi kalimat + link
      if (!/^https?:\/\/[^\s]+\.[^\s]+/i.test(url)) { C.toast('Tempel link lengkap yang diawali https://'); bx.querySelector('[data-mpurl]').focus(); return; }
      if (!qtyOk(key)) return;
      var qL = needQty(camps().filter(function (x) { return x.id === cid; })[0]) ? qtyVal(key, MINE[cid][k]) : '';
      t.disabled = true;
      try { var rL = await C.post({ a: 'mpLink', cid: cid, item: k, url: url, qty: qL }); if (!qL || rL.qty) C.toast('Link tersimpan.'); MINE[cid][k] = { status: 'ok', link: url, file: '', at: new Date().toISOString(), qty: qtySaved(rL, qL) }; delete BUSY[key]; delete QTY[key]; }
      catch (er) { t.disabled = false; C.toast('Gagal: ' + (er.message || er.code), 6000); return; }
      paintStore(cid); return;
    }
    if (a.mpnoform) { if (!REASONS.length) await loadMine(cid, true); BUSY[key] = { t: 'form' }; paintStore(cid); return; }
    if (a.mpcancel) { delete BUSY[key]; delete QTY[key]; paintStore(cid); return; }
    if (a.mpnosave) {
      var box = t.closest('.mp-i'), rs = box.querySelector('[data-mpreason]').value, nt = box.querySelector('[data-mpnote]').value.trim();
      if (!rs) { C.toast('Pilih alasannya dulu.'); return; }
      if (rs === 'Lainnya' && !nt) { C.toast('Tulis keterangan untuk alasan Lainnya.'); box.querySelector('[data-mpnote]').focus(); return; }
      t.disabled = true;
      try { await C.post({ a: 'mpNo', cid: cid, item: k, reason: rs, note: nt }); MINE[cid][k] = { status: 'no', reason: rs, note: nt, at: new Date().toISOString() }; delete BUSY[key]; C.toast('Alasan tersimpan.'); }
      catch (er) { t.disabled = false; C.toast('Gagal: ' + (er.message || er.code), 6000); return; }
      paintStore(cid); return;
    }
    if (a.mpclear) {
      if (!confirm('Batalkan laporan materi ini? Foto akan dihapus.')) return;
      t.disabled = true;
      try { await C.post({ a: 'mpClear', cid: cid, item: k }); delete MINE[cid][k]; C.toast('Laporan dibatalkan.'); } catch (er) { C.toast('Gagal: ' + (er.message || er.code), 6000); }
      paintStore(cid);
    }
  });

  /* ------------------------------------------------ penampil foto */
  function viewer(id, cap) {
    var ov = document.createElement('div'); ov.className = 'mp-ov';
    ov.innerHTML = '<div class="mp-ovb"><div class="mp-ovh"><span>' + esc(cap) + '</span><button aria-label="Tutup" data-mpx>' + svg('x') + '</button></div>'
      + '<div class="mp-ovi">' + (IMG[id] ? '<img src="' + IMG[id] + '" alt="">' : imgTag(id, 1)) + '</div>'
      + (C.role() !== 'site' ? '<a class="small" href="https://drive.google.com/file/d/' + esc(id) + '/view" target="_blank" rel="noopener">Buka di Google Drive ↗</a>' : '') + '</div>';
    document.body.appendChild(ov); hydrateImgs(ov);
    ov.addEventListener('click', function (e) { if (e.target === ov || e.target.closest('[data-mpx]')) ov.remove(); });
  }

  /* ================================================= MONITORING (rekap %) */
  var MON_ST = { cid: '', f: 'all', q: '', open: {}, multi: false, sel: {}, pmOpen: {} };
  function loadRekap(cid, force) {
    if (!force && REKAP[cid] && Date.now() - REKAP[cid].t < 60000) return Promise.resolve(REKAP[cid]);
    return C.api('mpRekap', { cid: cid }).then(function (r) {
      if (r.reasons) REASONS = r.reasons; PUB = r.pub !== false;
      var by = {}; (r.rows || []).forEach(function (x) { (by[x[0]] = by[x[0]] || {})[x[1]] = { status: x[2], reason: x[3], note: x[4], file: x[5], at: x[6], link: x[7] || '', qty: +x[8] || '' }; });
      REKAP[cid] = { t: Date.now(), camp: r.camp, stores: r.stores || [], by: by, folder: r.folder || '' };
      return REKAP[cid];
    });
  }
  function build(R) {                              // → { nat, regs: [{name, sc, branches:[{name, sc, stores:[...]}]}] }
    var c = R.camp, GR = groupsOf(c), regs = {};
    var add = function (t, s) { GR.forEach(function (g) { t.g[g][0] += s.g[g][0]; t.g[g][1] += s.g[g][1]; }); t.all[0] += s.all[0]; t.all[1] += s.all[1]; t.n++; t.no += s.no; if (s.lapor) t.lapor++; if (s.lapor === s.need) t.full++; Object.keys(s.q).forEach(function (k) { t.q[k] = (t.q[k] || 0) + s.q[k]; }); };
    var blank = function () { var b = { g: {}, all: [0, 0], n: 0, lapor: 0, full: 0, no: 0, q: {} }; GR.forEach(function (g) { b.g[g] = [0, 0]; }); return b; }, nat = blank();
    R.stores.forEach(function (s) {
      if (/own\s*platform|e-?commerce/i.test(s[3] + ' ' + s[2])) return;   // e-commerce tidak dimonitor
      var nz = function (v) { return String(v || '').replace(/\s+/g, ' ').trim().toUpperCase().replace(/^REQ\s*(\d+)$/, 'REG $1'); }, sc = storeScore(c, R.by[s[0]], s), rg = nz(s[3]) || 'TANPA REGIONAL', br = nz(s[2]) || 'TANPA BRANCH';
      var G = regs[rg] = regs[rg] || { name: rg, sc: blank(), br: {} }, B = G.br[br] = G.br[br] || { name: br, sc: blank(), stores: [] };
      if (!sc.need) return;                                              // tidak ada materi untuk toko ini
      B.stores.push({ code: s[0], name: s[1], st: s, sc: sc, map: R.by[s[0]] || {} }); add(B.sc, sc); add(G.sc, sc); add(nat, sc);
    });
    var srt = function (a, b) { var ra = /^REG/i.test(a.name) ? 0 : 1, rb = /^REG/i.test(b.name) ? 0 : 1; return ra - rb || String(a.name).localeCompare(String(b.name), 'id', { numeric: true }); };   // REG 01..05 dulu, lainnya di bawah
    return { groups: GR, nat: nat, regs: Object.keys(regs).map(function (k) { var G = regs[k]; G.branches = Object.keys(G.br).map(function (b) { return G.br[b]; }).sort(srt); return G; }).sort(srt) };
  }
  function cell(v) { return '<td class="mp-p t-' + tone(v) + '"><span style="--w:' + (v == null ? 0 : Math.min(100, v * 100)) + '%">' + pct(v) + '</span></td>'; }
  function gcells(sc) { return Object.keys(sc.g).map(function (g) { return cell(sc.g[g][1] ? ratio(sc.g[g]) : null); }).join('') + cell(ratio(sc.all)); }
  function rowHtml(cls, label, sc, extra) {
    return '<tr class="' + cls + '"' + (extra || '') + '><th>' + label + '</th><td class="mp-n">' + sc.lapor + '/' + sc.n + '</td>' + gcells(sc) + '</tr>';
  }
  function storeLine(c, s, mine) {
    var chips = itemsFor(c, s.st).map(function (it) {
      var r = s.map[it.k];
      if (!r) return '<span class="mp-ch r" title="' + esc(it.label) + ': belum lapor (tidak ada alasan)" data-mpwhy="' + esc(it.label + ': belum dilaporkan, tidak ada alasan') + '">✕</span>';
      if (r.status === 'ok' && r.link) return '<a class="mp-ch g" href="' + esc(r.link) + '" target="_blank" rel="noopener" title="' + esc(it.label + ': ' + platform(r.link) + (r.qty ? ' · ' + r.qty + ' ' + unitOf(it) : '') + ' (buka posting)') + '">🔗' + (r.qty ? '<i>' + r.qty + '</i>' : '') + '</a>';
      if (r.status === 'ok') return '<button class="mp-ch g" data-mpview="' + esc(r.file) + '" data-cap="' + esc(s.code + ' ' + s.name + ' · ' + it.label + (r.qty ? ' · ' + r.qty + ' ' + unitOf(it) : '')) + '" title="' + esc(it.label) + ': terpasang' + (r.qty ? ' ' + r.qty + ' ' + unitOf(it) : '') + '">✓' + (r.qty ? '<i>' + r.qty + '</i>' : '') + '</button>';
      return '<span class="mp-ch a" title="' + esc(it.label + ': tidak pasang — ' + r.reason + (r.note ? ' — ' + r.note : '')) + '" data-mpwhy="' + esc(it.label + ': tidak pasang — ' + r.reason + (r.note ? ' (' + r.note + ')' : '')) + '">!</span>';
    }).join('');
    var bm = role() === 'ho' || role() === 'admin';
    return '<tr class="mp-st' + (mine ? ' me' : '') + (s.sc.lapor ? '' : ' belum') + '"><th><b>' + esc(s.code) + '</b> ' + esc(String(s.name).replace(/^EIGER\s+/i, '')) + '<div class="mp-chs">' + chips
      + (bm ? '<button class="mp-close" data-mpclose="' + esc(s.code) + '" data-nm="' + esc(s.name) + '" title="Tandai toko ini sudah tutup">Toko tutup?</button>' : '') + '</div></th>'
      + '<td class="mp-n">' + s.sc.lapor + '/' + s.sc.need + '</td>' + gcells(s.sc) + '</tr>';
  }
  /* total jumlah terpasang per materi (promo 2027 ke atas) */
  function qtyPanel(c, T) {
    if (!needQty(c)) return '';
    var IT = c.items || [], cnt = {}, max = 1;
    T.regs.forEach(function (G) { G.branches.forEach(function (B) { B.stores.forEach(function (s) { Object.keys(s.sc.q).forEach(function (k) { cnt[k] = (cnt[k] || 0) + 1; }); }); }); });
    IT.forEach(function (it) { max = Math.max(max, T.nat.q[it.k] || 0); });
    return '<div class="mp-qp"><h4>Jumlah terpasang per materi <span>nasional</span></h4>' + IT.map(function (it) {
      var v = T.nat.q[it.k] || 0, n = cnt[it.k] || 0;
      return '<div class="r"><span class="l">' + esc(it.label) + '</span><span class="b"><i style="width:' + (v / max * 100) + '%"></i></span><b>' + nf(v) + ' <small>' + unitOf(it) + '</small></b><span class="n">' + (n ? n + ' toko · rata-rata ' + (v / n).toLocaleString('id-ID', { maximumFractionDigits: 1 }) : 'belum ada') + '</span></div>';
    }).join('') + '</div>';
  }
  function monHtml(R) {
    var c = R.camp, T = build(R), me = C.me(), isSite = role() === 'site', f = MON_ST.f, q = MON_ST.q.toLowerCase();
    var keep = function (s) {
      if (q && (s.code + ' ' + s.name).toLowerCase().indexOf(q) < 0) return false;
      if (f === 'belum') return !s.sc.lapor;
      if (f === 'kurang') return ratio(s.sc.all) < 1;
      if (f === 'tidak') return s.sc.no > 0;
      return true;
    };
    var N = T.nat, reasons = {}, phys = { ok: 0, no: 0 };
    T.regs.forEach(function (G) { G.branches.forEach(function (B) { B.stores.forEach(function (s) { Object.keys(s.map).forEach(function (k) { var r = s.map[k]; if (r.status === 'no') { reasons[r.reason] = (reasons[r.reason] || 0) + 1; phys.no++; } else phys.ok++; }); }); }); });
    var byM = {}, mo = []; camps().forEach(function (x) { if (!byM[x.month]) { byM[x.month] = []; mo.push(x.month); } byM[x.month].push(x); });
    var opts = mo.sort().reverse().map(function (m) { return '<optgroup label="' + esc(fmtM(m)) + '">' + byM[m].map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === c.id ? ' selected' : '') + '>' + esc(x.name) + (x.aktif ? '' : ' (ditutup)') + '</option>'; }).join('') + '</optgroup>'; }).join('');
    var h = '<div class="mp-mon">' + pickHtml()
      + '<div class="mp-bar"><select class="inp" data-mpsel>' + opts + '</select>'
      + (!isSite ? '<button class="btn sm" data-mpexp>' + svg('download') + 'Export Excel</button>' + (R.folder ? '<a class="btn sm" href="' + esc(R.folder) + '" target="_blank" rel="noopener">' + svg('folder') + 'Folder foto</a>' : '') : '')
      + (rawOf(c) ? '<a class="btn sm" href="' + esc(rawOf(c).url) + '" target="_blank" rel="noopener">' + svg('folder') + 'Materi mentahan</a>' : '')
      + '<button class="btn sm" data-mplink title="Salin link langsung ke monitoring promo ini">' + svg('ext') + 'Salin link</button>'
      + '<button class="btn sm mp-shotb" data-mpshot>' + svg('camera') + 'Screenshot progress</button>'
      + '<button class="btn sm ghost" data-mpref title="Muat ulang">' + svg('refresh') + '</button></div>'
      + '<div class="mp-kpi" style="--n:' + Math.min(6, T.groups.length + 3) + '"><div class="k t-' + tone(ratio(N.all)) + '"><small>Nasional (sudah lapor)</small><b>' + pct(ratio(N.all)) + '</b></div>'
      + T.groups.map(function (g) { var v = ratio(N.g[g]); return '<div class="k t-' + tone(v) + '"><small>' + esc(g) + '</small><b>' + pct(v) + '</b></div>'; }).join('')
      + '<div class="k"><small>Terpasang · tidak pasang</small><b>' + phys.ok + '<span> · ' + phys.no + '</span></b></div>'
      + '<div class="k"><small>Toko sudah lapor</small><b>' + N.lapor + '<span>/' + N.n + '</span></b></div></div>'
      + qtyPanel(c, T)
      + '<p class="small muted" style="margin:6px 2px 10px">Materi: ' + (c.items || []).map(function (x) { return esc(x.label) + ' <i>(' + esc(x.grp) + (x.scope ? ' · khusus ' + esc(x.scope) : '') + ')</i>'; }).join(' · ') + (c.deadline ? ' · batas lapor ' + fmtD(c.deadline) : '') + '. Persentase = materi yang <b>sudah dilapor</b> (terpasang atau tidak pasang + alasan) ÷ materi wajib. Yang mengurangi % hanya materi yang tidak dilapor sama sekali.</p>'
      + '<div class="mp-fl"><div class="seg">' + [['all', 'Semua'], ['belum', 'Belum lapor'], ['kurang', 'Belum 100%'], ['tidak', 'Ada yg tidak pasang']].map(function (x) { return '<button data-mpf="' + x[0] + '" class="' + (f === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>'
      + '<input class="inp" type="search" data-mpq placeholder="Cari No Site / nama toko" value="' + esc(MON_ST.q) + '"></div>'
      + '<div class="mp-tw"><table class="mp-t"><thead><tr><th>Regional / Branch / Toko</th><th>Lapor</th>' + T.groups.map(function (g) { return '<th><span class="lg">' + esc(g) + '</span><span class="sm">' + esc(shortG(g)) + '</span></th>'; }).join('') + '<th>ACH</th></tr></thead><tbody>'
      + rowHtml('nat', 'NASIONAL', N);
    T.regs.forEach(function (G) {
      h += rowHtml('reg', esc(G.name), G.sc);
      G.branches.forEach(function (B) {
        var key = G.name + '|' + B.name, mineB = isSite && B.stores.some(function (s) { return s.code === String(me.code); });
        var shown = B.stores.filter(keep), open = MON_ST.open[key] != null ? MON_ST.open[key] : (mineB || !!q || f !== 'all');
        if ((q || f !== 'all') && !shown.length) return;
        h += rowHtml('br' + (open ? ' open' : '') + (mineB ? ' me' : ''), '<span class="mp-car">' + svg('next') + '</span>' + esc(B.name), B.sc, ' data-mpbr="' + esc(key) + '"');
        if (open) h += shown.map(function (s) { return storeLine(c, s, isSite && s.code === String(me.code)); }).join('') || '<tr class="mp-st"><th colspan="' + (T.groups.length + 3) + '" class="muted">Tidak ada toko sesuai filter.</th></tr>';
      });
    });
    h += '</tbody></table></div>';
    var RK = Object.keys(reasons).sort(function (a, b) { return reasons[b] - reasons[a]; });
    if (RK.length) h += '<div class="mp-rs"><h4>Alasan tidak pasang</h4>' + RK.map(function (k) { return '<div><span>' + esc(k) + '</span><b>' + reasons[k] + '</b></div>'; }).join('') + '</div>';
    h += '<p class="small muted mp-leg"><span class="mp-ch g">✓</span> terpasang, foto <span class="mp-ch g">🔗</span> terpasang, link posting <span class="mp-ch a">!</span> tidak pasang dengan alasan, tetap dihitung (ketuk untuk alasan) <span class="mp-ch r">✕</span> belum lapor / tanpa alasan' + (needQty(c) ? '. Angka di sebelah ✓ / 🔗 = jumlah titik atau posting.' : '') + '</p></div>';
    return h;
  }
  /* ------- pemilih promo (chip) + mode bandingkan beberapa promo */
  function selList() { return camps().filter(function (c) { return MON_ST.sel[c.id]; }).map(function (c) { return c.id; }); }
  function pickHtml() {
    var byM = {}, mo = []; camps().forEach(function (x) { if (!byM[x.month]) { byM[x.month] = []; mo.push(x.month); } byM[x.month].push(x); });
    mo = mo.sort().reverse();
    var M = MON_ST.multi, n = selList().length, isSite = role() === 'site';
    // bulan mana yang berisi promo terpilih → dibuka otomatis; sisanya dilipat
    var selM = {}, anySel = false;
    camps().forEach(function (x) { if ((M && MON_ST.sel[x.id]) || (!M && x.id === MON_ST.cid)) { selM[x.month] = 1; anySel = true; } });
    var h = '<div class="mp-pick"><div class="mp-pick-h"><b>Pilih promo</b>'
      + (isSite ? '<span class="mp-phint">Ketuk bulan untuk melihat promonya</span>'
        : '<label class="mp-sw"><input type="checkbox" data-mpmulti' + (M ? ' checked' : '') + '><i></i>Bandingkan beberapa promo</label>'
          + (M ? '<button class="lnk" data-mpall="aktif">Semua yang aktif</button><button class="lnk" data-mpall="0">Kosongkan</button><span class="mp-pn">' + n + ' dipilih</span>' : '')) + '</div>';
    h += mo.map(function (m, i) {
      var list = byM[m], open = MON_ST.pmOpen[m] != null ? MON_ST.pmOpen[m] : (!!selM[m] || (!anySel && i === 0));
      var nsel = list.filter(function (x) { return M ? MON_ST.sel[x.id] : x.id === MON_ST.cid; }).length;
      var aktif = list.filter(function (x) { return x.aktif; }).length;
      var s = '<div class="mp-pg' + (open ? ' open' : '') + '"><button class="mp-pgh" data-mpmth="' + esc(m) + '" aria-expanded="' + open + '">' + svg('next')
        + '<b>' + esc(fmtM(m)) + '</b><span>' + list.length + ' promo' + (aktif ? '' : ' · arsip') + (nsel ? ' · <i>' + nsel + ' dipilih</i>' : '') + '</span></button>';
      if (open) s += '<div class="mp-pgb">' + list.map(function (x) {
        var on = M ? !!MON_ST.sel[x.id] : x.id === MON_ST.cid, Rx = REKAP[x.id], v = Rx ? ratio(build(Rx).nat.all) : null;
        return '<button class="mp-chip' + (on ? ' on' : '') + (x.aktif ? '' : ' off') + '" data-mpchip="' + esc(x.id) + '">' + (M ? '<i class="ck">' + (on ? '✓' : '') + '</i>' : '') + esc(x.name)
          + (v != null ? '<em class="t-' + tone(v) + '">' + pct(v) + '</em>' : '') + '</button>';
      }).join('') + '</div>';
      return s + '</div>';
    }).join('');
    return h + '</div>';
  }
  /* tampilan gabungan beberapa promo: kolom = promo (A, B, C…) */
  function monMultiHtml(CS) {
    var P = promoSet(CS), f = MON_ST.f, q = MON_ST.q.toLowerCase(), isSite = role() === 'site', me = C.me();
    var cellV = function (sc, need) { if (!sc || !(need ? sc.need : sc.n)) return '<td class="mp-p t-n"><span>–</span></td>'; var v = ratio(sc.all); return '<td class="mp-p t-' + tone(v) + '"><span style="--w:' + Math.min(100, v * 100) + '%">' + pct(v) + '</span><small>' + sc.lapor + '/' + (need ? sc.need : sc.n) + '</small></td>'; };
    var regsU = {}, order = [];
    P.forEach(function (p) { p.T.regs.forEach(function (G) { if (!regsU[G.name]) { regsU[G.name] = { name: G.name, br: {}, bo: [] }; order.push(G.name); } G.branches.forEach(function (B) { var U = regsU[G.name]; if (!U.br[B.name]) { U.br[B.name] = { name: B.name, st: {}, so: [] }; U.bo.push(B.name); } B.stores.forEach(function (st) { if (!U.br[B.name].st[st.code]) { U.br[B.name].st[st.code] = st; U.br[B.name].so.push(st.code); } }); }); }); });
    order.sort(function (a, b) { var ra = /^REG/i.test(a) ? 0 : 1, rb = /^REG/i.test(b) ? 0 : 1; return ra - rb || a.localeCompare(b, 'id', { numeric: true }); });
    var regSc = function (p, rn) { var g = p.T.regs.filter(function (x) { return x.name === rn; })[0]; return g ? g.sc : null; };
    var brSc = function (p, k) { return p.idx.br[k] ? p.idx.br[k].sc : null; };
    var h = '<div class="mp-mon">' + pickHtml()
      + '<div class="mp-bar mp-bar2"><span class="mp-cmp">Membandingkan <b>' + P.length + ' promo</b></span><button class="btn sm mp-shotb" data-mpshot>' + svg('camera') + 'Screenshot progress</button>' + (!isSite ? '<button class="btn sm" data-mpexp>' + svg('download') + 'Export Excel</button>' : '') + '<button class="btn sm ghost" data-mpref title="Muat ulang">' + svg('refresh') + '</button></div>'
      + '<div class="mp-kpi mp-kpi2" style="--n:' + Math.min(P.length, 4) + '">' + P.map(function (p) { var v = ratio(p.T.nat.all); return '<div class="k t-' + tone(v) + '"><small><i class="tg-i">' + p.tag + '</i>' + esc(p.c.name) + '</small><b>' + pct(v) + '</b><em>' + p.T.nat.lapor + '/' + p.T.nat.n + ' toko lapor' + (p.c.deadline ? ' · batas ' + esc(fmtD(p.c.deadline)) : '') + '</em></div>'; }).join('') + '</div>'
      + '<div class="mp-fl"><div class="seg">' + [['all', 'Semua'], ['belum', 'Belum lapor'], ['kurang', 'Belum 100%']].map(function (x) { return '<button data-mpf="' + x[0] + '" class="' + (f === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>'
      + '<input class="inp" type="search" data-mpq placeholder="Cari No Site / nama toko" value="' + esc(MON_ST.q) + '"></div>'
      + '<div class="mp-tw"><table class="mp-t mp-tm2"><thead><tr><th>Regional / Branch / Toko</th>' + P.map(function (p) { return '<th title="' + esc(p.c.name) + '"><i class="tg-i">' + p.tag + '</i><span class="lg">' + esc(p.c.name) + '</span></th>'; }).join('') + '</tr></thead><tbody>'
      + '<tr class="nat"><th>NASIONAL</th>' + P.map(function (p) { return cellV(p.T.nat); }).join('') + '</tr>';
    order.forEach(function (rn) {
      var U = regsU[rn];
      h += '<tr class="reg"><th>' + esc(rn) + '</th>' + P.map(function (p) { return cellV(regSc(p, rn)); }).join('') + '</tr>';
      U.bo.sort(function (a, b) { return a.localeCompare(b, 'id', { numeric: true }); }).forEach(function (bn) {
        var k = rn + '|' + bn, B = U.br[bn];
        var rows = B.so.map(function (code) { return { st: B.st[code], sc: P.map(function (p) { var x = p.idx.st[code]; return x && x.sc.need ? x.sc : null; }) }; }).filter(function (r) {
          if (q && (r.st.code + ' ' + r.st.name).toLowerCase().indexOf(q) < 0) return false;
          if (f === 'belum') return r.sc.some(function (x) { return x && !x.lapor; });
          if (f === 'kurang') return r.sc.some(function (x) { return x && ratio(x.all) < 1; });
          return true;
        });
        var mineB = isSite && !!B.st[String(me.code)], open = MON_ST.open[k] != null ? MON_ST.open[k] : (mineB || !!q || f !== 'all');
        if ((q || f !== 'all') && !rows.length) return;
        h += '<tr class="br' + (open ? ' open' : '') + '" data-mpbr="' + esc(k) + '"><th><span class="mp-car">' + svg('next') + '</span>' + esc(bn) + '</th>' + P.map(function (p) { return cellV(brSc(p, k)); }).join('') + '</tr>';
        if (open) h += rows.map(function (r) { return '<tr class="mp-st' + (r.sc.every(function (x) { return !x || !x.lapor; }) ? ' belum' : '') + (isSite && r.st.code === String(me.code) ? ' me' : '') + '"><th><b>' + esc(r.st.code) + '</b> ' + esc(String(r.st.name).replace(/^EIGER\s+/i, '')) + '</th>' + r.sc.map(function (x) { return cellV(x, true); }).join('') + '</tr>'; }).join('');
      });
    });
    return h + '</tbody></table></div><p class="small muted mp-leg">' + P.map(function (p) { return '<b>' + p.tag + '</b> = ' + esc(p.c.name); }).join(' · ') + ' · % = materi sudah dilapor ÷ materi wajib · angka kecil = toko (atau materi) sudah lapor · – = promo tidak berlaku</p></div>';
  }
  function mountMonitor(el, cid) {
    var L = camps();
    if (!L.length) { el.innerHTML = '<div class="empty">Belum ada monitoring pemasangan materi. Admin membuatnya di halaman admin → Monitoring materi.</div>'; return; }
    MON_ST.cid = cid || el.getAttribute('data-cid') || MON_ST.cid || (active()[0] || L[0]).id;
    if (!L.some(function (c) { return c.id === MON_ST.cid; })) MON_ST.cid = L[0].id;
    el.innerHTML = '<div class="empty"><span class="spin"></span>Memuat rekap…</div>';
    syncHash(camps().filter(function (c) { return c.id === MON_ST.cid; })[0]);
    var CS = MON_ST.multi ? selList() : [];
    if (MON_ST.multi && CS.length > 1) {
      Promise.all(CS.map(function (x) { return loadRekap(x); })).then(function () { el.innerHTML = monMultiHtml(CS); })
        .catch(function (e) { el.innerHTML = '<div class="empty">Gagal memuat rekap: ' + esc(e.message || e) + '</div>'; });
      return;
    }
    if (MON_ST.multi && CS.length === 1) MON_ST.cid = CS[0];
    loadRekap(MON_ST.cid).then(function (R) { el.innerHTML = monHtml(R); hydrateImgs(el); loadChipPct(); })
      .catch(function (e) { el.innerHTML = '<div class="empty">Gagal memuat rekap: ' + esc(e.message || e) + '</div>'; });
  }
  // % di chip promo aktif dimuat di belakang layar (sekali)
  var _chipT = 0;
  function loadChipPct() { if (Date.now() - _chipT < 60000) return; _chipT = Date.now(); var L = active().filter(function (c) { return !REKAP[c.id]; }); if (!L.length) return; Promise.all(L.map(function (c) { return loadRekap(c.id).catch(function () {}); })).then(function () { var p = document.querySelector('.mp-pick'); if (p) { var d = document.createElement('div'); d.innerHTML = pickHtml(); p.replaceWith(d.firstChild); } }); }
  function repaintMon(force) {
    document.querySelectorAll('[data-mpmon]').forEach(function (el) {
      if (force) delete REKAP[MON_ST.cid];
      var CS = MON_ST.multi ? selList() : [];
      if (force) CS.forEach(function (x) { delete REKAP[x]; });
      if (CS.length > 1 && !force && CS.every(function (x) { return REKAP[x]; })) { var y0 = window.scrollY; el.innerHTML = monMultiHtml(CS); window.scrollTo(0, y0); return; }
      var R = REKAP[MON_ST.cid]; if (R && !force && CS.length < 2) { var y = window.scrollY; el.innerHTML = monHtml(R); window.scrollTo(0, y); hydrateImgs(el); } else mountMonitor(el, MON_ST.cid);
    });
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-mpbr],[data-mpf],[data-mpref],[data-mpexp],[data-mpwhy],[data-mpclose]'); if (!t) return;
    if (t.dataset.mpclose) {
      e.stopPropagation();
      var note = prompt('Tandai toko ' + t.dataset.mpclose + ' ' + t.dataset.nm + ' SUDAH TUTUP?\n\nToko tidak bisa login lagi dan tidak dihitung di monitoring. Admin bisa mengaktifkan kembali.\n\nKeterangan (mis. tutup sejak Okt 2026):', '');
      if (note === null) return;
      t.disabled = true;
      C.post({ a: 'siteClose', code: t.dataset.mpclose, note: note.trim() }).then(function () { C.toast('Toko ' + t.dataset.mpclose + ' ditandai tutup.'); REKAP = {}; repaintMon(true); })
        .catch(function (er) { t.disabled = false; C.toast('Gagal: ' + (er.message || er.code), 6000); });
      return;
    }
    if (t.dataset.mpwhy) { C.toast(t.dataset.mpwhy, 5000); return; }
    if (t.dataset.mpbr) { var k = t.dataset.mpbr, cur = t.classList.contains('open'); MON_ST.open[k] = !cur; repaintMon(); return; }
    if (t.dataset.mpf) { MON_ST.f = t.dataset.mpf; MON_ST.open = {}; repaintMon(); return; }
    if (t.dataset.mpref != null) { repaintMon(true); return; }
    if (t.dataset.mpexp != null) { expDlg(); }
  });
  document.addEventListener('click', function (e) {
    var mt = e.target.closest && e.target.closest('[data-mpmth]'); if (!mt) return;
    var m = mt.dataset.mpmth, cur = mt.getAttribute('aria-expanded') === 'true';
    MON_ST.pmOpen[m] = !cur;
    var p = document.querySelector('.mp-pick'); if (p) { var d = document.createElement('div'); d.innerHTML = pickHtml(); p.replaceWith(d.firstChild); }
  });
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-mpchip],[data-mpall]'); if (!t) return;
    if (t.dataset.mpall != null) { MON_ST.sel = {}; if (t.dataset.mpall === 'aktif') active().forEach(function (c) { MON_ST.sel[c.id] = true; }); else MON_ST.sel[MON_ST.cid] = true; MON_ST.open = {}; repaintMon(); return; }
    var id = t.dataset.mpchip;
    if (MON_ST.multi) { MON_ST.sel[id] = !MON_ST.sel[id]; if (!selList().length) MON_ST.sel[id] = true; if (MON_ST.sel[id]) MON_ST.cid = id; else if (!MON_ST.sel[MON_ST.cid]) MON_ST.cid = selList()[0]; }
    else { MON_ST.cid = id; syncHash(camps().filter(function (c) { return c.id === id; })[0]); }
    MON_ST.open = {}; repaintMon();
  });
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t.matches || !t.matches('[data-mpmulti]')) return;
    MON_ST.multi = t.checked; MON_ST.sel = {}; MON_ST.sel[MON_ST.cid] = true; MON_ST.open = {}; repaintMon();
  });
  document.addEventListener('change', function (e) { var t = e.target; if (t.matches && t.matches('[data-mpsel]')) { MON_ST.cid = t.value; MON_ST.open = {}; syncHash(camps().filter(function (c) { return c.id === t.value; })[0]); repaintMon(); } });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-mplink]'); if (!b) return;
    var c = camps().filter(function (x) { return x.id === MON_ST.cid; })[0]; if (!c) return;
    var u = monLink(c), ok = function () { C.toast('Link disalin: ' + u, 5000); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(u).then(ok, function () { prompt('Salin link ini:', u); });
    else prompt('Salin link ini:', u);
  });
  var qT = null;
  document.addEventListener('input', function (e) {
    var t = e.target; if (!t.matches || !t.matches('[data-mpq]')) return;
    clearTimeout(qT); qT = setTimeout(function () { MON_ST.q = t.value; MON_ST.open = {}; repaintMon(); var n = document.querySelector('[data-mpq]'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 300);
  });

  /* ------------------------------------------------ export Excel (tanpa gambar → ringan; foto berupa link Drive) */
  var _ex = null;
  function needExcelJS() {
    if (window.ExcelJS) return Promise.resolve(true);
    var U = ['https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.3.0/exceljs.min.js', 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js'];
    return _ex || (_ex = new Promise(function (res) {
      var i = 0; (function next() { if (i >= U.length) { _ex = null; res(false); return; } var s = document.createElement('script'); s.src = U[i++]; s.onload = function () { res(!!window.ExcelJS); }; s.onerror = next; document.head.appendChild(s); })();
    }));
  }
  async function exportX(R) {
    C.toast('Menyiapkan Excel…', 8000);
    if (!(await needExcelJS())) throw new Error('Pembuat Excel gagal dimuat. Cek koneksi internet.');
    var c = R.camp, T = build(R), wb = new window.ExcelJS.Workbook(), NAVY = 'FF073763';
    var LINE = { style: 'thin', color: { argb: 'FFB8C2D0' } }, B4 = { top: LINE, left: LINE, bottom: LINE, right: LINE };
    var FILL = { g: 'FFD9F2E3', a: 'FFFFF1CC', r: 'FFFCDADA', n: 'FFF1F5F9' };
    var hdr = function (row) { row.eachCell(function (x) { x.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 9.5 }; x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }; x.border = B4; x.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; }); };
    var pc = function (x, v) { x.value = v == null ? null : v; x.numFmt = '0%'; x.alignment = { horizontal: 'center', vertical: 'middle' }; x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FILL[tone(v)] } }; };
    var setup = function (ws, rows, orient) { ws.pageSetup = { paperSize: 9, orientation: orient || 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.3, right: 0.3, top: 0.45, bottom: 0.5, header: 0.2, footer: 0.25 }, printTitlesRow: rows }; ws.headerFooter = { oddFooter: '&L&8 ' + c.name.replace(/&/g, '&&') + '&R&8 Hal &P / &N' }; };
    var dt = new Date().toLocaleString('id-ID');
    /* 1. rekap */
    var ws = wb.addWorksheet('Rekap', { views: [{ state: 'frozen', ySplit: 5, showGridLines: false }] });
    var GR = T.groups, NG = GR.length;
    ws.columns = [{ width: 16 }, { width: 18 }, { width: 10 }, { width: 11 }, { width: 10 }].concat(GR.map(function () { return { width: 11 }; })).concat([{ width: 10 }]);
    ws.addRow(['MONITORING PEMASANGAN MATERI PROMO']).font = { bold: true, size: 14, color: { argb: NAVY } };
    ws.addRow([c.name + ' · ' + fmtM(c.month) + (c.deadline ? ' · batas lapor ' + fmtD(c.deadline) : '')]).font = { bold: true, size: 11 };
    ws.addRow(['Materi: ' + (c.items || []).map(function (x) { return x.label + ' (' + x.grp + (x.scope ? ', khusus ' + x.scope : '') + ')'; }).join(', ') + '   ·   Data per ' + dt]).font = { size: 9, italic: true, color: { argb: 'FF64748B' } };
    ws.addRow([]);
    hdr(ws.addRow(['REGIONAL', 'BRANCH', 'JUMLAH TOKO', 'SUDAH LAPOR', '% LAPOR'].concat(GR.map(function (g) { return g.toUpperCase(); })).concat(['ACH'])));
    var put = function (a, b, sc, lvl) {
      var r = ws.addRow([a, b, sc.n, sc.lapor]); pc(r.getCell(5), sc.n ? sc.lapor / sc.n : null); GR.forEach(function (g, i) { pc(r.getCell(6 + i), sc.g[g][1] ? ratio(sc.g[g]) : null); }); pc(r.getCell(6 + NG), ratio(sc.all));
      r.eachCell({ includeEmpty: true }, function (x, n) { x.border = B4; if (n <= 4) { x.alignment = { horizontal: n <= 2 ? 'left' : 'center' }; if (lvl < 2) x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: lvl === 0 ? 'FFDCE4EF' : 'FFEEF2F8' } }; } x.font = { bold: lvl < 2, size: lvl === 0 ? 10.5 : 9.5 }; });
    };
    put('NASIONAL', '', T.nat, 0);
    T.regs.forEach(function (G) { put(G.name, '', G.sc, 1); G.branches.forEach(function (B) { put('', B.name, B.sc, 2); }); });
    setup(ws, '5:5', 'portrait');
    /* 2. detail toko */
    var IT = c.items || [], d = wb.addWorksheet('Detail toko', { views: [{ state: 'frozen', ySplit: 6, xSplit: 4, showGridLines: false }] });
    var nIt = IT.length, P0 = 5 + nIt, F0 = P0 + NG + 1;                        // kolom persen & foto
    d.columns = [{ width: 8 }, { width: 13 }, { width: 8 }, { width: 30 }].concat(IT.map(function () { return { width: 16 }; })).concat(GR.map(function () { return { width: 8 }; })).concat([{ width: 8 }]).concat(IT.map(function () { return { width: 11 }; }));
    d.addRow(['DETAIL PEMASANGAN PER TOKO · ' + c.name]).font = { bold: true, size: 13, color: { argb: NAVY } };
    d.addRow(['Status: Terpasang (hijau) · Tidak pasang + alasan (kuning, tetap dihitung) · Belum lapor tanpa alasan (merah, mengurangi %). Kolom "Bukti" berisi link foto (Google Drive) atau link posting.   ·   ' + dt]).font = { size: 9, italic: true, color: { argb: 'FF64748B' } };
    d.addRow([]);
    var g1 = ['', '', '', ''].concat(IT.map(function (x) { return String(x.grp).toUpperCase(); })).concat(GR.map(function () { return '%'; })).concat(['%']).concat(IT.map(function () { return 'BUKTI'; }));
    var r1 = d.addRow(g1); hdr(r1);
    var r2 = d.addRow(['REG', 'BRANCH', 'SITE', 'NAMA TOKO'].concat(IT.map(function (x) { return x.label.toUpperCase(); })).concat(GR.map(function (g) { return g.toUpperCase(); })).concat(['ACH']).concat(IT.map(function (x) { return x.label; }))); hdr(r2); r2.height = 30;
    d.addRow([]);
    T.regs.forEach(function (G) {
      G.branches.forEach(function (B) {
        B.stores.forEach(function (s) {
          var vals = [G.name, B.name, s.code, s.name].concat(IT.map(function (it) { if (!inScope(it, s.st)) return 'Tidak wajib'; var r = s.map[it.k]; return !r ? 'Belum lapor (tanpa alasan)' : r.status === 'ok' ? 'Terpasang' : 'Tidak pasang: ' + r.reason + (r.note ? ' (' + r.note + ')' : ''); }));
          var row = d.addRow(vals.concat(GR.map(function () { return null; })).concat([null]).concat(IT.map(function () { return ''; })));
          row.font = { size: 9 };
          row.eachCell({ includeEmpty: true }, function (x, n) { x.border = B4; x.alignment = { vertical: 'middle', wrapText: n > 4 && n <= 4 + nIt, horizontal: n === 3 ? 'center' : n > 4 && n <= 4 + nIt ? 'center' : 'left' }; });
          IT.forEach(function (it, j) {
            var r = s.map[it.k], x = row.getCell(5 + j);
            if (!inScope(it, s.st)) { x.font = { size: 8.5, color: { argb: 'FF94A3B8' } }; return; }
            x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: !r ? FILL.r : r.status === 'ok' ? FILL.g : FILL.a } };
            if (r && r.status === 'ok' && r.link) { var ll = row.getCell(F0 + j); ll.value = { text: 'Buka posting', hyperlink: r.link }; ll.font = { size: 9, color: { argb: 'FF1155CC' }, underline: true }; }
            if (r && r.status === 'ok' && r.file) { var lk = row.getCell(F0 + j); lk.value = { text: 'Lihat foto', hyperlink: 'https://drive.google.com/file/d/' + r.file + '/view' }; lk.font = { size: 9, color: { argb: 'FF1155CC' }, underline: true }; }
          });
          GR.forEach(function (g, i) { pc(row.getCell(P0 + i), s.sc.g[g][1] ? ratio(s.sc.g[g]) : null); }); pc(row.getCell(P0 + NG), ratio(s.sc.all));
        });
      });
    });
    setup(d, '4:5');
    /* 3. alasan */
    var a = wb.addWorksheet('Alasan tidak pasang', { views: [{ showGridLines: false }] });
    a.columns = [{ width: 12 }, { width: 14 }, { width: 8 }, { width: 32 }, { width: 22 }, { width: 34 }, { width: 30 }];
    a.addRow(['ALASAN TIDAK PASANG · ' + c.name]).font = { bold: true, size: 13, color: { argb: NAVY } };
    a.addRow([]);
    hdr(a.addRow(['REG', 'BRANCH', 'SITE', 'NAMA TOKO', 'MATERI', 'ALASAN', 'KETERANGAN']));
    T.regs.forEach(function (G) { G.branches.forEach(function (B) { B.stores.forEach(function (s) { IT.forEach(function (it) { var r = s.map[it.k]; if (r && r.status === 'no') { var w = a.addRow([G.name, B.name, s.code, s.name, it.label, r.reason, r.note]); w.font = { size: 9 }; w.eachCell({ includeEmpty: true }, function (x) { x.border = B4; x.alignment = { wrapText: true, vertical: 'top' }; }); } }); }); }); });
    setup(a, '3:3');
    var buf = await wb.xlsx.writeBuffer(), fn = 'Monitoring_Materi_' + c.name.replace(/[^\w]+/g, '_').slice(0, 40) + '_' + today() + '.xlsx';
    var bl = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), ln = document.createElement('a');
    ln.href = URL.createObjectURL(bl); ln.download = fn; document.body.appendChild(ln); ln.click(); setTimeout(function () { URL.revokeObjectURL(ln.href); ln.remove(); }, 1500);
    C.toast('Tersimpan: ' + fn, 5000);
  }

  /* ------------------------------------------------ export Excel beberapa promo: 1 sheet "Ringkasan" + 1 sheet per promo */
  var XP = { sel: null };
  function expDlg() {
    if (!XP.sel) { XP.sel = {}; var cs = MON_ST.multi ? selList() : [MON_ST.cid]; cs.forEach(function (id) { XP.sel[id] = true; }); }
    var L = campOrder(), n = L.filter(function (c) { return XP.sel[c.id]; }).length;
    var byM = {}; L.forEach(function (c) { var m = c.month || ''; (byM[m] = byM[m] || []).push(c); });
    var h = '<div class="mp-ovb mp-sd" role="dialog" aria-label="Export Excel"><div class="mp-ovh"><span>' + svg('download') + ' Export Excel pemasangan materi</span><button aria-label="Tutup" data-mpx>' + svg('x') + '</button></div><div class="mp-sdb">'
      + '<p class="small muted" style="margin:0 0 10px">Pilih materi promo yang mau di-export. Hasilnya 1 file Excel: <b>Ringkasan</b> (hasil utama untuk manajemen), <b>Regional &amp; Branch</b>, lalu <b>1 sheet per promo</b> berisi status, jumlah, dan bukti tiap materi per toko.</p>'
      + '<div class="xp-act"><button class="btn sm" data-xpall="aktif">Pilih yang aktif</button><button class="btn sm" data-xpall="semua">Pilih semua</button><button class="btn sm ghost" data-xpall="0">Kosongkan</button></div>'
      + Object.keys(byM).sort().reverse().map(function (m) {
          return '<div class="xp-m">' + esc(m ? fmtM(m) : 'Tanpa bulan') + '</div>' + byM[m].map(function (c) {
            return '<label class="xp-c' + (XP.sel[c.id] ? ' on' : '') + '"><input type="checkbox" data-xpc="' + esc(c.id) + '"' + (XP.sel[c.id] ? ' checked' : '') + '><span><b>' + esc(c.name) + '</b><small>' + (c.aktif ? 'aktif' : 'selesai') + ' · ' + (c.items || []).length + ' materi' + (c.deadline ? ' · batas ' + esc(fmtD(c.deadline)) : '') + '</small></span></label>';
          }).join('');
        }).join('')
      + '</div><div class="xp-ft"><button class="btn orange block" data-xpgo' + (n ? '' : ' disabled') + '>' + svg('download') + ' Export ' + (n ? n + ' promo' : '') + ' ke Excel</button></div></div>';
    var ov = document.querySelector('.mp-ov[data-mpxp]');
    if (!ov) { ov = document.createElement('div'); ov.className = 'mp-ov'; ov.setAttribute('data-mpxp', 1); document.body.appendChild(ov); ov.addEventListener('click', function (e) { if (e.target === ov || e.target.closest('[data-mpx]')) ov.remove(); }); }
    var sc = ov.querySelector('.mp-sdb'), top = sc ? sc.scrollTop : 0;
    ov.innerHTML = h; var sc2 = ov.querySelector('.mp-sdb'); if (sc2) sc2.scrollTop = top;
  }
  document.addEventListener('change', function (e) { var t = e.target; if (t.dataset && t.dataset.xpc) { XP.sel[t.dataset.xpc] = t.checked; expDlg(); } });
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-xpall],[data-xpgo]'); if (!t) return;
    if (t.dataset.xpall != null) { XP.sel = {}; if (t.dataset.xpall === 'aktif') active().forEach(function (c) { XP.sel[c.id] = true; }); else if (t.dataset.xpall === 'semua') camps().forEach(function (c) { XP.sel[c.id] = true; }); expDlg(); return; }
    var ids = campOrder().filter(function (c) { return XP.sel[c.id]; }).map(function (c) { return c.id; }); if (!ids.length) return;
    t.disabled = true; t.innerHTML = '<span class="spin"></span> Mengambil data ' + ids.length + ' promo…';
    Promise.all(ids.map(function (id) { return loadRekap(id, true); }))
      .then(function (Rs) { return exportMulti(Rs); })
      .then(function () { var ov = document.querySelector('.mp-ov[data-mpxp]'); if (ov) ov.remove(); })
      .catch(function (er) { C.toast(er.message || 'Gagal membuat Excel.', 6000); t.disabled = false; expDlg(); });
  });
  function sheetName(nm, used) {
    var b = String(nm || 'Promo').replace(/[\[\]:*?\/\\]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 28) || 'Promo', k = b, i = 2;
    while (used[k.toLowerCase()]) k = b.slice(0, 25) + ' (' + (i++) + ')';
    used[k.toLowerCase()] = 1; return k;
  }
  async function exportMulti(Rs) {
    C.toast('Menyiapkan Excel…', 8000);
    if (!(await needExcelJS())) throw new Error('Pembuat Excel gagal dimuat. Cek koneksi internet.');
    var wb = new window.ExcelJS.Workbook(), NAVY = 'FF073763', BLUE = 'FF1F5A94', used = { ringkasan: 1, 'regional & branch': 1 }, dt = new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' });
    var LINE = { style: 'thin', color: { argb: 'FFCBD5E1' } }, THICK = { style: 'medium', color: { argb: 'FF7A8BA3' } }, B4 = { top: LINE, left: LINE, bottom: LINE, right: LINE };
    var FILL = { g: 'FFD9F2E3', a: 'FFFFF1CC', r: 'FFFCDADA', n: 'FFF1F5F9' }, INK = { g: 'FF166534', a: 'FF854D0E', r: 'FFB91C1C', n: 'FF64748B' };
    var bg = function (x, c) { x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c } }; };
    var mid = { horizontal: 'center', vertical: 'middle', wrapText: true }, lft = { horizontal: 'left', vertical: 'middle', wrapText: true };
    var hdr = function (row, h) { row.eachCell({ includeEmpty: true }, function (x) { x.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 }; bg(x, NAVY); x.border = B4; x.alignment = mid; }); row.height = h || 30; };
    var pc = function (x, v) { x.value = v == null ? '-' : v; x.numFmt = '0%'; x.alignment = mid; bg(x, FILL[tone(v)]); x.font = { bold: true, size: 10, color: { argb: INK[tone(v)] } }; };
    var num = function (x, v) { x.value = v == null ? '-' : v; x.numFmt = '#,##0'; x.alignment = mid; };
    var url = function (x, text, u) { x.value = { text: text, hyperlink: u }; x.font = { size: 9.5, color: { argb: 'FF1155CC' }, underline: true }; };
    var setup = function (ws, rows, title) { ws.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.3, right: 0.3, top: 0.45, bottom: 0.5, header: 0.2, footer: 0.25 } }; if (rows) ws.pageSetup.printTitlesRow = rows; ws.headerFooter = { oddFooter: '&L&8 ' + String(title).replace(/&/g, '&&') + '&R&8 Hal &P / &N' }; };
    var ins = function (sc) { return sc.all[0] - sc.no; }, rIns = function (sc) { return sc && sc.all[1] ? ins(sc) / sc.all[1] : null; };      // benar-benar terpasang (tanpa yang "tidak pasang + alasan")
    var DEF = '% Terpasang = materi yang benar-benar terpasang ÷ materi wajib. % Dilapor (ACH) = terpasang + tidak pasang dengan alasan ÷ materi wajib.', WARNA = 'Hijau 90% ke atas, kuning 70–89%, merah di bawah 70%.';
    var P = Rs.map(function (R) { return { R: R, c: R.camp, T: build(R), Q: needQty(R.camp) ? R.camp.items || [] : [], sheet: sheetName(R.camp.name, used) }; });
    var anyQ = P.some(function (p) { return p.Q.length; });
    var eachStore = function (p, f) { p.T.regs.forEach(function (G) { G.branches.forEach(function (B) { B.stores.forEach(function (s) { f(s, B, G); }); }); }); };

    /* ===== 1. Ringkasan: satu halaman untuk manajemen */
    var ws = wb.addWorksheet('Ringkasan', { views: [{ showGridLines: false }] });
    ws.columns = [36, 18, 16, 12, 12, 13, 13, 13, 14, 13, 13, 13].map(function (w) { return { width: w }; });
    var S = { w: 0, ok: 0, no: 0 }; P.forEach(function (p) { var N = p.T.nat; S.w += N.all[1]; S.ok += ins(N); S.no += N.no; });
    var bel = S.w - S.ok - S.no, pr = function (v) { return pct(S.w ? v / S.w : null); };
    ws.addRow(['Laporan Pemasangan Materi Promo']).font = { bold: true, size: 18, color: { argb: NAVY } }; ws.getRow(1).height = 28;
    ws.addRow([(P.length === 1 ? P[0].c.name + ' · ' + fmtM(P[0].c.month) : P.length + ' promo') + '  ·  data per ' + dt]).font = { size: 10, color: { argb: 'FF475569' } };
    ws.addRow([]);
    var hl = ws.addRow(['Dari ' + nf(S.w) + ' pemasangan yang wajib, ' + nf(S.ok) + ' sudah terpasang (' + pr(S.ok) + '), ' + nf(S.no) + ' tidak dipasang dengan alasan (' + pr(S.no) + '), dan ' + nf(bel) + ' belum dilaporkan (' + pr(bel) + ').']);
    ws.mergeCells(4, 1, 4, 12); hl.height = 34; hl.getCell(1).font = { bold: true, size: 13, color: { argb: NAVY } }; hl.getCell(1).alignment = lft; bg(hl.getCell(1), 'FFE8EEF6');
    var note = ws.addRow([DEF + ' ' + WARNA]); note.font = { size: 9, italic: true, color: { argb: 'FF64748B' } };
    var sec = function (t) { ws.addRow([]); var x = ws.addRow([t]); x.font = { bold: true, size: 12.5, color: { argb: NAVY } }; x.height = 22; };
    var body = function (vals) { var row = ws.addRow(vals); row.height = 20; row.font = { size: 10 }; for (var i = 1; i <= vals.length; i++) { var x = row.getCell(i); x.border = B4; x.alignment = i <= 1 ? lft : mid; if (typeof vals[i - 1] === 'number') x.numFmt = '#,##0'; } return row; };
    sec('Hasil per promo');
    hdr(ws.addRow(['PROMO (klik untuk detail)', 'BULAN', 'BATAS LAPOR', 'WAJIB', 'TERPASANG', 'TIDAK PASANG', 'BELUM LAPOR', '% TERPASANG', '% DILAPOR (ACH)', 'TOKO WAJIB', 'TOKO LAPOR', 'BUKTI FOTO']));
    P.forEach(function (p) {
      var N = p.T.nat, w = body([p.c.name, fmtM(p.c.month), p.c.deadline ? fmtD(p.c.deadline) : '-', N.all[1], ins(N), N.no, N.all[1] - N.all[0], '', '', N.n, N.lapor, '-']);
      url(w.getCell(1), p.c.name, "#'" + p.sheet.replace(/'/g, "''") + "'!A1"); pc(w.getCell(8), rIns(N)); pc(w.getCell(9), ratio(N.all));
      if (p.R.folder) url(w.getCell(12), 'Buka folder', p.R.folder);
    });
    sec('Hasil per jenis materi');
    hdr(ws.addRow(['MATERI', 'JENIS MEDIA', 'SATUAN QTY', 'TOKO WAJIB', 'TERPASANG', 'TIDAK PASANG', 'BELUM LAPOR', '% TERPASANG'].concat(anyQ ? ['TOTAL QTY', 'RATA-RATA PER TOKO'] : [])));
    P.forEach(function (p) {
      var nc = anyQ ? 10 : 8;
      if (P.length > 1) { var t = ws.addRow([p.c.name]); ws.mergeCells(t.number, 1, t.number, nc); t.height = 19; var tc = t.getCell(1); tc.font = { bold: true, size: 10, color: { argb: NAVY } }; bg(tc, 'FFDCE4EF'); tc.border = B4; tc.alignment = lft; }
      (p.c.items || []).forEach(function (it) {
        var k = { w: 0, ok: 0, no: 0, nq: 0 }; eachStore(p, function (s) { if (!inScope(it, s.st)) return; k.w++; var r = s.map[it.k]; if (r) k[r.status === 'ok' ? 'ok' : 'no']++; if (s.sc.q[it.k]) k.nq++; });
        var q = p.T.nat.q[it.k] || 0, hasQ = p.Q.length;
        var w = body([it.label + (it.scope ? ' (khusus ' + it.scope + ')' : ''), it.grp || 'Offline', hasQ ? unitOf(it) : '-', k.w, k.ok, k.no, k.w - k.ok - k.no, ''].concat(anyQ ? [hasQ ? q : '-', hasQ && k.nq ? q / k.nq : '-'] : []));
        pc(w.getCell(8), k.w ? k.ok / k.w : null); if (anyQ) { w.getCell(9).font = { bold: true, size: 11, color: { argb: NAVY } }; w.getCell(10).numFmt = '0.0'; }
      });
    });
    var BR = {}, RS = {}, nRS = 0;
    P.forEach(function (p) {
      p.T.regs.forEach(function (G) { G.branches.forEach(function (B) { var o = BR[G.name + '|' + B.name] = BR[G.name + '|' + B.name] || { r: G.name, b: B.name, n: 0, w: 0, ok: 0, no: 0 }; o.n = Math.max(o.n, B.sc.n); o.w += B.sc.all[1]; o.ok += ins(B.sc); o.no += B.sc.no; }); });
      eachStore(p, function (s) { (p.c.items || []).forEach(function (it) { var r = s.map[it.k]; if (r && r.status === 'no' && inScope(it, s.st)) { RS[r.reason] = (RS[r.reason] || 0) + 1; nRS++; } }); });
    });
    var low = Object.keys(BR).map(function (k) { return BR[k]; }).filter(function (o) { return o.w && o.ok < o.w; }).sort(function (a, b) { return a.ok / a.w - b.ok / b.w || b.w - a.w; }).slice(0, 5);
    if (low.length) {
      sec('Branch yang perlu ditindaklanjuti (' + low.length + ' terendah' + (P.length > 1 ? ', gabungan semua promo' : '') + ')');
      hdr(ws.addRow(['BRANCH', 'REGIONAL', 'JUMLAH TOKO', 'WAJIB', 'TERPASANG', 'TIDAK PASANG', 'BELUM LAPOR', '% TERPASANG', '% DILAPOR (ACH)']));
      low.forEach(function (o) { var w = body([o.b, o.r, o.n, o.w, o.ok, o.no, o.w - o.ok - o.no, '', '']); pc(w.getCell(8), o.ok / o.w); pc(w.getCell(9), (o.ok + o.no) / o.w); });
    }
    if (nRS) {
      sec('Alasan tidak pasang');
      hdr(ws.addRow(['ALASAN', 'JUMLAH', 'PORSI']), 22);
      Object.keys(RS).sort(function (a, b) { return RS[b] - RS[a]; }).forEach(function (k) { var w = body([k, RS[k], RS[k] / nRS]); w.getCell(3).numFmt = '0%'; });
    }
    setup(ws, '', 'Ringkasan');
    if (ws.rowCount <= 60) ws.pageSetup.fitToHeight = 1;                            // sampai ±60 baris: muat 1 halaman

    /* ===== 2. Regional & Branch: 1 baris per branch, 1 blok kolom per promo */
    var at0 = 3; P.forEach(function (p) { p.at = at0; at0 += 3 + p.Q.length; });
    var flat = function (f) { return [].concat.apply([], P.map(f)); }, wr = wb.addWorksheet('Regional & Branch', { views: [{ state: 'frozen', ySplit: 5, xSplit: 2, showGridLines: false }] });
    wr.columns = [{ width: 14 }, { width: 18 }].concat(flat(function (p) { return [13, 12, 11].concat(p.Q.map(function () { return 14; })).map(function (w) { return { width: w }; }); }));
    wr.addRow(['Hasil per Regional & Branch']).font = { bold: true, size: 15, color: { argb: NAVY } };
    wr.addRow([DEF + (anyQ ? ' Qty = jumlah titik / posting terpasang.' : '') + ' ' + WARNA]).font = { size: 9, italic: true, color: { argb: 'FF64748B' } };
    wr.addRow([]);
    hdr(wr.addRow(['', ''].concat(flat(function (p) { return [p.c.name, '', ''].concat(p.Q.map(function () { return ''; })); }))), 28);
    hdr(wr.addRow(['REGIONAL', 'BRANCH'].concat(flat(function (p) { return ['% TERPASANG', '% DILAPOR (ACH)', '% TOKO LAPOR'].concat(p.Q.map(function (it) { return 'QTY ' + it.label + ' (' + unitOf(it) + ')'; })); }))), 44);
    var tint = function (ws2, r1, r2, c1, c2, i) { for (var r = r1; r <= r2; r++) for (var c = c1; c <= c2; c++) bg(ws2.getCell(r, c), i % 2 ? BLUE : NAVY); };
    P.forEach(function (p, i) { var e = p.at + 2 + p.Q.length; tint(wr, 4, 5, p.at, e, i); wr.mergeCells(4, p.at, 4, e); });
    var regs = [], brs = {};
    P.forEach(function (p) { p.T.regs.forEach(function (G) { if (regs.indexOf(G.name) < 0) regs.push(G.name); G.branches.forEach(function (B) { var a = brs[G.name] = brs[G.name] || []; if (a.indexOf(B.name) < 0) a.push(B.name); }); }); });
    var srt = function (a, b) { var ra = /^REG/i.test(a) ? 0 : 1, rb = /^REG/i.test(b) ? 0 : 1; return ra - rb || a.localeCompare(b, 'id', { numeric: true }); };
    regs.sort(srt);
    var line = function (a, b, get, lvl) {
      var r = wr.addRow([a, b]); r.height = lvl === 0 ? 22 : 18;
      for (var n = 1; n < at0; n++) { var x = r.getCell(n); x.border = B4; x.alignment = n <= 2 ? lft : mid; x.font = { bold: lvl < 2, size: lvl === 0 ? 11 : 10 }; if (lvl < 2) bg(x, lvl === 0 ? 'FFDCE4EF' : 'FFEEF2F8'); }
      P.forEach(function (p) {
        var sc = get(p), has = sc && sc.all[1]; pc(r.getCell(p.at), has ? rIns(sc) : null); pc(r.getCell(p.at + 1), has ? ratio(sc.all) : null); pc(r.getCell(p.at + 2), sc && sc.n ? sc.lapor / sc.n : null);
        p.Q.forEach(function (it, j) { num(r.getCell(p.at + 3 + j), has ? sc.q[it.k] || 0 : null); });
        r.getCell(p.at).border = { top: LINE, bottom: LINE, right: LINE, left: THICK };
      });
    };
    line('NASIONAL', '', function (p) { return p.T.nat; }, 0);
    regs.forEach(function (rn) {
      var gOf = function (p) { return p.T.regs.filter(function (x) { return x.name === rn; })[0]; };
      line(rn, 'Total ' + rn, function (p) { var g = gOf(p); return g && g.sc; }, 1);
      (brs[rn] || []).sort(srt).forEach(function (bn) { line(rn, bn, function (p) { var g = gOf(p), b = g && g.branches.filter(function (x) { return x.name === bn; })[0]; return b && b.sc; }, 2); });
    });
    setup(wr, '4:5', 'Regional & Branch');

    /* ===== 3. satu sheet per promo: tiap materi = 1 blok (Status · Qty · Bukti / alasan) */
    P.forEach(function (p) {
      var c = p.c, T = p.T, N = T.nat, IT = c.items || [], GR = T.groups.length > 1 ? T.groups : [], W = p.Q.length ? 3 : 2, M0 = 7 + GR.length, last = M0 + IT.length * W - 1;      // M0 = kolom materi pertama
      var d = wb.addWorksheet(p.sheet, { views: [{ state: 'frozen', ySplit: 6, xSplit: 4, showGridLines: false }] }), raw = rawOf(c);
      d.columns = [9, 14, 8, 30, 13, 12].concat(GR.map(function () { return 11; })).concat([].concat.apply([], IT.map(function () { return W === 3 ? [14, 8, 25] : [14, 25]; }))).map(function (w) { return { width: w }; });
      d.addRow([c.name + ' · ' + fmtM(c.month) + (c.deadline ? ' · batas lapor ' + fmtD(c.deadline) : '')]).font = { bold: true, size: 15, color: { argb: NAVY } };
      d.addRow([pct(rIns(N)) + ' terpasang · ' + pct(ratio(N.all)) + ' dilapor · ' + N.lapor + ' dari ' + N.n + ' toko sudah lapor · ' + N.full + ' toko lengkap   (data per ' + dt + ')']).font = { bold: true, size: 11 };
      d.addRow(['Hijau = terpasang, kuning = tidak pasang dengan alasan, merah = belum lapor. Bukti: klik untuk membuka foto / posting.']).font = { size: 9, italic: true, color: { argb: 'FF64748B' } };
      var r4 = d.addRow([]);
      if (raw) url(r4.getCell(1), 'Buka materi mentahan', raw.url);
      var one = function (f) { return [].concat.apply([], IT.map(f)); }, sub = W === 3 ? ['STATUS', 'QTY', 'BUKTI / ALASAN'] : ['STATUS', 'BUKTI / ALASAN'];
      hdr(d.addRow(['TOKO', '', '', '', 'HASIL TOKO', ''].concat(GR.map(function () { return ''; })).concat(one(function (it) { return [it.label.toUpperCase() + ' (' + (it.grp || 'Offline') + (W === 3 ? ', ' + unitOf(it) : '') + ')' + (it.scope ? ' khusus ' + it.scope : '')].concat(sub.slice(1).map(function () { return ''; })); }))), 30);
      hdr(d.addRow(['REG', 'BRANCH', 'SITE', 'NAMA TOKO', '% TERPASANG', '% DILAPOR'].concat(GR.map(function (g) { return '% ' + g.toUpperCase(); })).concat(one(function () { return sub; }))), 30);
      IT.forEach(function (it, j) { tint(d, 5, 6, M0 + j * W, M0 + j * W + W - 1, j + 1); d.mergeCells(5, M0 + j * W, 5, M0 + j * W + W - 1); });
      d.mergeCells(5, 1, 5, 4); d.mergeCells(5, 5, 5, M0 - 1);
      eachStore(p, function (st, B, G) {
        var row = d.addRow([G.name, B.name, st.code, st.name]), hi = 18, n;
        for (n = 1; n <= last; n++) { var y = row.getCell(n); y.border = B4; y.font = { size: 10 }; y.alignment = n === 2 || n === 4 || n === 1 ? lft : mid; }
        pc(row.getCell(5), rIns(st.sc)); pc(row.getCell(6), ratio(st.sc.all)); GR.forEach(function (g, i) { pc(row.getCell(7 + i), st.sc.g[g][1] ? ratio(st.sc.g[g]) : null); });
        IT.forEach(function (it, j) {
          var r = st.map[it.k], a = M0 + j * W, x = row.getCell(a), b = row.getCell(a + W - 1), t = !r ? 'r' : r.status === 'ok' ? 'g' : 'a';
          x.border = { top: LINE, bottom: LINE, right: LINE, left: THICK };
          if (!inScope(it, st.st)) { x.value = 'Tidak wajib'; for (n = a; n < a + W; n++) { bg(row.getCell(n), FILL.n); row.getCell(n).font = { size: 9.5, color: { argb: INK.n } }; } return; }
          x.value = !r ? 'Belum lapor' : r.status === 'ok' ? 'Terpasang' : 'Tidak pasang'; bg(x, FILL[t]); x.font = { bold: true, size: 10, color: { argb: INK[t] } };
          if (W === 3) { var qx = row.getCell(a + 1); if (st.sc.q[it.k]) num(qx, st.sc.q[it.k]); qx.font = { bold: true, size: 11, color: { argb: NAVY } }; }
          b.alignment = lft; if (!r) return;
          if (r.status === 'ok') { var tm = r.at ? ' (' + fmtT(r.at) + ')' : ''; if (r.file) url(b, 'Lihat foto' + tm, 'https://drive.google.com/file/d/' + r.file + '/view'); else if (r.link) url(b, 'Buka posting' + tm, r.link); }
          else { b.value = r.reason + (r.note ? ' (' + r.note + ')' : ''); b.font = { size: 9.5 }; hi = Math.max(hi, 14 * Math.ceil(b.value.length / 24)); }
        });
        row.height = hi;
      });
      var end = Math.max(7, d.lastRow.number);
      if (W === 3) {                                   // baris 4: total qty, ikut berubah saat difilter
        r4.getCell(4).value = 'TOTAL QTY';
        IT.forEach(function (it, j) { var x = r4.getCell(M0 + 1 + j * W), L = x.address.replace(/\d+/g, ''); x.value = { formula: 'SUBTOTAL(9,' + L + '7:' + L + end + ')', result: N.q[it.k] || 0 }; x.numFmt = '#,##0'; x.font = { bold: true, size: 12, color: { argb: NAVY } }; x.alignment = mid; });
        r4.getCell(4).font = { bold: true, size: 11, color: { argb: NAVY } }; r4.getCell(4).alignment = { horizontal: 'right' }; r4.height = 20;
      }
      d.autoFilter = { from: { row: 6, column: 1 }, to: { row: 6, column: last } };
      setup(d, '5:6', c.name);
    });
    wb.eachSheet(function (s) { s.eachRow(function (r) { r.eachCell({ includeEmpty: true }, function (x) { x.font = Object.assign({}, x.font, { name: 'Calibri' }); }); }); });
    var buf = await wb.xlsx.writeBuffer(), fn = 'Monitoring_Materi_' + (P.length === 1 ? P[0].c.name.replace(/[^\w]+/g, '_').slice(0, 40) : P.length + '_promo') + '_' + today() + '.xlsx';
    var bl = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), ln = document.createElement('a');
    ln.href = URL.createObjectURL(bl); ln.download = fn; document.body.appendChild(ln); ln.click(); setTimeout(function () { URL.revokeObjectURL(ln.href); ln.remove(); }, 1500);
    C.toast('Tersimpan: ' + fn, 5000);
  }

  /* ================================================= SCREENSHOT REKAP
     Nasional → baris Nasional + semua Regional + Branch
     Regional → Regional terpilih + Branch-nya
     Branch   → Branch terpilih + Toko-nya                                     */
  var SH = { lvl: 'reg', reg: null, br: {}, open: {}, split: '', kurang: false, alasan: true, cids: null, multi: 'gabung', isi: 'rekap' };
  function loadSel() { selCids().forEach(function (cid) { if (!REKAP[cid]) loadRekap(cid).then(function () { if (document.querySelector('.mp-ov[data-mpsd]')) shotDlg(); }, function () {}); }); }
  function selCids() { return camps().filter(function (c) { return SH.cids && SH.cids[c.id]; }).map(function (c) { return c.id; }); }
  function campOrder() { return camps().slice().sort(function (a, b) { return (b.aktif ? 1 : 0) - (a.aktif ? 1 : 0) || String(b.month || '').localeCompare(String(a.month || '')) || String(a.name).localeCompare(String(b.name)); }); }
  var LV = [['nat', 'Nasional', 'Nasional + Regional + Branch'], ['reg', 'Regional', 'Regional terpilih + Branch'], ['branch', 'Branch', 'Branch terpilih + Toko']];
  function sumSc(list, GR) {
    var t = { g: {}, all: [0, 0], n: 0, lapor: 0, full: 0, q: {} }; GR.forEach(function (g) { t.g[g] = [0, 0]; });
    list.forEach(function (s) { GR.forEach(function (g) { t.g[g][0] += s.g[g][0]; t.g[g][1] += s.g[g][1]; }); t.all[0] += s.all[0]; t.all[1] += s.all[1]; t.n += s.n; t.lapor += s.lapor; t.full += s.full; });
    return t;
  }
  function needShot() {
    if (window.Shot) return Promise.resolve(true);
    return new Promise(function (res) { var s = document.createElement('script'); s.src = 'shot.js?v=31'; s.onload = function () { res(!!window.Shot); }; s.onerror = function () { res(false); }; document.head.appendChild(s); });
  }
  function shotDlg() {
    var R = REKAP[MON_ST.cid]; if (!R) return;
    var T = build(R);
    if (SH._fresh) { SH._fresh = false; SH.cid = null; }
    if (!SH.reg || SH.cid !== R.camp.id) { SH.cid = R.camp.id; SH.reg = {}; SH.br = {}; SH.cids = {}; SH.txt = false; }   // belum ada yang dicentang: pengguna memilih sendiri
    var L = SH.lvl, CS = selCids(), multi = CS.length > 1;
    var h = '<div class="mp-ovb mp-sd" role="dialog" aria-label="Screenshot rekap"><div class="mp-ovh"><span>' + svg('camera') + ' Screenshot & reminder WA' + (multi ? ' · ' + CS.length + ' promo' : ' · ' + esc(R.camp.name)) + '</span><button aria-label="Tutup" data-mpx>' + svg('x') + '</button></div><div class="mp-sdb">'
      + '<h4>1. Pilih promo <button class="lnk" data-shc="aktif">Semua yang aktif</button> · <button class="lnk" data-shc="ini">Promo yang sedang dibuka</button> · <button class="lnk" data-shc="0">Kosongkan</button></h4>' + (CS.length ? '' : '<p class="mp-need">Centang minimal 1 promo.</p>') + '<div class="mp-pc">'
      + campOrder().map(function (c) {
          var on = !!SH.cids[c.id], Rc = REKAP[c.id], sc = Rc ? build(Rc).nat : null;
          return '<label class="' + (on ? 'on' : '') + '"><input type="checkbox" data-shcid="' + esc(c.id) + '"' + (on ? ' checked' : '') + '><span><b>' + esc(c.name) + '</b><small>' + esc(fmtM(c.month)) + (c.deadline ? ' · batas ' + esc(fmtD(c.deadline)) : '') + (c.aktif ? '' : ' · selesai') + '</small></span>'
            + '<i class="t-' + (sc ? tone(ratio(sc.all)) : 'n') + '">' + (sc ? pct(ratio(sc.all)) : on ? '<span class="spin"></span>' : '') + '</i></label>';
        }).join('') + '</div>'
      + '<h4>2. Isi gambar</h4><div class="mp-lv mp-lv2">' + [['rekap', 'Progress %', 'Persentase per nasional / regional / branch / toko'], ['tagih', 'Daftar toko belum 100%', 'Untuk menagih toko: dikelompokkan per branch, ringkas & bisa banyak promo']].map(function (x) { return '<label class="' + (SH.isi === x[0] ? 'on' : '') + '"><input type="radio" name="mpisi" value="' + x[0] + '"' + (SH.isi === x[0] ? ' checked' : '') + '><span><b>' + x[1] + '</b><small>' + x[2] + '</small></span></label>'; }).join('') + '</div>'
      + (multi && SH.isi !== 'tagih' ? '<h4>Bentuk gambar</h4><div class="mp-lv mp-lv2">' + [['gabung', '1 ringkasan gabungan', 'Tabel perbandingan: kolom = promo, isi = % sudah lapor'], ['pisah', 'Detail per promo', 'Tiap promo gambar sendiri (seperti screenshot biasa)']].map(function (x) { return '<label class="' + (SH.multi === x[0] ? 'on' : '') + '"><input type="radio" name="mpmulti" value="' + x[0] + '"' + (SH.multi === x[0] ? ' checked' : '') + '><span><b>' + x[1] + '</b><small>' + x[2] + '</small></span></label>'; }).join('') + '</div>' : '')
      + '<h4>3. ' + (SH.isi === 'tagih' ? 'Area' : 'Level') + '</h4><div class="mp-lv">' + (SH.isi === 'tagih' ? [['nat', 'Nasional', 'Semua toko'], ['reg', 'Regional', 'Pilih regional'], ['branch', 'Branch', 'Pilih branch']] : LV).map(function (x) { return '<label class="' + (L === x[0] ? 'on' : '') + '"><input type="radio" name="mplv" value="' + x[0] + '"' + (L === x[0] ? ' checked' : '') + '><span><b>' + x[1] + '</b><small>' + x[2] + '</small></span></label>'; }).join('') + '</div>';
    if (L === 'reg') {
      h += '<h4>4. Pilih regional <button class="lnk" data-shall="1">Semua</button> · <button class="lnk" data-shall="0">Kosongkan</button></h4><div class="mp-ar">'
        + T.regs.map(function (G) { return '<div class="mp-arg"><div class="mp-arr"><label><input type="checkbox" data-shreg="' + esc(G.name) + '"' + (SH.reg[G.name] ? ' checked' : '') + '><b>' + esc(G.name) + '</b><small>' + G.branches.length + ' branch · ' + G.sc.n + ' toko</small></label></div></div>'; }).join('') + '</div>';
    } else if (L === 'branch') {
      h += '<h4>4. Pilih branch <button class="lnk" data-shall="1">Semua</button> · <button class="lnk" data-shall="0">Kosongkan</button></h4><div class="mp-ar">'
        + T.regs.map(function (G) {
          var nb = G.branches.filter(function (B) { return SH.br[G.name + '|' + B.name]; }).length, op = true;
          var cb = nb === G.branches.length ? ' checked' : '', mid = nb && nb < G.branches.length;
          return '<div class="mp-arg"><div class="mp-arr"><label><input type="checkbox" data-shreg="' + esc(G.name) + '"' + cb + (mid ? ' data-mid' : '') + '><b>' + esc(G.name) + '</b><small>' + G.sc.n + ' toko</small></label>'
            + '<span class="mp-nb">' + nb + '/' + G.branches.length + ' branch</span></div>'
            + (op ? '<div class="mp-arb">' + G.branches.map(function (B) { var k = G.name + '|' + B.name; return '<label><input type="checkbox" data-shbr="' + esc(k) + '"' + (SH.br[k] ? ' checked' : '') + '>' + esc(B.name) + ' <small>' + B.sc.n + '</small></label>'; }).join('') + '</div>' : '') + '</div>';
        }).join('') + '</div>';
    }
    var sp = L === 'branch' ? [['', 'Tidak, 1 gambar'], ['br', '1 gambar per branch (disarankan)']] : [['', 'Tidak, 1 gambar'], ['reg', '1 gambar per regional']];
    if (SH.isi === 'tagih') h += '<p class="mp-hint">Gambar dibuat ringkas: toko dikelompokkan per branch dalam beberapa kolom. Kalau tokonya banyak, otomatis dipecah jadi beberapa gambar.</p>';
    else h += '<h4>Pilihan</h4><div class="mp-op">'
      + '<label class="mp-sel">Pisah gambar <select class="inp" data-shsplit>' + sp.map(function (o) { return '<option value="' + o[0] + '"' + (SH.split === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>'
      + (L === 'branch' ? '<label class="mp-kur' + (SH.kurang ? ' on' : '') + '"><input type="checkbox" data-shopt="kurang"' + (SH.kurang ? ' checked' : '') + '><span><b>Tampilkan hanya toko yang BELUM 100%</b><small>Cocok untuk menagih toko yang belum lapor / belum lengkap</small></span></label>' : '')
      + (multi && SH.multi === 'gabung' ? '' : '<label><input type="checkbox" data-shopt="alasan"' + (SH.alasan ? ' checked' : '') + '>Sertakan ringkasan alasan tidak pasang</label>') + '</div>';
    if (SH.txt) {
      var tx = SH.isi === 'tagih' ? waTagih() : waMulti();
      h += '<div class="mp-wa" id="mpWa"><h4>Teks reminder WA <small>' + tx.n + ' toko belum 100% · bisa diedit sebelum disalin</small></h4>'
        + (tx.n ? '<textarea class="inp" rows="12" data-watxt>' + esc(tx.text) + '</textarea><div class="mp-wab"><button class="btn primary" data-wacopy>' + svg('check') + 'Salin teks</button><button class="btn" data-wasend>' + svg('ext') + 'Kirim ke WhatsApp</button></div>'
               : '<div class="nt-e">✅ Semua toko di area terpilih sudah 100%. Tidak ada yang perlu ditagih.</div>') + '</div>';
    }
    h += '</div><div class="mp-sdf"><button class="btn" data-shtxt>' + svg('memo') + (SH.txt ? 'Perbarui teks WA' : 'Teks reminder WA') + '</button><button class="btn primary" data-shgo>' + svg('camera') + 'Buat screenshot</button></div></div>';
    var ov = document.querySelector('.mp-ov[data-mpsd]');
    if (!ov) { ov = document.createElement('div'); ov.className = 'mp-ov'; ov.setAttribute('data-mpsd', 1); document.body.appendChild(ov); ov.addEventListener('click', function (e) { if (e.target === ov || e.target.closest('[data-mpx]')) ov.remove(); }); }
    var keep = ov.querySelector('.mp-sdb'), y = keep ? keep.scrollTop : 0;
    ov.innerHTML = h;
    ov.querySelectorAll('[data-mid]').forEach(function (x) { x.indeterminate = true; });
    if (y) ov.querySelector('.mp-sdb').scrollTop = y;
  }
  /* regs = [{name,_all,branches:[B]}] · totalAll = pilihan mencakup seluruh nasional */
  function reasonsHtml(brs) {
    var rs = {}; brs.forEach(function (B) { B.stores.forEach(function (s) { Object.keys(s.map).forEach(function (k) { var r = s.map[k]; if (r.status === 'no') rs[r.reason] = (rs[r.reason] || 0) + 1; }); }); });
    var K = Object.keys(rs).sort(function (a, b) { return rs[b] - rs[a]; });
    return K.length ? '<div class="mp-rs"><h4>Alasan tidak pasang</h4>' + K.map(function (k) { return '<div><span>' + esc(k) + '</span><b>' + rs[k] + '</b></div>'; }).join('') + '</div>' : '';
  }
  function reportCompact(R, T, regs, totalAll) {
    var c = R.camp, GR = T.groups, brs = [].concat.apply([], regs.map(function (G) { return G.branches; }));
    var scope = totalAll ? T.nat : sumSc(brs.map(function (B) { return B.sc; }), GR);
    var vals = function (sc) { return GR.map(function (g) { return sc.g[g][1] ? ratio(sc.g[g]) : null; }).concat([ratio(sc.all)]); };
    return compactHtml({
      small: fmtM(c.month) + (c.deadline ? ' · batas lapor ' + fmtD(c.deadline) : ''), title: c.name,
      label: totalAll ? 'Nasional' : regs.map(function (G) { return G.name; }).join(' · '),
      kpis: [{ lab: 'Sudah lapor', v: ratio(scope.all), sub: scope.lapor + '/' + scope.n + ' toko' }].concat(GR.map(function (g) { return { lab: esc(g), v: scope.g[g][1] ? ratio(scope.g[g]) : null }; })),
      cols: GR.map(esc).concat(['ACH']),
      nat: (regs.length > 1 || totalAll) ? { n: scope.lapor + '/' + scope.n, vals: vals(scope) } : null,
      regs: regs.map(function (G) { var sc = sumSc(G.branches.map(function (B) { return B.sc; }), GR); return { name: G.name, n: sc.lapor + '/' + sc.n, vals: vals(sc), rows: G.branches.map(function (B) { return { name: B.name, n: B.sc.lapor + '/' + B.sc.n, vals: vals(B.sc) }; }) }; }),
      extra: SH.alasan ? reasonsHtml(brs) : '',
      foot: 'angka kecil = toko sudah lapor / jumlah toko · % = sudah lapor ÷ materi wajib (tidak pasang + alasan dihitung sudah lapor)'
    });
  }
  function reportHtml(R, T, regs, totalAll) {
    var c = R.camp, GR = T.groups, L = SH.lvl;
    var brs = [].concat.apply([], regs.map(function (G) { return G.branches; }));
    var scope = totalAll ? T.nat : sumSc(brs.map(function (B) { return B.sc; }), GR);
    var pc = function (v) { return '<td class="mp-p t-' + tone(v) + '"><span style="--w:' + (v == null ? 0 : Math.min(100, v * 100)) + '%">' + pct(v) + '</span></td>'; };
    var cells = function (sc) { return GR.map(function (g) { return pc(sc.g[g][1] ? ratio(sc.g[g]) : null); }).join('') + pc(ratio(sc.all)); };
    var row = function (cls, lab, sc) { return '<tr class="' + cls + '"><th>' + lab + '</th><td class="mp-n">' + sc.lapor + '/' + sc.n + '</td>' + cells(sc) + '</tr>'; };
    var label = totalAll ? 'Nasional' : L === 'branch' ? regs.map(function (G) { return G.name + ': ' + G.branches.map(function (B) { return B.name; }).join(', '); }).join(' · ') : regs.map(function (G) { return G.name; }).join(' · ');
    var h = '<div class="mpr"><div class="mpr-t"><small>' + esc(fmtM(c.month)) + (c.deadline ? ' · batas lapor ' + esc(fmtD(c.deadline)) : '') + '</small><b>' + esc(c.name) + '</b><span>' + esc(label) + '</span></div>'
      + '<div class="mp-kpi" style="--n:' + (GR.length + 2) + '"><div class="k t-' + tone(ratio(scope.all)) + '"><small>Sudah lapor</small><b>' + pct(ratio(scope.all)) + '</b></div>'
      + GR.map(function (g) { var v = scope.g[g][1] ? ratio(scope.g[g]) : null; return '<div class="k t-' + tone(v) + '"><small>' + esc(g) + '</small><b>' + pct(v) + '</b></div>'; }).join('')
      + '<div class="k"><small>Toko lapor</small><b>' + scope.lapor + '<span>/' + scope.n + '</span></b></div></div>';
    h += '<table class="mp-t"><thead><tr><th>' + (L === 'branch' ? 'Branch / Toko' : 'Regional / Branch') + '</th><th>Lapor</th>' + GR.map(function (g) { return '<th>' + esc(g) + '</th>'; }).join('') + '<th>ACH</th></tr></thead><tbody>';
    // baris total: nasional selalu; regional/branch hanya kalau memilih lebih dari satu
    if (L === 'nat') h += row('nat', 'NASIONAL', scope);
    else if ((L === 'reg' ? regs.length : brs.length) > 1) h += row('nat', totalAll ? 'NASIONAL' : 'TOTAL TERPILIH', scope);
    if (L !== 'branch') regs.forEach(function (G) {
      h += row('reg', esc(G.name), sumSc(G.branches.map(function (B) { return B.sc; }), GR));
      G.branches.forEach(function (B) { h += row('br', esc(B.name), B.sc); });
    });
    else regs.forEach(function (G) {
      G.branches.forEach(function (B) {
        h += row('reg', esc(B.name) + ' <small>' + esc(G.name) + '</small>', B.sc);
        B.stores.filter(function (s) { return !SH.kurang || ratio(s.sc.all) < 1; }).forEach(function (s) {
          var chips = itemsFor(c, s.st).map(function (it) { var r = s.map[it.k]; return !r ? '<span class="mp-ch r">✕</span>' : r.status === 'ok' ? '<span class="mp-ch g">' + (r.link ? '🔗' : '✓') + '</span>' : '<span class="mp-ch a">!</span>'; }).join('');
          h += '<tr class="mp-st' + (s.sc.lapor ? '' : ' belum') + '"><th><b>' + esc(s.code) + '</b> ' + esc(String(s.name).replace(/^EIGER\s+/i, '')) + '<div class="mp-chs">' + chips + '</div></th><td class="mp-n">' + s.sc.lapor + '/' + s.sc.need + '</td>' + cells(s.sc) + '</tr>';
        });
      });
    });
    h += '</tbody></table>';
    if (SH.alasan) {
      var rs = {}; brs.forEach(function (B) { B.stores.forEach(function (s) { Object.keys(s.map).forEach(function (k) { var r = s.map[k]; if (r.status === 'no') rs[r.reason] = (rs[r.reason] || 0) + 1; }); }); });
      var K = Object.keys(rs).sort(function (a, b) { return rs[b] - rs[a]; });
      if (K.length) h += '<div class="mp-rs"><h4>Alasan tidak pasang</h4>' + K.map(function (k) { return '<div><span>' + esc(k) + '</span><b>' + rs[k] + '</b></div>'; }).join('') + '</div>';
    }
    h += '<p class="mp-leg">' + (L === 'branch' ? '<span class="mp-ch g">✓</span> terpasang <span class="mp-ch a">!</span> tidak pasang + alasan <span class="mp-ch r">✕</span> belum lapor · ' : '') + '% = sudah lapor ÷ materi wajib (tidak pasang + alasan dihitung sudah lapor)</p></div>';
    return h;
  }
  function selRegs(T) {
    var L = SH.lvl;
    return T.regs.filter(function (G) { return L === 'nat' || SH.reg[G.name] || L === 'branch'; }).map(function (G) {
      return { name: G.name, _all: G.branches.length, branches: G.branches.filter(function (B) { return L !== 'branch' || SH.br[G.name + '|' + B.name]; }) };
    }).filter(function (G) { return G.branches.length; });
  }
  /* teks reminder WA: toko belum 100% di area terpilih, dikelompokkan per branch */
  function waText(R, T) {
    var c = R.camp, regs = selRegs(T), n = 0, body = [];
    regs.forEach(function (G) { G.branches.forEach(function (B) {
      var L = B.stores.filter(function (s) { return s.sc.need && ratio(s.sc.all) < 1; });
      if (!L.length) return; n += L.length;
      body.push('*' + G.name + ' · ' + B.name + '*');
      L.forEach(function (s) { body.push(s.code + ' ' + String(s.name).replace(new RegExp('^' + s.code + '\\s*-?\\s*'), '').replace(/^EIGER\s+/i, '') + ' - ' + Math.floor(ratio(s.sc.all) * 100) + '%' + (s.sc.lapor ? '' : ' (belum lapor)')); });
      body.push('');
    }); });
    var web = new URL('./', location.href).href.replace(/\/$/, '');
    var dl = c.deadline ? daysTo(c.deadline) : null;
    var text = 'Rekap pemasangan materi *' + c.name + '* yang belum 100% sebagai berikut:'
      + (c.deadline ? '\n_Batas lapor: ' + fmtD(c.deadline) + (dl == null ? '' : dl > 0 ? ' (' + dl + ' hari lagi)' : dl === 0 ? ' (HARI INI)' : ' (sudah lewat ' + (-dl) + ' hari)') + '_' : '')
      + '\n\n' + body.join('\n')
      + '\nHarap segera menyelesaikannya pada web ' + web
      + '\n\nToko yang sudah selesai mohon balas ✅ di grup ini. Terima kasih 🙏';
    return { n: n, text: text };
  }
  /* beberapa promo: teks WA digabung (per promo) */
  function waMulti() {
    var CS = selCids(), out = [], n = 0;
    CS.forEach(function (cid) { var Rc = REKAP[cid]; if (!Rc) return; var t = waText(Rc, build(Rc)); if (t.n) { n += t.n; out.push(t.text); } });
    if (out.length > 1) out = out.map(function (t) { return t.replace(/\n\nHarap segera[\s\S]*$/, ''); }).concat(['Harap segera menyelesaikannya pada web ' + new URL('./', location.href).href.replace(/\/$/, '') + '\n\nToko yang sudah selesai mohon balas ✅ di grup ini. Terima kasih 🙏']);
    return { n: n, text: out.join('\n\n') };
  }
  /* ------- tampilan ringkas (melebar, tidak memanjang): kartu per regional dalam beberapa kolom
     o = { small, title, label, kpis:[{lab,v,sub}], cols:[label], regs:[{name, vals:[v], n, rows:[{name, vals:[v], n}]}], foot } */
  function compactLayout(nCols, nRegs) { var cw = 150 + 56 * nCols, k = Math.max(1, Math.min(nRegs, Math.floor(1360 / cw), 4)); return { k: k, w: Math.max(760, k * cw + (k - 1) * 14 + 48) }; }
  function compactHtml(o) {
    // satu tabel ke bawah, baris rapat (angka lapor sebaris), kolom = jenis materi / promo
    var chip = function (v) { return '<td><span class="cp t-' + tone(v) + '">' + pct(v) + '</span></td>'; };
    var nc = o.cols.length, w = Math.max(640, Math.min(1200, 300 + 92 * nc));
    var h = '<div class="mpr cmv"><div class="mpr-t"><small>' + esc(o.small) + '</small><b>' + esc(o.title) + '</b><span>' + esc(o.label) + '</span></div>'
      + '<div class="cmp-k">' + o.kpis.map(function (k) { return '<div class="t-' + tone(k.v) + '"><span>' + k.lab + '</span><b>' + pct(k.v) + '</b>' + (k.sub ? '<small>' + k.sub + '</small>' : '') + '</div>'; }).join('') + '</div>'
      + '<table class="cmv-t"><thead><tr><th>Regional / Branch</th>' + o.cols.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr></thead><tbody>';
    if (o.nat) h += '<tr class="n"><th>NASIONAL' + (o.nat.n ? '<small>' + o.nat.n + '</small>' : '') + '</th>' + o.nat.vals.map(chip).join('') + '</tr>';
    o.regs.forEach(function (G) {
      h += '<tr class="r"><th>' + esc(G.name) + (G.n ? '<small>' + G.n + '</small>' : '') + '</th>' + G.vals.map(chip).join('') + '</tr>';
      h += G.rows.map(function (B) { return '<tr><th>' + esc(B.name) + (B.n ? '<small>' + B.n + '</small>' : '') + '</th>' + B.vals.map(chip).join('') + '</tr>'; }).join('');
    });
    h += '</tbody></table>' + (o.extra || '') + '<p class="mp-leg">' + o.foot + '</p></div>';
    return { html: h, w: w };
  }
  /* gambar tidak terlalu panjang: tabel dipecah per maks. `max` baris, judul & kolom diulang */
  function paginate(html, max) {
    var d = document.createElement('div'); d.innerHTML = html;
    var tb = d.querySelector('tbody'); if (!tb) return [html];
    var rows = Array.prototype.slice.call(tb.children); if (rows.length <= max) return [html];
    var n = Math.ceil(rows.length / max), per = Math.ceil(rows.length / n), out = [];
    for (var k = 0; k < n; k++) {
      var c = d.cloneNode(true), b = c.querySelector('tbody'); b.innerHTML = '';
      rows.slice(k * per, (k + 1) * per).forEach(function (r) { b.appendChild(r.cloneNode(true)); });
      var sm = c.querySelector('.mpr-t small'); if (sm) sm.textContent += ' · bagian ' + (k + 1) + '/' + n;
      if (k > 0) c.querySelectorAll('.mp-kpi').forEach(function (x) { x.remove(); });
      if (k < n - 1) c.querySelectorAll('.mp-rs,.mp-leg').forEach(function (x) { x.remove(); });
      out.push(c.innerHTML);
    }
    return out;
  }
  /* ------- daftar toko belum 100% (bisa banyak promo): per branch, ringkas, multi kolom */
  function promoSet(CS) {
    return CS.map(function (cid, i) {
      var Rc = REKAP[cid], T = build(Rc), idx = { br: {}, st: {} };
      T.regs.forEach(function (G) { G.branches.forEach(function (B) { idx.br[G.name + '|' + B.name] = B; B.stores.forEach(function (st) { idx.st[st.code] = st; }); }); });
      return { c: camps().filter(function (x) { return x.id === cid; })[0] || Rc.camp, T: T, idx: idx, tag: CS.length > 1 ? String.fromCharCode(65 + i) : '' };
    });
  }
  function tagihData(CS) {
    var P = promoSet(CS), regs = selRegs(P[0].T), groups = [], n = 0;
    regs.forEach(function (G) { G.branches.forEach(function (B) {
      var k = G.name + '|' + B.name, codes = {}, order = [];
      P.forEach(function (p) { var b = p.idx.br[k]; if (b) b.stores.forEach(function (st) { if (!codes[st.code]) { codes[st.code] = st; order.push(st.code); } }); });
      var rows = [];
      order.forEach(function (code) {
        var vals = P.map(function (p) { var st = p.idx.st[code]; if (!st || !st.sc.need) return null; return { v: ratio(st.sc.all), lapor: st.sc.lapor, need: st.sc.need }; });
        if (!vals.some(function (x) { return x && x.v < 1; })) return;
        var st = codes[code];
        rows.push({ code: code, name: String(st.name).replace(new RegExp('^' + code + '\\s*-?\\s*'), '').replace(/^EIGER\s+(Store|ST)?\s*/i, ''), vals: vals, worst: Math.min.apply(null, vals.filter(Boolean).map(function (x) { return x.v; })) });
      });
      rows.sort(function (a, b) { return a.worst - b.worst || a.code.localeCompare(b.code); });
      if (rows.length) { groups.push({ reg: G.name, br: B.name, rows: rows }); n += rows.length; }
    }); });
    var allSel = SH.lvl === 'nat' || (regs.length === P[0].T.regs.length && regs.every(function (G) { return G.branches.length === G._all; }));
    var label = allSel ? 'Nasional' : SH.lvl === 'branch' ? regs.map(function (G) { return G.name + ': ' + G.branches.map(function (B) { return B.name; }).join(', '); }).join(' · ') : regs.map(function (G) { return G.name; }).join(' · ');
    return { P: P, groups: groups, n: n, label: label };
  }
  // bagi blok-blok branch ke halaman (gambar) supaya tidak terlalu panjang
  function tagihPages(D) {
    var units = D.groups.reduce(function (a, g) { return a + g.rows.length + 2; }, 0), cols = units <= 26 ? 2 : 3, cap = cols * 24, MAXB = 22;
    var blocks = [];
    D.groups.forEach(function (g) { for (var i = 0; i < g.rows.length; i += MAXB) blocks.push({ reg: g.reg, br: g.br, rows: g.rows.slice(i, i + MAXB), cont: i > 0, total: g.rows.length }); });
    var pages = [], cur = [], u = 0;
    blocks.forEach(function (b) { var w = b.rows.length + 2; if (cur.length && u + w > cap) { pages.push(cur); cur = []; u = 0; } cur.push(b); u += w; });
    if (cur.length) pages.push(cur);
    return { pages: pages, cols: cols };
  }
  function tagihHtml(D, blocks, cols, k, nP) {
    var tone2 = function (v) { return v <= 0 ? 'r' : 'a'; };
    var multi = D.P.length > 1;
    var h = '<div class="mpr tgh"><div class="mpr-t"><small>' + (multi ? D.P.length + ' promo' : esc(fmtM(D.P[0].c.month)) + (D.P[0].c.deadline ? ' · batas lapor ' + esc(fmtD(D.P[0].c.deadline)) : '')) + (nP > 1 ? ' · bagian ' + (k + 1) + '/' + nP : '') + '</small>'
      + '<b>Toko belum 100% · pemasangan materi' + (multi ? '' : ' ' + esc(D.P[0].c.name)) + '</b><span>' + esc(D.label) + ' · <strong>' + D.n + ' toko</strong> perlu menyelesaikan laporan</span></div>';
    if (multi) h += '<div class="tg-leg">' + D.P.map(function (p) { return '<span><i>' + p.tag + '</i>' + esc(p.c.name) + (p.c.deadline ? ' <em>· batas ' + esc(fmtD(p.c.deadline)) + '</em>' : '') + '</span>'; }).join('') + '</div>';
    h += '<div class="tg-cols" style="--c:' + cols + '">' + blocks.map(function (b) {
      return '<div class="tg-b"><div class="tg-bh"><b>' + esc(b.br) + '</b><span>' + esc(b.reg) + (b.cont ? ' · lanjutan' : '') + '</span><i>' + b.total + '</i></div>'
        + b.rows.map(function (r) {
          var chips = r.vals.map(function (x, i) { if (!x || x.v >= 1) return ''; var t = D.P[i].tag; return '<span class="tg-c ' + tone2(x.v) + '">' + (t ? '<i>' + t + '</i>' : '') + (x.lapor ? Math.floor(x.v * 100) + '%' : '✕') + '</span>'; }).join('');
          return '<div class="tg-r"><span class="tg-n"><b>' + esc(r.code) + '</b> ' + esc(r.name) + '</span><span class="tg-cs">' + chips + '</span></div>';
        }).join('') + '</div>';
    }).join('') + '</div>';
    if (k === nP - 1) h += '<p class="mp-leg">% = materi sudah dilapor ÷ materi wajib · <span class="tg-c r">✕</span> belum lapor sama sekali' + (multi ? ' · promo yang sudah 100% tidak ditampilkan' : '') + ' · urut dari yang paling rendah</p>';
    return h + '</div>';
  }
  function waTagih() {
    var D = tagihData(selCids()), body = [];
    D.groups.forEach(function (g) {
      body.push('*' + g.reg + ' · ' + g.br + '*');
      g.rows.forEach(function (r) { body.push(r.code + ' ' + r.name + ' - ' + r.vals.map(function (x, i) { if (!x || x.v >= 1) return ''; return (D.P.length > 1 ? D.P[i].c.name + ' ' : '') + (x.lapor ? Math.floor(x.v * 100) + '%' : 'belum lapor'); }).filter(Boolean).join(', ')); });
      body.push('');
    });
    var web = new URL('./', location.href).href.replace(/\/$/, '');
    var head = D.P.length > 1 ? 'Rekap pemasangan materi promo yang belum 100% (' + D.P.map(function (p) { return p.c.name; }).join(', ') + '):' : 'Rekap pemasangan materi *' + D.P[0].c.name + '* yang belum 100% sebagai berikut:';
    var dls = D.P.filter(function (p) { return p.c.deadline; }).map(function (p) { return (D.P.length > 1 ? p.c.name + ': ' : '') + fmtD(p.c.deadline); });
    return { n: D.n, text: head + (dls.length ? '\n_Batas lapor: ' + dls.join(' · ') + '_' : '') + '\n\n' + body.join('\n') + '\nHarap segera menyelesaikannya pada web ' + web + '\n\nToko yang sudah selesai mohon balas ✅ di grup ini. Terima kasih 🙏' };
  }
  async function shotTagih(btn, CS) {
    var D = tagihData(CS);
    if (!D.n) { C.toast('Semua toko di area terpilih sudah 100%. Tidak ada yang perlu ditagih.', 5000); return; }
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Menyiapkan…';
    var reset = function () { btn.disabled = false; btn.innerHTML = svg('camera') + 'Buat screenshot'; };
    if (!(await needShot())) { C.toast('Fitur screenshot gagal dimuat. Muat ulang halaman.', 7000); reset(); return; }
    try {
      var PG = tagihPages(D), cvs = [];
      if (PG.pages.length > 20 && !confirm('Akan dibuat ' + PG.pages.length + ' gambar. Lanjutkan?')) { reset(); return; }
      for (var i = 0; i < PG.pages.length; i++) cvs.push(await window.Shot.capture(null, { html: tagihHtml(D, PG.pages[i], PG.cols, i, PG.pages.length), width: PG.cols === 2 ? 860 : 1200, title: 'Monitoring Pemasangan Materi Promo', sub: CS.length > 1 ? CS.length + ' promo' : D.P[0].c.name, who: window.Shot.who ? window.Shot.who() : '' }));
      var ov = document.querySelector('.mp-ov[data-mpsd]'); if (ov) ov.remove();
      reset(); window.Shot.preview(cvs, 'Toko_belum_100', function () { shotDlg(); });
    } catch (e) { C.toast(e.message || 'Screenshot gagal.', 6000); reset(); }
  }
  function multiCompact(cids, part) {
    var P = promoSet(cids), T0 = P[0].T, regs = part;
    var allSel = SH.lvl === 'nat' || (regs.length === T0.regs.length && regs.every(function (G) { return G.branches.length === G._all; }));
    var keys = [].concat.apply([], regs.map(function (G) { return G.branches.map(function (B) { return G.name + '|' + B.name; }); }));
    var tot = function (p, list) { var a = list.map(function (k) { return p.idx.br[k]; }).filter(Boolean).map(function (B) { return B.sc; }); return a.length ? sumSc(a, p.T.groups) : null; };
    var v = function (sc) { return sc && sc.n ? ratio(sc.all) : null; };
    return compactHtml({
      small: P.length + ' promo', title: 'Progress pemasangan materi promo', label: allSel ? 'Nasional' : regs.map(function (G) { return G.name; }).join(' · '),
      kpis: P.map(function (p) { var sc = allSel ? p.T.nat : tot(p, keys); return { lab: '<i>' + p.tag + '</i>' + esc(p.c.name), v: v(sc), sub: (sc ? sc.lapor + '/' + sc.n + ' toko' : 'tidak berlaku') + (p.c.deadline ? ' · batas ' + esc(fmtD(p.c.deadline)) : '') }; }),
      cols: P.map(function (p) { return p.tag; }),
      nat: (regs.length > 1 || allSel) ? { vals: P.map(function (p) { return v(allSel ? p.T.nat : tot(p, keys)); }) } : null,
      regs: regs.map(function (G) {
        var ks = G.branches.map(function (B) { return G.name + '|' + B.name; });
        return { name: G.name, vals: P.map(function (p) { return v(tot(p, ks)); }), rows: G.branches.map(function (B) { var k = G.name + '|' + B.name; return { name: B.name, vals: P.map(function (p) { return v(p.idx.br[k] && p.idx.br[k].sc); }) }; }) };
      }),
      foot: P.map(function (p) { return '<b>' + p.tag + '</b> = ' + esc(p.c.name); }).join(' · ') + ' · % = materi sudah dilapor ÷ materi wajib · – = tidak berlaku'
    });
  }
  /* ringkasan gabungan beberapa promo: baris = area, kolom = promo, isi = % sudah lapor */
  function multiHtml(cids, part) {
    var L = SH.lvl, P = cids.map(function (cid) { var Rc = REKAP[cid], T = build(Rc), idx = { reg: {}, br: {}, st: {} };
      T.regs.forEach(function (G) { idx.reg[G.name] = G; G.branches.forEach(function (B) { idx.br[G.name + '|' + B.name] = B; B.stores.forEach(function (st) { idx.st[st.code] = st; }); }); });
      return { c: camps().filter(function (x) { return x.id === cid; })[0] || Rc.camp, T: T, idx: idx, GR: T.groups }; });
    var T0 = P[0].T, regs = part;   // [{name, branches:[B (dari promo pertama)]}]
    var tot = function (p, list) { var a = list.map(function (k) { return p.idx.br[k]; }).filter(Boolean).map(function (B) { return B.sc; }); return a.length ? sumSc(a, p.GR) : null; };
    var cell = function (sc, store) { var v = sc && (store || sc.n) ? ratio(sc.all) : null; return '<td class="mp-p t-' + tone(v) + '"><span style="--w:' + (v == null ? 0 : Math.min(100, v * 100)) + '%">' + pct(v) + '</span>' + (sc && !store && sc.n ? '<small>' + sc.lapor + '/' + sc.n + '</small>' : store && sc ? '<small>' + sc.lapor + '/' + sc.need + ' materi</small>' : '') + '</td>'; };
    var keys = [].concat.apply([], regs.map(function (G) { return G.branches.map(function (B) { return G.name + '|' + B.name; }); }));
    var allSel = L === 'nat' || (regs.length === T0.regs.length && regs.every(function (G) { return G.branches.length === G._all; }));
    var row = function (cls, lab, fn) { return '<tr class="' + cls + '"><th>' + lab + '</th>' + P.map(function (p) { return cell(fn(p)); }).join('') + '</tr>'; };
    var label = allSel ? 'Nasional' : L === 'branch' ? regs.map(function (G) { return G.name + ': ' + G.branches.map(function (B) { return B.name; }).join(', '); }).join(' · ') : regs.map(function (G) { return G.name; }).join(' · ');
    var h = '<div class="mpr"><div class="mpr-t"><small>' + P.length + ' promo</small><b>Progress pemasangan materi promo</b><span>' + esc(label) + '</span></div>'
      + '<div class="mp-kpi" style="--n:' + Math.min(P.length, 4) + '">' + P.map(function (p) { var sc = allSel ? p.T.nat : tot(p, keys), v = sc ? ratio(sc.all) : null; return '<div class="k t-' + tone(v) + '"><small>' + esc(p.c.name) + '</small><b>' + pct(v) + '</b><em>' + (sc ? sc.lapor + '/' + sc.n + ' toko lapor' : 'tidak berlaku') + (p.c.deadline ? ' · batas ' + esc(fmtD(p.c.deadline)) : '') + '</em></div>'; }).join('') + '</div>'
      + '<table class="mp-t mp-tm"><thead><tr><th>' + (L === 'branch' ? 'Branch / Toko' : 'Regional / Branch') + '</th>' + P.map(function (p) { return '<th>' + esc(p.c.name) + '</th>'; }).join('') + '</tr></thead><tbody>';
    if (L === 'nat' || (L === 'reg' ? regs.length : keys.length) > 1) h += row('nat', allSel ? 'NASIONAL' : 'TOTAL TERPILIH', function (p) { return allSel ? p.T.nat : tot(p, keys); });
    regs.forEach(function (G) {
      if (L !== 'branch') {
        h += row('reg', esc(G.name), function (p) { var g = p.idx.reg[G.name]; return g ? sumSc(g.branches.map(function (B) { return B.sc; }), p.GR) : null; });
        G.branches.forEach(function (B) { h += row('br', esc(B.name), function (p) { return p.idx.br[G.name + '|' + B.name] ? p.idx.br[G.name + '|' + B.name].sc : null; }); });
      } else G.branches.forEach(function (B) {
        var k = G.name + '|' + B.name;
        h += row('reg', esc(B.name) + ' <small>' + esc(G.name) + '</small>', function (p) { return p.idx.br[k] ? p.idx.br[k].sc : null; });
        var codes = {}, order = []; P.forEach(function (p) { var b = p.idx.br[k]; if (b) b.stores.forEach(function (st) { if (!codes[st.code]) { codes[st.code] = st; order.push(st.code); } }); });
        order.forEach(function (code) {
          var scs = P.map(function (p) { var st = p.idx.st[code]; return st && st.sc.need ? st.sc : null; });
          if (SH.kurang && !scs.some(function (x) { return x && ratio(x.all) < 1; })) return;
          var st = codes[code];
          h += '<tr class="mp-st"><th><b>' + esc(code) + '</b> ' + esc(String(st.name).replace(/^EIGER\s+/i, '')) + '</th>' + scs.map(function (x) { return x ? cell(x, true) : '<td class="mp-p t-n"><span>–</span></td>'; }).join('') + '</tr>';
        });
      });
    });
    return h + '</tbody></table><p class="mp-leg">% = materi sudah dilapor ÷ materi wajib (tidak pasang + alasan dihitung sudah lapor) · – = promo tidak berlaku untuk area/toko tsb</p></div>';
  }
  async function shotGo(btn) {
    var CS = selCids();
    if (!CS.length) { C.toast('Pilih minimal 1 promo.'); return; }
    if (CS.some(function (cid) { return !REKAP[cid]; })) {
      btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Memuat data promo…';
      try { await Promise.all(CS.map(function (cid) { return loadRekap(cid); })); } catch (e) { btn.disabled = false; btn.innerHTML = svg('camera') + 'Buat screenshot'; C.toast('Gagal memuat data: ' + (e.message || e), 6000); return; }
      btn.disabled = false;
    }
    var R = REKAP[CS[0]], T = build(R), L = SH.lvl;
    var regs = selRegs(T);
    if (!regs.length) { C.toast(L === 'reg' ? 'Pilih minimal 1 regional.' : 'Pilih minimal 1 branch.'); return; }
    if (SH.isi === 'tagih') return shotTagih(btn, CS);
    if (CS.length > 1) return shotMulti(btn, CS);
    var totalAll = regs.length === T.regs.length && regs.every(function (G) { return G.branches.length === G._all; });
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Menyiapkan…';
    var reset = function () { btn.disabled = false; btn.innerHTML = svg('camera') + 'Buat screenshot'; };
    if (!(await needShot())) { C.toast('Fitur screenshot gagal dimuat. Pastikan file shot.js sudah diupload, lalu muat ulang halaman.', 7000); reset(); return; }
    try {
      var parts = !SH.split ? [regs] : SH.split === 'reg' ? regs.map(function (G) { return [G]; })
        : [].concat.apply([], regs.map(function (G) { return G.branches.map(function (B) { return [{ name: G.name, _all: G._all, branches: [B] }]; }); })), cvs = [];
      if (parts.length > 30 && !confirm('Akan dibuat ' + parts.length + ' gambar. Lanjutkan?')) { reset(); return; }
      if (L !== 'branch') { for (var q = 0; q < parts.length; q++) { var cm = reportCompact(R, T, parts[q], parts.length === 1 && totalAll); cvs.push(await window.Shot.capture(null, { html: cm.html, width: cm.w, title: 'Monitoring Pemasangan Materi Promo', sub: R.camp.name, who: window.Shot.who ? window.Shot.who() : '' })); } parts = []; }
      for (var i = 0; i < parts.length; i++) { var pg = paginate(reportHtml(R, T, parts[i], parts.length === 1 && totalAll), L === 'branch' ? 22 : 32); for (var j = 0; j < pg.length; j++) cvs.push(await window.Shot.capture(null, { html: pg[j], width: L === 'branch' ? 860 : 760, title: 'Monitoring Pemasangan Materi Promo', sub: R.camp.name, who: window.Shot.who ? window.Shot.who() : '' })); }
      var ov = document.querySelector('.mp-ov[data-mpsd]'); if (ov) ov.remove();
      reset(); window.Shot.preview(cvs, 'Monitoring_' + R.camp.name, function () { shotDlg(); });
    } catch (e) { C.toast(e.message || 'Screenshot gagal.', 6000); reset(); }
  }
  async function shotMulti(btn, CS) {
    var T0 = build(REKAP[CS[0]]), L = SH.lvl, regs = selRegs(T0);
    if (!regs.length) { C.toast(L === 'reg' ? 'Pilih minimal 1 regional.' : 'Pilih minimal 1 branch.'); return; }
    var totalAll = regs.length === T0.regs.length && regs.every(function (G) { return G.branches.length === G._all; });
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Menyiapkan…';
    var reset = function () { btn.disabled = false; btn.innerHTML = svg('camera') + 'Buat screenshot'; };
    if (!(await needShot())) { C.toast('Fitur screenshot gagal dimuat. Muat ulang halaman.', 7000); reset(); return; }
    try {
      var parts = !SH.split ? [regs] : SH.split === 'reg' ? regs.map(function (G) { return [G]; })
        : [].concat.apply([], regs.map(function (G) { return G.branches.map(function (B) { return [{ name: G.name, _all: G._all, branches: [B] }]; }); }));
      var jobs = [];
      if (SH.multi === 'gabung' && L !== 'branch') parts.forEach(function (pt) { var cm = multiCompact(CS, pt); jobs.push({ html: cm.html, w: cm.w, sub: CS.length + ' promo', keep: 1 }); });
      else if (SH.multi === 'gabung') parts.forEach(function (pt) { jobs.push({ html: multiHtml(CS, pt), w: Math.min(1400, (L === 'branch' ? 360 : 240) + 130 * CS.length), sub: CS.length + ' promo' }); });
      else CS.forEach(function (cid) {
        var Rc = REKAP[cid], Tc = build(Rc);
        parts.forEach(function (pt) {
          // area dipilih berdasar nama → cocokkan ke data promo ini
          var mp = pt.map(function (G) { var g = Tc.regs.filter(function (x) { return x.name === G.name; })[0]; if (!g) return null; var names = {}; G.branches.forEach(function (B) { names[B.name] = 1; }); return { name: g.name, _all: g.branches.length, branches: g.branches.filter(function (B) { return names[B.name]; }) }; }).filter(function (G) { return G && G.branches.length; });
          if (mp.length) { if (L !== 'branch') { var cm = reportCompact(Rc, Tc, mp, parts.length === 1 && totalAll); jobs.push({ html: cm.html, w: cm.w, sub: Rc.camp.name, keep: 1 }); } else jobs.push({ html: reportHtml(Rc, Tc, mp, parts.length === 1 && totalAll), w: 860, sub: Rc.camp.name }); }
        });
      });
      jobs = [].concat.apply([], jobs.map(function (j) { if (j.keep) return [j]; return paginate(j.html, L === 'branch' ? 22 : 32).map(function (h) { return { html: h, w: j.w, sub: j.sub }; }); }));
      if (jobs.length > 30 && !confirm('Akan dibuat ' + jobs.length + ' gambar. Lanjutkan?')) { reset(); return; }
      var cvs = [];
      for (var i = 0; i < jobs.length; i++) cvs.push(await window.Shot.capture(null, { html: jobs[i].html, width: jobs[i].w, title: 'Monitoring Pemasangan Materi Promo', sub: jobs[i].sub, who: window.Shot.who ? window.Shot.who() : '' }));
      var ov = document.querySelector('.mp-ov[data-mpsd]'); if (ov) ov.remove();
      reset(); window.Shot.preview(cvs, 'Monitoring_' + CS.length + '_promo', function () { shotDlg(); });
    } catch (e) { C.toast(e.message || 'Screenshot gagal.', 6000); reset(); }
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-mpshot],[data-shall],[data-shop],[data-shgo],[data-shtxt],[data-wacopy],[data-wasend],[data-shc]'); if (!t) return;
    if (t.dataset.shc) {
      SH.cids = {};
      if (t.dataset.shc === 'aktif') active().forEach(function (c) { SH.cids[c.id] = true; }); else if (t.dataset.shc === 'ini') SH.cids[MON_ST.cid] = true;
      loadSel(); shotDlg(); return;
    }
    if (t.dataset.mpshot != null) {
      needShot(); SH.txt = false; SH._fresh = true; shotDlg();
      return;
    }
    if (t.dataset.wacopy != null || t.dataset.wasend != null) {
      var ta = document.querySelector('[data-watxt]'), v = ta ? ta.value : '';
      if (t.dataset.wasend != null) { window.open('https://wa.me/?text=' + encodeURIComponent(v), '_blank'); return; }
      var ok = function () { C.toast('Teks disalin. Tempel (paste) di grup WhatsApp.', 4000); t.innerHTML = svg('check') + 'Tersalin ✓'; };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(v).then(ok, function () { ta.select(); document.execCommand('copy'); ok(); });
      else { ta.select(); document.execCommand('copy'); ok(); }
      return;
    }
    if (t.dataset.shtxt != null) {
      if (!selCids().length) { C.toast('Centang minimal 1 promo dulu.'); return; }
      if (selCids().some(function (cid) { return !REKAP[cid]; })) { C.toast('Tunggu data promo selesai dimuat…'); return; }
      var R0 = REKAP[MON_ST.cid], T0 = build(R0);
      if (!selRegs(T0).length) { C.toast(SH.lvl === 'reg' ? 'Pilih minimal 1 regional.' : 'Pilih minimal 1 branch.'); return; }
      SH.txt = true; shotDlg();
      var w = document.getElementById('mpWa'), b = document.querySelector('.mp-sdb'); if (w && b) b.scrollTop = w.offsetTop - 10;
      return;
    }
    if (t.dataset.shgo != null) { shotGo(t); return; }
    var T = build(REKAP[MON_ST.cid]);
    if (t.dataset.shall != null) { var on = t.dataset.shall === '1'; T.regs.forEach(function (G) { SH.reg[G.name] = on; G.branches.forEach(function (B) { SH.br[G.name + '|' + B.name] = on; }); }); }
    if (t.dataset.shop) SH.open[t.dataset.shop] = !SH.open[t.dataset.shop];
    shotDlg();
  });
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t.closest || !t.closest('.mp-sd')) return;
    var T = build(REKAP[MON_ST.cid]);
    if (t.dataset.shcid) { SH.cids[t.dataset.shcid] = t.checked; loadSel(); }
    else if (t.name === 'mpmulti') SH.multi = t.value;
    else if (t.name === 'mpisi') { SH.isi = t.value; if (SH.txt) SH.txt = true; }
    else if (t.name === 'mplv') { SH.lvl = t.value; SH.split = SH.lvl === 'branch' ? 'br' : ''; }
    else if (t.dataset.shreg) { SH.reg[t.dataset.shreg] = t.checked; T.regs.forEach(function (G) { if (G.name === t.dataset.shreg) G.branches.forEach(function (B) { SH.br[G.name + '|' + B.name] = t.checked; }); }); }
    else if (t.dataset.shbr) { SH.br[t.dataset.shbr] = t.checked; var rg = t.dataset.shbr.split('|')[0]; T.regs.forEach(function (G) { if (G.name === rg) SH.reg[rg] = G.branches.some(function (B) { return SH.br[rg + '|' + B.name]; }); }); }
    else if (t.dataset.shopt) SH[t.dataset.shopt] = t.checked;
    else if (t.hasAttribute('data-shsplit')) SH.split = t.value;
    shotDlg();
  });

  /* ------------------------------------------------ pasang otomatis saat elemen muncul */
  function scan() {
    if (!C) return;
    document.querySelectorAll('[data-mpstore]:not([data-mpdone])').forEach(function (el) { el.setAttribute('data-mpdone', 1); mountStore(el); });
    document.querySelectorAll('[data-mpmon]:not([data-mpdone])').forEach(function (el) { el.setAttribute('data-mpdone', 1); mountMonitor(el); });
    document.querySelectorAll('[data-mpban]:not([data-mpdone])').forEach(function (el) { el.setAttribute('data-mpdone', 1); mountBanner(el); });
  }
  /* ================================================= NOTIFIKASI (lonceng kanan atas)
     toko  : materi promo yang belum dilapor oleh toko ini
     HO/admin : per monitoring aktif, berapa toko yang belum lapor lengkap        */
  var NT = { sig: '', at: 0, busy: false, open: false };
  function ntItems() {
    var out = [], L = active();
    if (role() === 'site') {
      L.forEach(function (c) {
        var m = MINE[c.id]; if (!m) return;
        var miss = itemsFor(c, MYST).filter(function (it) { return !m[it.k]; });
        if (miss.length) out.push({ c: c, n: miss.length, txt: miss.map(function (it) { return it.label; }).join(', '), dl: daysTo(c.deadline) });
      });
    } else {
      L.forEach(function (c) {
        var R = REKAP[c.id]; if (!R) return;
        var T = build(R), kurang = 0, belum = 0;
        T.regs.forEach(function (G) { G.branches.forEach(function (B) { B.stores.forEach(function (st) { if (st.sc.need && st.sc.lapor < st.sc.need) { kurang++; if (!st.sc.lapor) belum++; } }); }); });
        if (kurang) out.push({ c: c, n: kurang, belum: belum, ach: ratio(T.nat.all), dl: daysTo(c.deadline) });
      });
    }
    return out.sort(function (a, b) { return (a.c.deadline || '9999') < (b.c.deadline || '9999') ? -1 : 1; });
  }
  function dlTxt(dl) { return dl == null ? '' : dl > 0 ? 'batas ' + dl + ' hari lagi' : dl === 0 ? 'batas HARI INI' : 'lewat batas ' + (-dl) + ' hari'; }
  function paintBell() {
    var b = document.getElementById('tbBell'); if (!b) return;
    var L = ntItems(), site = role() === 'site', n = site ? L.reduce(function (a, x) { return a + x.n; }, 0) : L.length;
    b.innerHTML = svg('bell') + (n ? '<span class="bd">' + (n > 99 ? '99+' : n) + '</span>' : '');
    b.classList.toggle('has', !!n);
    b.title = n ? (site ? n + ' materi promo belum dilapor' : L.length + ' monitoring masih ada toko belum lapor') : 'Notifikasi';
    var pop = document.querySelector('.nt-pop'); if (!pop) return;
    var h = '<div class="nt-h"><b>Notifikasi</b><span>' + (site ? 'Tagihan pemasangan materi promo toko ini' : 'Toko yang belum lapor pemasangan materi') + '</span></div>';
    if (NT.busy && !L.length) h += '<div class="nt-e"><span class="spin"></span> Memuat…</div>';
    else if (!L.length) h += '<div class="nt-e">✅ ' + (active().length ? 'Semua materi promo sudah dilapor. Terima kasih!' : 'Belum ada monitoring materi promo yang aktif.') + '</div>';
    else h += L.map(function (x) {
      var late = x.dl != null && x.dl < 0, soon = x.dl != null && x.dl >= 0 && x.dl <= 2;
      return '<button class="nt-i' + (late ? ' late' : soon ? ' soon' : '') + '" data-ntgo="' + esc(x.c.id) + '"><span class="nt-ic">' + svg('image') + '</span><span class="nt-t"><b>' + esc(x.c.name) + '</b>'
        + (site ? '<small><em>' + x.n + ' materi belum dilapor:</em> ' + esc(x.txt) + '</small>'
                : '<small><em>' + x.n + ' toko belum lengkap</em>' + (x.belum ? ' · ' + x.belum + ' belum lapor sama sekali' : '') + ' · ACH ' + pct(x.ach) + '</small>')
        + (x.dl != null ? '<i>' + dlTxt(x.dl) + (x.c.deadline ? ' (' + esc(fmtD(x.c.deadline)) + ')' : '') + '</i>' : '') + '</span><span class="go">' + svg('next') + '</span></button>';
    }).join('');
    h += '<div class="nt-f"><button class="lnk" data-ntall>' + (site ? 'Buka menu Materi promo' : 'Buka Monitoring materi') + '</button></div>';
    pop.innerHTML = h;
  }
  function loadBell(force) {
    var L = active(); if (!C || !document.getElementById('tbBell')) return;
    if (!L.length) { paintBell(); return; }
    if (NT.busy || (!force && Date.now() - NT.at < 120000)) { paintBell(); return; }
    NT.busy = true; NT.at = Date.now(); paintBell();
    var site = role() === 'site';
    Promise.all(L.map(function (c) { return (site ? loadMine(c.id, force) : loadRekap(c.id, force)).catch(function () {}); }))
      .then(function () { NT.busy = false; paintBell(); paintBanners(); }, function () { NT.busy = false; paintBell(); });
  }
  // cek berkala: kalau daftar monitoring berubah → muat ulang; tiap 5 menit → segarkan
  setInterval(function () {
    if (!C || !document.getElementById('tbBell')) return;
    var sig = role() + ':' + active().map(function (c) { return c.id + (c.items || []).length + (c.deadline || ''); }).join(',');
    if (sig !== NT.sig) { NT.sig = sig; NT.at = 0; loadBell(true); }
    else if (Date.now() - NT.at > 300000 && !document.hidden) loadBell(true);
  }, 3000);
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#tbBell,[data-ntgo],[data-ntall]'), pop = document.querySelector('.nt-pop');
    if (!b) { if (pop && !e.target.closest('.nt-pop')) pop.remove(); return; }
    if (b.id === 'tbBell') {
      if (pop) { pop.remove(); return; }
      pop = document.createElement('div'); pop.className = 'nt-pop'; pop.setAttribute('data-noshot', ''); document.body.appendChild(pop);
      paintBell(); loadBell(Date.now() - NT.at > 30000); return;
    }
    if (pop) pop.remove();
    var cid = b.dataset.ntgo, site = role() === 'site';
    if (site) { if (cid) { OPEN[cid] = true; var c = camps().filter(function (x) { return x.id === cid; })[0]; if (c) OPEN['m:' + (c.month || '-')] = true; } C.go('materi'); setTimeout(function () { document.querySelectorAll('[data-mpstore]').forEach(storeList); var el = cid && document.querySelector('[data-mpc="' + cid + '"]'); if (el) { var sc = el.parentElement; while (sc && sc !== document.body && !(sc.scrollHeight > sc.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement; var top = el.getBoundingClientRect().top - 80; if (sc && sc !== document.body) sc.scrollBy({ top: top + 70 - sc.getBoundingClientRect().top, behavior: 'smooth' }); else window.scrollBy({ top: top, behavior: 'smooth' }); } }, 400); }
    else if (cid) { MON_ST.f = 'kurang'; C.openMonitor(cid); }
    else C.go('monitor');
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var p = document.querySelector('.nt-pop'); if (p) p.remove(); } });

  if (window.MutationObserver) new MutationObserver(function () { clearTimeout(scan._t); scan._t = setTimeout(scan, 20); }).observe(document.documentElement, { childList: true, subtree: true });
  window.MP = {
    need: 0,
    setup: function (cfg) { C = cfg; scan(); },
    openCamp: function (cid) { MON_ST.cid = cid; MON_ST.open = {}; },
    openSlug: function (s) { var c = campBySlug(s); if (c) { MON_ST.cid = c.id; MON_ST.open = {}; } return !!c; },
    slugOf: slugOf, autoSlug: autoSlug,
    reset: function () { MINE = {}; MINE_AT = {}; REKAP = {}; NT.at = 0; NT.sig = ''; },
    bell: function () { loadBell(true); },
    compress: compress, build: build, storeScore: storeScore, exportX: exportX, exportMulti: exportMulti, expDlg: expDlg
  };
})();
