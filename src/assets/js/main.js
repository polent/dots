(function () {
  "use strict";

  /* ------------------------------------------------------------------
     Theme Toggle (respects prefers-color-scheme + manual override)
     ------------------------------------------------------------------ */
  var root = document.documentElement;
  var themeToggle = document.getElementById("themeToggle");
  var themeLabel = document.getElementById("themeLabel");

  function getStoredTheme() {
    try {
      return localStorage.getItem("dots-theme");
    } catch (e) {
      return null;
    }
  }

  function setStoredTheme(val) {
    try {
      localStorage.setItem("dots-theme", val);
    } catch (e) {
      /* Ignore storage errors in sandboxed iframes */
    }
  }

  function resolveEffectiveTheme() {
    var explicit = root.getAttribute("data-theme");
    if (explicit === "dark" || explicit === "light") return explicit;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function applyTheme(theme) {
    if (theme) {
      root.setAttribute("data-theme", theme);
      setStoredTheme(theme);
    }
    var current = resolveEffectiveTheme();
    if (themeLabel) {
      themeLabel.textContent = current === "dark" ? "Light" : "Dark";
    }
    if (themeToggle) {
      themeToggle.setAttribute("aria-pressed", current === "dark" ? "true" : "false");
      themeToggle.setAttribute(
        "aria-label",
        current === "dark" ? "Switch to light color theme" : "Switch to dark color theme"
      );
    }
  }

  var savedTheme = getStoredTheme();
  if (savedTheme === "dark" || savedTheme === "light") {
    root.setAttribute("data-theme", savedTheme);
  }
  applyTheme(null);

  if (themeToggle) {
    themeToggle.addEventListener("click", function () {
      var next = resolveEffectiveTheme() === "dark" ? "light" : "dark";
      applyTheme(next);
    });
  }

  /* ------------------------------------------------------------------
     Orbital Simulation Engine (only runs on main simulation page)
     ------------------------------------------------------------------ */
  var canvas = document.getElementById("orbitalCanvas");
  if (!canvas) return;

  var ctx = canvas.getContext("2d");
  if (!ctx) return;

  var earthDisc = document.getElementById("earthDisc");
  var yearReadout = document.getElementById("yearReadout");
  var milestoneContext = document.getElementById("milestoneContext");
  var satCount = document.getElementById("satCount");
  var yearSlider = document.getElementById("yearSlider");
  var playPauseBtn = document.getElementById("playPauseBtn");
  var playPauseLabel = document.getElementById("playPauseLabel");
  var playIcon = document.getElementById("playIcon");
  var pauseIcon = document.getElementById("pauseIcon");
  var debrisSwitch = document.getElementById("debrisSwitch");
  var debrisMetricWrap = document.getElementById("debrisMetricWrap");
  var debrisLegendItem = document.getElementById("debrisLegendItem");
  var milestoneBtns = document.querySelectorAll(".milestone-btn");
  var legendTypeBtns = document.querySelectorAll(".legend-type-btn");
  var satTooltip = document.getElementById("satTooltip");
  var stageWrapper = document.querySelector(".stage-wrapper");

  var MILESTONES = [
    {
      year: 2018,
      title: "Pre-Starlink",
      satellites: 400,
      label: "~400 LEO",
      context:
        "<strong>Pre-Starlink (2018):</strong> Roughly 400 large low-Earth orbit satellites out of ~4,900–5,000 total spacecraft, most in higher geostationary or medium orbits.",
    },
    {
      year: 2019,
      title: "First Launch",
      satellites: 460,
      label: "~460 LEO",
      context:
        "<strong>First Launch (May 2019):</strong> SpaceX deploys its first 60 Starlink prototype satellites, marking the start of modern megaconstellation deployment.",
    },
    {
      year: 2026,
      title: "Today",
      satellites: 14500,
      label: "~14,500",
      context:
        "<strong>Today (2026):</strong> Just over 11,000 active Starlink satellites plus rival systems (Amazon, OneWeb, Chinese operators) and 231M+ space debris objects (ESA, Feb 1, 2026).",
    },
    {
      year: 2033,
      title: "Starmind Begins",
      satellites: 42000,
      label: "~42,000+",
      context:
        "<strong>Starmind Begins (Nov 2033):</strong> First SpaceX Starmind satellite (75-metre wingspan) enters orbit under US FCC authorization, alongside Starlink expansion up to 42,000.",
    },
    {
      year: 2038,
      title: "Halfway",
      satellites: 542000,
      label: "~542,000",
      context:
        "<strong>Halfway (2038):</strong> 500,000 Starmind satellites in orbit—half of the authorized fleet—joining tens of thousands of broadband satellites.",
    },
    {
      year: 2040,
      title: "Black Star",
      satellites: 1042000,
      label: "1,042,000+",
      context:
        "<strong>Black Star (2040):</strong> Full 1,000,000-satellite Starmind fleet plus Starlink and rival constellations—Earth veiled inside a dense shell of black dots.",
    },
  ];

  function interpolateSatellites(year) {
    if (year <= MILESTONES[0].year) return MILESTONES[0].satellites;
    var last = MILESTONES[MILESTONES.length - 1];
    if (year >= last.year) return last.satellites;
    for (var i = 0; i < MILESTONES.length - 1; i++) {
      var a = MILESTONES[i];
      var b = MILESTONES[i + 1];
      if (year >= a.year && year <= b.year) {
        var t = (year - a.year) / (b.year - a.year);
        return Math.round(a.satellites + (b.satellites - a.satellites) * t);
      }
    }
    return last.satellites;
  }

  function getClosestMilestone(year) {
    var best = MILESTONES[0];
    var minDist = Infinity;
    for (var i = 0; i < MILESTONES.length; i++) {
      var d = Math.abs(year - MILESTONES[i].year);
      if (d < minDist) {
        minDist = d;
        best = MILESTONES[i];
      }
    }
    return best;
  }

  function formatCount(n) {
    if (n >= 1000000) return (n / 1000000).toFixed(2).replace(/\.00$/, "") + "M+";
    return "~" + n.toLocaleString("en-US");
  }

  // Pre-allocate up to 34,000 visual orbital particles for smooth 60fps
  var MAX_DOTS = 34000;
  var MAX_DEBRIS = 4200;

  // Stride 5: [inclinationRad, raanRad, phaseRad, speedRadPerSec, altitudeScale]
  var satData = new Float32Array(MAX_DOTS * 5);
  // 0 = others, 1 = starlink, 2 = starmind
  var satType = new Uint8Array(MAX_DOTS);
  var debrisData = new Float32Array(MAX_DEBRIS * 5);

  // Hit-test buffer for canvas hover (up to 6,000 visible dots)
  var MAX_HIT = 6000;
  var hitX = new Float32Array(MAX_HIT);
  var hitY = new Float32Array(MAX_HIT);
  var hitType = new Uint8Array(MAX_HIT);
  var hitCount = 0;

  // Deterministic PRNG for consistent orbital distribution
  var seed = 421337;
  function rand() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  for (var i = 0; i < MAX_DOTS; i++) {
    var idx = i * 5;
    var typeCode = 1;
    var incDeg;

    if (i < 38) {
      typeCode = 0;
      incDeg = 28.0 + rand() * 70.0;
    } else if (i < 3500) {
      if (i % 5 === 0) {
        typeCode = 0;
        incDeg = rand() < 0.5 ? 87.9 + (rand() - 0.5) * 4.0 : 42.0 + (rand() - 0.5) * 14.0;
      } else {
        typeCode = 1;
        incDeg = 53.0 + (rand() - 0.5) * 8.0;
      }
    } else {
      if (i % 14 === 0) {
        typeCode = 1;
        incDeg = 53.0 + (rand() - 0.5) * 8.0;
      } else {
        typeCode = 2;
        incDeg = 97.2 + (rand() - 0.5) * 4.2;
      }
    }

    var raan = rand() * Math.PI * 2;
    if (i < 3500 && raan > 2.6 && raan < 3.8 && rand() < 0.55) {
      raan = (raan + 2.1) % (Math.PI * 2);
    }

    satType[i] = typeCode;
    satData[idx] = incDeg * (Math.PI / 180);
    satData[idx + 1] = raan;
    satData[idx + 2] = rand() * Math.PI * 2;
    satData[idx + 3] = (0.18 + rand() * 0.14) * (typeCode === 2 ? 1.05 : 1.0);
    satData[idx + 4] = 1.04 + rand() * 0.12;
  }

  for (var j = 0; j < MAX_DEBRIS; j++) {
    var dIdx = j * 5;
    debrisData[dIdx] = (20 + rand() * 82) * (Math.PI / 180);
    debrisData[dIdx + 1] = rand() * Math.PI * 2;
    debrisData[dIdx + 2] = rand() * Math.PI * 2;
    debrisData[dIdx + 3] = 0.25 + rand() * 0.28;
    debrisData[dIdx + 4] = 1.03 + rand() * 0.22;
  }

  var prefersReducedMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var state = {
    year: 2026,
    playing: !prefersReducedMotion,
    showDebris: false,
    simTime: 0,
    hoveredType: null,
    lockedType: null,
  };

  var TYPE_NAMES = ["others", "starlink", "starmind"];
  var TYPE_LABELS = {
    starlink: "<strong>Starlink</strong> — ~53° inclined LEO",
    starmind: "<strong>Starmind</strong> — Polar sun-synchronous",
    others: "<strong>Others</strong> — OneWeb, Kuiper &amp; legacy LEO",
  };

  function syncLegendUI() {
    var activeType = state.hoveredType || state.lockedType;
    for (var k = 0; k < legendTypeBtns.length; k++) {
      var btn = legendTypeBtns[k];
      var btnType = btn.getAttribute("data-sat-type");
      var isLocked = state.lockedType === btnType;
      var isHighlighted = activeType === btnType;
      btn.classList.toggle("is-active", isHighlighted);
      btn.setAttribute("aria-pressed", isLocked ? "true" : "false");
    }
  }

  function setHoveredType(type) {
    state.hoveredType = type;
    syncLegendUI();
  }

  function mapSatellitesToVisualCount(satellites) {
    if (satellites <= 500) return Math.max(28, Math.round(satellites * 0.08));
    if (satellites <= 15000) return Math.round(40 + (satellites - 500) * 0.09);
    if (satellites <= 50000) return Math.round(1345 + (satellites - 15000) * 0.08);
    return Math.min(MAX_DOTS, Math.round(4145 + (satellites - 50000) * 0.03));
  }

  var lastDisplayYear = null;
  var lastSatText = null;
  var lastContextHtml = null;

  function updateUI() {
    var displayYear = Math.round(state.year);
    var sats = interpolateSatellites(state.year);
    var satText = formatCount(sats);
    var milestone = getClosestMilestone(state.year);

    if (displayYear !== lastDisplayYear) {
      lastDisplayYear = displayYear;
      yearReadout.textContent = String(displayYear);
      yearSlider.setAttribute("aria-valuenow", String(displayYear));
      yearSlider.setAttribute("aria-valuetext", displayYear + ", " + milestone.title);
      canvas.setAttribute(
        "aria-label",
        "Animated projection for year " +
          displayYear +
          " (" +
          milestone.title +
          ") showing " +
          satText +
          " active low-Earth orbit satellites as black dots"
      );
    }

    if (satText !== lastSatText) {
      lastSatText = satText;
      satCount.textContent = satText;
    }

    if (milestone.context !== lastContextHtml) {
      lastContextHtml = milestone.context;
      milestoneContext.innerHTML = milestone.context;
    }

    yearSlider.value = state.year.toFixed(1);

    for (var m = 0; m < milestoneBtns.length; m++) {
      var btn = milestoneBtns[m];
      var btnYear = Number(btn.getAttribute("data-year"));
      var pressed = btnYear === milestone.year && Math.abs(state.year - btnYear) < 0.6;
      btn.setAttribute("aria-pressed", pressed ? "true" : "false");
    }

    playPauseBtn.setAttribute("aria-pressed", state.playing ? "true" : "false");
    playPauseLabel.textContent = state.playing ? "Pause" : "Play";
    playIcon.hidden = state.playing;
    pauseIcon.hidden = !state.playing;

    if (earthDisc) {
      if (state.year > 2034) {
        var surge = Math.min(1, (state.year - 2034) / 6);
        var brightness = 1.24 - surge * 0.42;
        earthDisc.style.opacity = (1 - surge * 0.12).toFixed(3);
        var img = earthDisc.querySelector("img");
        if (img) {
          img.style.filter = "brightness(" + brightness.toFixed(2) + ") contrast(0.95) saturate(1.02)";
        }
      } else {
        earthDisc.style.opacity = "1";
        var imgReset = earthDisc.querySelector("img");
        if (imgReset) {
          imgReset.style.filter = "brightness(1.24) contrast(0.92) saturate(1.06)";
        }
      }
    }
  }

  var width = 0;
  var height = 0;
  var dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resizeCanvas() {
    var rect = canvas.getBoundingClientRect();
    width = rect.width || 400;
    height = rect.height || 400;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  function renderFrame(dt) {
    if (state.playing) {
      state.simTime += dt;
      state.year += dt * 0.55;
      if (state.year > 2040) {
        state.year = 2040;
        state.playing = false;
      }
      updateUI();
    }

    ctx.clearRect(0, 0, width, height);

    var cx = width / 2;
    var cy = height / 2;
    var earthRadius = (earthDisc && earthDisc.offsetWidth ? earthDisc.offsetWidth : width * 0.68) / 2;

    var sats = interpolateSatellites(state.year);
    var activeDots = mapSatellitesToVisualCount(sats);
    var isDark = resolveEffectiveTheme() === "dark";

    var surgeFactor = state.year > 2033 ? Math.min(1, (state.year - 2033) / 7) : 0;
    var baseDotSize = 1.45 + surgeFactor * 0.85;

    if (state.showDebris) {
      ctx.fillStyle = isDark ? "rgba(248, 113, 113, 0.72)" : "rgba(185, 28, 28, 0.68)";
      for (var d = 0; d < MAX_DEBRIS; d++) {
        var dIdx = d * 5;
        var incD = debrisData[dIdx];
        var raanD = debrisData[dIdx + 1];
        var phaseD = debrisData[dIdx + 2] + state.simTime * debrisData[dIdx + 3];
        var rD = earthRadius * debrisData[dIdx + 4];

        var cosPD = Math.cos(phaseD);
        var sinPD = Math.sin(phaseD);
        var cosRD = Math.cos(raanD);
        var sinRD = Math.sin(raanD);
        var cosID = Math.cos(incD);
        var sinID = Math.sin(incD);

        var xOrbD = cosPD;
        var yOrbD = sinPD * cosID;
        var zOrbD = sinPD * sinID;

        var xD = xOrbD * cosRD - yOrbD * sinRD;
        var yD = zOrbD;
        var zD = xOrbD * sinRD + yOrbD * cosRD;

        if (zD > -0.15) {
          var pxD = cx + xD * rD;
          var pyD = cy - yD * rD;
          ctx.fillRect(pxD, pyD, 1.3, 1.3);
        }
      }
    }

    var activeHighlight = state.hoveredType || state.lockedType;
    var hoverColors = {
      starlink: isDark ? "#60a5fa" : "#1d4ed8",
      starmind: isDark ? "#fbbf24" : "#b45309",
      others: isDark ? "#34d399" : "#0f766e",
    };

    hitCount = 0;
    var hitStep = activeDots > MAX_HIT ? Math.ceil(activeDots / MAX_HIT) : 1;

    for (var sIdx = 0; sIdx < activeDots; sIdx++) {
      var off = sIdx * 5;
      var inc = satData[off];
      var raan = satData[off + 1];
      var phase = satData[off + 2] + state.simTime * satData[off + 3];
      var r = earthRadius * satData[off + 4];

      var cosP = Math.cos(phase);
      var sinP = Math.sin(phase);
      var cosR = Math.cos(raan);
      var sinR = Math.sin(raan);
      var cosI = Math.cos(inc);
      var sinI = Math.sin(inc);

      var xOrb = cosP;
      var yOrb = sinP * cosI;
      var zOrb = sinP * sinI;

      var x = xOrb * cosR - yOrb * sinR;
      var y = zOrb;
      var z = xOrb * sinR + yOrb * cosR;

      var radialDistSq = x * x + y * y;
      var satRNorm = satData[off + 4];
      if (z < 0 && radialDistSq * satRNorm * satRNorm < 0.98) {
        continue;
      }

      var px = cx + x * r;
      var py = cy - y * r;
      var tCode = satType[sIdx];
      var tName = TYPE_NAMES[tCode];

      if (hitCount < MAX_HIT && sIdx % hitStep === 0) {
        hitX[hitCount] = px;
        hitY[hitCount] = py;
        hitType[hitCount] = tCode;
        hitCount++;
      }

      var isMatch = activeHighlight === tName;
      var size = z > 0.3 ? baseDotSize : baseDotSize * 0.78;
      if (isMatch) {
        size += 0.75;
      }

      if (activeHighlight) {
        ctx.globalAlpha = isMatch ? 1 : 0.22;
        ctx.fillStyle = isMatch ? hoverColors[tName] : "#07080a";
      } else {
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#07080a";
      }

      if (isDark && !isMatch && radialDistSq * satRNorm * satRNorm > 1.0) {
        ctx.fillStyle = "rgba(226, 232, 240, 0.75)";
        ctx.fillRect(px - 0.5, py - 0.5, size + 1, size + 1);
        ctx.fillStyle = "#07080a";
      }

      ctx.fillRect(px, py, size, size);
    }
    ctx.globalAlpha = 1;
  }

  var lastTs = performance.now();
  function loop(ts) {
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    renderFrame(dt);
    requestAnimationFrame(loop);
  }

  playPauseBtn.addEventListener("click", function () {
    if (!state.playing && state.year >= 2040) {
      state.year = 2018;
    }
    state.playing = !state.playing;
    updateUI();
  });

  yearSlider.addEventListener("input", function () {
    state.year = parseFloat(yearSlider.value);
    state.playing = false;
    updateUI();
  });

  for (var b = 0; b < milestoneBtns.length; b++) {
    milestoneBtns[b].addEventListener("click", function () {
      state.year = Number(this.getAttribute("data-year"));
      state.playing = false;
      updateUI();
    });
  }

  debrisSwitch.addEventListener("click", function () {
    state.showDebris = !state.showDebris;
    debrisSwitch.setAttribute("aria-checked", state.showDebris ? "true" : "false");
    debrisMetricWrap.hidden = !state.showDebris;
    debrisLegendItem.hidden = !state.showDebris;
  });

  for (var l = 0; l < legendTypeBtns.length; l++) {
    (function (btn) {
      var t = btn.getAttribute("data-sat-type");
      btn.addEventListener("mouseenter", function () {
        setHoveredType(t);
      });
      btn.addEventListener("mouseleave", function () {
        setHoveredType(null);
      });
      btn.addEventListener("focus", function () {
        setHoveredType(t);
      });
      btn.addEventListener("blur", function () {
        setHoveredType(null);
      });
      btn.addEventListener("click", function () {
        state.lockedType = state.lockedType === t ? null : t;
        syncLegendUI();
      });
    })(legendTypeBtns[l]);
  }

  canvas.addEventListener("mousemove", function (e) {
    var rect = canvas.getBoundingClientRect();
    var mx = e.clientX - rect.left;
    var my = e.clientY - rect.top;

    var bestDistSq = 196;
    var bestType = -1;

    for (var h = 0; h < hitCount; h++) {
      var dx = hitX[h] - mx;
      var dy = hitY[h] - my;
      var dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestType = hitType[h];
      }
    }

    if (bestType !== -1) {
      var typeName = TYPE_NAMES[bestType];
      setHoveredType(typeName);
      var stageRect = stageWrapper.getBoundingClientRect();
      satTooltip.innerHTML = TYPE_LABELS[typeName];
      satTooltip.style.left = e.clientX - stageRect.left + "px";
      satTooltip.style.top = e.clientY - stageRect.top + "px";
      satTooltip.hidden = false;
      canvas.style.cursor = "crosshair";
    } else {
      setHoveredType(null);
      satTooltip.hidden = true;
      canvas.style.cursor = "default";
    }
  });

  canvas.addEventListener("mouseleave", function () {
    setHoveredType(null);
    satTooltip.hidden = true;
    canvas.style.cursor = "default";
  });

  document.addEventListener("keydown", function (e) {
    if (e.code === "Escape" && (state.lockedType || state.hoveredType)) {
      state.lockedType = null;
      setHoveredType(null);
      satTooltip.hidden = true;
      return;
    }
    if (
      e.code === "Space" &&
      document.activeElement &&
      document.activeElement.tagName !== "BUTTON" &&
      document.activeElement.tagName !== "INPUT" &&
      document.activeElement.tagName !== "A"
    ) {
      e.preventDefault();
      playPauseBtn.click();
    }
  });

  updateUI();
  requestAnimationFrame(loop);
})();
