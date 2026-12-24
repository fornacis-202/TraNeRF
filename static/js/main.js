/* ---------- Wipe comparison (used twice) ---------- */
function makeWipe(box, opts) {
  opts = opts || {};
  var imgL = box.querySelector(".under-img"), imgR = box.querySelector(".top img");
  var tagL = box.querySelector(".tag.l"), tagR = box.querySelector(".tag.r");
  var pos = 50, dragging = false, lens = null, magOn = false;

  if (opts.magnifier) {
    lens = document.createElement("div");
    lens.className = "lens";
    lens.innerHTML = '<img class="ll" alt=""><div class="lt"><img class="lr" alt=""></div><div class="split"></div>';
    box.appendChild(lens);
  }
  var S = 170, ZOOM = 3;

  function setPos(clientX) {
    var r = box.getBoundingClientRect();
    pos = Math.min(100, Math.max(0, (clientX - r.left) / r.width * 100));
    box.style.setProperty("--pos", pos + "%");
  }
  function moveLens(e) {
    if (!lens || !magOn || e.pointerType !== "mouse") { if (lens) lens.style.display = "none"; return; }
    var r = box.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    lens.style.display = "block";
    // The lens sits above the cursor and stops at the image edges (top, left and right).
    var left = Math.max(0, Math.min(r.width - S, x - S / 2));
    var top = y - S - 14;
    lens.style.left = left + "px"; lens.style.top = Math.max(0, top) + "px";
    var half = lens.clientWidth / 2;
    var W = r.width * ZOOM, H = r.height * ZOOM;
    // clamp so the lens never shows empty space past the image edge
    var ox = Math.min(0, Math.max(2 * half - W, half - x * ZOOM)), oy = Math.min(0, Math.max(2 * half - H, half - y * ZOOM));
    [lens.querySelector(".ll"), lens.querySelector(".lr")].forEach(function (im) {
      im.style.width = W + "px"; im.style.height = H + "px"; im.style.left = ox + "px"; im.style.top = oy + "px";
    });
    var split = ox + W * pos / 100;   // divider position inside the lens
    lens.querySelector(".lt").style.clipPath = "inset(0 0 0 " + Math.max(0, split) + "px)";
    lens.querySelector(".split").style.left = split + "px";
  }
  box.addEventListener("pointerdown", function (e) { dragging = true; box.setPointerCapture(e.pointerId); setPos(e.clientX); moveLens(e); });
  box.addEventListener("pointermove", function (e) { if (dragging || e.pointerType === "mouse") setPos(e.clientX); moveLens(e); });
  box.addEventListener("pointerup", function () { dragging = false; });
  box.addEventListener("pointerleave", function () { if (lens) lens.style.display = "none"; });

  return {
    set: function (srcL, srcR, labL, labR) {
      imgL.src = srcL; imgR.src = srcR; tagL.textContent = labL; tagR.textContent = labR;
      if (lens) { lens.querySelector(".ll").src = srcL; lens.querySelector(".lr").src = srcR; }
    },
    setMagnifier: function (on) { magOn = on; if (lens && !on) lens.style.display = "none"; }
  };
}
function pressGroup(attr, cb) {
  var btns = document.querySelectorAll("[" + attr + "]");
  btns.forEach(function (b) {
    b.addEventListener("click", function () {
      btns.forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
      cb(b.getAttribute(attr));
    });
  });
}

/* ---------- 1. Sampling methods compared ---------- */
(function () {
  var box = document.getElementById("wipe");
  if (!box) return;
  var w = makeWipe(box, { magnifier: true });
  var selL = document.getElementById("selL"), selR = document.getElementById("selR"), mag = document.getElementById("mag");
  var scene = "garden";
  var label = { gt: "Ground Truth", ours: "TraNeRF-Prop (ours)", prop: "Proposal Sampling", occ: "Occupancy Grid" };
  function refresh() {
    w.set("static/images/" + scene + "_" + selL.value + ".webp", "static/images/" + scene + "_" + selR.value + ".webp", label[selL.value], label[selR.value]);
  }
  selL.addEventListener("change", refresh); selR.addEventListener("change", refresh);
  pressGroup("data-scene", function (s) { scene = s; refresh(); });
  mag.addEventListener("change", function () { w.setMagnifier(mag.checked); });
  w.setMagnifier(mag.checked);
  refresh();
})();

