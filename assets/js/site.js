(function () {
  function copyText(text, done) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(text, done); });
    } else {
      fallback(text, done);
    }
  }

  function fallback(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "absolute";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    try {
      if (document.execCommand("copy")) done();
    } catch (e) {}
    document.body.removeChild(ta);
  }

  var buttons = document.querySelectorAll("button.copy");
  for (var i = 0; i < buttons.length; i++) {
    (function (btn) {
      var hint = btn.querySelector(".copy-hint");
      btn.addEventListener("click", function () {
        copyText(btn.getAttribute("data-copy"), function () {
          btn.classList.add("copied");
          if (hint) hint.textContent = "copied";
          setTimeout(function () {
            btn.classList.remove("copied");
            if (hint) hint.textContent = "copy";
          }, 1800);
        });
      });
    })(buttons[i]);
  }
})();
