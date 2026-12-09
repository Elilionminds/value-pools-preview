/* Value Pools: the contact form. Posts to /value-pools-preview/site/lead.php (kind=contact) and says inline whether it got through.
   The form stays hidden without JavaScript; the page then shows the email address instead. Plain ASCII on purpose. */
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
  var form = document.getElementById("contact-form");
  var msg = document.getElementById("c-msg");
  var D = JSON.parse(document.getElementById("vp-data").textContent);
  var busy = false;
  form.hidden = false;

  function el(id) { return document.getElementById("c-" + id); }
  function val(id) { return el(id).value.trim(); }
  function digits(s) { return s.replace(/\D/g, ""); }
  function okMobile(s) { var n = digits(s).length; return /^[+\d\s().-]+$/.test(s) && n >= 9 && n <= 15; }
  function okEmail(s) {
    var at = s.lastIndexOf("@");
    return s.length <= 160 && at > 0 && at <= 64 &&
      /^[A-Za-z0-9_%+'-]+(\.[A-Za-z0-9_%+'-]+)*@([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/.test(s);
  }
  function viaValue() { var c = form.querySelector('input[name="via"]:checked'); return c ? c.value : ""; }

  form.addEventListener("change", function (e) {
    if (e.target.name !== "via") return;
    var byMail = e.target.value === "email";
    document.getElementById("w-mobile").hidden = byMail;
    document.getElementById("w-email").hidden = !byMail;
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (busy) return;
    var c = { name: val("name"), via: viaValue(), mobile: val("mobile"), email: val("email"), suburb: val("suburb"),
              message: val("message"), consent: el("consent").checked };
    var byMail = c.via === "email";
    var errs = {
      name: c.name.length < 2 ? "Please give your name." : "",
      via: D.via.indexOf(c.via) > -1 ? "" : "Please choose how we should reply.",
      mobile: !byMail && !okMobile(c.mobile) ? "Please give a mobile number we can reach you on." : "",
      email: byMail && !okEmail(c.email) ? "Please give a working email address." : "",
      suburb: c.suburb.length < 2 ? "Please give your suburb or town." : "",
      message: c.message.length < 2 ? "Please write your message." : "",
      consent: c.consent ? "" : "Please tick this box so that we may contact you."
    };
    var first = null;
    Object.keys(errs).forEach(function (k) {
      document.getElementById("e-" + k).textContent = errs[k];
      var f = k === "via" ? null : el(k);
      if (f) {
        f.setAttribute("aria-invalid", errs[k] ? "true" : "false");
        if (errs[k]) f.setAttribute("aria-describedby", "e-" + k); else f.removeAttribute("aria-describedby");
      }
      if (errs[k] && !first) first = f || form.querySelector('input[name="via"]');
    });
    if (first) { first.focus(); return; }

    busy = true;
    var btn = document.getElementById("c-send");
    btn.disabled = true;
    btn.textContent = "Sending\u2026";
    msg.className = "form-msg";
    msg.textContent = "";
    post({
      "kind": "contact", "name": c.name, "via": c.via, "mobile": byMail ? "" : c.mobile, "email": byMail ? c.email : "",
      "suburb": c.suburb, "message": c.message, "consent": "yes", "website": el("website").value, "elapsed": String(Date.now() - T0)
    }).then(function (ok) {
      busy = false;
      btn.disabled = false;
      btn.textContent = "Send message";
      if (ok) {
        var how = D.how[c.via];
        form.hidden = true;
        var done = document.getElementById("c-done");
        done.querySelector("p").textContent = "We have your message and we\u2019ll reply " + how + ".";
        done.hidden = false;
        done.querySelector("h2").focus();
      } else {
        msg.className = "form-msg is-bad";
        msg.innerHTML = "We couldn\u2019t send your message just now. Please try again in a minute, or email us at <a href=\"" + D.mailto + "\">" +
          D.email + "</a>.";
      }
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
})();
