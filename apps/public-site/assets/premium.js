(function () {
  "use strict";

  document.documentElement.classList.add("js");
  var reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ── Mobile navigation ──────────────────────────────────────────────
  var header = document.getElementById("siteHeader");
  var navToggle = document.getElementById("navToggle");
  var primaryNav = document.getElementById("primaryNav");
  if (header && navToggle && primaryNav) {
    var setNav = function (open) {
      header.classList.toggle("nav-open", open);
      navToggle.setAttribute("aria-expanded", open ? "true" : "false");
    };
    navToggle.addEventListener("click", function () {
      setNav(!header.classList.contains("nav-open"));
    });
    primaryNav.addEventListener("click", function (ev) {
      if (ev.target && ev.target.closest && ev.target.closest("a")) setNav(false);
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") setNav(false);
    });
    document.addEventListener("click", function (ev) {
      if (header.classList.contains("nav-open") && !header.contains(ev.target)) setNav(false);
    });
  }

  // ── Reveal on scroll ───────────────────────────────────────────────
  var revealNodes = document.querySelectorAll(".reveal");
  if (revealNodes.length) {
    if (reducedMotion || !("IntersectionObserver" in window)) {
      for (var r = 0; r < revealNodes.length; r++) revealNodes[r].classList.add("is-visible");
    } else {
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
      revealNodes.forEach(function (node) { observer.observe(node); });
    }
  }

  // ── Pointer tilt for premium glass cards ───────────────────────────
  var finePointer = window.matchMedia && window.matchMedia("(pointer: fine)").matches;
  if (finePointer && !reducedMotion) {
    var tiltCards = document.querySelectorAll(".tilt-card");
    tiltCards.forEach(function (card) {
      card.addEventListener("pointermove", function (ev) {
        var rect = card.getBoundingClientRect();
        var px = (ev.clientX - rect.left) / rect.width - 0.5;
        var py = (ev.clientY - rect.top) / rect.height - 0.5;
        card.style.setProperty("--ry", (px * 8).toFixed(2) + "deg");
        card.style.setProperty("--rx", (-py * 8).toFixed(2) + "deg");
        card.style.setProperty("--lift", "-5px");
      });
      card.addEventListener("pointerleave", function () {
        card.style.setProperty("--ry", "0deg");
        card.style.setProperty("--rx", "0deg");
        card.style.setProperty("--lift", "0px");
      });
    });
  }

  // ── Hero 3D wireframe scene (Canvas 2D with real 3D projection) ───
  var canvas = document.getElementById("heroCanvas");
  if (canvas && canvas.getContext) {
    var ctx = canvas.getContext("2d");
    var host = canvas.parentElement;
    var width = 0;
    var height = 0;
    var dpr = 1;
    var points = [];
    var edges = [];
    var pointerX = 0;
    var pointerY = 0;
    var targetX = 0;
    var targetY = 0;
    var startTime = performance.now();

    function buildSphere() {
      var latSteps = 7;
      var lonSteps = 12;
      points = [];
      edges = [];
      var radius = 1;
      var index = function (lat, lon) { return lat * lonSteps + (lon % lonSteps); };
      for (var lat = 0; lat <= latSteps; lat++) {
        var theta = (lat / latSteps) * Math.PI;
        var y = Math.cos(theta) * radius;
        var ring = Math.sin(theta) * radius;
        for (var lon = 0; lon < lonSteps; lon++) {
          var phi = (lon / lonSteps) * Math.PI * 2;
          points.push({ x: Math.cos(phi) * ring, y: y, z: Math.sin(phi) * ring });
        }
      }
      for (var la = 0; la < latSteps; la++) {
        for (var lo = 0; lo < lonSteps; lo++) {
          edges.push([index(la, lo), index(la, lo + 1)]);
          edges.push([index(la, lo), index(la + 1, lo)]);
        }
      }
      for (var l = 0; l < lonSteps; l++) edges.push([index(latSteps, l), index(latSteps, l + 1)]);
    }

    function resizeCanvas() {
      var rect = host.getBoundingClientRect();
      width = Math.max(280, rect.width);
      height = Math.max(280, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawFrame(now) {
      var elapsed = (now - startTime) / 1000;
      pointerX += (targetX - pointerX) * 0.05;
      pointerY += (targetY - pointerY) * 0.05;
      var yaw = (reducedMotion ? 0.6 : elapsed * 0.24) + pointerX * 0.55;
      var pitch = 0.35 + pointerY * 0.35;
      var cosY = Math.cos(yaw), sinY = Math.sin(yaw);
      var cosP = Math.cos(pitch), sinP = Math.sin(pitch);
      var cx = width / 2;
      var cy = height / 2;
      var baseRadius = Math.min(width, height) * 0.31;
      var perspective = 3.4;

      ctx.clearRect(0, 0, width, height);

      // Soft core glow behind the wireframe globe.
      var glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, baseRadius * 1.7);
      glow.addColorStop(0, "rgba(94, 234, 212, 0.20)");
      glow.addColorStop(0.38, "rgba(214, 180, 90, 0.15)");
      glow.addColorStop(1, "rgba(5, 7, 13, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 1.7, 0, Math.PI * 2);
      ctx.fill();

      var projected = points.map(function (p) {
        var x1 = p.x * cosY - p.z * sinY;
        var z1 = p.x * sinY + p.z * cosY;
        var y2 = p.y * cosP - z1 * sinP;
        var z2 = p.y * sinP + z1 * cosP;
        var scale = perspective / (perspective - z2);
        return { x: cx + x1 * baseRadius * scale, y: cy + y2 * baseRadius * scale, z: z2, scale: scale };
      });

      // Orbital rings projected in 3D.
      for (var ring = 0; ring < 3; ring++) {
        var ringRadius = baseRadius * (1.18 + ring * 0.22);
        var ringTilt = 0.55 + ring * 0.45;
        var ringYaw = elapsed * (0.10 + ring * 0.035) * (ring % 2 ? -1 : 1);
        ctx.beginPath();
        for (var s = 0; s <= 72; s++) {
          var a = (s / 72) * Math.PI * 2;
          var rx = Math.cos(a) * ringRadius;
          var rz = Math.sin(a) * ringRadius;
          var ry = rz * Math.sin(ringTilt);
          var rz2 = rz * Math.cos(ringTilt);
          var x1 = rx * Math.cos(ringYaw) - rz2 * Math.sin(ringYaw);
          var z1 = rx * Math.sin(ringYaw) + rz2 * Math.cos(ringYaw);
          var scale = perspective / (perspective - z1 / baseRadius);
          var sx = cx + x1 * scale;
          var sy = cy + (ry - ringRadius * 0.12) * scale;
          if (s === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        }
        ctx.strokeStyle = ring === 1 ? "rgba(244, 221, 160, 0.24)" : "rgba(125, 211, 252, 0.18)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Wireframe edges, brighter on the front half.
      edges.forEach(function (edge) {
        var a = projected[edge[0]];
        var b = projected[edge[1]];
        var depth = (a.z + b.z) / 2;
        if (depth < -0.45) return;
        var alpha = Math.max(0.06, Math.min(0.58, 0.26 + depth * 0.34));
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = depth > 0.15
          ? "rgba(244, 221, 160, " + alpha.toFixed(3) + ")"
          : "rgba(125, 211, 252, " + alpha.toFixed(3) + ")";
        ctx.lineWidth = depth > 0.25 ? 1.15 : 0.8;
        ctx.stroke();
      });

      // Vertex nodes with small highlights.
      projected.forEach(function (p) {
        if (p.z < -0.3) return;
        var alpha = Math.max(0.15, Math.min(0.9, 0.4 + p.z * 0.5));
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.5 + p.z * 0.9, 0, Math.PI * 2);
        ctx.fillStyle = p.z > 0.35 ? "rgba(244, 221, 160, " + alpha.toFixed(3) + ")" : "rgba(94, 234, 212, " + alpha.toFixed(3) + ")";
        ctx.fill();
      });

      // Floating spark particles.
      var particleCount = width < 520 ? 26 : 48;
      for (var pIndex = 0; pIndex < particleCount; pIndex++) {
        var seed = pIndex * 137.5;
        var angle = (seed + elapsed * (8 + (pIndex % 7) * 2.4)) * Math.PI / 180;
        var orbit = baseRadius * (0.72 + ((pIndex * 19) % 70) / 100);
        var px = cx + Math.cos(angle) * orbit;
        var py = cy + Math.sin(angle) * orbit * 0.64;
        var twinkle = 0.25 + 0.55 * Math.abs(Math.sin(elapsed * 1.2 + pIndex));
        ctx.beginPath();
        ctx.arc(px, py, (pIndex % 5 === 0 ? 1.8 : 1.05), 0, Math.PI * 2);
        ctx.fillStyle = pIndex % 3 === 0
          ? "rgba(244, 221, 160, " + twinkle.toFixed(3) + ")"
          : "rgba(125, 211, 252, " + (twinkle * 0.8).toFixed(3) + ")";
        ctx.fill();
      }
    }

    function loop(now) {
      drawFrame(now);
      if (!reducedMotion) window.requestAnimationFrame(loop);
    }

    buildSphere();
    resizeCanvas();
    if (host) {
      host.addEventListener("pointermove", function (ev) {
        var rect = host.getBoundingClientRect();
        targetX = ((ev.clientX - rect.left) / rect.width - 0.5) * 2;
        targetY = ((ev.clientY - rect.top) / rect.height - 0.5) * 2;
      });
      host.addEventListener("pointerleave", function () { targetX = 0; targetY = 0; });
    }
    window.addEventListener("resize", function () {
      resizeCanvas();
      if (reducedMotion) drawFrame(performance.now());
    });
    if (reducedMotion) {
      drawFrame(performance.now());
    } else {
      window.requestAnimationFrame(loop);
    }
  }
})();
