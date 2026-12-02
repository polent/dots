(function () {
  "use strict";

  /* ------------------------------------------------------------------
     Theme Toggle (respects prefers-color-scheme + manual override)
     ------------------------------------------------------------------ */
  var root = document.documentElement;
  var themeToggle = document.getElementById("themeToggle");
  var themeLabel = document.getElementById("themeLabel");
  var themeLive = document.getElementById("themeLive");
  var themeLiveTimer = null;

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
      themeToggle.setAttribute(
        "aria-label",
        current === "dark" ? "Switch to light color theme" : "Switch to dark color theme"
      );
    }
    if (theme && themeLive) {
      var themeMsg = current === "dark" ? "Dark color theme enabled." : "Light color theme enabled.";
      if (themeLiveTimer) {
        clearTimeout(themeLiveTimer);
        themeLiveTimer = null;
      }
      if (themeLive.textContent === themeMsg) {
        themeLive.textContent = "";
        themeLiveTimer = setTimeout(function () {
          themeLive.textContent = themeMsg;
          themeLiveTimer = null;
        }, 20);
      } else {
        themeLive.textContent = themeMsg;
      }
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
      needsFrozenDraw = true;
      if (typeof renderKesslerChart === "function" && state && state.kesslerActive) {
        renderKesslerChart();
      }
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
  var earthImg = document.getElementById("earthImg");
  var earthGlobeCanvas = document.getElementById("earthGlobeCanvas");
  var yearReadout = document.getElementById("yearReadout");
  var milestoneContext = document.getElementById("milestoneContext");
  var satCount = document.getElementById("satCount");
  var telemetryLive = document.getElementById("telemetryLive");
  var yearSlider = document.getElementById("yearSlider");
  var playPauseBtn = document.getElementById("playPauseBtn");
  var playPauseLabel = document.getElementById("playPauseLabel");
  var playIcon = document.getElementById("playIcon");
  var pauseIcon = document.getElementById("pauseIcon");
  var debrisSwitch = document.getElementById("debrisSwitch");
  var debrisMetricWrap = document.getElementById("debrisMetricWrap");
  var debrisCount = document.getElementById("debrisCount");
  var debrisLegendItem = document.getElementById("debrisLegendItem");
  var kesslerBtn = document.getElementById("kesslerBtn");
  var kesslerBtnLabel = document.getElementById("kesslerBtnLabel");
  var kesslerEndCard = document.getElementById("kesslerEndCard");
  var kesslerEndStats = document.getElementById("kesslerEndStats");
  var kesslerResetBtn = document.getElementById("kesslerResetBtn");
  var kesslerPanel = document.getElementById("kesslerPanel");
  var kesslerPhaseBadge = document.getElementById("kesslerPhaseBadge");
  var kesslerChartCanvas = document.getElementById("kesslerChartCanvas");
  var chartCtx = kesslerChartCanvas ? kesslerChartCanvas.getContext("2d") : null;
  var chartScaleRadios = document.querySelectorAll(".chart-scale-radio");
  var colSSReadout = document.getElementById("colSSReadout");
  var colDSReadout = document.getElementById("colDSReadout");
  var colDDReadout = document.getElementById("colDDReadout");
  var lethalDebrisReadout = document.getElementById("lethalDebrisReadout");
  var impactRateReadout = document.getElementById("impactRateReadout");
  var doublingTimeReadout = document.getElementById("doublingTimeReadout");
  var speedSlider = document.getElementById("speedSlider");
  var speedReadout = document.getElementById("speedReadout");
  var speedPresetRadios = document.querySelectorAll(".speed-preset-radio");
  var elapsedReadout = document.getElementById("elapsedReadout");
  var collisionReadout = document.getElementById("collisionReadout");
  var milestoneRadios = document.querySelectorAll(".milestone-radio");
  var milestoneLabels = document.querySelectorAll(".milestone-btn");
  var legendTypeRadios = document.querySelectorAll(".legend-type-radio");
  var legendTypeBtns = document.querySelectorAll(".legend-type-btn");
  var satTooltip = document.getElementById("satTooltip");
  var stageWrapper = document.querySelector(".stage-wrapper");
  var stageLegend = document.querySelector(".stage-legend");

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

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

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
  var satCosR = new Float32Array(MAX_DOTS);
  var satSinR = new Float32Array(MAX_DOTS);
  var satCosI = new Float32Array(MAX_DOTS);
  var satSinI = new Float32Array(MAX_DOTS);

  var debrisData = new Float32Array(MAX_DEBRIS * 5);
  var debCosR = new Float32Array(MAX_DEBRIS);
  var debSinR = new Float32Array(MAX_DEBRIS);
  var debCosI = new Float32Array(MAX_DEBRIS);
  var debSinI = new Float32Array(MAX_DEBRIS);

  // Capped ring buffer for spawned collision debris (60fps guardrail: max 6,000 particles)
  var MAX_CASCADE_DEBRIS = 6000;
  // [phase0, speedRadPerSec, alt, birthSimTime, channelFlag, sizeScale]
  var cascadeDebrisBuf = new Float32Array(MAX_CASCADE_DEBRIS * 6);
  var casInc = new Float32Array(MAX_CASCADE_DEBRIS);
  var casRaan = new Float32Array(MAX_CASCADE_DEBRIS);
  var casCosR = new Float32Array(MAX_CASCADE_DEBRIS);
  var casSinR = new Float32Array(MAX_CASCADE_DEBRIS);
  var casCosI = new Float32Array(MAX_CASCADE_DEBRIS);
  var casSinI = new Float32Array(MAX_CASCADE_DEBRIS);
  var cascadeDebrisHead = 0;
  var cascadeDebrisLen = 0;

  // Capped ring buffer for impact flashes on the 3D globe (max 64 concurrent flashes)
  var MAX_FLASHES = 64;
  var flashBuf = new Float32Array(MAX_FLASHES * 6); // [inc, raan, phase, alt, age, channel]
  var flashHead = 0;
  var flashLen = 0;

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

    var incRad = incDeg * (Math.PI / 180);

    satType[i] = typeCode;
    satData[idx] = incRad;
    satData[idx + 1] = raan;
    satData[idx + 2] = rand() * Math.PI * 2;
    satData[idx + 3] = (0.18 + rand() * 0.14) * (typeCode === 2 ? 1.05 : 1.0);
    satData[idx + 4] = 1.04 + rand() * 0.12;
    satCosR[i] = Math.cos(raan);
    satSinR[i] = Math.sin(raan);
    satCosI[i] = Math.cos(incRad);
    satSinI[i] = Math.sin(incRad);
  }

  for (var j = 0; j < MAX_DEBRIS; j++) {
    var dIdx = j * 5;
    var incDeb = (20 + rand() * 82) * (Math.PI / 180);
    var raanDeb = rand() * Math.PI * 2;
    debrisData[dIdx] = incDeb;
    debrisData[dIdx + 1] = raanDeb;
    debrisData[dIdx + 2] = rand() * Math.PI * 2;
    debrisData[dIdx + 3] = 0.25 + rand() * 0.28;
    debrisData[dIdx + 4] = 1.03 + rand() * 0.22;
    debCosR[j] = Math.cos(raanDeb);
    debSinR[j] = Math.sin(raanDeb);
    debCosI[j] = Math.cos(incDeb);
    debSinI[j] = Math.sin(incDeb);
  }

  var prefersReducedMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var state = {
    year: 2026,
    playing: !prefersReducedMotion,
    showDebris: false,
    simTime: 0,
    speed: 1,
    simElapsedYears: 0,
    activeSatellites: 14500,
    trackableDebris: 2568,
    cascadeDebrisAdded: 0,
    collisionEvents: 0,
    colSS: 0,
    colDS: 0,
    colDD: 0,
    accSS: 0,
    accDS: 0,
    accDD: 0,
    currentImpactRate: 0,
    doublingTimeYears: null,
    peakLethalDebris: 0,
    chartScale: "linear",
    hoveredType: null,
    lockedType: null,
    rotYaw: -0.45,
    rotPitch: 0.16,
    velYaw: 0,
    velPitch: 0,
    hoverYaw: 0,
    hoverPitch: 0,
    targetHoverYaw: 0,
    targetHoverPitch: 0,
    isDragging: false,
    dragPointerId: null,
    lastPointerX: 0,
    lastPointerY: 0,
    earthBrightness: 1.24,
    kesslerActive: false,
    stoppedEarly: false,
  };

  var MAX_HISTORY_POINTS = 260;
  var cascadeHistory = [];
  var lastRecordedD = 0;
  var lastRecordedS = 0;
  var lastRecordedT = 0;

  // Performance guard state for Kessler cascade
  var maxCascadeDraw = MAX_CASCADE_DEBRIS;
  var avgFrameMs = 16.7;
  var needsFrozenDraw = true;
  var hasActiveFlashes = false;

  function resetPerfGuard() {
    maxCascadeDraw = MAX_CASCADE_DEBRIS;
    avgFrameMs = 16.7;
    needsFrozenDraw = true;
  }

  /* ------------------------------------------------------------------
     Vanilla WebGL 3D Earth Sphere Renderer (with 2D Spherical Fallback)
     ------------------------------------------------------------------ */
  function initEarth2DFallback() {
    if (!earthGlobeCanvas || !earthImg) return null;
    var c2d = earthGlobeCanvas.getContext("2d");
    if (!c2d) return null;

    var texReady = false;
    function markReady() {
      if (!earthImg.naturalWidth) return;
      texReady = true;
      if (earthDisc) earthDisc.classList.add("is-webgl-ready");
    }

    if (earthImg.complete && earthImg.naturalWidth > 0) {
      markReady();
    } else {
      earthImg.addEventListener("load", markReady);
    }

    function resize() {
      var rect = earthGlobeCanvas.getBoundingClientRect();
      var gDpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(1, Math.round((rect.width || 300) * gDpr));
      var h = Math.max(1, Math.round((rect.height || 300) * gDpr));
      if (earthGlobeCanvas.width !== w || earthGlobeCanvas.height !== h) {
        earthGlobeCanvas.width = w;
        earthGlobeCanvas.height = h;
      }
    }

    resize();

    return {
      resize: resize,
      render: function (yaw, pitch, brightness) {
        if (!texReady) return false;
        var w = earthGlobeCanvas.width;
        var h = earthGlobeCanvas.height;
        var cx = w * 0.5;
        var cy = h * 0.5;
        var r = Math.min(w, h) * 0.5;
        var imgW = earthImg.naturalWidth;
        var imgH = earthImg.naturalHeight;

        c2d.clearRect(0, 0, w, h);
        c2d.save();
        c2d.beginPath();
        c2d.arc(cx, cy, r, 0, Math.PI * 2);
        c2d.clip();

        var spanW = imgW * 0.5;
        var normYaw = (((-yaw / (Math.PI * 2)) % 1) + 1) % 1;
        var sxCenter = normYaw * imgW;
        var syOffset = clamp(pitch / (Math.PI * 0.5), -0.45, 0.45) * imgH * 0.25;
        var drawH = h * 1.12;
        var drawY = (h - drawH) * 0.5 + syOffset * (h / imgH);

        c2d.filter = "brightness(" + brightness.toFixed(2) + ") contrast(0.96)";
        var sxStart = sxCenter - spanW * 0.5;
        if (sxStart < 0) {
          var leftPart = -sxStart;
          var leftRatio = leftPart / spanW;
          c2d.drawImage(earthImg, imgW - leftPart, 0, leftPart, imgH, 0, drawY, w * leftRatio, drawH);
          c2d.drawImage(earthImg, 0, 0, spanW - leftPart, imgH, w * leftRatio, drawY, w * (1 - leftRatio), drawH);
        } else if (sxStart + spanW > imgW) {
          var firstPart = imgW - sxStart;
          var firstRatio = firstPart / spanW;
          c2d.drawImage(earthImg, sxStart, 0, firstPart, imgH, 0, drawY, w * firstRatio, drawH);
          c2d.drawImage(earthImg, 0, 0, spanW - firstPart, imgH, w * firstRatio, drawY, w * (1 - firstRatio), drawH);
        } else {
          c2d.drawImage(earthImg, sxStart, 0, spanW, imgH, 0, drawY, w, drawH);
        }
        c2d.filter = "none";

        var shade = c2d.createRadialGradient(cx - r * 0.28, cy - r * 0.25, r * 0.12, cx, cy, r);
        shade.addColorStop(0, "rgba(255, 255, 255, 0.08)");
        shade.addColorStop(0.68, "rgba(10, 22, 42, 0.12)");
        shade.addColorStop(1, "rgba(6, 14, 28, 0.52)");
        c2d.fillStyle = shade;
        c2d.fillRect(0, 0, w, h);

        var rim = c2d.createRadialGradient(cx, cy, r * 0.78, cx, cy, r);
        rim.addColorStop(0, "rgba(108, 188, 250, 0)");
        rim.addColorStop(1, "rgba(108, 188, 250, 0.24)");
        c2d.fillStyle = rim;
        c2d.fillRect(0, 0, w, h);

        c2d.restore();
        return true;
      },
    };
  }

  function initEarthWebGL() {
    if (!earthGlobeCanvas || !earthImg) return null;

    var gl = null;
    try {
      gl =
        earthGlobeCanvas.getContext("webgl", { alpha: true, antialias: true }) ||
        earthGlobeCanvas.getContext("experimental-webgl", { alpha: true, antialias: true });
    } catch (e) {
      gl = null;
    }
    if (!gl) return initEarth2DFallback();

    var vsSource =
      "attribute vec2 aPos;" +
      "varying vec2 vUv;" +
      "void main(){" +
      "  vUv = aPos * 0.5 + 0.5;" +
      "  gl_Position = vec4(aPos, 0.0, 1.0);" +
      "}";

    var fsSource =
      "precision mediump float;" +
      "varying vec2 vUv;" +
      "uniform sampler2D uTex;" +
      "uniform float uYaw;" +
      "uniform float uPitch;" +
      "uniform float uBrightness;" +
      "void main(){" +
      "  vec2 p = vUv * 2.0 - 1.0;" +
      "  float r2 = dot(p, p);" +
      "  if (r2 > 1.0) discard;" +
      "  float nz = sqrt(max(0.0, 1.0 - r2));" +
      "  float cp = cos(uPitch), sp = sin(uPitch);" +
      "  float cy = cos(uYaw), sy = sin(uYaw);" +
      "  float yW = p.y * cp + nz * sp;" +
      "  float z1 = -p.y * sp + nz * cp;" +
      "  float xW = p.x * cy - z1 * sy;" +
      "  float zW = p.x * sy + z1 * cy;" +
      "  float lon = atan(xW, zW);" +
      "  float lat = asin(clamp(yW, -1.0, 1.0));" +
      "  vec2 uv = vec2(lon * 0.15915494 + 0.5, 0.5 - lat * 0.31830989);" +
      "  vec3 texCol = texture2D(uTex, uv).rgb;" +
      "  vec3 nView = vec3(p.x, p.y, nz);" +
      "  vec3 lightDir = normalize(vec3(-0.35, 0.30, 0.89));" +
      "  float ndotl = dot(nView, lightDir);" +
      "  float diff = smoothstep(-0.32, 0.92, ndotl);" +
      "  float light = 0.54 + 0.52 * diff;" +
      "  float limb = 0.82 + 0.18 * pow(nz, 0.45);" +
      "  float oceanMask = clamp((texCol.b - texCol.r * 1.12) * 3.0, 0.0, 1.0);" +
      "  vec3 halfVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));" +
      "  float spec = pow(max(dot(nView, halfVec), 0.0), 26.0) * oceanMask * 0.28;" +
      "  float rim = pow(1.0 - nz, 2.6) * (0.16 + 0.22 * diff);" +
      "  vec3 col = texCol * light * limb * uBrightness + vec3(0.95, 0.98, 1.0) * spec + vec3(0.42, 0.74, 0.98) * rim * uBrightness;" +
      "  col = clamp((col - 0.5) * 0.96 + 0.5, 0.0, 1.0);" +
      "  float alpha = smoothstep(1.0, 0.982, r2);" +
      "  gl_FragColor = vec4(col, alpha);" +
      "}";

    function compileShader(type, source) {
      var shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    }

    var vs = compileShader(gl.VERTEX_SHADER, vsSource);
    var fs = compileShader(gl.FRAGMENT_SHADER, fsSource);
    if (!vs || !fs) return initEarth2DFallback();

    var program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return initEarth2DFallback();

    gl.useProgram(program);

    var buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    var aPos = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    var uTex = gl.getUniformLocation(program, "uTex");
    var uYaw = gl.getUniformLocation(program, "uYaw");
    var uPitch = gl.getUniformLocation(program, "uPitch");
    var uBrightness = gl.getUniformLocation(program, "uBrightness");

    var texture = gl.createTexture();
    var textureReady = false;

    function isPowerOfTwo(v) {
      return v > 0 && (v & (v - 1)) === 0;
    }

    function uploadTexture() {
      if (!earthImg.naturalWidth) return;
      var texSource = earthImg;
      if (!isPowerOfTwo(earthImg.naturalWidth) || !isPowerOfTwo(earthImg.naturalHeight)) {
        var potCanvas = document.createElement("canvas");
        potCanvas.width = 1024;
        potCanvas.height = 512;
        var potCtx = potCanvas.getContext("2d");
        if (potCtx) {
          potCtx.drawImage(earthImg, 0, 0, 1024, 512);
          texSource = potCanvas;
        }
      }
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texSource);
      textureReady = true;
      if (earthDisc) earthDisc.classList.add("is-webgl-ready");
    }

    if (earthImg.complete && earthImg.naturalWidth > 0) {
      uploadTexture();
    } else {
      earthImg.addEventListener("load", uploadTexture);
    }

    function resize() {
      var rect = earthGlobeCanvas.getBoundingClientRect();
      var gDpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(1, Math.round((rect.width || 300) * gDpr));
      var h = Math.max(1, Math.round((rect.height || 300) * gDpr));
      if (earthGlobeCanvas.width !== w || earthGlobeCanvas.height !== h) {
        earthGlobeCanvas.width = w;
        earthGlobeCanvas.height = h;
      }
      gl.viewport(0, 0, w, h);
    }

    resize();

    return {
      resize: resize,
      render: function (yaw, pitch, brightness) {
        if (!textureReady) return false;
        gl.useProgram(program);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniform1i(uTex, 0);
        gl.uniform1f(uYaw, yaw);
        gl.uniform1f(uPitch, pitch);
        gl.uniform1f(uBrightness, brightness);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        return true;
      },
    };
  }

  var earthWebGL = initEarthWebGL();

  var TYPE_NAMES = ["others", "starlink", "starmind"];
  var TYPE_LABELS = {
    starlink: "<strong>Starlink</strong> — ~53° inclined LEO",
    starmind: "<strong>Starmind</strong> — Polar sun-synchronous",
    others: "<strong>Others</strong> — OneWeb, Kuiper &amp; legacy LEO",
  };
  var TYPE_ANNOUNCEMENTS = {
    all: "Showing all satellite types.",
    starlink: "Highlighting Starlink: ~53° inclined LEO.",
    starmind: "Highlighting Starmind: Polar sun-synchronous.",
    others: "Highlighting Others: OneWeb, Kuiper & legacy LEO.",
  };

  function syncLegendUI() {
    var activeType = state.hoveredType || state.lockedType;
    for (var r = 0; r < legendTypeRadios.length; r++) {
      var radio = legendTypeRadios[r];
      radio.checked = radio.value === (state.lockedType || "all");
    }
    for (var k = 0; k < legendTypeBtns.length; k++) {
      var btn = legendTypeBtns[k];
      var btnType = btn.getAttribute("data-sat-type");
      var isHighlighted = btnType === "all" ? !activeType : activeType === btnType;
      btn.classList.toggle("is-active", isHighlighted);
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

  var YIELD_SS = 1000;
  var YIELD_DS = 700;
  var YIELD_DD = 180;
  var MICRO_SS = 50000;
  var MICRO_DS = 35000;
  var MICRO_DD = 10000;

  function getBaselineShellDebris(baseSats) {
    return Math.round(400 + Math.sqrt(Math.max(400, baseSats)) * 18);
  }

  function getCascadeRingCap(baseSats) {
    return clamp(Math.round(mapSatellitesToVisualCount(baseSats) * 3.5), 320, MAX_CASCADE_DEBRIS);
  }

  function getKineticParams(baseSats) {
    var safeBase = Math.max(400, baseSats);
    var d0 = getBaselineShellDebris(safeBase);
    var dSeed = d0 + YIELD_SS;
    var maxLethalDebris = d0 + safeBase * 2200;
    var targetLockoutYears = clamp(90 * Math.pow(400 / safeBase, 0.29), 8, 95);
    var eFoldings = Math.log(1 + (YIELD_DS * safeBase) / dSeed);
    var lambda = eFoldings / targetLockoutYears;
    var kDS = lambda / (YIELD_DS * safeBase);
    var initialDSRate = kDS * dSeed * safeBase;
    var initialSSRate = Math.max(0.05, initialDSRate * 0.15);
    var kSS = (2 * initialSSRate) / (safeBase * Math.max(1, safeBase - 1));
    var kDD = kDS * 0.0025;
    return {
      d0: d0,
      maxLethalDebris: maxLethalDebris,
      kSS: kSS,
      kDS: kDS,
      kDD: kDD,
      yieldSS: YIELD_SS,
      yieldDS: YIELD_DS,
      yieldDD: YIELD_DD,
      microSS: MICRO_SS,
      microDS: MICRO_DS,
      microDD: MICRO_DD,
    };
  }

  var telemetryLiveTimer = null;
  var sliderAnnounceTimer = null;
  var cascadeCompletionAnnounced = false;

  function announceTelemetry(text) {
    if (!telemetryLive || !text) return;
    if (telemetryLiveTimer) {
      clearTimeout(telemetryLiveTimer);
      telemetryLiveTimer = null;
    }
    if (telemetryLive.textContent === text) {
      telemetryLive.textContent = "";
      telemetryLiveTimer = setTimeout(function () {
        telemetryLive.textContent = text;
        telemetryLiveTimer = null;
      }, 20);
    } else {
      telemetryLive.textContent = text;
    }
  }

  function buildTelemetryAnnouncement(prefix) {
    var parts = [];
    if (prefix) parts.push(prefix);
    parts.push("Year " + Math.round(state.year) + ".");
    if (milestoneContext) {
      var ctxText = milestoneContext.textContent.replace(/\s+/g, " ").trim();
      if (ctxText) parts.push(ctxText);
    }
    if (satCount) {
      parts.push("Active LEO Satellites: " + satCount.textContent + ".");
    }
    if (state.showDebris && debrisCount) {
      parts.push("Space Debris (1mm to 10cm): " + debrisCount.textContent + ".");
    }
    if (state.kesslerActive && state.activeSatellites <= 0 && elapsedReadout && collisionReadout) {
      parts.push("Elapsed: " + elapsedReadout.textContent + ". Collisions: " + collisionReadout.textContent + ".");
    }
    return parts.join(" ");
  }

  function resetKineticSimulation(year) {
    state.year = year;
    state.simElapsedYears = 0;
    state.activeSatellites = interpolateSatellites(year);
    state.trackableDebris = getBaselineShellDebris(state.activeSatellites);
    state.cascadeDebrisAdded = 0;
    state.collisionEvents = 0;
    state.colSS = 0;
    state.colDS = 0;
    state.colDD = 0;
    state.accSS = 0;
    state.accDS = 0;
    state.accDD = 0;
    state.currentImpactRate = 0;
    state.doublingTimeYears = null;
    state.peakLethalDebris = state.trackableDebris;
    state.kesslerActive = false;
    state.stoppedEarly = false;
    cascadeCompletionAnnounced = false;
    cascadeHistory = [];
    lastRecordedD = 0;
    lastRecordedS = 0;
    lastRecordedT = 0;
    cascadeDebrisHead = 0;
    cascadeDebrisLen = 0;
    flashHead = 0;
    flashLen = 0;
    hasActiveFlashes = false;
    if (kesslerPanel) {
      kesslerPanel.hidden = true;
    }
    resetPerfGuard();
  }

  function spawnImpactAt(inc, raan, phase, alt, channel) {
    var fIdx = flashHead * 6;
    flashBuf[fIdx] = inc;
    flashBuf[fIdx + 1] = raan;
    flashBuf[fIdx + 2] = phase;
    flashBuf[fIdx + 3] = alt;
    flashBuf[fIdx + 4] = 0;
    flashBuf[fIdx + 5] = channel;
    flashHead = (flashHead + 1) % MAX_FLASHES;
    if (flashLen < MAX_FLASHES) flashLen++;
    hasActiveFlashes = true;

    var baseSats = interpolateSatellites(state.year);
    var yearMaxCascade = getCascadeRingCap(baseSats);
    var baseCount = channel === 0 ? 24 : channel === 1 ? 14 : 7;
    var batchCount = baseSats < 2000 ? Math.max(4, Math.round(baseCount * 0.45)) : baseCount;
    var baseSpeed = 0.24 + (rand() - 0.5) * 0.04;

    for (var p = 0; p < batchCount; p++) {
      var slot = cascadeDebrisHead;
      var cIdx = slot * 6;
      var incP = inc + (rand() - 0.5) * 0.14;
      var raanP = raan + (rand() - 0.5) * 0.16;
      var phaseP = phase + (rand() - 0.5) * 0.03;
      var speedP = clamp(baseSpeed + (rand() - 0.5) * 0.34, 0.08, 0.62);
      var altP = clamp(alt + (rand() - 0.5) * 0.06, 1.02, 1.26);

      casInc[slot] = incP;
      casRaan[slot] = raanP;
      casCosR[slot] = Math.cos(raanP);
      casSinR[slot] = Math.sin(raanP);
      casCosI[slot] = Math.cos(incP);
      casSinI[slot] = Math.sin(incP);

      cascadeDebrisBuf[cIdx] = phaseP;
      cascadeDebrisBuf[cIdx + 1] = speedP;
      cascadeDebrisBuf[cIdx + 2] = altP;
      cascadeDebrisBuf[cIdx + 3] = state.simTime;
      cascadeDebrisBuf[cIdx + 4] = channel;
      cascadeDebrisBuf[cIdx + 5] = channel === 0 ? 1.85 : channel === 1 ? 1.55 : 1.25;

      cascadeDebrisHead = (cascadeDebrisHead + 1) % yearMaxCascade;
      if (cascadeDebrisLen < yearMaxCascade) cascadeDebrisLen++;
    }
  }

  function spawnImpactForChannel(channel) {
    if ((channel === 2 || (channel === 1 && rand() < 0.65)) && cascadeDebrisLen > 0) {
      var cPick = Math.floor(rand() * cascadeDebrisLen);
      var cOff = cPick * 6;
      var phaseC =
        cascadeDebrisBuf[cOff] + (state.simTime - cascadeDebrisBuf[cOff + 3]) * cascadeDebrisBuf[cOff + 1];
      spawnImpactAt(casInc[cPick], casRaan[cPick], phaseC, cascadeDebrisBuf[cOff + 2], channel);
      return;
    }
    var baseSats = interpolateSatellites(state.year);
    var activeDots = mapSatellitesToVisualCount(baseSats);
    var pick = Math.floor(rand() * Math.max(1, activeDots));
    var pIdx = pick * 5;
    spawnImpactAt(
      satData[pIdx],
      satData[pIdx + 1],
      satData[pIdx + 2] + state.simTime * satData[pIdx + 3],
      satData[pIdx + 4],
      channel
    );
  }

  function sliderValueToSpeed(sliderVal) {
    var v = clamp(Math.round(Number(sliderVal) || 0), -100, 100);
    if (v > 1) return v;
    if (v < -1) return 1 / Math.abs(v);
    return 1;
  }

  function speedToSliderValue(speed) {
    if (speed > 1) return clamp(Math.round(speed), 1, 100);
    if (speed < 1) return -clamp(Math.round(1 / speed), 2, 100);
    return 0;
  }

  function formatSpeed(speed) {
    if (speed >= 1) return Math.round(speed) + "x";
    var inv = Math.round(1 / speed);
    if (inv === 10) return "0.1x";
    if (inv === 50) return "0.02x";
    if (inv === 100) return "0.01x";
    return Number(speed.toFixed(2)) + "x";
  }

  function setSpeed(val) {
    var num = Number(val);
    if (!num || num <= 0) num = 1;
    if (num >= 1) {
      state.speed = clamp(Math.round(num), 1, 100);
    } else {
      var divisor = clamp(Math.round(1 / num), 2, 100);
      state.speed = 1 / divisor;
    }
    var speedText = formatSpeed(state.speed);
    if (speedSlider) {
      speedSlider.value = String(speedToSliderValue(state.speed));
      speedSlider.setAttribute("aria-valuenow", String(Number(state.speed.toFixed(3))));
      speedSlider.setAttribute("aria-valuetext", speedText);
    }
    if (speedReadout) {
      speedReadout.textContent = speedText;
    }
    for (var s = 0; s < speedPresetRadios.length; s++) {
      var pRadio = speedPresetRadios[s];
      var pSpeed = Number(pRadio.value);
      pRadio.checked = Math.abs(pSpeed - state.speed) < 0.0001;
    }
  }

  function formatElapsed(yrs) {
    if (yrs <= 0) return "0 mo";
    if (yrs < 1 / 12) return Math.max(1, Math.round(yrs * 365)) + " d";
    if (yrs < 1) return Math.round(yrs * 12) + " mo";
    return yrs.toFixed(1) + " yrs";
  }

  function formatCompactNumber(n) {
    if (n >= 1000000000) return (n / 1000000000).toFixed(2).replace(/\.00$/, "") + "B";
    if (n >= 1000000) return (n / 1000000).toFixed(2).replace(/\.00$/, "") + "M";
    if (n >= 10000) return Math.round(n / 1000) + "k";
    if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
    return Math.round(n).toLocaleString("en-US");
  }

  function formatImpactRate(ratePerYear) {
    if (!ratePerYear || ratePerYear <= 0) return "0 / yr";
    if (ratePerYear < 12) return ratePerYear.toFixed(1) + " / yr";
    if (ratePerYear < 365) return Math.round(ratePerYear / 12).toLocaleString("en-US") + " / mo";
    if (ratePerYear < 8760) return Math.round(ratePerYear / 365).toLocaleString("en-US") + " / day";
    var perHour = ratePerYear / 8760;
    if (perHour >= 1000) return formatCompactNumber(perHour) + " / hr";
    return Math.round(perHour).toLocaleString("en-US") + " / hr";
  }

  function formatDoublingTime(yrs, activeSats) {
    if (activeSats <= 0) return "Lockout";
    if (!yrs || !isFinite(yrs) || yrs <= 0) return "–";
    var hours = yrs * 8760;
    if (hours < 1) return Math.max(1, Math.round(hours * 60)) + " min";
    if (hours < 48) return Math.round(hours) + " hr";
    if (yrs < 1 / 12) return Math.max(1, Math.round(yrs * 365)) + " d";
    if (yrs < 1) return Math.round(yrs * 12) + " mo";
    return yrs.toFixed(1) + " yrs";
  }

  function getCascadePhase(activeSats, baseSats, debris, d0) {
    if (activeSats <= 0) {
      return { label: "Orbital Lockout", cls: "is-lockout" };
    }
    if (debris >= d0 * 15 || activeSats < baseSats * 0.85) {
      return { label: "Exponential Runaway", cls: "is-runaway" };
    }
    if (debris >= d0 * 2.5) {
      return { label: "Building Cascade", cls: "is-building" };
    }
    return { label: "Initial Impact", cls: "is-initial" };
  }

  function pushCascadeHistoryPoint(t, s, d, rate) {
    if (cascadeHistory.length >= MAX_HISTORY_POINTS) {
      var compacted = [cascadeHistory[0]];
      for (var i = 1; i < cascadeHistory.length - 1; i += 2) {
        compacted.push(cascadeHistory[i]);
      }
      compacted.push(cascadeHistory[cascadeHistory.length - 1]);
      cascadeHistory = compacted;
    }
    cascadeHistory.push({ t: t, s: s, d: d, rate: rate });
    lastRecordedD = d;
    lastRecordedS = s;
    lastRecordedT = t;
  }

  function stepKesslerCascade(simYearsDelta) {
    var baseSats = interpolateSatellites(state.year);
    var params = getKineticParams(baseSats);
    var remaining = simYearsDelta;
    var step = 0;
    var burstSS = 0;
    var burstDS = 0;
    var burstDD = 0;

    while (remaining > 0 && state.activeSatellites > 0 && step < 32) {
      step++;
      var S = state.activeSatellites;
      var D = state.trackableDebris;
      var rateSS = S >= 2 ? params.kSS * S * (S - 1) * 0.5 : 0;
      var rateDS = params.kDS * D * S;
      var rateDD = D >= 2 ? params.kDD * D * (D - 1) * 0.5 : 0;
      var totalRate = rateSS + rateDS + rateDD;

      var satLossRate = 2 * rateSS + rateDS;
      var ddEffective = Math.max(0, (params.yieldDD - 2) * Math.max(0, 1 - D / params.maxLethalDebris));
      var dGrowthRate = rateSS * params.yieldSS + rateDS * (params.yieldDS - 1) + rateDD * ddEffective;

      var maxSubDt = remaining;
      if (satLossRate > 0) {
        maxSubDt = Math.min(maxSubDt, Math.max(1, S * 0.06) / satLossRate);
      }
      if (dGrowthRate > 0) {
        maxSubDt = Math.min(maxSubDt, Math.max(1000, D * 0.12) / dGrowthRate);
      }
      var subDt = step === 32 ? remaining : Math.min(remaining, maxSubDt);
      remaining -= subDt;
      state.simElapsedYears += subDt;

      state.accSS += rateSS * subDt;
      state.accDS += rateDS * subDt;
      state.accDD += rateDD * subDt;

      var hitsSS = Math.floor(state.accSS);
      var hitsDS = Math.floor(state.accDS);
      var hitsDD = Math.floor(state.accDD);
      state.accSS -= hitsSS;
      state.accDS -= hitsDS;
      state.accDD -= hitsDD;

      var ssApplied = Math.min(hitsSS, Math.floor(state.activeSatellites / 2));
      state.activeSatellites -= ssApplied * 2;
      var dsApplied = Math.min(hitsDS, state.activeSatellites);
      state.activeSatellites -= dsApplied;
      var ddApplied = D >= 2 ? hitsDD : 0;

      if (ssApplied > 0 || dsApplied > 0 || ddApplied > 0) {
        state.colSS += ssApplied;
        state.colDS += dsApplied;
        state.colDD += ddApplied;
        state.collisionEvents = state.colSS + state.colDS + state.colDD;

        var dDelta =
          ssApplied * params.yieldSS +
          dsApplied * (params.yieldDS - 1) +
          Math.round(ddApplied * ddEffective);
        state.trackableDebris = Math.min(params.maxLethalDebris, state.trackableDebris + dDelta);
        state.cascadeDebrisAdded +=
          ssApplied * params.microSS + dsApplied * params.microDS + ddApplied * params.microDD;
        if (state.trackableDebris > state.peakLethalDebris) {
          state.peakLethalDebris = state.trackableDebris;
        }

        burstSS += ssApplied;
        burstDS += dsApplied;
        burstDD += ddApplied;
      }

      state.currentImpactRate = totalRate;
      state.doublingTimeYears = dGrowthRate > 0 && D > 0 ? Math.LN2 / (dGrowthRate / D) : null;

      var dJump = lastRecordedD > 0 ? (state.trackableDebris - lastRecordedD) / lastRecordedD : 1;
      var sDrop = lastRecordedS > 0 ? (lastRecordedS - state.activeSatellites) / lastRecordedS : 0;
      var tJump = state.simElapsedYears - lastRecordedT;
      if (dJump >= 0.04 || sDrop >= 0.02 || tJump >= 0.25 || state.activeSatellites <= 0) {
        pushCascadeHistoryPoint(
          state.simElapsedYears,
          state.activeSatellites,
          state.trackableDebris,
          totalRate
        );
      }
    }

    var totalFired = burstSS + burstDS + burstDD;
    if (totalFired > 0) {
      var visualLimit = Math.min(10, totalFired);
      var ssBursts = burstSS > 0 ? Math.max(1, Math.round((visualLimit * burstSS) / totalFired)) : 0;
      var dsBursts = burstDS > 0 ? Math.max(1, Math.round((visualLimit * burstDS) / totalFired)) : 0;
      var ddBursts = Math.max(0, visualLimit - ssBursts - dsBursts);
      if (burstDD > 0 && ddBursts === 0 && ssBursts + dsBursts < visualLimit) {
        ddBursts = 1;
      }
      for (var vs = 0; vs < ssBursts; vs++) spawnImpactForChannel(0);
      for (var vd = 0; vd < dsBursts; vd++) spawnImpactForChannel(1);
      for (var vdd = 0; vdd < ddBursts; vdd++) spawnImpactForChannel(2);
    }
  }

  function resizeKesslerChart() {
    if (!kesslerChartCanvas) return;
    var rect = kesslerChartCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var cDpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round(rect.width * cDpr));
    var h = Math.max(1, Math.round(rect.height * cDpr));
    if (kesslerChartCanvas.width !== w || kesslerChartCanvas.height !== h) {
      kesslerChartCanvas.width = w;
      kesslerChartCanvas.height = h;
    }
    if (chartCtx) {
      chartCtx.setTransform(cDpr, 0, 0, cDpr, 0, 0);
    }
  }

  function renderKesslerChart() {
    if (!kesslerChartCanvas || !chartCtx || !kesslerPanel || kesslerPanel.hidden) return;
    resizeKesslerChart();
    var rect = kesslerChartCanvas.getBoundingClientRect();
    var w = rect.width;
    var h = rect.height;
    if (w < 24 || h < 24) return;

    chartCtx.clearRect(0, 0, w, h);
    if (cascadeHistory.length === 0) return;

    var isDark = resolveEffectiveTheme() === "dark";
    var gridColor = isDark ? "rgba(255, 255, 255, 0.09)" : "rgba(17, 18, 20, 0.08)";
    var axisColor = isDark ? "#9ca3af" : "#595d63";
    var debrisStroke = isDark ? "#f87171" : "#b91c1c";
    var debrisFill = isDark ? "rgba(248, 113, 113, 0.16)" : "rgba(185, 28, 28, 0.12)";
    var satStroke = isDark ? "#f2f3f5" : "#111214";

    var padL = 44;
    var padR = 10;
    var padT = 10;
    var padB = 18;
    var plotW = Math.max(10, w - padL - padR);
    var plotH = Math.max(10, h - padT - padB);

    var maxT = Math.max(0.1, state.simElapsedYears, cascadeHistory[cascadeHistory.length - 1].t);
    var baseS = Math.max(1, interpolateSatellites(state.year));
    var maxD = 1;
    for (var i = 0; i < cascadeHistory.length; i++) {
      if (cascadeHistory[i].d > maxD) maxD = cascadeHistory[i].d;
    }

    var isLog = state.chartScale === "log";
    var minLog = Math.floor(Math.log10(Math.max(100, cascadeHistory[0].d)));
    var maxLog = Math.max(minLog + 1, Math.ceil(Math.log10(Math.max(1000, maxD))));

    function yForDebris(dVal) {
      if (isLog) {
        var normLog = clamp((Math.log10(Math.max(1, dVal)) - minLog) / (maxLog - minLog), 0, 1);
        return padT + plotH * (1 - normLog);
      }
      var normLin = clamp(dVal / maxD, 0, 1);
      return padT + plotH * (1 - normLin);
    }

    chartCtx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
    chartCtx.textBaseline = "middle";

    if (isLog) {
      var decadeSpan = maxLog - minLog;
      var stepDecade = decadeSpan > 4 ? Math.ceil(decadeSpan / 4) : 1;
      for (var exp = minLog; exp <= maxLog; exp += stepDecade) {
        var gy = padT + plotH * (1 - (exp - minLog) / decadeSpan);
        chartCtx.strokeStyle = gridColor;
        chartCtx.lineWidth = 1;
        chartCtx.beginPath();
        chartCtx.moveTo(padL, gy);
        chartCtx.lineTo(padL + plotW, gy);
        chartCtx.stroke();

        chartCtx.fillStyle = axisColor;
        chartCtx.textAlign = "right";
        chartCtx.fillText(formatCompactNumber(Math.pow(10, exp)), padL - 5, gy);
      }
    } else {
      var ticks = [0, 0.5, 1];
      for (var ti = 0; ti < ticks.length; ti++) {
        var frac = ticks[ti];
        var gyLin = padT + plotH * (1 - frac);
        chartCtx.strokeStyle = gridColor;
        chartCtx.lineWidth = 1;
        chartCtx.beginPath();
        chartCtx.moveTo(padL, gyLin);
        chartCtx.lineTo(padL + plotW, gyLin);
        chartCtx.stroke();

        chartCtx.fillStyle = axisColor;
        chartCtx.textAlign = "right";
        chartCtx.fillText(frac === 0 ? "0" : formatCompactNumber(maxD * frac), padL - 5, gyLin);
      }
    }

    chartCtx.fillStyle = axisColor;
    chartCtx.textBaseline = "top";
    chartCtx.textAlign = "left";
    chartCtx.fillText("0", padL, padT + plotH + 4);
    chartCtx.textAlign = "right";
    chartCtx.fillText(formatElapsed(maxT), padL + plotW, padT + plotH + 4);

    // Active Satellites curve (normalized 0..100% of starting fleet)
    chartCtx.save();
    chartCtx.strokeStyle = satStroke;
    chartCtx.globalAlpha = 0.65;
    chartCtx.lineWidth = 1.5;
    chartCtx.setLineDash([3, 3]);
    chartCtx.beginPath();
    for (var si = 0; si < cascadeHistory.length; si++) {
      var ptS = cascadeHistory[si];
      var sx = padL + (ptS.t / maxT) * plotW;
      var sy = padT + plotH * (1 - clamp(ptS.s / baseS, 0, 1));
      if (si === 0) chartCtx.moveTo(sx, sy);
      else chartCtx.lineTo(sx, sy);
    }
    chartCtx.stroke();
    chartCtx.restore();

    // Lethal Debris area + curve
    chartCtx.beginPath();
    for (var di = 0; di < cascadeHistory.length; di++) {
      var ptD = cascadeHistory[di];
      var dx = padL + (ptD.t / maxT) * plotW;
      var dy = yForDebris(ptD.d);
      if (di === 0) chartCtx.moveTo(dx, dy);
      else chartCtx.lineTo(dx, dy);
    }
    var lastPt = cascadeHistory[cascadeHistory.length - 1];
    var lastX = padL + (lastPt.t / maxT) * plotW;
    var lastY = yForDebris(lastPt.d);
    chartCtx.lineTo(lastX, padT + plotH);
    chartCtx.lineTo(padL + (cascadeHistory[0].t / maxT) * plotW, padT + plotH);
    chartCtx.closePath();
    chartCtx.fillStyle = debrisFill;
    chartCtx.fill();

    chartCtx.beginPath();
    for (var li = 0; li < cascadeHistory.length; li++) {
      var ptL = cascadeHistory[li];
      var lx = padL + (ptL.t / maxT) * plotW;
      var ly = yForDebris(ptL.d);
      if (li === 0) chartCtx.moveTo(lx, ly);
      else chartCtx.lineTo(lx, ly);
    }
    chartCtx.strokeStyle = debrisStroke;
    chartCtx.lineWidth = 2;
    chartCtx.stroke();

    chartCtx.beginPath();
    chartCtx.arc(lastX, lastY, 3, 0, Math.PI * 2);
    chartCtx.fillStyle = debrisStroke;
    chartCtx.fill();
  }

  var lastDisplayYear = null;
  var lastSatText = null;
  var lastDebrisText = null;
  var lastContextHtml = null;
  var lastElapsedText = null;
  var lastCollisionText = null;
  var lastColSSText = null;
  var lastColDSText = null;
  var lastColDDText = null;
  var lastLethalText = null;
  var lastRateText = null;
  var lastDoublingText = null;
  var lastPhaseLabel = null;

  function updateUI() {
    var displayYear = Math.round(state.year);
    var milestone = getClosestMilestone(state.year);
    var satText;
    var debrisText;
    var contextHtml;
    var elapsedText = formatElapsed(state.simElapsedYears);
    var collisionText = state.collisionEvents.toLocaleString("en-US");

    if (!state.kesslerActive && state.collisionEvents === 0) {
      state.activeSatellites = interpolateSatellites(state.year);
      state.trackableDebris = getBaselineShellDebris(state.activeSatellites);
    }

    var cascadeComplete = state.kesslerActive && state.activeSatellites <= 0;
    var totalDebris = 231000000 + state.cascadeDebrisAdded;
    debrisText = totalDebris.toLocaleString("en-US") + "+";

    if (state.kesslerActive || state.collisionEvents > 0) {
      satText = cascadeComplete ? "0 (Cascade Complete)" : formatCount(state.activeSatellites);

      if (cascadeComplete) {
        if (kesslerEndStats) {
          kesslerEndStats.textContent =
            "0 active satellites · " +
            elapsedText +
            " · " +
            debrisText +
            " debris objects · " +
            state.colSS.toLocaleString("en-US") +
            " Sat×Sat · " +
            state.colDS.toLocaleString("en-US") +
            " Debris×Sat · " +
            state.colDD.toLocaleString("en-US") +
            " Debris×Debris";
        }
        if (kesslerEndCard) {
          kesslerEndCard.hidden = false;
        }
        if (stageLegend) {
          stageLegend.hidden = true;
        }
        contextHtml =
          "<strong>Kessler Syndrome Complete:</strong> Every active satellite has shattered into hypervelocity fragments, leaving an impassable orbital shell.";
      } else {
        if (kesslerEndCard) {
          kesslerEndCard.hidden = true;
        }
        if (stageLegend) {
          stageLegend.hidden = false;
        }
        contextHtml =
          "<strong>Kinetic Cascade Active:</strong> " +
          formatCompactNumber(state.trackableDebris) +
          " lethal fragments (&gt;1cm) across 3 impact channels drive exponential runaway.";
      }
    } else {
      satText = formatCount(state.activeSatellites);
      if (kesslerEndCard) {
        kesslerEndCard.hidden = true;
      }
      if (stageLegend) {
        stageLegend.hidden = false;
      }
      contextHtml = milestone.context;
    }

    if (kesslerPanel) {
      kesslerPanel.hidden = !state.kesslerActive;
    }

    var colSSText = state.colSS.toLocaleString("en-US");
    var colDSText = state.colDS.toLocaleString("en-US");
    var colDDText = state.colDD.toLocaleString("en-US");
    var lethalText = formatCompactNumber(state.trackableDebris);
    var rateText = cascadeComplete ? "Lockout" : formatImpactRate(state.currentImpactRate);
    var doublingText = formatDoublingTime(state.doublingTimeYears, state.activeSatellites);
    var baseSatsNow = interpolateSatellites(state.year);
    var phaseInfo = getCascadePhase(
      state.activeSatellites,
      baseSatsNow,
      state.trackableDebris,
      getBaselineShellDebris(baseSatsNow)
    );

    if (colSSReadout && colSSText !== lastColSSText) {
      lastColSSText = colSSText;
      colSSReadout.textContent = colSSText;
    }
    if (colDSReadout && colDSText !== lastColDSText) {
      lastColDSText = colDSText;
      colDSReadout.textContent = colDSText;
    }
    if (colDDReadout && colDDText !== lastColDDText) {
      lastColDDText = colDDText;
      colDDReadout.textContent = colDDText;
    }
    if (lethalDebrisReadout && lethalText !== lastLethalText) {
      lastLethalText = lethalText;
      lethalDebrisReadout.textContent = lethalText;
    }
    if (impactRateReadout && rateText !== lastRateText) {
      lastRateText = rateText;
      impactRateReadout.textContent = rateText;
    }
    if (doublingTimeReadout && doublingText !== lastDoublingText) {
      lastDoublingText = doublingText;
      doublingTimeReadout.textContent = doublingText;
    }
    if (kesslerPhaseBadge && phaseInfo.label !== lastPhaseLabel) {
      lastPhaseLabel = phaseInfo.label;
      kesslerPhaseBadge.textContent = phaseInfo.label;
      kesslerPhaseBadge.className = "kessler-phase-badge " + phaseInfo.cls;
    }

    if (state.kesslerActive) {
      renderKesslerChart();
    }

    if (displayYear !== lastDisplayYear) {
      lastDisplayYear = displayYear;
      yearReadout.textContent = String(displayYear);
      yearSlider.setAttribute("aria-valuenow", String(displayYear));
      yearSlider.setAttribute("aria-valuetext", displayYear + ", " + milestone.title);
      canvas.setAttribute(
        "aria-label",
        "Animated 3D projection for year " +
          displayYear +
          " (" +
          milestone.title +
          ") showing " +
          satText +
          " active low-Earth orbit satellites as black dots. Drag or use arrow keys to rotate the globe."
      );
    }

    if (satText !== lastSatText) {
      lastSatText = satText;
      satCount.textContent = satText;
    }

    if (debrisCount && debrisText !== lastDebrisText) {
      lastDebrisText = debrisText;
      debrisCount.textContent = debrisText;
    }

    if (elapsedReadout && elapsedText !== lastElapsedText) {
      lastElapsedText = elapsedText;
      elapsedReadout.textContent = elapsedText;
    }

    if (collisionReadout && collisionText !== lastCollisionText) {
      lastCollisionText = collisionText;
      collisionReadout.textContent = collisionText;
    }

    if (contextHtml !== lastContextHtml) {
      lastContextHtml = contextHtml;
      milestoneContext.innerHTML = contextHtml;
    }

    yearSlider.value = state.year.toFixed(1);

    for (var m = 0; m < milestoneRadios.length; m++) {
      var radio = milestoneRadios[m];
      var btnYear = Number(radio.value);
      radio.checked = !state.kesslerActive && btnYear === milestone.year && Math.abs(state.year - btnYear) < 0.6;
    }

    playPauseLabel.textContent = state.playing ? "Pause" : "Play";
    playIcon.hidden = state.playing;
    pauseIcon.hidden = !state.playing;

    if (kesslerBtn && kesslerBtnLabel) {
      kesslerBtn.classList.toggle("is-active", state.kesslerActive);
      kesslerBtnLabel.textContent = state.kesslerActive ? "Reset Orbit" : "Kessler Syndrome";
    }

    if (earthDisc) {
      if (state.year > 2034 && !state.kesslerActive) {
        var surge = Math.min(1, (state.year - 2034) / 6);
        state.earthBrightness = 1.24 - surge * 0.42;
        earthDisc.style.opacity = (1 - surge * 0.12).toFixed(3);
        if (earthImg) {
          earthImg.style.filter =
            "brightness(" + state.earthBrightness.toFixed(2) + ") contrast(0.95) saturate(1.02)";
        }
      } else {
        state.earthBrightness = 1.24;
        earthDisc.style.opacity = "1";
        if (earthImg) {
          earthImg.style.filter = "brightness(1.24) contrast(0.92) saturate(1.06)";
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
    if (earthWebGL) earthWebGL.resize();
    if (state.kesslerActive) renderKesslerChart();
    needsFrozenDraw = true;
  }

  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  function syncRotationAttrs(effYaw, effPitch) {
    canvas.setAttribute("data-rot-yaw", effYaw.toFixed(2));
    canvas.setAttribute("data-rot-pitch", effPitch.toFixed(2));
  }

  var projX = 0;
  var projY = 0;
  var projZ = 0;

  function projectOrbital(cosP, sinP, cosR, sinR, cosI, sinI, cosYaw, sinYaw, cosPitch, sinPitch) {
    var yOrb = sinP * cosI;
    var zOrb = sinP * sinI;
    var xW = cosP * cosR - yOrb * sinR;
    var yW = zOrb;
    var zW = cosP * sinR + yOrb * cosR;

    var x1 = xW * cosYaw + zW * sinYaw;
    var z1 = -xW * sinYaw + zW * cosYaw;
    projX = x1;
    projY = yW * cosPitch - z1 * sinPitch;
    projZ = yW * sinPitch + z1 * cosPitch;
  }

  function renderFrame(dt) {
    var cascadeComplete = state.kesslerActive && state.activeSatellites <= 0;
    var speedScale = state.speed < 1 ? state.speed : 1 + (state.speed - 1) * 0.04;

    if (!cascadeComplete) {
      if (state.playing || !prefersReducedMotion || state.kesslerActive) {
        state.simTime += dt * speedScale;
        if (!state.isDragging) {
          state.rotYaw +=
            dt * (state.kesslerActive && !state.playing ? 0.08 : 0.22) * Math.min(4, speedScale);
        }
      }

      if (state.playing && !state.kesslerActive) {
        state.year += dt * 0.55 * speedScale;
        var reachedEnd = false;
        if (state.year > 2040) {
          state.year = 2040;
          state.playing = false;
          reachedEnd = true;
        }
        state.activeSatellites = interpolateSatellites(state.year);
        updateUI();
        if (reachedEnd) {
          announceTelemetry(buildTelemetryAnnouncement("Simulation reached 2040."));
        }
      }

      if (state.kesslerActive && state.activeSatellites > 0) {
        var simYearsDelta = dt * 0.5 * state.speed;
        stepKesslerCascade(simYearsDelta);

        if (!state.showDebris && state.collisionEvents > 0) {
          state.showDebris = true;
          debrisSwitch.checked = true;
          debrisMetricWrap.hidden = false;
          debrisLegendItem.hidden = false;
        }

        if (state.activeSatellites <= 0) {
          state.activeSatellites = 0;
          needsFrozenDraw = true;
        }

        updateUI();
        if (state.activeSatellites <= 0 && !cascadeCompletionAnnounced) {
          cascadeCompletionAnnounced = true;
          announceTelemetry(buildTelemetryAnnouncement());
        }
      }
    }

    hasActiveFlashes = false;
    for (var fAge = 0; fAge < flashLen; fAge++) {
      var fAgeIdx = fAge * 6 + 4;
      if (flashBuf[fAgeIdx] < 1) {
        flashBuf[fAgeIdx] += dt * 2.4;
        if (flashBuf[fAgeIdx] < 1) {
          hasActiveFlashes = true;
        }
      }
    }

    var motionActive =
      !cascadeComplete ||
      hasActiveFlashes ||
      state.isDragging ||
      state.velYaw !== 0 ||
      state.velPitch !== 0 ||
      Math.abs(state.targetHoverYaw - state.hoverYaw) > 0.0001 ||
      Math.abs(state.targetHoverPitch - state.hoverPitch) > 0.0001 ||
      needsFrozenDraw;

    if (!motionActive) {
      return;
    }
    needsFrozenDraw = false;

    if (!state.isDragging) {
      state.rotYaw += state.velYaw;
      state.rotPitch = clamp(state.rotPitch + state.velPitch, -1.35, 1.35);
      state.velYaw *= 0.92;
      state.velPitch *= 0.92;
      if (Math.abs(state.velYaw) < 0.0001) state.velYaw = 0;
      if (Math.abs(state.velPitch) < 0.0001) state.velPitch = 0;
    }

    var hoverEase = prefersReducedMotion ? 1 : Math.min(1, dt * 8);
    state.hoverYaw += (state.targetHoverYaw - state.hoverYaw) * hoverEase;
    state.hoverPitch += (state.targetHoverPitch - state.hoverPitch) * hoverEase;

    var effYaw = state.rotYaw + state.hoverYaw;
    var effPitch = clamp(state.rotPitch + state.hoverPitch, -1.4, 1.4);
    syncRotationAttrs(effYaw, effPitch);

    if (earthWebGL) {
      earthWebGL.render(effYaw, effPitch, state.earthBrightness);
    }

    var cosYaw = Math.cos(effYaw);
    var sinYaw = Math.sin(effYaw);
    var cosPitch = Math.cos(effPitch);
    var sinPitch = Math.sin(effPitch);

    ctx.clearRect(0, 0, width, height);

    var cx = width / 2;
    var cy = height / 2;
    var earthRadius = (earthDisc && earthDisc.offsetWidth ? earthDisc.offsetWidth : width * 0.68) / 2;

    var baseSats = interpolateSatellites(state.year);
    var activeRatio = baseSats > 0 ? clamp(state.activeSatellites / baseSats, 0, 1) : 0;
    var activeDots = Math.round(mapSatellitesToVisualCount(baseSats) * activeRatio);
    var isDark = resolveEffectiveTheme() === "dark";

    var surgeFactor = state.year > 2033 ? Math.min(1, (state.year - 2033) / 7) : 0;
    var baseDotSize = 1.45 + surgeFactor * 0.85;

    // 1. Background Space Debris (ESA baseline when toggled)
    if (state.showDebris) {
      ctx.fillStyle = isDark ? "rgba(248, 113, 113, 0.56)" : "rgba(185, 28, 28, 0.52)";
      for (var d = 0; d < MAX_DEBRIS; d++) {
        var dIdx = d * 5;
        var phaseD = debrisData[dIdx + 2] + state.simTime * debrisData[dIdx + 3];
        var rD = earthRadius * debrisData[dIdx + 4];
        projectOrbital(
          Math.cos(phaseD),
          Math.sin(phaseD),
          debCosR[d],
          debSinR[d],
          debCosI[d],
          debSinI[d],
          cosYaw,
          sinYaw,
          cosPitch,
          sinPitch
        );

        if (projZ > -0.15) {
          ctx.fillRect(cx + projX * rD, cy - projY * rD, 1.25, 1.25);
        }
      }
    }

    // 1b. Kessler Orbital Debris Veil (thickens logarithmically with lethal debris)
    if (state.kesslerActive) {
      var d0Shell = getBaselineShellDebris(baseSats);
      var excessDebris = Math.max(0, state.trackableDebris - d0Shell);
      if (excessDebris > 0) {
        var veilIntensity = clamp(Math.log10(1 + excessDebris) / 8.5, 0, 1);
        var veilGrad = ctx.createRadialGradient(
          cx,
          cy,
          earthRadius * 0.92,
          cx,
          cy,
          earthRadius * 1.24
        );
        veilGrad.addColorStop(0, "rgba(220, 38, 38, 0)");
        veilGrad.addColorStop(0.45, "rgba(234, 88, 12, " + (veilIntensity * 0.16).toFixed(3) + ")");
        veilGrad.addColorStop(0.8, "rgba(220, 38, 38, " + (veilIntensity * 0.22).toFixed(3) + ")");
        veilGrad.addColorStop(1, "rgba(220, 38, 38, 0)");
        ctx.fillStyle = veilGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, earthRadius * 1.24, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Spawned Collision Cascade Debris (Capped Ring Buffer with Precomputed Trig & Cooling)
    if (cascadeDebrisLen > 0) {
      var ringCap = getCascadeRingCap(baseSats);
      var drawCascadeCount = Math.min(cascadeDebrisLen, maxCascadeDraw);
      var hotFill = isDark ? "#fbbf24" : "#ea580c";
      var warmFill = isDark ? "#fb923c" : "#dc2626";
      var coolFill = isDark ? "#f87171" : "#b91c1c";
      for (var k = 0; k < drawCascadeCount; k++) {
        var slot = (cascadeDebrisHead - 1 - k + ringCap * 2) % ringCap;
        var cIdx = slot * 6;
        var ageSim = state.simTime - cascadeDebrisBuf[cIdx + 3];
        var phaseC = cascadeDebrisBuf[cIdx] + ageSim * cascadeDebrisBuf[cIdx + 1];
        var rC = earthRadius * cascadeDebrisBuf[cIdx + 2];
        projectOrbital(
          Math.cos(phaseC),
          Math.sin(phaseC),
          casCosR[slot],
          casSinR[slot],
          casCosI[slot],
          casSinI[slot],
          cosYaw,
          sinYaw,
          cosPitch,
          sinPitch
        );

        if (projZ > -0.15) {
          ctx.fillStyle = ageSim < 1.2 ? hotFill : ageSim < 4.0 ? warmFill : coolFill;
          var dotSz = cascadeDebrisBuf[cIdx + 5];
          ctx.fillRect(cx + projX * rC, cy - projY * rC, dotSz, dotSz);
        }
      }
    }

    // 3. Active Satellites
    var activeHighlight = state.kesslerActive ? null : state.hoveredType || state.lockedType;
    var hoverColors = {
      starlink: isDark ? "#60a5fa" : "#1d4ed8",
      starmind: isDark ? "#fbbf24" : "#b45309",
      others: isDark ? "#34d399" : "#0f766e",
    };

    hitCount = 0;
    var hitStep = activeDots > MAX_HIT ? Math.ceil(activeDots / MAX_HIT) : 1;

    for (var sIdx = 0; sIdx < activeDots; sIdx++) {
      var off = sIdx * 5;
      var phase = satData[off + 2] + state.simTime * satData[off + 3];
      var r = earthRadius * satData[off + 4];
      projectOrbital(
        Math.cos(phase),
        Math.sin(phase),
        satCosR[sIdx],
        satSinR[sIdx],
        satCosI[sIdx],
        satSinI[sIdx],
        cosYaw,
        sinYaw,
        cosPitch,
        sinPitch
      );

      var radialDistSq = projX * projX + projY * projY;
      var satRNorm = satData[off + 4];
      if (projZ < 0 && radialDistSq * satRNorm * satRNorm < 0.98) {
        continue;
      }

      var px = cx + projX * r;
      var py = cy - projY * r;
      var tCode = satType[sIdx];
      var tName = TYPE_NAMES[tCode];

      if (hitCount < MAX_HIT && sIdx % hitStep === 0) {
        hitX[hitCount] = px;
        hitY[hitCount] = py;
        hitType[hitCount] = tCode;
        hitCount++;
      }

      var isMatch = activeHighlight === tName;
      var size = projZ > 0.3 ? baseDotSize : baseDotSize * 0.78;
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

    // 4. Impact Flashes on the 3D Globe
    for (var fl = 0; fl < flashLen; fl++) {
      var flIdx = fl * 6;
      var age = flashBuf[flIdx + 4];
      if (age >= 1) continue;

      var incF = flashBuf[flIdx];
      var raanF = flashBuf[flIdx + 1];
      var phaseF = flashBuf[flIdx + 2] + state.simTime * 0.22;
      var rF = earthRadius * flashBuf[flIdx + 3];
      var channelF = flashBuf[flIdx + 5];
      projectOrbital(
        Math.cos(phaseF),
        Math.sin(phaseF),
        Math.cos(raanF),
        Math.sin(raanF),
        Math.cos(incF),
        Math.sin(incF),
        cosYaw,
        sinYaw,
        cosPitch,
        sinPitch
      );

      if (projZ > -0.1) {
        var pxF = cx + projX * rF;
        var pyF = cy - projY * rF;
        var alpha = 1 - age;
        var scaleF = channelF === 0 ? 1.45 : channelF === 1 ? 1.0 : 0.65;
        var radiusF = (2.5 + age * 6.5) * scaleF;
        ctx.beginPath();
        ctx.arc(pxF, pyF, radiusF, 0, Math.PI * 2);
        ctx.fillStyle =
          (channelF === 2 ? "rgba(248, 113, 113, " : "rgba(251, 146, 60, ") +
          (alpha * 0.85).toFixed(2) +
          ")";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pxF, pyF, radiusF * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255, 255, 255, " + alpha.toFixed(2) + ")";
        ctx.fill();
      }
    }
  }

  var lastTs = performance.now();
  function loop(ts) {
    var frameMs = ts - lastTs;
    var dt = Math.min(0.05, Math.max(0, frameMs / 1000));
    lastTs = ts;

    if (state.kesslerActive && state.activeSatellites > 0 && frameMs > 0 && frameMs < 200) {
      avgFrameMs = avgFrameMs * 0.8 + frameMs * 0.2;
      if (avgFrameMs > 28) {
        maxCascadeDraw = Math.max(1200, Math.round(maxCascadeDraw * 0.85));
      }
    }

    renderFrame(dt);
    requestAnimationFrame(loop);
  }

  playPauseBtn.addEventListener("click", function () {
    if (!state.playing && state.year >= 2040) {
      resetKineticSimulation(2018);
    }
    state.playing = !state.playing;
    needsFrozenDraw = true;
    updateUI();
    if (state.playing) {
      announceTelemetry("Simulation playing from year " + Math.round(state.year) + ".");
    } else {
      announceTelemetry(buildTelemetryAnnouncement("Simulation paused."));
    }
  });

  yearSlider.addEventListener("input", function () {
    resetKineticSimulation(parseFloat(yearSlider.value));
    state.playing = false;
    updateUI();
    if (sliderAnnounceTimer) {
      clearTimeout(sliderAnnounceTimer);
    }
    sliderAnnounceTimer = setTimeout(function () {
      sliderAnnounceTimer = null;
      announceTelemetry(buildTelemetryAnnouncement());
    }, 300);
  });

  yearSlider.addEventListener("change", function () {
    if (sliderAnnounceTimer) {
      clearTimeout(sliderAnnounceTimer);
      sliderAnnounceTimer = null;
    }
    announceTelemetry(buildTelemetryAnnouncement());
  });

  function selectMilestone(year) {
    resetKineticSimulation(year);
    state.playing = false;
    updateUI();
    announceTelemetry(buildTelemetryAnnouncement());
  }

  for (var b = 0; b < milestoneRadios.length; b++) {
    milestoneRadios[b].addEventListener("change", function () {
      if (this.checked) {
        selectMilestone(Number(this.value));
      }
    });
  }

  for (var ml = 0; ml < milestoneLabels.length; ml++) {
    milestoneLabels[ml].addEventListener("click", function () {
      var targetId = this.getAttribute("for");
      var radio = targetId ? document.getElementById(targetId) : null;
      if (radio && radio.checked) {
        selectMilestone(Number(radio.value));
      }
    });
  }

  if (speedSlider) {
    speedSlider.addEventListener("input", function () {
      setSpeed(sliderValueToSpeed(parseInt(speedSlider.value, 10)));
    });
  }

  for (var sp = 0; sp < speedPresetRadios.length; sp++) {
    speedPresetRadios[sp].addEventListener("change", function () {
      if (this.checked) {
        setSpeed(Number(this.value));
      }
    });
  }

  debrisSwitch.addEventListener("change", function () {
    state.showDebris = debrisSwitch.checked;
    debrisMetricWrap.hidden = !state.showDebris;
    debrisLegendItem.hidden = !state.showDebris;
    needsFrozenDraw = true;
    announceTelemetry(buildTelemetryAnnouncement(state.showDebris ? "Space debris shown." : "Space debris hidden."));
  });

  function startKesslerCascade() {
    resetKineticSimulation(state.year);
    state.kesslerActive = true;
    state.playing = true;
    state.showDebris = true;
    debrisSwitch.checked = true;
    debrisMetricWrap.hidden = false;
    debrisLegendItem.hidden = false;
    state.lockedType = null;
    setHoveredType(null);
    satTooltip.hidden = true;

    // Seed 1 initial Sat x Sat conjunction (~1,000 lethal fragments)
    var baseSats = interpolateSatellites(state.year);
    var params = getKineticParams(baseSats);
    state.colSS = 1;
    state.collisionEvents = 1;
    state.activeSatellites = Math.max(0, state.activeSatellites - 2);
    state.trackableDebris = params.d0 + params.yieldSS;
    state.cascadeDebrisAdded = params.microSS;
    state.peakLethalDebris = state.trackableDebris;

    var S0 = state.activeSatellites;
    var D0 = state.trackableDebris;
    var rSS0 = S0 >= 2 ? params.kSS * S0 * (S0 - 1) * 0.5 : 0;
    var rDS0 = params.kDS * D0 * S0;
    var rDD0 = D0 >= 2 ? params.kDD * D0 * (D0 - 1) * 0.5 : 0;
    var totalRate0 = rSS0 + rDS0 + rDD0;
    var dGrowth0 =
      rSS0 * params.yieldSS + rDS0 * (params.yieldDS - 1) + rDD0 * (params.yieldDD - 2);
    state.currentImpactRate = totalRate0;
    state.doublingTimeYears = dGrowth0 > 0 && D0 > 0 ? Math.LN2 / (dGrowth0 / D0) : null;

    pushCascadeHistoryPoint(0, S0, D0, totalRate0);
    spawnImpactForChannel(0);
    if (kesslerPanel) {
      kesslerPanel.hidden = false;
      resizeKesslerChart();
    }
    updateUI();
    announceTelemetry(buildTelemetryAnnouncement("Kessler Syndrome cascade started. Space debris shown."));
  }

  for (var cs = 0; cs < chartScaleRadios.length; cs++) {
    chartScaleRadios[cs].addEventListener("change", function () {
      if (this.checked) {
        state.chartScale = this.value === "log" ? "log" : "linear";
        renderKesslerChart();
        announceTelemetry("Cascade chart set to " + state.chartScale + " scale.");
      }
    });
  }

  function resetKesslerCascade() {
    resetKineticSimulation(state.year);
    updateUI();
    announceTelemetry(buildTelemetryAnnouncement("Orbit reset."));
  }

  if (kesslerBtn) {
    kesslerBtn.addEventListener("click", function () {
      if (!state.kesslerActive) {
        startKesslerCascade();
      } else {
        resetKesslerCascade();
      }
    });
  }

  if (kesslerResetBtn) {
    kesslerResetBtn.addEventListener("click", function () {
      resetKesslerCascade();
      if (kesslerBtn) kesslerBtn.focus();
    });
  }

  for (var l = 0; l < legendTypeBtns.length; l++) {
    (function (btn) {
      var t = btn.getAttribute("data-sat-type");
      btn.addEventListener("mouseenter", function () {
        if (!state.kesslerActive) setHoveredType(t === "all" ? null : t);
      });
      btn.addEventListener("mouseleave", function () {
        setHoveredType(null);
      });
    })(legendTypeBtns[l]);
  }

  for (var lr = 0; lr < legendTypeRadios.length; lr++) {
    (function (radio) {
      var t = radio.value;
      radio.addEventListener("focus", function () {
        if (!state.kesslerActive) setHoveredType(t === "all" ? null : t);
      });
      radio.addEventListener("blur", function () {
        setHoveredType(null);
      });
      radio.addEventListener("change", function () {
        if (!this.checked) return;
        if (state.kesslerActive) {
          syncLegendUI();
          return;
        }
        state.lockedType = t === "all" ? null : t;
        syncLegendUI();
        needsFrozenDraw = true;
        announceTelemetry(TYPE_ANNOUNCEMENTS[t] || "");
      });
    })(legendTypeRadios[lr]);
  }

  /* ------------------------------------------------------------------
     Pointer Drag, Touch Ball Rotation, Cursor Parallax & Hover Tooltip
     ------------------------------------------------------------------ */
  canvas.addEventListener("pointerdown", function (e) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
    state.isDragging = true;
    state.dragPointerId = e.pointerId;
    state.lastPointerX = e.clientX;
    state.lastPointerY = e.clientY;
    state.velYaw = 0;
    state.velPitch = 0;
    canvas.classList.add("is-dragging");
    satTooltip.hidden = true;
    if (canvas.setPointerCapture) {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (err) {
        /* Ignore capture errors */
      }
    }
  });

  function endDrag(e) {
    if (!state.isDragging) return;
    if (state.dragPointerId !== null && e.pointerId !== undefined && e.pointerId !== state.dragPointerId) return;
    state.isDragging = false;
    state.dragPointerId = null;
    canvas.classList.remove("is-dragging");
  }

  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  canvas.addEventListener("pointermove", function (e) {
    var rect = canvas.getBoundingClientRect();
    var mx = e.clientX - rect.left;
    var my = e.clientY - rect.top;

    if (state.isDragging && (state.dragPointerId === null || e.pointerId === state.dragPointerId)) {
      var dx = e.clientX - state.lastPointerX;
      var dy = e.clientY - state.lastPointerY;
      state.lastPointerX = e.clientX;
      state.lastPointerY = e.clientY;

      var deltaYaw = dx * 0.007;
      var deltaPitch = dy * 0.007;
      state.rotYaw += deltaYaw;
      state.rotPitch = clamp(state.rotPitch + deltaPitch, -1.35, 1.35);
      state.velYaw = deltaYaw * 0.7;
      state.velPitch = deltaPitch * 0.7;
      satTooltip.hidden = true;
      return;
    }

    if (e.pointerType !== "touch" && rect.width > 0 && rect.height > 0) {
      var normX = clamp((mx / rect.width) * 2 - 1, -1, 1);
      var normY = clamp((my / rect.height) * 2 - 1, -1, 1);
      state.targetHoverYaw = normX * 0.18;
      state.targetHoverPitch = normY * 0.14;
    }

    if (state.kesslerActive) {
      satTooltip.hidden = true;
      canvas.style.cursor = "grab";
      return;
    }

    var bestDistSq = 196;
    var bestType = -1;

    for (var h = 0; h < hitCount; h++) {
      var hdx = hitX[h] - mx;
      var hdy = hitY[h] - my;
      var dSq = hdx * hdx + hdy * hdy;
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
      canvas.style.cursor = "grab";
    }
  });

  canvas.addEventListener("pointerleave", function (e) {
    if (!state.isDragging) {
      state.targetHoverYaw = 0;
      state.targetHoverPitch = 0;
      setHoveredType(null);
      satTooltip.hidden = true;
      canvas.style.cursor = "grab";
    }
    if (e.pointerType === "mouse" && state.isDragging) {
      endDrag(e);
    }
  });

  canvas.addEventListener("keydown", function (e) {
    var step = 0.15;
    if (e.code === "ArrowLeft") {
      e.preventDefault();
      state.rotYaw -= step;
      needsFrozenDraw = true;
    } else if (e.code === "ArrowRight") {
      e.preventDefault();
      state.rotYaw += step;
      needsFrozenDraw = true;
    } else if (e.code === "ArrowUp") {
      e.preventDefault();
      state.rotPitch = clamp(state.rotPitch - step, -1.35, 1.35);
      needsFrozenDraw = true;
    } else if (e.code === "ArrowDown") {
      e.preventDefault();
      state.rotPitch = clamp(state.rotPitch + step, -1.35, 1.35);
      needsFrozenDraw = true;
    } else if (e.code === "Home" || e.code === "KeyR") {
      e.preventDefault();
      state.rotYaw = 0;
      state.rotPitch = 0;
      state.velYaw = 0;
      state.velPitch = 0;
      needsFrozenDraw = true;
    }
  });

  document.addEventListener("keydown", function (e) {
    if (e.code === "Escape" && (state.lockedType || state.hoveredType)) {
      var hadLockedType = Boolean(state.lockedType);
      state.lockedType = null;
      setHoveredType(null);
      satTooltip.hidden = true;
      if (hadLockedType) {
        announceTelemetry(TYPE_ANNOUNCEMENTS.all);
      }
      return;
    }
    if (
      e.code === "Space" &&
      document.activeElement &&
      document.activeElement.tagName !== "BUTTON" &&
      document.activeElement.tagName !== "INPUT" &&
      document.activeElement.tagName !== "LABEL" &&
      document.activeElement.tagName !== "A"
    ) {
      e.preventDefault();
      playPauseBtn.click();
    }
  });

  updateUI();
  requestAnimationFrame(loop);
})();
