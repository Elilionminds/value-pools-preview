/* Value Pools: Price your pool, one page for every kind (9 Dec 2026).
   First "What would you like priced?": a fibreglass pool (set and plumbed or a DIY kit: way, pool, distance), or a
   concrete pool, a fibreglass lining or marbelite, which are priced from the pool's size. Then two quick questions,
   details last. The details go to /value-pools-preview/site/lead.php, then the full price shows, whether or not the post got through.
   The data, the rates and the price lines that depend on build.py's tax switch come from the page (#vp-data).
   Sizes are kept in whole centimetres so that the sums are exact (lead.php does the same). Plain ASCII on purpose. */
(function () {
  "use strict";

  var T0 = Date.now();

  /* The ad that brought them, if any: the reference codes in the ad's link (Google's gclid, gbraid or wbraid; Meta's
     fbclid, kept in Meta's fbc form) and its utm tags. Kept in this browser for up to 90 days and sent with the form,
     so that a good or bad lead can be reported back against its ad. Nothing is kept when the link carries none.
     The same block is in price.js and contact.js. */
  var AD_KEY = "vp-ad";
  function adGet() {
    try { var a = JSON.parse(localStorage.getItem(AD_KEY)); return a && Date.now() - a.t < 90 * 864e5 ? a : {}; } catch (e) { return {}; }
  }
  (function adKeep() {
    var q = new URLSearchParams(location.search), a = { t: Date.now() }, any = false;
    ["gclid", "gbraid", "wbraid", "fbclid", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"].forEach(function (k) {
      var v = q.get(k);
      if (v) { a[k] = v.slice(0, 300); any = true; }
    });
    if (!any) return;
    if (a.fbclid) a.fbc = "fb.1." + a.t + "." + a.fbclid;
    delete a.fbclid;
    try { localStorage.setItem(AD_KEY, JSON.stringify(a)); } catch (e) { /* private browsing */ }
  })();
  function leadId() {
    var b = new Uint8Array(8), s = "", i;
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(b); else for (i = 0; i < 8; i++) b[i] = Math.random() * 256;
    for (i = 0; i < 8; i++) s += (b[i] < 16 ? "0" : "") + b[i].toString(16);
    return s;
  }
  function adFields() {
    var a = adGet();
    return {
      "lead_id": leadId(), "ad_at": a.t ? new Date(a.t).toISOString() : "",
      "gclid": a.gclid || "", "gbraid": a.gbraid || "", "wbraid": a.wbraid || "", "fbc": a.fbc || "",
      "utm_source": a.utm_source || "", "utm_medium": a.utm_medium || "", "utm_campaign": a.utm_campaign || "",
      "utm_content": a.utm_content || "", "utm_term": a.utm_term || ""
    };
  }
  var D = JSON.parse(document.getElementById("vp-data").textContent);
  var T = D.t;
  var KEY = "vp-estimate-v3";
  var ORDERS = {
    shell: ["kind", "way", "pool", "dist", "about", "you", "result"],
    size: ["kind", "size", "about", "you", "result"]
  };
  var STAGE = { kind: 0, way: 0, pool: 0, size: 1, dist: 1, about: 2, you: 2, result: 3 };
  var DIMS = ["L", "W", "S", "D"];

  var stepEl = document.getElementById("step");
  var sideEl = document.getElementById("side");
  var form = document.getElementById("est");
  var card = document.getElementById("est-card");
  var stages = document.querySelectorAll("#stages li");
  var mem = {};      // the details typed on the last step: kept in memory only, never stored
  var busy = false;

  function load() { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function money(n) { return "R" + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0"); }
  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function pool(id) { return id ? find(D.pools, id) : null; }
  function band(id) { return id ? find(D.bands, id) : null; }
  function kind(id) { return id ? find(D.kinds, id) : null; }
  function isWay(k) { return D.wayOrder.indexOf(k) > -1; }
  function bySize() { return !!(kind(st.kind) && st.kind !== "shell"); }
  function minPrice(w) { return Math.min.apply(null, D.pools.map(function (p) { return p[w]; })); }
  function cheapest(w) { return D.pools.reduce(function (m, p) { return p[w] < m[w] ? p : m; }); }
  function reduceMotion() { return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches; }
  function img(p, alt) {
    return '<img src="' + p.img + '"' + (p.img2x ? ' srcset="' + p.img + " 1x, " + p.img2x + ' 2x"' : "") +
      ' width="' + p.w + '" height="' + p.h + '" style="--w:' + p.w + '" alt="' + esc(alt) + '" loading="lazy">';
  }

  /* ------------------------------------------------ sizes and the sums (the same as lead.php) */
  // centimetres to "7.5 m"
  function metres(cm) { return (cm / 100).toFixed(2).replace(/\.?0+$/, "") + "\u00a0m"; }
  // what someone typed ("7,5", "7.5 m") to whole centimetres, or NaN
  function toCm(s) {
    s = String(s).trim().replace(/\s*m$/i, "").replace(",", ".");
    if (!/^\d{1,2}(\.\d{1,2})?$|^\.\d{1,2}$/.test(s)) return NaN;
    return Math.round(parseFloat(s) * 100);
  }
  function sizeErrs(z) {
    var R = D.limits, e = {};
    DIMS.forEach(function (k) {
      var v = z[k], r = R[k];
      if (!(v >= r[0] && v <= r[1])) e[k] = "Between " + metres(r[0]) + " and " + metres(r[1]) + ", please.";
    });
    if (!e.S && !e.D && z.D < z.S) e.D = "The deep end can\u2019t be shallower than the shallow end.";
    return e;
  }
  function sizeOk() { return Object.keys(sizeErrs(st)).length === 0; }
  // area: floor plus walls, rounded up to a whole square metre; vol2 is the water in litres times 2000
  function measure(z) {
    var sd = z.S + z.D;
    return { A: Math.ceil((z.L * z.W + (z.L + z.W) * sd) / 10000), vol2: z.L * z.W * sd };
  }
  function litres(vol2) { return Math.round(vol2 / 2000); }
  function lineQty(ln, m) {
    if (ln.rule === "area") return { qty: m.A, unit: ln.price };
    if (ln.rule === "fixed") return { qty: 1, unit: ln.price };
    // "pump": the first band whose test the volume passes; the last band is one per so many litres
    for (var i = 0; i < ln.bands.length; i++) {
      var b = ln.bands[i], lim = b[1] * 2000;
      if (b[0] === "lt" && m.vol2 < lim) return { qty: 1, unit: b[2] };
      if (b[0] === "le" && m.vol2 <= lim) return { qty: 1, unit: b[2] };
      if (b[0] === "per") return { qty: Math.ceil(m.vol2 / lim), unit: b[2] };
    }
    return { qty: 0, unit: 0 };
  }
  function lines() {
    var m = measure(st), r = D.rates[st.kind];
    return r.lines.map(function (ln) {
      var q = lineQty(ln, m);
      return { label: ln.label, qty: q.qty, unit: q.unit, amount: q.qty * q.unit, rule: ln.rule };
    });
  }
  function total() {
    if (bySize()) return sizeOk() ? lines().reduce(function (s, l) { return s + l.amount; }, 0) : 0;
    var p = pool(st.pool), b = band(st.dist);
    return (p ? p[st.way] : 0) + (b ? b.price : 0);
  }
  function dimsText() { return metres(st.L) + " \u00d7 " + metres(st.W) + ", " + metres(st.S) + " to " + metres(st.D) + " deep"; }

  /* ------------------------------------------------ the state */
  var st = load();
  function fresh() { st.sent = false; st.sentOk = null; st.via = null; }
  if (!kind(st.kind)) { st.kind = "shell"; st.kindOk = false; }
  if (!isWay(st.way)) { st.way = D.wayOrder[0]; st.wayOk = false; } // set and plumbed until they choose
  if (!st.group) st.group = "all";
  DIMS.forEach(function (k) { if (typeof st[k] !== "number") st[k] = D.start[k]; });
  var q = new URLSearchParams(location.search);
  var qPool = pool(q.get("pool")) ? q.get("pool") : null;
  var qWay = isWay(q.get("way")) ? q.get("way") : null;
  var qKind = kind(q.get("kind")) ? q.get("kind") : (qPool || qWay ? "shell" : null);
  if ((qKind && qKind !== st.kind) || (qPool && qPool !== st.pool) || (qWay && qWay !== st.way)) { if (st.sent) fresh(); st.at = null; }
  if (qKind) { st.kind = qKind; st.kindOk = true; }
  if (qPool) st.pool = qPool;
  if (qWay) { st.way = qWay; st.wayOk = true; }
  function order() { return ORDERS[bySize() ? "size" : "shell"]; }
  var at = order().indexOf(st.at) > -1 ? st.at : null;

  function answered(step) {
    switch (step) {
      case "kind": return !!st.kindOk;
      case "way": return !!st.wayOk;
      case "pool": return !!pool(st.pool);
      case "dist": return !!band(st.dist);
      case "size": return !!st.sizeOk && sizeOk();
      case "about": return !!(find(D.when, st.when) && find(D.who, st.who));
      case "you": return !!st.sent;
      default: return false;
    }
  }
  function firstOpen() {
    var o = order();
    for (var i = 0; i < o.length; i++) if (!answered(o[i])) return o[i];
    return "result";
  }

  /* ------------------------------------------------ the answers so far */
  function row(k, v) { return "<div><dt>" + esc(k) + "</dt><dd>" + esc(v) + "</dd></div>"; }
  function side() {
    if (!st.kindOk) {
      sideEl.innerHTML = "<h2>Your price</h2>" + '<p class="run-from">' + esc(T.sideStart) + '</p><p class="run-note">Your answers show here as you tap.</p>';
      return;
    }
    if (bySize()) {
      var k = kind(st.kind), ok = sizeOk(), m = ok ? measure(st) : null, rows = row("What", k.name);
      if (st.sizeOk && ok) rows += row("Size", dimsText()) + row(k.areaWord, m.A + "\u00a0m\u00b2");
      if (find(D.when, st.when)) rows += row("When", find(D.when, st.when).label);
      var run = st.sizeOk && ok
        ? '<p class="run">' + money(total()) + '</p><p class="run-note">' + esc(T.yourTotal) + "</p>"
        : '<p class="run-from">' + esc(k.from) + '</p><p class="run-note">Your answers show here as you tap.</p>';
      sideEl.innerHTML = "<h2>" + esc(k.sideH) + "</h2><dl>" + rows + "</dl>" + run;
      return;
    }
    var p = pool(st.pool), b = band(st.dist), w = D.ways[st.way];
    var rows2 = "";
    if (st.kindOk) rows2 += row("What", kind("shell").name);
    if (st.wayOk) rows2 += row("How", w.name);
    if (p) rows2 += row("Pool", p.name + ", " + p.dims);
    if (b) rows2 += row("Delivery", b.label + ", " + (b.price ? money(b.price) : "free"));
    if (find(D.when, st.when)) rows2 += row("When", find(D.when, st.when).label);
    var shown = p || cheapest(st.way);
    var run2 = p
      ? '<p class="run">' + money(total()) + '</p><p class="run-note">' + esc(b ? T.yourTotal : T.soFar) + "</p>"
      : '<p class="run">from ' + money(minPrice(st.way)) + '</p><p class="run-note">' + esc(w.name) + ". Your answers show here as you tap.</p>";
    sideEl.innerHTML = "<h2>Your pool</h2>" + '<div class="side-pic">' + img(shown, p ? "Top view of the " + p.name + " pool" : "") + "</div>" +
      (rows2 ? "<dl>" + rows2 + "</dl>" : "") + run2;
  }

  /* ------------------------------------------------ the steps */
  function opt(attrs, inner, pressed, cls) {
    return '<button type="button" class="opt ' + (cls || "") + '" ' + attrs + ' aria-pressed="' + (pressed ? "true" : "false") + '">' + inner + "</button>";
  }
  function head(h, help) {
    return '<h2 class="q-h" tabindex="-1">' + esc(h) + "</h2>" + (help ? '<p class="q-help">' + esc(help) + "</p>" : "");
  }
  function nav(next) {
    var i = order().indexOf(at);
    var back = i > 0 ? '<button type="button" class="back" data-back>Back</button>' : "<span></span>";
    return '<div class="est-nav">' + back + (next || "") + "</div>";
  }
  function field(id, label, type, auto, max, extra, hidden) {
    return '<div class="field" id="w-' + id + '"' + (hidden ? " hidden" : "") + '><label for="f-' + id + '">' + esc(label) + '</label><input id="f-' + id + '" name="' + id +
      '" type="' + type + '" autocomplete="' + auto + '" maxlength="' + max + '" value="' + esc(mem[id] || "") + '" ' + (extra || "") +
      '><span class="err" id="e-' + id + '"></span></div>';
  }
  function dim(k, label) {
    var v = st[k] ? String(st[k] / 100) : "";
    return '<div class="field dim"><label for="d-' + k + '">' + esc(label) + '</label><span class="dim-in"><input id="d-' + k + '" data-dim="' + k +
      '" type="text" inputmode="decimal" autocomplete="off" maxlength="6" value="' + esc(v) + '"><span class="unit" aria-hidden="true">m</span></span>' +
      '<span class="err" id="e-d-' + k + '"></span></div>';
  }

  var views = {
    kind: function () {
      var out = "";
      D.kindGroups.forEach(function (g) {
        out += '<div class="qgroup" role="group" aria-label="' + esc(g.name) + '"><h3>' + esc(g.name) + '</h3><div class="opts two">' +
          D.kinds.filter(function (k) { return k.group === g.id; }).map(function (k) {
            var from = k.id === "shell"
              ? '<span class="ok-from">Set and plumbed from <strong>' + money(minPrice("installed")) + "</strong></span>" +
                '<span class="ok-from2">DIY kit from ' + money(minPrice("diy")) + "</span>"
              : '<span class="ok-from">' + esc(k.from) + "</span>";
            return opt('data-set="kind" data-val="' + k.id + '"', "<b>" + esc(k.name) + "</b><small>" + esc(k.short) + "</small>" + from,
              st.kindOk && st.kind === k.id, "opt-kind");
          }).join("") + "</div></div>";
      });
      return head("What would you like priced?", "") + '<div class="q-body">' + out + "</div>" + nav();
    },
    way: function () {
      return head("How do you want your pool?", T.wayHelp) + '<div class="q-body"><div class="opts two">' +
        D.wayOrder.map(function (k) {
          var w = D.ways[k], p = pool(st.pool); // a pool chosen already (?pool=): show its own price for each way
          return opt('data-set="way" data-val="' + k + '"',
            '<img src="' + w.img + '" width="' + w.imgW + '" height="' + w.imgH + '" alt="" loading="lazy">' +
            '<span class="ow-t"><b>' + esc(w.name) + "</b><small>" + esc(w.short) + '</small><span class="ow-from">' +
            (p ? esc(p.name) + " " : "from ") + "<strong>" + money(p ? p[k] : minPrice(k)) + "</strong></span></span>",
            st.way === k, "opt-way");
        }).join("") + "</div></div>" + nav();
    },
    pool: function () {
      var chips = [{ id: "all", name: "All " + D.pools.length }].concat(D.groups).map(function (g) {
        return '<button type="button" class="chip" data-group="' + g.id + '" aria-pressed="' + (st.group === g.id) + '">' +
          esc(g.name) + (g.range ? ", " + esc(g.range) : "") + "</button>";
      }).join("");
      var list = D.pools.filter(function (p) { return st.group === "all" || p.group === st.group; }).map(function (p) {
        return opt('data-set="pool" data-val="' + p.id + '"',
          '<span class="mini" aria-hidden="true">' + img(p, "") + '</span><span class="op-t"><b>' + esc(p.name) + "</b><small>" +
          esc(p.dims) + ", " + esc(p.depth) + ' deep</small><span class="op-p">' + money(p[st.way]) + "</span></span>",
          st.pool === p.id, "opt-pool");
      }).join("");
      return head("Which pool?", "Seen from above, drawn to the same scale. Prices for " + D.ways[st.way].lower + T.vatInc + ".") +
        '<div class="q-body"><div class="chips" role="group" aria-label="Show sizes">' + chips + '</div><div class="opts pools">' + list + "</div></div>" + nav();
    },
    dist: function () {
      return head("How far from " + D.from + " is it going?", "Roughly, by road. Delivery is free within 50\u00a0km.") +
        '<div class="q-body"><div class="opts dist">' + D.bands.map(function (b) {
          return opt('data-set="dist" data-val="' + b.id + '"',
            '<span class="od-row"><b>' + esc(b.label) + '</b><span class="od-p">' + (b.price ? money(b.price) : "Free") + "</span></span>" +
            (b.hint ? "<small>" + esc(b.hint) + "</small>" : ""),
            st.dist === b.id, "opt-dist");
        }).join("") + "</div></div>" + nav();
    },
    size: function () {
      var k = kind(st.kind);
      return head(k.sizeQ, k.sizeHelp) + '<div class="q-body"><div class="dims">' +
        dim("L", "Length") + dim("W", "Width") + dim("S", "Depth at the shallow end") + dim("D", "Depth at the deep end") +
        '</div><p class="q-help dims-note">' + esc(D.t.depthNote) + '</p><p class="dims-out" id="dims-out" aria-live="polite">' + dimsOut() + "</p></div>" +
        nav('<button type="button" class="btn" data-size>Next</button>');
    },
    about: function () {
      function group(key, title, list) {
        return '<div class="qgroup" role="group" aria-label="' + esc(title) + '"><h3>' + esc(title) + '</h3><div class="opts two">' +
          list.map(function (x) { return opt('data-set="' + key + '" data-val="' + x.id + '"', "<b>" + esc(x.label) + "</b>", st[key] === x.id); }).join("") +
          "</div></div>";
      }
      return head("Two quick ones", "") + '<div class="q-body">' + group("when", "When would you like it?", D.when) + group("who", "Who is it for?", D.who) + "</div>" +
        nav('<button type="button" class="btn" data-next' + (answered("about") ? "" : " disabled") + ">Next</button>");
    },
    you: function () {
      var byMail = mem.via === "email";
      var via = '<fieldset class="field"><legend>How should we reply?</legend><div class="via-opts">' + D.via.map(function (v) {
        return '<label class="via-opt"><input type="radio" name="via" value="' + v.id + '"' + (mem.via === v.id ? " checked" : "") + "> " + esc(v.label) + "</label>";
      }).join("") + '</div><span class="err" id="e-via"></span></fieldset>';
      return head("Last step: your details", "Your price shows on the next screen straight away.") + '<div class="q-body">' +
        field("name", "Your name", "text", "name", 120, "") + via +
        field("mobile", "Mobile number", "tel", "tel", 40, 'inputmode="tel"', byMail) +
        field("email", "Email", "email", "email", 160, 'inputmode="email"', !byMail) +
        field("suburb", "Suburb or town", "text", "address-level2", 120, "") +
        '<div class="field check"><label><input type="checkbox" id="f-consent" name="consent" value="yes"> <span>' +
        'I agree that Value Pools may use these details to contact me about my pool, as the <a href="/value-pools-preview/site/privacy/">privacy notice</a> explains.</span></label>' +
        '<span class="err" id="e-consent"></span></div></div>' +
        nav('<button type="submit" class="btn btn-lg" id="send">Show my price</button>');
    },
    result: function () {
      var v = find(D.via, st.via), what, top, bill, inc, exc, note;
      if (bySize()) {
        var k = kind(st.kind), r = D.rates[st.kind], m = measure(st);
        what = k.name + ", " + metres(st.L) + " \u00d7 " + metres(st.W);
        top = (T.vatLine ? T.vatLine + " " : "") + k.topNote;
        bill = '<div class="line note"><dt>' + esc(k.areaWord) + ": " + esc(dimsText()) + "</dt><dd>" + m.A + "\u00a0m\u00b2</dd></div>" +
          lines().map(function (l) {
            var how = l.rule === "area" ? ", " + l.qty + "\u00a0m\u00b2 at " + money(l.unit) : (l.qty > 1 ? ", " + l.qty + " at " + money(l.unit) : "");
            return '<div class="line"><dt>' + esc(l.label + how) + "</dt><dd>" + money(l.amount) + "</dd></div>";
          }).join("");
        inc = r.includes; exc = r.excludes; note = k.lower;
      } else {
        var p = pool(st.pool), b = band(st.dist), w = D.ways[st.way];
        what = p.name + ", " + w.lower;
        top = (T.vatLine ? T.vatLine + " " : "") + (b.price ? "Delivery included." : "Delivery is free.");
        bill = '<div class="line"><dt>' + esc(p.name) + ", " + esc(w.lower) + "</dt><dd>" + money(p[st.way]) + "</dd></div>" +
          '<div class="line"><dt>Delivery, ' + esc(b.label) + "</dt><dd>" + (b.price ? money(b.price) : "Free") + "</dd></div>";
        inc = w.includes; exc = w.excludes; note = p.name;
      }
      var status = st.sentOk
        ? '<p class="est-status" role="status">Thank you. We have your details, and we\u2019ll contact you ' + esc(v ? v.how : "") + " about your " + esc(note) +
          ". We confirm the price " + esc(bySize() ? "after we\u2019ve seen the site" : "and a delivery date") + " with you before you order.</p>"
        : '<p class="est-status is-bad" role="status">We couldn\u2019t send your details just now. Your price is above: please email us at <a href="' +
          D.mailto + '">' + esc(D.email) + "</a> with your name and " + esc(bySize() ? "your pool\u2019s size" : "the pool you chose") + ", and we\u2019ll reply.</p>";
      return '<div class="est-result"><div class="est-top" tabindex="-1"><p class="est-top-what">' + esc(what) +
        '</p><p class="est-top-p">' + money(total()) + "</p><p>" + esc(top) + "</p></div>" +
        '<dl class="bill">' + bill + '<div class="line total"><dt>' + esc(T.total) + "</dt><dd>" + money(total()) + "</dd></div></dl>" +
        '<div class="est-inc"><div class="yes"><h3>Included</h3><ul>' + inc.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") +
        '</ul></div><div class="no"><h3>Not included</h3><ul>' + exc.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></div></div>" +
        status +
        '<p class="est-fine">This is an estimate from our price list, not a quotation. We confirm the final price in writing before you order. See our <a href="/value-pools-preview/site/terms/">terms</a>.</p>' +
        '<div class="est-after"><button type="button" class="btn btn-line" data-print>Print or save</button>' +
        '<button type="button" class="btn" data-again>Price another</button></div></div>';
    }
  };

  function dimsOut() {
    if (!sizeOk()) return "";
    var m = measure(st), k = kind(st.kind);
    return esc(k.areaWord) + ": " + m.A + "\u00a0m\u00b2. Water: about " + money(litres(m.vol2)).slice(1) + "\u00a0litres.";
  }

  function show(step, focus) {
    at = step;
    st.at = step;
    save();
    stepEl.innerHTML = views[step]();
    var n = STAGE[step];
    for (var i = 0; i < stages.length; i++) {
      stages[i].classList.toggle("is-on", i === n);
      stages[i].classList.toggle("is-done", i < n);
      if (i === n) stages[i].setAttribute("aria-current", "step"); else stages[i].removeAttribute("aria-current");
    }
    var lab = document.getElementById("stage-2");
    if (lab) lab.textContent = bySize() ? "Size" : "Delivery";
    side();
    if (focus) {
      var h = stepEl.querySelector(".q-h, .est-top");
      if (h && h.focus) h.focus({ preventScroll: true });
      var top = card.getBoundingClientRect().top + window.scrollY - 16;
      if (window.scrollY > top) window.scrollTo({ top: top, behavior: reduceMotion() ? "auto" : "smooth" });
    }
  }
  function advance() { show(firstOpen(), true); }

  /* ------------------------------------------------ taps */
  stepEl.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("button") : null;
    if (!b || b.disabled) return;
    if (b.dataset.set) {
      var key = b.dataset.set, val = b.dataset.val;
      if (st.sent && st[key] !== val) fresh();
      if (key === "kind" && st.kind !== val) st.sizeOk = false; // a new pool's size and the size of the pool you have are asked apart
      st[key] = val;
      if (key === "way") st.wayOk = true;
      if (key === "kind") st.kindOk = true;
      save();
      if (key === "when" || key === "who") {
        var sib = b.parentNode.querySelectorAll(".opt");
        for (var i = 0; i < sib.length; i++) sib[i].setAttribute("aria-pressed", String(sib[i] === b));
        var nx = stepEl.querySelector("[data-next]");
        if (nx) nx.disabled = !answered("about");
        side();
        if (answered("about") && key === "who") setTimeout(advance, reduceMotion() ? 0 : 220);
        return;
      }
      var all = stepEl.querySelectorAll('[data-set="' + key + '"]');
      for (var j = 0; j < all.length; j++) all[j].setAttribute("aria-pressed", String(all[j] === b));
      setTimeout(advance, reduceMotion() ? 0 : 180);
      return;
    }
    if (b.dataset.group) { st.group = b.dataset.group; save(); show("pool", false); return; }
    if ("size" in b.dataset) { checkSize(true); return; }
    if ("next" in b.dataset) { advance(); return; }
    if ("back" in b.dataset) { var o = order(); show(o[Math.max(0, o.indexOf(at) - 1)], true); return; }
    if ("print" in b.dataset) { window.print(); return; }
    if ("again" in b.dataset) {
      var keep = {};
      DIMS.forEach(function (k) { keep[k] = st[k]; });
      st = { group: "all", kind: "shell", kindOk: false, way: D.wayOrder[0], wayOk: false, L: keep.L, W: keep.W, S: keep.S, D: keep.D };
      save();
      history.replaceState(null, "", location.pathname);
      show("kind", true);
    }
  });

  // The size step: each box updates the sums as it's typed; Next checks all four.
  function readDims() {
    var z = {};
    DIMS.forEach(function (k) { var el = document.getElementById("d-" + k); z[k] = el ? toCm(el.value) : NaN; });
    return z;
  }
  function checkSize(go) {
    var z = readDims(), errs = sizeErrs(z), first = null;
    DIMS.forEach(function (k) {
      var el = document.getElementById("d-" + k), msg = errs[k] || "";
      if (!go && !msg) document.getElementById("e-d-" + k).textContent = "";
      if (go) {
        document.getElementById("e-d-" + k).textContent = msg;
        el.setAttribute("aria-invalid", msg ? "true" : "false");
        if (msg) el.setAttribute("aria-describedby", "e-d-" + k); else el.removeAttribute("aria-describedby");
        if (msg && !first) first = el;
      }
    });
    var ok = Object.keys(errs).length === 0;
    if (ok) {
      var changed = DIMS.some(function (k) { return st[k] !== z[k]; });
      if (changed && st.sent) fresh();
      DIMS.forEach(function (k) { st[k] = z[k]; });
    }
    if (go) {
      if (first) { first.focus(); return; }
      st.sizeOk = true;
      save();
      advance();
      return;
    }
    if (!ok) st.sizeOk = false;
    save();
    var out = document.getElementById("dims-out");
    if (out) out.innerHTML = ok ? dimsOut() : "";
    side();
  }
  stepEl.addEventListener("input", function (e) { if (e.target.dataset && e.target.dataset.dim) checkSize(false); });

  // How should we reply: the mobile field, or the email field for "Email".
  stepEl.addEventListener("change", function (e) {
    if (e.target.name !== "via") return;
    var byMail = e.target.value === "email";
    document.getElementById("w-mobile").hidden = byMail;
    document.getElementById("w-email").hidden = !byMail;
  });

  /* ------------------------------------------------ details, the post, then the price */
  function digits(s) { return s.replace(/\D/g, ""); }
  function okMobile(s) { var n = digits(s).length; return /^[+\d\s().-]+$/.test(s) && n >= 9 && n <= 15; }
  function okEmail(s) {
    var at = s.lastIndexOf("@");
    return s.length <= 160 && at > 0 && at <= 64 &&
      /^[A-Za-z0-9_%+'-]+(\.[A-Za-z0-9_%+'-]+)*@([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/.test(s);
  }
  function val(id) { var el = document.getElementById("f-" + id); return el ? el.value.trim() : ""; }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (at === "size") { checkSize(true); return; }
    if (at !== "you" || busy) return;
    var checked = form.querySelector('input[name="via"]:checked');
    var c = { name: val("name"), via: checked ? checked.value : "", mobile: val("mobile"), email: val("email"), suburb: val("suburb"),
              consent: document.getElementById("f-consent").checked };
    var byMail = c.via === "email";
    var errs = {
      name: c.name.length < 2 ? "Please give your name." : "",
      via: find(D.via, c.via) ? "" : "Please choose how we should reply.",
      mobile: !byMail && !okMobile(c.mobile) ? "Please give a mobile number we can reach you on." : "",
      email: byMail && !okEmail(c.email) ? "Please give a working email address." : "",
      suburb: c.suburb.length < 2 ? "Please give your suburb or town." : "",
      consent: c.consent ? "" : "Please tick this box so that we may contact you."
    };
    var first = null;
    Object.keys(errs).forEach(function (k) {
      document.getElementById("e-" + k).textContent = errs[k];
      var el = k === "via" ? null : document.getElementById("f-" + k);
      if (el) {
        el.setAttribute("aria-invalid", errs[k] ? "true" : "false");
        if (errs[k]) el.setAttribute("aria-describedby", "e-" + k); else el.removeAttribute("aria-describedby");
      }
      if (errs[k] && !first) first = el || form.querySelector('input[name="via"]');
    });
    if (first) { first.focus(); return; }
    mem = c;
    busy = true;
    var btn = document.getElementById("send");
    btn.disabled = true;
    btn.textContent = "Sending\u2026";
    var s = bySize();
    post({
      "kind": "estimate", "job": st.kind,
      "pool": s ? "" : st.pool, "way": s ? "" : st.way, "dist": s ? "" : st.dist,
      "len": s ? String(st.L) : "", "wid": s ? String(st.W) : "", "shal": s ? String(st.S) : "", "deep": s ? String(st.D) : "",
      "when": st.when || "", "who": st.who || "",
      "name": c.name, "via": c.via, "mobile": byMail ? "" : c.mobile, "email": byMail ? c.email : "", "suburb": c.suburb,
      "consent": "yes", "website": document.getElementById("website").value, "elapsed": String(Date.now() - T0)
    }).then(function (ok) {
      busy = false;
      st.sent = true;
      st.sentOk = ok;
      st.via = c.via;
      show("result", true);
    });
  });

  function post(fields) {
    var body = new URLSearchParams();
    Object.keys(fields).forEach(function (k) { body.append(k, fields[k]); });
    var ad = adFields();
    Object.keys(ad).forEach(function (k) { body.append(k, ad[k]); });
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 15000) : null;
    return fetch(D.api, { method: "POST", body: body, headers: { "Accept": "application/json" }, credentials: "same-origin", signal: ctl ? ctl.signal : undefined })
      .then(function (r) {
        if (!r.ok) return false;
        return r.json().then(function (j) { return !!(j && j.ok === true); }, function () { return false; });
      })
      .catch(function () { return false; })
      .then(function (ok) { if (timer) clearTimeout(timer); return ok; });
  }

  /* ------------------------------------------------ start */
  var start = at && (at === "result" ? st.sent : order().indexOf(at) <= order().indexOf(firstOpen())) ? at : firstOpen();
  if ((qKind || qWay || qPool) && !st.sent) start = firstOpen();
  show(start, false);
})();
