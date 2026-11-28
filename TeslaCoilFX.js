class TeslaCoilFX {
  constructor(app, scene) {
    this.app = app;
    this.scene = scene;
    this.THREE = app.THREE;

    // Exact Tesla Cart & Jacob's Ladder coordinates from CyberpunkWorkshop
    this.tx = 2.35;
    this.tz = -2.42;
    this.toroidPos = new this.THREE.Vector3(this.tx, 1.38, this.tz);
    this.toroidR = 0.17;
    this.ladderBaseY = 0.62;
    this.ladderTopY = 0.94;
    this.ladderXLeft = this.tx - 0.14;
    this.ladderXRight = this.tx - 0.02;
    this.ladderZ = this.tz + 0.20;

    this.targets = [
      new this.THREE.Vector3(2.35, 4.18, -2.20), // Overhead timber truss
      new this.THREE.Vector3(2.55, 2.95, -2.95), // Back exhaust fan
      new this.THREE.Vector3(3.48, 2.86, -2.05), // 3D printer top gantry
      new this.THREE.Vector3(3.76, 3.78, -2.42), // Right wall steel conduit
      new this.THREE.Vector3(1.95, 2.70, -3.00), // Back wall copper pipe
    ];

    this.group = null;
    this.coreLines = null;
    this.haloLines = null;
    this.ladderLines = null;
    this.coronaMesh = null;
    this.sparks = null;
    this.sparkData = [];
    this.flashLight = null;
    this._sparkTex = null;
    this._audioCtx = null;

    this.burstRemaining = 0;
    this.continuous = false;
    this.ladderPhase = 0;
    this._arcTimer = 0;

    this._build();
  }

  _getSparkTex() {
    if (this._sparkTex) return this._sparkTex;
    const THREE = this.THREE;
    const size = 64;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const h = size / 2;
    const g = ctx.createRadialGradient(h, h, 0, h, h, h);
    g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    g.addColorStop(0.25, 'rgba(170,225,255,0.9)');
    g.addColorStop(0.6, 'rgba(120,70,255,0.35)');
    g.addColorStop(1.0, 'rgba(0,0,0,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    this._sparkTex = tex;
    return tex;
  }

  _build() {
    const THREE = this.THREE;
    const grp = new THREE.Group();
    grp.name = 'WorkshopTeslaCoilFX';
    grp.visible = false;
    grp.raycast = () => {};

    // 10 multi-segment branching lightning bolts (5 segments each = 10 vertices per bolt)
    const boltCount = 10;
    const segsPerBolt = 5;
    const boltVerts = boltCount * segsPerBolt * 2;
    const coreGeo = new THREE.BufferGeometry();
    coreGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(boltVerts * 3), 3));
    const coreMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(1.4, 2.2, 2.8),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    });
    this.coreLines = new THREE.LineSegments(coreGeo, coreMat);
    this.coreLines.frustumCulled = false;
    this.coreLines.renderOrder = 8;
    grp.add(this.coreLines);

    const haloGeo = new THREE.BufferGeometry();
    haloGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(boltVerts * 3), 3));
    const haloMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(1.1, 0.35, 2.5),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    });
    this.haloLines = new THREE.LineSegments(haloGeo, haloMat);
    this.haloLines.frustumCulled = false;
    this.haloLines.renderOrder = 7;
    grp.add(this.haloLines);

    // Climbing Jacob's Ladder arcs between the two bottom V-antennas (2 arcs x 4 segments = 16 verts)
    const ladGeo = new THREE.BufferGeometry();
    ladGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
    const ladMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(1.2, 2.4, 2.6),
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    });
    this.ladderLines = new THREE.LineSegments(ladGeo, ladMat);
    this.ladderLines.frustumCulled = false;
    this.ladderLines.renderOrder = 8;
    grp.add(this.ladderLines);

    // Toroid corona plasma torus
    const corGeo = new THREE.TorusGeometry(this.toroidR + 0.015, 0.068, 12, 28);
    corGeo.rotateX(Math.PI * 0.5);
    const corMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.65, 1.35, 2.4),
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    });
    this.coronaMesh = new THREE.Mesh(corGeo, corMat);
    this.coronaMesh.position.copy(this.toroidPos);
    this.coronaMesh.renderOrder = 6;
    grp.add(this.coronaMesh);

    // 90 spraying electric sparks
    const sparkCount = 90;
    const sPos = new Float32Array(sparkCount * 3);
    const sCol = new Float32Array(sparkCount * 3);
    this.sparkData = [];
    for (let i = 0; i < sparkCount; i++) {
      this.sparkData.push({
        life: Math.random(),
        speed: 1.6 + Math.random() * 2.5,
        origin: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        isViolet: Math.random() > 0.55
      });
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
    const sMat = new THREE.PointsMaterial({
      size: 0.085,
      map: this._getSparkTex(),
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
      toneMapped: false
    });
    this.sparks = new THREE.Points(sGeo, sMat);
    this.sparks.frustumCulled = false;
    this.sparks.renderOrder = 9;
    grp.add(this.sparks);

    // Strobe Tesla discharge light
    this.flashLight = new THREE.PointLight(0x88ccff, 0.0, 7.5, 1.25);
    this.flashLight.position.set(this.tx, 1.48, this.tz + 0.12);
    this.scene.add(this.flashLight);

    this.group = grp;
    this.scene.add(grp);
  }

  _playTeslaSound() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!this._audioCtx || this._audioCtx.state === 'closed') {
        this._audioCtx = new AudioCtx();
      }
      if (this._audioCtx.state === 'suspended') {
        this._audioCtx.resume().catch(() => {});
      }
      const ctx = this._audioCtx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(120, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(240, ctx.currentTime + 0.08);
      osc.frequency.exponentialRampToValueAtTime(55, ctx.currentTime + 0.28);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.002, ctx.currentTime + 0.30);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.30);
    } catch (e) {}
  }

  triggerBurst(durationSec = 4.8) {
    this.burstRemaining = Math.max(this.burstRemaining, durationSec);
    this._playTeslaSound();
  }

  setContinuous(enabled) {
    this.continuous = Boolean(enabled);
    if (this.continuous) this._playTeslaSound();
  }

  _rebuildLightningBolts() {
    const cAttr = this.coreLines.geometry.getAttribute('position');
    const hAttr = this.haloLines.geometry.getAttribute('position');
    const boltCount = 10;
    const segs = 5;

    for (let b = 0; b < boltCount; b++) {
      const ang = Math.random() * Math.PI * 2;
      const sx = this.toroidPos.x + Math.cos(ang) * this.toroidR;
      const sy = this.toroidPos.y + (Math.random() - 0.5) * 0.05;
      const sz = this.toroidPos.z + Math.sin(ang) * this.toroidR;

      let ex, ey, ez;
      if (b < 6 && Math.random() < 0.78) {
        const tgt = this.targets[b % this.targets.length];
        ex = tgt.x + (Math.random() - 0.5) * 0.25;
        ey = tgt.y + (Math.random() - 0.5) * 0.25;
        ez = tgt.z + (Math.random() - 0.5) * 0.25;
      } else {
        const len = 0.65 + Math.random() * 1.15;
        const th = Math.random() * Math.PI * 2;
        const phi = 0.35 + Math.random() * 1.1;
        ex = sx + Math.sin(phi) * Math.cos(th) * len;
        ey = sy + Math.cos(phi) * len;
        ez = sz + Math.sin(phi) * Math.sin(th) * len;
      }

      let px = sx, py = sy, pz = sz;
      const baseV = b * segs * 2;
      for (let s = 1; s <= segs; s++) {
        const t = s / segs;
        const jScale = s === segs ? 0.0 : (0.14 * Math.sin(t * Math.PI));
        const nx = sx + (ex - sx) * t + (Math.random() - 0.5) * jScale;
        const ny = sy + (ey - sy) * t + (Math.random() - 0.5) * jScale;
        const nz = sz + (ez - sz) * t + (Math.random() - 0.5) * jScale;

        const vi = baseV + (s - 1) * 2;
        cAttr.setXYZ(vi, px, py, pz);
        cAttr.setXYZ(vi + 1, nx, ny, nz);

        const ho = 0.018;
        hAttr.setXYZ(vi, px + (Math.random() - 0.5) * ho, py + (Math.random() - 0.5) * ho, pz + (Math.random() - 0.5) * ho);
        hAttr.setXYZ(vi + 1, nx + (Math.random() - 0.5) * ho, ny + (Math.random() - 0.5) * ho, nz + (Math.random() - 0.5) * ho);

        px = nx; py = ny; pz = nz;
      }
    }
    cAttr.needsUpdate = true;
    hAttr.needsUpdate = true;
  }

  _updateLadderArcs(dtSec) {
    this.ladderPhase = (this.ladderPhase + dtSec * 1.15) % 1.0;
    const attr = this.ladderLines.geometry.getAttribute('position');

    for (let a = 0; a < 2; a++) {
      const p = (this.ladderPhase + a * 0.5) % 1.0;
      const y = this.ladderBaseY + p * (this.ladderTopY - this.ladderBaseY);
      // V-shaped horns flare slightly outward as y rises
      const flare = p * 0.06;
      const lx = this.ladderXLeft - flare;
      const rx = this.ladderXRight + flare;
      const segs = 4;
      let px = lx, py = y, pz = this.ladderZ;

      for (let s = 1; s <= segs; s++) {
        const t = s / segs;
        const arch = Math.sin(t * Math.PI) * (0.04 + p * 0.06);
        const nx = lx + (rx - lx) * t;
        const ny = y + arch + (Math.random() - 0.5) * 0.018;
        const nz = this.ladderZ + (Math.random() - 0.5) * 0.022;
        const vi = a * 8 + (s - 1) * 2;
        attr.setXYZ(vi, px, py, pz);
        attr.setXYZ(vi + 1, nx, ny, nz);
        px = nx; py = ny; pz = nz;
      }
    }
    attr.needsUpdate = true;
  }

  update(dtSec = 0.016) {
    if (!this.group) return;
    if (this.burstRemaining > 0) {
      this.burstRemaining = Math.max(0, this.burstRemaining - dtSec);
    }
    const active = this.continuous || this.burstRemaining > 0;
    this.group.visible = active;

    if (!active) {
      if (this.flashLight) this.flashLight.intensity = 0;
      return;
    }

    const intensityScale = this.continuous ? 1.0 : Math.min(1.0, this.burstRemaining / 0.8);
    this._arcTimer += dtSec;
    if (this._arcTimer >= 0.032) {
      this._arcTimer = 0;
      this._rebuildLightningBolts();
    }
    this._updateLadderArcs(dtSec);

    const nowSec = performance.now() * 0.001;
    this.coronaMesh.scale.setScalar(0.95 + Math.random() * 0.16);
    this.coronaMesh.material.opacity = (0.28 + Math.random() * 0.35) * intensityScale;
    this.coreLines.material.opacity = (0.65 + Math.random() * 0.35) * intensityScale;
    this.haloLines.material.opacity = (0.45 + Math.random() * 0.35) * intensityScale;

    if (this.flashLight) {
      const strobe = Math.random() < 0.35 ? 9.5 : (2.2 + Math.sin(nowSec * 45) * 1.8);
      this.flashLight.intensity = strobe * intensityScale;
      this.flashLight.color.setHex(Math.random() > 0.45 ? 0x7dd3fc : 0xc084fc);
    }

    const sPos = this.sparks.geometry.getAttribute('position');
    const sCol = this.sparks.geometry.getAttribute('color');
    for (let i = 0; i < this.sparkData.length; i++) {
      const sp = this.sparkData[i];
      sp.life += dtSec * sp.speed;
      if (sp.life >= 1.0) {
        sp.life = 0;
        const fromLadder = i < 25;
        if (fromLadder) {
          sp.origin.set((this.ladderXLeft + this.ladderXRight) * 0.5, this.ladderTopY, this.ladderZ);
          sp.vel.set((Math.random() - 0.5) * 0.6, 0.4 + Math.random() * 0.7, (Math.random() - 0.5) * 0.6);
        } else {
          const ang = Math.random() * Math.PI * 2;
          sp.origin.set(
            this.toroidPos.x + Math.cos(ang) * this.toroidR,
            this.toroidPos.y,
            this.toroidPos.z + Math.sin(ang) * this.toroidR
          );
          sp.vel.set(Math.cos(ang) * (0.6 + Math.random() * 1.1), (Math.random() - 0.25) * 1.2, Math.sin(ang) * (0.6 + Math.random() * 1.1));
        }
        sp.isViolet = Math.random() > 0.5;
      }
      const x = sp.origin.x + sp.vel.x * sp.life;
      const y = sp.origin.y + sp.vel.y * sp.life - 0.35 * sp.life * sp.life;
      const z = sp.origin.z + sp.vel.z * sp.life;
      sPos.setXYZ(i, x, y, z);
      const fade = Math.sin(sp.life * Math.PI) * intensityScale;
      if (sp.isViolet) sCol.setXYZ(i, 1.6 * fade, 0.55 * fade, 2.4 * fade);
      else sCol.setXYZ(i, 0.75 * fade, 2.0 * fade, 2.6 * fade);
    }
    sPos.needsUpdate = true;
    sCol.needsUpdate = true;
  }

  dispose() {
    if (this.flashLight && this.flashLight.parent) this.flashLight.parent.remove(this.flashLight);
    if (this.group) {
      if (this.group.parent) this.group.parent.remove(this.group);
      this.group.traverse((c) => {
        if (c.geometry) c.geometry.dispose();
        if (c.material) c.material.dispose();
      });
      this.group = null;
    }
    if (this._sparkTex) {
      this._sparkTex.dispose();
      this._sparkTex = null;
    }
    if (this._audioCtx && typeof this._audioCtx.close === 'function') {
      try { this._audioCtx.close(); } catch (e) {}
    }
    this._audioCtx = null;
  }
}

globalThis.TeslaCoilFX = TeslaCoilFX;
if (typeof module !== 'undefined' && module.exports) module.exports = TeslaCoilFX;