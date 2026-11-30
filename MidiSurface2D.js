/**
 * MidiSurface2D.js
 * Hardware-agnostic 2D SVG MIDI Surface Engine.
 * Compiles millimeter hardware profiles (MidiControllerProfiles) 1:1 into
 * top-down SVG geometry with context-appropriate feedback:
 *  - Rotaries (knob/encoder/jog): smooth same-direction orbital telemetry rings
 *  - Faders / Crossfader: linear slot glow + directional cap telemetry (no spin)
 *  - Buttons: crisp expanding pulse border + LED fill (no spin)
 */
(function (global) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function svgEl(tag, attrs = {}, children = []) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) el.setAttribute(k, String(v));
    }
    for (const ch of children) {
      if (ch == null) continue;
      el.appendChild(typeof ch === 'string' ? document.createTextNode(ch) : ch);
    }
    return el;
  }

  function clamp01(v) {
    return Math.max(0, Math.min(1, Number(v) || 0));
  }

  function polarPoint(cx, cy, r, degFromTop) {
    const rad = ((degFromTop - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad)
    };
  }

  function describeArc(cx, cy, r, startDeg, endDeg) {
    const span = endDeg - startDeg;
    if (Math.abs(span) < 0.6) return '';
    const clampedEnd = Math.abs(span) >= 359.8 ? startDeg + Math.sign(span) * 359.8 : endDeg;
    const p0 = polarPoint(cx, cy, r, startDeg);
    const p1 = polarPoint(cx, cy, r, clampedEnd);
    const largeArc = Math.abs(clampedEnd - startDeg) > 180 ? 1 : 0;
    const sweep = clampedEnd >= startDeg ? 1 : 0;
    return `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} ${sweep} ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  }

  function stripParenthetical(str) {
    let out = '';
    let depth = 0;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === '(') { depth++; continue; }
      if (ch === ')') { if (depth > 0) depth--; continue; }
      if (depth === 0) out += ch;
    }
    return out;
  }

  function shortenRoleLabel(fullLabel, controlId) {
    if (!fullLabel) return '';
    let txt = String(fullLabel).trim();
    const colonIdx = txt.indexOf(':');
    if (colonIdx !== -1 && colonIdx < txt.length - 1) {
      txt = txt.slice(colonIdx + 1).trim();
    }
    const arrowIdx = txt.indexOf('→');
    if (arrowIdx !== -1 && arrowIdx < txt.length - 1) {
      txt = txt.slice(arrowIdx + 1).trim();
    }
    txt = stripParenthetical(txt)
      .split('Horizontal').join('Horiz')
      .split('Vertical').join('Vert')
      .split('Continuous').join('Cont')
      .split('Intensity').join('Int')
      .split('Direction').join('Dir')
      .trim();
    if (txt.length > 14) txt = txt.slice(0, 13).trim() + '…';
    if (!txt && controlId) return controlId.toUpperCase();
    return txt;
  }

  function buildDegreeTicks(cx, cy, rInner, rOuter, startDeg, endDeg, count, bipolar = false) {
    const g = svgEl('g', { style: 'pointer-events:none;' });
    const step = count > 1 ? (endDeg - startDeg) / (count - 1) : 0;
    for (let i = 0; i < count; i++) {
      const deg = startDeg + i * step;
      const isCenter = bipolar && Math.abs(deg) < 1;
      const isMajor = isCenter || i === 0 || i === count - 1 || i % 2 === 0;
      const p0 = polarPoint(cx, cy, rInner, deg);
      const p1 = polarPoint(cx, cy, isMajor ? rOuter + 1.2 : rOuter, deg);
      g.appendChild(svgEl('line', {
        x1: p0.x.toFixed(2), y1: p0.y.toFixed(2),
        x2: p1.x.toFixed(2), y2: p1.y.toFixed(2),
        stroke: isCenter ? '#64748b' : (isMajor ? '#2c3d58' : '#1b2638'),
        'stroke-width': isCenter ? 1.3 : 0.85,
        'stroke-linecap': 'round'
      }));
    }
    return g;
  }

  /**
   * Rotary-only orbital telemetry ring (same-direction, non-aliasing).
   */
  function buildRotaryReticle(cx, cy, r, defaultColor) {
    const group = svgEl('g', { opacity: 0, style: 'pointer-events:none;' });

    const pingRing = svgEl('circle', {
      cx, cy, r: r * 0.92,
      fill: 'none', stroke: defaultColor, 'stroke-width': 1.2, opacity: 0
    });

    // Subtle outer tick track rotating slowly in the SAME direction (0.35x)
    const vernierGroup = svgEl('g', {});
    const vernierRing = svgEl('circle', {
      cx, cy, r: r + 2.8,
      fill: 'none', stroke: defaultColor, 'stroke-width': 1.0, 'stroke-dasharray': '1.5 5.0', opacity: 0.55
    });
    vernierGroup.appendChild(vernierRing);

    const rotGroup = svgEl('g', {});
    const segRing = svgEl('circle', {
      cx, cy, r,
      fill: 'none', stroke: defaultColor, 'stroke-width': 1.9,
      'stroke-dasharray': `${Math.max(5, (r * 0.65)).toFixed(1)} ${Math.max(4, (r * 0.45)).toFixed(1)}`,
      'stroke-linecap': 'round', opacity: 0.82
    });
    const trailArc = svgEl('path', {
      d: describeArc(cx, cy, r, -36, 0),
      fill: 'none', stroke: '#ffffff', 'stroke-width': 2.1, 'stroke-linecap': 'round', opacity: 0.9
    });
    const comet = svgEl('circle', {
      cx, cy: cy - r, r: Math.max(2.2, Math.min(3.8, r * 0.12)),
      fill: '#ffffff', stroke: defaultColor, 'stroke-width': 1.5
    });

    rotGroup.appendChild(segRing);
    rotGroup.appendChild(trailArc);
    rotGroup.appendChild(comet);

    group.appendChild(pingRing);
    group.appendChild(vernierGroup);
    group.appendChild(rotGroup);

    return { kind: 'rotary', group, pingRing, vernierGroup, vernierRing, rotGroup, segRing, trailArc, comet, cx, cy, r };
  }

  /**
   * Button-only non-rotating perimeter pulse halo.
   */
  function buildButtonPulse(x, y, w, h, shape, defaultColor) {
    const group = svgEl('g', { opacity: 0, style: 'pointer-events:none;' });
    const r = Math.max(w, h) * 0.5;
    const pulseShape = shape === 'round'
      ? svgEl('circle', { cx: x, cy: y, r: r + 3, fill: 'none', stroke: defaultColor, 'stroke-width': 2.0 })
      : svgEl('rect', { x: x - w / 2 - 3, y: y - h / 2 - 3, width: w + 6, height: h + 6, rx: 6, fill: 'none', stroke: defaultColor, 'stroke-width': 2.0 });
    group.appendChild(pulseShape);
    return { kind: 'button', group, pulseShape, x, y, w, h, r, shape };
  }

  /**
   * Slider-only non-rotating linear cap glow + directional chevron.
   */
  function buildSliderGlow(x, y, horizontal, defaultColor) {
    const group = svgEl('g', { opacity: 0, style: 'pointer-events:none;' });
    const capHalo = horizontal
      ? svgEl('rect', { x: x - 9, y: y - 15, width: 18, height: 30, rx: 4, fill: 'none', stroke: defaultColor, 'stroke-width': 1.8 })
      : svgEl('rect', { x: x - 16, y: y - 9, width: 32, height: 18, rx: 4, fill: 'none', stroke: defaultColor, 'stroke-width': 1.8 });
    const arrowPos = svgEl('polygon', {
      points: horizontal ? `${x + 12},${y - 4} ${x + 17},${y} ${x + 12},${y + 4}` : `${x - 4},${y - 12} ${x},${y - 17} ${x + 4},${y - 12}`,
      fill: '#ffffff', opacity: 0
    });
    const arrowNeg = svgEl('polygon', {
      points: horizontal ? `${x - 12},${y - 4} ${x - 17},${y} ${x - 12},${y + 4}` : `${x - 4},${y + 12} ${x},${y + 17} ${x + 4},${y + 12}`,
      fill: '#ffffff', opacity: 0
    });
    group.appendChild(capHalo);
    group.appendChild(arrowPos);
    group.appendChild(arrowNeg);
    return { kind: 'slider', group, capHalo, arrowPos, arrowNeg };
  }

  function compileHardwareProfileToSvg(raw) {
    if (raw && Array.isArray(raw.controls) && !raw.dimensions) {
      return raw;
    }
    const dims = raw.dimensions || { width: 210, depth: 140, cornerRadius: 9 };
    const S = 3.0;
    const padX = 16;
    const headerH = 34;
    const padY = 12;
    const vw = Math.round(dims.width * S + padX * 2);
    const vh = Math.round(dims.depth * S + headerH + padY * 2);

    const toX = (mmX) => +(padX + (mmX + dims.width * 0.5) * S).toFixed(2);
    const toY = (mmZ) => +(headerH + padY + (mmZ + dims.depth * 0.5) * S).toFixed(2);

    const sections = (raw.sectionsMm || []).map((s) => ({
      x: toX(s.x),
      y: toY(s.z),
      w: +(s.w * S).toFixed(2),
      h: +(s.h * S).toFixed(2),
      label: s.label
    }));

    const controls = [];

    for (const k of (raw.knobs || [])) {
      controls.push({
        id: k.id,
        type: 'knob',
        x: toX(k.x),
        y: toY(k.z),
        r: 17,
        label: k.label || k.id,
        shortHw: k.shortHw || k.label || k.id,
        defaultVal: k.defaultVal ?? 0.5,
        bipolar: Boolean(k.bipolar),
        defaultColor: k.defaultColor || '#38bdf8'
      });
    }

    for (const f of (raw.faders || [])) {
      const lenPx = +((f.travel || 45) * S).toFixed(2);
      if (f.horizontal) {
        controls.push({
          id: f.id,
          type: 'crossfader',
          x: toX(f.x),
          y: toY(f.z),
          w: lenPx,
          label: f.label || f.id,
          defaultVal: f.initial ?? 0.5,
          bipolar: Boolean(f.bipolar),
          defaultColor: f.defaultColor || '#f472b6'
        });
      } else {
        controls.push({
          id: f.id,
          type: 'fader',
          x: toX(f.x),
          y: toY(f.z),
          h: lenPx,
          label: f.label || f.id,
          defaultVal: f.initial ?? 0.5,
          defaultColor: f.defaultColor || '#00f2fe'
        });
      }
    }

    for (const e of (raw.encoders || [])) {
      controls.push({
        id: e.id,
        type: 'encoder',
        x: toX(e.x),
        y: toY(e.z),
        r: 20,
        label: e.label || e.id,
        shortHw: e.shortHw || e.label || e.id,
        defaultColor: e.defaultColor || '#38bdf8'
      });
    }

    if (raw.jog) {
      const j = raw.jog;
      controls.push({
        id: j.id || 'jog',
        type: 'jog',
        x: toX(j.x),
        y: toY(j.z),
        r: +((j.outerRadius || 29.8) * S).toFixed(2),
        innerR: +((j.innerRadius || 20.8) * S).toFixed(2),
        label: j.label || 'JOG',
        defaultColor: j.defaultColor || '#00f2fe'
      });
    }

    for (const b of (raw.buttons || [])) {
      const sz = +((b.size || 10.6) * S).toFixed(2);
      const isMicro = (b.size || 10) < 6.5;
      controls.push({
        id: b.id,
        type: 'button',
        shape: b.shape || 'round',
        x: toX(b.x),
        y: toY(b.z),
        w: isMicro ? Math.max(20, sz + 6) : Math.max(28, sz),
        h: isMicro ? Math.max(20, sz + 6) : Math.max(28, sz),
        isMicro,
        label: b.label || b.id,
        mode: b.mode || 'momentary',
        defaultColor: b.defaultColor || '#38bdf8'
      });
    }

    const leds = (raw.modeLeds || []).map((l, idx) => ({
      id: l.id,
      label: l.label || l.id,
      x: toX(l.x),
      y: toY(l.z),
      initialOn: idx === 3
    }));

    return {
      id: raw.id,
      name: raw.name,
      shortName: raw.shortName || raw.name,
      viewBox: [0, 0, vw, vh],
      boardRect: { x: padX, y: headerH + padY, w: dims.width * S, h: dims.depth * S, rx: (dims.cornerRadius || 9) * S },
      sections,
      decorations: raw.decorations || [],
      controls,
      leds
    };
  }

  const SCHEMAS = new Map();

  class MidiSurface2D {
    static registerSchema(schema) {
      if (!schema || !schema.id) throw new Error('MidiSurface2D schema requires an id.');
      SCHEMAS.set(schema.id, schema);
      if (Array.isArray(schema.aliases)) {
        for (const a of schema.aliases) SCHEMAS.set(a, schema);
      }
      return schema;
    }

    static getSchema(schemaOrId) {
      if (schemaOrId && (Array.isArray(schemaOrId.controls) || schemaOrId.dimensions)) {
        return compileHardwareProfileToSvg(schemaOrId);
      }
      let raw = null;
      if (typeof schemaOrId === 'string') {
        raw = SCHEMAS.get(schemaOrId) || global.MidiControllerProfiles?.get?.(schemaOrId) || null;
      }
      if (!raw && global.MidiControllerProfiles?.list) {
        const list = global.MidiControllerProfiles.list();
        if (list.length > 0) raw = list[0];
      }
      if (!raw) raw = Array.from(SCHEMAS.values())[0];
      return raw ? compileHardwareProfileToSvg(raw) : { id: 'empty', name: 'MIDI', viewBox: [0, 0, 600, 360], controls: [], leds: [] };
    }

    static listSchemas() {
      const seen = new Map();
      if (global.MidiControllerProfiles?.list) {
        for (const p of global.MidiControllerProfiles.list()) seen.set(p.id, p);
      }
      for (const s of SCHEMAS.values()) seen.set(s.id, s);
      return Array.from(seen.values());
    }

    constructor(container, options = {}) {
      this.container = container;
      this.options = options;
      this.schema = MidiSurface2D.getSchema(options.schema || 'djtech_mix101');
      this.onControl = typeof options.onControl === 'function' ? options.onControl : null;
      this.onLearnHold = typeof options.onLearnHold === 'function' ? options.onLearnHold : null;
      this.onSchemaChange = typeof options.onSchemaChange === 'function' ? options.onSchemaChange : null;

      this._uid = ++MidiSurface2D._nextUid;
      this._glowFilterId = 'ms2dGlow_' + this._uid;
      this._gridPatternId = 'ms2dGrid_' + this._uid;

      this._values = new Map();
      this._actives = new Map();
      this._angles = new Map();
      this._colors = new Map();
      this._roleLabels = new Map();
      this._fullLabels = new Map();
      this._mappedSet = new Set();
      this._buttonOverrides = {};
      this._ctrlViews = new Map();
      this._ctrlDefs = new Map();
      this._ledViews = new Map();
      this._ledIndex = 3;

      this._activityStates = new Map();
      this._activityRaf = 0;
      this._lastTickTs = 0;

      this._targetId = '';
      this._targetTitle = this.schema.name;
      this._learnArmed = false;
      this._learnControlId = null;
      this._activeDrag = null;

      this._onWinMove = this._handlePointerMove.bind(this);
      this._onWinUp = this._handlePointerUp.bind(this);

      this._buildRoot();
      this.render();
    }

    _buildRoot() {
      this.container.innerHTML = '';
      this.rootEl = document.createElement('div');
      this.rootEl.style.cssText = [
        'position:relative',
        'display:flex',
        'flex-direction:column',
        'gap:4px',
        'background:#060a11',
        'border:1px solid #1e293b',
        'border-radius:8px',
        'padding:6px',
        'user-select:none',
        '-webkit-user-select:none',
        'font-family:monospace'
      ].join(';');

      const bar = document.createElement('div');
      bar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:10px;color:#94a3b8;';

      const leftTools = document.createElement('div');
      leftTools.style.cssText = 'display:flex;align-items:center;gap:5px;min-width:0;';

      this._schemaSelectEl = document.createElement('select');
      this._schemaSelectEl.title = 'Swap hardware MIDI controller layout';
      this._schemaSelectEl.style.cssText = 'background:#0c1322;color:#7dd3fc;border:1px solid #1e293b;border-radius:4px;padding:1px 4px;font-size:9.5px;font-family:monospace;font-weight:bold;cursor:pointer;';
      this._schemaSelectEl.addEventListener('change', (e) => {
        this.setSchema(e.target.value);
        this.onSchemaChange?.(this.schema);
      });
      this.refreshSchemaList();

      leftTools.appendChild(this._schemaSelectEl);

      const rightTools = document.createElement('div');
      rightTools.style.cssText = 'display:flex;align-items:center;gap:5px;flex-shrink:0;';

      this._hudReadoutEl = document.createElement('span');
      this._hudReadoutEl.style.cssText = 'color:#84cc16;max-width:175px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:bold;';
      this._hudReadoutEl.textContent = 'TELEMETRY READY';

      this._learnBtn = document.createElement('button');
      this._learnBtn.type = 'button';
      this._learnBtn.title = 'Arm MIDI Learn: click/hold any 2D control, then move physical MIDI hardware';
      this._learnBtn.textContent = 'MIDI Learn';
      this._learnBtn.style.cssText = 'padding:2px 6px;font-size:9px;font-family:monospace;border-radius:4px;cursor:pointer;border:1px solid #334155;background:#0f172a;color:#cbd5e1;';
      this._learnBtn.addEventListener('click', () => this.setLearnArmed(!this._learnArmed));

      rightTools.appendChild(this._hudReadoutEl);
      rightTools.appendChild(this._learnBtn);
      bar.appendChild(leftTools);
      bar.appendChild(rightTools);

      this._svgWrap = document.createElement('div');
      this._svgWrap.style.cssText = 'width:100%;line-height:0;';

      this.rootEl.appendChild(bar);
      this.rootEl.appendChild(this._svgWrap);
      this.container.appendChild(this.rootEl);
    }

    refreshSchemaList() {
      if (!this._schemaSelectEl) return;
      const list = MidiSurface2D.listSchemas();
      this._schemaSelectEl.innerHTML = '';
      for (const s of list) {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = `🎛️ ${s.name}`;
        if (s.id === this.schema.id) opt.selected = true;
        this._schemaSelectEl.appendChild(opt);
      }
    }

    setSchema(schemaOrId) {
      this.schema = MidiSurface2D.getSchema(schemaOrId);
      this.refreshSchemaList();
      this.render();
      this._refreshAllVisuals();
    }

    setLearnArmed(armed) {
      this._learnArmed = Boolean(armed);
      if (!this._learnArmed && this._learnControlId) {
        this._endLearnHold(this._learnControlId);
      }
      this._learnBtn.style.background = this._learnArmed ? '#7c2d12' : '#0f172a';
      this._learnBtn.style.borderColor = this._learnArmed ? '#f97316' : '#334155';
      this._learnBtn.style.color = this._learnArmed ? '#fed7aa' : '#cbd5e1';
      this._learnBtn.textContent = this._learnArmed ? 'Learn: ON' : 'MIDI Learn';
      this._hudReadoutEl.textContent = this._learnArmed ? 'HOLD CONTROL + MOVE HW' : 'TELEMETRY READY';
    }

    setLearnControl(controlId) {
      const prev = this._learnControlId;
      this._learnControlId = controlId || null;
      if (prev && prev !== this._learnControlId) this._refreshControlVisual(prev);
      if (this._learnControlId) this._refreshControlVisual(this._learnControlId);
    }

    setModeLeds(activeIdx = 3) {
      this._ledIndex = activeIdx;
      const leds = this.schema.leds || [];
      leds.forEach((l, idx) => {
        const lv = this._ledViews.get(l.id);
        if (!lv) return;
        const on = idx === activeIdx;
        lv.dot.setAttribute('fill', on ? '#ef4444' : '#3f0d12');
        lv.dot.setAttribute('stroke', on ? '#fca5a5' : '#5c141c');
        lv.lbl.setAttribute('fill', on ? '#fca5a5' : '#64748b');
        if (on) lv.dot.setAttribute('filter', `url(#${this._glowFilterId})`);
        else lv.dot.removeAttribute('filter');
      });
    }

    render() {
      const [vx, vy, vw, vh] = this.schema.viewBox || [0, 0, 662, 482];
      this._ctrlViews.clear();
      this._ctrlDefs.clear();
      this._ledViews.clear();
      this._activityStates.clear();

      const svg = svgEl('svg', {
        viewBox: `${vx} ${vy} ${vw} ${vh}`,
        width: '100%',
        style: 'display:block;touch-action:none;user-select:none;'
      });

      const defs = svgEl('defs', {}, [
        svgEl('filter', { id: this._glowFilterId, x: '-55%', y: '-55%', width: '210%', height: '210%' }, [
          svgEl('feGaussianBlur', { stdDeviation: '2.4', result: 'blur' }),
          svgEl('feMerge', {}, [
            svgEl('feMergeNode', { in: 'blur' }),
            svgEl('feMergeNode', { in: 'SourceGraphic' })
          ])
        ]),
        svgEl('pattern', { id: this._gridPatternId, width: 21, height: 21, patternUnits: 'userSpaceOnUse' }, [
          svgEl('path', { d: 'M 21 0 L 0 0 0 21', fill: 'none', stroke: '#101a2c', 'stroke-width': 0.7 })
        ])
      ]);
      svg.appendChild(defs);

      svg.appendChild(svgEl('rect', {
        x: 2, y: 2, width: vw - 4, height: vh - 4, rx: 14,
        fill: '#0b101b', stroke: '#233047', 'stroke-width': 1.5
      }));

      if (this.schema.boardRect) {
        const br = this.schema.boardRect;
        svg.appendChild(svgEl('rect', {
          x: br.x, y: br.y, width: br.w, height: br.h, rx: br.rx || 18,
          fill: '#080c15', stroke: '#1d293e', 'stroke-width': 1.3
        }));
        svg.appendChild(svgEl('rect', {
          x: br.x + 2, y: br.y + 2, width: br.w - 4, height: br.h - 4, rx: Math.max(4, (br.rx || 18) - 2),
          fill: `url(#${this._gridPatternId})`, opacity: 0.85
        }));
      } else {
        svg.appendChild(svgEl('rect', {
          x: 4, y: 4, width: vw - 8, height: vh - 8, rx: 10,
          fill: `url(#${this._gridPatternId})`, opacity: 0.9
        }));
      }

      svg.appendChild(svgEl('rect', {
        x: 12, y: 8, width: vw - 24, height: 22, rx: 5,
        fill: '#070b13', stroke: '#1b263b', 'stroke-width': 1
      }));
      svg.appendChild(svgEl('text', {
        x: 22, y: 22.5, fill: '#94a3b8', 'font-size': 9.5, 'font-weight': 'bold', 'letter-spacing': 0.8
      }, (this.schema.shortName || this.schema.name).toUpperCase()));

      this._svgTargetText = svgEl('text', {
        x: vw / 2, y: 22.5, fill: '#00f2fe', 'font-size': 10, 'font-weight': 'bold', 'text-anchor': 'middle'
      }, 'TARGET: DEFAULT');
      svg.appendChild(this._svgTargetText);

      this._svgActiveReadout = svgEl('text', {
        x: vw - 22, y: 22.5, fill: '#84cc16', 'font-size': 9.5, 'font-weight': 'bold', 'text-anchor': 'end'
      }, '2D TELEMETRY ONLINE');
      svg.appendChild(this._svgActiveReadout);

      for (const sec of (this.schema.sections || [])) {
        svg.appendChild(svgEl('rect', {
          x: sec.x, y: sec.y, width: sec.w, height: sec.h, rx: 8,
          fill: '#090e19', 'fill-opacity': 0.55, stroke: '#1a273d', 'stroke-width': 1
        }));
        if (sec.label) {
          svg.appendChild(svgEl('text', {
            x: sec.x + 8, y: sec.y + 11, fill: '#475569', 'font-size': 7.5, 'font-weight': 'bold', 'letter-spacing': 0.7
          }, sec.label));
        }
      }

      for (const l of (this.schema.leds || [])) {
        const dot = svgEl('circle', {
          cx: l.x, cy: l.y, r: 3.6,
          fill: l.initialOn ? '#ef4444' : '#3f0d12',
          stroke: l.initialOn ? '#fca5a5' : '#5c141c',
          'stroke-width': 1.1
        });
        const lbl = svgEl('text', {
          x: l.x + 6, y: l.y + 2.5,
          fill: l.initialOn ? '#fca5a5' : '#64748b',
          'font-size': 6.3, 'font-weight': 'bold'
        }, l.label);
        svg.appendChild(dot);
        svg.appendChild(lbl);
        this._ledViews.set(l.id, { dot, lbl });
      }

      for (const ctrl of this.schema.controls) {
        this._ctrlDefs.set(ctrl.id, ctrl);
        if (!this._values.has(ctrl.id)) this._values.set(ctrl.id, ctrl.defaultVal ?? 0.5);
        if (!this._actives.has(ctrl.id)) this._actives.set(ctrl.id, false);
        if (!this._angles.has(ctrl.id)) this._angles.set(ctrl.id, 0);
        if (!this._colors.has(ctrl.id)) this._colors.set(ctrl.id, ctrl.defaultColor || '#38bdf8');

        svg.appendChild(this._buildControlNode(ctrl));
      }

      this._svg = svg;
      this._svgWrap.innerHTML = '';
      this._svgWrap.appendChild(svg);
      this._refreshAllVisuals();
    }

    _buildControlNode(ctrl) {
      const g = svgEl('g', {
        'data-ctrl-id': ctrl.id,
        style: 'cursor:pointer;'
      });
      const titleEl = svgEl('title', {}, ctrl.label || ctrl.id);
      g.appendChild(titleEl);

      const view = { ctrl, root: g, titleEl };
      const col = ctrl.defaultColor || '#38bdf8';

      if (ctrl.type === 'knob') {
        const { x, y, r = 17 } = ctrl;
        g.appendChild(svgEl('circle', { cx: x, cy: y, r: r + 10, fill: 'transparent' }));
        g.appendChild(buildDegreeTicks(x, y, r + 5.0, r + 7.5, -135, 135, 11, Boolean(ctrl.bipolar)));
        view.ringBg = svgEl('path', {
          d: describeArc(x, y, r + 3.5, -135, 135),
          fill: 'none', stroke: '#192438', 'stroke-width': 2.4, 'stroke-linecap': 'round'
        });
        view.ringVal = svgEl('path', {
          d: '', fill: 'none', stroke: col,
          'stroke-width': 3.0, 'stroke-linecap': 'round'
        });
        view.learnRing = svgEl('circle', {
          cx: x, cy: y, r: r + 10, fill: 'none', stroke: '#f97316',
          'stroke-width': 1.8, 'stroke-dasharray': '3 2', opacity: 0
        });
        view.activity = buildRotaryReticle(x, y, r + 9.0, col);
        view.cap = svgEl('circle', {
          cx: x, cy: y, r, fill: '#141d2e', stroke: '#334155', 'stroke-width': 1.5
        });
        view.innerRing = svgEl('circle', {
          cx: x, cy: y, r: Math.max(4, r - 5), fill: 'none', stroke: '#1e293b', 'stroke-width': 1
        });
        view.pointer = svgEl('line', {
          x1: x, y1: y - 2, x2: x, y2: y - r + 2.5,
          stroke: '#e2e8f0', 'stroke-width': 2.4, 'stroke-linecap': 'round'
        });
        view.hwText = svgEl('text', {
          x, y: y + r + 11, fill: '#64748b', 'font-size': 7.0, 'font-weight': 'bold', 'text-anchor': 'middle'
        }, ctrl.shortHw || ctrl.label);
        view.roleText = svgEl('text', {
          x, y: y + r + 19.5, fill: '#94a3b8', 'font-size': 7.5, 'font-weight': 'bold', 'text-anchor': 'middle'
        }, '');

        g.appendChild(view.learnRing);
        g.appendChild(view.ringBg);
        g.appendChild(view.ringVal);
        g.appendChild(view.activity.group);
        g.appendChild(view.cap);
        g.appendChild(view.innerRing);
        g.appendChild(view.pointer);
        g.appendChild(view.hwText);
        g.appendChild(view.roleText);
      } else if (ctrl.type === 'encoder') {
        const { x, y, r = 20 } = ctrl;
        g.appendChild(svgEl('circle', { cx: x, cy: y, r: r + 10, fill: 'transparent' }));
        g.appendChild(buildDegreeTicks(x, y, r + 2.5, r + 5.0, 0, 337.5, 16, false));
        view.learnRing = svgEl('circle', {
          cx: x, cy: y, r: r + 10.5, fill: 'none', stroke: '#f97316',
          'stroke-width': 1.8, 'stroke-dasharray': '3 2', opacity: 0
        });
        view.halo = svgEl('circle', {
          cx: x, cy: y, r: r + 5.0, fill: 'none', stroke: col,
          'stroke-width': 1.8, 'stroke-dasharray': '4 3', opacity: 0.48
        });
        view.activity = buildRotaryReticle(x, y, r + 8.5, col);
        view.cap = svgEl('circle', {
          cx: x, cy: y, r, fill: '#121b2c', stroke: '#475569', 'stroke-width': 1.5
        });
        view.tickGroup = svgEl('g', {});
        view.tickGroup.appendChild(svgEl('circle', {
          cx: x, cy: y - r + 5.0, r: 2.5, fill: '#e2e8f0'
        }));
        view.tickGroup.appendChild(svgEl('line', {
          x1: x, y1: y, x2: x, y2: y - r + 6.5, stroke: col, 'stroke-width': 1.5
        }));
        view.hwText = svgEl('text', {
          x, y: y + 3, fill: '#94a3b8', 'font-size': 7.5, 'font-weight': 'bold', 'text-anchor': 'middle'
        }, ctrl.shortHw || ctrl.label);
        view.roleText = svgEl('text', {
          x, y: y + r + 14, fill: '#cbd5e1', 'font-size': 8.2, 'font-weight': 'bold', 'text-anchor': 'middle'
        }, ctrl.label);

        g.appendChild(view.learnRing);
        g.appendChild(view.halo);
        g.appendChild(view.activity.group);
        g.appendChild(view.cap);
        g.appendChild(view.tickGroup);
        g.appendChild(view.hwText);
        g.appendChild(view.roleText);
      } else if (ctrl.type === 'fader') {
        const { x, y, h = 135 } = ctrl;
        const half = h / 2;
        g.appendChild(svgEl('rect', {
          x: x - 20, y: y - half - 10, width: 40, height: h + 20, rx: 6, fill: 'transparent'
        }));
        view.learnRing = svgEl('rect', {
          x: x - 18, y: y - half - 6, width: 36, height: h + 12, rx: 5,
          fill: 'none', stroke: '#f97316', 'stroke-width': 1.6, 'stroke-dasharray': '3 2', opacity: 0
        });
        for (let i = 0; i <= 10; i++) {
          const ty = y - half + (i / 10) * h;
          const maj = i === 0 || i === 5 || i === 10;
          g.appendChild(svgEl('line', {
            x1: x - (maj ? 14 : 9), y1: ty, x2: x + (maj ? 14 : 9), y2: ty,
            stroke: maj ? '#334155' : '#192438', 'stroke-width': maj ? 1.2 : 0.85
          }));
        }
        view.slot = svgEl('rect', {
          x: x - 3.5, y: y - half, width: 7, height: h, rx: 3.5, fill: '#050811', stroke: '#1e293b', 'stroke-width': 1
        });
        view.fillBar = svgEl('rect', {
          x: x - 2.2, y, width: 4.4, height: half, rx: 2, fill: col, opacity: 0.85
        });
        view.thumb = svgEl('g', {});
        view.activity = buildSliderGlow(x, y, false, col);
        view.thumbRect = svgEl('rect', {
          x: x - 14, y: y - 7, width: 28, height: 14, rx: 3,
          fill: '#182235', stroke: '#64748b', 'stroke-width': 1.4
        });
        view.thumbLine = svgEl('line', {
          x1: x - 11, y1: y, x2: x + 11, y2: y, stroke: col, 'stroke-width': 2.2
        });
        view.thumb.appendChild(view.activity.group);
        view.thumb.appendChild(view.thumbRect);
        view.thumb.appendChild(view.thumbLine);

        view.roleText = svgEl('text', {
          x, y: y + half + 13, fill: '#94a3b8', 'font-size': 7.8, 'font-weight': 'bold', 'text-anchor': 'middle'
        }, ctrl.label);

        g.appendChild(view.learnRing);
        g.appendChild(view.slot);
        g.appendChild(view.fillBar);
        g.appendChild(view.thumb);
        g.appendChild(view.roleText);
      } else if (ctrl.type === 'crossfader') {
        const { x, y, w = 135 } = ctrl;
        const half = w / 2;
        g.appendChild(svgEl('rect', {
          x: x - half - 10, y: y - 18, width: w + 20, height: 36, rx: 6, fill: 'transparent'
        }));
        view.learnRing = svgEl('rect', {
          x: x - half - 6, y: y - 16, width: w + 12, height: 32, rx: 5,
          fill: 'none', stroke: '#f97316', 'stroke-width': 1.6, 'stroke-dasharray': '3 2', opacity: 0
        });
        for (let i = 0; i <= 10; i++) {
          const tx = x - half + (i / 10) * w;
          const maj = i === 0 || i === 5 || i === 10;
          g.appendChild(svgEl('line', {
            x1: tx, y1: y - (maj ? 13 : 8), x2: tx, y2: y + (maj ? 13 : 8),
            stroke: i === 5 ? '#64748b' : (maj ? '#334155' : '#192438'), 'stroke-width': maj ? 1.2 : 0.85
          }));
        }
        view.slot = svgEl('rect', {
          x: x - half, y: y - 3.5, width: w, height: 7, rx: 3.5, fill: '#050811', stroke: '#1e293b', 'stroke-width': 1
        });
        view.fillBar = svgEl('rect', {
          x, y: y - 2.2, width: 0, height: 4.4, rx: 2, fill: col, opacity: 0.85
        });
        view.thumb = svgEl('g', {});
        view.activity = buildSliderGlow(x, y, true, col);
        view.thumbRect = svgEl('rect', {
          x: x - 7, y: y - 13, width: 14, height: 26, rx: 3,
          fill: '#182235', stroke: '#64748b', 'stroke-width': 1.4
        });
        view.thumbLine = svgEl('line', {
          x1: x, y1: y - 10, x2: x, y2: y + 10, stroke: col, 'stroke-width': 2.2
        });
        view.thumb.appendChild(view.activity.group);
        view.thumb.appendChild(view.thumbRect);
        view.thumb.appendChild(view.thumbLine);

        view.roleText = svgEl('text', {
          x, y: y + 22, fill: '#94a3b8', 'font-size': 7.8, 'font-weight': 'bold', 'text-anchor': 'middle'
        }, ctrl.label);

        g.appendChild(view.learnRing);
        g.appendChild(view.slot);
        g.appendChild(view.fillBar);
        g.appendChild(view.thumb);
        g.appendChild(view.roleText);
      } else if (ctrl.type === 'jog') {
        const { x, y, r = 89, innerR = 62 } = ctrl;
        g.appendChild(svgEl('circle', { cx: x, cy: y, r: r + 8, fill: 'transparent' }));
        g.appendChild(buildDegreeTicks(x, y, r - 2, r + 1.5, 0, 350, 36, false));
        view.learnRing = svgEl('circle', {
          cx: x, cy: y, r: r + 8, fill: 'none', stroke: '#f97316',
          'stroke-width': 2, 'stroke-dasharray': '4 3', opacity: 0
        });
        view.ledRing = svgEl('circle', {
          cx: x, cy: y, r: r + 2, fill: 'none', stroke: col,
          'stroke-width': 2.0, opacity: 0.20
        });
        view.activity = buildRotaryReticle(x, y, r + 5.5, col);
        view.bezel = svgEl('circle', {
          cx: x, cy: y, r: r - 3, fill: '#0f1626', stroke: '#2c3d58', 'stroke-width': 1.4
        });
        view.platter = svgEl('g', {});
        view.platter.appendChild(svgEl('circle', {
          cx: x, cy: y, r: innerR, fill: '#0a0f1c', stroke: '#1e293b', 'stroke-width': 1.3
        }));
        view.platter.appendChild(svgEl('circle', {
          cx: x, cy: y, r: innerR * 0.72, fill: 'none', stroke: '#1e293b', 'stroke-width': 1, 'stroke-dasharray': '5 4'
        }));
        view.jogCross = svgEl('path', {
          d: `M ${x} ${y - innerR + 4} L ${x} ${y - 16} M ${x} ${y + 16} L ${x} ${y + innerR - 4} M ${x - innerR + 4} ${y} L ${x - 16} ${y} M ${x + 16} ${y} L ${x + innerR - 4} ${y}`,
          stroke: col, 'stroke-width': 1.2, opacity: 0.45
        });
        view.jogSpoke = svgEl('line', {
          x1: x, y1: y - 16, x2: x, y2: y - innerR + 5,
          stroke: col, 'stroke-width': 3.2, 'stroke-linecap': 'round'
        });
        view.jogDimple = svgEl('circle', {
          cx: x + innerR * 0.47, cy: y - innerR * 0.30, r: 9.5,
          fill: '#070b13', stroke: '#24324a', 'stroke-width': 1.1
        });
        view.jogMarker = svgEl('circle', {
          cx: x, cy: y - innerR + 5, r: 3.8, fill: '#ffffff', stroke: col, 'stroke-width': 1.5
        });
        view.platter.appendChild(view.jogCross);
        view.platter.appendChild(view.jogSpoke);
        view.platter.appendChild(view.jogDimple);
        view.platter.appendChild(view.jogMarker);

        view.hub = svgEl('circle', {
          cx: x, cy: y, r: 16, fill: '#131d30', stroke: '#475569', 'stroke-width': 1.2
        });
        view.hubText = svgEl('text', {
          x, y: y + 3, fill: '#cbd5e1', 'font-size': 7.5, 'font-weight': 'bold', 'text-anchor': 'middle'
        }, 'JOG');
        view.roleText = svgEl('text', {
          x, y: y + innerR * 0.45, fill: '#cbd5e1', 'font-size': 8.2, 'font-weight': 'bold', 'text-anchor': 'middle',
          style: 'pointer-events:none;'
        }, ctrl.label);

        g.appendChild(view.learnRing);
        g.appendChild(view.ledRing);
        g.appendChild(view.activity.group);
        g.appendChild(view.bezel);
        g.appendChild(view.platter);
        g.appendChild(view.hub);
        g.appendChild(view.hubText);
        g.appendChild(view.roleText);
      } else if (ctrl.type === 'button') {
        const { x, y, w = 34, h = 34, shape = 'round', isMicro = false } = ctrl;
        const r = Math.max(w, h) * 0.5;
        view.activity = buildButtonPulse(x, y, w, h, shape, col);
        if (shape === 'round') {
          view.learnRing = svgEl('circle', {
            cx: x, cy: y, r: r + 4.5, fill: 'none', stroke: '#f97316',
            'stroke-width': 1.6, 'stroke-dasharray': '3 2', opacity: 0
          });
          view.body = svgEl('circle', {
            cx: x, cy: y, r, fill: '#111a2c', stroke: col, 'stroke-width': 1.8
          });
          view.ledBar = svgEl('circle', {
            cx: x, cy: y, r: Math.max(3, r - 4), fill: 'none', stroke: col, 'stroke-width': 1.2, opacity: 0.45
          });
        } else {
          view.learnRing = svgEl('rect', {
            x: x - w / 2 - 3.5, y: y - h / 2 - 3.5, width: w + 7, height: h + 7, rx: 6,
            fill: 'none', stroke: '#f97316', 'stroke-width': 1.6, 'stroke-dasharray': '3 2', opacity: 0
          });
          view.body = svgEl('rect', {
            x: x - w / 2, y: y - h / 2, width: w, height: h, rx: 5,
            fill: '#111a2c', stroke: col, 'stroke-width': 1.8
          });
          view.ledBar = svgEl('rect', {
            x: x - w / 2 + 4, y: y - h / 2 + 3, width: w - 8, height: 2.5, rx: 1.2,
            fill: col, opacity: 0.65
          });
        }

        view.hwText = svgEl('text', {
          x, y: y + (isMicro ? 2.5 : 3.2), fill: '#e2e8f0',
          'font-size': isMicro ? 6.5 : 8.2, 'font-weight': 'bold', 'text-anchor': 'middle'
        }, ctrl.label);
        view.overrideDot = svgEl('circle', {
          cx: x + r * 0.65, cy: y - r * 0.65, r: 2.6, fill: '#fbbf24', opacity: 0
        });
        view.roleText = svgEl('text', {
          x: isMicro ? x + r + 4 : x,
          y: isMicro ? y + 3 : y + r + 10.5,
          fill: '#94a3b8', 'font-size': 7.2, 'font-weight': 'bold',
          'text-anchor': isMicro ? 'start' : 'middle'
        }, '');

        g.appendChild(view.learnRing);
        g.appendChild(view.activity.group);
        g.appendChild(view.body);
        g.appendChild(view.ledBar);
        g.appendChild(view.hwText);
        g.appendChild(view.overrideDot);
        g.appendChild(view.roleText);
      }

      g.addEventListener('pointerdown', (e) => this._handlePointerDown(ctrl, e));
      g.addEventListener('dblclick', (e) => {
        e.preventDefault();
        if (ctrl.type === 'knob' || ctrl.type === 'fader' || ctrl.type === 'crossfader') {
          const defVal = ctrl.defaultVal ?? 0.5;
          this.setControlValue(ctrl.id, defVal, { silent: false });
        }
      });
      g.addEventListener('wheel', (e) => this._handleWheel(ctrl, e), { passive: false });

      this._ctrlViews.set(ctrl.id, view);
      return g;
    }

    /**
     * Triggers control-appropriate telemetry:
     *  - rotary: smooth same-direction rotation (no wagon-wheel aliasing)
     *  - slider: linear glow + directional arrow
     *  - button: perimeter pulse border
     */
    _triggerActivity(controlId, svgDirOrVel = 1, keepAlive = false, lockAngleDeg = null) {
      const view = this._ctrlViews.get(controlId);
      const act = view?.activity;
      if (!act) return;

      const color = this._colors.get(controlId) || view.ctrl.defaultColor || '#38bdf8';

      if (act.kind === 'rotary') {
        act.segRing.setAttribute('stroke', color);
        act.vernierRing.setAttribute('stroke', color);
        act.pingRing.setAttribute('stroke', color);
        act.comet.setAttribute('stroke', color);

        const prev = this._activityStates.get(controlId);
        const dir = svgDirOrVel >= 0 ? 1 : -1;
        // Keep angular velocity smooth & well below Nyquist aliasing (<= 140 deg/s)
        const speedDeg = Math.min(140, Math.max(48, Math.abs(Number(svgDirOrVel) || 0.7) * 85));
        const curAng = lockAngleDeg !== null ? lockAngleDeg : (prev ? prev.angle : (this._angles.get(controlId) || 0));

        this._activityStates.set(controlId, {
          kind: 'rotary',
          angle: curAng,
          vernierAngle: prev ? prev.vernierAngle : curAng * 0.35,
          spinVel: lockAngleDeg !== null ? dir * Math.min(75, speedDeg * 0.4) : dir * speedDeg,
          dir,
          life: 1.0,
          pingLife: prev && prev.pingLife > 0.25 ? prev.pingLife : 1.0,
          keepAlive,
          lockedToPlatter: lockAngleDeg !== null
        });

        act.group.setAttribute('opacity', '1');
        act.group.setAttribute('filter', `url(#${this._glowFilterId})`);
        act.rotGroup.setAttribute('transform', `rotate(${curAng.toFixed(1)} ${act.cx} ${act.cy})`);
      } else if (act.kind === 'slider') {
        act.capHalo.setAttribute('stroke', color);
        const dir = svgDirOrVel >= 0 ? 1 : -1;
        act.arrowPos.setAttribute('opacity', dir > 0 ? '0.95' : '0');
        act.arrowNeg.setAttribute('opacity', dir < 0 ? '0.95' : '0');
        this._activityStates.set(controlId, {
          kind: 'slider',
          life: 1.0,
          keepAlive
        });
        act.group.setAttribute('opacity', '1');
        act.group.setAttribute('filter', `url(#${this._glowFilterId})`);
      } else if (act.kind === 'button') {
        act.pulseShape.setAttribute('stroke', color);
        this._activityStates.set(controlId, {
          kind: 'button',
          life: 1.0,
          keepAlive: false
        });
        act.group.setAttribute('opacity', '1');
        act.group.setAttribute('filter', `url(#${this._glowFilterId})`);
      }

      if (!this._activityRaf) {
        this._lastTickTs = performance.now();
        this._activityRaf = requestAnimationFrame((ts) => this._tickActivity(ts));
      }
    }

    _tickActivity(now) {
      this._activityRaf = 0;
      const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTickTs) / 1000));
      this._lastTickTs = now;

      for (const [id, st] of this._activityStates.entries()) {
        const view = this._ctrlViews.get(id);
        const act = view?.activity;
        if (!act) {
          this._activityStates.delete(id);
          continue;
        }

        const isDraggingThis = Boolean(this._activeDrag && this._activeDrag.ctrl?.id === id && !this._activeDrag.learnOnly);

        if (isDraggingThis || st.keepAlive) {
          st.life = Math.max(0.88, st.life);
        } else {
          st.life -= dt * 1.25;
        }

        if (st.life <= 0) {
          act.group.setAttribute('opacity', '0');
          act.group.removeAttribute('filter');
          this._activityStates.delete(id);
          continue;
        }

        const op = Math.min(1, st.life * 1.4);
        act.group.setAttribute('opacity', op.toFixed(2));

        if (st.kind === 'rotary') {
          if (!st.lockedToPlatter || !isDraggingThis) {
            st.angle = (st.angle + st.spinVel * dt) % 360;
            st.vernierAngle = (st.vernierAngle + st.spinVel * 0.35 * dt) % 360;
            st.spinVel *= Math.pow(0.14, dt);
          } else {
            st.vernierAngle = st.angle * 0.35;
          }
          st.pingLife = Math.max(0, st.pingLife - dt * 2.8);

          act.rotGroup.setAttribute('transform', `rotate(${st.angle.toFixed(1)} ${act.cx} ${act.cy})`);
          act.vernierGroup.setAttribute('transform', `rotate(${st.vernierAngle.toFixed(1)} ${act.cx} ${act.cy})`);

          const dir = st.dir || (st.spinVel >= 0 ? 1 : -1);
          const wakeDeg = Math.min(72, 22 + Math.abs(st.spinVel) * 0.25);
          act.trailArc.setAttribute('d', describeArc(act.cx, act.cy, act.r, dir >= 0 ? -wakeDeg : wakeDeg, 0));

          if (st.pingLife > 0) {
            const pProg = 1 - st.pingLife;
            act.pingRing.setAttribute('r', (act.r * (0.88 + pProg * 0.34)).toFixed(2));
            act.pingRing.setAttribute('opacity', (st.pingLife * 0.65).toFixed(2));
          } else {
            act.pingRing.setAttribute('opacity', '0');
          }
        } else if (st.kind === 'button') {
          const pProg = 1 - st.life;
          if (act.shape === 'round') {
            act.pulseShape.setAttribute('r', (act.r + 3 + pProg * 7).toFixed(2));
          } else {
            const pad = 3 + pProg * 6;
            act.pulseShape.setAttribute('x', (act.x - act.w / 2 - pad).toFixed(2));
            act.pulseShape.setAttribute('y', (act.y - act.h / 2 - pad).toFixed(2));
            act.pulseShape.setAttribute('width', (act.w + pad * 2).toFixed(2));
            act.pulseShape.setAttribute('height', (act.h + pad * 2).toFixed(2));
          }
        }
      }

      if (this._activityStates.size > 0) {
        this._activityRaf = requestAnimationFrame((ts) => this._tickActivity(ts));
      }
    }

    _updateHudReadout(controlId, { value, delta = 0, active = true }) {
      const ctrl = this._ctrlDefs.get(controlId);
      if (!ctrl) return;
      const color = this._colors.get(controlId) || ctrl.defaultColor || '#84cc16';
      const role = this._roleLabels.get(controlId) || ctrl.label || controlId;
      let msg = '';
      if (ctrl.type === 'encoder' || ctrl.type === 'jog') {
        const dStr = `${delta >= 0 ? '+' : ''}${delta.toFixed(2)}`;
        msg = `${role} · Δ${dStr}`;
        if (this._svgActiveReadout) this._svgActiveReadout.textContent = `${(ctrl.label || controlId).toUpperCase()} Δ${dStr}`;
      } else if (ctrl.type === 'button') {
        msg = `${role} · ${active ? 'ON' : 'OFF'}`;
        if (this._svgActiveReadout) this._svgActiveReadout.textContent = `${(ctrl.label || controlId).toUpperCase()} ${active ? 'ON' : 'OFF'}`;
      } else {
        const pct = `${Math.round(clamp01(value) * 100)}%`;
        msg = `${role} · ${pct}`;
        if (this._svgActiveReadout) this._svgActiveReadout.textContent = `${(ctrl.label || controlId).toUpperCase()} ${pct}`;
      }
      this._hudReadoutEl.textContent = msg;
      this._hudReadoutEl.style.color = color;
      if (this._svgActiveReadout) this._svgActiveReadout.setAttribute('fill', color);
    }

    _clientToSvg(clientX, clientY) {
      const ctm = this._svg?.getScreenCTM?.();
      if (!ctm) return { x: clientX, y: clientY };
      const pt = this._svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      return pt.matrixTransform(ctm.inverse());
    }

    _beginLearnHold(controlId) {
      if (this._learnControlId && this._learnControlId !== controlId) {
        this._endLearnHold(this._learnControlId);
      }
      this.setLearnControl(controlId);
      this._hudReadoutEl.textContent = `LEARN: move HW for ${controlId}`;
      this._hudReadoutEl.style.color = '#fb923c';
      if (this._svgActiveReadout) {
        this._svgActiveReadout.textContent = `LEARNING ${controlId.toUpperCase()}`;
        this._svgActiveReadout.setAttribute('fill', '#fb923c');
      }
      this.onLearnHold?.({ controlId, holding: true });
    }

    _endLearnHold(controlId) {
      if (this._learnControlId === controlId) {
        this.setLearnControl(null);
      }
      this.onLearnHold?.({ controlId, holding: false });
    }

    _handlePointerDown(ctrl, e) {
      if (e.button !== 0) return;
      e.preventDefault();

      if (this._learnArmed || (e.shiftKey && ctrl.type === 'button')) {
        this._beginLearnHold(ctrl.id);
        this._activeDrag = { ctrl, learnOnly: true, pointerId: e.pointerId };
        try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch (_) {}
        window.addEventListener('pointermove', this._onWinMove);
        window.addEventListener('pointerup', this._onWinUp);
        window.addEventListener('pointercancel', this._onWinUp);
        return;
      }

      const pt = this._clientToSvg(e.clientX, e.clientY);

      if (ctrl.type === 'button') {
        if (ctrl.id === 'select' && (this.schema.leds || []).length > 0) {
          this.setModeLeds((this._ledIndex + 1) % this.schema.leds.length);
        }
        if (ctrl.mode === 'toggle') {
          const next = !this._actives.get(ctrl.id);
          this._actives.set(ctrl.id, next);
          this._refreshControlVisual(ctrl.id);
          this._triggerActivity(ctrl.id, next ? 1 : -1);
          this._emit(ctrl.id, { value: next ? 1 : 0, delta: 0, active: next });
        } else {
          this._actives.set(ctrl.id, true);
          this._refreshControlVisual(ctrl.id);
          this._triggerActivity(ctrl.id, 1);
          this._emit(ctrl.id, { value: 1, delta: 0, active: true });
          this._activeDrag = { ctrl, pointerId: e.pointerId, isMomentaryBtn: true };
          window.addEventListener('pointerup', this._onWinUp);
          window.addEventListener('pointercancel', this._onWinUp);
        }
        return;
      }

      const startVal = this._values.get(ctrl.id) ?? (ctrl.defaultVal ?? 0.5);
      const startAngle = Math.atan2(pt.y - ctrl.y, pt.x - ctrl.x);

      if (ctrl.type === 'fader') {
        const half = (ctrl.h || 135) / 2;
        const relY = clamp01(1 - (pt.y - (ctrl.y - half)) / (ctrl.h || 135));
        this._values.set(ctrl.id, relY);
        this._refreshControlVisual(ctrl.id);
        this._triggerActivity(ctrl.id, relY - startVal || 0.2, true);
        this._emit(ctrl.id, { value: relY, delta: relY - startVal, active: true });
      } else if (ctrl.type === 'crossfader') {
        const half = (ctrl.w || 135) / 2;
        const relX = clamp01((pt.x - (ctrl.x - half)) / (ctrl.w || 135));
        this._values.set(ctrl.id, relX);
        this._refreshControlVisual(ctrl.id);
        this._triggerActivity(ctrl.id, relX - startVal || 0.2, true);
        this._emit(ctrl.id, { value: relX, delta: relX - startVal, active: true });
      } else if (ctrl.type === 'jog' || ctrl.type === 'encoder') {
        this._triggerActivity(ctrl.id, 0.4, true, this._angles.get(ctrl.id) || 0);
      } else if (ctrl.type === 'knob') {
        this._triggerActivity(ctrl.id, 0.4, true, -135 + startVal * 270);
      }

      this._activeDrag = {
        ctrl,
        pointerId: e.pointerId,
        startPt: pt,
        lastPt: pt,
        startVal: this._values.get(ctrl.id) ?? startVal,
        lastAngle: startAngle
      };

      try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch (_) {}
      window.addEventListener('pointermove', this._onWinMove);
      window.addEventListener('pointerup', this._onWinUp);
      window.addEventListener('pointercancel', this._onWinUp);
    }

    _handlePointerMove(e) {
      const drag = this._activeDrag;
      if (!drag || drag.learnOnly || drag.isMomentaryBtn) return;

      const { ctrl } = drag;
      const pt = this._clientToSvg(e.clientX, e.clientY);
      const fine = e.shiftKey ? 0.25 : 1.0;

      if (ctrl.type === 'knob') {
        const dy = drag.startPt.y - pt.y;
        const dx = pt.x - drag.startPt.x;
        const nextVal = clamp01(drag.startVal + ((dy + dx * 0.6) / 110) * fine);
        const prev = this._values.get(ctrl.id) ?? 0.5;
        if (Math.abs(nextVal - prev) > 1e-4) {
          this._values.set(ctrl.id, nextVal);
          this._refreshControlVisual(ctrl.id);
          this._triggerActivity(ctrl.id, (nextVal - prev) * 14, true, -135 + nextVal * 270);
          this._emit(ctrl.id, { value: nextVal, delta: nextVal - prev, active: true });
        }
      } else if (ctrl.type === 'fader') {
        const half = (ctrl.h || 135) / 2;
        const nextVal = clamp01(1 - (pt.y - (ctrl.y - half)) / (ctrl.h || 135));
        const prev = this._values.get(ctrl.id) ?? 0.5;
        if (Math.abs(nextVal - prev) > 1e-4) {
          this._values.set(ctrl.id, nextVal);
          this._refreshControlVisual(ctrl.id);
          this._triggerActivity(ctrl.id, (nextVal - prev) * 12, true);
          this._emit(ctrl.id, { value: nextVal, delta: nextVal - prev, active: true });
        }
      } else if (ctrl.type === 'crossfader') {
        const half = (ctrl.w || 135) / 2;
        const nextVal = clamp01((pt.x - (ctrl.x - half)) / (ctrl.w || 135));
        const prev = this._values.get(ctrl.id) ?? 0.5;
        if (Math.abs(nextVal - prev) > 1e-4) {
          this._values.set(ctrl.id, nextVal);
          this._refreshControlVisual(ctrl.id);
          this._triggerActivity(ctrl.id, (nextVal - prev) * 12, true);
          this._emit(ctrl.id, { value: nextVal, delta: nextVal - prev, active: true });
        }
      } else if (ctrl.type === 'encoder') {
        const dx = pt.x - drag.lastPt.x;
        const dy = drag.lastPt.y - pt.y;
        const moveAmt = (dy + dx * 0.75) * fine;
        if (Math.abs(moveAmt) > 0.2) {
          const delta = -(moveAmt / 85); // CW/Up -> negative Three.js delta
          const nextAng = ((this._angles.get(ctrl.id) || 0) + moveAmt * 3.2) % 360;
          this._angles.set(ctrl.id, nextAng);
          const nextVal = clamp01((this._values.get(ctrl.id) ?? 0.5) - delta * 0.5);
          this._values.set(ctrl.id, nextVal);
          this._refreshControlVisual(ctrl.id);
          this._triggerActivity(ctrl.id, moveAmt, true, nextAng);
          this._emit(ctrl.id, { value: nextVal, delta, active: true });
          drag.lastPt = pt;
        }
      } else if (ctrl.type === 'jog') {
        const rx = pt.x - ctrl.x;
        const ry = pt.y - ctrl.y;
        const dist = Math.hypot(rx, ry);
        let dAng = 0;
        if (dist >= 10) {
          const curAng = Math.atan2(ry, rx);
          dAng = curAng - drag.lastAngle;
          if (dAng > Math.PI) dAng -= Math.PI * 2;
          if (dAng < -Math.PI) dAng += Math.PI * 2;
          drag.lastAngle = curAng;
        } else {
          dAng = ((pt.x - drag.lastPt.x) + (drag.lastPt.y - pt.y)) * 0.025;
        }
        dAng *= fine;
        if (Math.abs(dAng) > 1e-4) {
          const delta = -dAng; // CW in SVG (+dAng) -> negative Three.js delta
          const nextAng = ((this._angles.get(ctrl.id) || 0) + (dAng * 180) / Math.PI) % 360;
          this._angles.set(ctrl.id, nextAng);
          this._refreshControlVisual(ctrl.id);
          this._triggerActivity(ctrl.id, dAng * 4, true, nextAng);
          this._emit(ctrl.id, { value: this._values.get(ctrl.id) ?? 0.5, delta, active: true });
          drag.lastPt = pt;
        }
      }
    }

    _handlePointerUp() {
      const drag = this._activeDrag;
      if (!drag) return;
      this._activeDrag = null;

      window.removeEventListener('pointermove', this._onWinMove);
      window.removeEventListener('pointerup', this._onWinUp);
      window.removeEventListener('pointercancel', this._onWinUp);

      if (drag.learnOnly) {
        this._endLearnHold(drag.ctrl.id);
        return;
      }

      const st = this._activityStates.get(drag.ctrl.id);
      if (st) {
        st.keepAlive = false;
        st.lockedToPlatter = false;
      }

      if (drag.isMomentaryBtn) {
        this._actives.set(drag.ctrl.id, false);
        this._refreshControlVisual(drag.ctrl.id);
      }
    }

    _handleWheel(ctrl, e) {
      if (ctrl.type === 'button') return;
      e.preventDefault();
      const dir = e.deltaY < 0 ? 1 : -1;
      const step = (e.shiftKey ? 0.01 : 0.04) * dir;

      if (ctrl.type === 'encoder' || ctrl.type === 'jog') {
        const delta = -step * 2.2;
        const nextAng = ((this._angles.get(ctrl.id) || 0) + dir * (e.shiftKey ? 8 : 22)) % 360;
        this._angles.set(ctrl.id, nextAng);
        const nextVal = clamp01((this._values.get(ctrl.id) ?? 0.5) + step);
        this._values.set(ctrl.id, nextVal);
        this._refreshControlVisual(ctrl.id);
        this._triggerActivity(ctrl.id, dir, false, nextAng);
        this._emit(ctrl.id, { value: nextVal, delta, active: true });
      } else {
        const prev = this._values.get(ctrl.id) ?? 0.5;
        const next = clamp01(prev + step);
        if (Math.abs(next - prev) > 1e-5) {
          this._values.set(ctrl.id, next);
          this._refreshControlVisual(ctrl.id);
          this._triggerActivity(ctrl.id, dir, false, ctrl.type === 'knob' ? (-135 + next * 270) : null);
          this._emit(ctrl.id, { value: next, delta: next - prev, active: true });
        }
      }
    }

    _emit(controlId, { value, delta = 0, active = true }) {
      this._updateHudReadout(controlId, { value, delta, active });
      this.onControl?.({
        controlId,
        value,
        delta,
        active,
        source: '2d'
      });
    }

    applyColorProfile({ targetId = '', profile = null, colorMap = {}, buttonOverrides = {} } = {}) {
      this._targetId = targetId || '';
      this._targetTitle = profile?.label || (targetId ? targetId.toUpperCase() : this.schema.name);
      this._buttonOverrides = buttonOverrides || {};

      this._mappedSet.clear();
      this._roleLabels.clear();
      this._fullLabels.clear();

      for (const item of (profile?.items || [])) {
        if (!item?.id) continue;
        this._mappedSet.add(item.id);
        this._fullLabels.set(item.id, item.label || item.id);
        this._roleLabels.set(item.id, item.shortLabel || shortenRoleLabel(item.label, item.id));
        if (item.color) this._colors.set(item.id, item.color);
      }

      for (const [id, hex] of Object.entries(colorMap || {})) {
        if (hex) {
          this._mappedSet.add(id);
          this._colors.set(id, hex);
        }
      }

      for (const [bId, ov] of Object.entries(this._buttonOverrides)) {
        if (ov && ov.actionId && ov.actionId !== 'auto') {
          this._mappedSet.add(bId);
          this._roleLabels.set(bId, ov.shortLabel || ov.actionId);
          this._fullLabels.set(bId, `Custom: ${ov.label || ov.actionId}`);
        }
      }

      if (this._svgTargetText) {
        const shortTarget = this._targetId ? `TARGET: ${this._targetId.toUpperCase()}` : this._targetTitle.toUpperCase();
        this._svgTargetText.textContent = shortTarget;
      }

      this._refreshAllVisuals();
    }

    setControlColor(controlId, hexColor) {
      if (!hexColor) return;
      this._colors.set(controlId, hexColor);
      this._mappedSet.add(controlId);
      this._refreshControlVisual(controlId);
    }

    getColorMap() {
      const out = {};
      for (const [id, col] of this._colors.entries()) out[id] = col;
      return out;
    }

    setControlValue(controlId, value, { silent = true } = {}) {
      const ctrl = this._ctrlDefs.get(controlId);
      if (!ctrl) return;
      const v = clamp01(value);
      const prev = this._values.get(controlId) ?? (ctrl.defaultVal ?? 0.5);
      const diff = v - prev;
      this._values.set(controlId, v);

      if (ctrl.type === 'encoder' || ctrl.type === 'jog') {
        if (Math.abs(diff) > 1e-4) {
          this._angles.set(controlId, ((this._angles.get(controlId) || 0) + diff * 360) % 360);
        }
      }

      this._refreshControlVisual(controlId);

      if (Math.abs(diff) > 1e-4) {
        const lockAng = ctrl.type === 'knob' ? (-135 + v * 270) : null;
        this._triggerActivity(controlId, diff * 14, false, lockAng);
        if (silent) this._updateHudReadout(controlId, { value: v, delta: diff, active: true });
      }

      if (!silent) {
        this._emit(controlId, { value: v, delta: diff, active: true });
      }
    }

    setControlActive(controlId, active, { pulse = true } = {}) {
      if (!this._ctrlDefs.has(controlId)) return;
      const prev = Boolean(this._actives.get(controlId));
      const next = Boolean(active);
      this._actives.set(controlId, next);
      this._refreshControlVisual(controlId);
      if (pulse && (next || prev !== next)) {
        this._triggerActivity(controlId, next ? 1 : -1);
        this._updateHudReadout(controlId, { value: next ? 1 : 0, delta: 0, active: next });
      }
    }

    setControlState(controlId, state = {}) {
      if (!this._ctrlDefs.has(controlId)) return;
      if (state.value !== undefined) this._values.set(controlId, clamp01(state.value));
      if (state.active !== undefined) this._actives.set(controlId, Boolean(state.active));
      if (state.color) {
        this._colors.set(controlId, state.color);
        this._mappedSet.add(controlId);
      }
      if (state.roleLabel !== undefined) this._roleLabels.set(controlId, state.roleLabel);
      if (state.fullLabel !== undefined) this._fullLabels.set(controlId, state.fullLabel);
      if (state.hubText !== undefined) {
        const view = this._ctrlViews.get(controlId);
        if (view?.hubText) view.hubText.textContent = state.hubText;
      }
      this._refreshControlVisual(controlId);
    }

    pulseControl(controlId, threeDeltaRad = 0, keepAlive = false) {
      const ctrl = this._ctrlDefs.get(controlId);
      if (!ctrl) return;
      const d = Number(threeDeltaRad) || 0;
      let nextAng = this._angles.get(controlId) || 0;
      if (ctrl.type === 'encoder' || ctrl.type === 'jog') {
        // Three.js rotation.y negative = CW; SVG rotate positive = CW
        const degStep = -d * (180 / Math.PI);
        nextAng = (nextAng + degStep) % 360;
        this._angles.set(controlId, nextAng);
        this._refreshControlVisual(controlId);
      }
      this._triggerActivity(controlId, -d * 4 || 0.5, keepAlive, nextAng);
      this._updateHudReadout(controlId, {
        value: this._values.get(controlId) ?? 0.5,
        delta: d,
        active: true
      });
    }

    _refreshAllVisuals() {
      for (const id of this._ctrlDefs.keys()) {
        this._refreshControlVisual(id);
      }
    }

    _refreshControlVisual(id) {
      const view = this._ctrlViews.get(id);
      if (!view) return;
      const { ctrl } = view;
      const val = this._values.get(id) ?? (ctrl.defaultVal ?? 0.5);
      const active = Boolean(this._actives.get(id));
      const ang = this._angles.get(id) || 0;
      const isMapped = this._mappedSet.size === 0 || this._mappedSet.has(id);
      const color = this._colors.get(id) || ctrl.defaultColor || '#38bdf8';
      const role = this._roleLabels.get(id) || '';
      const full = this._fullLabels.get(id) || ctrl.label || id;
      const isLearning = this._learnControlId === id;

      view.titleEl.textContent = role ? `${ctrl.label} — ${full}` : `${ctrl.label} (Unassigned in current target)`;
      view.root.setAttribute('opacity', isMapped || isLearning ? '1' : '0.45');
      if (view.learnRing) view.learnRing.setAttribute('opacity', isLearning ? '1' : '0');

      if (view.activity) {
        if (view.activity.kind === 'rotary') {
          view.activity.segRing.setAttribute('stroke', color);
          view.activity.vernierRing.setAttribute('stroke', color);
          view.activity.pingRing.setAttribute('stroke', color);
          view.activity.comet.setAttribute('stroke', color);
        } else if (view.activity.kind === 'slider') {
          view.activity.capHalo.setAttribute('stroke', color);
        } else if (view.activity.kind === 'button') {
          view.activity.pulseShape.setAttribute('stroke', color);
        }
      }

      if (ctrl.type === 'knob') {
        const { x, y, r = 17 } = ctrl;
        const deg = -135 + val * 270;
        const startDeg = ctrl.bipolar ? 0 : -135;
        view.ringVal.setAttribute('d', describeArc(x, y, r + 3.5, startDeg, deg));
        view.ringVal.setAttribute('stroke', color);
        view.cap.setAttribute('stroke', isMapped ? color : '#334155');
        view.pointer.setAttribute('transform', `rotate(${deg.toFixed(1)} ${x} ${y})`);
        view.pointer.setAttribute('stroke', isMapped ? '#f8fafc' : '#94a3b8');
        view.roleText.textContent = role;
        view.roleText.setAttribute('fill', isMapped ? color : '#64748b');
      } else if (ctrl.type === 'encoder') {
        const { x, y } = ctrl;
        view.halo.setAttribute('stroke', color);
        view.halo.setAttribute('opacity', isMapped ? '0.88' : '0.26');
        view.cap.setAttribute('stroke', isMapped ? color : '#334155');
        view.tickGroup.setAttribute('transform', `rotate(${ang.toFixed(1)} ${x} ${y})`);
        view.roleText.textContent = role || ctrl.label;
        view.roleText.setAttribute('fill', isMapped ? color : '#64748b');
      } else if (ctrl.type === 'fader') {
        const { x, y, h = 135 } = ctrl;
        const half = h / 2;
        const cy = y + half - val * h;
        const barH = Math.max(2, val * h);
        view.fillBar.setAttribute('y', (y + half - barH).toFixed(2));
        view.fillBar.setAttribute('height', barH.toFixed(2));
        view.fillBar.setAttribute('fill', color);
        view.thumb.setAttribute('transform', `translate(0 ${(cy - y).toFixed(2)})`);
        view.thumbLine.setAttribute('stroke', color);
        view.thumbRect.setAttribute('stroke', isMapped ? color : '#475569');
        view.roleText.textContent = role || ctrl.label;
        view.roleText.setAttribute('fill', isMapped ? color : '#64748b');
      } else if (ctrl.type === 'crossfader') {
        const { x, y, w = 135 } = ctrl;
        const half = w / 2;
        const cx = x - half + val * w;
        const barX = Math.min(x, cx);
        const barW = Math.max(2, Math.abs(cx - x));
        view.fillBar.setAttribute('x', barX.toFixed(2));
        view.fillBar.setAttribute('width', barW.toFixed(2));
        view.fillBar.setAttribute('fill', color);
        view.thumb.setAttribute('transform', `translate(${(cx - x).toFixed(2)} 0)`);
        view.thumbLine.setAttribute('stroke', color);
        view.thumbRect.setAttribute('stroke', isMapped ? color : '#475569');
        view.roleText.textContent = role || ctrl.label;
        view.roleText.setAttribute('fill', isMapped ? color : '#64748b');
      } else if (ctrl.type === 'jog') {
        const { x, y } = ctrl;
        view.ledRing.setAttribute('stroke', color);
        view.ledRing.setAttribute('opacity', isMapped ? '0.28' : '0.12');
        view.jogMarker.setAttribute('stroke', color);
        view.jogSpoke.setAttribute('stroke', color);
        view.jogCross.setAttribute('stroke', color);
        view.platter.setAttribute('transform', `rotate(${ang.toFixed(1)} ${x} ${y})`);
        view.roleText.textContent = role || ctrl.label;
        view.roleText.setAttribute('fill', isMapped ? color : '#64748b');
      } else if (ctrl.type === 'button') {
        const ov = this._buttonOverrides?.[id];
        const hasOv = Boolean(ov && ov.actionId && ov.actionId !== 'auto');
        view.body.setAttribute('stroke', hasOv ? '#fbbf24' : color);
        view.body.setAttribute('fill', active ? color : '#111a2c');
        view.body.setAttribute('fill-opacity', active ? '0.30' : '1');
        if (ctrl.shape === 'round') {
          view.ledBar.setAttribute('stroke', active ? '#ffffff' : (hasOv ? '#fbbf24' : color));
        } else {
          view.ledBar.setAttribute('fill', active ? '#ffffff' : (hasOv ? '#fbbf24' : color));
        }
        view.ledBar.setAttribute('opacity', active ? '1' : (isMapped ? '0.72' : '0.25'));
        view.hwText.setAttribute('fill', active ? '#ffffff' : '#e2e8f0');
        view.overrideDot.setAttribute('opacity', hasOv ? '1' : '0');
        view.roleText.textContent = role || '';
        view.roleText.setAttribute('fill', hasOv ? '#fbbf24' : (isMapped ? color : '#64748b'));
        if (active) view.root.setAttribute('filter', `url(#${this._glowFilterId})`);
        else view.root.removeAttribute('filter');
      }
    }

    destroy() {
      if (this._activityRaf) {
        cancelAnimationFrame(this._activityRaf);
        this._activityRaf = 0;
      }
      window.removeEventListener('pointermove', this._onWinMove);
      window.removeEventListener('pointerup', this._onWinUp);
      window.removeEventListener('pointercancel', this._onWinUp);
      this._activityStates.clear();
      this.container.innerHTML = '';
    }
  }

  MidiSurface2D._nextUid = 0;
  MidiSurface2D.SCHEMAS = SCHEMAS;
  MidiSurface2D.compileProfile = compileHardwareProfileToSvg;
  global.MidiSurface2D = MidiSurface2D;
  if (typeof module !== 'undefined' && module.exports) module.exports = MidiSurface2D;
})(typeof globalThis !== 'undefined' ? globalThis : window);