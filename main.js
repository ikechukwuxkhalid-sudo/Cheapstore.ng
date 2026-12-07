/* CHEAPSTORE.NG — client behaviour */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var body = document.body;
  var isAdminArea = location.pathname.indexOf('/admin') === 0;

  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
  function fmt(n) { return Number(n || 0).toLocaleString('en-NG'); }
  function ago(iso) {
    var s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (s < 60) return 'just now';
    var m = Math.floor(s / 60); if (m < 60) return m + ' min ago';
    var h = Math.floor(m / 60); if (h < 24) return h + ' hr ago';
    return Math.floor(h / 24) + ' day' + (Math.floor(h / 24) > 1 ? 's' : '') + ' ago';
  }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function getJson(url) {
    return fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }

  /* ---------- Toasts ---------- */
  function toast(opts) {
    var host = opts.host === 'feed' ? $('#liveFeed') : $('#toasts');
    if (!host) return;
    var life = opts.life || 6000;
    var el = document.createElement('div');
    el.className = 'toast ' + (opts.kind || '');
    el.style.setProperty('--life', life + 'ms');
    el.innerHTML = '<div class="t-ico">' + (opts.icon || '💎') + '</div><div class="t-body">' + opts.html + '</div>';
    host.appendChild(el);
    while (host.children.length > 3) host.removeChild(host.firstChild);
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 420); }, life);
    el.addEventListener('click', function () { el.remove(); });
  }
  window.csToast = toast;

  /* ---------- Beep for admin alerts ---------- */
  var audioCtx;
  function beep() {
    if (store('cs_mute') === '1') return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      [880, 1318].forEach(function (f, i) {
        var o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(audioCtx.destination);
        var t = audioCtx.currentTime + i * 0.14;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        o.start(t); o.stop(t + 0.25);
      });
    } catch (e) {}
  }

  document.addEventListener('DOMContentLoaded', function () {
    /* Mobile nav */
    var tg = $('.nav-toggle'), links = $('.nav-links');
    if (tg && links) tg.addEventListener('click', function () { links.classList.toggle('open'); });

    /* Confirm + copy */
    $$('[data-confirm]').forEach(function (el) {
      el.addEventListener('click', function (e) { if (!confirm(el.dataset.confirm)) e.preventDefault(); });
    });
    $$('[data-copy]').forEach(function (el) {
      el.addEventListener('click', function () {
        var original = el.textContent;
        var done = function () { el.textContent = 'Copied ✓'; setTimeout(function () { el.textContent = original; }, 1500); };
        if (navigator.clipboard) navigator.clipboard.writeText(el.dataset.copy).then(done);
      });
    });

    /* Scroll reveal (auto-stagger inside grids) */
    var targets = $$('.reveal');
    $$('.packages-grid, .features, .steps, .dash-grid, .quick').forEach(function (g) {
      $$(':scope > *', g).forEach(function (c, i) { c.classList.add('reveal'); c.style.setProperty('--d', Math.min(i, 8) * 70 + 'ms'); targets.push(c); });
    });
    if ('IntersectionObserver' in window && !reduceMotion) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
      }, { threshold: 0.12 });
      targets.forEach(function (t) { io.observe(t); });
    } else targets.forEach(function (t) { t.classList.add('in'); });

    /* Count-up numbers */
    var counters = $$('[data-count]');
    function runCount(el) {
      var end = Number(el.dataset.count) || 0, pre = el.dataset.prefix || '', suf = el.dataset.suffix || '';
      if (reduceMotion || end === 0) { el.textContent = pre + fmt(end) + suf; return; }
      var t0 = null, dur = 1400;
      function step(t) {
        if (!t0) t0 = t;
        var p = Math.min((t - t0) / dur, 1), e = 1 - Math.pow(1 - p, 4);
        el.textContent = pre + fmt(Math.round(end * e)) + suf;
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }
    if ('IntersectionObserver' in window) {
      var co = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { runCount(e.target); co.unobserve(e.target); } });
      }, { threshold: 0.4 });
      counters.forEach(function (c) { co.observe(c); });
    } else counters.forEach(runCount);

    /* Card spotlight */
    $$('.package-card').forEach(function (c) {
      c.addEventListener('pointermove', function (e) {
        var r = c.getBoundingClientRect();
        c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        c.style.setProperty('--my', (e.clientY - r.top) + 'px');
      });
    });

    /* Admin bars + tracker */
    setTimeout(function () {
      $$('.bar[data-h]').forEach(function (b) { b.style.height = b.dataset.h + '%'; });
      $$('.tracker .fill[data-w]').forEach(function (f) { f.style.width = f.dataset.w + '%'; });
    }, 250);

    /* Table search */
    $$('[data-filter]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        var q = inp.value.toLowerCase();
        $$(inp.dataset.filter + ' tbody tr').forEach(function (tr) { tr.style.display = tr.textContent.toLowerCase().indexOf(q) > -1 ? '' : 'none'; });
      });
    });

    /* Receipt modal */
    var modal = $('#receiptModal');
    if (modal) {
      $$('[data-receipt]').forEach(function (a) {
        a.addEventListener('click', function (e) {
          e.preventDefault();
          var url = a.dataset.receipt, box = $('.modal-content', modal);
          box.innerHTML = /\.pdf$/i.test(url) ? '<iframe src="' + esc(url) + '"></iframe>' : '<img src="' + esc(url) + '" alt="Payment receipt">';
          modal.classList.add('open');
        });
      });
      modal.addEventListener('click', function (e) { if (e.target === modal || e.target.classList.contains('modal-x')) modal.classList.remove('open'); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') modal.classList.remove('open'); });
    }

    /* Upload preview */
    var drop = $('.drop');
    if (drop) {
      var inp = $('input[type=file]', drop), img = $('img', drop), lbl = $('.drop-label', drop);
      ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.add('drag'); }); });
      ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.remove('drag'); }); });
      inp.addEventListener('change', function () {
        var f = inp.files[0]; if (!f) return;
        lbl.textContent = '✅ ' + f.name + ' (' + (f.size / 1024).toFixed(0) + ' KB)';
        if (/^image\//.test(f.type)) { img.src = URL.createObjectURL(f); img.style.display = 'inline-block'; } else img.style.display = 'none';
      });
    }

    /* Diamond calculator */
    var calc = $('#calc');
    if (calc) {
      var rate = Number(calc.dataset.rate), range = $('input[type=range]', calc), outD = $('#calcD'), outP = $('#calcP'), best = $('#calcBest');
      var pkgs = JSON.parse(calc.dataset.pkgs || '[]');
      var upd = function () {
        var d = Number(range.value); outD.textContent = fmt(d); outP.textContent = '₦' + fmt(Math.round(d * rate));
        var pick = pkgs.reduce(function (a, p) { return Math.abs(p.diamonds - d) < Math.abs(a.diamonds - d) ? p : a; }, pkgs[0]);
        if (pick && best) { best.textContent = 'Closest package: ' + fmt(pick.diamonds) + ' 💎 for ₦' + fmt(pick.price); best.href = '/orders/new/' + pick.id; }
      };
      range.addEventListener('input', upd); upd();
    }

    /* Sound toggle (admin) */
    var snd = $('#soundToggle');
    if (snd) {
      var paint = function () { snd.textContent = store('cs_mute') === '1' ? '🔕 Sound off' : '🔔 Sound on'; };
      paint(); snd.addEventListener('click', function () { store('cs_mute', store('cs_mute') === '1' ? '0' : '1'); paint(); beep(); });
    }

    /* ---------- Particles (floating sparkles) ---------- */
    var cv = $('#fx');
    if (cv && !reduceMotion && !isAdminArea) {
      var ctx = cv.getContext('2d'), W, H, P = [];
      var resize = function () { W = cv.width = innerWidth; H = cv.height = innerHeight; };
      resize(); addEventListener('resize', resize);
      var count = innerWidth < 700 ? 18 : 38;
      for (var i = 0; i < count; i++) P.push({ x: Math.random() * W, y: Math.random() * H, s: 2 + Math.random() * 5, v: .15 + Math.random() * .4, r: Math.random() * 6, c: ['#22d3ee', '#60a5fa', '#a78bfa', '#f0abfc'][i % 4], a: .15 + Math.random() * .35 });
      (function draw() {
        ctx.clearRect(0, 0, W, H);
        P.forEach(function (p) {
          p.y -= p.v; p.r += .008; if (p.y < -12) { p.y = H + 12; p.x = Math.random() * W; }
          ctx.save(); ctx.translate(p.x + Math.sin(p.r * 2) * 14, p.y); ctx.rotate(p.r);
          ctx.globalAlpha = p.a; ctx.fillStyle = p.c; ctx.shadowColor = p.c; ctx.shadowBlur = 12;
          ctx.beginPath(); ctx.moveTo(0, -p.s * 1.4); ctx.lineTo(p.s, 0); ctx.lineTo(0, p.s * 1.4); ctx.lineTo(-p.s, 0); ctx.closePath(); ctx.fill(); ctx.restore();
        });
        requestAnimationFrame(draw);
      })();
    }

    /* ---------- Live purchase notifications (public) ---------- */
    if (body.dataset.live === '1' && !isAdminArea) {
      var queue = [], shown = 0, ticker = $('.ticker'), track = ticker && $('.ticker-track', ticker);
      var icons = { purchase: '💎', order: '🛒', join: '🎉' };
      var line = function (ev) {
        if (ev.type === 'join') return '<b>' + esc(ev.name) + '</b> just joined CHEAPSTORE<small>' + ago(ev.at) + '</small>';
        var verb = ev.type === 'purchase' ? 'purchased' : 'ordered';
        return '<b>' + esc(ev.name) + '</b> ' + verb + ' <em>' + fmt(ev.diamonds) + ' 💎</em><small>' + ago(ev.at) + ' · Free Fire</small>';
      };
      var tickerLine = function (ev) {
        if (ev.type === 'join') return '<span class="ticker-item">🎉 <b>' + esc(ev.name) + '</b> joined · ' + ago(ev.at) + '</span>';
        return '<span class="ticker-item">' + icons[ev.type] + ' <b>' + esc(ev.name) + '</b> ' + (ev.type === 'purchase' ? 'purchased' : 'ordered') + ' <em>' + fmt(ev.diamonds) + ' 💎</em> · ' + ago(ev.at) + '</span>';
      };
      var load = function () {
        getJson('/api/live-feed').then(function (d) {
          var evs = d.events || [];
          queue = evs.slice();
          if (track && evs.length) {
            var html = evs.map(tickerLine).join('');
            track.innerHTML = html + html; ticker.classList.add('has-items');
          }
        }).catch(function () {});
      };
      var next = function () {
        if (!queue.length) return;
        var ev = queue[shown % queue.length]; shown++;
        toast({ host: 'feed', icon: icons[ev.type], html: line(ev), life: 6500, kind: ev.type === 'purchase' ? 'success' : '' });
      };
      load(); setInterval(load, 60000);
      setTimeout(function () { next(); setInterval(next, 11000); }, 4500);
    }

    /* ---------- Customer bell ---------- */
    var bell = $('#bell');
    if (bell) {
      var panel = $('#bellPanel'), cnt = $('.count', bell), list = $('#bellList');
      var seen = store('cs_seen_notif');
      var render = function (d) {
        if (cnt) { cnt.textContent = d.unread > 9 ? '9+' : d.unread; cnt.classList.toggle('show', d.unread > 0); }
        if (!d.items.length) { list.innerHTML = '<div class="bell-empty">No notifications yet.</div>'; return; }
        list.innerHTML = d.items.map(function (n) {
          return '<a class="bell-item ' + (n.read ? '' : 'unread') + '" style="display:block;color:inherit" href="' + (n.orderId ? '/orders/' + esc(n.orderId) : '/dashboard') + '"><b>' + esc(n.title) + '</b><br>' + esc(n.message) + '<small>' + ago(n.createdAt) + '</small></a>';
        }).join('');
        var newest = d.items[0];
        if (seen && newest.id !== seen && !newest.read) toast({ icon: '🔔', kind: 'hot', html: '<b>' + esc(newest.title) + '</b><br>' + esc(newest.message), life: 8000 });
        if (newest) { seen = newest.id; store('cs_seen_notif', seen); }
      };
      var poll = function () { getJson('/api/me/notifications').then(render).catch(function () {}); };
      bell.addEventListener('click', function (e) { e.stopPropagation(); panel.classList.toggle('open'); });
      document.addEventListener('click', function (e) { if (!panel.contains(e.target)) panel.classList.remove('open'); });
      $('#bellRead').addEventListener('click', function () {
        fetch('/api/me/notifications/read', { method: 'POST', credentials: 'same-origin' }).then(poll);
      });
      poll(); setInterval(poll, 30000);
    }

    /* ---------- Admin live order alerts ---------- */
    if (body.dataset.admin === '1' && isAdminArea) {
      var lastTs = store('cs_admin_last') || '';
      var nb = $$('.nb-orders');
      var tick = function () {
        getJson('/admin/api/summary?since=' + encodeURIComponent(lastTs)).then(function (d) {
          nb.forEach(function (b) { b.textContent = d.pending; b.classList.toggle('show', d.pending > 0); });
          if (d.newOrders && d.newOrders.length) {
            d.newOrders.forEach(function (o) {
              toast({ icon: '🛒', kind: 'hot', life: 12000, html: '<b>New order!</b> ' + esc(o.username) + ' · <em>' + fmt(o.diamonds) + ' 💎</em><br>₦' + fmt(o.amount) + ' · <a href="/admin/orders/' + esc(o.id) + '">Review →</a>' });
            });
            beep();
            var pend = $('[data-live-pending]'); if (pend) pend.textContent = d.pending;
            if (location.pathname === '/admin' || location.pathname === '/admin/orders') setTimeout(function () { location.reload(); }, 3500);
          }
          lastTs = d.now; store('cs_admin_last', lastTs);
        }).catch(function () {});
      };
      tick(); setInterval(tick, 12000);
    }
  });
})();
