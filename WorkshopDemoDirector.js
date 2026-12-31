/**
 * WorkshopDemoDirector — Continuous-spline cinema director, real pianoroll player
 * (Chappell Roan "The Subway" woLfAvD5iXI.txt), wall-knockout alpha WebP exporter,
 * and 0.25× YouTube sync controller for the Cyberpunk Workshop.
 */
class WorkshopDemoDirector {
  constructor(workshop) {
    this.w = workshop;
    this.recorder = null;
    this.chapters = [];
    this.selectedIds = new Set();

    // Continuous master camera spline (zero jumps, zero dead stops!)
    this._masterStops = [];
    this._posCurve = null;
    this._tgtCurve = null;
    this._totalDurationSec = 118;
    this._globalTimeSec = 0;

    // Live preview state
    this._previewActive = false;
    this._previewPaused = false;
    this._previewRaf = null;
    this._previewLastTs = 0;
    this._previewChapterIdx = -1;
    this._previewHudEl = null;
    this._previewKeyHandler = null;
    this._titleOverlayEl = null;

    // Chrome & scene restore state
    this._hiddenElements = [];
    this._savedControlsEnabled = true;
    this._savedWorkshopState = null;
    this._savedRendererClearAlpha = 1;
    this._savedSceneBg = null;

    // Wall-knockout & alpha mode
    this.wallKnockoutEnabled = true;
    this.alphaWebPMode = true;
    this._knockoutActive = false;
    this._hiddenForKnockout = [];

    // Real song state ("The Subway" woLfAvD5iXI @ 55%+)
    this._songClockMs = 0;
    this._songStartOffsetMs = 0;
    this._songLoadedId = null;
    this._pianoNotes = [];
    this._pianoLoopMs = 18000;
    this._activePianoKeys = new Set();
    this._songMeta = {
      title: 'CHAPPELL ROAN • THE SUBWAY',
      artist: 'woLfAvD5iXI (55%+)',
      splitOn: false,
      splitMethod: 'off',
      transpose: 0,
      instL: 'warm_pad',
      instR: 'acoustic_grand_piano',
      fxMode: 'neon',
      flowDeg: 0,
      bpm: 120
    };

    // Monitor visualizer (used when NOT using alpha wall-knockout)
    this._monitorCanvas = null;
    this._monitorTex = null;
    this._monitorMat = null;
    this._origMonitorMat = null;
    this._lastMonitorPaintMs = -1000;

    // Active P&P training cue timer
    this._ppPulseTimer = 0;
    this._ppStepIdx = 0;

    // Cached teacup / gears / robot state
    this._teacupOrigParams = null;
    this._dialog = null;
  }

  _ensureRecorder() {
    if (!this.recorder && typeof globalThis.CinemaFrameRecorder !== 'undefined') {
      this.recorder = new globalThis.CinemaFrameRecorder({
        appName: 'Workshop',
        dbName: 'WorkshopCinemaDB',
        pickerId: 'workshop-cinema-frames',
        width: 1280,
        height: 720,
        fps: 30,
        quality: 0.90,
        setChrome: (vis) => this._setChrome(vis)
      });
    }
    return this.recorder;
  }

  // ---- Easing Helpers ----
  static clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  static smooth(v) { const u = WorkshopDemoDirector.clamp01(v); return u * u * (3 - 2 * u); }
  static smoother(v) { const u = WorkshopDemoDirector.clamp01(v); return u * u * u * (u * (u * 6 - 15) + 10); }
  static seg(u, a, b) { return WorkshopDemoDirector.smoother((u - a) / Math.max(1e-5, b - a)); }
  static lerp(a, b, t) { return a + (b - a) * t; }

  /**
   * Registers the master continuous camera spline & chapter time windows.
   * Each stop: { t: globalSeconds, pos: [x,y,z], target: [x,y,z], fov?: num, light?: num }
   */
  setTimeline(chapters = [], masterStops = []) {
    this.chapters = Array.isArray(chapters) ? chapters : [];
    if (!this.selectedIds.size) {
      this.chapters.forEach((c) => this.selectedIds.add(c.id));
    }

    const THREE = this.w?.app?.THREE;
    this._masterStops = Array.isArray(masterStops)
      ? [...masterStops].sort((a, b) => a.t - b.t)
      : [];

    if (this._masterStops.length >= 2) {
      this._totalDurationSec = this._masterStops[this._masterStops.length - 1].t;
    } else {
      this._totalDurationSec = this.chapters.reduce((a, c) => a + (c.durationSec || 10), 0);
    }

    if (THREE && this._masterStops.length >= 2) {
      const posPts = this._masterStops.map((s) => new THREE.Vector3(s.pos[0], s.pos[1], s.pos[2]));
      const tgtPts = this._masterStops.map((s) => new THREE.Vector3(s.target[0], s.target[1], s.target[2]));
      this._posCurve = new THREE.CatmullRomCurve3(posPts, false, 'centripetal', 0.5);
      this._tgtCurve = new THREE.CatmullRomCurve3(tgtPts, false, 'centripetal', 0.5);
    }
    return this.chapters;
  }

  /**
   * Maps global time `tSec` into normalized spline parameter preserving exact stop timestamps!
   * Guarantees smooth non-linear pacing (slow around heroes, gliding between rooms) with ZERO jumps.
   */
  _timeToCurveU(tSec) {
    const stops = this._masterStops;
    const n = stops.length;
    if (n < 2) return 0;
    const clampedT = Math.max(stops[0].t, Math.min(stops[n - 1].t, tSec));
    for (let i = 0; i < n - 1; i++) {
      const a = stops[i];
      const b = stops[i + 1];
      if (clampedT >= a.t && clampedT <= b.t) {
        const segFrac = (clampedT - a.t) / Math.max(1e-5, b.t - a.t);
        const eased = segFrac; // already shaped by centripetal spacing & stop density
        return (i + eased) / (n - 1);
      }
    }
    return 1;
  }

  evalMasterCamera(tSec) {
    const stops = this._masterStops;
    if (!stops.length || !this._posCurve || !this._tgtCurve) return;
    const u = this._timeToCurveU(tSec);
    const pos = this._posCurve.getPoint(u);
    const tgt = this._tgtCurve.getPoint(u);

    // Smoothly interpolate fov & lightLevel across stop timestamps
    let fov = 50;
    let light = null;
    const n = stops.length;
    for (let i = 0; i < n - 1; i++) {
      const a = stops[i], b = stops[i + 1];
      if (tSec >= a.t && tSec <= b.t) {
        const f = WorkshopDemoDirector.smoother((tSec - a.t) / Math.max(1e-5, b.t - a.t));
        fov = WorkshopDemoDirector.lerp(a.fov ?? 50, b.fov ?? 50, f);
        if (a.light !== undefined && b.light !== undefined) {
          light = WorkshopDemoDirector.lerp(a.light, b.light, f);
        }
        break;
      }
    }
    if (tSec >= stops[n - 1].t) {
      fov = stops[n - 1].fov ?? 50;
      light = stops[n - 1].light ?? null;
    }

    this.setCamera([pos.x, pos.y, pos.z], [tgt.x, tgt.y, tgt.z], fov);
    if (light !== null) {
      this.w.setWorkshopLightLevel?.(light);
    }
  }

  setCamera(pos, target, fov = null) {
      const cam = this.w?.app?.camera;
      const ctrl = this.w?.app?.controls;
      if (!cam) return;
      cam.position.set(pos[0], pos[1], pos[2]);
      if (ctrl?.target) ctrl.target.set(target[0], target[1], target[2]);
      cam.lookAt(target[0], target[1], target[2]);

      // Auto-lower near plane strictly when shooting extreme macros (<0.35m) so nothing clips
      const dist = Math.hypot(pos[0] - target[0], pos[1] - target[1], pos[2] - target[2]);
      const wantNear = dist < 0.35 ? 0.01 : 0.08;
      let projDirty = false;
      if (Math.abs(cam.near - wantNear) > 0.002) {
        cam.near = wantNear;
        projDirty = true;
      }
      if (fov !== null && Number.isFinite(fov) && Math.abs(cam.fov - fov) > 0.05) {
        cam.fov = fov;
        projDirty = true;
      }
      if (projDirty) cam.updateProjectionMatrix();
      cam.updateMatrixWorld(true);
      if (this.w?.workshopScene?.updateAutoCutaway && this.w?._workshopSettings?.autoCutaway !== false && !this._knockoutActive) {
        this.w.workshopScene.updateAutoCutaway(cam.position, this.w._workshopSettings.layers);
      }
    }
  localToWorldArr(obj, lx, ly, lz, fallback = [0, 1, 0]) {
    const THREE = this.w?.app?.THREE;
    if (!obj || !THREE) return fallback;
    obj.updateMatrixWorld(true);
    const v = new THREE.Vector3(lx, ly, lz).applyMatrix4(obj.matrixWorld);
    return [v.x, v.y, v.z];
  }

