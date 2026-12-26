/* Drag pictures to a size with the mouse, then copy that size into Pages CMS.
   Loaded by site.js only in the owner's own browser. Nothing is saved from here:
   the size is stored as the picture's ALT text (for example 50%) in Pages CMS. */
(function () {
  var MIN = 10;
  var css = document.createElement("style");
  css.textContent =
    ".kz-pill,.kz-bar{position:fixed;z-index:60;font:600 15px/1.6 var(--sans);color:#f6efe4;background:#1f4d4f;border:0;box-shadow:0 6px 24px rgba(0,0,0,.22)}" +
    ".kz-pill{right:20px;bottom:20px;padding:10px 18px;border-radius:99px;cursor:pointer}" +
    ".kz-bar{left:50%;bottom:20px;transform:translateX(-50%);display:flex;gap:16px;align-items:center;width:max-content;max-width:calc(100% - 24px);padding:12px 14px 12px 20px;border-radius:16px}" +
    ".kz-bar button{flex:none;padding:6px 14px;border:1px solid rgba(246,239,228,.5);border-radius:99px;color:inherit;background:none;font:inherit;cursor:pointer}" +
    ".kz-box{position:absolute;z-index:20;outline:2px dashed #2c6668;outline-offset:2px;pointer-events:none}" +
    ".kz-box>*{pointer-events:auto}" +
    ".kz-tag{position:absolute;top:8px;left:8px;padding:5px 14px;border:0;border-radius:99px;color:#f6efe4;background:#1f4d4f;font:700 14px/1.6 var(--sans);white-space:nowrap;cursor:pointer}" +
    ".kz-dot{position:absolute;bottom:-13px;width:26px;height:26px;padding:0;border:3px solid #fff;border-radius:50%;background:#2c6668;box-shadow:0 1px 6px rgba(0,0,0,.35);touch-action:none}" +
    ".kz-dot[data-side='1']{right:-13px;cursor:nwse-resize}.kz-dot[data-side='-1']{left:-13px;cursor:nesw-resize}" +
    "@media print{.kz-pill,.kz-bar,.kz-box{display:none}}";
  document.head.appendChild(css);

  var HOWTO = "拖图片下方的圆点调大小，满意后点图片左上角的「复制」。";
  var images = Array.prototype.slice.call(document.querySelectorAll(".prose img"));
  var param = new URLSearchParams(location.search).get("edit");
  var boxes = [];
  var bar, message, pill, watcher;

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    node.className = cls;
    node.setAttribute("data-no-convert", "");
    if (tag === "button") node.type = "button";
    if (text) node.textContent = text;
    return node;
  }
  function showBar(text, label, onClick) {
    if (bar) bar.remove();
    bar = el("div", "kz-bar");
    bar.setAttribute("role", "status");
    message = el("span", "", text);
    var btn = el("button", "", label);
    btn.addEventListener("click", onClick);
    bar.appendChild(message);
    bar.appendChild(btn);
    document.body.appendChild(bar);
  }
  function hideBar() { if (bar) bar.remove(); bar = null; }

  /* On phones site.css shows a size s at (50 + s/2)% of the column. */
  function narrow() { return window.matchMedia("(max-width: 640px)").matches; }
  function columnWidth(img) {
    var s = getComputedStyle(img.parentElement);
    return img.parentElement.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
  }
  function sizeFor(img, width) {
    var pct = (width / columnWidth(img)) * 100;
    if (narrow()) pct = pct * 2 - 100;
    return Math.max(MIN, Math.min(100, Math.round(pct)));
  }

  function place() {
    boxes.forEach(function (b) {
      var r = b.img.getBoundingClientRect();
      b.box.style.display = r.width ? "" : "none";
      b.box.style.left = r.left + window.scrollX + "px";
      b.box.style.top = r.top + window.scrollY + "px";
      b.box.style.width = r.width + "px";
      b.box.style.height = r.height + "px";
    });
  }
  function setSize(b, size) {
    b.size = size;
    b.img.setAttribute("data-size", size);
    b.img.style.setProperty("--w", size);
    b.tag.textContent = size + "% · 复制";
    place();
  }

  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return Promise.reject();
  }

  function addBox(img) {
    var b = { img: img, before: img.getAttribute("data-size") };
    b.box = el("div", "kz-box");
    b.tag = el("button", "kz-tag");
    b.size = b.before ? parseInt(b.before, 10) : sizeFor(img, img.getBoundingClientRect().width);
    b.tag.textContent = b.size + "% · 复制";
    b.tag.addEventListener("click", function () {
      var value = b.size + "%";
      var steps = "去后台打开这篇文章，点这张图片，再点弹出的 ALT，把框里原来的字换成 " + value + "，点 ✓，最后保存文章。";
      copy(value).then(
        function () { message.textContent = "已复制 " + value + "。" + steps; b.tag.textContent = value + " · 已复制"; },
        function () { message.textContent = "记下这个数：" + value + "。" + steps; }
      );
    });
    b.box.appendChild(b.tag);
    [-1, 1].forEach(function (side) {
      var dot = el("button", "kz-dot");
      dot.setAttribute("data-side", side);
      dot.setAttribute("aria-label", "拖动调整图片大小");
      dot.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        dot.setPointerCapture(e.pointerId);
        var startX = e.clientX;
        var startW = img.getBoundingClientRect().width;
        function move(ev) {
          // The picture is centred, so it grows on both sides at once.
          setSize(b, sizeFor(img, startW + (ev.clientX - startX) * side * 2));
        }
        function stop() {
          dot.removeEventListener("pointermove", move);
          dot.removeEventListener("pointerup", stop);
          dot.removeEventListener("pointercancel", stop);
        }
        dot.addEventListener("pointermove", move);
        dot.addEventListener("pointerup", stop);
        dot.addEventListener("pointercancel", stop);
      });
      dot.addEventListener("keydown", function (e) {
        var step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        setSize(b, Math.max(MIN, Math.min(100, b.size + step)));
      });
      b.box.appendChild(dot);
    });
    document.body.appendChild(b.box);
    boxes.push(b);
  }

  function start() {
    pill.hidden = true;
    images.forEach(addBox);
    showBar(HOWTO, "退出", stop);
    place();
    window.addEventListener("resize", place);
    if (window.ResizeObserver) {
      watcher = new ResizeObserver(place);
      watcher.observe(document.body);
      images.forEach(function (img) { watcher.observe(img); });
    }
  }
  function stop() {
    // Only a preview: put every picture back to what is really saved.
    boxes.forEach(function (b) {
      if (b.before) { b.img.setAttribute("data-size", b.before); b.img.style.setProperty("--w", b.before); }
      else { b.img.removeAttribute("data-size"); b.img.style.removeProperty("--w"); }
      b.box.remove();
    });
    boxes = [];
    if (watcher) watcher.disconnect();
    window.removeEventListener("resize", place);
    hideBar();
    pill.hidden = false;
  }

  if (param !== null) {
    showBar(
      param === "off"
        ? "调整图片大小的功能已在这个浏览器里关闭。"
        : "已在这个浏览器里开启。以后打开有图片的文章，右下角会出现「调整图片大小」，只有你看得到。",
      "知道了", hideBar);
  }
  if (images.length && param !== "off") {
    pill = el("button", "kz-pill", "调整图片大小");
    pill.addEventListener("click", start);
    document.body.appendChild(pill);
  }
})();
