(function () {
  var doc = document.documentElement;
  var LANG_KEY = "kp-lang";
  var store = {
    get: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  };

  /* ---------------- Language: 简 / 繁 / EN ---------------- */
  var scriptEl = document.querySelector('script[src*="site.js"]');
  var jsBase = scriptEl ? scriptEl.src.replace(/site\.js.*$/, "") : "";
  var converter = null;
  var converterLoading = null;
  var converted = null; // [[textNode, originalText], ...] while showing Traditional
  var titleEl = document.querySelector("title");
  var titleZh = titleEl ? titleEl.textContent : document.title;
  var titleEn = titleEl ? titleEl.getAttribute("data-en") : "";

  function currentLang() { return doc.getAttribute("data-lang") || "zh-Hans"; }
  function reveal() { doc.classList.remove("t-pending"); }

  function loadConverter() {
    if (converter) return Promise.resolve(converter);
    if (converterLoading) return converterLoading;
    converterLoading = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = jsBase + "opencc-cn2t.js";
      s.onload = function () {
        try {
          converter = window.OpenCC.Converter({ from: "cn", to: "tw" });
          resolve(converter);
        } catch (e) { reject(e); }
      };
      s.onerror = reject;
      document.head.appendChild(s);
    });
    return converterLoading;
  }

  function skip(el) {
    return el.closest('script, style, textarea, [data-show="en"], [data-no-convert]');
  }

  function toTraditional() {
    return loadConverter().then(function (conv) {
      if (currentLang() !== "zh-Hant" || converted) return;
      converted = [];
      var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
      var node;
      while ((node = walker.nextNode())) {
        var text = node.nodeValue;
        if (!text || !/[\u3400-\u9fff]/.test(text)) continue;
        if (!node.parentElement || skip(node.parentElement)) continue;
        var out = conv(text);
        if (out !== text) {
          converted.push([node, text]);
          node.nodeValue = out;
        }
      }
    });
  }

  function toSimplified() {
    if (!converted) return;
    for (var i = 0; i < converted.length; i++) converted[i][0].nodeValue = converted[i][1];
    converted = null;
  }

  function setTitle(lang) {
    if (lang === "en" && titleEn) document.title = titleEn;
    else if (lang === "zh-Hant" && converter) document.title = converter(titleZh);
    else document.title = titleZh;
  }

  function applyLang(lang, remember) {
    doc.setAttribute("data-lang", lang);
    doc.setAttribute("lang", lang);
    if (remember) { try { localStorage.setItem(LANG_KEY, lang); } catch (e) {} }
    var buttons = document.querySelectorAll("[data-set-lang]");
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute("aria-pressed", buttons[i].getAttribute("data-set-lang") === lang ? "true" : "false");
    }
    if (lang === "zh-Hant") {
      toTraditional().then(function () { setTitle(lang); }, function () {}).then(reveal, reveal);
    } else {
      toSimplified();
      setTitle(lang);
      reveal();
    }
  }

  setTimeout(reveal, 3000);
  applyLang(currentLang(), false);

  var langButtons = document.querySelectorAll("[data-set-lang]");
  for (var b = 0; b < langButtons.length; b++) {
    langButtons[b].addEventListener("click", function () {
      var lang = this.getAttribute("data-set-lang");
      if (lang !== currentLang()) applyLang(lang, true);
    });
  }

  /* ---------------- Click to copy (WeChat etc.) ---------------- */
  function copyText(text, done) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }
  function fallbackCopy(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "absolute";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    try { if (document.execCommand("copy")) done(); } catch (e) {}
    document.body.removeChild(ta);
  }
  var copyButtons = document.querySelectorAll("button.copy");
  for (var c = 0; c < copyButtons.length; c++) {
    copyButtons[c].addEventListener("click", function () {
      var btn = this;
      copyText(btn.getAttribute("data-copy"), function () {
        btn.classList.add("copied");
        setTimeout(function () { btn.classList.remove("copied"); }, 1800);
      });
    });
  }

  /* ---------------- "Back" returns to where you were ---------------- */
  var siteLink = document.querySelector(".site-name");
  var homePath = siteLink ? new URL(siteLink.href, location.href).pathname : "/";
  var backLinks = document.querySelectorAll("[data-back]");
  for (var k = 0; k < backLinks.length; k++) {
    backLinks[k].addEventListener("click", function (e) {
      try {
        if (!document.referrer || history.length < 2) return;
        var ref = new URL(document.referrer);
        var listPath = new URL(this.href, location.href).pathname;
        if (ref.origin === location.origin && (ref.pathname === listPath || ref.pathname === homePath)) {
          e.preventDefault();
          history.back();
        }
      } catch (err) {}
    });
  }

  /* ---------------- Notes: full-screen photo viewer ---------------- */
  // Swipe on a phone, arrows or arrow keys on a computer. While it is open there is
  // one extra history entry, so the phone's Back gesture closes it.
  function setUpViewer(links) {
    var en = currentLang() === "en";
    var total = links.length;
    var cur = 0;
    var goal = null; // the photo an arrow is currently scrolling to
    var slides = [];
    var dialog = document.createElement("dialog");
    var track = document.createElement("div");
    var count = document.createElement("div");
    dialog.className = "viewer";
    dialog.setAttribute("aria-label", en ? "Photos" : "照片");
    track.className = "viewer-track";
    count.className = "viewer-count";
    count.setAttribute("aria-live", "polite");

    for (var i = 0; i < total; i++) {
      var slide = document.createElement("div");
      slide.className = "viewer-slide";
      slide.appendChild(document.createElement("img")).alt = "";
      track.appendChild(slide);
      slides.push(slide);
    }
    function button(cls, label, path, onClick) {
      var el = document.createElement("button");
      el.type = "button";
      el.className = cls;
      el.setAttribute("aria-label", label);
      el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
      el.addEventListener("click", onClick);
      return el;
    }
    var closeBtn = button("viewer-close", en ? "Close" : "关闭", "M6 6l12 12M18 6L6 18", leave);
    var prevBtn = button("viewer-prev", en ? "Previous photo" : "上一张", "M15 5l-7 7 7 7", function () { go(cur - 1, true); });
    var nextBtn = button("viewer-next", en ? "Next photo" : "下一张", "M9 5l7 7-7 7", function () { go(cur + 1, true); });
    dialog.appendChild(track);
    dialog.appendChild(count);
    dialog.appendChild(closeBtn);
    if (total > 1) { dialog.appendChild(prevBtn); dialog.appendChild(nextBtn); }
    document.body.appendChild(dialog);

    function inHistory() { return !!(history.state && history.state.kpPhoto); }
    function load(n) {
      var img = slides[n] && slides[n].firstChild;
      if (img && !img.src) img.src = links[n].href;
    }
    function mark(n) {
      cur = n;
      load(n); load(n + 1); load(n - 1);
      count.textContent = total > 1 ? n + 1 + " / " + total : "";
      prevBtn.disabled = n === 0;
      nextBtn.disabled = n === total - 1;
    }
    function go(n, smooth) {
      if (n < 0 || n >= total) return;
      mark(n);
      if (smooth && window.matchMedia("(prefers-reduced-motion: reduce)").matches) smooth = false;
      goal = smooth ? n : null;
      track.scrollTo({ left: n * track.clientWidth, behavior: smooth ? "smooth" : "auto" });
    }
    function show(n) {
      if (!dialog.open) dialog.showModal();
      doc.classList.add("viewer-open");
      go(n, false);
    }
    function hide() {
      if (dialog.open) dialog.close();
      doc.classList.remove("viewer-open");
    }
    function leave() {
      if (inHistory()) history.back(); // popstate then hides it
      else hide();
    }

    Array.prototype.forEach.call(links, function (link, n) {
      link.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        history.pushState({ kpPhoto: true }, "");
        show(n);
      });
    });
    track.addEventListener("scroll", function () {
      var w = track.clientWidth;
      if (!w || !dialog.open) return;
      if (goal !== null) {
        if (Math.abs(track.scrollLeft - goal * w) < 2) goal = null;
        return;
      }
      var n = Math.max(0, Math.min(total - 1, Math.round(track.scrollLeft / w)));
      if (n !== cur) mark(n);
    }, { passive: true });
    ["pointerdown", "touchstart", "wheel"].forEach(function (type) {
      track.addEventListener(type, function () { goal = null; }, { passive: true });
    });
    track.addEventListener("click", function (e) { if (e.target.tagName !== "IMG") leave(); });
    document.addEventListener("keydown", function (e) {
      if (dialog.open && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
        e.preventDefault();
        go(cur + (e.key === "ArrowRight" ? 1 : -1), true);
      }
    });
    dialog.addEventListener("cancel", function (e) { e.preventDefault(); leave(); });
    dialog.addEventListener("close", function () {
      doc.classList.remove("viewer-open");
      if (inHistory()) history.back();
    });
    window.addEventListener("resize", function () { if (dialog.open) go(cur, false); });
    window.addEventListener("popstate", function () { if (inHistory()) show(cur); else hide(); });
    if (inHistory()) show(0); // the page was reloaded with a photo open
  }
  var photoLinks = document.querySelectorAll(".note-photos a");
  if (photoLinks.length && window.HTMLDialogElement && HTMLDialogElement.prototype.showModal) setUpViewer(photoLinks);

  /* ---------------- Picture sizing (for the site's owner) ---------------- */
  // Opening any page with ?edit switches it on in this browser, ?edit=off switches it off.
  var EDIT_KEY = "kp-edit";
  var editParam = new URLSearchParams(location.search).get("edit");
  var editOn = false;
  try {
    if (editParam !== null) {
      if (editParam === "off") localStorage.removeItem(EDIT_KEY);
      else localStorage.setItem(EDIT_KEY, "1");
    }
    editOn = localStorage.getItem(EDIT_KEY) === "1";
  } catch (e) {}
  if (editParam !== null || (editOn && document.querySelector(".prose img"))) {
    var sizer = document.createElement("script");
    sizer.src = jsBase + "image-size.js";
    document.head.appendChild(sizer);
  }

  /* ---------------- Notes: show more ---------------- */
  var paged = document.querySelector("[data-paginate]");
  var moreBtn = document.querySelector("[data-show-more]");
  var shownKey = "kp-shown:" + location.pathname;
  function hiddenItems() { return paged ? paged.querySelectorAll(".is-extra") : []; }
  function showNext(count) {
    var items = hiddenItems();
    for (var i = 0; i < items.length && i < count; i++) items[i].classList.remove("is-extra");
    if (moreBtn && !hiddenItems().length) moreBtn.hidden = true;
    if (paged) store.set(shownKey, String(paged.querySelectorAll(".note-card:not(.is-extra)").length));
  }
  if (paged) {
    var step = parseInt(paged.getAttribute("data-paginate"), 10) || 20;
    var wasShown = parseInt(store.get(shownKey), 10) || 0;
    if (wasShown > step) showNext(wasShown - step);
    if (moreBtn) moreBtn.addEventListener("click", function () { showNext(step); });
  }

  /* ---------------- Lists remember their scroll position ---------------- */
  if (document.body.hasAttribute("data-list")) {
    var scrollKey = "kp-scroll:" + location.pathname;
    var nav = (performance.getEntriesByType && performance.getEntriesByType("navigation")[0]) || {};
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    window.addEventListener("pagehide", function () { store.set(scrollKey, String(window.scrollY)); });

    var restore = function () {};
    if (location.hash.length > 1) {
      var target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (target) {
        if (target.classList.contains("is-extra") && paged) {
          var all = paged.querySelectorAll(".note-card");
          var idx = Array.prototype.indexOf.call(all, target);
          showNext(idx + 1);
        }
        restore = function () { target.scrollIntoView({ block: "center" }); };
        target.classList.add("is-flash");
      }
    } else if (nav.type === "back_forward") {
      var y = parseFloat(store.get(scrollKey));
      if (y > 0) restore = function () { window.scrollTo(0, y); };
    }
    var userMoved = false;
    var markMoved = function () { userMoved = true; };
    window.addEventListener("wheel", markMoved, { passive: true });
    window.addEventListener("touchstart", markMoved, { passive: true });
    window.addEventListener("keydown", markMoved);
    restore();
    window.addEventListener("load", function () { if (!userMoved) restore(); });
  }
})();
