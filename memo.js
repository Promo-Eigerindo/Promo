/* =====================================================================
   Arsip memo promo — memo PDF / gambar, dikelompokkan per tahun & bulan
   Toko/HO : <div data-arsip></div>      → daftar + penampil (PDF dirender di halaman)
   Admin   : <div data-arsipadm></div>   → unggah, ubah, hapus
   AR.setup({ api, post, toast, data: fn → App.data, setData: fn(arsip), admin: bool })
   ===================================================================== */
(function () {
  var C = null, ST = { y: '', q: '', open: {} }, ED = null, CACHE = {};
  var MONL = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', PDFJS_W = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var svg = function (n) { return window.svg ? window.svg(n) : ''; };
  var fmtM = function (m) { return MONL[+m.slice(5) - 1] + ' ' + m.slice(0, 4); };
  var fmtD = function (d) { if (!/^\d{4}-\d{2}-\d{2}/.test(d || '')) return ''; return +d.slice(8, 10) + ' ' + MONS[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4); };
  var kb = function (n) { return n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; };
  var isPdf = function (f) { return /pdf/i.test(f.mime || '') || /\.pdf$/i.test(f.name || ''); };
  function toast(m, t) { if (C && C.toast) C.toast(m, t); }
  function list() { var d = C && C.data(); return (d && d.arsip) || []; }
  function isNew(r) { var t = Date.parse(r.updatedAt || ''); return t && Date.now() - t < 7 * 864e5; }
  function newCount() { return list().filter(isNew).length; }

  /* --------------------------------------------- memo lama (dari juknis PPT) ikut tampil di bulannya */
  function legacy() {
    var d = C && C.data(); if (!d) return [];
    var out = (d.memos || []).map(function (m) { return { legacy: 1, id: 'L' + m.id, month: m.month, date: m.date, title: m.title || 'Update promo', isi: m.isi || [], tabel: m.tabel || [], link: m.link || '', files: [] }; });
    Object.keys(d.bulan || {}).forEach(function (k) { var B = d.bulan[k]; if (B && B.fileMemo) out.push({ legacy: 1, id: 'F' + k, month: k, date: '', title: 'File memo ' + fmtM(k), link: B.fileMemo, isi: [], tabel: [], files: [] }); });
    return out.filter(function (r) { return /^\d{4}-\d{2}$/.test(r.month || ''); });
  }
  function all() { return list().concat(legacy()); }
  function match(r, q) { if (!q) return true; q = q.toLowerCase(); return (r.title + ' ' + (r.no || '') + ' ' + (r.note || '') + ' ' + (r.files || []).map(function (f) { return f.name; }).join(' ')).toLowerCase().indexOf(q) >= 0; }

  /* ================================================= TAMPILAN TOKO / HO */
  function rowHtml(r, adm) {
    var f0 = (r.files || [])[0], pdf = f0 && isPdf(f0), n = (r.files || []).length;
    var ic = r.legacy ? '<span class="ar-ic t">' + svg('memo') + '</span>' : '<span class="ar-ic ' + (pdf ? 'p' : 'i') + '">' + (pdf ? 'PDF' : svg('image')) + '</span>';
    var meta = [r.no ? 'No. ' + esc(r.no) : '', r.date ? fmtD(r.date) : '', r.legacy ? 'dari juknis' : n > 1 ? n + ' file' : f0 ? kb(f0.size) : ''].filter(Boolean).join(' · ');
    return '<div class="ar-r"><button class="ar-open" data-arv="' + esc(r.id) + '">' + ic + '<span class="ar-t"><b>' + esc(r.title) + (isNew(r) ? ' <span class="ar-new">BARU</span>' : '') + '</b><small>' + meta + '</small>'
      + (r.note ? '<em>' + esc(r.note) + '</em>' : '') + '</span>' + (adm ? '' : '<span class="go">' + svg('next') + '</span>') + '</button>'
      + (adm && !r.legacy ? '<span class="ar-act"><button class="btn sm" data-ared="' + esc(r.id) + '">Ubah</button><button class="btn sm warnb" data-ardel="' + esc(r.id) + '">Hapus</button></span>' : '') + '</div>';
  }
  function groupsHtml(adm) {
    var A = all().filter(function (r) { return match(r, ST.q); });
    var years = {}; all().forEach(function (r) { years[r.month.slice(0, 4)] = 1; });
    var Y = Object.keys(years).sort().reverse();
    if (!ST.y || (Y.length && Y.indexOf(ST.y) < 0)) ST.y = Y[0] || String(new Date().getFullYear());
    if (!ST.q) A = A.filter(function (r) { return r.month.slice(0, 4) === ST.y; });
    var by = {}; A.forEach(function (r) { (by[r.month] = by[r.month] || []).push(r); });
    var M = Object.keys(by).sort().reverse();
    var h = '<div class="ar-bar">' + (Y.length > 1 || ST.q ? '<div class="ar-yrs">' + Y.map(function (y) { return '<button class="' + (y === ST.y && !ST.q ? 'on' : '') + '" data-ary="' + y + '">' + y + '</button>'; }).join('') + '</div>' : '<div class="ar-yrs"><button class="on">' + esc(ST.y) + '</button></div>')
      + '<input class="inp ar-q" type="search" placeholder="Cari judul / nomor memo…" value="' + esc(ST.q) + '" data-arq></div>';
    if (!M.length) return h + '<div class="empty">' + (ST.q ? 'Tidak ada memo yang cocok dengan "' + esc(ST.q) + '".' : 'Belum ada memo di tahun ' + esc(ST.y) + '.') + '</div>';
    h += M.map(function (m, i) {
      var L = by[m].sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')); });
      var op = ST.q ? true : ST.open[m] != null ? ST.open[m] : i === 0, nw = L.filter(isNew).length;
      return '<div class="ar-g' + (op ? ' op' : '') + '"><button class="ar-gh" data-arm="' + m + '"><span class="ar-cal"><b>' + MONS[+m.slice(5) - 1] + '</b><small>' + m.slice(0, 4) + '</small></span><span><b>' + fmtM(m) + '</b><small>' + L.length + ' memo' + (nw ? ' · <i>' + nw + ' baru</i>' : '') + '</small></span><span class="chev">' + svg('next') + '</span></button>'
        + (op ? '<div class="ar-gb">' + L.map(function (r) { return rowHtml(r, adm); }).join('') + '</div>' : '') + '</div>';
    }).join('');
    return h;
  }
  function paint(el) { var adm = el.hasAttribute('data-arsipadm'); var a = document.activeElement, q = a && a.hasAttribute && a.hasAttribute('data-arq'), pos = q ? a.selectionStart : 0;
    el.innerHTML = (adm ? formHtml() + '<div class="card"><h2>Memo tersimpan</h2>' : '') + groupsHtml(adm) + (adm ? '</div>' : '');
    if (q) { var n = el.querySelector('[data-arq]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } }
  }
  function paintAll() { document.querySelectorAll('[data-arsip],[data-arsipadm]').forEach(paint); }

  /* --------------------------------------------- penampil memo */
  function need(src) { return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { rej(new Error('Gagal memuat penampil PDF. Cek koneksi.')); }; document.head.appendChild(s); }); }
  async function pdfLib() { if (!window.pdfjsLib) { await need(PDFJS); window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_W; } return window.pdfjsLib; }
  function getFile(f) {
    if (CACHE[f.id]) return Promise.resolve(CACHE[f.id]);
    return C.api('arsFile', { id: f.id }).then(function (r) { if (!r.data) throw new Error('File kosong.'); CACHE[f.id] = r.data; return r.data; });
  }
  function bytesOf(durl) { var b = atob(durl.slice(durl.indexOf(',') + 1)), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  async function renderFile(f, box) {
    box.innerHTML = '<div class="ar-load"><span class="spin"></span> Membuka ' + esc(f.name) + '…</div>';
    try {
      var d = await getFile(f);
      if (!isPdf(f)) { box.innerHTML = '<img class="ar-img" src="' + d + '" alt="' + esc(f.name) + '">'; return; }
      var lib = await pdfLib(), doc = await lib.getDocument({ data: bytesOf(d) }).promise;
      box.innerHTML = '';
      var W = Math.min(box.clientWidth || 800, 1100), dpr = Math.min(2, window.devicePixelRatio || 1);
      for (var p = 1; p <= doc.numPages; p++) {
        var pg = await doc.getPage(p), v1 = pg.getViewport({ scale: 1 }), sc = W / v1.width, vp = pg.getViewport({ scale: sc * dpr });
        var cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height; cv.className = 'ar-pg'; cv.style.width = '100%';
        box.appendChild(cv);
        await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
        if (doc.numPages > 1) { var t = document.createElement('div'); t.className = 'ar-pn'; t.textContent = 'Halaman ' + p + ' / ' + doc.numPages; box.appendChild(t); }
      }
    } catch (e) { box.innerHTML = '<div class="empty">Gagal membuka file: ' + esc(e.message || e) + '<br><a href="https://drive.google.com/file/d/' + esc(f.id) + '/view" target="_blank" rel="noopener">Buka lewat Google Drive</a></div>'; }
  }
  function download(f) {
    getFile(f).then(function (d) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytesOf(d)], { type: f.mime || 'application/octet-stream' })); a.download = f.name || 'memo';
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
    }).catch(function (e) { toast('Gagal mengunduh: ' + (e.message || e), 6000); });
  }
  function viewer(id) {
    var r = all().filter(function (x) { return x.id === id; })[0]; if (!r) return;
    var old = document.querySelector('.ar-ov'); if (old) old.remove();
    var ov = document.createElement('div'); ov.className = 'ar-ov'; ov.id = 'arOv';
    var fs = r.files || [];
    var h = '<div class="ar-dr" role="dialog" aria-label="' + esc(r.title) + '"><div class="ar-dh"><span><small>' + fmtM(r.month) + (r.date ? ' · ' + fmtD(r.date) : '') + (r.no ? ' · No. ' + esc(r.no) : '') + '</small><b>' + esc(r.title) + '</b></span>'
      + '<button class="ar-x" data-copylink title="Salin link memo ini" aria-label="Salin link">' + svg('link') + '</button><button class="ar-x" data-arx aria-label="Tutup">' + svg('x') + '</button></div><div class="ar-db">';
    if (r.note) h += '<p class="ar-note">' + esc(r.note) + '</p>';
    if (r.legacy) {
      h += (r.isi.length ? '<ul class="ar-isi">' + r.isi.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '')
        + (r.tabel.length ? '<div class="tab">' + r.tabel.map(esc).join('\n') + '</div>' : '')
        + (r.link ? '<p><a class="btn" href="' + esc(r.link) + '" target="_blank" rel="noopener">' + svg('ext') + ' Buka file memo</a></p>' : '');
    } else {
      if (fs.length > 1) h += '<div class="ar-tabs">' + fs.map(function (f, i) { return '<button class="' + (i ? '' : 'on') + '" data-arf="' + i + '">' + (isPdf(f) ? 'PDF' : 'IMG') + ' · ' + esc(f.name) + '</button>'; }).join('') + '</div>';
      h += '<div class="ar-tools"><button class="btn sm" data-ardl>' + svg('download') + ' Unduh</button><a class="btn sm" data-ardrive target="_blank" rel="noopener" href="https://drive.google.com/file/d/' + esc(fs[0].id) + '/view">' + svg('ext') + ' Buka di Drive</a></div><div class="ar-view"></div>';
    }
    ov.innerHTML = h + '</div></div>';
    document.body.appendChild(ov); document.body.style.overflow = 'hidden';
    if (!/admin\.html/.test(location.pathname) && location.hash !== '#memo/' + r.id) history.replaceState(null, '', '#memo/' + encodeURIComponent(r.id));
    ov._r = r; ov._i = 0;
    if (!r.legacy) renderFile(fs[0], ov.querySelector('.ar-view'));
  }
  function closeV() { var ov = document.querySelector('.ar-ov'); if (ov) { ov.remove(); document.body.style.overflow = ''; if (/^#memo\/./.test(location.hash)) history.replaceState(null, '', '#memo'); } }

  /* ================================================= ADMIN */
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function formHtml() {
    var E = ED || { month: today().slice(0, 7), date: today(), title: '', no: '', note: '', files: [] };
    if (!ED) ED = E;
    return '<div class="card ar-form"><h2>' + (E.id ? 'Ubah memo' : 'Unggah memo baru') + '</h2>'
      + '<p class="lead">Upload memo PDF atau foto/scan memo. Tersimpan rapi per <b>tahun → bulan</b> di menu <b>Memo</b> toko, dan di Google Drive folder "Arsip Memo Promo".</p>'
      + '<div class="ar-drop" data-ardrop><input type="file" id="arFile" accept="application/pdf,image/*" multiple hidden><span class="i">' + svg('upload') + '</span><b>Pilih file memo</b><small>PDF atau gambar (JPG/PNG) · bisa lebih dari 1 file · maks. 20 MB per file</small></div>'
      + (E.files.length ? '<div class="ar-fl">' + E.files.map(function (f, i) { return '<div class="ar-fi"><span class="ar-ic ' + (isPdf(f) ? 'p' : 'i') + '">' + (isPdf(f) ? 'PDF' : svg('image')) + '</span><span><b>' + esc(f.name) + '</b><small>' + (f.up ? '<span class="spin"></span> mengunggah…' : f.err ? '<span style="color:#B91C1C">' + esc(f.err) + '</span>' : kb(f.size)) + '</small></span><button class="btn sm warnb" data-arfx="' + i + '" aria-label="Hapus file">✕</button></div>'; }).join('') + '</div>' : '')
      + '<div class="grid2"><label class="fl">Judul memo *<input class="inp" id="arT" maxlength="160" placeholder="mis. Memo Pengajuan Promo Desember 2026 Rev 2" value="' + esc(E.title) + '"></label>'
      + '<label class="fl">No. memo (opsional)<input class="inp" id="arN" maxlength="80" placeholder="mis. 0110/MPI-MEMO/XI/2026" value="' + esc(E.no) + '"></label></div>'
      + '<div class="grid2"><label class="fl">Arsip bulan *<input class="inp" type="month" id="arM" value="' + esc(E.month) + '"></label>'
      + '<label class="fl">Tanggal memo<input class="inp" type="date" id="arD" value="' + esc(E.date) + '"></label></div>'
      + '<label class="fl">Keterangan untuk toko (opsional)<input class="inp" id="arK" maxlength="600" placeholder="mis. Revisi periode promo 12.12, mohon diperhatikan" value="' + esc(E.note) + '"></label>'
      + '<div class="row" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn primary" data-arsave>' + (E.id ? 'Simpan perubahan' : 'Simpan & terbitkan memo') + '</button>' + (E.id ? '<button class="btn" data-arcancel>Batal</button>' : '') + '</div></div>';
  }
  function keepForm() {
    if (!ED) return; var g = function (id) { var x = document.getElementById(id); return x ? x.value : null; };
    var v; if ((v = g('arT')) != null) ED.title = v; if ((v = g('arN')) != null) ED.no = v; if ((v = g('arM')) != null) ED.month = v; if ((v = g('arD')) != null) ED.date = v; if ((v = g('arK')) != null) ED.note = v;
  }
  function readAs(file) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsDataURL(file); }); }
  // gambar memo diperkecil seperlunya (tetap terbaca): sisi terpanjang 2400 px, JPEG 0,85
  function shrink(file) {
    return new Promise(function (res) {
      if (!/^image\//.test(file.type) || file.size < 700000) { readAs(file).then(function (d) { res({ data: d, mime: file.type, name: file.name }); }); return; }
      var img = new Image(), u = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, 2400 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        var x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u);
        res({ data: cv.toDataURL('image/jpeg', 0.85), mime: 'image/jpeg', name: file.name.replace(/\.\w+$/, '') + '.jpg' });
      };
      img.onerror = function () { URL.revokeObjectURL(u); readAs(file).then(function (d) { res({ data: d, mime: file.type, name: file.name }); }); };
      img.src = u;
    });
  }
  async function addFiles(files) {
    keepForm();
    var arr = Array.prototype.slice.call(files || []);
    if (!ED.title && arr[0]) ED.title = arr[0].name.replace(/\.\w+$/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
    for (var i = 0; i < arr.length; i++) {
      var f = arr[i];
      if (!/pdf|image\//i.test(f.type)) { toast(f.name + ': hanya PDF atau gambar.'); continue; }
      if (f.size > 20 * 1048576) { toast(f.name + ' lebih dari 20 MB.'); continue; }
      var it = { name: f.name, size: f.size, mime: f.type, up: true }; ED.files.push(it); paintAll();
      try {
        var s = await shrink(f), m = /^\d{4}-\d{2}$/.test(ED.month) ? ED.month : today().slice(0, 7);
        var r = await C.post({ a: 'arsUp', month: m, name: s.name, data: s.data });
        Object.assign(it, r.file); it.up = false;
      } catch (e) { it.up = false; it.err = e.message || 'Gagal unggah'; }
      paintAll();
    }
  }
  async function save(btn) {
    keepForm();
    if (ED.files.some(function (f) { return f.up; })) { toast('Tunggu file selesai diunggah.'); return; }
    var files = ED.files.filter(function (f) { return f.id; });
    if (!files.length) { toast('Pilih file memo (PDF / gambar) dulu.'); return; }
    if (!ED.title.trim()) { toast('Isi judul memo.'); document.getElementById('arT').focus(); return; }
    if (!/^\d{4}-\d{2}$/.test(ED.month)) { toast('Pilih bulan arsip.'); return; }
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Menyimpan…';
    try {
      var r = await C.post({ a: 'arsSave', id: ED.id || '', month: ED.month, date: ED.date, title: ED.title.trim(), no: ED.no.trim(), note: ED.note.trim(), files: files.map(function (f) { return { id: f.id, name: f.name, mime: f.mime, size: f.size }; }) });
      C.setData(r.arsip || []); ST.y = ED.month.slice(0, 4); ST.open[ED.month] = true; ED = null; paintAll();
      toast('Memo tersimpan. Toko sudah bisa membuka di menu Memo.', 5000);
    } catch (e) { btn.disabled = false; btn.textContent = 'Simpan'; toast('Gagal: ' + (e.message || e), 7000); }
  }

  /* ================================================= event */
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-arv],[data-arm],[data-ary],[data-arx],[data-arf],[data-ardl],[data-ardrop],[data-arfx],[data-arsave],[data-arcancel],[data-ared],[data-ardel]');
    if (!t) { if (e.target.classList && e.target.classList.contains('ar-ov')) closeV(); return; }
    if (t.dataset.arv) { viewer(t.dataset.arv); return; }
    if (t.dataset.arm) { var m = t.dataset.arm, el = t.closest('.ar-g'); ST.open[m] = !(el && el.classList.contains('op')); keepForm(); paintAll(); return; }
    if (t.dataset.ary) { ST.y = t.dataset.ary; ST.q = ''; keepForm(); paintAll(); return; }
    if (t.hasAttribute('data-arx')) { closeV(); return; }
    var ov = t.closest('.ar-ov');
    if (t.dataset.arf && ov) {
      var i = +t.dataset.arf, f = ov._r.files[i]; ov._i = i;
      ov.querySelectorAll('[data-arf]').forEach(function (b) { b.classList.toggle('on', b === t); });
      var dl = ov.querySelector('[data-ardrive]'); if (dl) dl.href = 'https://drive.google.com/file/d/' + f.id + '/view';
      renderFile(f, ov.querySelector('.ar-view')); return;
    }
    if (t.hasAttribute('data-ardl') && ov) { download(ov._r.files[ov._i || 0]); return; }
    if (t.hasAttribute('data-ardrop')) { var inp = document.getElementById('arFile'); if (inp && e.target !== inp) inp.click(); return; }
    if (t.dataset.arfx != null) { keepForm(); ED.files.splice(+t.dataset.arfx, 1); paintAll(); return; }
    if (t.hasAttribute('data-arsave')) { save(t); return; }
    if (t.hasAttribute('data-arcancel')) { ED = null; paintAll(); return; }
    if (t.dataset.ared) { var r = list().filter(function (x) { return x.id === t.dataset.ared; })[0]; if (!r) return; ED = JSON.parse(JSON.stringify(r)); paintAll(); window.scrollTo(0, 0); var v = document.getElementById('view'); if (v) v.scrollTop = 0; return; }
    if (t.dataset.ardel) {
      var d = list().filter(function (x) { return x.id === t.dataset.ardel; })[0]; if (!d || !confirm('Hapus memo "' + d.title + '"?\nFile di Google Drive ikut dibuang ke sampah.')) return;
      t.disabled = true;
      C.post({ a: 'arsDel', id: d.id }).then(function (r) { C.setData(r.arsip || []); paintAll(); toast('Memo dihapus.'); }).catch(function (er) { t.disabled = false; toast('Gagal: ' + er.message, 6000); });
    }
  });
  document.addEventListener('change', function (e) { if (e.target.id === 'arFile') { addFiles(e.target.files); e.target.value = ''; } });
  document.addEventListener('input', function (e) { if (e.target.hasAttribute && e.target.hasAttribute('data-arq')) { ST.q = e.target.value.trim(); clearTimeout(ST.t); ST.t = setTimeout(function () { keepForm(); paintAll(); }, 200); } });
  document.addEventListener('dragover', function (e) { if (e.target.closest && e.target.closest('[data-ardrop]')) { e.preventDefault(); e.target.closest('[data-ardrop]').classList.add('ov'); } });
  document.addEventListener('dragleave', function (e) { var d = e.target.closest && e.target.closest('[data-ardrop]'); if (d) d.classList.remove('ov'); });
  document.addEventListener('drop', function (e) { var d = e.target.closest && e.target.closest('[data-ardrop]'); if (d) { e.preventDefault(); d.classList.remove('ov'); addFiles(e.dataTransfer.files); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.querySelector('.ar-ov')) closeV(); });
  if (window.MutationObserver) new MutationObserver(function (ms) {
    ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType !== 1) return; var L = n.matches && (n.matches('[data-arsip],[data-arsipadm]') ? [n] : []); L = L.concat(Array.prototype.slice.call(n.querySelectorAll ? n.querySelectorAll('[data-arsip],[data-arsipadm]') : [])); L.forEach(function (el) { if (C) paint(el); }); }); });
  }).observe(document.documentElement, { childList: true, subtree: true });

  window.AR = {
    setup: function (c) { C = c; paintAll(); },
    newCount: newCount, latest: function () { return list()[0] || null; }, rowHtml: function (r) { return rowHtml(r, false); }, open: viewer, refresh: paintAll
  };
})();
