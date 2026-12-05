(function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // Orbit Animator: a Tableau Data App for "The Dance of the Cosmos".
  // Reads each planet's orbital distance, size and period live from the
  // Planets (PlanetData) datasource, then animates the line drawn between any
  // two planets as they orbit, tracing the classic planetary rosettes.
  // ---------------------------------------------------------------------------

  var BOUND_DATASOURCE_ID = "federated.06easyj0amcpo21byu8lv1wydkyb";

  // Lap colours from the original workbook (Lap 1 -> Lap 8 colour encoding).
  // Original ramp, with the plum end lifted to a brighter rose so late laps stay
  // visible against the purple nebula.
  var LAP_RAMP = ['#fac62c', '#fca50a', '#f8850f', '#ed6925', '#e2533f', '#d6455a', '#cf4775', '#c94b8c'];
  var LINE_ALPHA = 0.6;
  // Line colour follows distance from the Sun (centre -> outer orbit).
  // Each palette also sets the panel's accent colours.
  var PALETTES = [
    { name: 'Solar Fire', stops: [[0, '#fff1a8'], [0.25, '#fac62c'], [0.5, '#f8850f'], [0.7, '#e2533f'], [0.88, '#b52a2a'], [1, '#7a1a22']],
      accent: '#b0302a', deep: '#7a1a22', hi: '#e2533f' },
    { name: 'Twilight',   stops: [[0, '#fac62c'], [0.3, '#f8a23a'], [0.5, '#ec6f5a'], [0.7, '#b35a9e'], [0.86, '#7b5cc8'], [1, '#5a4fcf']],
      accent: '#7d4fb5', deep: '#4f3a9c', hi: '#c25a8f' },
    { name: 'Sun & Sea',  stops: [[0, '#fac62c'], [0.3, '#d8d65a'], [0.5, '#86cf8a'], [0.68, '#3fb7a6'], [0.85, '#2b8fc0'], [1, '#2f6ad0']],
      accent: '#1f7fa8', deep: '#1d4f8f', hi: '#2fae9f' },
    { name: 'Starlight',  stops: [[0, '#fac62c'], [0.25, '#fde49a'], [0.45, '#f4f1e6'], [0.65, '#bcd8ff'], [0.85, '#7fb0ff'], [1, '#5a86f0']],
      accent: '#3f6fd0', deep: '#2a4aa0', hi: '#6f9cf0' },
    { name: 'Amber',      stops: [[0, '#fff0a0'], [0.25, '#fac62c'], [0.48, '#e8a032'], [0.68, '#c7772a'], [0.86, '#9a5222'], [1, '#6e3a1c']],
      accent: '#a8601f', deep: '#6e3a1c', hi: '#d98f2a' },
    { name: 'Aurora',     stops: [[0, '#fac62c'], [0.28, '#d9e04a'], [0.48, '#9ad85a'], [0.66, '#4cc38a'], [0.84, '#25a58a'], [1, '#1e7f78']],
      accent: '#1c8a72', deep: '#16615a', hi: '#3fb886' }
  ];  // original mark transparency 155/255

  var PLANET_META = {
    1: { name: 'Mercury', color: '#b9b2a8' },
    2: { name: 'Venus',   color: '#f2c879' },
    3: { name: 'Earth',   color: '#5fa8ff' },
    4: { name: 'Mars',    color: '#ff7a59' },
    5: { name: 'Jupiter', color: '#e3b98a' },
    6: { name: 'Saturn',  color: '#e8d29a' },
    7: { name: 'Uranus',  color: '#8fe3e8' },
    8: { name: 'Neptune', color: '#4f74f2' }
  };

  var FALLBACK = [
    { id: 1, distance: 36000000,   size: 3031,  period: 87.96 },
    { id: 2, distance: 67200000,   size: 7521,  period: 224.68 },
    { id: 3, distance: 93000000,   size: 7926,  period: 365.26 },
    { id: 4, distance: 141600000,  size: 4222,  period: 686.98 },
    { id: 5, distance: 483600000,  size: 88729, period: 4332.71412 },
    { id: 6, distance: 886700000,  size: 74600, period: 10759.09856 },
    { id: 7, distance: 1784000000, size: 32600, period: 30707.4082 },
    { id: 8, distance: 2794400000, size: 30200, period: 60198.5006 }
  ];

  // The original dashboard's seven scenarios: 125 stops per outer-planet orbit,
  // laps = Max / Stops. Refreshed from the Scenarios table at start-up when possible.
  var STOPS = 125;
  var PRESETS = {
    '2-3': { laps: 8, density: STOPS },
    '5-6': { laps: 8, density: STOPS },
    '3-4': { laps: 8, density: STOPS },
    '6-7': { laps: 7, density: STOPS },
    '2-4': { laps: 7, density: STOPS },
    '1-3': { laps: 6, density: STOPS },
    '3-5': { laps: 7, density: STOPS }
  };

  var PATTERN_SCALE = 0.83;

  var PLAY_ICONS = {
    play: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M8 5.5v13l10.5-6.5z" fill="#fff"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="20" height="20"><rect x="6.5" y="5.5" width="4" height="13" rx="1" fill="#fff"/><rect x="13.5" y="5.5" width="4" height="13" rx="1" fill="#fff"/></svg>',
    replay: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
            '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>'
  };
  var DENSITY_MIN = 10, DENSITY_MAX = 400;

  var root = document.getElementById('app');
  var planets = [];
  var state = {
    a: 3, b: 2,
    laps: 8,
    density: 125,
    speed: 5,          // 1..10; 5 = one line per frame
    acc: 0,
    trueScale: false,
    palette: 0,        // index into PALETTES
    playing: false,    // waits for the play button
    drawn: 0
  };

  var els = {};
  var bgCanvas, bgCtx, starCanvas, starCtx, view, viewCtx, trail, trailCtx;
  var dpr = 1, W = 0, H = 0, SW = 0, SH = 0, stageX = 0, stageY = 0, dimRect = null;
  var stars = [], shooting = null, nextShootAt = 0;

  // ---------------------------------------------------------------- data ----
  function extractData(result) {
    return result && Array.isArray(result.data) ? result.data : [];
  }

  function getDataSources() {
    var wb = tableau.extensions.workbook;
    if (wb && typeof wb.getAllDataSourcesAsync === 'function') return wb.getAllDataSourcesAsync();
    var wc = tableau.extensions.worksheetContent;
    if (wc && wc.worksheet && typeof wc.worksheet.getDataSourcesAsync === 'function') {
      return wc.worksheet.getDataSourcesAsync();
    }
    return Promise.resolve([]);
  }

  function findDataSource(list) {
    var found = null;
    (list || []).forEach(function (ds) { if (ds && ds.id === BOUND_DATASOURCE_ID) found = ds; });
    if (!found && list && list.length) found = list[0];
    return found;
  }

  function pick(row, alias, name) {
    if (row[alias] !== undefined) return row[alias];
    var keys = Object.keys(row);
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].toLowerCase().indexOf(name.toLowerCase()) !== -1) return row[keys[i]];
    }
    return undefined;
  }

  function loadScenarios(ds) {
    return ds.queryAsync({
      fields: [
        { fieldCaption: 'Scenario ID', fieldAlias: 'sid' },
        { fieldCaption: 'Planet ID', fieldAlias: 'pid' },
        { fieldCaption: 'Max', function: 'MIN', fieldAlias: 'mx' }
      ]
    }).then(function (res) {
      var byScenario = {};
      extractData(res).forEach(function (r) {
        var sid = pick(r, 'sid', 'Scenario ID');
        if (sid === null || sid === undefined) return;
        var s = byScenario[sid] || (byScenario[sid] = { ids: [], max: 0 });
        s.ids.push(Number(pick(r, 'pid', 'Planet ID')));
        s.max = Math.max(s.max, Number(pick(r, 'mx', 'Max')) || 0);
      });
      Object.keys(byScenario).forEach(function (k) {
        var s = byScenario[k];
        if (s.ids.length !== 2 || !s.max) return;
        s.ids.sort(function (x, y) { return x - y; });
        PRESETS[s.ids.join('-')] = { laps: Math.max(1, Math.round(s.max / STOPS)), density: STOPS };
      });
    }).catch(function () { /* keep built-in presets */ });
  }

  function loadPlanets() {
    return getDataSources().then(function (list) {
      var ds = findDataSource(list);
      if (!ds || typeof ds.queryAsync !== 'function') throw new Error('live query API not available');
      return ds.queryAsync({
        fields: [
          { fieldCaption: 'Planet ID', fieldAlias: 'pid' },
          { fieldCaption: 'Distance', function: 'MIN', fieldAlias: 'dist' },
          { fieldCaption: 'Size', function: 'MIN', fieldAlias: 'size' },
          { fieldCaption: 'Rotation', function: 'MIN', fieldAlias: 'period' }
        ]
      }).then(function (res) {
        var rows = extractData(res), out = [];
        rows.forEach(function (r) {
          var id = Number(pick(r, 'pid', 'Planet ID'));
          var p = {
            id: id,
            distance: Number(pick(r, 'dist', 'Distance')),
            size: Number(pick(r, 'size', 'Size')),
            period: Number(pick(r, 'period', 'Rotation'))
          };
          if (PLANET_META[id] && p.distance > 0 && p.period > 0) out.push(p);
        });
        if (out.length < 2) throw new Error('query returned ' + rows.length + ' rows');
        return loadScenarios(ds).then(function () { return { planets: out, live: true }; });
      });
    }).catch(function (err) {
      return { planets: FALLBACK.slice(), live: false, error: (err && (err.message || err.errorCode)) || String(err) };
    });
  }

  function planet(id) {
    for (var i = 0; i < planets.length; i++) if (planets[i].id === id) return planets[i];
    return null;
  }

  // ------------------------------------------------------ planet artwork ----
  // Planets are soft, glowing orbs: a colour gradient lit from the light
  // direction, a darker semi-transparent far side that melts into space,
  // and a faint halo in the planet's own colour.
  function rgbOf(hex) {
    var n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function tint(c, t) { // t > 0 lightens toward white, t < 0 darkens toward deep space
    var tgt = t > 0 ? [255, 255, 255] : [6, 4, 16], k = Math.abs(t);
    return [0, 1, 2].map(function (i) { return Math.round(c[i] + (tgt[i] - c[i]) * k); });
  }
  function rgbaStr(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  // light: direction from the planet toward the light (radians).
  // night: how dark/transparent the far side gets (0..1).
  function drawPlanet(ctx, id, x, y, r, light, night, haloMax) {
    if (light === undefined) light = -2.4;
    if (night === undefined) night = 0.6;
    var c = rgbOf(PLANET_META[id].color);
    var lx = Math.cos(light), ly = Math.sin(light);

    // soft halo (haloMax keeps it inside small icon canvases)
    var hr = Math.min(r * 2.6, haloMax || Infinity);
    var halo = ctx.createRadialGradient(x, y, r * 0.5, x, y, hr);
    halo.addColorStop(0, rgbaStr(c, 0.28));
    halo.addColorStop(0.45, rgbaStr(c, 0.08));
    halo.addColorStop(1, rgbaStr(c, 0));
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(x, y, hr, 0, Math.PI * 2); ctx.fill();

    // body: bright on the lit side, deeper and slightly see-through on the far side
    var fx = x + lx * r * 0.4, fy = y + ly * r * 0.4;
    var body = ctx.createRadialGradient(fx, fy, 0, x - lx * r * 0.1, y - ly * r * 0.1, r * 1.05);
    body.addColorStop(0, rgbaStr(tint(c, 0.55), 0.97));
    body.addColorStop(0.35, rgbaStr(c, 0.94));
    body.addColorStop(0.8, rgbaStr(tint(c, -0.45 * night), 0.88 - 0.2 * night));
    body.addColorStop(1, rgbaStr(tint(c, -0.7 * night), 0.55 - 0.25 * night));
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  // Render a planet into a small canvas element (for tiles and the readout).
  function planetIcon(id, cssSize, radius) {
    var c = document.createElement('canvas');
    var ratio = window.devicePixelRatio || 1;
    c.width = cssSize * ratio; c.height = cssSize * ratio;
    c.style.width = cssSize + 'px'; c.style.height = cssSize + 'px';
    c.className = 'planet-icon';
    var x = c.getContext('2d');
    x.scale(ratio, ratio);
    drawPlanet(x, id, cssSize / 2, cssSize / 2, radius, -2.4, 0.35, cssSize / 2);
    return c;
  }

  // ------------------------------------------------------------------ UI ----
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function section(title) {
    var s = el('div', 'section');
    var t = el('div', 'section-title');
    t.appendChild(el('span', null, title));
    s.appendChild(t);
    return s;
  }

  function planetChips(which) {
    var row = el('div', 'chips');
    row._chips = {};
    row._pill = el('span', 'seg-pill');   // sliding selection indicator
    row.appendChild(row._pill);
    planets.slice().sort(function (x, y) { return x.distance - y.distance; }).forEach(function (p) {
      var c = el('button', 'chip');
      c.type = 'button';
      c.title = PLANET_META[p.id].name;
      c.appendChild(planetIcon(p.id, 20, 6));
      c.appendChild(el('span', 'chip-name', PLANET_META[p.id].name));
      c.addEventListener('click', function () {
        var other = which === 'a' ? state.b : state.a;
        if (p.id === other) return;
        state[which] = p.id;
        syncChips(); applyPreset(); restart(); updateSpeedLabel();
      });
      row._chips[p.id] = c;
      row.appendChild(c);
    });
    return row;
  }

  function syncChips() {
    [['a', els.chipsA, state.b], ['b', els.chipsB, state.a]].forEach(function (t) {
      var sel = state[t[0]], blocked = t[2];
      Object.keys(t[1]._chips).forEach(function (id) {
        var c = t[1]._chips[id], n = Number(id);
        c.classList.toggle('on', n === sel);
        c.classList.toggle('blocked', n === blocked);
      });
      placePill(t[1], t[1]._chips[sel]);
    });
  }

  // Move a bar's selection pill under its selected segment.
  function placePill(row, seg) {
    if (!row || !seg || !row._pill) return;
    if (!seg.offsetWidth) { requestAnimationFrame(function () { placePill(row, seg); }); return; }
    row._pill.style.left = seg.offsetLeft + 'px';
    row._pill.style.width = seg.offsetWidth + 'px';
    row._pill.classList.add('ready');
  }

  function slider(label, min, max, step, value, fmt, onInput) {
    var wrap = el('label', 'ctl');
    var top = el('span', 'ctl-label');
    top.appendChild(el('span', null, label));
    var val = el('span', 'ctl-val', fmt(value));   // value sits at the end of the slider
    var track = el('span', 'ctl-track');
    var input = el('input');
    input.type = 'range'; input.min = min; input.max = max; input.step = step; input.value = value;
    function paint() {
      input.style.setProperty('--pct', ((Number(input.value) - min) / (max - min) * 100) + '%');
    }
    input.addEventListener('input', function () {
      var v = Number(input.value);
      val.textContent = fmt(v);
      paint();
      onInput(v);
    });
    paint();
    track.appendChild(input); track.appendChild(val);
    wrap.appendChild(top); wrap.appendChild(track);
    wrap._set = function (v) { input.value = v; val.textContent = fmt(v); paint(); };
    wrap._setMax = function (m) { max = m; input.max = m; paint(); };
    return wrap;
  }

  function toggle(label, value, onChange) {
    var wrap = el('label', 'mini-switch');
    wrap.appendChild(el('span', null, label));
    var input = el('input');
    input.type = 'checkbox'; input.checked = value;
    input.addEventListener('change', function () { onChange(input.checked); });
    wrap.appendChild(input);
    wrap.appendChild(el('span', 'switch'));
    return wrap;
  }

  function buildUI(info) {
    root.textContent = '';
    var shell = el('div', 'shell');
    // Header (title + description) and controls are separate blocks so the
    // layout can put the orbit stage between them on phones.
    var header = el('header', 'panel panel-head');
    var panel = el('aside', 'panel panel-ctrl');

    // Title: an ornamental "THE DANCE OF THE" line over a full-width "COSMOS".
    var head = el('div', 'title');
    var kicker = el('div', 'title-kicker');
    kicker.appendChild(el('span', 'kick-rule'));
    kicker.appendChild(el('span', 'kick-text', 'The Dance of the'));
    kicker.appendChild(el('span', 'kick-rule'));
    head.appendChild(kicker);
    els.titleBig = el('div', 'title-big', 'Cosmos');
    head.appendChild(els.titleBig);
    header.appendChild(head);
    els.title = head;

    header.appendChild(el('p', 'intro',
      'Every few days, draw a line between two planets. Because each one circles the Sun at its own ' +
      'pace, the lines never land in quite the same place — and over many orbits their shifting ' +
      'relative positions weave intricate, flower-like patterns. Earth and Venus, for example, ' +
      'trace a five-petaled rose every eight years.'));
    header.appendChild(el('p', 'intro-cta', 'Pick any two planets below and watch the pattern unfold.'));

    var s1 = section('Planet 1');
    var swap = el('button', 'swap', '⇅ Swap');
    swap.type = 'button';
    swap.addEventListener('click', function () {
      var t = state.a; state.a = state.b; state.b = t;
      syncChips(); restart(); updateSpeedLabel();
    });
    s1.firstChild.appendChild(swap);
    els.chipsA = planetChips('a');
    s1.appendChild(els.chipsA);
    panel.appendChild(s1);

    var s2 = section('Planet 2');
    els.chipsB = planetChips('b');
    s2.appendChild(els.chipsB);
    panel.appendChild(s2);

    // Pattern: play button + three sliders in one row, True scale in the header.
    var s3 = section('Pattern');
    s3.firstChild.appendChild(toggle('True scale', state.trueScale, function (v) { state.trueScale = v; restart(); }));
    var row = el('div', 'pattern-row');
    els.play = el('button', 'play');
    els.play.type = 'button';
    els.play.addEventListener('click', function () {
      if (state.playing) { state.playing = false; }
      else {
        if (state.drawn >= totalLines()) restart();
        state.playing = true;
      }
      syncPlay();
    });
    row.appendChild(els.play);
    els.speed = slider('Speed', 1, 10, 1, state.speed, String, function (v) { state.speed = v; updateSpeedLabel(); });
    els.speedNote = el('span', 'ctl-note');
    els.speed.appendChild(els.speedNote);
    els.laps = slider('Orbits', 1, 20, 1, state.laps, String, function (v) { state.laps = v; restart(); });
    els.density = slider('Lines per Orbit', DENSITY_MIN, DENSITY_MAX, 1, state.density, String,
      function (v) { state.density = v; restart(); updateSpeedLabel(); });
    row.appendChild(els.speed); row.appendChild(els.laps); row.appendChild(els.density);
    s3.appendChild(row);
    panel.appendChild(s3);

    // Colours: a row of gradient swatches beside the section label.
    var s4 = section('Colors');
    var sw = el('div', 'swatches');
    els.swatches = [];
    PALETTES.forEach(function (p, i) {
      var b = el('button', 'swatch');
      b.type = 'button';
      b.title = p.name;
      b.setAttribute('aria-label', p.name);
      b.style.backgroundImage = gradientCss(p.stops);
      b.addEventListener('click', function () { setPalette(i, true); });
      els.swatches.push(b);
      sw.appendChild(b);
    });
    els.paletteName = el('span', 'palette-name');
    s4.firstChild.appendChild(els.paletteName);
    s4.firstChild.appendChild(sw);
    s4.classList.add('section-inline');
    panel.appendChild(s4);

    // Readout card.
    var card = el('div', 'readout');
    els.pairTitle = el('div', 'pair-title');
    card.appendChild(els.pairTitle);
    els.pairNote = el('p', 'pair-note');
    card.appendChild(els.pairNote);
    var counters = el('div', 'counters');
    els.compare = el('div', 'compare');
    counters.appendChild(els.compare);
    var elapsed = el('div', 'elapsed');
    elapsed.appendChild(el('div', 'counter-label', 'Time elapsed'));
    els.elapsedYears = el('div', 'elapsed-big');
    elapsed.appendChild(els.elapsedYears);
    elapsed.appendChild(el('div', 'counter-unit', 'Earth years'));
    els.elapsedDays = el('div', 'elapsed-days');
    elapsed.appendChild(els.elapsedDays);
    counters.appendChild(elapsed);
    card.appendChild(counters);
    panel.appendChild(card);


    // Space stage.
    var stage = el('div', 'stage');
    // The starfield covers the whole app; the stage only holds the pattern.
    var sky = el('div', 'sky');
    bgCanvas = el('canvas'); starCanvas = el('canvas'); view = el('canvas');
    sky.appendChild(bgCanvas); sky.appendChild(starCanvas);
    stage.appendChild(view);
    els.sky = sky;
    bgCtx = bgCanvas.getContext('2d');
    starCtx = starCanvas.getContext('2d');
    viewCtx = view.getContext('2d');
    trail = document.createElement('canvas');
    trailCtx = trail.getContext('2d');

    shell.appendChild(sky);
    shell.appendChild(header);
    shell.appendChild(stage);
    shell.appendChild(panel);
    root.appendChild(shell);
    els.stage = stage;
    els.panel = panel;

    syncChips();
    if (window.ResizeObserver) {
      new ResizeObserver(resize).observe(stage);
      new ResizeObserver(resize).observe(shell);
      var ro = new ResizeObserver(function () { fitTitle(); syncChips(); });
      ro.observe(header); ro.observe(panel);
    } else {
      window.addEventListener('resize', function () { resize(); fitTitle(); });
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTitle);
    fitTitle();
  }

  function gradientCss(stops) {
    return 'linear-gradient(90deg,' + stops.map(function (s) { return s[1] + ' ' + (s[0] * 100) + '%'; }).join(',') + ')';
  }

  // Switch palette: recolour the lines and the panel accents; optionally save
  // the choice with the workbook.
  function setPalette(i, save) {
    state.palette = Math.max(0, Math.min(PALETTES.length - 1, i));
    var p = PALETTES[state.palette], rs = document.documentElement.style;
    rs.setProperty('--plum', p.accent);
    rs.setProperty('--plum-deep', p.deep);
    rs.setProperty('--title-hi', p.hi);
    var sky = p.stops.filter(function (s) { return s[0] >= 0.15 && s[0] <= 0.8; });
    rs.setProperty('--title-sky', gradientCss(sky.map(function (s, k) { return [k / (sky.length - 1), s[1]]; })));
    rs.setProperty('--sky-accent', sky[0][1]);
    rs.setProperty('--accent-rgb', hexToRgb(p.accent).join(', '));
    rs.setProperty('--ramp', gradientCss(p.stops.filter(function (s) { return s[0] >= 0.2; })
      .map(function (s, k, arr) { return [k / (arr.length - 1), s[1]]; })));
    if (els.swatches) els.swatches.forEach(function (b, k) { b.classList.toggle('on', k === state.palette); });
    if (els.paletteName) els.paletteName.textContent = p.name;
    if (trailCtx && W) redrawTrail();
    lastKey = '';
    if (save) {
      try {
        tableau.extensions.settings.set('palette', String(state.palette));
        tableau.extensions.settings.saveAsync().catch(function () {});
      } catch (e) { /* settings unavailable: choice lasts for this session */ }
    }
  }

  // Scale "COSMOS" to the full width of the panel; the kicker line follows.
  function fitTitle() {
    var big = els.titleBig, head = els.title;
    if (!big || !head) return;
    var avail = head.clientWidth;
    if (!avail) return;
    big.style.fontSize = '100px';
    var w = big.scrollWidth;
    if (!w) return;
    var size = Math.max(36, Math.min(150, 100 * avail / w * 0.995));
    big.style.fontSize = size.toFixed(1) + 'px';
    head.style.setProperty('--kick', (size * 0.19).toFixed(1) + 'px');
  }

  function syncPlay() {
    var done = !state.playing && state.drawn >= totalLines();
    els.play.title = state.playing ? 'Pause' : (done ? 'Play again' : 'Play');
    els.play.classList.toggle('is-playing', state.playing);
    els.play.classList.toggle('is-done', done);
    var icon = state.playing ? 'pause' : (done ? 'replay' : 'play');
    if (els.play._icon !== icon) {
      els.play._icon = icon;
      els.play.innerHTML = PLAY_ICONS[icon];  // static markup, no data
    }
  }

  // Period ratio of the current pair (outer / inner).
  function periodRatio() {
    var A = planet(state.a), B = planet(state.b);
    return Math.max(A.period, B.period) / Math.min(A.period, B.period);
  }

  // Lines-per-lap ceiling: fixed at 400 for every pair (denser looks filled in).
  function densityMax() { return DENSITY_MAX; }


  function applyPreset() {
    var key = [Math.min(state.a, state.b), Math.max(state.a, state.b)].join('-');
    var R = periodRatio(), dMax = densityMax();
    var p = PRESETS[key];
    if (!p) {
      // Sensible defaults by how lopsided the pair is: ~10 lines per inner orbit
      // (up to the 400 cap), and fewer outer laps as the outer planet gets slower.
      p = {
        laps: R < 15 ? 8 : R < 60 ? 3 : 1,
        density: Math.max(125, Math.min(dMax, Math.round(R * 10 / 5) * 5))
      };
    }
    state.laps = p.laps; state.density = Math.min(dMax, p.density);
    els.density._setMax(dMax);
    els.laps._set(state.laps); els.density._set(state.density);
  }


  // --------------------------------------------------------------- colour ----
  function hexToRgb(h) {
    var n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  var RAMP_RGB = LAP_RAMP.map(hexToRgb);

  function lapRgb(L, N) {
    var t = N > 1 ? L / (N - 1) : 0;
    var x = t * (RAMP_RGB.length - 1), i = Math.floor(x), f = x - i;
    var a = RAMP_RGB[i], b = RAMP_RGB[Math.min(i + 1, RAMP_RGB.length - 1)];
    return [0, 1, 2].map(function (k) { return Math.round(a[k] + (b[k] - a[k]) * f); });
  }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  // ------------------------------------------------------------- geometry ----
  function pairInfo() {
    var A = planet(state.a), B = planet(state.b);
    var outer = A.period >= B.period ? A : B;
    var inner = outer === A ? B : A;
    return { A: A, B: B, outer: outer, inner: inner };
  }

  function totalLines() { return state.laps * state.density; }

  function radiusFor(p, maxR, pi) {
    var hi = Math.max(pi.A.distance, pi.B.distance);
    if (state.trueScale) return maxR * p.distance / hi;
    var lo = Math.min(pi.A.distance, pi.B.distance), minFrac = 0.25;
    var r = p.distance / hi, rLo = lo / hi;
    if (rLo >= minFrac) return maxR * r;
    return maxR * (minFrac + (r - rLo) * (1 - minFrac) / ((1 - rLo) || 1));
  }

  function position(p, day, maxR, pi) {
    var r = radiusFor(p, maxR, pi);
    var ang = 2 * Math.PI * day / p.period - Math.PI / 2;
    return { x: W / 2 + r * Math.cos(ang), y: H / 2 + r * Math.sin(ang), r: r };
  }

  function maxRadius() { return (Math.min(W, H) / 2) * PATTERN_SCALE; }

  // ---------------------------------------------------------------- space ----
  function buildSpace() {
    bgCtx.clearRect(0, 0, SW, SH);
    var cx = stageX + W / 2, cy = stageY + H / 2;
    var base = bgCtx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(SW, SH) * 0.8);
    base.addColorStop(0, '#0d0a1c'); base.addColorStop(1, '#03030a');
    bgCtx.fillStyle = base; bgCtx.fillRect(0, 0, SW, SH);
    [
      [0.18, 0.22, 0.45, 'rgba(147,38,103,0.20)'],
      [0.85, 0.78, 0.50, 'rgba(174,48,92,0.14)'],
      [0.78, 0.15, 0.35, 'rgba(60,70,160,0.14)'],
      [0.12, 0.85, 0.35, 'rgba(250,198,44,0.06)']
    ].forEach(function (n) {
      var g = bgCtx.createRadialGradient(SW * n[0], SH * n[1], 0, SW * n[0], SH * n[1], Math.max(SW, SH) * n[2]);
      g.addColorStop(0, n[3]); g.addColorStop(1, 'rgba(0,0,0,0)');
      bgCtx.fillStyle = g; bgCtx.fillRect(0, 0, SW, SH);
    });

    stars = [];
    var count = Math.round(SW * SH / 1400);
    for (var i = 0; i < count; i++) {
      var bright = Math.random() < 0.06, tint = Math.random();
      stars.push({
        x: Math.random() * SW, y: Math.random() * SH,
        r: bright ? 0.9 + Math.random() * 0.9 : 0.25 + Math.random() * 0.75,
        a: bright ? 0.7 + Math.random() * 0.3 : 0.25 + Math.random() * 0.55,
        tw: 0.4 + Math.random() * 2.2, ph: Math.random() * Math.PI * 2,
        depth: Math.random() < 0.5 ? 0.25 : 0.6,
        c: tint < 0.12 ? '255,214,170' : tint < 0.24 ? '190,210,255' : '255,255,255',
        bright: bright
      });
      // keep the sky behind the title and intro text calmer, for readability
      var st = stars[stars.length - 1];
      if (dimRect) {
        // distance outside the text block (0 inside); fade the dimming out over 90px
        var dx = Math.max(dimRect.left - st.x, 0, st.x - dimRect.right);
        var dy = Math.max(dimRect.top - st.y, 0, st.y - dimRect.bottom);
        var k = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / 90);
        if (k > 0) {
          st.a *= 1 - 0.55 * k;
          if (k > 0.5) { st.bright = false; st.r = Math.min(st.r, 0.8); }
        }
      }
    }
  }

  function drawStars(t) {
    starCtx.clearRect(0, 0, SW, SH);
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var a = s.a * (1 - s.depth + s.depth * (0.5 + 0.5 * Math.sin(t * s.tw + s.ph)));
      starCtx.fillStyle = 'rgba(' + s.c + ',' + a.toFixed(3) + ')';
      starCtx.beginPath(); starCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2); starCtx.fill();
      if (s.bright && a > 0.75) {
        starCtx.strokeStyle = 'rgba(' + s.c + ',' + ((a - 0.75) * 1.6).toFixed(3) + ')';
        starCtx.lineWidth = 0.6;
        starCtx.beginPath();
        starCtx.moveTo(s.x - s.r * 4, s.y); starCtx.lineTo(s.x + s.r * 4, s.y);
        starCtx.moveTo(s.x, s.y - s.r * 4); starCtx.lineTo(s.x, s.y + s.r * 4);
        starCtx.stroke();
      }
    }
    if (!shooting && t > nextShootAt) {
      var fromLeft = Math.random() < 0.5;
      shooting = {
        x: stageX + (fromLeft ? Math.random() * W * 0.4 : W * (0.6 + Math.random() * 0.4)),
        y: stageY + Math.random() * H * 0.4,
        vx: (fromLeft ? 1 : -1) * (260 + Math.random() * 200),
        vy: 120 + Math.random() * 120,
        start: t, life: 0.9
      };
    }
    if (shooting) {
      var age = t - shooting.start;
      if (age > shooting.life) { shooting = null; nextShootAt = t + 5 + Math.random() * 9; }
      else {
        var x = shooting.x + shooting.vx * age, y = shooting.y + shooting.vy * age;
        var fade = Math.sin(Math.PI * age / shooting.life);
        var g = starCtx.createLinearGradient(x, y, x - shooting.vx * 0.18, y - shooting.vy * 0.18);
        g.addColorStop(0, 'rgba(255,255,255,' + (0.9 * fade).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        starCtx.strokeStyle = g; starCtx.lineWidth = 1.3;
        starCtx.beginPath(); starCtx.moveTo(x, y);
        starCtx.lineTo(x - shooting.vx * 0.18, y - shooting.vy * 0.18); starCtx.stroke();
      }
    }
  }

  // -------------------------------------------------------------- drawing ----
  function resize() {
    var rect = els.stage.getBoundingClientRect();
    dpr = window.devicePixelRatio || 1;
    W = Math.max(50, rect.width); H = Math.max(50, rect.height);
    var srect = els.sky.getBoundingClientRect();
    SW = Math.max(50, srect.width); SH = Math.max(50, srect.height);
    stageX = rect.left - srect.left; stageY = rect.top - srect.top;
    // the title + intro text block (not the whole column), so dimming hugs the words
    var t1 = els.title.getBoundingClientRect(), t2 = els.title.parentNode.lastChild.getBoundingClientRect();
    var hr = { left: Math.min(t1.left, t2.left) - 12, right: Math.max(t1.right, t2.right) + 12,
               top: t1.top - 12, bottom: t2.bottom + 12 };
    dimRect = { left: hr.left - srect.left, right: hr.right - srect.left, top: hr.top - srect.top, bottom: hr.bottom - srect.top };
    [view, trail].forEach(function (c) {
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      c.style.width = W + 'px'; c.style.height = H + 'px';
    });
    [bgCanvas, starCanvas].forEach(function (c) {
      c.width = Math.round(SW * dpr); c.height = Math.round(SH * dpr);
      c.style.width = SW + 'px'; c.style.height = SH + 'px';
    });
    [bgCtx, starCtx, viewCtx, trailCtx].forEach(function (x) { x.setTransform(dpr, 0, 0, dpr, 0, 0); });
    buildSpace();
    var n = state.drawn; state.drawn = 0;
    trailCtx.clearRect(0, 0, W, H);
    drawUpTo(n);
  }

  function drawUpTo(target) {
    var pi = pairInfo(), n = totalLines(), maxR = maxRadius();
    target = Math.min(target, n);
    var stepDays = pi.outer.period / state.density;
    trailCtx.lineWidth = Math.max(0.45, Math.min(1.1, 800 / n));
    trailCtx.strokeStyle = radialStroke(maxR);
    for (var i = state.drawn; i < target; i++) {
      var day = i * stepDays;
      var a = position(pi.A, day, maxR, pi), b = position(pi.B, day, maxR, pi);
      trailCtx.beginPath(); trailCtx.moveTo(a.x, a.y); trailCtx.lineTo(b.x, b.y); trailCtx.stroke();
    }
    state.drawn = Math.max(state.drawn, target);
  }

  function radialStroke(maxR) {
    var g = trailCtx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, maxR);
    PALETTES[state.palette].stops.forEach(function (s) { g.addColorStop(s[0], rgba(hexToRgb(s[1]), LINE_ALPHA)); });
    return g;
  }

  // Repaint the lines drawn so far (e.g. after switching colour mode).
  function redrawTrail() {
    var n = state.drawn; state.drawn = 0; lastKey = '';
    trailCtx.clearRect(0, 0, W, H);
    drawUpTo(n);
  }

  function render() {
    var pi = pairInfo(), maxR = maxRadius();
    viewCtx.clearRect(0, 0, W, H);

    viewCtx.strokeStyle = 'rgba(255,255,255,0.16)';
    viewCtx.lineWidth = 1;
    viewCtx.setLineDash([2, 6]);
    [pi.A, pi.B].forEach(function (p) {
      viewCtx.beginPath(); viewCtx.arc(W / 2, H / 2, radiusFor(p, maxR, pi), 0, Math.PI * 2); viewCtx.stroke();
    });
    viewCtx.setLineDash([]);

    viewCtx.drawImage(trail, 0, 0, W, H);

    var g = viewCtx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, 22);
    g.addColorStop(0, 'rgba(255,244,200,1)');
    g.addColorStop(0.25, 'rgba(250,198,44,0.9)');
    g.addColorStop(1, 'rgba(237,105,37,0)');
    viewCtx.fillStyle = g;
    viewCtx.beginPath(); viewCtx.arc(W / 2, H / 2, 22, 0, Math.PI * 2); viewCtx.fill();

    var day = Math.max(0, state.drawn - 1) * pi.outer.period / state.density;
    var a = position(pi.A, day, maxR, pi), b = position(pi.B, day, maxR, pi);
    viewCtx.strokeStyle = 'rgba(255,255,255,0.9)';
    viewCtx.lineWidth = 1.4;
    viewCtx.beginPath(); viewCtx.moveTo(a.x, a.y); viewCtx.lineTo(b.x, b.y); viewCtx.stroke();
    [[pi.A, a], [pi.B, b]].forEach(function (pair) {
      var p = pair[0], pos = pair[1];
      var rad = 5 + 6 * Math.sqrt(p.size / 88729);
      drawPlanet(viewCtx, p.id, pos.x, pos.y, rad, Math.atan2(H / 2 - pos.y, W / 2 - pos.x), 0.75);
      viewCtx.fillStyle = 'rgba(255,255,255,0.85)';
      viewCtx.font = '600 11px system-ui, "Segoe UI", sans-serif';
      viewCtx.fillText(PLANET_META[p.id].name, pos.x + rad + 8, pos.y + 4);
    });
    updateReadout(day);
  }

  // Build the readout's per-pair pieces once, then just update numbers.
  var readoutPair = '';
  function buildReadoutPair(pi) {
    var nA = PLANET_META[pi.A.id].name, nB = PLANET_META[pi.B.id].name;
    els.pairTitle.textContent = nA + ' & ' + nB;
    els.compare.textContent = '';
    els.orbitVals = {};
    [pi.A, pi.B].forEach(function (p, i) {
      if (i === 1) els.compare.appendChild(el('div', 'compare-sep'));
      var tile = el('div', 'orbit-tile');
      tile.appendChild(planetIcon(p.id, 34, 10));
      var txt = el('div', 'orbit-txt');
      var v = el('div', 'orbit-big', '0.0');
      txt.appendChild(v);
      txt.appendChild(el('div', 'counter-unit', nameOrbits(p)));
      tile.appendChild(txt);
      els.compare.appendChild(tile);
      els.orbitVals[p.id] = v;
    });
  }
  function nameOrbits(p) { return PLANET_META[p.id].name + ' orbits'; }

  var lastKey = '';
  function updateReadout(day) {
    var pi = pairInfo();
    var pairKey = pi.A.id + '-' + pi.B.id;
    if (pairKey !== readoutPair) { readoutPair = pairKey; lastKey = ''; buildReadoutPair(pi); }

    var key = state.drawn + '|' + state.laps + '|' + state.density;
    if (key === lastKey) return;
    lastKey = key;

    var nA = PLANET_META[pi.A.id].name, nB = PLANET_META[pi.B.id].name;
    var every = pi.outer.period / state.density;
    var years = state.laps * pi.outer.period / 365.25;
    els.pairNote.textContent = 'A line drawn between ' + nA + ' and ' + nB + ' every ' +
      (every < 10 ? every.toFixed(1) : Math.round(every).toLocaleString()) + ' days for ' +
      (years < 10 ? years.toFixed(1).replace(/\.0$/, '') : Math.round(years).toLocaleString()) + ' years.';

    els.orbitVals[pi.A.id].textContent = (day / pi.A.period).toFixed(1);
    els.orbitVals[pi.B.id].textContent = (day / pi.B.period).toFixed(1);
    els.elapsedYears.textContent = (day / 365.25).toFixed(1);
    els.elapsedDays.textContent = Math.round(day).toLocaleString() + ' days';

  }

  // Clear the drawing and wait for the play button.
  function restart() {
    state.drawn = 0;
    state.acc = 0;
    lastKey = '';
    state.playing = false;
    if (trailCtx) trailCtx.clearRect(0, 0, W, H);
    syncPlay();
  }


  // Speed 1..10 -> lines per frame; 5 draws one line per frame.
  // Scaled by lines per lap so one lap takes the same time however dense it is.
  function linesPerFrame() { return Math.pow(2, (state.speed - 5) / 1.5) * state.density / STOPS; }

  // Speed as a multiple of real time (simulated seconds per real second),
  // estimated at a typical 60 frames per second. Recalculated only when the
  // speed, the planets or the lines per lap change.
  var FPS = 60;
  function updateSpeedLabel() {
    if (!els.speedNote || !planets.length) return;
    var pi = pairInfo();
    var mult = linesPerFrame() * FPS * (pi.outer.period / state.density) * 86400;
    els.speedNote.textContent = Math.round(mult).toLocaleString('en-US') + '× real time';
  }


  function frame(ms) {
    var t = ms / 1000;

    if (W > 0) {
      drawStars(t);
      if (state.playing) {
        state.acc += linesPerFrame();
        var n = Math.floor(state.acc);
        if (n > 0) { state.acc -= n; drawUpTo(state.drawn + n); }
        if (state.drawn >= totalLines()) { state.playing = false; syncPlay(); }
      }
      render();
    }
    requestAnimationFrame(frame);
  }

  // ----------------------------------------------------------------- boot ----
  function renderError(msg) {
    root.textContent = '';
    root.appendChild(el('p', 'error', msg));
  }

  // Standalone web version (e.g. GitHub Pages inside a Tableau Public Web Page
  // object): no Tableau host, so use the built-in planet data and remember the
  // palette choice in the viewer's browser.
  function installStandaloneShim() {
    function key(k) { return 'dance-of-the-cosmos.' + k; }
    window.tableau = { extensions: {
      initializeAsync: function () { return Promise.resolve(); },
      workbook: { getAllDataSourcesAsync: function () { return Promise.resolve([]); } },
      settings: {
        get: function (k) { try { return localStorage.getItem(key(k)); } catch (e) { return null; } },
        set: function (k, v) { try { localStorage.setItem(key(k), v); } catch (e) { /* ignore */ } },
        saveAsync: function () { return Promise.resolve(); }
      }
    } };
  }

  function boot() {
    if (!root) return;
    if (window.ORBIT_STANDALONE && !(window.tableau && tableau.extensions)) installStandaloneShim();
    if (!window.tableau || !tableau.extensions) { renderError('Tableau Extensions API not loaded'); return; }
    tableau.extensions.initializeAsync().then(loadPlanets).then(function (info) {
      planets = info.planets;
      if (!planet(state.a)) state.a = planets[0].id;
      if (!planet(state.b) || state.b === state.a) state.b = planets[1].id;
      var saved = 0;
      try { saved = Number(tableau.extensions.settings.get('palette')) || 0; } catch (e) { saved = 0; }
      buildUI(info);
      setPalette(saved, false);
      applyPreset();
      resize();
      // Open with the finished Earth & Venus pattern on show; play redraws it.
      drawUpTo(totalLines());
      syncPlay();
      updateSpeedLabel();
      nextShootAt = 3;
      requestAnimationFrame(frame);
    }).catch(function (err) {
      renderError('Orbit Animator failed to start: ' + ((err && (err.message || err.errorCode)) || String(err)));
    });
  }

  boot();
})();