  getObjectCenterArr(obj, fallback = [0, 1, 0]) {
    const THREE = this.w?.app?.THREE;
    if (!obj || !THREE) return fallback;
    obj.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(obj);
    if (b.isEmpty()) {
      const wp = new THREE.Vector3();
      obj.getWorldPosition(wp);
      return [wp.x, wp.y, wp.z];
    }
    const c = b.getCenter(new THREE.Vector3());
    return [c.x, c.y, c.z];
  }

  // ---- Real Pianoroll Loader (Chappell Roan - "The Subway" woLfAvD5iXI.txt) ----
  static parsePianorollText(text) {
    if (!text || typeof text !== 'string') return null;
    const lines = text.split(/\r?\n/);
    let inEvents = false;
    let curMs = 0;
    const notes = [];
    const timedEvents = [];
    const re = /^(\d+)m(\d+)d(\d+)v(\d+)/;

    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith('----')) {
        inEvents = /timedEvents/i.test(line);
        continue;
      }
      if (!inEvents) continue;
      const m = re.exec(line);
      if (!m) continue;
      const delta = parseInt(m[1], 10);
      const mc = parseInt(m[2], 10);
      const dur = Math.max(80, parseInt(m[3], 10));
      const vel = parseInt(m[4], 10);
      curMs += delta;
      // Split lower accompaniment vs upper melody for visual dual-color GlowTunes clarity
      const tr = mc < 60 ? 1 : 0;
      const ev = { type: 'note', mc, time: curMs, dur, tr, vel };
      timedEvents.push(ev);
      notes.push({ mc, baseMc: mc, startMs: curMs, endMs: curMs + dur, tr, evRef: ev });
    }
    if (!notes.length) return null;
    const totalMs = notes.reduce((acc, n) => Math.max(acc, n.endMs), 1000);
    return { notes, timedEvents, totalMs };
  }

  async loadRealSong(videoId = 'woLfAvD5iXI', opts = {}) {
    const startFrac = opts.startFrac !== undefined ? opts.startFrac : 0.55;
    const piano = this.w?.workshopScene?.piano;
    if (!piano) return false;

    let parsed = null;
    try {
      const url = this.w._resolveCrossAppUrl(`pianorolls/${videoId}.txt`);
      const res = await fetch(url);
      if (res.ok) {
        const txt = await res.text();
        parsed = WorkshopDemoDirector.parsePianorollText(txt);
      }
    } catch (e) {}

    if (!parsed) {
      console.warn('[WorkshopDemoDirector] Falling back to built-in chord progression for', videoId);
      parsed = this.buildFallbackSong();
    }

    this._songLoadedId = videoId;
    this._pianoNotes = parsed.notes;
    this._pianoLoopMs = parsed.totalMs;
    this._songStartOffsetMs = Math.round(parsed.totalMs * Math.max(0, Math.min(0.92, startFrac)));
    this._songClockMs = this._songStartOffsetMs;
    this._activePianoKeys.clear();
    this._songMeta.transpose = 0;
    this._songMeta.splitOn = Boolean(opts.splitOn !== false);
    this._songMeta.splitMethod = this._songMeta.splitOn ? 'smart' : 'off';
    this._songMeta.title = videoId === 'woLfAvD5iXI' ? 'CHAPPELL ROAN • THE SUBWAY' : `GLOWTUNES • ${videoId}`;
    this._songMeta.artist = `${videoId} (${Math.round(startFrac * 100)}%+)`;

    piano.stopDemo?.();
    piano.turnOffAllNotes?.();
    if (piano.fallingNotes) {
      piano.fallingNotes.setEnabled(true);
      piano.fallingNotes.setVeq({ timedEvents: parsed.timedEvents });
      piano.fallingNotes.setHeightFeet?.(opts.heightFeet || 7.2);
      piano.fallingNotes.setTimeScale?.(opts.timeScale || 0.72);
    }
    return true;
  }

  buildFallbackSong() {
    const leadIn = 600, bar = 1500;
    const chords = [
      [0, [50, 53, 58], 1400], [1, [50, 53, 58], 1400], [2, [50, 53, 55, 58], 1400],
      [3, [44, 51, 56], 1400], [4, [48, 55, 58], 1400], [5, [46, 53, 57], 1400]
    ];
    const mel = [
      [0.1, 74, 380], [0.4, 77, 420], [0.8, 74, 360], [1.1, 70, 420], [1.5, 74, 480],
      [2.1, 77, 450], [2.5, 79, 450], [3.1, 77, 420], [3.5, 74, 420], [4.1, 72, 480],
      [4.5, 74, 480], [5.1, 77, 680]
    ];
    const notes = [], timedEvents = [];
    for (const [b, arr, d] of chords) {
      arr.forEach((mc) => {
        const s = leadIn + b * bar;
        const ev = { type: 'note', mc, time: s, dur: d, tr: 1 };
        timedEvents.push(ev);
        notes.push({ mc, baseMc: mc, startMs: s, endMs: s + d, tr: 1, evRef: ev });
      });
    }
    for (const [b, mc, d] of mel) {
      const s = leadIn + b * bar;
      const ev = { type: 'note', mc, time: s, dur: d, tr: 0 };
      timedEvents.push(ev);
      notes.push({ mc, baseMc: mc, startMs: s, endMs: s + d, tr: 0, evRef: ev });
    }
    return { notes, timedEvents, totalMs: leadIn + 6.2 * bar };
  }

  seekSongFraction(frac = 0.55) {
    if (!this._pianoLoopMs) return;
    this._songClockMs = Math.round(this._pianoLoopMs * Math.max(0, Math.min(0.95, frac)));
  }

  setSongTranspose(semitones = 0) {
    const piano = this.w?.workshopScene?.piano;
    const semi = Math.max(-12, Math.min(12, Math.round(semitones)));
    if (semi === this._songMeta.transpose) return semi;
    this._songMeta.transpose = semi;
    for (const n of this._pianoNotes) {
      const shifted = n.baseMc + semi;
      n.mc = shifted;
      if (n.evRef) n.evRef.mc = shifted;
    }
    if (piano?.fallingNotes) {
      piano.fallingNotes._lastArpSig = '__tr_' + semi + '_' + Math.random();
    }
    this.setPianoPanelDisplay(`TR ${semi >= 0 ? '+' : ''}${semi}`, this._songMeta.splitOn ? 'SPLIT ON' : 'FULL KEY');
    return semi;
  }

  setSongSplit(on, method = 'smart') {
    const isOn = Boolean(on);
    this._songMeta.splitOn = isOn;
    this._songMeta.splitMethod = isOn ? method : 'off';
    globalThis.arpEnabled = isOn && method === 'arp';
    globalThis.arpGlobalSpread = isOn ? 115 : 0;
    globalThis.arpGlobalLenFactor = 0.85;
    globalThis.arpPattern = [0, 1, 2];
    this.setPianoPanelDisplay(isOn ? (method === 'arp' ? 'ARP ON' : 'SPLIT ON') : 'MERGED', `TR ${this._songMeta.transpose >= 0 ? '+' : ''}${this._songMeta.transpose}`);
    return isOn;
  }

  setPianoPanelDisplay(line1, line2) {
    const piano = this.w?.workshopScene?.piano;
    if (!piano) return;
    if (piano._panelModel?.display) piano._panelModel.display.lines = [line1, line2];
    piano._panelBuilder?.setDisplayText?.(line1, line2);
  }

  pulsePianoPanelControl(id, opts = {}) {
    const piano = this.w?.workshopScene?.piano;
    if (!piano?._panelModel || !piano?._panelBuilder) return;
    const ctrl = piano._panelModel.getControl?.(id);
    if (ctrl) {
      if (opts.lit !== undefined) piano._panelModel.setButtonLit?.(id, Boolean(opts.lit));
      if (opts.pressed !== undefined) piano._panelModel.setButtonPressed?.(id, Boolean(opts.pressed));
      if (opts.value !== undefined) piano._panelModel.setValue?.(id, Math.max(0, Math.min(1, opts.value)));
      piano._panelBuilder.syncButton?.(id);
      piano._panelBuilder.syncKnob?.();
      piano._panelBuilder.syncFader?.();
      piano._panelBuilder.syncWheel?.(id);
    }
    if (opts.highlight !== undefined) {
      piano._panelBuilder.setHighlightedControl?.(id, Boolean(opts.highlight));
    }
    if (opts.line1 !== undefined || opts.line2 !== undefined) {
      this.setPianoPanelDisplay(opts.line1 || 'PIANO3D', opts.line2 || '');
    }
  }

  stepPianoSong(dtSec) {
    const piano = this.w?.workshopScene?.piano;
    if (!piano || !this._pianoNotes.length) return;
    const loopMs = Math.max(2000, this._pianoLoopMs || 14000);
    this._songClockMs = (this._songClockMs + dtSec * 1000) % loopMs;
    const nowMs = this._songClockMs;

    const shouldBeOn = new Set();
    for (const n of this._pianoNotes) {
      if (n.startMs <= nowMs && n.endMs > nowMs && n.mc >= piano.minMidi && n.mc <= piano.maxMidi) {
        shouldBeOn.add(n.mc);
      }
    }
    for (const mc of Array.from(this._activePianoKeys)) {
      if (!shouldBeOn.has(mc)) {
        piano.toggleNoteDisplay(mc, false);
        this._activePianoKeys.delete(mc);
      }
    }
    for (const mc of shouldBeOn) {
      if (!this._activePianoKeys.has(mc)) {
        piano.toggleNoteDisplay(mc, true);
        this._activePianoKeys.add(mc);
      }
    }
    if (piano.fallingNotes) {
      piano.fallingNotes.update(nowMs, dtSec);
    }
  }

  setWallKnockout(enabled, opts = {}) {
      this.setStageVoidProgress(enabled ? 1 : 0, { showLiveYouTube: opts.showLiveYouTube !== false });
    }
  // ---- Deterministic World Stepper (includes Samba FBX retargeting & Piano lid-first update!) ----
  stepWorld(dtSec = 1 / 30, opts = {}) {
    const dt = Math.min(0.1, Math.max(0.001, dtSec));
    const ws = this.w?.workshopScene;
    if (ws) {
      ws.holoTree?.update?.(dt);
      ws.holoFireplace?.update?.(dt);
      ws.espressoMachine?.update?.(dt);
      ws.studioMonitor?.update?.(dt);
      ws._workshopManipulator?.update?.(dt);
      ws._updateLuxoTracking?.(dt);
      ws.teslaFX?.update?.(dt);
      if (Array.isArray(ws.teacups)) {
        for (const tc of ws.teacups) tc?.update?.(dt);
      }
      globalThis.WorkshopRoomLayout?.updateAnimatedProps?.(ws, dt);

      const piano = ws.piano;
      if (piano) {
        // Call piano.update(dt) directly — uses lid-first clearance sequencing & skips double-demo since _demoState is null
        piano.update(dt);
        if (opts.stepPianoSong) {
          this.stepPianoSong(dt);
        }
      }
    }

    this.w?._embeddedMachine?._updateAnimations?.();
    this.w?._propStudio?.update?.(dt);
    this.w?._gearsExhibit?.step?.(dt);
    this.w?._microphone3D?.update?.(dt);
    this.w?._raycaster?._interactor?.update?.(dt);

    // Step Samba animation mixer + FULL bone retargeting deterministically!
    if (this.w?._humans) {
      for (const h of Object.values(this.w._humans)) {
        if (!h) continue;
        if (h.fbxExplorer && typeof h.fbxExplorer._onFrame === 'function') {
          h.fbxExplorer._onFrame(dt);
        } else if (h.mixer) {
          h.mixer.update(dt);
        }
      }
    }

    if (opts.paintMonitor !== false && !this._knockoutActive) {
      this.paintGlowTunesMonitor(this._songClockMs / 1000, this._activePianoKeys.size);
    }
  }

  // ---- Safe-Range Teacup Morph (keeps handle firmly attached!) ----
  applySafeTeacupMorph(u, wireframe = false) {
    const tc = this.w?.workshopScene?.teacups?.[0];
    if (!tc || typeof tc.setParams !== 'function') return;
    if (!this._teacupOrigParams) {
      this._teacupOrigParams = { ...tc.params };
    }
    const w = Math.sin(u * Math.PI * 2);
    const w2 = Math.cos(u * Math.PI * 2);
    // Conservative ranges so handle stays cleanly embedded into the cup wall
    tc.setParams({
      cupHeight: 1.05 + w * 0.22,
      cupRadius: 0.65 + w2 * 0.08,
      cupSquareness: 0.22 + (0.5 + 0.5 * w) * 0.52,
      bulgeScale: 0.94 + w2 * 0.07,
      wireframe: Boolean(wireframe)
    });
  }

  restoreTeacup() {
    const tc = this.w?.workshopScene?.teacups?.[0];
    if (tc && this._teacupOrigParams && typeof tc.setParams === 'function') {
      tc.setParams({ ...this._teacupOrigParams, wireframe: false });
    }
    this._teacupOrigParams = null;
  }

  // ---- Active Pleasure & Pain Learning Loop ----
  stepPleasureAndPainActivity(dtSec) {
    const m = this.w?._embeddedMachine;
    if (!m) return;
    this._ppPulseTimer += dtSec;
    if (this._ppPulseTimer >= 0.85) {
      this._ppPulseTimer = 0;
      const seq = this._ppStepIdx % 5;
      this._ppStepIdx++;
      if (seq === 0 || seq === 2) m.triggerHighlightSequence?.();
      else if (seq === 1 || seq === 4) m.rewardPunish?.(true);
      else m.rewardPunish?.(false);
    }
  }

  // ---- Ensure Samba Dance is actually loaded & running ----
  async ensureSambaDancing() {
    const h = await this.w.spawnHuman?.('floor', true).catch(() => null);
    if (!h) return null;
    if (!h.fbxExplorer && typeof FBXExplorer !== 'undefined') {
      h.fbxExplorer = new FBXExplorer(h);
    }
    const exp = h.fbxExplorer;
    if (exp) {
      if (!exp.fbxRoot && !exp._cachedModels?.size && typeof exp.loadDefaultSamba === 'function') {
        await exp.loadDefaultSamba({ activate: true }).catch(() => {});
      }
      exp.isPlaying = true;
      exp.setControlMode?.('dance');
      if (typeof exp.setDanceActive === 'function') {
        await exp.setDanceActive(true).catch(() => {});
      }
    }
    return h;
  }

  // ---- Procedural GlowTunes Monitor Visualizer ----
  ensureGlowTunesMonitorMat() {
    const THREE = this.w?.app?.THREE;
    const screen = this.w?.workshopScene?.studioMonitor?.screenMesh;
    if (!THREE || !screen) return null;
    if (!this._monitorCanvas) {
      const c = document.createElement('canvas');
      c.width = 640;
      c.height = 360;
      this._monitorCanvas = c;
      const tex = new THREE.CanvasTexture(c);
      if ('SRGBColorSpace' in THREE) tex.colorSpace = THREE.SRGBColorSpace;
      this._monitorTex = tex;
      this._monitorMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    }
    if (!this._origMonitorMat) this._origMonitorMat = screen.material;
    screen.material = this._monitorMat;
    return this._monitorMat;
  }

  restoreGlowTunesMonitorMat() {
    const screen = this.w?.workshopScene?.studioMonitor?.screenMesh;
    if (screen && this._origMonitorMat) {
      screen.material = this._origMonitorMat;
    }
  }

  paintGlowTunesMonitor(tSec = 0, activeKeyCount = 0) {
    const c = this._monitorCanvas;
    if (!c) return;
    if (Math.abs(tSec * 1000 - this._lastMonitorPaintMs) < 30) return;
    this._lastMonitorPaintMs = tSec * 1000;

    const ctx = c.getContext('2d');
    const W = c.width, H = c.height;
    const beat = (tSec * (this._songMeta.bpm / 60)) % 1;
    const pulse = Math.pow(1 - beat, 2.2);

    const grad = ctx.createLinearGradient(0, 0, W, H);
    const hueA = (195 + tSec * 18) % 360;
    const hueB = (310 + tSec * 14) % 360;
    grad.addColorStop(0, `hsl(${hueA}, 65%, 9%)`);
    grad.addColorStop(0.55, `hsl(${(hueA + 40) % 360}, 62%, ${13 + pulse * 6}%)`);
    grad.addColorStop(1, `hsl(${hueB}, 70%, 10%)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const bars = 28;
    const bw = (W - 60) / bars;
    const horY = H * 0.68;
    for (let i = 0; i < bars; i++) {
      const wave = Math.abs(Math.sin(tSec * 4.8 + i * 0.55) * 0.65 + Math.cos(tSec * 2.4 - i * 0.31) * 0.35);
      const boost = 0.28 + Math.min(0.65, activeKeyCount * 0.08) + pulse * 0.35;
      const bh = Math.max(8, wave * boost * 135);
      ctx.fillStyle = `hsla(${(180 + (i / bars) * 140 + tSec * 24) % 360}, 92%, 62%, 0.90)`;
      ctx.fillRect(30 + i * bw + 2, horY - bh, bw - 4, bh);
    }

    ctx.fillStyle = 'rgba(5, 8, 18, 0.72)';
    ctx.fillRect(0, 0, W, 46);
    ctx.fillRect(0, H - 56, W, 56);
    ctx.fillStyle = '#00f2fe';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(this._songMeta.title, 20, 29);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 14px monospace';
    const trTxt = `TR ${this._songMeta.transpose >= 0 ? '+' : ''}${this._songMeta.transpose}`;
    const spTxt = this._songMeta.splitOn ? `SPLIT: ${this._songMeta.splitMethod.toUpperCase()}` : 'FULL KEYBOARD';
    ctx.fillText(`${spTxt}  •  ${trTxt}  •  FX: ${String(this._songMeta.fxMode || 'all').toUpperCase()}  •  TILT: ${Math.round(this._songMeta.flowDeg || 0)}°`, 20, H - 29);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px monospace';
    ctx.fillText(`LH: ${this._songMeta.instL}  |  RH: ${this._songMeta.instR}`, 20, H - 10);

    if (this._monitorTex) this._monitorTex.needsUpdate = true;
  }

  // ---- Subtle Titles ----
  drawOverlayOnCanvas(ctx, w, h, info, titleText, subtitleText = '') {
    if (!titleText) return;
    const u = info.u ?? 0;
    const alpha = Math.min(WorkshopDemoDirector.smooth(Math.min(1, u / 0.14)), WorkshopDemoDirector.smooth(Math.min(1, (1 - u) / 0.12)));
    if (alpha <= 0.01) return;

    ctx.save();
    ctx.globalAlpha = alpha * 0.94;
    const padX = Math.round(w * 0.028);
    const boxY = Math.round(h - h * 0.11);
    const fontSize = Math.max(16, Math.round(h * 0.032));
    const subSize = Math.max(12, Math.round(h * 0.020));

    ctx.font = `bold ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    const tw = ctx.measureText(titleText).width;
    ctx.font = `500 ${subSize}px monospace`;
    const sw = subtitleText ? ctx.measureText(subtitleText).width : 0;
    const bw = Math.max(tw, sw) + 34;
    const bh = subtitleText ? fontSize + subSize + 24 : fontSize + 18;

    ctx.fillStyle = 'rgba(7, 11, 20, 0.72)';
    ctx.strokeStyle = 'rgba(0, 242, 254, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(padX, boxY - bh * 0.5, bw, bh, 10);
    else ctx.rect(padX, boxY - bh * 0.5, bw, bh);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#00f2fe';
    ctx.font = `bold ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText(titleText, padX + 16, boxY - bh * 0.5 + fontSize + 7);
    if (subtitleText) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = `500 ${subSize}px monospace`;
      ctx.fillText(subtitleText, padX + 16, boxY - bh * 0.5 + fontSize + subSize + 15);
    }
    ctx.restore();
  }

  _updateLiveTitle(titleText, subtitleText = '', alpha = 1) {
    if (!titleText || alpha <= 0.02) {
      if (this._titleOverlayEl) this._titleOverlayEl.style.opacity = '0';
      return;
    }
    if (!this._titleOverlayEl) {
      const el = document.createElement('div');
      el.id = 'ws-demo-live-title';
      el.style.cssText = 'position:fixed;left:24px;bottom:68px;z-index:120000;pointer-events:none;padding:9px 15px;border-radius:10px;background:rgba(7,11,20,0.74);border:1.5px solid rgba(0,242,254,0.65);backdrop-filter:blur(8px);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;';
      document.body.appendChild(el);
      this._titleOverlayEl = el;
    }
    this._titleOverlayEl.style.opacity = String(alpha.toFixed(2));
    this._titleOverlayEl.innerHTML = '';
    const t = document.createElement('div');
    t.style.cssText = 'color:#00f2fe;font-size:17px;font-weight:800;';
    t.textContent = titleText;
    this._titleOverlayEl.appendChild(t);
    if (subtitleText) {
      const s = document.createElement('div');
      s.style.cssText = 'color:#cbd5e1;font-family:monospace;font-size:11.5px;margin-top:2px;';
      s.textContent = subtitleText;
      this._titleOverlayEl.appendChild(s);
    }
  }

  _removeLiveTitle() {
    if (this._titleOverlayEl?.parentElement) this._titleOverlayEl.parentElement.removeChild(this._titleOverlayEl);
    this._titleOverlayEl = null;
  }

  _setChrome(visible) {
    if (!visible) {
      this._hiddenElements = [];
      const candidates = [
        this.w?.controlsDialog?.element,
        this.w?._inlineControlsEl,
        this.w?._quickNavEl,
        this.w?._ctxBarEl,
        this.w?._accuMiniBarEl,
        this._dialog?.element,
        ...Array.from(document.querySelectorAll('.uw-dialog, #accudraw-manip-hud'))
      ].filter(Boolean);
      const seen = new Set();
      for (const el of candidates) {
        if (seen.has(el)) continue;
        seen.add(el);
        this._hiddenElements.push({ el, display: el.style.display, visibility: el.style.visibility });
        el.style.display = 'none';
      }
      if (this.w?.app?.controls) {
        this._savedControlsEnabled = this.w.app.controls.enabled;
        this.w.app.controls.enabled = false;
      }
    } else {
      for (const item of this._hiddenElements.splice(0)) {
        if (item.el) {
          item.el.style.display = item.display;
          item.el.style.visibility = item.visibility;
        }
      }
      if (this.w?.app?.controls) {
        this.w.app.controls.enabled = this._savedControlsEnabled !== false;
      }
    }
  }

  async prepareAllExhibits(opts = {}) {
    const ws = this.w?.workshopScene;
    if (!ws) return;

    this._savedWorkshopState = {
      lightLevel: this.w._workshopSettings.lightLevel ?? 0.55,
      renderMode: this.w._workshopSettings.renderMode || 'shaded-edges',
      gearsRenderMode: this.w._workshopSettings.gearsRenderMode || 'machined',
      camPos: this.w.app.camera.position.toArray(),
      camTgt: this.w.app.controls.target.toArray(),
      fov: this.w.app.camera.fov || 50,
      layers: { ...(this.w._workshopSettings.layers || {}) }
    };

    if (!ws.holoTree) await ws.setChristmasTreeEnabled?.(true).catch(() => {});
    if (!ws.holoFireplace) await ws.setFireplaceEnabled?.(true).catch(() => {});
    if (!ws.espressoMachine) await ws.setCoffeeMakerEnabled?.(true).catch(() => {});
    if (!ws.piano) await ws.setPianoEnabled?.(true).catch(() => {});
    if (!this.w._gearsExhibit?.isMounted) await this.w.toggleGearsExhibit?.(true, { focusCamera: false }).catch(() => {});
    if (!this.w._djController) await this.w.spawnDjController?.('gears_front', 'gears').catch(() => {});
    if (!this.w._embeddedMachine) await this.w._mountNeuralMachine?.(null, { focusCamera: false }).catch(() => {});

    // Always place the floor human clear of the gears table & start Samba!
    const h = await this.ensureSambaDancing();
    if (h?.rootGroup) {
      h.setTransform?.({ position: { x: 0.05, y: 0.0, z: 1.15 }, orientation: { x: 0, y: -15, z: 0 }, scale: 1.0 });
    }

    ws.setRenderMode?.('shaded-edges');
    this.w._embeddedMachine?.setWorkshopRenderMode?.('shaded-edges');
    this.w._gearsExhibit?.gearsInstance?.setTeethOnlyMode?.(false);
    this.w._gearsExhibit?.setRenderMode?.('machined');
    ['ceiling', 'frontWall', 'backWall', 'leftWall', 'rightWall', 'skyline', 'glass', 'quirkyProps'].forEach((k) => {
      ws.setLayerVisibility?.(k, true);
    });

    this.w._raycaster?._interactor?.detachManipulator?.();
    this.w._raycaster?._interactor?.clearMultiSelection?.();
    this.w._raycaster?._interactor?.hideContextBar?.();

    this.ensureGlowTunesMonitorMat();
    await this.loadRealSong('woLfAvD5iXI', { startFrac: 0.55, splitOn: true, heightFeet: 7.2, timeScale: 0.72 });

    // Rebuild continuous spline now that piano & exhibits are mounted at their real world coords
    if (typeof globalThis.WorkshopDemoReel !== 'undefined' && globalThis.WorkshopDemoReel.buildTimeline) {
      const tl = globalThis.WorkshopDemoReel.buildTimeline(this);
      this.setTimeline(tl.chapters, tl.stops);
    }
    if (opts.liveAudio && ws.piano?.ensureAudio) {
      ws.piano.ensureAudio().catch(() => {});
    }
  }

  restoreAfterReel() {
    this._removeLiveTitle();
    this.setWallKnockout(false);
    this.restoreTeacup();
    this.restoreGlowTunesMonitorMat();
    this.w._gearsExhibit?.gearsInstance?.setTeethOnlyMode?.(false);
    this.w._gearsExhibit?.setRenderMode?.(this._savedWorkshopState?.gearsRenderMode || 'machined');
    this.w._raycaster?._interactor?.detachManipulator?.();
    globalThis.arpEnabled = false;
    const s = this._savedWorkshopState;
    if (s) {
      this.w.setWorkshopLightLevel?.(s.lightLevel);
      this.setCamera(s.camPos, s.camTgt, s.fov);
      if (s.layers && this.w.workshopScene) {
        Object.entries(s.layers).forEach(([k, v]) => this.w.workshopScene.setLayerVisibility(k, v));
      }
      this._savedWorkshopState = null;
    }
  }

  // ---- Optional Live 0.25× YouTube "The Subway" Sync Mode ----
  async launchSubwaySlowMoSync(rate = 0.25) {
    const ws = this.w?.workshopScene;
    if (!ws?.piano) await ws?.setPianoEnabled?.(true).catch(() => {});
    const piano = ws?.piano;
    if (!piano) return false;
    if (!piano._glowBridge && typeof GlowTunesBridge !== 'undefined') {
      piano._glowBridge = new GlowTunesBridge(piano);
    }
    const gb = piano._glowBridge;
    if (!gb) return false;
    this.setWallKnockout(true, { transparentBg: true });
    await gb.loadSong('woLfAvD5iXI');
    gb.setDisplayMode?.('stage');
    if (gb.videoPlayer) {
      try {
        const dur = gb.videoPlayer.getDuration?.() || 250;
        gb.videoPlayer.seekTo?.(dur * 0.55);
        gb.videoPlayer.setPlaybackRate?.(rate);
      } catch (e) {}
    }
    return true;
  }

  async startLivePreview(chapterIds = null, opts = {}) {
      this.stopLivePreview();
      if (opts.speed !== undefined) this._previewSpeed = Number(opts.speed) || 1.0;
      else if (this._previewSpeed === undefined) this._previewSpeed = 1.0;
      this._screenCapCleanMode = Boolean(opts.cleanHud);

      await this.prepareAllExhibits({ liveAudio: false });

      const list = chapterIds
        ? this.chapters.filter((c) => chapterIds.includes(c.id))
        : this.chapters.filter((c) => this.selectedIds.has(c.id));
      if (!list.length) return false;

      this._setChrome(false);
      this._activeList = list;
      this._previewActive = true;
      this._previewPaused = false;
      this._previewChapterIdx = -1;
      this._globalTimeSec = list[0].startSec || 0;
      this._previewLastTs = performance.now();

      if (this.w?.app) this.w.app.isPaused = true;
      this._buildPreviewHud(list);
      await this._enterPreviewChapter(0);

      // Optional clean countdown so user can hit Start in QuickTime / OBS before Act 1 moves
      const countdownSec = Math.max(0, Math.round(Number(opts.countdownSec) || 0));
      if (countdownSec > 0) {
        this._previewPaused = true;
        for (let s = countdownSec; s >= 1; s--) {
          if (!this._previewActive) return false;
          if (this.w?.app?.renderer && this.w?.app?.scene && this.w?.app?.camera) {
            this.evalMasterCamera(this._globalTimeSec);
            this.w.app.renderer.render(this.w.app.scene, this.w.app.camera);
          }
          this._updateLiveTitle(`Screen-Cap Starting in ${s}...`, `Speed: ${this._previewSpeed}× • Start QuickTime / OBS now`, 1.0);
          await new Promise((r) => setTimeout(r, 1000));
        }
        if (!this._previewActive) return false;
        this._updateLiveTitle('', '', 0);
        this._previewPaused = false;
        this._previewLastTs = performance.now();
      }

      this._previewKeyHandler = (e) => {
        if (e.key === 'Escape') this.stopLivePreview();
        else if (e.key === ' ') { e.preventDefault(); this.toggleLivePreviewPause(); }
        else if (e.key === 'ArrowRight') this.jumpPreviewChapter(Math.min(this._activeList.length - 1, this._previewChapterIdx + 1));
        else if (e.key === 'ArrowLeft') this.jumpPreviewChapter(Math.max(0, this._previewChapterIdx - 1));
      };
      window.addEventListener('keydown', this._previewKeyHandler);
      this._previewRaf = requestAnimationFrame((ts) => this._tickPreview(ts));
      return true;
    }
  async _enterPreviewChapter(idx) {
    const ch = this._activeList?.[idx];
    if (!ch) return;
    if (this._previewChapterIdx >= 0 && this._activeList[this._previewChapterIdx]?.onExit) {
      try { await this._activeList[this._previewChapterIdx].onExit({ director: this, w: this.w }); } catch (e) {}
    }
    this._previewChapterIdx = idx;
    this._globalTimeSec = ch.startSec ?? 0;
    if (ch.onEnter) {
      try { await ch.onEnter({ director: this, w: this.w, dtSec: 1 / 30 }); } catch (e) {}
    }
    this._syncPreviewHud();
  }

  async jumpPreviewChapter(idx) {
    if (!this._previewActive || !this._activeList?.length) return;
    await this._enterPreviewChapter(Math.max(0, Math.min(this._activeList.length - 1, idx)));
  }

  toggleLivePreviewPause() {
      this._previewPaused = !this._previewPaused;
      this._previewLastTs = performance.now();
      this._postYTCommand(this._previewPaused ? 'pauseVideo' : 'playVideo', []);
      this._syncPreviewHud();
    }

  _tickPreview(ts) {
      if (!this._previewActive) return;
      // Allow up to 0.5s per frame so ~10fps slow-mo stays TRUE wall-clock 0.25× synced with YouTube!
      const rawDt = Math.min(0.5, Math.max(0.001, (ts - this._previewLastTs) / 1000));
      this._previewLastTs = ts;
      const speedMult = this._previewSpeed || 1.0;
      const dt = rawDt * speedMult;

      if (!this._previewPaused && this._activeList?.length) {
        const ch = this._activeList[this._previewChapterIdx];
        if (ch) {
          this._globalTimeSec += dt;
          const t0 = ch.startSec ?? 0;
          const dur = Math.max(0.5, ch.durationSec || 10);
          const localT = this._globalTimeSec - t0;
          const u = Math.max(0, Math.min(1, localT / dur));

          this.evalMasterCamera(this._globalTimeSec);
          try { ch.onStep?.({ i: 0, total: 1, tSec: localT, globalT: this._globalTimeSec, u, dtSec: dt, shotId: ch.id, label: ch.label }); } catch (e) {}

          const alpha = Math.min(WorkshopDemoDirector.smooth(Math.min(1, u / 0.14)), WorkshopDemoDirector.smooth(Math.min(1, (1 - u) / 0.12)));
          this._updateLiveTitle(ch.title || ch.label, ch.subtitle || '', alpha);

          const r = this.w?.app?.renderer;
          if (r && this.w?.app?.scene && this.w?.app?.camera) {
            if (!this._shadowThrottleInit) {
              this._shadowThrottleInit = true;
              this._savedShadowAuto = r.shadowMap.autoUpdate;
              r.shadowMap.autoUpdate = false;
              r.shadowMap.needsUpdate = true;
              this._shadowFrameCtr = 0;
            } else if (++this._shadowFrameCtr % 24 === 0) {
              r.shadowMap.needsUpdate = true;
            }
            r.render(this.w.app.scene, this.w.app.camera);
          }
          this._syncPreviewHud();

          if (localT >= dur) {
            const isLast = this._previewChapterIdx >= this._activeList.length - 1;
            if (this._screenCapCleanMode && isLast) {
              // Stop cleanly on the final frame during screen-cap instead of looping!
              this.toggleLivePreviewPause();
              this._updateLiveTitle('✓ Reel Complete — Stop Recording', 'Press Esc to return to Workshop', 1.0);
            } else {
              this._enterPreviewChapter((this._previewChapterIdx + 1) % this._activeList.length);
            }
          }
        }
      }
      this._previewRaf = requestAnimationFrame((n) => this._tickPreview(n));
    }

  _buildPreviewHud(list) {
      this._removePreviewHud();
      if (this._previewSpeed === undefined) this._previewSpeed = 1.0;
      const baseOpacity = this._screenCapCleanMode ? '0' : '0.55';
      const hud = document.createElement('div');
      hud.id = 'ws-demo-preview-hud';
      hud.style.cssText = `position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:125000;display:flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;background:rgba(7,11,20,0.86);border:1px solid #334155;backdrop-filter:blur(8px);font-family:monospace;font-size:10.5px;color:#e2e8f0;opacity:${baseOpacity};transition:opacity 0.2s ease;`;
      hud.onmouseenter = () => { hud.style.opacity = '1'; };
      hud.onmouseleave = () => { hud.style.opacity = this._screenCapCleanMode ? '0' : '0.55'; };

      const mk = (t, fn) => {
        const b = document.createElement('button');
        b.textContent = t;
        b.style.cssText = 'padding:3px 8px;border-radius:999px;border:1px solid #334155;background:#161f2e;color:#e2e8f0;font-family:monospace;font-size:10px;cursor:pointer;';
        b.onclick = fn;
        return b;
      };
      const prevBtn = mk('⏮', () => this.jumpPreviewChapter(this._previewChapterIdx - 1));
      const pauseBtn = mk('⏸', () => this.toggleLivePreviewPause());
      const nextBtn = mk('⏭', () => this.jumpPreviewChapter(this._previewChapterIdx + 1));
      const speeds = [0.25, 0.5, 1.0];
      const spdBtn = mk(`${this._previewSpeed}×`, () => {
        const idx = (speeds.indexOf(this._previewSpeed) + 1) % speeds.length;
        this._previewSpeed = speeds[idx];
        this._postYTCommand('setPlaybackRate', [this._previewSpeed]);
        spdBtn.textContent = `${this._previewSpeed}×`;
        spdBtn.style.color = this._previewSpeed < 1 ? '#fde68a' : '#e2e8f0';
      });
      spdBtn.title = 'Cycle preview speed (0.25× slow-mo / 0.5× / 1×) — also syncs YouTube!';
      const label = document.createElement('span');
      label.style.cssText = 'color:#00f2fe;font-weight:bold;padding:0 6px;';
      const exitBtn = mk('✕ Exit', () => this.stopLivePreview());
      exitBtn.style.color = '#fca5a5';

      hud.append(prevBtn, pauseBtn, nextBtn, spdBtn, label, exitBtn);
      document.body.appendChild(hud);
      this._previewHudEl = hud;
      this._previewHudRefs = { pauseBtn, spdBtn, label, count: list.length };
    }
  _syncPreviewHud() {
    if (!this._previewHudRefs) return;
    const ch = this._activeList?.[this._previewChapterIdx];
    this._previewHudRefs.pauseBtn.textContent = this._previewPaused ? '▶' : '⏸';
    this._previewHudRefs.label.textContent = ch
      ? `[${this._previewChapterIdx + 1}/${this._previewHudRefs.count}] ${ch.label} • ${this._globalTimeSec.toFixed(1)}s`
      : '';
  }

  _removePreviewHud() {
    if (this._previewHudEl?.parentElement) this._previewHudEl.parentElement.removeChild(this._previewHudEl);
    this._previewHudEl = null;
    this._previewHudRefs = null;
  }

  stopLivePreview() {
      if (!this._previewActive) return;
      this._previewActive = false;
      if (this._previewRaf) { cancelAnimationFrame(this._previewRaf); this._previewRaf = null; }
      if (this._previewKeyHandler) { window.removeEventListener('keydown', this._previewKeyHandler); this._previewKeyHandler = null; }
      if (this._shadowThrottleInit && this.w?.app?.renderer) {
        this.w.app.renderer.shadowMap.autoUpdate = this._savedShadowAuto !== false;
        this.w.app.renderer.shadowMap.needsUpdate = true;
        this._shadowThrottleInit = false;
      }
      this._removePreviewHud();
      if (this.w?.app) this.w.app.isPaused = false;
      this.restoreAfterReel();
      this._setChrome(true);
    }
  // ---- Mode 2: Overnight Frame-by-Frame WebP Capture ----
  async recordToWebP(opts = {}) {
    this.stopLivePreview();
    const rec = this._ensureRecorder();
    if (!rec) throw new Error('CinemaFrameRecorder is not loaded.');

    this.alphaWebPMode = opts.alphaWebP !== undefined ? Boolean(opts.alphaWebP) : true;
    const selected = this.chapters.filter((c) => (opts.chapterIds ? opts.chapterIds.includes(c.id) : this.selectedIds.has(c.id)));
    if (!selected.length) return { cancelled: true, reason: 'no_chapters' };

    const wrappedChapters = selected.map((ch) => ({
      id: ch.id,
      label: ch.label,
      durationSec: ch.durationSec,
      onEnter: async (ctx) => ch.onEnter?.({ ...ctx, director: this, w: this.w }),
      onStep: async (info) => {
        const globalT = (ch.startSec ?? 0) + info.tSec;
        this.evalMasterCamera(globalT);
        await ch.onStep?.({ ...info, globalT });
      },
      onOverlay: opts.bakeTitles !== false
        ? (ctx2d, w, h, info) => this.drawOverlayOnCanvas(ctx2d, w, h, info, ch.title || ch.label, ch.subtitle || '')
        : null,
      onExit: async (ctx) => ch.onExit?.({ ...ctx, director: this, w: this.w })
    }));

    return await rec.recordChapters(wrappedChapters, {
      threeApp: this.w.app,
      width: opts.width || 1280,
      height: opts.height || 720,
      fps: opts.fps || 30,
      quality: opts.quality !== undefined ? opts.quality : 0.90,
      keepInMemory: opts.keepInMemory !== undefined ? opts.keepInMemory : true,
      storeInIDB: opts.storeInIDB !== undefined ? opts.storeInIDB : !rec.cache?.dirHandle,
      skipExistingOnDisk: Boolean(opts.skipExistingOnDisk),
      onBeforeAll: async () => { await this.prepareAllExhibits({ liveAudio: false }); },
      onAfterAll: async () => { this.restoreAfterReel(); }
    });
  }

  openDialog() {
      if (this._dialog?.element && document.body.contains(this._dialog.element)) {
        this._dialog.bringToFront?.();
        return this._dialog;
      }
      const rec = this._ensureRecorder();
      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:flex;flex-direction:column;gap:8px;color:#cbd5e1;font-family:monospace;font-size:11px;';

      const mkBtn = (txt, bg, col, border, fn) => {
        const b = document.createElement('button');
        b.textContent = txt;
        b.style.cssText = `padding:6px 9px;border-radius:6px;border:1px solid ${border};background:${bg};color:${col};font-family:monospace;font-size:10.5px;font-weight:bold;cursor:pointer;`;
        b.onclick = fn;
        return b;
      };

      const status = document.createElement('div');
      status.style.cssText = 'padding:6px 8px;background:#090e17;border:1px solid #1e293b;border-radius:6px;color:#7dd3fc;font-size:10px;';
      const totalSec = () => this.chapters.filter((c) => this.selectedIds.has(c.id)).reduce((a, c) => a + (c.durationSec || 10), 0);

      const speedSel = document.createElement('select');
      speedSel.style.cssText = 'width:82px;background:#0d1117;color:#fde68a;border:1px solid #30363d;border-radius:4px;padding:4px;font-family:monospace;font-size:10.5px;';
      [['0.25', '0.25×'], ['0.5', '0.5×'], ['1', '1.0×']].forEach(([v, l]) => {
        const o = document.createElement('option'); o.value = v; o.textContent = l; if (v === '0.25') o.selected = true; speedSel.appendChild(o);
      });

      const refreshStatus = (extra = '') => {
        const sp = parseFloat(speedSel.value) || 0.25;
        const realMin = (totalSec() / sp / 60).toFixed(1);
        status.textContent = `${this.selectedIds.size}/${this.chapters.length} acts • ${totalSec().toFixed(0)}s film (${realMin}m @ ${sp}×)${extra ? ' • ' + extra : ''}`;
      };
      speedSel.onchange = () => refreshStatus();

      const resSel = document.createElement('select');
      resSel.style.cssText = 'flex:1;background:#0d1117;color:#00f2fe;border:1px solid #30363d;border-radius:4px;padding:4px;font-family:monospace;font-size:10.5px;';
      [['640x360', '640×360 (WebP Test)'], ['1280x720', '1280×720 (HD 720p)'], ['1920x1080', '1920×1080 (Full HD)']].forEach(([v, l]) => {
        const o = document.createElement('option'); o.value = v; o.textContent = l; if (v === '1280x720') o.selected = true; resSel.appendChild(o);
      });

      const fpsSel = document.createElement('select');
      fpsSel.style.cssText = 'width:70px;background:#0d1117;color:#cbd5e1;border:1px solid #30363d;border-radius:4px;padding:4px;font-family:monospace;font-size:10.5px;';
      [12, 24, 30, 60].forEach((n) => {
        const o = document.createElement('option'); o.value = String(n); o.textContent = `${n}fps`; if (n === 30) o.selected = true; fpsSel.appendChild(o);
      });

      const cfgRow = document.createElement('div');
      cfgRow.style.cssText = 'display:flex;gap:5px;align-items:center;';
      cfgRow.append(speedSel, resSel, fpsSel);

      // Big prominent Screen-Cap Hero button!
      const screenCapBtn = mkBtn(
        '🐢 Start 0.25× Screen-Cap (3s Countdown • Clean HUD)',
        '#713f12',
        '#fef08a',
        '#facc15',
        () => {
          const sp = parseFloat(speedSel.value) || 0.25;
          this.startLivePreview(null, { speed: sp, countdownSec: 3, cleanHud: true });
        }
      );
      screenCapBtn.style.padding = '8px 10px';
      screenCapBtn.style.fontSize = '11px';

      const selBar = document.createElement('div');
      selBar.style.cssText = 'display:flex;justify-content:space-between;align-items:center;font-size:10px;color:#94a3b8;';
      const hintLbl = document.createElement('span');
      hintLbl.textContent = 'Per act: 👁 Live  •  ⏺ WebP Clip';
      const selBtns = document.createElement('div');
      selBtns.style.cssText = 'display:flex;gap:4px;';
      const checkboxMap = [];
      const setAllChecks = (val) => {
        this.selectedIds.clear();
        if (val) this.chapters.forEach((c) => this.selectedIds.add(c.id));
        checkboxMap.forEach((cb) => { cb.checked = val; });
        refreshStatus();
      };
      const allBtn = mkBtn('All', '#161f2e', '#7dd3fc', '#334155', () => setAllChecks(true));
      allBtn.style.padding = '1px 7px'; allBtn.style.fontSize = '9.5px';
      const noneBtn = mkBtn('None', '#161f2e', '#fca5a5', '#334155', () => setAllChecks(false));
      noneBtn.style.padding = '1px 7px'; noneBtn.style.fontSize = '9.5px';
      selBtns.append(allBtn, noneBtn);
      selBar.append(hintLbl, selBtns);

      const runSingleActRecord = async (ch) => {
        const [wStr, hStr] = resSel.value.split('x');
        refreshStatus(`Recording ${ch.label}...`);
        const res = await this.recordToWebP({
          chapterIds: [ch.id],
          width: parseInt(wStr, 10),
          height: parseInt(hStr, 10),
          fps: parseInt(fpsSel.value, 10),
          quality: 0.90,
          bakeTitles: true,
          alphaWebP: false,
          skipExistingOnDisk: false,
          keepInMemory: true
        });
        if (!res.cancelled && rec?.clips?.has(ch.id)) {
          rec.openPlayer({ chapterIds: [ch.id] });
        } else {
          refreshStatus('Stopped.');
        }
      };

      const listBox = document.createElement('div');
      listBox.style.cssText = 'max-height:190px;overflow-y:auto;display:flex;flex-direction:column;gap:3px;padding:4px;background:#090e17;border:1px solid #1e293b;border-radius:6px;';
      for (const ch of this.chapters) {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:5px;padding:3px 5px;border-radius:4px;background:rgba(255,255,255,0.03);';
        const c = document.createElement('input'); c.type = 'checkbox'; c.checked = this.selectedIds.has(ch.id);
        c.onchange = () => { if (c.checked) this.selectedIds.add(ch.id); else this.selectedIds.delete(ch.id); refreshStatus(); };
        checkboxMap.push(c);
        const lbl = document.createElement('label');
        lbl.style.cssText = 'display:flex;align-items:center;gap:5px;flex:1;min-width:0;cursor:pointer;font-size:10px;';
        lbl.append(c, document.createTextNode(`${ch.label} (${ch.durationSec}s)`));
        const previewBtn = mkBtn('👁', '#161f2e', '#7dd3fc', '#334155', () => this.startLivePreview([ch.id], { speed: parseFloat(speedSel.value) || 0.25 }));
        previewBtn.style.padding = '1px 6px'; previewBtn.style.fontSize = '10px';
        const recOneBtn = mkBtn('⏺', '#312e81', '#e0e7ff', '#818cf8', () => runSingleActRecord(ch));
        recOneBtn.style.padding = '1px 6px'; recOneBtn.style.fontSize = '10px';
        row.append(lbl, previewBtn, recOneBtn);
        listBox.appendChild(row);
      }
      refreshStatus();

      const actionRow = document.createElement('div');
      actionRow.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px;';
      actionRow.append(
        mkBtn('▶ Live Preview (1×)', '#064e3b', '#6ee7b7', '#10b981', () => this.startLivePreview(null, { speed: 1.0, cleanHud: false })),
        mkBtn('📋 Copy 4× Speedup Cmd', '#1e293b', '#86efac', '#334155', () => {
          const sp = parseFloat(speedSel.value) || 0.25;
          const pts = sp.toFixed(2);
          const cmd = `ffmpeg -i screencap.mov -filter:v "setpts=${pts}*PTS" -r 30 -c:v libx264 -pix_fmt yuv420p -crf 17 -an workshop_smooth.mp4`;
          navigator.clipboard?.writeText(cmd);
          refreshStatus(`Copied ${Math.round(1 / sp)}× speedup ffmpeg cmd!`);
        }),
        mkBtn('⏺ Record WebP (No YT)', '#312e81', '#e0e7ff', '#818cf8', async () => {
          const ids = Array.from(this.selectedIds);
          const [wStr, hStr] = resSel.value.split('x');
          const res = await this.recordToWebP({
            chapterIds: ids,
            width: parseInt(wStr, 10),
            height: parseInt(hStr, 10),
            fps: parseInt(fpsSel.value, 10),
            quality: 0.90,
            bakeTitles: true,
            alphaWebP: false,
            skipExistingOnDisk: false,
            keepInMemory: true
          });
          if (!res.cancelled && rec?.clips?.size) rec.openPlayer({ chapterIds: ids });
          else refreshStatus('Stopped.');
        }),
        mkBtn('🎞 Open WebP Player', '#1e293b', '#fde68a', '#d97706', async () => {
          if (!rec?.clips?.size) await rec?.ensureCacheLoaded(this.chapters.map((c) => c.id));
          const ids = this.selectedIds.size ? Array.from(this.selectedIds) : null;
          if (!rec?.openPlayer({ chapterIds: ids })) refreshStatus('No cached frames yet.');
        })
      );

      wrap.append(status, cfgRow, screenCapBtn, selBar, listBox, actionRow);
      this._dialog = UITools.makeDialog({
        env: this.w.env,
        title: '🎬 Workshop Reel • 0.25× Screen-Cap & WebP',
        contentElement: wrap,
        size: [418, 468],
        position: [Math.max(20, window.innerWidth - 445), 56],
        transparent: true,
        onClose: () => { this._dialog = null; }
      });
      return this._dialog;
    }
  destroy() {
    this.stopLivePreview();
    this.recorder?.destroy?.();
    this.recorder = null;
    if (this._dialog?.close) {
      try { this._dialog.close(); } catch (e) {}
      this._dialog = null;
    }
    this._monitorTex?.dispose?.();
    this._monitorMat?.dispose?.();
  }

  getGearsMeshCenterArr(fallback = [1.18, 1.08, 0.06]) {
      const THREE = this.w?.app?.THREE;
      const gInst = this.w?._gearsExhibit?.gearsInstance;
      const gRoot = this.w?._gearsExhibit?.gearsRoot || this.w?._gearsExhibit?.mountGroup;
      if (!THREE || !gRoot) return fallback;
      gRoot.updateMatrixWorld(true);
      // Prefer the visible pinion/ring gear teeth bounds over the table/jig
      const box = new THREE.Box3();
      const mBox = new THREE.Box3();
      const targetObj = (gInst?.pinionGroup || gInst?.ringGroup) ? gRoot : gRoot;
      targetObj.traverse((o) => {
        if (!o.isMesh || !o.visible || !o.geometry) return;
        let cur = o;
        while (cur && cur !== gRoot) { if (!cur.visible) return; cur = cur.parent; }
        const nm = (o.name || '').toLowerCase();
        if (/stand|table|plinth|jig|board|shelf|leg|floor/.test(nm)) return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        if (o.geometry.boundingBox) {
          mBox.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
          const sz = mBox.getSize(new THREE.Vector3());
          if (sz.x < 1.8 && sz.y < 1.8 && sz.z < 1.8) box.union(mBox);
        }
      });
      if (box.isEmpty()) return fallback;
      const c = box.getCenter(new THREE.Vector3());
      return [c.x, c.y, c.z];
    }

  setStageVoidProgress(progress = 0, opts = {}) {
      const ws = this.w?.workshopScene;
      const renderer = this.w?.app?.renderer;
      const scene = this.w?.app?.scene;
      if (!ws || !renderer || !scene) return;

      const p = WorkshopDemoDirector.clamp01(progress);
      const keepSet = new Set([ws._pianoGroup, ws._holoTreeGroup].filter(Boolean));

      if (p > 0.001 && !this._stageVoidItems) {
        this._stageVoidItems = [];
        const collect = (parentObj) => {
          if (!parentObj?.children) return;
          for (const ch of parentObj.children) {
            if (ch.isLight || keepSet.has(ch)) continue;
            let containsKept = false;
            for (const k of keepSet) {
              let cur = k?.parent;
              while (cur) { if (cur === ch) { containsKept = true; break; } cur = cur.parent; }
            }
            if (containsKept) {
              collect(ch);
              continue;
            }
            this._stageVoidItems.push({
              obj: ch,
              origY: ch.position.y,
              wasVis: ch.visible,
              isCeiling: /ceiling|edison|hanging/i.test(ch.name || '')
            });
          }
        };
        collect(scene);

        // Temporarily switch tree starSpriteMat & innerAuraMat off AdditiveBlending over bright video
        const tree = ws.holoStand?.exhibits?.tree || ws.holoTree;
        if (tree && this.w?.app?.THREE) {
          const THREE = this.w.app.THREE;
          this._savedTreeBlend = [];
          for (const m of [tree.sparkleMat, tree.starSpriteMat, tree.innerAuraMat, tree.arcMat]) {
            if (m && m.blending !== undefined) {
              this._savedTreeBlend.push({ m, blending: m.blending });
              m.blending = THREE.NormalBlending;
              m.needsUpdate = true;
            }
          }
        }

        this._savedSceneBg = scene.background;
        this._savedRendererClearAlpha = renderer.getClearAlpha ? renderer.getClearAlpha() : 1;
        scene.background = null;
        renderer.setClearColor?.(0x000000, 0);
        this._knockoutActive = true;

        if (opts.showLiveYouTube && !this.recorder?.isRecording?.()) {
          this._ensureFullscreenSubwayBackdrop();
        }
      }

      if (this._stageVoidItems) {
        const ease = WorkshopDemoDirector.smoother(p);
        for (const it of this._stageVoidItems) {
          if (!it.obj) continue;
          const dir = it.isCeiling ? 1 : -1;
          it.obj.position.y = it.origY + dir * ease * 9.5;
          it.obj.visible = it.wasVis && p < 0.96;
        }
        if (this._subwayIframeWrap) {
          this._subwayIframeWrap.style.opacity = String(ease.toFixed(3));
        }
      }

      if (p <= 0.001 && this._stageVoidItems) {
        for (const it of this._stageVoidItems) {
          if (it.obj) {
            it.obj.position.y = it.origY;
            it.obj.visible = it.wasVis;
          }
        }
        this._stageVoidItems = null;
        this._knockoutActive = false;
        if (this._savedTreeBlend) {
          for (const item of this._savedTreeBlend) {
            item.m.blending = item.blending;
            item.m.needsUpdate = true;
          }
          this._savedTreeBlend = null;
        }
        if (this._savedSceneBg !== null && this._savedSceneBg !== undefined) {
          scene.background = this._savedSceneBg;
          this._savedSceneBg = null;
        }
        renderer.setClearColor?.(0x11161f, this._savedRendererClearAlpha ?? 1);
        this._removeFullscreenSubwayBackdrop();
      }
    }

  _ensureFullscreenSubwayBackdrop() {
      if (this._subwayIframeWrap) return this._subwayIframeWrap;
      const host = this.w?.rootElement;
      if (!host) return null;
      const wrap = document.createElement('div');
      wrap.id = 'ws-subway-yt-backdrop';
      wrap.style.cssText = 'position:absolute;inset:0;z-index:0;pointer-events:none;background:#050811;overflow:hidden;opacity:0;transition:opacity 0.25s linear;';
      const iframe = document.createElement('iframe');
      const origin = (typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null')
        ? `&origin=${encodeURIComponent(window.location.origin)}`
        : '';
      // Chappell Roan - The Subway (woLfAvD5iXI), starts around 55% (~138s = 2:18 "she's got a way") with JS API enabled
      iframe.src = `https://www.youtube.com/embed/woLfAvD5iXI?autoplay=1&mute=1&start=138&controls=0&modestbranding=1&rel=0&playsinline=1&enablejsapi=1${origin}`;
      iframe.allow = 'autoplay; encrypted-media';
      iframe.style.cssText = 'position:absolute;top:50%;left:50%;width:100vw;height:56.25vw;min-height:100vh;min-width:177.78vh;transform:translate(-50%,-50%);border:0;filter:brightness(0.84);';
      iframe.onload = () => {
        // Push playback rate repeatedly as player finishes internal YT boot
        const rate = this._previewSpeed || 1.0;
        [400, 1000, 2000, 3500].forEach((ms) => {
          setTimeout(() => {
            if (this._subwayIframe === iframe) {
              this._postYTCommand('setPlaybackRate', [rate]);
              if (this._previewPaused) this._postYTCommand('pauseVideo', []);
            }
          }, ms);
        });
      };
      wrap.appendChild(iframe);
      host.insertBefore(wrap, host.firstChild);
      if (this.w?.app?.renderer?.domElement) {
        this.w.app.renderer.domElement.style.position = 'relative';
        this.w.app.renderer.domElement.style.zIndex = '1';
        this.w.app.renderer.domElement.style.background = 'transparent';
      }
      this._subwayIframeWrap = wrap;
      this._subwayIframe = iframe;
      return wrap;
    }

  _removeFullscreenSubwayBackdrop() {
      if (this._subwayIframeWrap?.parentElement) {
        this._subwayIframeWrap.parentElement.removeChild(this._subwayIframeWrap);
      }
      this._subwayIframeWrap = null;
      this._subwayIframe = null;
    }
  getBlackKeyCornerMacro(preferMidis = [56, 61, 66, 54, 58]) {
      const THREE = this.w?.app?.THREE;
      const ws = this.w?.workshopScene;
      const piano = ws?.piano;
      if (!THREE || !piano?.visuals?.keysByMidi) return null;

      const kbm = piano.visuals.keysByMidi;
      let pickObj = null;
      let pickMidi = null;
      for (const mc of preferMidis) {
        const rec = kbm instanceof Map ? kbm.get(mc) : kbm[mc];
        const obj = rec?.pivot || rec?.mesh || (rec?.isObject3D ? rec : null);
        if (obj?.isObject3D) { pickObj = obj; pickMidi = mc; break; }
      }
      if (!pickObj) return null;

      pickObj.updateMatrixWorld(true);
      const box = new THREE.Box3();
      pickObj.traverse((o) => {
        if (o.isMesh && o.geometry) {
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          if (o.geometry.boundingBox) {
            const mb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
            box.union(mb);
          }
        }
      });
      if (box.isEmpty()) return null;

      const pGroup = ws._pianoGroup || piano.root;
      pGroup.updateMatrixWorld(true);
      const inv = pGroup.matrixWorld.clone().invert();
      const corners = [
        new THREE.Vector3(box.min.x, box.min.y, box.min.z),
        new THREE.Vector3(box.min.x, box.min.y, box.max.z),
        new THREE.Vector3(box.min.x, box.max.y, box.min.z),
        new THREE.Vector3(box.min.x, box.max.y, box.max.z),
        new THREE.Vector3(box.max.x, box.min.y, box.min.z),
        new THREE.Vector3(box.max.x, box.min.y, box.max.z),
        new THREE.Vector3(box.max.x, box.max.y, box.min.z),
        new THREE.Vector3(box.max.x, box.max.y, box.max.z)
      ];
      let minLX = Infinity, maxLX = -Infinity, minLY = Infinity, maxLY = -Infinity, minLZ = Infinity, maxLZ = -Infinity;
      for (const c of corners) {
        const l = c.clone().applyMatrix4(inv);
        minLX = Math.min(minLX, l.x); maxLX = Math.max(maxLX, l.x);
        minLY = Math.min(minLY, l.y); maxLY = Math.max(maxLY, l.y);
        minLZ = Math.min(minLZ, l.z); maxLZ = Math.max(maxLZ, l.z);
      }

      const targetL = new THREE.Vector3(
        maxLX - (maxLX - minLX) * 0.16,
        maxLY - (maxLY - minLY) * 0.14,
        maxLZ - (maxLZ - minLZ) * 0.10
      );
      const targetW = targetL.clone().applyMatrix4(pGroup.matrixWorld);

      // ~14cm orbit with tight 24° FOV so the sculpted corner patch fills frame with zero clipping
      const posAL = targetL.clone().add(new THREE.Vector3(0.088, 0.068, 0.095));
      const posBL = targetL.clone().add(new THREE.Vector3(-0.072, 0.056, 0.105));
      const posAW = posAL.applyMatrix4(pGroup.matrixWorld);
      const posBW = posBL.applyMatrix4(pGroup.matrixWorld);
      const arr = (v) => [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];

      return {
        midi: pickMidi,
        target: arr(targetW),
        camA: arr(posAW),
        camB: arr(posBW),
        keyHeightWorld: +(maxLY - minLY).toFixed(4),
        keyWidthWorld: +(maxLX - minLX).toFixed(4)
      };
    }

  _postYTCommand(func, args = []) {
      const win = this._subwayIframe?.contentWindow;
      if (!win) return false;
      try {
        win.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
        return true;
      } catch (e) {
        return false;
      }
    }
}

globalThis.WorkshopDemoDirector = WorkshopDemoDirector;
if (typeof window !== 'undefined') window.WorkshopDemoDirector = WorkshopDemoDirector;
if (typeof module !== 'undefined' && module.exports) module.exports = WorkshopDemoDirector;