/* ---------- 2. Robustness to undersampling ---------- */
(function () {
  var box = document.getElementById("wipe2");
  if (!box) return;
  var w = makeWipe(box);
  var range = document.getElementById("under-range");
  var prop = ["256", "128", "64", "32"], ours = ["25.8", "19.9", "14.7", "10.6"], L = ["8", "7", "6", "5"];
  function src(m, k) { return "static/images/trex_" + m + "_" + k + ".webp"; }
  function refresh() {
    var k = parseInt(range.value, 10);
    w.set(src("prop", k), src("ours", k),
      "Proposal Sampling: " + prop[k - 1] + " samples", "TraNeRF-Prop (ours), L = " + L[k - 1] + ": " + ours[k - 1] + " samples");
  }
  range.addEventListener("input", refresh);
  // Load the other levels once the viewer gets close, so the slider responds instantly.
  var io = new IntersectionObserver(function (es) {
    if (!es[0].isIntersecting) return;
    for (var k = 1; k <= 4; k++) { new Image().src = src("prop", k); new Image().src = src("ours", k); }
    io.disconnect();
  }, { rootMargin: "600px" });
  io.observe(box);
  refresh();
})();

/* ---------- 3. Video carousel: one scene at a time, three methods in sync ---------- */
(function () {
  var root = document.getElementById("carousel");
  if (!root) return;
  var slides = Array.prototype.slice.call(root.querySelectorAll(".slide"));
  var dots = root.querySelector(".dots"), current = 0, visible = false, paused = false;
  function vids(i) { return Array.prototype.slice.call(slides[i].querySelectorAll("video")); }
  function update() {
    var list = vids(current);
    if (!visible || paused) { list.forEach(function (v) { v.pause(); }); return; }
    list.forEach(function (v) { if (!v.src) v.src = v.getAttribute("data-src"); });   // load only what is shown
    list.forEach(function (v) { v.play().catch(function () {}); });
  }
  function show(i) {
    vids(current).forEach(function (v) { v.pause(); });
    current = (i + slides.length) % slides.length;
    paused = false;
    slides.forEach(function (s, n) { s.hidden = n !== current; });
    Array.prototype.forEach.call(dots.children, function (d, n) { d.setAttribute("aria-current", n === current ? "true" : "false"); });
    vids(current).forEach(function (v) { if (v.readyState) v.currentTime = 0; });
    placeArrows();
    update();
  }
  function placeArrows() {
    var row = slides[current].querySelector(".vids"), v = row.querySelector("video");
    var sideBySide = window.matchMedia("(min-width: 641px)").matches;
    var mid = row.offsetTop + slides[current].offsetTop + (sideBySide ? v.offsetHeight : row.offsetHeight) / 2;
    root.querySelectorAll(".arrow").forEach(function (a) { a.style.top = mid + "px"; });
  }
  window.addEventListener("resize", placeArrows);
  window.addEventListener("load", placeArrows);
  slides.forEach(function (s, i) {
    var d = document.createElement("button");
    d.type = "button";
    d.setAttribute("aria-label", "Show " + s.getAttribute("data-name") + " scene");
    d.addEventListener("click", function () { show(i); });
    dots.appendChild(d);
    var list = vids(i), lead = list[0];
    lead.addEventListener("timeupdate", function () {
      list.slice(1).forEach(function (v) { if (v.readyState && Math.abs(v.currentTime - lead.currentTime) > 0.15) v.currentTime = lead.currentTime; });
    });
    list.forEach(function (v) { v.addEventListener("click", function () { paused = !paused; update(); }); });
  });
  root.querySelector(".prev").addEventListener("click", function () { show(current - 1); });
  root.querySelector(".next").addEventListener("click", function () { show(current + 1); });
  new IntersectionObserver(function (es) { visible = es[0].isIntersecting; update(); }, { threshold: 0.2 }).observe(root);
  show(0);
})();
