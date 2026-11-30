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
      needsFrozenDraw = true;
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
  var satKesslerThresh = new Float32Array(MAX_DOTS);
  var satCosR = new Float32Array(MAX_DOTS);
  var satSinR = new Float32Array(MAX_DOTS);
  var satCosI = new Float32Array(MAX_DOTS);
  var satSinI = new Float32Array(MAX_DOTS);
  var satPerturbCosI = new Float32Array(MAX_DOTS);
  var satPerturbSinI = new Float32Array(MAX_DOTS);

  var debrisData = new Float32Array(MAX_DEBRIS * 5);
  var debCosR = new Float32Array(MAX_DEBRIS);
  var debSinR = new Float32Array(MAX_DEBRIS);
  var debCosI = new Float32Array(MAX_DEBRIS);
  var debSinI = new Float32Array(MAX_DEBRIS);

  // Pre-computed 4-6 fragment offset vectors across 64 patterns to avoid per-frame trig
  var FRAG_PATTERNS = 64;
  var FRAG_DX = new Float32Array(FRAG_PATTERNS * 6);
  var FRAG_DY = new Float32Array(FRAG_PATTERNS * 6);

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

  for (var p = 0; p < FRAG_PATTERNS; p++) {
    var baseAngle = rand() * Math.PI * 2;
    for (var f = 0; f < 6; f++) {
      var angle = baseAngle + f * 1.04719755 + (rand() - 0.5) * 0.45;
      var mag = 0.55 + rand() * 0.55;
      FRAG_DX[p * 6 + f] = Math.cos(angle) * mag;
      FRAG_DY[p * 6 + f] = Math.sin(angle) * mag;
    }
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
    var thresh = rand();
    var perturbInc = incRad + (thresh - 0.5) * 0.35;

    satType[i] = typeCode;
    satKesslerThresh[i] = thresh;
    satData[idx] = incRad;
    satData[idx + 1] = raan;
    satData[idx + 2] = rand() * Math.PI * 2;
    satData[idx + 3] = (0.18 + rand() * 0.14) * (typeCode === 2 ? 1.05 : 1.0);
    satData[idx + 4] = 1.04 + rand() * 0.12;
    satCosR[i] = Math.cos(raan);
    satSinR[i] = Math.sin(raan);
    satCosI[i] = Math.cos(incRad);
    satSinI[i] = Math.sin(incRad);
    satPerturbCosI[i] = Math.cos(perturbInc);
    satPerturbSinI[i] = Math.sin(perturbInc);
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
    kesslerProgress: 0,
    stoppedEarly: false,
  };

  // Performance guard state for Kessler cascade
  var DEFAULT_FRAG_CLUSTERS = 4500;
  var maxFragClusters = DEFAULT_FRAG_CLUSTERS;
  var avgFrameMs = 16.7;
  var slowFrameStreak = 0;
  var needsFrozenDraw = true;

  function resetPerfGuard() {
    maxFragClusters = DEFAULT_FRAG_CLUSTERS;
    avgFrameMs = 16.7;
    slowFrameStreak = 0;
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
  var lastDebrisText = null;
  var lastContextHtml = null;

  function updateUI() {
    var displayYear = Math.round(state.year);
    var sats = interpolateSatellites(state.year);
    var milestone = getClosestMilestone(state.year);
    var satText;
    var debrisText;
    var contextHtml;

    if (state.kesslerActive) {
      var destroyed = Math.round(sats * state.kesslerProgress);
      var remaining = Math.max(0, sats - destroyed);
      satText = remaining === 0 ? "0 (Cascade Complete)" : formatCount(remaining);

      var addedDebris;
      if (state.kesslerProgress >= 0.18) {
        var cascadeFactor = (state.kesslerProgress - 0.18) / 0.82;
        addedDebris = Math.round(destroyed * 5 * (1 + cascadeFactor * 12));
      } else {
        addedDebris = Math.round(destroyed * 5);
      }
      var totalDebris = 231000000 + addedDebris;
      debrisText = totalDebris.toLocaleString("en-US") + "+";

      if (state.kesslerProgress >= 1) {
        if (kesslerEndStats) {
          kesslerEndStats.textContent = "0 active satellites · " + debrisText + " debris objects";
        }
        if (kesslerEndCard) {
          kesslerEndCard.hidden = false;
        }
        contextHtml =
          "<strong>Kessler Syndrome Complete:</strong> Every active satellite has shattered into 4 to 6 hypervelocity fragments, leaving an impassable orbital shell.";
      } else {
        if (kesslerEndCard) {
          kesslerEndCard.hidden = true;
        }
        contextHtml =
          "<strong>Kessler Cascade Active:</strong> Collisions are compounding (4 to 6 fragments per impact), driving exponential debris growth.";
      }
    } else {
      satText = formatCount(sats);
      debrisText = "231,000,000+";
      if (kesslerEndCard) {
        kesslerEndCard.hidden = true;
      }
      contextHtml = milestone.context;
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

    if (contextHtml !== lastContextHtml) {
      lastContextHtml = contextHtml;
      milestoneContext.innerHTML = contextHtml;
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

    if (kesslerBtn && kesslerBtnLabel) {
      kesslerBtn.setAttribute("aria-pressed", state.kesslerActive ? "true" : "false");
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
    needsFrozenDraw = true;
  }

  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  function syncRotationAttrs(effYaw, effPitch) {
    canvas.setAttribute("data-rot-yaw", effYaw.toFixed(2));
    canvas.setAttribute("data-rot-pitch", effPitch.toFixed(2));
  }

  function renderFrame(dt) {
    var cascadeComplete = state.kesslerActive && state.kesslerProgress >= 1;

    if (!cascadeComplete) {
      if (state.playing || !prefersReducedMotion || state.kesslerActive) {
        state.simTime += dt;
        if (!state.isDragging) {
          state.rotYaw += dt * (state.kesslerActive && !state.playing ? 0.08 : 0.22);
        }
      }

      if (state.playing && !state.kesslerActive) {
        state.year += dt * 0.55;
        if (state.year > 2040) {
          state.year = 2040;
          state.playing = false;
        }
        updateUI();
      }

      if (state.kesslerActive && state.kesslerProgress < 1) {
        var speed = 0.12 + state.kesslerProgress * 0.28;
        state.kesslerProgress = Math.min(1, state.kesslerProgress + dt * speed);
        if (state.kesslerProgress >= 1) {
          needsFrozenDraw = true;
        }
        updateUI();
      }
    }

    var motionActive =
      !cascadeComplete ||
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

    var sats = interpolateSatellites(state.year);
    var activeDots = mapSatellitesToVisualCount(sats);
    var isDark = resolveEffectiveTheme() === "dark";

    var surgeFactor = state.year > 2033 ? Math.min(1, (state.year - 2033) / 7) : 0;
    var baseDotSize = 1.45 + surgeFactor * 0.85;

    if (state.showDebris) {
      ctx.fillStyle = isDark ? "rgba(248, 113, 113, 0.72)" : "rgba(185, 28, 28, 0.68)";
      for (var d = 0; d < MAX_DEBRIS; d++) {
        var dIdx = d * 5;
        var phaseD = debrisData[dIdx + 2] + state.simTime * debrisData[dIdx + 3];
        var rD = earthRadius * debrisData[dIdx + 4];

        var cosPD = Math.cos(phaseD);
        var sinPD = Math.sin(phaseD);
        var cosRD = debCosR[d];
        var sinRD = debSinR[d];
        var cosID = debCosI[d];
        var sinID = debSinI[d];

        var yOrbD = sinPD * cosID;
        var zOrbD = sinPD * sinID;

        var xWD = cosPD * cosRD - yOrbD * sinRD;
        var yWD = zOrbD;
        var zWD = cosPD * sinRD + yOrbD * cosRD;

        var x1D = xWD * cosYaw + zWD * sinYaw;
        var z1D = -xWD * sinYaw + zWD * cosYaw;
        var yD = yWD * cosPitch - z1D * sinPitch;
        var zD = yWD * sinPitch + z1D * cosPitch;

        if (zD > -0.15) {
          ctx.fillRect(cx + x1D * rD, cy - yD * rD, 1.3, 1.3);
        }
      }
    }

    var activeHighlight = state.kesslerActive ? null : state.hoveredType || state.lockedType;
    var hoverColors = {
      starlink: isDark ? "#60a5fa" : "#1d4ed8",
      starmind: isDark ? "#fbbf24" : "#b45309",
      others: isDark ? "#34d399" : "#0f766e",
    };

    var debrisFill = isDark ? "#f87171" : "#dc2626";
    var kp = state.kesslerProgress;
    var fragStride = activeDots > maxFragClusters ? Math.ceil(activeDots / maxFragClusters) : 1;

    hitCount = 0;
    var hitStep = activeDots > MAX_HIT ? Math.ceil(activeDots / MAX_HIT) : 1;

    for (var sIdx = 0; sIdx < activeDots; sIdx++) {
      var off = sIdx * 5;
      var phase = satData[off + 2] + state.simTime * satData[off + 3];
      var r = earthRadius * satData[off + 4];

      var thresh = satKesslerThresh[sIdx];
      var isDebrisNow = state.kesslerActive && thresh <= kp;
      var flashAge = state.kesslerActive ? kp - thresh : -1;
      var isFlashing = isDebrisNow && flashAge < 0.06;

      var cosI;
      var sinI;
      if (isDebrisNow) {
        phase += state.simTime * 0.22 * (thresh - 0.5);
        cosI = satPerturbCosI[sIdx];
        sinI = satPerturbSinI[sIdx];
      } else {
        cosI = satCosI[sIdx];
        sinI = satSinI[sIdx];
      }

      var cosP = Math.cos(phase);
      var sinP = Math.sin(phase);
      var cosR = satCosR[sIdx];
      var sinR = satSinR[sIdx];

      var yOrb = sinP * cosI;
      var zOrb = sinP * sinI;

      var xW = cosP * cosR - yOrb * sinR;
      var yW = zOrb;
      var zW = cosP * sinR + yOrb * cosR;

      // Apply user ball rotation (yaw around Y, then pitch around X)
      var x1 = xW * cosYaw + zW * sinYaw;
      var z1 = -xW * sinYaw + zW * cosYaw;
      var y = yW * cosPitch - z1 * sinPitch;
      var z = yW * sinPitch + z1 * cosPitch;
      var x = x1;

      var radialDistSq = x * x + y * y;
      var satRNorm = satData[off + 4];
      if (z < 0 && radialDistSq * satRNorm * satRNorm < 0.98) {
        continue;
      }

      var px = cx + x * r;
      var py = cy - y * r;

      if (isDebrisNow) {
        if (isFlashing) {
          ctx.globalAlpha = 1;
          ctx.fillStyle = "#fb923c";
          ctx.fillRect(px - 1, py - 1, 3.2, 3.2);
        } else if (sIdx % fragStride === 0) {
          ctx.globalAlpha = 0.88;
          ctx.fillStyle = debrisFill;
          var spread = 2.4 + Math.min(9, flashAge * 15);
          var fragCount = 4 + (sIdx % 3);
          var patOff = (sIdx & 63) * 6;
          for (var f = 0; f < fragCount; f++) {
            var fSize = f === 0 ? 1.3 : 1.05;
            ctx.fillRect(
              px + FRAG_DX[patOff + f] * spread,
              py + FRAG_DY[patOff + f] * spread,
              fSize,
              fSize
            );
          }
        } else {
          ctx.globalAlpha = 0.82;
          ctx.fillStyle = debrisFill;
          ctx.fillRect(px, py, 1.25, 1.25);
        }
        continue;
      }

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
    var frameMs = ts - lastTs;
    var dt = Math.min(0.05, Math.max(0, frameMs / 1000));
    lastTs = ts;

    if (state.kesslerActive && state.kesslerProgress < 1 && frameMs > 0 && frameMs < 200) {
      avgFrameMs = avgFrameMs * 0.8 + frameMs * 0.2;
      if (frameMs > 38) {
        slowFrameStreak++;
      } else if (slowFrameStreak > 0) {
        slowFrameStreak--;
      }
      if (avgFrameMs > 24) {
        maxFragClusters = Math.max(800, Math.round(maxFragClusters * 0.8));
      }
      if (slowFrameStreak >= 5 || avgFrameMs > 40) {
        state.kesslerProgress = 1;
        state.stoppedEarly = true;
        needsFrozenDraw = true;
        updateUI();
      }
    }

    renderFrame(dt);
    requestAnimationFrame(loop);
  }

  playPauseBtn.addEventListener("click", function () {
    if (!state.playing && state.year >= 2040) {
      state.year = 2018;
    }
    state.playing = !state.playing;
    needsFrozenDraw = true;
    updateUI();
  });

  yearSlider.addEventListener("input", function () {
    state.year = parseFloat(yearSlider.value);
    state.playing = false;
    if (state.kesslerActive && state.kesslerProgress >= 1) {
      state.kesslerActive = false;
      state.kesslerProgress = 0;
      state.stoppedEarly = false;
      resetPerfGuard();
    }
    needsFrozenDraw = true;
    updateUI();
  });

  for (var b = 0; b < milestoneBtns.length; b++) {
    milestoneBtns[b].addEventListener("click", function () {
      state.year = Number(this.getAttribute("data-year"));
      state.playing = false;
      if (state.kesslerActive && state.kesslerProgress >= 1) {
        state.kesslerActive = false;
        state.kesslerProgress = 0;
        state.stoppedEarly = false;
        resetPerfGuard();
      }
      needsFrozenDraw = true;
      updateUI();
    });
  }

  debrisSwitch.addEventListener("click", function () {
    state.showDebris = !state.showDebris;
    debrisSwitch.setAttribute("aria-checked", state.showDebris ? "true" : "false");
    debrisMetricWrap.hidden = !state.showDebris;
    debrisLegendItem.hidden = !state.showDebris;
    needsFrozenDraw = true;
  });

  function startKesslerCascade() {
    state.kesslerActive = true;
    state.kesslerProgress = 0.01;
    state.stoppedEarly = false;
    state.showDebris = true;
    debrisSwitch.setAttribute("aria-checked", "true");
    debrisMetricWrap.hidden = false;
    debrisLegendItem.hidden = false;
    state.lockedType = null;
    setHoveredType(null);
    satTooltip.hidden = true;
    resetPerfGuard();
    updateUI();
  }

  function resetKesslerCascade() {
    state.kesslerActive = false;
    state.kesslerProgress = 0;
    state.stoppedEarly = false;
    resetPerfGuard();
    updateUI();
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
        if (!state.kesslerActive) setHoveredType(t);
      });
      btn.addEventListener("mouseleave", function () {
        setHoveredType(null);
      });
      btn.addEventListener("focus", function () {
        if (!state.kesslerActive) setHoveredType(t);
      });
      btn.addEventListener("blur", function () {
        setHoveredType(null);
      });
      btn.addEventListener("click", function () {
        if (state.kesslerActive) return;
        state.lockedType = state.lockedType === t ? null : t;
        syncLegendUI();
        needsFrozenDraw = true;
      });
    })(legendTypeBtns[l]);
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
