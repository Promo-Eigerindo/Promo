/* =====================================================================
   Promo utama (unggulan) & Sales talk
   UG.of(data, promo) → { star, talk, info } · UG.html(talk) → kartu sales talk
   UG.form(rec, infos) / UG.read() → editor admin · UG.TPL → contoh (Cashback)
   ===================================================================== */
(function () {
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var rp = function (n) { return 'Rp ' + Math.round(n).toLocaleString('id-ID'); };
  var rb = function (n) { return n % 1000 === 0 ? (n / 1000).toLocaleString('id-ID') + 'rb' : rp(n); };
  function key(month, title) { return String(month) + '|' + String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80); }
  function of(data, p) { var k = key(p.month, p.title); return ((data && data.unggul) || []).filter(function (r) { return r.key === k; })[0] || null; }
  function num(v) { return Number(String(v == null ? '' : v).replace(/[^\d]/g, '')) || 0; }

  /* --------------------------------------------- tampilan sales talk (toko) */
  function html(t) {
    if (!t) return '';
    var steps = (t.steps || []).filter(function (s) { return s.t || s.s; });
    var sims = (t.sims || []).filter(function (x) { return (x.items || []).length; });
    var h = '<div class="st">'
      + '<div class="st-hd"><span class="st-kick">💬 JURUS UP-SELLING TIM TOKO</span><b>' + esc(t.headline || 'Sales talk') + '</b>' + (t.insight ? '<p>' + esc(t.insight) + '</p>' : '') + '</div>';
    if (steps.length) h += '<div class="st-steps">' + steps.map(function (s, i) { return '<div class="st-s"><span class="n">' + (i + 1) + '</span><div><b>' + esc(s.t) + '</b>' + (s.s ? '<q>' + esc(s.s) + '</q>' : '') + '</div></div>'; }).join('') + '</div>';
    if (sims.length) h += '<div class="st-sims">' + sims.map(function (x) {
      var tot = 0, items = x.items.map(function (it) { tot += num(it[1]); return it; }), pot = num(x.potong), bayar = Math.max(0, tot - pot), first = num((items[0] || [])[1]), hemat = first - bayar;
      return '<div class="st-sim"><div class="st-sh"><small>' + esc(x.label || 'CONTOH') + '</small><b>' + esc(x.judul || '') + '</b>' + (x.syarat ? '<span>' + esc(x.syarat) + '</span>' : '') + '</div>'
        + '<div class="st-rc">' + items.map(function (it, i) { return '<div><span>' + (i ? '+ ' : '') + esc(it[0]) + '</span><b>' + rp(num(it[1])) + '</b></div>'; }).join('')
        + '<div class="tot"><span>Total</span><b>' + rp(tot) + '</b></div>'
        + (pot ? '<div class="pot"><span>' + esc(x.potLabel || 'Potongan') + '</span><b>– ' + rp(pot) + '</b></div>' : '')
        + '<div class="pay"><span>Cukup bayar</span><b>' + rb(bayar) + '</b></div></div>'
        + (hemat > 0 && items.length > 1 ? '<div class="st-win">Lebih murah ' + rb(hemat) + ' dari beli ' + esc(String(items[0][0]).toLowerCase()) + ' saja</div>' : '') + '</div>';
    }).join('') + '</div>';
    if (t.tip) h += '<div class="st-tip">💡 <b>' + esc(t.tipLabel || 'RUMUS AJAIB') + ':</b> ' + esc(t.tip) + '</div>';
    if (t.note) h += '<p class="st-note">' + esc(t.note) + '</p>';
    return h + '</div>';
  }

  /* --------------------------------------------- contoh dari juknis Desember (Sales Talk Cashback) */
  var TPL = {
    headline: 'Tambah Barang, Bayar Lebih Murah',
    insight: '54% transaksi masih < 500K → ajak tembus 500K • 29% di 500–749K → ajak tembus 750K',
    steps: [
      { t: 'Hitung kurangnya', s: 'Tinggal 51rb lagi dapat potongan 100rb, Kak.' },
      { t: 'Tawarkan yang nyambung', s: 'Tasnya cocok tambah rain cover, biar aman pas hujan.' },
      { t: 'Sebut "cukup bayar"', s: 'Cukup bayar 428rb, malah lebih murah dari tadi.' }
    ],
    sims: [
      { label: 'BERLAKU SEKARANG', judul: 'Cashback 100K', syarat: 'Min. belanja Rp 500rb', potLabel: 'Cashback', potong: 100000, items: [['Tas', 449000], ['Rain cover', 79000]] },
      { label: 'BERLAKU MULAI 9 DES', judul: 'Cashback 150K', syarat: 'Min. belanja Rp 750rb', potLabel: 'Cashback', potong: 150000, items: [['Sepatu', 649000], ['Topi', 129000]] }
    ],
    tipLabel: 'RUMUS AJAIB', tip: 'Kalau kurangnya ≤ nilai cashback, customer bayar LEBIH MURAH dari belanjaan awal.',
    note: 'Hanya produk non-promo yang dihitung • 1x per transaksi • tawarkan maks. 2x, jangan memaksa • *harga ilustrasi'
  };

  /* --------------------------------------------- editor admin */
  function form(rec, infos) {
    var t = (rec && rec.talk) || { steps: [], sims: [] }, st = (t.steps || []).slice(), sm = (t.sims || []).slice();
    while (st.length < 3) st.push({ t: '', s: '' });
    while (sm.length < 2) sm.push({ items: [] });
    var inp = function (id, v, ph, cls) { return '<input class="inp ' + (cls || '') + '" data-ug="' + id + '" value="' + esc(v || '') + '" placeholder="' + esc(ph || '') + '">'; };
    return '<div class="ug-f">'
      + '<div class="ug-row"><label class="fl">Judul sales talk' + inp('headline', t.headline, 'mis. Tambah Barang, Bayar Lebih Murah') + '</label></div>'
      + '<div class="ug-row"><label class="fl">Insight / sasaran (opsional)' + inp('insight', t.insight, 'mis. 54% transaksi masih < 500K → ajak tembus 500K') + '</label></div>'
      + '<h4>Langkah & kalimat yang diucapkan</h4>'
      + st.map(function (s, i) { return '<div class="ug-st"><span class="n">' + (i + 1) + '</span>' + inp('st' + i + 't', s.t, 'Judul langkah') + inp('st' + i + 's', s.s, 'Kalimat ke customer', 'w') + '</div>'; }).join('')
      + '<button type="button" class="lnk" data-ugadd="st">+ Tambah langkah</button>'
      + '<h4>Contoh hitungan (struk)</h4><div class="ug-sims">'
      + sm.map(function (x, i) {
          return '<div class="ug-sim"><div class="ug-sr">' + inp('sm' + i + 'label', x.label, 'Label, mis. BERLAKU SEKARANG') + inp('sm' + i + 'judul', x.judul, 'Judul, mis. Cashback 100K') + '</div>'
            + '<div class="ug-sr">' + inp('sm' + i + 'syarat', x.syarat, 'Syarat, mis. Min. belanja Rp 500rb') + inp('sm' + i + 'potLabel', x.potLabel, 'Nama potongan, mis. Cashback') + inp('sm' + i + 'potong', x.potong ? String(x.potong) : '', 'Potongan (angka), mis. 100000') + '</div>'
            + '<label class="fl">Barang (1 baris = 1 barang: nama | harga)<textarea class="inp" rows="3" data-ug="sm' + i + 'items" placeholder="Tas | 449000&#10;Rain cover | 79000">' + esc((x.items || []).map(function (it) { return it[0] + ' | ' + it[1]; }).join('\n')) + '</textarea></label></div>';
        }).join('') + '</div>'
      + '<div class="ug-row ug-2"><label class="fl">Label tips' + inp('tipLabel', t.tipLabel, 'RUMUS AJAIB') + '</label><label class="fl">Tips' + inp('tip', t.tip, 'mis. Kalau kurangnya ≤ nilai cashback, customer bayar lebih murah') + '</label></div>'
      + '<div class="ug-row"><label class="fl">Catatan kecil' + inp('note', t.note, 'mis. Hanya produk non-promo dihitung • tawarkan maks. 2x') + '</label></div>'
      + '<div class="ug-row"><label class="fl">Slide sales talk dari PPT (opsional)<select class="inp" data-ug="info"><option value="">— tidak ada —</option>' + (infos || []).map(function (x) { return '<option' + (rec && rec.info === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select><small class="muted">Toko bisa membuka slide aslinya dari tombol di sales talk.</small></label></div>'
      + '</div>';
  }
  function read(root) {
    var g = function (k) { var x = root.querySelector('[data-ug="' + k + '"]'); return x ? x.value.trim() : ''; };
    var steps = [], sims = [];
    for (var i = 0; root.querySelector('[data-ug="st' + i + 't"]'); i++) { var a = g('st' + i + 't'), b = g('st' + i + 's'); if (a || b) steps.push({ t: a, s: b }); }
    for (var j = 0; root.querySelector('[data-ug="sm' + j + 'items"]'); j++) {
      var items = g('sm' + j + 'items').split('\n').map(function (l) { var p = l.split('|'); return [String(p[0] || '').trim(), num(p[1])]; }).filter(function (it) { return it[0] && it[1]; });
      if (items.length) sims.push({ label: g('sm' + j + 'label'), judul: g('sm' + j + 'judul'), syarat: g('sm' + j + 'syarat'), potLabel: g('sm' + j + 'potLabel'), potong: num(g('sm' + j + 'potong')), items: items });
    }
    var t = { headline: g('headline'), insight: g('insight'), steps: steps, sims: sims, tipLabel: g('tipLabel'), tip: g('tip'), note: g('note') };
    var empty = !t.headline && !t.insight && !steps.length && !sims.length && !t.tip && !t.note;
    return { talk: empty ? null : t, info: g('info') };
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ugadd]'); if (!b) return;
    var f = b.closest('.ug-f'), n = f.querySelectorAll('.ug-st').length, d = document.createElement('div');
    d.className = 'ug-st'; d.innerHTML = '<span class="n">' + (n + 1) + '</span><input class="inp" data-ug="st' + n + 't" placeholder="Judul langkah"><input class="inp w" data-ug="st' + n + 's" placeholder="Kalimat ke customer">';
    b.parentNode.insertBefore(d, b);
  });
  window.UG = { key: key, of: of, html: html, form: form, read: read, TPL: TPL };
})();
