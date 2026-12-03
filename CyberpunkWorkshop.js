class CyberpunkWorkshop {

  constructor() {
        this.root = null;
        this.meshes = [];
        this.edgeLines = [];
        this.groups = {};
        this.lights = [];
        this._materials = {};
        this._edgeMaterials = {};
        this._clayMaterial = null;
        this._whiteMaskMaterial = null;
        this._darkMaskMaterial = null;
        this._renderMode = 'shaded-edges';
        this._plantLushness = 1.25;
        this._plantInstancedMeshes = [];
        this._deskTestBlock = null;
        this._workshopManipulator = null;
        this._activeManipTarget = null;
        this._manipMode = 'planeFlip';
        this._lampControlMode = 'ik';
        this._lampTrackTestBlock = false;
        this._isDraggingLampIK = false;
        this._luxoIkProxy = null;
        this._manipPointerCleanup = null;
      }

  build(app, scene, opts = {}) {
                  const THREE = app.THREE;
                  this.app = app;
                  this.scene = scene;
                  this.THREE = THREE;

                  this.root = new THREE.Group();
                  this.root.name = 'CyberpunkWorkshopRoot';
                  scene.add(this.root);

                  this.groups = {
                    floor: new THREE.Group(),
                    backWall: new THREE.Group(),
                    leftWall: new THREE.Group(),
                    rightWall: new THREE.Group(),
                    frontWall: new THREE.Group(),
                    ceiling: new THREE.Group(),
                    furniture: new THREE.Group(),
                    quirkyProps: new THREE.Group(),
                    plants: new THREE.Group(),
                    machineCradle: new THREE.Group(),
                    skyline: new THREE.Group(),
                    glass: new THREE.Group()
                  };

                  Object.entries(this.groups).forEach(([k, g]) => {
                    g.name = 'workshop-' + k;
                    this.root.add(g);
                  });

                  this._hangingSprites = [];
                  this._textures = [];
                  this._gearsPlinthGroup = null;
                  this.holoTree = null;
                  this.holoFireplace = null;
                  this.espressoMachine = null;
                  this._fireplaceCutout = {
                    enabled: true,
                    wall: 'front',
                    xCenter: -2.10,
                    zCenter: 0.05,
                    width: 1.06,
                    height: 0.98,
                    ...(opts.fireplaceCutout || {})
                  };

                  this._initMaterials(THREE);

                  if (opts.includeBuilding !== false) {
                    this._buildBuildingShell(opts);
                  }
                  if (opts.includeAssets !== false) {
                    this._buildWorkshopAssets(opts);
                  }

                  this._registerSupportSurfaces();
                  this._initWorkshopManipulators();
                  this.setRenderMode(this._renderMode);

                  if (opts.includeChristmasTree !== false) {
                    this._mountHoloChristmasTree().catch((err) => {
                      console.warn('[CyberpunkWorkshop] HoloChristmasTree mount note:', err?.message || err);
                    });
                  }
                  if (opts.includeFireplace !== false) {
                    this._mountHoloFireplace().catch((err) => {
                      console.warn('[CyberpunkWorkshop] HoloFireplace mount note:', err?.message || err);
                    });
                  }
                  if (opts.includeCoffeeMaker !== false) {
                    this._mountEspressoMachine().catch((err) => {
                      console.warn('[CyberpunkWorkshop] EspressoMachine mount note:', err?.message || err);
                    });
                  }

                  return {
                    root: this.root,
                    meshes: this.meshes,
                    groups: this.groups
                  };
                }
  _initMaterials(THREE) {
        this._textures = this._textures || [];

        let seed = 42197;
        const rand = () => {
          seed = (seed * 16807) % 2147483647;
          return (seed - 1) / 2147483646;
        };

        const makeTex = (w, h, drawFn, repX = 1, repY = 1, isColor = true) => {
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          drawFn(ctx, w, h);
          const tex = new THREE.CanvasTexture(canvas);
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.repeat.set(repX, repY);
          if (isColor && 'colorSpace' in tex && THREE.SRGBColorSpace) {
            tex.colorSpace = THREE.SRGBColorSpace;
          }
          this._textures.push(tex);
          return tex;
        };

        // 1. Staggered Brick Color & Bump Texture
        const brickTex = makeTex(256, 256, (ctx, w, h) => {
          ctx.fillStyle = '#8b8580';
          ctx.fillRect(0, 0, w, h);
          const rows = 8;
          const cols = 4;
          const rh = h / rows;
          const rw = w / cols;
          for (let r = 0; r < rows; r++) {
            const offset = (r % 2) * (rw * 0.5);
            for (let c = -1; c <= cols; c++) {
              const v = Math.floor(195 + rand() * 55);
              const warm = Math.floor(v - rand() * 18);
              ctx.fillStyle = `rgb(${v},${warm},${Math.max(140, warm - 14)})`;
              ctx.fillRect(c * rw + offset + 2, r * rh + 2, rw - 4, rh - 4);
            }
          }
          for (let i = 0; i < 650; i++) {
            const g = Math.floor(140 + rand() * 90);
            ctx.fillStyle = `rgba(${g},${g},${g},0.16)`;
            ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 4, 2 + rand() * 3);
          }
        }, 3, 2, true);

        const brickBump = makeTex(256, 256, (ctx, w, h) => {
          ctx.fillStyle = '#404040';
          ctx.fillRect(0, 0, w, h);
          const rows = 8;
          const cols = 4;
          const rh = h / rows;
          const rw = w / cols;
          for (let r = 0; r < rows; r++) {
            const offset = (r % 2) * (rw * 0.5);
            for (let c = -1; c <= cols; c++) {
              const b = Math.floor(195 + rand() * 50);
              ctx.fillStyle = `rgb(${b},${b},${b})`;
              ctx.fillRect(c * rw + offset + 2, r * rh + 2, rw - 4, rh - 4);
            }
          }
        }, 3, 2, false);

        // 2. Organic Wood Grain Texture
        const woodTex = makeTex(256, 256, (ctx, w, h) => {
          ctx.fillStyle = '#dcd4ca';
          ctx.fillRect(0, 0, w, h);
          for (let i = 0; i < 160; i++) {
            const y = rand() * h;
            const thick = 1 + rand() * 3.5;
            const lum = Math.floor(175 + rand() * 65);
            ctx.fillStyle = `rgba(${lum},${Math.floor(lum * 0.94)},${Math.floor(lum * 0.86)},0.35)`;
            ctx.fillRect(0, y, w, thick);
          }
          for (let k = 0; k < 5; k++) {
            const kx = rand() * w;
            const ky = rand() * h;
            ctx.strokeStyle = 'rgba(130, 105, 85, 0.25)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.ellipse(kx, ky, 14 + rand() * 14, 4 + rand() * 5, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        }, 2, 2, true);

        // 3. Mottled Stone & Concrete Aggregate Texture
        const stoneTex = makeTex(256, 256, (ctx, w, h) => {
          ctx.fillStyle = '#d4d8dc';
          ctx.fillRect(0, 0, w, h);
          for (let i = 0; i < 900; i++) {
            const lum = Math.floor(165 + rand() * 80);
            ctx.fillStyle = `rgba(${lum},${lum},${lum},0.28)`;
            ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 8, 2 + rand() * 6);
          }
        }, 2, 2, true);

        const concreteTex = makeTex(256, 256, (ctx, w, h) => {
          ctx.fillStyle = '#d0d4d8';
          ctx.fillRect(0, 0, w, h);
          for (let i = 0; i < 1200; i++) {
            const lum = Math.floor(155 + rand() * 85);
            ctx.fillStyle = `rgba(${lum},${lum},${lum},0.22)`;
            ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 5, 1 + rand() * 5);
          }
          ctx.strokeStyle = 'rgba(110, 115, 120, 0.28)';
          ctx.lineWidth = 1.2;
          for (let c = 0; c < 4; c++) {
            ctx.beginPath();
            let cx = rand() * w;
            let cy = rand() * h;
            ctx.moveTo(cx, cy);
            for (let s = 0; s < 5; s++) {
              cx += (rand() - 0.5) * 45;
              cy += (rand() - 0.5) * 45;
              ctx.lineTo(cx, cy);
            }
            ctx.stroke();
          }
        }, 3, 3, true);

        // 4. Brushed Industrial Metal Texture
        const metalTex = makeTex(256, 256, (ctx, w, h) => {
          ctx.fillStyle = '#e0e4e8';
          ctx.fillRect(0, 0, w, h);
          for (let i = 0; i < 220; i++) {
            const lum = Math.floor(190 + rand() * 58);
            ctx.fillStyle = `rgba(${lum},${lum},${lum},0.3)`;
            ctx.fillRect(0, rand() * h, w, 1);
          }
        }, 1, 1, true);

        // 5. Woven Cyber-Persian Rug Texture
        const rugTex = makeTex(256, 256, (ctx, w, h) => {
          ctx.fillStyle = '#5c1f2e';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#c88a32';
          ctx.lineWidth = 10;
          ctx.strokeRect(10, 10, w - 20, h - 20);
          ctx.strokeStyle = '#1d6b72';
          ctx.lineWidth = 5;
          ctx.strokeRect(24, 24, w - 48, h - 48);
          ctx.fillStyle = '#1b5058';
          ctx.beginPath();
          ctx.moveTo(w * 0.5, 42);
          ctx.lineTo(w - 42, h * 0.5);
          ctx.lineTo(w * 0.5, h - 42);
          ctx.lineTo(42, h * 0.5);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#e2a84b';
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.fillStyle = '#8b2e43';
          ctx.beginPath();
          ctx.arc(w * 0.5, h * 0.5, 28, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          for (let y = 0; y < h; y += 4) {
            ctx.fillStyle = 'rgba(255,255,255,0.06)';
            ctx.fillRect(0, y, w, 1);
          }
        }, 1, 1, true);

        // 6. Slate Chalkboard Texture with Quirky Equations & Robot Doodle
        const chalkTex = makeTex(512, 320, (ctx, w, h) => {
          ctx.fillStyle = '#182421';
          ctx.fillRect(0, 0, w, h);
          for (let i = 0; i < 400; i++) {
            ctx.fillStyle = `rgba(220,235,230,${0.02 + rand() * 0.03})`;
            ctx.fillRect(rand() * w, rand() * h, 14 + rand() * 40, 4 + rand() * 14);
          }
          ctx.strokeStyle = 'rgba(235, 245, 240, 0.85)';
          ctx.lineWidth = 2;
          ctx.font = 'bold 20px monospace';
          ctx.fillStyle = 'rgba(240, 248, 245, 0.88)';
          ctx.fillText('LAB 07: SYNAPSE + COFFEE', 24, 42);
          ctx.font = '15px monospace';
          ctx.fillStyle = 'rgba(110, 235, 255, 0.9)';
          ctx.fillText('dW/dt = η (R - P) * σ(x)', 24, 84);
          ctx.fillStyle = 'rgba(255, 200, 95, 0.9)';
          ctx.fillText('CAUTION: LIVE TESLA COIL!', 24, 118);

          // Sine wave sketch
          ctx.strokeStyle = 'rgba(120, 255, 190, 0.85)';
          ctx.beginPath();
          for (let x = 28; x <= 260; x += 4) {
            const y = 195 + Math.sin((x - 28) * 0.065) * 28 * Math.cos((x - 28) * 0.015);
            if (x === 28) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();

          // Robot doodle on right
          ctx.strokeStyle = 'rgba(245, 245, 240, 0.85)';
          ctx.strokeRect(350, 95, 92, 74);
          ctx.strokeRect(365, 178, 62, 66);
          ctx.beginPath();
          ctx.arc(376, 128, 8, 0, Math.PI * 2);
          ctx.arc(416, 128, 8, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(374, 152);
          ctx.lineTo(418, 152);
          ctx.stroke();
          ctx.fillStyle = 'rgba(255, 150, 200, 0.9)';
          ctx.font = '13px monospace';
          ctx.fillText('<- good bot', 345, 272);
        }, 1, 1, true);

        // 7. Oscilloscope Telemetry Screen Texture
        const scopeTex = makeTex(256, 192, (ctx, w, h) => {
          ctx.fillStyle = '#061a1b';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = 'rgba(0, 235, 210, 0.2)';
          ctx.lineWidth = 1;
          for (let x = 0; x < w; x += 24) {
            ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
          }
          for (let y = 0; y < h; y += 24) {
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
          }
          ctx.strokeStyle = '#1efce0';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          for (let x = 0; x <= w; x += 3) {
            const y = h * 0.45 + Math.sin(x * 0.08) * 32 + Math.cos(x * 0.19) * 14;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
          ctx.strokeStyle = '#ffaa33';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          for (let x = 0; x <= w; x += 4) {
            const y = h * 0.72 + Math.sin(x * 0.13 + 1.2) * 16;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }, 1, 1, true);

        // 8. Retro Arcade Synthwave Screen Texture
        const arcadeTex = makeTex(256, 256, (ctx, w, h) => {
          const grad = ctx.createLinearGradient(0, 0, 0, h);
          grad.addColorStop(0, '#120728');
          grad.addColorStop(0.55, '#3b0b52');
          grad.addColorStop(1, '#090b18');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#ff6b35';
          ctx.beginPath();
          ctx.arc(w * 0.5, h * 0.44, 48, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#00f2fe';
          ctx.lineWidth = 2;
          for (let y = h * 0.55; y < h; y += 16) {
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
          }
          for (let i = -5; i <= 5; i++) {
            ctx.beginPath();
            ctx.moveTo(w * 0.5 + i * 10, h * 0.55);
            ctx.lineTo(w * 0.5 + i * 42, h);
            ctx.stroke();
          }
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 20px monospace';
          ctx.fillText('NEURO-SYNTH', 56, 36);
        }, 1, 1, true);

        // 9. Blueprint Schematic Poster Texture
        const posterTex = makeTex(256, 320, (ctx, w, h) => {
          ctx.fillStyle = '#0e2d4c';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = 'rgba(130, 220, 255, 0.3)';
          ctx.lineWidth = 1;
          for (let x = 16; x < w; x += 24) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
          for (let y = 16; y < h; y += 24) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
          ctx.strokeStyle = '#8ce8ff';
          ctx.lineWidth = 2;
          ctx.strokeRect(12, 12, w - 24, h - 24);
          ctx.beginPath();
          ctx.arc(w * 0.5, h * 0.44, 62, 0, Math.PI * 2);
          ctx.arc(w * 0.5, h * 0.44, 34, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(40, h * 0.44); ctx.lineTo(w - 40, h * 0.44);
          ctx.moveTo(w * 0.5, 58); ctx.lineTo(w * 0.5, h * 0.72);
          ctx.stroke();
          ctx.fillStyle = '#bcefff';
          ctx.font = 'bold 14px monospace';
          ctx.fillText('MK-IV COIL SPEC', 26, h - 28);
        }, 1, 1, true);

        const std = (color, roughness = 0.8, metalness = 0.05, extra = {}) =>
          new THREE.MeshStandardMaterial({
            color,
            roughness,
            metalness,
            ...extra
          });

        this._materials = {
          brick: std(0x8c4a38, 0.86, 0.04, { map: brickTex, bumpMap: brickBump, bumpScale: 0.018 }),
          brickDark: std(0x6b3528, 0.88, 0.04, { map: brickTex, bumpMap: brickBump, bumpScale: 0.018 }),
          stone: std(0x7c848d, 0.82, 0.05, { map: stoneTex, bumpMap: stoneTex, bumpScale: 0.014 }),
          stoneDark: std(0x525962, 0.85, 0.06, { map: stoneTex, bumpMap: stoneTex, bumpScale: 0.014 }),
          woodBeam: std(0x5a3a22, 0.78, 0.03, { map: woodTex, bumpMap: woodTex, bumpScale: 0.012 }),
          woodPlank: std(0x7a5233, 0.72, 0.03, { map: woodTex, bumpMap: woodTex, bumpScale: 0.012 }),
          woodFloor: std(0x45372d, 0.76, 0.04, { map: woodTex, bumpMap: woodTex, bumpScale: 0.01 }),
          concrete: std(0x363c44, 0.88, 0.05, { map: concreteTex, bumpMap: concreteTex, bumpScale: 0.012 }),
          darkMetal: std(0x282e36, 0.45, 0.58, { map: metalTex }),
          steel: std(0x6d7785, 0.38, 0.65, { map: metalTex }),
          copper: std(0xa8643c, 0.36, 0.7, { map: metalTex }),
          brass: std(0xd4a448, 0.30, 0.78, { map: metalTex }),
          crateAmber: std(0xa87832, 0.62, 0.1),
          crateTeal: std(0x2d626b, 0.6, 0.12),
          crateRed: std(0x8f3430, 0.58, 0.15),
          terracotta: std(0xb45b3e, 0.78, 0.04),
          ceramicWhite: std(0xe8e4dc, 0.28, 0.04),
          rubberDark: std(0x1b1f26, 0.90, 0.02),
          soil: std(0x2b1d14, 0.94, 0.0),
          leafDark: std(0x1f5c35, 0.72, 0.04),
          leafMid: std(0x2d7d47, 0.68, 0.04),
          leafBright: std(0x419b58, 0.65, 0.04),
          rug: std(0xffffff, 0.92, 0.0, { map: rugTex }),
          chalkboard: std(0xffffff, 0.88, 0.02, { map: chalkTex }),
          posterBlueprint: new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: posterTex,
            emissive: 0x267aa8,
            emissiveMap: posterTex,
            emissiveIntensity: 0.35,
            roughness: 0.6,
            metalness: 0.05
          }),
          screenCyan: new THREE.MeshStandardMaterial({
            color: 0x1ee3cf,
            emissive: 0x0ea5a0,
            emissiveIntensity: 0.75,
            roughness: 0.25,
            metalness: 0.1
          }),
          screenScope: new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: scopeTex,
            emissive: 0xffffff,
            emissiveMap: scopeTex,
            emissiveIntensity: 0.95,
            roughness: 0.22,
            metalness: 0.08
          }),
          screenArcade: new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: arcadeTex,
            emissive: 0xffffff,
            emissiveMap: arcadeTex,
            emissiveIntensity: 1.0,
            roughness: 0.22,
            metalness: 0.08
          }),
          accentAmber: new THREE.MeshStandardMaterial({
            color: 0xffb347,
            emissive: 0xd97706,
            emissiveIntensity: 0.8,
            roughness: 0.25,
            metalness: 0.1
          }),
          nixieGlow: new THREE.MeshStandardMaterial({
            color: 0xff8c2b,
            emissive: 0xff5500,
            emissiveIntensity: 1.5,
            roughness: 0.2,
            metalness: 0.05
          }),
          accentMagenta: new THREE.MeshStandardMaterial({
            color: 0xe84393,
            emissive: 0xb81d69,
            emissiveIntensity: 0.7,
            roughness: 0.3,
            metalness: 0.1
          }),
          plasmaViolet: new THREE.MeshStandardMaterial({
            color: 0xc084fc,
            emissive: 0x9333ea,
            emissiveIntensity: 1.35,
            roughness: 0.2,
            metalness: 0.05
          }),
          bioGreen: new THREE.MeshStandardMaterial({
            color: 0x4dff88,
            emissive: 0x16c95e,
            emissiveIntensity: 1.15,
            roughness: 0.3,
            metalness: 0.05
          }),
          hologram: new THREE.MeshStandardMaterial({
            color: 0x22f3ff,
            emissive: 0x00d8ff,
            emissiveIntensity: 1.15,
            transparent: true,
            opacity: 0.48,
            wireframe: true
          }),
          glass: new THREE.MeshStandardMaterial({
            color: 0x8ec5dd,
            roughness: 0.15,
            metalness: 0.1,
            transparent: true,
            opacity: 0.22,
            side: THREE.DoubleSide
          })
        };

        this._clayMaterial = new THREE.MeshStandardMaterial({
          color: 0xd4d7dc,
          roughness: 0.85,
          metalness: 0.05,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1
        });

        this._whiteMaskMaterial = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          polygonOffset: true,
          polygonOffsetFactor: 2,
          polygonOffsetUnits: 2
        });

        this._darkMaskMaterial = new THREE.MeshBasicMaterial({
          color: 0x0b1017,
          polygonOffset: true,
          polygonOffsetFactor: 2,
          polygonOffsetUnits: 2
        });

        this._edgeMaterials = {
          subtleDark: new THREE.LineBasicMaterial({ color: 0x14181f, transparent: true, opacity: 0.68 }),
          whiteBg: new THREE.LineBasicMaterial({ color: 0x111111 }),
          darkBg: new THREE.LineBasicMaterial({ color: 0x00e5ff })
        };
      }
  _addPart(group, geometry, matKey, pos = [0, 0, 0], rot = [0, 0, 0], opts = {}) {
    const THREE = this.THREE;
    const mat = typeof matKey === 'string' ? this._materials[matKey] : matKey;
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);

    const isGlass = matKey === 'glass' || opts.isGlass;
    mesh.castShadow = !isGlass && opts.castShadow !== false;
    mesh.receiveShadow = !isGlass && opts.receiveShadow !== false;

    mesh.userData.architectural = true;
    mesh.userData.preserveMaterial = true;
    mesh.userData.originalMaterial = mat;
    mesh.userData.isGlass = Boolean(isGlass);

    if (opts.noEdge !== true) {
      const threshold = opts.edgeThreshold !== undefined ? opts.edgeThreshold : 18;
      const edgesGeo = new THREE.EdgesGeometry(geometry, threshold);
      const line = new THREE.LineSegments(edgesGeo, this._edgeMaterials.subtleDark);
      mesh.add(line);
      this.edgeLines.push(line);
    }

    group.add(mesh);
    this.meshes.push(mesh);
    return mesh;
  }

  _box(group, w, h, d, matKey, pos, rot = [0, 0, 0], opts = {}) {
    return this._addPart(group, new this.THREE.BoxGeometry(w, h, d), matKey, pos, rot, opts);
  }

  _cyl(group, rTop, rBot, h, segs, matKey, pos, rot = [0, 0, 0], opts = {}) {
    return this._addPart(
      group,
      new this.THREE.CylinderGeometry(rTop, rBot, h, segs),
      matKey,
      pos,
      rot,
      opts
    );
  }

  _createArchVoussoirGeo(innerR, outerR, startAng, endAng, depth) {
    const THREE = this.THREE;
    const shape = new THREE.Shape();
    shape.absarc(0, 0, outerR, startAng, endAng, false);
    shape.lineTo(innerR * Math.cos(endAng), innerR * Math.sin(endAng));
    shape.absarc(0, 0, innerR, endAng, startAng, true);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: false,
      curveSegments: 8
    });
    geo.translate(0, 0, -depth * 0.5);
    return geo;
  }

  _buildFloor() {
    const g = this.groups.floor;
    // Main concrete base slab
    this._box(g, 8.32, 0.16, 6.72, 'concrete', [0, -0.08, 0], [0, 0, 0], { castShadow: false });

    // Wood floorboards inlaid across main workspace (running along Z for strong perspective lines)
    const plankCount = 15;
    const plankW = 0.43;
    const totalW = plankCount * 0.45;
    const startX = -totalW * 0.5 + 0.225;
    for (let i = 0; i < plankCount; i++) {
      const px = startX + i * 0.45;
      // Leave recessed trench gap around x = -2.25
      if (Math.abs(px - -2.25) < 0.22) continue;
      this._box(g, plankW, 0.018, 5.4, 'woodFloor', [px, 0.009, -0.05], [0, 0, 0], { castShadow: false });
    }

    // Grated floor cable trench along X = -2.25 and branching to island
    this._box(g, 0.36, 0.014, 4.8, 'darkMetal', [-2.25, 0.007, 0.0], [0, 0, 0], { castShadow: false });
    for (let z = -2.2; z <= 2.2; z += 0.28) {
      this._box(g, 0.30, 0.018, 0.04, 'steel', [-2.25, 0.01, z], [0, 0, 0], { castShadow: false });
    }
    this._box(g, 2.35, 0.014, 0.32, 'darkMetal', [-0.95, 0.007, 0.55], [0, 0, 0], { castShadow: false });
    for (let x = -1.95; x <= 0.05; x += 0.25) {
      this._box(g, 0.04, 0.018, 0.26, 'steel', [x, 0.01, 0.55], [0, 0, 0], { castShadow: false });
    }
  }

  _buildBackWall() {
    const THREE = this.THREE;
    const g = this.groups.backWall;
    const zWall = -3.2;

    // Stone Plinth (segmented ashlar blocks along base)
    this._box(g, 2.75, 0.88, 0.36, 'stoneDark', [-2.625, 0.44, zWall]);
    this._box(g, 2.75, 0.88, 0.36, 'stoneDark', [2.625, 0.44, zWall]);
    for (let i = 0; i < 4; i++) {
      this._box(g, 0.60, 0.88, 0.34, i % 2 === 0 ? 'stoneDark' : 'stone', [-0.93 + i * 0.62, 0.44, zWall]);
    }

    // Brick Gable Wall with Arched Window Cutout (x: -4..4, y: 0.88..4.20..5.45)
    const wallShape = new THREE.Shape();
    wallShape.moveTo(-4.0, 0.88);
    wallShape.lineTo(-1.20, 0.88);
    wallShape.lineTo(-1.20, 2.55);
    wallShape.absarc(0, 2.55, 1.20, Math.PI, 0, true);
    wallShape.lineTo(1.20, 0.88);
    wallShape.lineTo(4.0, 0.88);
    wallShape.lineTo(4.0, 4.20);
    wallShape.lineTo(0, 5.45);
    wallShape.lineTo(-4.0, 4.20);
    wallShape.closePath();

    const wallGeo = new THREE.ExtrudeGeometry(wallShape, {
      depth: 0.32,
      bevelEnabled: false,
      curveSegments: 24
    });
    wallGeo.translate(0, 0, -0.16);
    this._addPart(g, wallGeo, 'brick', [0, 0, zWall]);

    // Subtle horizontal brick relief bands & vertical corner brick piers
    [-3.75, 3.75].forEach((px) => {
      this._box(g, 0.50, 3.30, 0.36, 'brickDark', [px, 2.53, zWall]);
    });
    [1.85, 2.95, 4.10].forEach((py) => {
      this._box(g, 2.15, 0.08, 0.35, 'brickDark', [-2.68, py, zWall]);
      this._box(g, 2.15, 0.08, 0.35, 'brickDark', [2.68, py, zWall]);
    });

    // Elaborate Stonework around the Arched Window
    // Heavy projecting stone sill + sub-ledge
    this._box(g, 2.92, 0.11, 0.48, 'stone', [0, 0.91, zWall + 0.02]);
    this._box(g, 2.68, 0.06, 0.40, 'stoneDark', [0, 0.83, zWall + 0.01]);

    // Alternating Stone Quoins along Left & Right window jambs
    const quoinRows = 6;
    for (let r = 0; r < quoinRows; r++) {
      const wide = r % 2 === 0;
      const qw = wide ? 0.36 : 0.24;
      const qh = 0.24;
      const qy = 1.09 + r * 0.265;
      const offset = qw * 0.5 - 0.04;
      this._box(g, qw, qh, 0.38, wide ? 'stone' : 'stoneDark', [-1.20 - offset, qy, zWall]);
      this._box(g, qw, qh, 0.38, wide ? 'stone' : 'stoneDark', [1.20 + offset, qy, zWall]);
    }

    // Radial Stone Arch Voussoirs + Prominent Keystone
    const voussoirCount = 13;
    const step = Math.PI / voussoirCount;
    const gap = 0.014;
    for (let i = 0; i < voussoirCount; i++) {
      const isKeystone = i === Math.floor(voussoirCount / 2);
      const a0 = i * step + gap * 0.5;
      const a1 = (i + 1) * step - gap * 0.5;
      const outerR = isKeystone ? 1.66 : (i % 2 === 0 ? 1.56 : 1.50);
      const depth = isKeystone ? 0.44 : 0.38;
      const vGeo = this._createArchVoussoirGeo(1.19, outerR, a0, a1, depth);
      this._addPart(g, vGeo, isKeystone ? 'stone' : (i % 2 === 0 ? 'stone' : 'stoneDark'), [0, 2.55, zWall]);
    }

    // Steel Industrial Window Frame, Mullions & Radial Arch Spokes
    const zFrame = zWall - 0.02;
    // Transom bar & vertical mullions
    this._box(g, 2.40, 0.06, 0.07, 'darkMetal', [0, 2.55, zFrame]);
    [-1.17, -0.58, 0, 0.58, 1.17].forEach((mx) => {
      this._box(g, 0.045, 1.62, 0.06, 'darkMetal', [mx, 1.75, zFrame]);
    });
    [1.48, 2.02].forEach((my) => {
      this._box(g, 2.36, 0.035, 0.05, 'darkMetal', [0, my, zFrame]);
    });

    // Arched outer steel rim & inner concentric ring
    const archRimGeo = this._createArchVoussoirGeo(1.14, 1.20, 0, Math.PI, 0.06);
    this._addPart(g, archRimGeo, 'darkMetal', [0, 2.55, zFrame]);
    const innerRingGeo = this._createArchVoussoirGeo(0.58, 0.62, 0, Math.PI, 0.05);
    this._addPart(g, innerRingGeo, 'darkMetal', [0, 2.55, zFrame]);

    // Radial spokes in arch
    [30, 60, 90, 120, 150].forEach((deg) => {
      const rad = (deg * Math.PI) / 180;
      const len = 1.16;
      const cx = Math.cos(rad) * (len * 0.5);
      const cy = 2.55 + Math.sin(rad) * (len * 0.5);
      this._box(g, len, 0.035, 0.05, 'darkMetal', [cx, cy, zFrame], [0, 0, rad]);
    });

    // Window Glass Panes (placed in glass group so can be toggled cleanly)
    this._box(this.groups.glass, 2.36, 1.60, 0.015, 'glass', [0, 1.75, zFrame - 0.03], [0, 0, 0], {
      isGlass: true,
      noEdge: true
    });
    const archGlassShape = new THREE.Shape();
    archGlassShape.absarc(0, 0, 1.16, 0, Math.PI, false);
    archGlassShape.closePath();
    const archGlassGeo = new THREE.ShapeGeometry(archGlassShape, 20);
    this._addPart(this.groups.glass, archGlassGeo, 'glass', [0, 2.55, zFrame - 0.03], [0, 0, 0], {
      isGlass: true,
      noEdge: true
    });

    // Cyberpunk Exterior/Interior Window Details:
    // Exterior rain/exhaust louver hood above arch & conduit junction on sill
    this._box(g, 0.55, 0.24, 0.22, 'darkMetal', [1.95, 1.25, zWall + 0.18]);
    this._cyl(g, 0.045, 0.045, 2.8, 10, 'copper', [1.95, 2.7, zWall + 0.20]);
    this._box(g, 0.36, 0.14, 0.16, 'darkMetal', [0.85, 1.03, zWall + 0.16]);
    this._box(g, 0.28, 0.03, 0.04, 'screenCyan', [0.85, 1.05, zWall + 0.24]);
  }

  _buildLeftWall() {
      const g = this.groups.leftWall;
      const xWall = -4.0;

      this._box(g, 0.34, 0.88, 6.4, 'stoneDark', [xWall, 0.44, 0]);
      this._box(g, 0.32, 3.32, 6.4, 'brick', [xWall, 2.54, 0]);

      [-3.05, -0.70, 0.80, 2.30, 3.05].forEach((pz) => {
        this._box(g, 0.42, 4.18, 0.34, 'stone', [xWall + 0.02, 2.09, pz]);
      });

      this._box(g, 0.38, 0.65, 1.10, 'stoneDark', [xWall + 0.02, 3.25, 1.55]);
      this._box(g, 0.20, 0.52, 0.96, 'darkMetal', [xWall + 0.12, 3.25, 1.55]);
      for (let i = 0; i < 4; i++) {
        this._box(g, 0.08, 0.04, 0.88, 'steel', [xWall + 0.22, 3.06 + i * 0.12, 1.55], [0, 0, -0.35]);
      }

      // Overhead Pipe Run & Cable Tray along Left Wall (conduit drop clear of pilaster & gauges)
      this._box(g, 0.22, 0.05, 6.0, 'steel', [xWall + 0.28, 3.62, 0]);
      this._cyl(g, 0.04, 0.04, 6.0, 10, 'copper', [xWall + 0.22, 3.82, 0], [Math.PI * 0.5, 0, 0]);
      this._cyl(g, 0.032, 0.032, 6.0, 10, 'darkMetal', [xWall + 0.22, 3.94, 0], [Math.PI * 0.5, 0, 0]);

      [-1.4, 1.45, 2.05].forEach((cz) => {
        this._cyl(g, 0.028, 0.028, 1.75, 8, 'steel', [xWall + 0.22, 2.75, cz]);
      });
    }

  _buildRightWall(opts = {}) {
        const THREE = this.THREE;
        const g = this.groups.rightWall;
        const xWall = 4.0;

        const fc = this._fireplaceCutout || { enabled: true, wall: 'front', zCenter: 0.05, width: 1.06, height: 0.98 };
        const hasFireHole = Boolean(fc.enabled && fc.wall === 'right');
        const fz0 = fc.zCenter - fc.width * 0.5;
        const fz1 = fc.zCenter + fc.width * 0.5;
        const fTop = Math.max(0.90, fc.height || 0.98);

        if (hasFireHole) {
          const seg1Len = fz0 - (-3.2);
          if (seg1Len > 0.02) {
            this._box(g, 0.34, 0.88, seg1Len, 'stoneDark', [xWall, 0.44, (-3.2 + fz0) * 0.5]);
          }
          const seg2Len = 1.45 - fz1;
          if (seg2Len > 0.02) {
            this._box(g, 0.34, 0.88, seg2Len, 'stoneDark', [xWall, 0.44, (fz1 + 1.45) * 0.5]);
          }
          this._box(g, 0.34, 0.88, 0.65, 'stoneDark', [xWall, 0.44, 2.875]);
        } else {
          this._box(g, 0.34, 0.88, 4.65, 'stoneDark', [xWall, 0.44, -0.875]);
          this._box(g, 0.34, 0.88, 0.65, 'stoneDark', [xWall, 0.44, 2.875]);
        }

        const wallShape = new THREE.Shape();
        wallShape.moveTo(-3.2, 0.88);
        if (hasFireHole) {
          wallShape.lineTo(fz0, 0.88);
          wallShape.lineTo(fz0, fTop);
          wallShape.lineTo(fz1, fTop);
          wallShape.lineTo(fz1, 0.88);
        }
        wallShape.lineTo(1.45, 0.88);
        wallShape.lineTo(1.45, 2.10);
        wallShape.absarc(2.00, 2.10, 0.55, Math.PI, 0, true);
        wallShape.lineTo(2.55, 0.88);
        wallShape.lineTo(3.2, 0.88);
        wallShape.lineTo(3.2, 4.20);
        wallShape.lineTo(-3.2, 4.20);
        wallShape.closePath();

        const wallGeo = new THREE.ExtrudeGeometry(wallShape, {
          depth: 0.32,
          bevelEnabled: false,
          curveSegments: 16
        });
        wallGeo.translate(0, 0, -0.16);
        this._addPart(g, wallGeo, 'brick', [xWall, 0, 0], [0, -Math.PI * 0.5, 0]);

        if (hasFireHole) {
          this._box(g, 0.48, 0.035, fc.width + 0.16, 'stoneDark', [xWall - 0.05, 0.0175, fc.zCenter]);
          this._box(g, 0.42, 0.08, fc.width + 0.18, 'stone', [xWall - 0.02, fTop + 0.04, fc.zCenter]);
        }

        [-3.05, -0.70, 0.80, 3.05].forEach((pz) => {
          this._box(g, 0.42, 4.18, 0.34, 'stone', [xWall - 0.02, 2.09, pz]);
        });

        for (let r = 0; r < 7; r++) {
          const wide = r % 2 === 0;
          const qd = wide ? 0.28 : 0.20;
          const qy = 0.16 + r * 0.28;
          this._box(g, 0.38, 0.24, qd, wide ? 'stone' : 'stoneDark', [xWall, qy, 1.45 - qd * 0.5 + 0.03]);
          this._box(g, 0.38, 0.24, qd, wide ? 'stone' : 'stoneDark', [xWall, qy, 2.55 + qd * 0.5 - 0.03]);
        }
        const doorArchCount = 9;
        const step = Math.PI / doorArchCount;
        for (let i = 0; i < doorArchCount; i++) {
          const isKey = i === 4;
          const a0 = i * step + 0.012;
          const a1 = (i + 1) * step - 0.012;
          const vGeo = this._createArchVoussoirGeo(0.54, isKey ? 0.84 : 0.76, a0, a1, isKey ? 0.44 : 0.38);
          this._addPart(g, vGeo, isKey ? 'stone' : (i % 2 === 0 ? 'stone' : 'stoneDark'), [xWall, 2.10, 2.00], [0, -Math.PI * 0.5, 0]);
        }

        this._box(g, 0.10, 2.45, 1.06, 'darkMetal', [xWall + 0.05, 1.24, 2.00]);
        this._box(g, 0.06, 0.50, 0.55, 'glass', [xWall + 0.01, 1.72, 2.00], [0, 0, 0], { isGlass: true, noEdge: true });
        this._box(g, 0.05, 0.05, 0.78, 'steel', [xWall - 0.03, 1.05, 2.00]);
        this._box(g, 0.10, 0.26, 0.16, 'darkMetal', [xWall - 0.18, 1.28, 1.18]);
        this._box(g, 0.02, 0.14, 0.10, 'screenCyan', [xWall - 0.23, 1.32, 1.18]);
        this._box(g, 0.16, 0.12, 0.24, 'accentAmber', [xWall - 0.22, 2.95, 2.00]);

        this._cyl(g, 0.035, 0.035, 6.0, 10, 'steel', [xWall - 0.24, 3.78, 0], [Math.PI * 0.5, 0, 0]);
      }

  _buildFrontWallAndLoft() {
        const THREE = this.THREE;
        const g = this.groups.frontWall;
        const zWall = 3.2;

        const fc = this._fireplaceCutout || { enabled: true, wall: 'front', xCenter: -2.10, width: 1.06, height: 0.98 };
        const hasFrontFireHole = Boolean(fc.enabled && fc.wall === 'front');
        const fxCenter = fc.xCenter !== undefined ? fc.xCenter : -2.10;
        const fx0 = fxCenter - fc.width * 0.5;
        const fx1 = fxCenter + fc.width * 0.5;
        const fTop = Math.max(0.90, fc.height || 0.98);

        if (hasFrontFireHole) {
          const leftLen = fx0 - (-4.0);
          if (leftLen > 0.02) {
            this._box(g, leftLen, 0.88, 0.34, 'stoneDark', [(-4.0 + fx0) * 0.5, 0.44, zWall]);
          }
          const rightLen = 4.0 - fx1;
          if (rightLen > 0.02) {
            this._box(g, rightLen, 0.88, 0.34, 'stoneDark', [(fx1 + 4.0) * 0.5, 0.44, zWall]);
          }
        } else {
          this._box(g, 8.0, 0.88, 0.34, 'stoneDark', [0, 0.44, zWall]);
        }

        const wallShape = new THREE.Shape();
        wallShape.moveTo(-4.0, 0.88);
        if (hasFrontFireHole) {
          wallShape.lineTo(fx0, 0.88);
          wallShape.lineTo(fx0, fTop);
          wallShape.lineTo(fx1, fTop);
          wallShape.lineTo(fx1, 0.88);
        }
        wallShape.lineTo(4.0, 0.88);
        wallShape.lineTo(4.0, 4.20);
        wallShape.lineTo(0, 5.45);
        wallShape.lineTo(-4.0, 4.20);
        wallShape.closePath();

        const hole = new THREE.Path();
        hole.absarc(0, 4.05, 0.56, 0, Math.PI * 2, true);
        wallShape.holes.push(hole);

        const wallGeo = new THREE.ExtrudeGeometry(wallShape, { depth: 0.32, bevelEnabled: false, curveSegments: 24 });
        wallGeo.translate(0, 0, -0.16);
        this._addPart(g, wallGeo, 'brick', [0, 0, zWall]);

        if (hasFrontFireHole) {
          // Protruding stone hearth, jambs, mantel & brick chimney breast sticking out under the balcony
          this._box(g, fc.width + 0.30, 0.04, 0.58, 'stoneDark', [fxCenter, 0.02, 2.94]);
          this._box(g, 0.14, fTop, 0.44, 'stone', [fx0 - 0.07, fTop * 0.5, 3.00]);
          this._box(g, 0.14, fTop, 0.44, 'stone', [fx1 + 0.07, fTop * 0.5, 3.00]);
          this._box(g, fc.width + 0.34, 0.10, 0.52, 'stone', [fxCenter, fTop + 0.05, 2.96]);
          const flueH = Math.max(0.2, 2.50 - (fTop + 0.10));
          this._box(g, fc.width + 0.14, flueH, 0.36, 'brickDark', [fxCenter, fTop + 0.10 + flueH * 0.5, 3.03]);
        }

        const oculusSegs = 12;
        const oStep = (Math.PI * 2) / oculusSegs;
        for (let i = 0; i < oculusSegs; i++) {
          const vGeo = this._createArchVoussoirGeo(0.55, 0.76, i * oStep + 0.015, (i + 1) * oStep - 0.015, 0.38);
          this._addPart(g, vGeo, i % 2 === 0 ? 'stone' : 'stoneDark', [0, 4.05, zWall]);
        }
        this._box(g, 1.10, 0.04, 0.05, 'darkMetal', [0, 4.05, zWall]);
        this._box(g, 0.04, 1.10, 0.05, 'darkMetal', [0, 4.05, zWall]);
        this._cyl(this.groups.glass, 0.55, 0.55, 0.02, 20, 'glass', [0, 4.05, zWall], [Math.PI * 0.5, 0, 0], { isGlass: true, noEdge: true });

        // Cantilevered Timber & Stone-Corbel Mezzanine Balcony
        this._box(g, 4.12, 0.14, 1.18, 'woodPlank', [-1.78, 2.62, 2.47]);
        this._box(g, 4.18, 0.20, 0.14, 'woodBeam', [-1.78, 2.56, 1.88]);
        this._box(g, 4.18, 0.05, 0.16, 'darkMetal', [-1.78, 2.46, 1.88]);

        [-3.40, -2.10, -0.90, 0.16].forEach((cx) => {
          this._box(g, 0.24, 0.36, 0.34, 'stone', [cx, 2.38, 2.94]);
        });

        this._box(g, 4.04, 0.07, 0.09, 'woodBeam', [-1.74, 3.46, 1.89]);
        this._box(g, 4.04, 0.04, 0.05, 'woodPlank', [-1.74, 3.02, 1.89]);
        for (let rx = -3.72; rx <= 0.10; rx += 0.37) {
          const isPost = Math.abs(rx - -3.72) < 0.08;
          const w = isPost ? 0.095 : 0.045;
          this._box(g, w, 0.78, w, 'woodBeam', [rx, 3.07, 1.89]);
          if (isPost) this._box(g, 0.12, 0.04, 0.12, 'brass', [rx, 3.51, 1.89]);
        }

        this._box(g, 0.09, 0.78, 0.09, 'woodBeam', [0.28, 3.07, 2.94]);
        this._box(g, 0.12, 0.04, 0.12, 'brass', [0.28, 3.51, 2.94]);

        this._buildSpiralStaircase(g, 0.30, 1.92, 0.0, 2.62, 0.84, 13);

        this._box(g, 0.42, 0.52, 0.18, 'darkMetal', [3.28, 1.65, 2.95]);
        this._box(g, 0.24, 0.06, 0.04, 'accentAmber', [3.28, 1.78, 2.85]);
        this._box(g, 0.65, 0.52, 0.55, 'crateAmber', [-2.85, 2.95, 2.52]);
        this._box(g, 0.52, 0.44, 0.52, 'crateTeal', [-2.15, 2.91, 2.52]);
        this._cyl(g, 0.28, 0.28, 0.35, 14, 'woodBeam', [-1.15, 2.86, 2.54]);
      }
  _buildCeilingAndTrusses() {
    const g = this.groups.ceiling;
    const theta = Math.atan2(1.25, 4.0); // ~17.35 deg slope from (4.0, 4.20) to (0, 5.45)
    const slopeLen = Math.hypot(4.0, 1.25);

    // 4 Heavy Timber King-Post Roof Trusses
    const trussZs = [-2.20, -0.70, 0.80, 2.30];
    trussZs.forEach((tz) => {
      // Stone corbels under truss ends
      this._box(g, 0.26, 0.32, 0.28, 'stone', [-3.74, 3.96, tz]);
      this._box(g, 0.26, 0.32, 0.28, 'stone', [3.74, 3.96, tz]);

      // Horizontal Tie Beam
      this._box(g, 7.72, 0.22, 0.20, 'woodBeam', [0, 4.18, tz]);
      // Central King Post
      this._box(g, 0.18, 1.15, 0.18, 'woodBeam', [0, 4.82, tz]);
      // Principal Sloped Rafters
      this._box(g, slopeLen, 0.20, 0.18, 'woodBeam', [-2.0, 4.825, tz], [0, 0, theta]);
      this._box(g, slopeLen, 0.20, 0.18, 'woodBeam', [2.0, 4.825, tz], [0, 0, -theta]);
      // Diagonal Struts
      this._box(g, 1.75, 0.12, 0.14, 'woodBeam', [-0.95, 4.62, tz], [0, 0, 0.42]);
      this._box(g, 1.75, 0.12, 0.14, 'woodBeam', [0.95, 4.62, tz], [0, 0, -0.42]);

      // Steel gusset brackets at tie-beam center & eaves
      this._box(g, 0.38, 0.30, 0.23, 'darkMetal', [0, 4.24, tz]);
      this._box(g, 0.28, 0.26, 0.23, 'darkMetal', [-3.65, 4.22, tz]);
      this._box(g, 0.28, 0.26, 0.23, 'darkMetal', [3.65, 4.22, tz]);
    });

    // Longitudinal Ridge Beam & Purlins
    this._box(g, 0.18, 0.22, 6.45, 'woodBeam', [0, 5.36, 0]);
    [-2.5, -1.25, 1.25, 2.5].forEach((px) => {
      const py = 5.45 - Math.abs(px) * (1.25 / 4.0) - 0.08;
      this._box(g, 0.14, 0.14, 6.45, 'woodBeam', [px, py, 0]);
    });

    // Secondary Roof Rafters every ~0.55m
    for (let rz = -2.90; rz <= 2.95; rz += 0.55) {
      if (trussZs.some((tz) => Math.abs(tz - rz) < 0.20)) continue;
      this._box(g, slopeLen, 0.11, 0.09, 'woodPlank', [-2.0, 4.90, rz], [0, 0, theta]);
      this._box(g, slopeLen, 0.11, 0.09, 'woodPlank', [2.0, 4.90, rz], [0, 0, -theta]);
    }

    // Sloped Timber Roof Plank Decking above rafters
    this._box(g, slopeLen + 0.15, 0.08, 6.6, 'woodPlank', [-2.0, 4.99, 0], [0, 0, theta]);
    this._box(g, slopeLen + 0.15, 0.08, 6.6, 'woodPlank', [2.0, 4.99, 0], [0, 0, -theta]);

    // Overhead Gantry I-Beam Track & Suspended Industrial Pendant Lamps
    this._box(g, 0.14, 0.18, 4.8, 'steel', [0.25, 4.00, -0.35]);
    [
      [-0.35, -1.85, 2.85],
      [0.25, 0.55, 2.65],
      [-2.10, -0.80, 2.95]
    ].forEach(([lx, lz, ly]) => {
      const cordH = 4.20 - ly;
      this._cyl(g, 0.015, 0.015, cordH, 6, 'darkMetal', [lx, ly + cordH * 0.5, lz]);
      this._cyl(g, 0.06, 0.24, 0.18, 14, 'darkMetal', [lx, ly, lz]);
      this._cyl(g, 0.08, 0.08, 0.06, 10, 'accentAmber', [lx, ly - 0.07, lz]);
    });
  }

  _buildFurniture() {
              const g = this.groups.furniture;
              const makeGrp = (id, label, cx, cy, cz) => {
                const grp = new this.THREE.Group();
                grp.name = id;
                grp.position.set(cx, cy, cz);
                grp.userData.isRoomPropRoot = true;
                grp.userData.roomPropId = id;
                grp.userData.roomPropLabel = label;
                g.add(grp);
                return grp;
              };

              // 1. Main Workbench + Triple Monitors
              const wcx = -0.30, wcz = -1.80;
              const wb = makeGrp('main_workbench', 'Main Workbench & Monitors', wcx, 0, wcz);
              this._box(wb, 2.90, 0.07, 0.86, 'woodPlank', [-0.30 - wcx, 0.86, -2.07 - wcz]);
              this._box(wb, 0.72, 0.07, 1.02, 'woodPlank', [0.80 - wcx, 0.86, -1.15 - wcz]);

              [[-1.68, -2.42], [-1.68, -1.72], [1.08, -2.42], [1.08, -1.72], [1.08, -0.72], [0.52, -0.72]].forEach(([lx, lz]) => {
                this._box(wb, 0.07, 0.83, 0.07, 'darkMetal', [lx - wcx, 0.415, lz - wcz]);
              });
              this._box(wb, 2.75, 0.05, 0.05, 'darkMetal', [-0.30 - wcx, 0.22, -2.42 - wcz]);
              this._box(wb, 0.54, 0.72, 0.70, 'darkMetal', [-1.28 - wcx, 0.36, -2.05 - wcz]);
              [0.14, 0.36, 0.58].forEach((dy) => {
                this._box(wb, 0.48, 0.16, 0.03, 'steel', [-1.28 - wcx, dy, -1.69 - wcz]);
              });

              this._cyl(wb, 0.03, 0.04, 0.55, 10, 'darkMetal', [-0.30 - wcx, 1.15, -2.36 - wcz]);
              this._box(wb, 1.35, 0.04, 0.04, 'steel', [-0.30 - wcx, 1.25, -2.33 - wcz]);
              this._box(wb, 0.74, 0.42, 0.04, 'darkMetal', [-0.30 - wcx, 1.26, -2.26 - wcz]);
              const centerScreen = this._box(wb, 0.68, 0.36, 0.015, 'screenScope', [-0.30 - wcx, 1.26, -2.235 - wcz]);
              centerScreen.name = 'workshopCenterMonitorScreen';
              this.droneCamScreenMesh = null;

              this._box(wb, 0.50, 0.36, 0.04, 'darkMetal', [-0.92 - wcx, 1.24, -2.14 - wcz], [0, 0.42, 0]);
              this._box(wb, 0.45, 0.31, 0.015, 'screenCyan', [-0.90 - wcx, 1.24, -2.12 - wcz], [0, 0.42, 0]);
              this._box(wb, 0.34, 0.52, 0.04, 'darkMetal', [0.30 - wcx, 1.28, -2.14 - wcz], [0, -0.38, 0]);
              this._box(wb, 0.29, 0.46, 0.015, 'accentAmber', [0.28 - wcx, 1.28, -2.12 - wcz], [0, -0.38, 0]);

              this._box(wb, 0.72, 0.012, 0.42, 'crateTeal', [-0.30 - wcx, 0.90, -1.86 - wcz]);
              this._box(wb, 0.42, 0.022, 0.14, 'darkMetal', [-0.38 - wcx, 0.915, -1.78 - wcz]);
              this._box(wb, 0.06, 0.020, 0.10, 'darkMetal', [-0.07 - wcx, 0.914, -1.78 - wcz]);

              this._buildLuxoLamp(g, -1.60, 0.895, -2.06, 1.15);

              const chairGroup = new this.THREE.Group();
              chairGroup.name = 'PrimitiveDeskChairFallback';
              const chairPos = [-0.35, -1.18];
              this._cyl(chairGroup, 0.05, 0.05, 0.42, 10, 'steel', [chairPos[0], 0.25, chairPos[1]]);
              for (let a = 0; a < 5; a++) {
                const ang = (a * Math.PI * 2) / 5;
                this._box(chairGroup, 0.28, 0.035, 0.04, 'darkMetal', [chairPos[0] + Math.cos(ang) * 0.14, 0.07, chairPos[1] + Math.sin(ang) * 0.14], [0, -ang, 0]);
              }
              this._cyl(chairGroup, 0.21, 0.21, 0.07, 16, 'darkMetal', [chairPos[0], 0.49, chairPos[1]]);
              this._box(chairGroup, 0.36, 0.26, 0.06, 'darkMetal', [chairPos[0], 0.72, chairPos[1] + 0.18], [-0.15, 0, 0]);
              g.add(chairGroup);
              this._primitiveChairGroup = chairGroup;

              // 2. Left Shelf Bays
              const shelfBays = [-1.85, -0.80];
              shelfBays.forEach((bz, bayIdx) => {
                const sb = makeGrp(`left_shelf_${bayIdx}`, `Storage Rack ${bayIdx + 1}`, -3.48, 0, bz);
                [-0.48, 0.48].forEach((dz) => {
                  [-0.26, 0.26].forEach((dx) => {
                    this._box(sb, 0.045, 2.42, 0.045, 'darkMetal', [dx, 1.21, dz]);
                  });
                });
                [0.24, 0.76, 1.28, 1.80, 2.32].forEach((sy, tierIdx) => {
                  this._box(sb, 0.56, 0.04, 1.00, 'woodPlank', [0, sy, 0]);
                  if (tierIdx === 0) {
                    this._box(sb, 0.44, 0.32, 0.42, 'crateAmber', [0.02, sy + 0.18, -0.22]);
                    this._box(sb, 0.44, 0.32, 0.42, 'crateTeal', [0.02, sy + 0.18, 0.24]);
                  } else if (tierIdx === 1) {
                    this._box(sb, 0.42, 0.26, 0.38, 'crateTeal', [0.02, sy + 0.15, -0.20]);
                    this._cyl(sb, 0.11, 0.11, 0.34, 12, 'copper', [0.02, sy + 0.19, 0.24]);
                  } else if (tierIdx === 2) {
                    this._box(sb, 0.36, 0.30, 0.36, bayIdx === 0 ? 'steel' : 'crateAmber', [0.02, sy + 0.17, -0.18]);
                    this._cyl(sb, 0.14, 0.14, 0.14, 14, 'copper', [0.02, sy + 0.09, 0.24], [0, 0, Math.PI * 0.5]);
                  } else if (tierIdx === 3) {
                    this._box(sb, 0.40, 0.24, 0.44, 'crateRed', [0.02, sy + 0.14, 0.15]);
                    this._box(sb, 0.38, 0.28, 0.34, 'darkMetal', [0.02, sy + 0.16, -0.24]);
                  }
                });
              });

              [[-3.48, -2.76], [-3.16, -2.80]].forEach(([gx, gz], idx) => {
                const tank = makeGrp(`gas_tank_${idx}`, `Gas Cylinder ${idx + 1}`, gx, 0, gz);
                this._cyl(tank, 0.13, 0.13, 1.25, 14, idx === 0 ? 'crateTeal' : 'crateRed', [0, 0.63, 0]);
                this._cyl(tank, 0.04, 0.13, 0.14, 14, idx === 0 ? 'crateTeal' : 'crateRed', [0, 1.32, 0]);
                this._cyl(tank, 0.03, 0.03, 0.10, 8, 'copper', [0, 1.43, 0]);
              });

              // 3. Server Rack
              const sr = makeGrp('server_rack', 'Server Rack', -3.46, 0, 0.50);
              this._box(sr, 0.64, 2.22, 0.92, 'darkMetal', [0, 1.11, 0]);
              for (let u = 0; u < 6; u++) {
                this._box(sr, 0.04, 0.24, 0.78, 'steel', [0.35, 0.34 + u * 0.31, 0]);
                this._box(sr, 0.02, 0.03, 0.54, u % 2 === 0 ? 'screenCyan' : 'accentMagenta', [0.385, 0.38 + u * 0.31, 0]);
              }
              this._box(g, 0.20, 0.95, 0.72, 'steel', [-3.74, 1.52, 1.55]);
              this._box(g, 0.03, 0.28, 0.38, 'accentAmber', [-3.62, 1.68, 1.55]);

              // 4. East Side Bench + 3D Printer (clean café end at z = -1.05 for Steampunk Coffee Maker)
              const eb = makeGrp('east_bench', 'East Side Bench & Printer', 3.48, 0, -1.62);
              this._box(eb, 0.68, 0.06, 1.96, 'woodPlank', [0, 0.85, 0]);
              [[-0.28, -0.92], [-0.28, 0.92], [0.28, -0.92], [0.28, 0.92]].forEach(([dx, dz]) => {
                this._box(eb, 0.06, 0.82, 0.06, 'darkMetal', [dx, 0.41, dz]);
              });
              this._box(eb, 0.62, 0.04, 1.88, 'darkMetal', [0, 0.24, 0]);
              this._box(eb, 0.52, 0.34, 0.64, 'crateAmber', [0, 0.43, 0.42]);

              this._box(eb, 0.54, 0.58, 0.54, 'darkMetal', [0, 1.17, -0.58]);
              this._box(eb, 0.04, 0.42, 0.42, 'glass', [-0.28, 1.17, -0.58], [0, 0, 0], { isGlass: true, noEdge: true });
              this._box(eb, 0.34, 0.04, 0.34, 'screenCyan', [0, 0.96, -0.58]);
              this._cyl(eb, 0.07, 0.07, 1.45, 10, 'steel', [0.10, 2.15, -0.58]);
              this._cyl(eb, 0.07, 0.07, 0.40, 10, 'steel', [0.22, 2.86, -0.58], [0, 0, Math.PI * 0.5]);

              // Tool pegboard, small shelf & wall monitor cleanly positioned in the open Right Wall bay (z = 0.05) clear of Coffee Maker
              this._box(g, 0.04, 0.96, 1.32, 'darkMetal', [3.81, 1.24, 0.05]);
              for (let t = 0; t < 5; t++) {
                this._box(g, 0.03, 0.28 + (t % 2) * 0.12, 0.05, 'steel', [3.77, 1.28, -0.32 + t * 0.18]);
              }
              this._box(g, 0.28, 0.04, 1.36, 'woodPlank', [3.70, 1.86, 0.05]);
              this._box(g, 0.22, 0.20, 0.26, 'crateTeal', [3.70, 1.98, -0.28]);
              this._box(g, 0.22, 0.20, 0.26, 'crateAmber', [3.70, 1.98, 0.30]);

              this._box(g, 0.08, 0.78, 1.16, 'darkMetal', [3.79, 2.66, 0.05]);
              this._box(g, 0.03, 0.64, 1.02, 'screenCyan', [3.74, 2.66, 0.05]);

              this._rollingIslandGroup = null;
            }
  _buildDistantSkyline() {
    const g = this.groups.skyline;
    // Blocked distant brutalist cyberpunk buildings outside the arched window (z < -6)
    this._box(g, 3.2, 11.0, 2.5, 'stoneDark', [-3.4, 3.5, -8.5]);
    this._box(g, 2.8, 14.0, 2.8, 'concrete', [0.6, 4.8, -10.2]);
    this._box(g, 3.6, 9.5, 2.4, 'stoneDark', [4.2, 2.8, -8.8]);
    // Rooftop antenna & distant neon signage silhouette
    this._cyl(g, 0.05, 0.08, 3.2, 8, 'steel', [0.6, 13.0, -10.2]);
    this._box(g, 1.8, 0.55, 0.14, 'accentMagenta', [0.6, 5.2, -8.75]);
    this._box(g, 1.4, 0.35, 0.14, 'screenCyan', [-2.6, 4.0, -7.2]);
  }

  _setupWorkshopLighting() {
    const THREE = this.THREE;
    if (!this.scene) return;

    // Dramatic angled light streaming through the arched window
    const sun = new THREE.DirectionalLight(0xffe6c7, 1.15);
    sun.position.set(1.4, 5.2, -7.8);
    sun.target.position.set(-0.2, 0.9, -0.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1.0;
    sun.shadow.camera.far = 20.0;
    sun.shadow.camera.left = -6;
    sun.shadow.camera.right = 6;
    sun.shadow.camera.top = 6;
    sun.shadow.camera.bottom = -4;
    sun.shadow.bias = -0.0008;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.lights.push(sun, sun.target);

    // Warm interior pendant bounce over center island/workbench
    const warmFill = new THREE.PointLight(0xffb86c, 0.75, 11, 1.5);
    warmFill.position.set(0.1, 2.55, 0.2);
    this.scene.add(warmFill);
    this.lights.push(warmFill);

    // Subtle cool cyber glow near left server rack & workbench monitors
    const cyberFill = new THREE.PointLight(0x22e3d0, 0.45, 7, 1.6);
    cyberFill.position.set(-2.2, 1.5, -0.4);
    this.scene.add(cyberFill);
    this.lights.push(cyberFill);
  }

  setRenderMode(mode) {
      this._renderMode = mode || 'shaded-edges';
      const THREE = this.THREE;
      if (!this.scene) return;

      const showEdges = this._renderMode !== 'shaded';
      const isWhiteBg = this._renderMode === 'wireframe-white' || this._renderMode === 'xray-white';
      const isDarkWire = this._renderMode === 'wireframe-dark' || this._renderMode === 'xray-dark';
      const isXray = this._renderMode === 'xray-white' || this._renderMode === 'xray-dark';
      const isClay = this._renderMode === 'clay-edges';

      if (isWhiteBg) {
        this.scene.background = new THREE.Color(0xffffff);
      } else if (isDarkWire) {
        this.scene.background = new THREE.Color(0x090d14);
      } else {
        this.scene.background = new THREE.Color(0x11161f);
      }

      const targetEdgeMat = isWhiteBg
        ? this._edgeMaterials.whiteBg
        : isDarkWire
          ? this._edgeMaterials.darkBg
          : this._edgeMaterials.subtleDark;

      this.edgeLines.forEach((line) => {
        line.visible = showEdges;
        line.material = targetEdgeMat;
      });

      if (Array.isArray(this._hangingSprites)) {
        const showSprites = !isWhiteBg && !isDarkWire && !isClay && !isXray;
        this._hangingSprites.forEach((sp) => { sp.visible = showSprites; });
      }

      this.meshes.forEach((m) => {
        if (!m.userData || !m.userData.architectural) return;
        if (m.userData._hiddenForMachine) {
          m.visible = false;
          return;
        }

        if (isXray) {
          m.visible = true;
          if (!this._xrayInvisibleMat) {
            this._xrayInvisibleMat = new THREE.MeshBasicMaterial({
              colorWrite: false,
              depthWrite: false
            });
          }
          m.material = this._xrayInvisibleMat;
          return;
        }

        m.visible = true;
        if (this._renderMode === 'wireframe-white') {
          m.material = m.userData.isGlass ? this._materials.glass : this._whiteMaskMaterial;
        } else if (this._renderMode === 'wireframe-dark') {
          m.material = m.userData.isGlass ? this._materials.glass : this._darkMaskMaterial;
        } else if (isClay) {
          m.material = m.userData.isGlass ? this._materials.glass : this._clayMaterial;
        } else {
          m.material = m.userData.originalMaterial;
        }
      });
    }
  setLayerVisibility(layerName, visible) {
    const g = this.groups[layerName];
    if (g) g.visible = Boolean(visible);
  }

  getCameraPresets() {
            return {
              'inside-wide': {
                label: 'Inside Wide',
                pos: [2.15, 1.80, 0.85],
                target: [-0.45, 1.05, -0.55],
                layers: { ceiling: true, frontWall: true, rightWall: true }
              },
              'fireplace': {
                label: '🔥 Fireplace',
                pos: [-2.10, 1.18, 0.35],
                target: [-2.10, 0.52, 2.86],
                layers: { ceiling: true, frontWall: true, rightWall: true }
              },
              'coffee-maker': {
                label: '☕ Coffee Maker',
                pos: [2.05, 1.38, -0.95],
                target: [3.42, 1.12, -1.05],
                layers: { ceiling: true, frontWall: true, rightWall: true }
              },
              'human-stage': {
                label: 'Human Stage',
                pos: [1.32, 1.44, 1.15],
                target: [0.25, 0.92, 0.25],
                layers: { ceiling: true, frontWall: true, rightWall: true }
              },
              'gears-table': {
                label: 'Hypoid Gears',
                pos: [0.05, 1.56, 1.15],
                target: [1.18, 1.06, 0.06],
                layers: { ceiling: true, frontWall: true, rightWall: true }
              },
              'machine-focus': {
                label: 'Floor Machine',
                pos: [0.25, 1.55, 1.32],
                target: [-1.45, 0.95, 0.45],
                layers: { ceiling: true, frontWall: true, rightWall: true }
              },
              workbench: {
                label: 'Workbench',
                pos: [0.75, 1.58, -0.25],
                target: [-0.45, 1.06, -1.95],
                layers: { ceiling: true, frontWall: true, rightWall: true }
              },
              'desk-test-prop': {
                label: 'Desk Prop & Lamp',
                pos: [0.35, 1.42, -0.92],
                target: [-0.42, 1.02, -1.90],
                layers: { ceiling: true, frontWall: true, rightWall: true }
              },
              'chair-desk': {
                label: 'Chair & Desk',
                pos: [1.05, 1.32, -0.15],
                target: [-0.35, 0.72, -1.12],
                layers: { ceiling: true, frontWall: true, rightWall: true }
              },
              'lamp-desk': {
                label: 'Red Luxo Lamp',
                pos: [-0.75, 1.42, -1.10],
                target: [-1.48, 1.12, -1.92],
                layers: { ceiling: true, frontWall: true, rightWall: true }
              },
              'guitar-wall': {
                label: 'Wall Guitar',
                pos: [-1.85, 1.85, -1.25],
                target: [-2.28, 1.80, -2.90],
                layers: { ceiling: true, frontWall: true, rightWall: true }
              },
              'balcony-stairs': {
                label: 'Balcony & Stairs',
                pos: [-1.15, 1.75, -0.35],
                target: [0.65, 1.45, 2.35],
                layers: { ceiling: true, frontWall: true, rightWall: true }
              },
              'cutaway-34': {
                label: '3/4 Cutaway',
                pos: [6.40, 5.15, 6.15],
                target: [-0.25, 1.25, -0.45],
                layers: { ceiling: false, frontWall: false, rightWall: false }
              },
              window: {
                label: 'Window & Plants',
                pos: [-1.45, 1.65, 0.25],
                target: [0.0, 2.05, -2.95],
                layers: { ceiling: true, frontWall: true, rightWall: true }
              },
              shelves: {
                label: 'Shelves & Rack',
                pos: [0.95, 1.65, 1.25],
                target: [-2.85, 1.55, -1.25],
                layers: { ceiling: true, frontWall: true, rightWall: true }
              },
              'tesla-corner': {
                label: 'Tesla & Bench',
                pos: [0.55, 1.65, -0.65],
                target: [2.65, 1.10, -2.15],
                layers: { ceiling: true, frontWall: true, rightWall: true }
              }
            };
          }
  dispose() {
              if (this._manipPointerCleanup) {
                this._manipPointerCleanup();
                this._manipPointerCleanup = null;
              }
              if (this._workshopManipulator) {
                this._workshopManipulator.dispose();
                this._workshopManipulator = null;
              }
              if (this.luxoLamp) {
                this.luxoLamp.dispose();
                this.luxoLamp = null;
              }
              this._luxoRig = null;
              this._activeManipTarget = null;
              this._luxoIkProxy = null;
              this._deskTestBlock = null;
              this.clearMachineCradle();
              if (this.holoTree) {
                this.holoTree.dispose();
                this.holoTree = null;
              }
              if (this.holoFireplace) {
                this.holoFireplace.dispose();
                this.holoFireplace = null;
              }
              if (this.espressoMachine) {
                this.espressoMachine.dispose();
                this.espressoMachine = null;
              }
              if (Array.isArray(this.teacups)) {
                this.teacups.forEach((tc) => tc?.destroy?.());
                this.teacups = [];
              }
              if (this.teslaFX) {
                this.teslaFX.dispose();
                this.teslaFX = null;
              }
              if (this.scene) {
                this.lights.forEach((l) => this.scene.remove(l));
                if (this.root) this.scene.remove(this.root);
              }
              this.lights = [];
              this.meshes.forEach((m) => {
                if (m.geometry && m.geometry !== this._plantLeafGeo) m.geometry.dispose();
              });
              this._plantInstancedMeshes = [];
              this.edgeLines.forEach((l) => {
                if (l.geometry) l.geometry.dispose();
              });
              if (Array.isArray(this._hangingSprites)) {
                this._hangingSprites.forEach((sp) => sp.material?.dispose?.());
                this._hangingSprites = [];
              }
              if (Array.isArray(this._textures)) {
                this._textures.forEach((tex) => tex?.dispose?.());
                this._textures = [];
              }
              this._plantLeafGeo?.dispose?.();
              this._plantLeafGeo = null;
              this._edisonGlowTex?.dispose?.();
              this._edisonGlowTex = null;
              Object.values(this._materials).forEach((mat) => mat?.dispose?.());
              Object.values(this._edgeMaterials).forEach((mat) => mat?.dispose?.());
              this._clayMaterial?.dispose?.();
              this._whiteMaskMaterial?.dispose?.();
              this._darkMaskMaterial?.dispose?.();
              this._xrayInvisibleMat?.dispose?.();

              this.meshes = [];
              this.edgeLines = [];
              this.groups = {};
              this.root = null;
            }
  getMountPoints() {
      return {
        'floor-pedestal': {
          label: 'Floor Rig',
          surfacePos: [-1.55, 0.0, 0.45],
          defaultScale: 0.42,
          cradleHeight: 0.52,
          camPos: [1.65, 1.65, 2.55],
          camTarget: [-1.55, 1.05, 0.45]
        }
      };
    }
  setIslandPropVisible(visible) {
      const fg = this.groups.furniture;
      if (!fg) return;
      fg.children.forEach((child) => {
        const p = child.position;
        if (p.y > 0.898 && p.y < 1.25 && p.x > -0.25 && p.x < 0.90 && p.z > 0.20 && p.z < 0.95) {
          child.userData._hiddenForMachine = !visible;
          child.visible = Boolean(visible);
        }
      });
    }

  clearMachineCradle() {
      const cg = this.groups.machineCradle;
      if (!cg) return;
      while (cg.children.length > 0) {
        const child = cg.children[0];
        cg.remove(child);
        child.traverse((node) => {
          if (node.geometry) node.geometry.dispose();
        });
      }
      this.meshes = this.meshes.filter((m) => !m.userData || !m.userData.isCradle);
      this.edgeLines = this.edgeLines.filter((l) => !l.userData || !l.userData.isCradle);
    }

  buildMachineCradle(mountKey = 'floor-pedestal', scale = 0.42, gridDims = null, opts = {}) {
        this.clearMachineCradle();
        const THREE = this.THREE;
        const cg = this.groups.machineCradle;
        if (!cg) return null;

        const mounts = this.getMountPoints();
        const spec = mounts['floor-pedestal'];
        const [mx, sy, mz] = spec.surfacePos;
        const ch = spec.cradleHeight;

        const gridW = gridDims ? gridDims.dx * scale : scale * 1.1;
        const gridD = gridDims ? gridDims.dz * scale : scale * 2.1;
        const gridH = gridDims ? gridDims.dy * scale : scale * 2.1;
        const localMinY = gridDims ? gridDims.minY : -1.05;
        const topDeckY = sy + ch;
        const machineY = topDeckY - localMinY * scale;

        if (opts && opts.placementOnly) {
          return {
            x: mx,
            y: machineY,
            z: mz,
            scale,
            camPos: [mx + Math.max(2.5, gridD * 2.1), topDeckY + gridH * 0.82 + 0.55, mz + Math.max(2.0, gridD * 1.9)],
            camTarget: [mx, topDeckY + gridH * 0.48, mz]
          };
        }

        const halfW = gridW * 0.5;
        const halfD = gridD * 0.5;
        const pedR = Math.max(0.18, Math.min(0.42, Math.max(halfW, halfD) * 0.68));
        const hubY = sy + 0.34;
        const up = new THREE.Vector3(0, 1, 0);

        const tagCradle = (mesh) => {
          mesh.userData.isCradle = true;
          mesh.traverse((n) => { n.userData.isCradle = true; });
          return mesh;
        };

        const addStrut = (pA, pB, r, matKey) => {
          const delta = new THREE.Vector3().subVectors(pB, pA);
          const len = delta.length();
          if (len < 0.01) return;
          const mid = pA.clone().lerp(pB, 0.5);
          const m = this._cyl(cg, r, r, len, 16, matKey, [mid.x, mid.y, mid.z], [0, 0, 0], { noEdge: true });
          m.quaternion.setFromUnitVectors(up, delta.normalize());
          tagCradle(m);
        };

        tagCradle(this._cyl(cg, pedR * 1.05, pedR * 1.18, 0.08, 48, 'darkMetal', [mx, sy + 0.04, mz], [0, 0, 0], { noEdge: true }));
        tagCradle(this._cyl(cg, pedR * 0.72, pedR * 0.82, 0.24, 48, 'concrete', [mx, sy + 0.20, mz], [0, 0, 0], { noEdge: true }));
        tagCradle(this._cyl(cg, pedR * 0.78, pedR * 0.78, 0.05, 48, 'copper', [mx, sy + 0.16, mz], [0, 0, 0], { noEdge: true }));
        tagCradle(this._cyl(cg, pedR * 0.76, pedR * 0.76, 0.028, 48, 'screenCyan', [mx, sy + 0.24, mz], [0, 0, 0], { noEdge: true }));
        tagCradle(this._cyl(cg, pedR * 0.86, pedR * 0.70, 0.09, 48, 'darkMetal', [mx, hubY + 0.04, mz], [0, 0, 0], { noEdge: true }));
        tagCradle(this._cyl(cg, pedR * 0.68, pedR * 0.68, 0.025, 48, 'screenCyan', [mx, topDeckY - 0.05, mz], [0, 0, 0], { noEdge: true }));

        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
          const hubOrigin = new THREE.Vector3(mx + sx * (pedR * 0.45), hubY, mz + sz * (pedR * 0.45));
          const postSocket = new THREE.Vector3(mx + sx * halfW, topDeckY - 0.015, mz + sz * halfD);
          addStrut(hubOrigin, postSocket, 0.022, 'steel');
          tagCradle(this._cyl(cg, 0.028, 0.034, 0.04, 16, 'copper', [postSocket.x, topDeckY - 0.018, postSocket.z], [0, 0, 0], { noEdge: true }));
        });

        this.setRenderMode(this._renderMode);

        return {
          x: mx,
          y: machineY,
          z: mz,
          scale,
          camPos: [mx + Math.max(2.5, gridD * 2.1), topDeckY + gridH * 0.82 + 0.55, mz + Math.max(2.0, gridD * 1.9)],
          camTarget: [mx, topDeckY + gridH * 0.48, mz]
        };
      }
  updateAutoCutaway(cameraPos, manualLayers = {}) {
      if (!cameraPos || !this.groups) return;
      const manual = (name) => manualLayers[name] !== false;

      if (this.groups.frontWall) {
        this.groups.frontWall.visible = manual('frontWall') && cameraPos.z <= 2.75;
      }
      if (this.groups.backWall) {
        this.groups.backWall.visible = manual('backWall') && cameraPos.z >= -2.75;
      }
      if (this.groups.rightWall) {
        this.groups.rightWall.visible = manual('rightWall') && cameraPos.x <= 3.55;
      }
      if (this.groups.leftWall) {
        this.groups.leftWall.visible = manual('leftWall') && cameraPos.x >= -3.55;
      }
      if (this.groups.ceiling) {
        this.groups.ceiling.visible = manual('ceiling') && cameraPos.y <= 4.05;
      }
    }

  _buildHangingEdisonLights() {
      const THREE = this.THREE;
      const g = this.groups.ceiling;
      if (!g) return;

      if (!this._edisonGlowTex) {
        const size = 96;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const half = size / 2;
        const img = ctx.createImageData(size, size);
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const dx = (x + 0.5 - half) / half;
            const dy = (y + 0.5 - half) / half;
            const r = Math.min(1.0, Math.sqrt(dx * dx + dy * dy));
            const a = r >= 1.0 ? 0.0 : Math.pow(1.0 - r, 2.8);
            const idx = (y * size + x) * 4;
            img.data[idx] = 255;
            img.data[idx + 1] = 255;
            img.data[idx + 2] = 255;
            img.data[idx + 3] = Math.round(a * 255);
          }
        }
        ctx.putImageData(img, 0, 0);
        this._edisonGlowTex = new THREE.CanvasTexture(canvas);
      }

      this._hangingGlowItems = [];

      const bulbProfile = new THREE.SplineCurve([
        new THREE.Vector2(0.030, -0.055),
        new THREE.Vector2(0.036, -0.075),
        new THREE.Vector2(0.062, -0.115),
        new THREE.Vector2(0.078, -0.160),
        new THREE.Vector2(0.072, -0.205),
        new THREE.Vector2(0.045, -0.235),
        new THREE.Vector2(0.0, -0.245)
      ]);
      const glassGeo = new THREE.LatheGeometry(bulbProfile.getPoints(24), 24);

      const coilPts = [new THREE.Vector3(-0.012, -0.09, 0), new THREE.Vector3(-0.032, -0.155, 0)];
      for (let i = 1; i < 64; i++) {
        const t = i / 64;
        const x = -0.032 + t * 0.064;
        const r = 0.014 * Math.pow(Math.sin(t * Math.PI), 0.35);
        const ang = t * 5 * Math.PI * 2;
        coilPts.push(new THREE.Vector3(x, -0.16 + r * Math.sin(ang), r * Math.cos(ang)));
      }
      coilPts.push(new THREE.Vector3(0.032, -0.155, 0), new THREE.Vector3(0.012, -0.09, 0));
      const coilGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPts), 80, 0.0028, 5, false);

      const hangingSpecs = [
        { pos: [-0.35, 2.78, -1.85], col: 0xffaa22, hasLight: true, lightIntensity: 1.05 },
        { pos: [0.25, 2.58, 0.55], col: 0x00f0ff, hasLight: true, lightIntensity: 0.95 },
        { pos: [-2.10, 2.88, -0.80], col: 0xff22aa, hasLight: true, lightIntensity: 0.95 },
        { pos: [-1.45, 2.55, 0.45], col: 0x22ff88, hasLight: true, lightIntensity: 0.95 },
        { pos: [-1.15, 3.05, -2.25], col: 0x4488ff, hasLight: false },
        { pos: [1.35, 2.92, -1.35], col: 0xaa55ff, hasLight: false },
        { pos: [-2.65, 2.75, 0.85], col: 0xffdd44, hasLight: false },
        { pos: [1.65, 2.85, 0.85], col: 0xff5533, hasLight: false },
        { pos: [-0.45, 3.15, 1.45], col: 0x33ffcc, hasLight: false }
      ];

      hangingSpecs.forEach((spec) => {
        const [bx, by, bz] = spec.pos;
        const roofY = 5.42 - Math.abs(bx) * (1.25 / 4.0);
        const cordLen = Math.max(0.25, roofY - by);

        this._cyl(g, 0.008, 0.008, cordLen, 6, 'darkMetal', [bx, by + cordLen * 0.5, bz], [0, 0, 0], { noEdge: true });
        this._cyl(g, 0.034, 0.038, 0.06, 12, 'copper', [bx, by - 0.025, bz]);

        const c = new THREE.Color(spec.col);
        const glassMat = new THREE.MeshPhysicalMaterial({
          color: c.clone().lerp(new THREE.Color(0xffffff), 0.35),
          emissive: c,
          emissiveIntensity: 1.25,
          transparent: true,
          opacity: 0.62,
          roughness: 0.08,
          depthWrite: false
        });
        this._addPart(g, glassGeo, glassMat, [bx, by, bz], [0, 0, 0], { isGlass: true, noEdge: true, castShadow: false });

        const coilMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: c.clone().lerp(new THREE.Color(0xffffff), 0.55),
          emissiveIntensity: 3.5,
          roughness: 0.2
        });
        this._addPart(g, coilGeo, coilMat, [bx, by, bz], [0, 0, 0], { noEdge: true, castShadow: false });

        const spMat = new THREE.SpriteMaterial({
          map: this._edisonGlowTex,
          color: c,
          transparent: true,
          opacity: 0.48,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const sprite = new THREE.Sprite(spMat);
        sprite.position.set(bx, by - 0.16, bz);
        sprite.scale.set(0.55, 0.55, 1);
        g.add(sprite);
        this._hangingSprites.push(sprite);
        this._hangingGlowItems.push({ glassMat, coilMat, spMat, baseGlass: 1.25, baseCoil: 3.5, baseSprite: 0.48 });

        if (spec.hasLight && this.scene) {
          const pt = new THREE.PointLight(spec.col, spec.lightIntensity || 0.95, 6.2, 1.35);
          pt.position.set(bx, by - 0.18, bz);
          pt.userData.baseIntensity = pt.intensity;
          pt.userData.isHangingLight = true;
          this.scene.add(pt);
          this.lights.push(pt);
        }
      });
    }

  _buildExtraDetails() {
            const THREE = this.THREE;
            const bw = this.groups.backWall;
            const lw = this.groups.leftWall;
            const rw = this.groups.rightWall;
            const fw = this.groups.frontWall;
            const cg = this.groups.ceiling;
            const fg = this.groups.furniture;
            const qp = this.groups.quirkyProps || fg;

            const addCable = (parent, pts, radius = 0.016, matKey = 'rubberDark') => {
              const vectors = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
              const curve = new THREE.CatmullRomCurve3(vectors);
              const geo = new THREE.TubeGeometry(curve, 26, radius, 6, false);
              return this._addPart(parent, geo, matKey, [0, 0, 0], [0, 0, 0], { noEdge: true, castShadow: false });
            };
            const addTorus = (parent, r, tube, matKey, pos, rot = [0, 0, 0], opts = {}) =>
              this._addPart(parent, new THREE.TorusGeometry(r, tube, 10, 24), matKey, pos, rot, { edgeThreshold: 34, ...opts });
            const addSphere = (parent, r, matKey, pos, opts = {}) =>
              this._addPart(parent, new THREE.SphereGeometry(r, 14, 10), matKey, pos, [0, 0, 0], { edgeThreshold: 34, ...opts });
            const tagAction = (mesh, action) => { if (mesh) mesh.userData.workshopAction = action; return mesh; };
            const makePropGroup = (id, label, x, y, z, parent = qp) => {
              const grp = new THREE.Group();
              grp.name = `prop_${id}`;
              grp.position.set(x, y, z);
              grp.userData.isRoomPropRoot = true;
              grp.userData.roomPropId = id;
              grp.userData.roomPropLabel = label;
              parent.add(grp);
              return grp;
            };

            const clockGrp = makePropGroup('wall_clock', 'Workshop Clock', -2.96, 3.12, -2.99, bw);
            this._cyl(clockGrp, 0.28, 0.28, 0.07, 20, 'darkMetal', [0, 0, 0], [Math.PI * 0.5, 0, 0]);
            this._cyl(clockGrp, 0.22, 0.22, 0.08, 20, 'ceramicWhite', [0, 0, 0.01], [Math.PI * 0.5, 0, 0]);
            this._box(clockGrp, 0.025, 0.13, 0.02, 'darkMetal', [0, 0.04, 0.06]);
            this._box(clockGrp, 0.10, 0.025, 0.02, 'crateRed', [0.05, 0, 0.06]);

            const nixieShelfGrp = makePropGroup('nixie_wall_shelf', 'Nixie Wall Shelf', 2.95, 2.02, -2.90, bw);
            this._box(nixieShelfGrp, 0.96, 0.045, 0.28, 'woodPlank', [0, 0, 0]);
            this._box(nixieShelfGrp, 0.04, 0.18, 0.24, 'darkMetal', [-0.37, -0.10, -0.02]);
            this._box(nixieShelfGrp, 0.04, 0.18, 0.24, 'darkMetal', [0.37, -0.10, -0.02]);
            this._box(nixieShelfGrp, 0.44, 0.05, 0.13, 'brass', [-0.10, 0.045, 0]);
            for (let i = 0; i < 5; i++) {
              const nx = -0.26 + i * 0.08;
              this._cyl(nixieShelfGrp, 0.026, 0.026, 0.115, 10, 'glass', [nx, 0.125, 0], [0, 0, 0], { isGlass: true, noEdge: true });
              this._cyl(nixieShelfGrp, 0.012, 0.012, 0.085, 8, 'nixieGlow', [nx, 0.12, 0], [0, 0, 0], { noEdge: true });
            }
            this._box(nixieShelfGrp, 0.16, 0.20, 0.12, 'crateTeal', [0.29, 0.12, 0]);
            this._box(nixieShelfGrp, 0.12, 0.10, 0.10, 'steel', [0.29, 0.27, 0]);
            this._box(nixieShelfGrp, 0.08, 0.025, 0.02, 'screenCyan', [0.29, 0.275, 0.055]);

            this._box(bw, 0.30, 0.24, 0.03, 'accentMagenta', [0.55, 3.10, -3.38]);
            this._box(bw, 0.09, 0.11, 0.03, 'accentMagenta', [0.43, 3.25, -3.38], [0, 0, 0.35]);
            this._box(bw, 0.09, 0.11, 0.03, 'accentMagenta', [0.67, 3.25, -3.38], [0, 0, -0.35]);

            const gyroGrp = makePropGroup('wall_gyro_art', 'Kinetic Gyro Art', -2.55, 3.74, -3.01, bw);
            this._box(gyroGrp, 0.56, 0.56, 0.04, 'darkMetal', [0, 0, 0]);
            addSphere(gyroGrp, 0.055, 'nixieGlow', [0, 0, 0.05], { noEdge: true });
            addTorus(gyroGrp, 0.22, 0.012, 'screenCyan', [0, 0, 0.05], [0.5, 0.4, 0.4], { noEdge: true });
            addTorus(gyroGrp, 0.22, 0.012, 'accentMagenta', [0, 0, 0.05], [-0.5, 0.4, -0.6], { noEdge: true });
            addTorus(gyroGrp, 0.22, 0.012, 'bioGreen', [0, 0, 0.05], [1.2, -0.3, 0.2], { noEdge: true });

            this._box(bw, 0.62, 0.62, 0.12, 'darkMetal', [2.55, 2.95, -3.00]);
            this._cyl(bw, 0.24, 0.24, 0.14, 16, 'steel', [2.55, 2.95, -2.98], [Math.PI * 0.5, 0, 0]);
            const fanBladesGroup = new THREE.Group();
            fanBladesGroup.position.set(2.55, 2.95, -2.90);
            for (let b = 0; b < 4; b++) {
              this._box(fanBladesGroup, 0.38, 0.06, 0.03, 'darkMetal', [0, 0, 0], [0, 0, (b * Math.PI) / 2 + 0.35]);
            }
            bw.add(fanBladesGroup);
            this._exhaustFanBlades = fanBladesGroup;
            this._exhaustFanSpeed = 2.6;

            this._box(bw, 0.68, 0.85, 0.02, 'posterBlueprint', [1.95, 2.15, -3.02]);

            const terraGrp = makePropGroup('terrarium_dome', 'Bio-Mushroom Terrarium', -0.68, 0.965, -3.02, bw);
            this._cyl(terraGrp, 0.22, 0.24, 0.05, 16, 'brass', [0, 0.025, 0]);
            this._cyl(terraGrp, 0.20, 0.20, 0.03, 14, 'soil', [0, 0.055, 0], [0, 0, 0], { noEdge: true });
            addSphere(terraGrp, 0.08, 'leafMid', [-0.05, 0.075, 0.02], { noEdge: true });
            addSphere(terraGrp, 0.07, 'leafDark', [0.07, 0.065, -0.03], { noEdge: true });
            [[0, 0.105, 0.01], [0.06, 0.095, 0.05], [-0.06, 0.095, -0.03]].forEach(([mx, my, mz]) => {
              this._cyl(terraGrp, 0.008, 0.01, 0.045, 6, 'ceramicWhite', [mx, my - 0.015, mz], [0, 0, 0], { noEdge: true });
              addSphere(terraGrp, 0.022, 'bioGreen', [mx, my + 0.01, mz], { noEdge: true });
            });
            const domeGeo = new THREE.SphereGeometry(0.205, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
            this._addPart(terraGrp, domeGeo, 'glass', [0, 0.05, 0], [0, 0, 0], { isGlass: true, noEdge: true });

            const herbGrp = makePropGroup('herb_planter', 'UV Herb Planter', 2.15, 1.17, -2.92, bw);
            this._box(herbGrp, 0.88, 0.16, 0.26, 'woodPlank', [0, 0.08, 0]);
            this._box(herbGrp, 0.80, 0.04, 0.20, 'soil', [0, 0.15, 0], [0, 0, 0], { noEdge: true });
            for (let s = 0; s < 5; s++) {
              const sx = -0.32 + s * 0.16;
              this._cyl(herbGrp, 0.01, 0.01, 0.09, 6, 'leafDark', [sx, 0.20, 0], [0, 0, 0], { noEdge: true });
              addSphere(herbGrp, 0.045, s % 2 === 0 ? 'leafBright' : 'leafMid', [sx, 0.25, 0], { noEdge: true });
            }
            this._box(herbGrp, 0.86, 0.05, 0.22, 'darkMetal', [0, 0.49, 0]);
            this._box(herbGrp, 0.04, 0.34, 0.04, 'steel', [-0.41, 0.32, -0.04]);
            this._box(herbGrp, 0.04, 0.34, 0.04, 'steel', [0.41, 0.32, -0.04]);
            this._cyl(herbGrp, 0.016, 0.016, 0.78, 8, 'plasmaViolet', [0, 0.45, 0], [0, 0, Math.PI * 0.5], { noEdge: true });

            const nixieGrp = makePropGroup('nixie_dock', 'Nixie Clock Dock', 0.74, 0.895, -2.26, qp);
            this._box(nixieGrp, 0.42, 0.045, 0.14, 'woodBeam', [0, 0.023, 0]);
            for (let d = 0; d < 6; d++) {
              const dx = -0.16 + d * 0.064;
              this._cyl(nixieGrp, 0.022, 0.024, 0.02, 10, 'brass', [dx, 0.055, 0]);
              this._cyl(nixieGrp, 0.019, 0.019, 0.085, 10, 'glass', [dx, 0.105, 0], [0, 0, 0], { isGlass: true, noEdge: true });
              this._cyl(nixieGrp, 0.008, 0.008, 0.055, 8, 'nixieGlow', [dx, 0.100, 0], [0, 0, 0], { noEdge: true });
            }

            const toolboxGrp = makePropGroup('floor_toolbox', 'Amber Toolbox', 0.35, 0.0, -1.55, fg);
            toolboxGrp.rotation.y = -0.25;
            this._box(toolboxGrp, 0.42, 0.22, 0.22, 'crateAmber', [0, 0.11, 0]);
            this._box(toolboxGrp, 0.18, 0.04, 0.04, 'steel', [0, 0.24, 0]);

            const teslaGrp = makePropGroup('tesla_coil', 'Tesla Coil Cart', 2.35, 0.0, -2.42, qp);
            this._box(teslaGrp, 0.64, 0.05, 0.56, 'darkMetal', [0, 0.10, 0]);
            this._box(teslaGrp, 0.64, 0.05, 0.56, 'woodPlank', [0, 0.58, 0]);
            [[-0.27, -0.23], [0.27, -0.23], [-0.27, 0.23], [0.27, 0.23]].forEach(([dx, dz]) => {
              this._box(teslaGrp, 0.045, 0.50, 0.045, 'steel', [dx, 0.34, dz]);
              this._cyl(teslaGrp, 0.035, 0.035, 0.04, 10, 'rubberDark', [dx, 0.035, dz], [Math.PI * 0.5, 0, 0]);
            });
            tagAction(this._box(teslaGrp, 0.36, 0.30, 0.34, 'crateRed', [0, 0.27, 0]), 'teslaCoil');
            this._cyl(teslaGrp, 0.04, 0.05, 0.08, 10, 'ceramicWhite', [-0.12, 0.46, 0]);
            this._cyl(teslaGrp, 0.04, 0.05, 0.08, 10, 'ceramicWhite', [0.12, 0.46, 0]);
            tagAction(addTorus(teslaGrp, 0.21, 0.018, 'copper', [0, 0.65, 0], [Math.PI * 0.5, 0, 0]), 'teslaCoil');
            tagAction(addTorus(teslaGrp, 0.17, 0.018, 'copper', [0, 0.68, 0], [Math.PI * 0.5, 0, 0]), 'teslaCoil');
            tagAction(this._cyl(teslaGrp, 0.075, 0.075, 0.72, 16, 'copper', [0, 0.98, 0]), 'teslaCoil');
            tagAction(addTorus(teslaGrp, 0.17, 0.055, 'steel', [0, 1.38, 0], [Math.PI * 0.5, 0, 0]), 'teslaCoil');
            this._cyl(teslaGrp, 0.008, 0.008, 0.36, 8, 'steel', [-0.14, 0.76, 0.20], [0, 0, 0.22]);
            this._cyl(teslaGrp, 0.008, 0.008, 0.36, 8, 'steel', [-0.02, 0.76, 0.20], [0, 0, -0.22]);
            addCable(teslaGrp, [[-0.17, 0.88, 0.20], [-0.11, 0.93, 0.20], [-0.05, 0.91, 0.20], [0.01, 0.88, 0.20]], 0.009, 'screenCyan');

            this._cyl(fg, 0.07, 0.07, 0.22, 12, 'screenCyan', [-3.46, 2.45, -2.05]);
            this._cyl(fg, 0.07, 0.07, 0.22, 12, 'accentMagenta', [-3.46, 2.45, -1.82]);
            this._cyl(fg, 0.08, 0.08, 0.18, 12, 'copper', [-3.46, 2.43, -1.55]);
            this._box(fg, 0.34, 0.24, 0.38, 'darkMetal', [-3.46, 2.46, -0.92]);
            this._box(fg, 0.02, 0.14, 0.22, 'screenScope', [-3.28, 2.48, -0.92]);
            this._box(fg, 0.28, 0.22, 0.42, 'crateTeal', [-3.46, 1.93, -0.82]);
            this._box(fg, 0.03, 0.08, 0.26, 'accentAmber', [-3.31, 1.94, -0.82]);

            [-1.95, 0.05, 1.55].forEach((vz) => {
              this._cyl(lw, 0.025, 0.025, 0.12, 8, 'brass', [-3.70, 3.82, vz], [0, 0, Math.PI * 0.5]);
              addTorus(lw, 0.095, 0.016, 'crateRed', [-3.63, 3.82, vz], [0, Math.PI * 0.5, 0]);
              this._box(lw, 0.016, 0.18, 0.016, 'crateRed', [-3.63, 3.82, vz]);
            });

            const oscGrp = makePropGroup('oscilloscope_cart', 'Oscilloscope Cart', 3.22, 0.0, 0.62, fg);
            oscGrp.rotation.y = -0.35;
            this._box(oscGrp, 0.56, 0.72, 0.46, 'darkMetal', [0, 0.40, 0]);
            this._box(oscGrp, 0.44, 0.32, 0.38, 'steel', [0, 0.92, 0]);
            this._box(oscGrp, 0.02, 0.20, 0.26, 'screenScope', [-0.21, 0.94, 0]);

            this._cyl(rw, 0.085, 0.085, 0.48, 12, 'crateRed', [3.74, 1.05, 1.18]);
            this._cyl(rw, 0.03, 0.04, 0.08, 8, 'darkMetal', [3.74, 1.33, 1.18]);

            const dimmerGrp = makePropGroup('wall_dimmer', 'Wall Dimmer Box', 3.81, 1.66, 1.18, rw);
            tagAction(this._box(dimmerGrp, 0.08, 0.28, 0.20, 'darkMetal', [0, 0, 0]), 'dimmerSwitch');
            const dimmerKnob = tagAction(this._cyl(dimmerGrp, 0.042, 0.046, 0.04, 14, 'brass', [-0.06, 0.05, 0], [0, 0, Math.PI * 0.5]), 'dimmerSwitch');
            this._dimmerKnobMesh = dimmerKnob;
            tagAction(this._box(dimmerGrp, 0.02, 0.028, 0.08, 'accentAmber', [-0.06, -0.09, 0]), 'dimmerSwitch');

            const spoolsGrp = makePropGroup('wire_spools', 'Wire Spools Rack', 3.65, 1.90, -2.05, rw);
            this._cyl(spoolsGrp, 0.018, 0.018, 0.72, 8, 'steel', [0, 0, 0], [Math.PI * 0.5, 0, 0]);
            [[-0.20, 'screenCyan'], [0, 'accentMagenta'], [0.20, 'crateAmber']].forEach(([dz, mat]) => {
              this._cyl(spoolsGrp, 0.12, 0.12, 0.08, 14, 'darkMetal', [0, 0, dz], [Math.PI * 0.5, 0, 0]);
              this._cyl(spoolsGrp, 0.095, 0.095, 0.055, 14, mat, [0, 0, dz], [Math.PI * 0.5, 0, 0]);
            });

            const ceilMonGrp = makePropGroup('ceiling_monitor', 'Ceiling Scope Monitor', -0.95, 2.85, -0.65, cg);
            this._cyl(ceilMonGrp, 0.025, 0.025, 1.25, 8, 'darkMetal', [0, 0.70, 0]);
            this._box(ceilMonGrp, 0.62, 0.38, 0.05, 'darkMetal', [0, 0, 0], [0.22, 0.35, 0]);
            this._box(ceilMonGrp, 0.54, 0.30, 0.02, 'screenScope', [0.01, -0.005, 0.025], [0.22, 0.35, 0]);

            const gaugeGrp = makePropGroup('left_gauge_cluster', 'Wall Pressure Gauges', -3.79, 2.52, 0.25, lw);
            this._box(gaugeGrp, 0.06, 0.38, 0.54, 'darkMetal', [0, 0, 0]);
            this._cyl(gaugeGrp, 0.085, 0.085, 0.05, 14, 'copper', [0.06, 0.03, -0.15], [0, 0, Math.PI * 0.5]);
            this._cyl(gaugeGrp, 0.085, 0.085, 0.05, 14, 'copper', [0.06, 0.03, 0.15], [0, 0, Math.PI * 0.5]);
            this._cyl(gaugeGrp, 0.065, 0.065, 0.06, 14, 'screenCyan', [0.075, 0.03, -0.15], [0, 0, Math.PI * 0.5]);
            this._cyl(gaugeGrp, 0.065, 0.065, 0.06, 14, 'accentAmber', [0.075, 0.03, 0.15], [0, 0, Math.PI * 0.5]);

            this._box(qp, 2.15, 0.008, 1.38, 'rug', [-0.35, 0.022, -1.20], [0, 0.03, 0], { castShadow: false });

            const chalkGrp = makePropGroup('wall_chalkboard', 'Wall Chalkboard', 2.25, 1.75, 3.00, fw);
            this._box(chalkGrp, 1.38, 0.94, 0.04, 'woodBeam', [0, 0, 0]);
            this._box(chalkGrp, 1.28, 0.84, 0.02, 'chalkboard', [0, 0, -0.022]);
            this._box(chalkGrp, 1.32, 0.05, 0.09, 'woodBeam', [0, -0.46, -0.05]);
            this._cyl(chalkGrp, 0.01, 0.01, 0.08, 6, 'ceramicWhite', [-0.20, -0.43, -0.06], [0, 0, Math.PI * 0.5]);
            this._cyl(chalkGrp, 0.01, 0.01, 0.07, 6, 'screenCyan', [-0.03, -0.43, -0.06], [0, 0, Math.PI * 0.5]);

            const holoGrp = makePropGroup('hologram_pedestal', 'Hologram Pedestal', 2.16, 0.0, 2.34, qp);
            tagAction(this._cyl(holoGrp, 0.26, 0.32, 0.10, 8, 'darkMetal', [0, 0.05, 0]), 'hologram');
            tagAction(this._cyl(holoGrp, 0.16, 0.22, 0.64, 8, 'steel', [0, 0.42, 0]), 'hologram');
            tagAction(this._cyl(holoGrp, 0.24, 0.18, 0.09, 8, 'darkMetal', [0, 0.78, 0]), 'hologram');
            tagAction(this._cyl(holoGrp, 0.16, 0.16, 0.025, 16, 'screenCyan', [0, 0.83, 0], [0, 0, 0], { noEdge: true }), 'hologram');
            addTorus(holoGrp, 0.20, 0.014, 'brass', [0, 0.83, 0], [Math.PI * 0.5, 0, 0]);
            const holoKnot = new THREE.TorusKnotGeometry(0.15, 0.042, 48, 8, 2, 3);
            this._holoMesh = tagAction(this._addPart(holoGrp, holoKnot, 'hologram', [0, 1.24, 0], [0.4, 0.6, 0.2], { noEdge: true, castShadow: false }), 'hologram');
            this._holoRingMesh = addTorus(holoGrp, 0.26, 0.005, 'screenCyan', [0, 1.24, 0], [Math.PI * 0.42, 0.2, 0], { noEdge: true, castShadow: false });
            this._holoSpinSpeed = 0.55;
          }
  _buildHangingPlant(parentGroup, x, y, z, roofY = null, seed = 1, scale = 1.0, pottedOnly = false) {
      const THREE = this.THREE;
      if (!parentGroup) return;

      // Deterministic pseudo-random helper so plant geometry is reproducible across rebuilds
      let s = Math.abs(Math.floor(seed * 9301 + 49297)) % 233280;
      const rand = () => {
        s = (s * 9301 + 49297) % 233280;
        return s / 233280;
      };

      if (!this._plantLeafGeo) {
        // Tapered diamond leaf blade lying along +Y
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.quadraticCurveTo(0.026, 0.036, 0, 0.088);
        shape.quadraticCurveTo(-0.026, 0.036, 0, 0);
        this._plantLeafGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.005, bevelEnabled: false, curveSegments: 4 });
        this._plantLeafGeo.translate(0, 0, -0.0025);
      }

      const leafMats = ['leafDark', 'leafMid', 'leafBright'];
      const potH = 0.14 * scale;
      const rimY = y + potH * 0.5;

      // Cord & 3-wire hanger if suspended from ceiling/beam
      if (!pottedOnly && roofY !== null) {
        const hookY = rimY + 0.18 * scale;
        const cordLen = Math.max(0.10, roofY - hookY);
        this._cyl(parentGroup, 0.007, 0.007, cordLen, 6, 'darkMetal', [x, hookY + cordLen * 0.5, z], [0, 0, 0], { noEdge: true });
        for (let w = 0; w < 3; w++) {
          const ang = (w * Math.PI * 2) / 3 + rand() * 0.4;
          const rx = x + Math.cos(ang) * 0.055 * scale;
          const rz = z + Math.sin(ang) * 0.055 * scale;
          const pA = new THREE.Vector3(x, hookY, z);
          const pB = new THREE.Vector3(x + Math.cos(ang) * 0.11 * scale, rimY, z + Math.sin(ang) * 0.11 * scale);
          const mid = pA.clone().lerp(pB, 0.5);
          const wireLen = pA.distanceTo(pB);
          const wire = this._cyl(parentGroup, 0.004, 0.004, wireLen, 5, 'darkMetal', [mid.x, mid.y, mid.z], [0, 0, 0], { noEdge: true });
          wire.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pB.clone().sub(pA).normalize());
          void rx; void rz;
        }
      }

      // Tapered pot + soil disc
      this._cyl(parentGroup, 0.115 * scale, 0.078 * scale, potH, 12, 'terracotta', [x, y, z]);
      this._cyl(parentGroup, 0.105 * scale, 0.105 * scale, 0.015 * scale, 10, 'soil', [x, rimY - 0.005 * scale, z], [0, 0, 0], { noEdge: true });

      // Crown rosette of upright/arched leaves
      const crownCount = 9;
      for (let i = 0; i < crownCount; i++) {
        const yaw = (i / crownCount) * Math.PI * 2 + (rand() - 0.5) * 0.35;
        const tilt = 0.45 + rand() * 0.75;
        const lScale = (0.85 + rand() * 0.55) * scale;
        const lx = x + Math.cos(yaw) * 0.03 * scale;
        const lz = z + Math.sin(yaw) * 0.03 * scale;
        const leaf = this._addPart(
          parentGroup,
          this._plantLeafGeo,
          leafMats[i % leafMats.length],
          [lx, rimY, lz],
          [0, -yaw + Math.PI * 0.5, 0],
          { edgeThreshold: 32 }
        );
        leaf.rotateX(tilt);
        leaf.scale.set(lScale, lScale, lScale);
      }

      // 5 cascading procedural trailing vines with alternating angled leaves
      const vineCount = pottedOnly ? 3 : 5;
      for (let v = 0; v < vineCount; v++) {
        const baseYaw = (v / vineCount) * Math.PI * 2 + (rand() - 0.5) * 0.45;
        const segs = pottedOnly ? 3 : (5 + Math.floor(rand() * 4));
        let vx = x + Math.cos(baseYaw) * 0.105 * scale;
        let vy = rimY - 0.01 * scale;
        let vz = z + Math.sin(baseYaw) * 0.105 * scale;
        let outSpeed = (0.045 + rand() * 0.03) * scale;
        const dropStep = (0.068 + rand() * 0.025) * scale;

        for (let seg = 0; seg < segs; seg++) {
          const nx = vx + Math.cos(baseYaw + (rand() - 0.5) * 0.3) * outSpeed;
          const ny = vy - dropStep;
          const nz = vz + Math.sin(baseYaw + (rand() - 0.5) * 0.3) * outSpeed;
          outSpeed *= 0.55; // curves outward over pot rim, then drapes straight down

          const p0 = new THREE.Vector3(vx, vy, vz);
          const p1 = new THREE.Vector3(nx, ny, nz);
          const mid = p0.clone().lerp(p1, 0.5);
          const segLen = p0.distanceTo(p1);
          const stem = this._cyl(parentGroup, 0.005 * scale, 0.004 * scale, segLen, 5, 'leafDark', [mid.x, mid.y, mid.z], [0, 0, 0], { noEdge: true });
          stem.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());

          // Pair of alternating leaves along the trailing stem
          const lSize = Math.max(0.45, 1.0 - seg * 0.10) * scale;
          const sideSign = seg % 2 === 0 ? 1 : -1;
          const leaf = this._addPart(
            parentGroup,
            this._plantLeafGeo,
            leafMats[(v + seg) % leafMats.length],
            [mid.x, mid.y, mid.z],
            [0, -baseYaw + sideSign * 0.9, 0],
            { edgeThreshold: 32 }
          );
          leaf.rotateX(1.35 + (rand() - 0.5) * 0.45);
          leaf.scale.set(lSize, lSize * 0.95, lSize);

          vx = nx;
          vy = ny;
          vz = nz;
        }
      }
    }

  setLightLevel(level = 0.45) {
      const lv = Math.max(0.0, Math.min(2.0, Number(level)));

      const hangFactor = lv <= 0.55 ? (lv / 0.55) * 1.15 : 1.15 + ((lv - 0.55) / 0.95) * 0.25;
      const mainFactor = lv <= 0.48 ? 0.0 : ((lv - 0.48) / 1.02) * 1.25;

      this.lights.forEach((l) => {
        if (l && l.isLight) {
          if (l.userData.baseIntensity === undefined) {
            l.userData.baseIntensity = l.intensity;
          }
          if (l.userData.isDeskLampLight) {
            l.intensity = this._deskLampOn === false
              ? 0
              : l.userData.baseIntensity * Math.max(0.35, Math.min(1.15, 0.35 + lv * 0.7));
            return;
          }
          const f = l.userData.isHangingLight ? hangFactor : mainFactor;
          l.intensity = l.userData.baseIntensity * f;
        }
      });

      if (Array.isArray(this._hangingGlowItems)) {
        const glowFactor = lv <= 0.55 ? (lv / 0.55) : 1.0;
        this._hangingGlowItems.forEach((item) => {
          item.glassMat.emissiveIntensity = item.baseGlass * glowFactor;
          item.coilMat.emissiveIntensity = 0.06 + (item.baseCoil - 0.06) * glowFactor;
          item.spMat.opacity = item.baseSprite * glowFactor;
        });
      }
    }

  _buildLuxoLamp(g, bx, by, bz, yaw = 1.15) {
          const THREE = this.THREE;
          if (typeof globalThis.LuxoLamp3D !== 'undefined') {
            if (this.luxoLamp) {
              this.luxoLamp.dispose();
              this.luxoLamp = null;
            }
            const lamp = globalThis.LuxoLamp3D.mountInto({ THREE, scene: this.scene }, g, {
              position: [bx, by, bz],
              rotationY: yaw,
              materials: this._materials,
              edgeMaterial: this._edgeMaterials.subtleDark,
              enabled: true,
              onPartCreated: (mesh, line) => {
                this.meshes.push(mesh);
                if (line) this.edgeLines.push(line);
              },
              onLightCreated: (spot, target) => {
                if (this.scene) {
                  this.lights.push(spot, target);
                }
              }
            });
            this.luxoLamp = lamp;
            this._luxoRig = lamp.getRig();
            if (this._luxoRig?.group) {
              this._luxoRig.group.name = 'WorkshopLuxoRedLamp';
              this._luxoRig.group.userData.isRoomPropRoot = true;
              this._luxoRig.group.userData.roomPropId = 'WorkshopLuxoRedLamp';
              this._luxoRig.group.userData.roomPropLabel = 'Red Luxo Lamp';
            }
            this._luxoBulbMat = this._luxoRig.bulbMat;
            this._deskLampLight = this._luxoRig.spot;
            this._deskLampOn = true;
            return lamp.getObject3D();
          }
          return null;
        }
  setDeskLampOn(on) {
        this._deskLampOn = Boolean(on);
        if (this.luxoLamp) {
          this.luxoLamp.setOn(this._deskLampOn);
          return;
        }
        if (this._luxoBulbMat) {
          this._luxoBulbMat.emissiveIntensity = this._deskLampOn ? 2.2 : 0.04;
        }
        if (this._deskLampLight) {
          this._deskLampLight.intensity = this._deskLampOn ? (this._deskLampLight.userData.baseIntensity || 1.35) : 0.0;
        }
      }
  getGearsTableMount() {
      return this.getGearsMountPoint();
    }
  setIslandTableVisible(visible) {
      if (this._rollingIslandGroup) {
        this._rollingIslandGroup.visible = Boolean(visible);
      }
    }

  triggerTeslaBurst(durationSec = 4.8) {
      if (!this.teslaFX && typeof globalThis.TeslaCoilFX !== 'undefined' && this.app && this.scene) {
        this.teslaFX = new globalThis.TeslaCoilFX(this.app, this.scene);
      }
      if (this.teslaFX) {
        this.teslaFX.triggerBurst(durationSec);
      }
    }

  setTeslaContinuous(enabled) {
      if (!this.teslaFX && typeof globalThis.TeslaCoilFX !== 'undefined' && this.app && this.scene) {
        this.teslaFX = new globalThis.TeslaCoilFX(this.app, this.scene);
      }
      if (this.teslaFX) {
        this.teslaFX.setContinuous(enabled);
      }
    }

  update(dtSec = 0.016) {
                if (this.holoTree) {
                  this.holoTree.update(dtSec);
                }
                if (this.holoFireplace && typeof this.holoFireplace.update === 'function') {
                  this.holoFireplace.update(dtSec);
                }
                if (this.espressoMachine && typeof this.espressoMachine.update === 'function') {
                  this.espressoMachine.update(dtSec);
                }
                if (this._workshopManipulator) {
                  this._workshopManipulator.update(dtSec);
                }
                this._updateLuxoTracking(dtSec);
                if (this.scene) {
                  const strayDrone = this.scene.getObjectByName?.('WorkshopDroneCamMonitor');
                  if (strayDrone && strayDrone.visible) {
                    strayDrone.visible = false;
                  }
                }
                if (this.teslaFX) {
                  this.teslaFX.update(dtSec);
                }
                if (Array.isArray(this.teacups)) {
                  for (const tc of this.teacups) {
                    tc?.update?.(dtSec);
                  }
                }
                if (this._exhaustFanBlades) {
                  this._exhaustFanBlades.rotation.z -= dtSec * (this._exhaustFanSpeed ?? 2.6);
                }
                if (this._holoMesh) {
                  const t = performance.now() * 0.001;
                  this._holoMesh.rotation.y += dtSec * (this._holoSpinSpeed ?? 0.55);
                  this._holoMesh.rotation.x += dtSec * 0.22;
                  this._holoMesh.position.y = 1.24 + Math.sin(t * 2.1) * 0.03;
                }
                if (this._holoRingMesh) {
                  this._holoRingMesh.rotation.z += dtSec * 0.45;
                }
              }
  _buildSpiralStaircase(g, cx, cz, yBottom, yTop, radius = 0.84, steps = 13) {
      const THREE = this.THREE;
      this._cyl(g, 0.18, 0.22, 0.16, 12, 'stoneDark', [cx, yBottom + 0.08, cz]);
      this._cyl(g, 0.085, 0.095, (yTop - yBottom) + 0.86, 16, 'darkMetal', [cx, yBottom + (yTop - yBottom + 0.86) * 0.5, cz]);
      this._cyl(g, 0.125, 0.125, 0.06, 16, 'brass', [cx, yTop + 0.86, cz]);

      const buildWedgeGeo = (rIn, rOut, halfAngle, thickness) => {
        const shape = new THREE.Shape();
        shape.absarc(0, 0, rOut, -halfAngle, halfAngle, false);
        shape.lineTo(rIn * Math.cos(halfAngle), rIn * Math.sin(halfAngle));
        shape.absarc(0, 0, rIn, halfAngle, -halfAngle, true);
        shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 6 });
        geo.rotateX(-Math.PI * 0.5);
        return geo;
      };

      const wedgeGeo = buildWedgeGeo(0.11, radius, 0.22, 0.052);
      const topWedgeGeo = buildWedgeGeo(0.11, radius, 0.30, 0.060);

      const startAng = -Math.PI * 0.82;
      const sweep = Math.PI * 1.40;
      const stepH = (yTop - yBottom) / steps;
      const postPts = [];

      for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1);
        const ang = startAng + t * sweep;
        const y = yBottom + (i + 1) * stepH;
        const dirX = Math.cos(ang);
        const dirZ = Math.sin(ang);
        const isTop = i === steps - 1;

        this._cyl(g, 0.115, 0.115, 0.06, 12, 'darkMetal', [cx, y - 0.04, cz]);
        const midR = radius * 0.50;
        this._box(g, radius * 0.78, 0.028, 0.07, 'darkMetal', [cx + dirX * midR, y - 0.02, cz + dirZ * midR], [0, -ang, 0]);
        this._addPart(g, isTop ? topWedgeGeo : wedgeGeo, 'woodPlank', [cx, y - 0.026, cz], [0, -ang, 0]);

        const outerX = cx + dirX * (radius * 0.94);
        const outerZ = cz + dirZ * (radius * 0.94);
        this._cyl(g, 0.015, 0.015, 0.84, 8, 'steel', [outerX, y + 0.42, outerZ]);
        postPts.push([outerX, y + 0.84, outerZ]);
      }

      // Smooth natural spiral handrail ending cleanly at the top stanchion with a brass finial
      const lastPt = postPts[postPts.length - 1];
      this._addPart(g, new THREE.SphereGeometry(0.036, 12, 10), 'brass', lastPt, [0, 0, 0], { noEdge: true });

      const curve = new THREE.CatmullRomCurve3(postPts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      const railGeo = new THREE.TubeGeometry(curve, 44, 0.022, 8, false);
      this._addPart(g, railGeo, 'brass', [0, 0, 0], [0, 0, 0], { edgeThreshold: 36 });
    }
  buildPlants(lushness = 1.25) {
      const THREE = this.THREE;
      const pg = this.groups.plants;
      if (!pg || !THREE) return;

      this._plantLushness = Math.max(0.25, Math.min(2.0, Number(lushness) || 1.0));

      // Cleanly dispose any prior plant batch
      while (pg.children.length > 0) {
        const child = pg.children[0];
        pg.remove(child);
        if (child.geometry && child.geometry !== this._plantLeafGeo) child.geometry.dispose();
      }
      this._plantInstancedMeshes = [];
      this.meshes = this.meshes.filter((m) => !m.userData?.isPlant);
      this.edgeLines = this.edgeLines.filter((l) => !l.userData?.isPlant);

      if (!this._plantLeafGeo) {
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.quadraticCurveTo(0.030, 0.040, 0, 0.098);
        shape.quadraticCurveTo(-0.030, 0.040, 0, 0);
        this._plantLeafGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.005, bevelEnabled: false, curveSegments: 4 });
        this._plantLeafGeo.translate(0, 0, -0.0025);
      }

      // Most plants hang low & lush right in front of the big arched window!
      const spots = [
        { x: -0.96, y: 2.68, z: -2.76, roofY: 4.95, seed: 11, scale: 1.05, potted: false },
        { x: -0.44, y: 2.94, z: -2.68, roofY: 5.15, seed: 23, scale: 1.15, potted: false },
        { x:  0.08, y: 2.54, z: -2.82, roofY: 5.30, seed: 37, scale: 1.10, potted: false },
        { x:  0.58, y: 2.84, z: -2.68, roofY: 5.12, seed: 53, scale: 1.08, potted: false },
        { x:  1.02, y: 2.44, z: -2.84, roofY: 4.92, seed: 71, scale: 1.00, potted: false },
        { x:  1.18, y: 1.03, z: -2.96, roofY: null, seed: 89, scale: 0.92, potted: true },
        { x: -1.10, y: 1.03, z: -2.96, roofY: null, seed: 103, scale: 0.88, potted: true },
        { x: -2.75, y: 3.12, z: -0.70, roofY: 4.28, seed: 127, scale: 1.05, potted: false },
        { x:  2.35, y: 3.18, z: -0.70, roofY: 4.42, seed: 149, scale: 1.00, potted: false }
      ];

      const leafBuckets = [[], [], []];
      const stemMatrices = [];
      const dummy = new THREE.Object3D();
      const upVec = new THREE.Vector3(0, 1, 0);
      const tmpQuat = new THREE.Quaternion();
      const stemVec = new THREE.Vector3();

      const addPartTagged = (geo, matKey, pos, rot = [0, 0, 0], opts = {}) => {
        const m = this._addPart(pg, geo, matKey, pos, rot, opts);
        m.userData.isPlant = true;
        m.children.forEach((c) => { c.userData.isPlant = true; });
        return m;
      };

      for (const sp of spots) {
        let s = Math.abs(Math.floor(sp.seed * 9301 + 49297)) % 233280;
        const rand = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };

        const sc = sp.scale;
        const potH = 0.14 * sc;
        const rimY = sp.y + potH * 0.5;

        if (!sp.potted && sp.roofY !== null) {
          const hookY = rimY + 0.18 * sc;
          const cordLen = Math.max(0.10, sp.roofY - hookY);
          const cord = this._cyl(pg, 0.007, 0.007, cordLen, 6, 'darkMetal', [sp.x, hookY + cordLen * 0.5, sp.z], [0, 0, 0], { noEdge: true });
          cord.userData.isPlant = true;
          for (let w = 0; w < 3; w++) {
            const ang = (w * Math.PI * 2) / 3 + rand() * 0.4;
            const pA = new THREE.Vector3(sp.x, hookY, sp.z);
            const pB = new THREE.Vector3(sp.x + Math.cos(ang) * 0.11 * sc, rimY, sp.z + Math.sin(ang) * 0.11 * sc);
            const mid = pA.clone().lerp(pB, 0.5);
            const wire = this._cyl(pg, 0.004, 0.004, pA.distanceTo(pB), 5, 'darkMetal', [mid.x, mid.y, mid.z], [0, 0, 0], { noEdge: true });
            wire.quaternion.setFromUnitVectors(upVec, pB.clone().sub(pA).normalize());
            wire.userData.isPlant = true;
          }
        }

        addPartTagged(new THREE.CylinderGeometry(0.115 * sc, 0.078 * sc, potH, 12), 'terracotta', [sp.x, sp.y, sp.z]);
        addPartTagged(new THREE.CylinderGeometry(0.105 * sc, 0.105 * sc, 0.015 * sc, 10), 'soil', [sp.x, rimY - 0.005 * sc, sp.z], [0, 0, 0], { noEdge: true });

        const crownCount = Math.round(10 * this._plantLushness);
        for (let i = 0; i < crownCount; i++) {
          const yaw = (i / crownCount) * Math.PI * 2 + (rand() - 0.5) * 0.4;
          const tilt = 0.42 + rand() * 0.80;
          const lSc = (0.85 + rand() * 0.60) * sc;
          dummy.position.set(sp.x + Math.cos(yaw) * 0.035 * sc, rimY, sp.z + Math.sin(yaw) * 0.035 * sc);
          dummy.rotation.set(0, -yaw + Math.PI * 0.5, 0);
          dummy.rotateX(tilt);
          dummy.scale.setScalar(lSc);
          dummy.updateMatrix();
          leafBuckets[i % 3].push(dummy.matrix.clone());
        }

        const baseVines = sp.potted ? 5 : 8;
        const vineCount = Math.max(3, Math.round(baseVines * this._plantLushness));
        for (let v = 0; v < vineCount; v++) {
          const baseYaw = (v / vineCount) * Math.PI * 2 + (rand() - 0.5) * 0.45;
          const baseSegs = sp.potted ? 5 : (10 + Math.floor(rand() * 6));
          const segs = Math.max(3, Math.round(baseSegs * Math.min(1.45, 0.55 + this._plantLushness * 0.55)));
          let vx = sp.x + Math.cos(baseYaw) * 0.105 * sc;
          let vy = rimY - 0.01 * sc;
          let vz = sp.z + Math.sin(baseYaw) * 0.105 * sc;
          let outSpeed = (0.048 + rand() * 0.032) * sc;
          const dropStep = (0.072 + rand() * 0.025) * sc;

          for (let seg = 0; seg < segs; seg++) {
            const nx = vx + Math.cos(baseYaw + (rand() - 0.5) * 0.35) * outSpeed;
            const ny = Math.max(1.02, vy - dropStep);
            const nz = vz + Math.sin(baseYaw + (rand() - 0.5) * 0.35) * outSpeed;
            outSpeed *= 0.58;

            const p0 = new THREE.Vector3(vx, vy, vz);
            const p1 = new THREE.Vector3(nx, ny, nz);
            const segLen = p0.distanceTo(p1);
            if (segLen < 0.005) break;

            stemVec.subVectors(p1, p0).normalize();
            tmpQuat.setFromUnitVectors(upVec, stemVec);
            dummy.position.copy(p0).lerp(p1, 0.5);
            dummy.quaternion.copy(tmpQuat);
            dummy.scale.set(sc, segLen, sc);
            dummy.updateMatrix();
            stemMatrices.push(dummy.matrix.clone());

            const leavesPerNode = this._plantLushness >= 0.9 ? 2 : 1;
            for (let lp = 0; lp < leavesPerNode; lp++) {
              const lSize = Math.max(0.48, 1.05 - seg * 0.055) * sc * (0.85 + rand() * 0.3);
              const sideSign = ((seg + lp) % 2 === 0) ? 1 : -1;
              dummy.position.copy(p0).lerp(p1, 0.35 + lp * 0.4);
              dummy.rotation.set(0, -baseYaw + sideSign * (0.85 + rand() * 0.45), 0);
              dummy.rotateX(1.28 + (rand() - 0.5) * 0.5);
              dummy.scale.set(lSize, lSize * 0.98, lSize);
              dummy.updateMatrix();
              leafBuckets[(v + seg + lp) % 3].push(dummy.matrix.clone());
            }

            vx = nx; vy = ny; vz = nz;
            if (ny <= 1.03) break;
          }
        }
      }

      const leafMatKeys = ['leafDark', 'leafMid', 'leafBright'];
      leafMatKeys.forEach((mk, idx) => {
        const mats = leafBuckets[idx];
        if (mats.length === 0) return;
        const mat = this._materials[mk];
        const im = new THREE.InstancedMesh(this._plantLeafGeo, mat, mats.length);
        mats.forEach((m, i) => im.setMatrixAt(i, m));
        im.instanceMatrix.needsUpdate = true;
        im.castShadow = true;
        im.receiveShadow = true;
        im.userData.architectural = true;
        im.userData.preserveMaterial = true;
        im.userData.originalMaterial = mat;
        im.userData.isPlant = true;
        pg.add(im);
        this.meshes.push(im);
        this._plantInstancedMeshes.push(im);
      });

      if (stemMatrices.length > 0) {
        const stemGeo = new THREE.CylinderGeometry(0.005, 0.004, 1.0, 5);
        const stemMat = this._materials.leafDark;
        const imS = new THREE.InstancedMesh(stemGeo, stemMat, stemMatrices.length);
        stemMatrices.forEach((m, i) => imS.setMatrixAt(i, m));
        imS.instanceMatrix.needsUpdate = true;
        imS.userData.architectural = true;
        imS.userData.preserveMaterial = true;
        imS.userData.originalMaterial = stemMat;
        imS.userData.isPlant = true;
        pg.add(imS);
        this.meshes.push(imS);
        this._plantInstancedMeshes.push(imS);
      }

      this.setRenderMode(this._renderMode);
    }

  getDeskDropZones() {
              return [
                {
                  name: 'main_workbench',
                  xMin: -1.35,
                  xMax: 0.75,
                  zMin: -2.28,
                  zMax: -1.68,
                  y: 0.895,
                  reserved: [
                    { x: -0.35, z: -1.78, r: 0.24 },
                    { x: -0.30, z: -2.26, r: 0.36 },
                    { x: -0.92, z: -2.14, r: 0.26 },
                    { x: 0.30, z: -2.14, r: 0.22 },
                    { x: 0.74, z: -2.26, r: 0.22 },
                    { x: 0.22, z: -1.80, r: 0.16 },
                    { x: -1.18, z: -1.74, r: 0.15 }
                  ]
                },
                {
                  name: 'desk_right_wing',
                  xMin: 0.50,
                  xMax: 1.08,
                  zMin: -1.48,
                  zMax: -0.70,
                  y: 0.895,
                  reserved: [
                    { x: 0.62, z: -1.36, r: 0.14 }
                  ]
                },
                {
                  name: 'east_side_bench',
                  xMin: 3.20,
                  xMax: 3.74,
                  zMin: -2.35,
                  zMax: -0.70,
                  y: 0.88,
                  reserved: [
                    { x: 3.48, z: -2.20, r: 0.32 },
                    { x: 3.42, z: -1.05, r: 0.30 }
                  ]
                }
              ];
            }
  getGearsMountPoint() {
            const p = this._gearsPlinthGroup;
            return {
              id: 'gears_exhibit_plinth',
              x: p ? p.position.x : 1.18,
              y: p ? (0.86 + p.position.y) : 0.86,
              z: p ? p.position.z : 0.06,
              rotY: p ? p.rotation.y : -0.62,
              width: 0.96,
              depth: 0.96,
              maxHeight: 0.85
            };
          }

  _buildGearsMountPlinth() {
          const g = this.groups.furniture;
          if (!g || this._gearsPlinthGroup) return;

          const THREE = this.THREE;
          const mp = this.getGearsMountPoint();
          const plinth = new THREE.Group();
          plinth.name = 'GearsExhibitMountPlinth';
          plinth.userData.isRoomPropRoot = true;
          plinth.userData.roomPropId = 'GearsExhibitMountPlinth';
          plinth.userData.roomPropLabel = 'Hypoid Gears Table & Rig';
          plinth.position.set(mp.x, 0, mp.z);
          plinth.rotation.y = mp.rotY;

          g.add(plinth);
          this._gearsPlinthGroup = plinth;
          this._rollingIslandGroup = plinth;

          this.resizeGearsPlinth(mp.width, mp.depth);
        }

  async buildStudioTeacups(env = null, resolveUrlFn = null) {
          if (!this.THREE || !this.root) return [];

          if (typeof globalThis.Teacup === 'undefined' && typeof resolveUrlFn === 'function') {
            const url = resolveUrlFn('teacup/src/Teacup.js');
            await new Promise((resolve, reject) => {
              const s = document.createElement('script');
              s.src = url;
              s.onload = () => resolve();
              s.onerror = () => reject(new Error('Could not load ' + url));
              document.head.appendChild(s);
            }).catch(() => {});
          }
          if (typeof globalThis.Teacup === 'undefined' || typeof globalThis.Teacup.mountInto !== 'function') {
            return [];
          }

          if (Array.isArray(this.teacups)) {
            this.teacups.forEach((tc) => tc?.destroy?.());
          }
          this.teacups = [];

          const specs = [
            {
              id: 'desk_right_mug',
              title: 'Teacup Factory — Operator Desk Mug',
              position: [0.62, 0.895, -1.36],
              rotY: 0.82,
              scale: 0.10,
              params: {
                color: '#0f766e',
                cupHeight: 1.24,
                cupRadius: 0.64,
                baseRadius: 0.50,
                wallThickness: 0.065,
                cupSquareness: 0.58,
                bulgeHeight: 0.50,
                bulgeScale: 0.96,
                handleSize: 0.74,
                handleStretch: 0.65,
                handleSquareness: 0.88,
                sectionSquareness: 0.78,
                hasCoffee: true,
                coffeeLevel: 0.74,
                cremaAmount: 0.32,
                steamEnabled: true,
                steamIntensity: 0.75,
                resolution: 18
              }
            },
            {
              id: 'workbench_left_cup',
              title: 'Teacup Factory — Workbench Espresso Cup',
              position: [-1.18, 0.895, -1.74],
              rotY: 2.38,
              scale: 0.088,
              params: {
                color: '#d97706',
                cupHeight: 0.82,
                cupRadius: 0.70,
                baseRadius: 0.54,
                wallThickness: 0.06,
                cupSquareness: 0.28,
                bulgeHeight: 0.35,
                bulgeScale: 1.03,
                handleSize: 0.56,
                handleStretch: 0.75,
                handleAngle: 8.0,
                hasCoffee: true,
                coffeeLevel: 0.84,
                cremaAmount: 0.56,
                steamEnabled: true,
                steamIntensity: 0.82,
                resolution: 18
              }
            }
          ];

          for (const sp of specs) {
            const tc = globalThis.Teacup.mountInto(this.THREE, this.root, {
              ...sp,
              env
            });
            this.teacups.push(tc);
          }

          return this.teacups;
        }

  getMountSockets() {
        return {
          gears_front: { label: 'Beside Gears Table', pos: [1.68, 0.0, 0.82], rotY: -0.68, useStand: true, defaultTarget: 'gears' },
          desk_right_wing: { label: 'Desk Right Wing (Beside Gears)', pos: [0.80, 0.895, -1.12], rotY: -0.42, useStand: false, defaultTarget: 'gears' },
          console_stand: { label: 'Swap P&P Control Panel', pos: [-1.12, 0.0, 1.32], rotY: 0.46, useStand: true, defaultTarget: 'machine' },
          operator_desk: { label: 'Operator Desk Surface', pos: [0.16, 0.895, -1.78], rotY: 0.0, useStand: false, defaultTarget: 'lights' },
          teacup_cafe_station: { label: 'Café Bench (Beside Coffee Maker)', pos: [3.32, 0.88, -1.48], rotY: -1.57, useStand: false, defaultTarget: 'teacup' },
          dj_floor_station: { label: 'DJ Floor Station (Open Aisle)', pos: [-0.65, 0.0, -0.10], rotY: -0.45, useStand: true, defaultTarget: 'lights' },
          gears_plinth: { label: 'Circular Gears Table', pos: [1.18, 0.86, 0.06], rotY: -0.62, useStand: false, defaultTarget: 'gears' },
          floor_stage_center: { label: 'Center Floor Stage (Human Model)', pos: [0.25, 0.0, 0.25], rotY: -0.25, useStand: false, defaultTarget: 'machine' }
        };
      }
  _buildCenterStageMarker() {
      const g = this.groups.floor;
      if (!g) return;
      const cx = 0.25;
      const cz = 0.25;
      this._cyl(g, 0.44, 0.46, 0.012, 28, 'darkMetal', [cx, 0.006, cz], [0, 0, 0], { castShadow: false });
      this._cyl(g, 0.39, 0.39, 0.015, 28, 'slateMat' in this._materials ? 'slateMat' : 'concrete', [cx, 0.008, cz], [0, 0, 0], { castShadow: false });
      this._addPart(
        g,
        new this.THREE.TorusGeometry(0.41, 0.006, 8, 36),
        'screenCyan',
        [cx, 0.014, cz],
        [Math.PI * 0.5, 0, 0],
        { noEdge: true, castShadow: false }
      );
    }

  resizeGearsPlinth(width, depth) {
          if (!this._gearsPlinthGroup || !this.THREE) return;
          const plinth = this._gearsPlinthGroup;
          const mp = this.getGearsMountPoint();
          const deckY = mp.y;
          const r = Math.max(0.45, Math.min(0.64, 0.5 * Math.max(Number(width) || mp.width, Number(depth) || mp.depth)));

          while (plinth.children.length > 0) {
            const child = plinth.children[0];
            plinth.remove(child);
            child.traverse((n) => {
              if (n.geometry) n.geometry.dispose();
            });
          }
          this.meshes = this.meshes.filter((m) => !m.userData || !m.userData.isGearsPlinth);
          this.edgeLines = this.edgeLines.filter((l) => !l.userData || !l.userData.isGearsPlinth);

          const tagPlinth = (obj) => {
            obj.userData.isGearsPlinth = true;
            obj.traverse((n) => { n.userData.isGearsPlinth = true; });
            return obj;
          };

          tagPlinth(this._cyl(plinth, r + 0.025, r + 0.015, 0.055, 36, 'woodBeam', [0, deckY - 0.0275, 0]));
          tagPlinth(this._cyl(plinth, r - 0.01, r - 0.01, 0.018, 36, 'woodPlank', [0, deckY - 0.004, 0]));
          tagPlinth(this._cyl(plinth, r - 0.065, r - 0.065, 0.010, 36, 'stoneDark', [0, deckY + 0.001, 0]));
          tagPlinth(this._addPart(
            plinth,
            new this.THREE.TorusGeometry(r + 0.022, 0.008, 8, 40),
            'brass',
            [0, deckY - 0.028, 0],
            [Math.PI * 0.5, 0, 0],
            { noEdge: true }
          ));

          tagPlinth(this._cyl(plinth, 0.055, 0.075, deckY - 0.07, 16, 'darkMetal', [0, (deckY - 0.07) * 0.5 + 0.02, 0]));
          tagPlinth(this._cyl(plinth, 0.22, 0.25, 0.04, 24, 'darkMetal', [0, 0.02, 0]));
          tagPlinth(this._cyl(plinth, 0.095, 0.11, 0.035, 16, 'brass', [0, 0.055, 0]));

          const reg = globalThis.SupportSurface3D?.shared;
          if (reg) {
            reg.registerSurface({
              id: 'gears_table_top',
              label: 'Circular Gears Table',
              owner: 'workshop',
              object: plinth,
              localBounds: { topY: deckY, cx: 0, cz: 0, radius: r },
              topY: deckY,
              cx: mp.x,
              cz: mp.z,
              radius: r,
              priority: 6
            });
          }

          this.setRenderMode(this._renderMode);
        }

  poseLuxoLamp(patch = {}) {
        if (this.luxoLamp) return this.luxoLamp.pose(patch);
        return null;
      }

  solveLuxoIK(worldTarget, opts = {}) {
        if (this.luxoLamp) return this.luxoLamp.solveIK(worldTarget, opts);
        return null;
      }
  _resolveCrossAppUrl(relPath) {
        const clean = String(relPath || '').replace(/^\/+/, '');
        const resolveFromLoc = (loc) => {
          if (!loc) return null;
          const origin = loc.origin && loc.origin !== 'null' ? loc.origin : '';
          const pathname = loc.pathname || '';
          const idx = pathname.indexOf('/Workshop/');
          if (idx !== -1 && origin) {
            return `${origin}${pathname.slice(0, idx)}/${clean}`;
          }
          const host = loc.hostname || '';
          if (host.endsWith('.github.io')) {
            const user = host.split('.')[0] || 'karmatics';
            return `https://${user}.github.io/${clean}`;
          }
          return origin ? `${origin}/${clean}` : null;
        };
        if (typeof window !== 'undefined' && window.location) {
          if (window.location.protocol === 'about:') {
            try {
              const parentUrl = resolveFromLoc(window.parent?.location);
              if (parentUrl) return parentUrl;
            } catch (e) {}
            return `https://karmatics.github.io/${clean}`;
          }
          const direct = resolveFromLoc(window.location);
          if (direct) return direct;
        }
        return `/${clean}`;
      }

  async _mountHoloChristmasTree() {
        if (!this.app || !this.root) return null;
        if (typeof globalThis.HoloChristmasTree === 'undefined') {
          const url = this._resolveCrossAppUrl('ChristmasTree/src/HoloChristmasTree.js');
          await new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = url;
            s.onload = () => resolve();
            s.onerror = () => reject(new Error('Could not load ' + url));
            document.head.appendChild(s);
          });
        }
        if (!this.root || typeof globalThis.HoloChristmasTree === 'undefined') return null;
        if (this.holoTree) this.holoTree.dispose();

        // Floor-standing steampunk projector to the left of the workbench, starting OFF
        // until the user presses the glowing 3D power button on its base
        this.holoTree = globalThis.HoloChristmasTree.mountInto(this.app, this.root, {
          position: [-2.46, 0.0, -1.58],
          rotationY: 0.42,
          scale: 1.06,
          enabled: false,
          projectorVisible: true,
          floorStandHeight: 0.36,
          interactive: true,
          domElement: this.app?.renderer?.domElement || null,
          camera: this.app?.camera || null,
          renderer: this.app?.renderer || null,
          params: {
            analogFlicker: 0.36,
            holoMix: 0.65
          }
        });

        const obj = this.holoTree.getObject3D();
        if (obj) {
          obj.userData.isRoomPropRoot = true;
          obj.userData.roomPropId = 'holo_christmas_tree';
          obj.userData.roomPropLabel = 'Steampunk Holo Christmas Tree';
        }
        return this.holoTree;
      }

  _buildDeskTestProp() {
          const g = this.groups.quirkyProps || this.groups.furniture;
          const THREE = this.THREE;
          if (!g || !THREE) return null;

          const grp = new THREE.Group();
          grp.name = 'DeskCalibrationBlock';
          grp.position.set(0.22, 0.895, -1.80);
          grp.userData.isRoomPropRoot = true;
          grp.userData.roomPropId = 'desk_test_block';
          grp.userData.roomPropLabel = 'Desk Calibration Block (AccuDraw)';
          grp.userData.accuDrawHints = {
            mode: 'planeFlip',
            defaultPlane: 'top',
            planeBias: { y: 0.65 },
            gravityAware: true,
            topUpOnSurface: true,
            groundY: 0.0,
            hudTitle: 'Calibration Block'
          };

          const tag = (m) => {
            if (m) {
              m.userData.workshopAction = 'deskTestBlock';
              m.userData.roomPropRoot = grp;
            }
            return m;
          };

          tag(this._box(grp, 0.16, 0.022, 0.14, 'darkMetal', [0, 0.011, 0]));
          tag(this._box(grp, 0.13, 0.085, 0.11, 'crateTeal', [0, 0.0645, 0]));
          tag(this._box(grp, 0.095, 0.022, 0.085, 'brass', [0, 0.118, 0]));
          tag(this._box(grp, 0.055, 0.028, 0.014, 'screenCyan', [0, 0.068, 0.058]));
          tag(this._cyl(grp, 0.018, 0.022, 0.024, 14, 'accentAmber', [0, 0.141, 0]));

          g.add(grp);
          this._deskTestBlock = grp;
          return grp;
        }
  async _ensureAccuDrawManipulatorClass() {
        if (typeof globalThis.AccuDrawManipulator !== 'undefined') {
          return globalThis.AccuDrawManipulator;
        }
        const url = this._resolveCrossAppUrl('Library/AccuDrawManipulator.js');
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = url;
          s.onload = () => resolve();
          s.onerror = () => reject(new Error('Could not load ' + url));
          document.head.appendChild(s);
        }).catch(() => {});
        return globalThis.AccuDrawManipulator || null;
      }

  _initWorkshopManipulators() {
      this._ensureAccuDrawManipulatorClass().catch(() => {});
      this._manipPointerCleanup = null;
    }

  async selectWorkshopManipulator(targetId = null, opts = {}) {
          if (this._workshopManipulator) {
            const old = this._workshopManipulator;
            this._workshopManipulator = null;
            old.dispose();
          }
          if (this._luxoRig?.selRingMat) {
            this._luxoRig.selRingMat.visible = targetId === 'lamp';
          }
          if (!targetId) {
            this._activeManipTarget = null;
            if (this.app?.controls) this.app.controls.enabled = true;
            return null;
          }

          const Manip = globalThis.AccuDrawManipulator || (await this._ensureAccuDrawManipulatorClass());
          const THREE = this.THREE;
          const dom = this.app?.renderer?.domElement;
          const camera = this.app?.camera;
          if (!Manip || !THREE || !dom || !camera) return null;

          this._activeManipTarget = targetId;
          const threeCtx = {
            THREE,
            scene: this.scene,
            camera,
            domElement: dom,
            renderer: this.app?.renderer || null,
            controls: this.app?.controls || null
          };

          const handleDismiss = () => {
            this._workshopManipulator = null;
            this._activeManipTarget = null;
            if (this._luxoRig?.selRingMat) this._luxoRig.selRingMat.visible = false;
          };

          const safeMode = (m, allowed) => (allowed.includes(m) ? m : allowed[0]);
          const surfReg = globalThis.SupportSurface3D?.shared || null;
          const sharedOpts = {
            frameMode: opts.frameMode || 'world',
            env: opts.env || null,
            hierarchyRoot: this.root,
            onFrameModeChanged: opts.onFrameModeChanged,
            onStepHierarchy: opts.onStepHierarchy,
            onSelectHierarchyNode: opts.onSelectHierarchyNode,
            onGroupAction: opts.onGroupAction,
            onMaterialAction: opts.onMaterialAction
          };

          if (targetId === 'deskBlock' && this._deskTestBlock) {
            const allowed = ['planeFlip', 'dial', 'scale'];
            this._workshopManipulator = Manip.attach(threeCtx, this._deskTestBlock, {
              ...sharedOpts,
              mode: safeMode(this._manipMode, allowed),
              allowedModes: allowed,
              defaultPlane: 'top',
              planeBias: { y: 0.65 },
              hitPoint: opts.hitPoint || null,
              handleHitsOnly: false,
              allowBodyDrag: true,
              popToCursorOnDisc: false,
              discRadius: 0.16,
              dialRadius: 0.19,
              gravityAware: true,
              topUpOnSurface: true,
              supportSurfaceRegistry: surfReg,
              groundY: 0.0,
              minScale: 0.35,
              maxScale: 3.2,
              snapStep: 0.025,
              snapScaleStep: 0.05,
              bounds: { minX: -3.65, maxX: 3.65, minY: 0.0, maxY: 3.60, minZ: -2.95, maxZ: 2.95 },
              showHud: true,
              hudTitle: '📦 Desk Calibration Block',
              onModeChanged: (m) => { this._manipMode = m; },
              onDismiss: handleDismiss,
              extraActions: [
                { id: 'drop', label: '⬇ Seat', onClick: (m) => m.dropToGround() },
                {
                  id: 'reset',
                  label: '↺ Reset',
                  onClick: () => {
                    this._deskTestBlock.position.set(0.22, 0.895, -1.80);
                    this._deskTestBlock.rotation.set(0, 0, 0);
                    this._deskTestBlock.scale.set(1, 1, 1);
                    this._workshopManipulator?.refreshBounds();
                  }
                }
              ]
            });
            return this._workshopManipulator;
          }

          if (targetId === 'lamp' && this._luxoRig) {
            if (this._lampControlMode === 'ik') {
              if (!this._luxoIkProxy) {
                this._luxoIkProxy = new THREE.Group();
                this._luxoIkProxy.name = 'LuxoIKTargetProxy';
                this.root.add(this._luxoIkProxy);
              }
              const headPos = new THREE.Vector3();
              const baseWorld = new THREE.Vector3();
              this._luxoRig.group.updateMatrixWorld(true);
              this._luxoRig.group.getWorldPosition(baseWorld);
              this._luxoRig.head.updateMatrixWorld(true);
              this._luxoRig.head.getWorldPosition(headPos);
              this._luxoIkProxy.position.copy(headPos);
              this._luxoIkProxy.quaternion.identity();

              const lampScale = Math.max(0.5, this._luxoRig.group.scale?.y || 1.0);
              const reach = 0.95 * lampScale;
              let dialStartState = null;
              const allowed = ['planeFlip', 'dial'];

              this._workshopManipulator = Manip.attach(threeCtx, this._luxoIkProxy, {
                ...sharedOpts,
                mode: safeMode(this._manipMode, allowed),
                allowedModes: allowed,
                defaultPlane: 'top',
                planeBias: { y: 0.45 },
                referenceObject: this._luxoRig.group,
                gravityAware: false,
                handleHitsOnly: true,
                popToCursorOnDisc: false,
                flashOutlineOnSelect: false,
                discRadius: 0.15,
                dialRadius: 0.18,
                bounds: {
                  minX: baseWorld.x - reach,
                  maxX: baseWorld.x + reach,
                  minY: baseWorld.y + 0.06,
                  maxY: baseWorld.y + reach,
                  minZ: baseWorld.z - reach,
                  maxZ: baseWorld.z + reach
                },
                showHud: true,
                hudTitle: '💡 Red Luxo Lamp (IK SmartPlane)',
                onModeChanged: (m) => { this._manipMode = m; },
                onDismiss: handleDismiss,
                onDragStart: () => {
                  this._isDraggingLampIK = true;
                  dialStartState = { ...this._luxoRig.state };
                },
                onDragMove: (info) => {
                  if (info.worldAxis && dialStartState) {
                    const dRad = info.angleRad || 0;
                    if (info.axisKey === 'x') {
                      this.poseLuxoLamp({ headPitch: dialStartState.headPitch + dRad });
                    } else if (info.axisKey === 'z') {
                      this.poseLuxoLamp({ headRoll: dialStartState.headRoll + dRad });
                    } else {
                      this.poseLuxoLamp({ swivel: dialStartState.swivel + dRad });
                    }
                  } else if (info.worldPos) {
                    this.solveLuxoIK(info.worldPos);
                  }
                },
                onDragEnd: () => {
                  this._isDraggingLampIK = false;
                  const solvedHead = new THREE.Vector3();
                  this._luxoRig.head.getWorldPosition(solvedHead);
                  this._luxoIkProxy.position.copy(solvedHead);
                  this._workshopManipulator?.refreshBounds();
                },
                extraActions: [
                  { id: 'base', label: '🔧 Whole Lamp', onClick: () => { this._lampControlMode = 'base'; this.selectWorkshopManipulator('lamp', opts); } },
                  { id: 'bulb', label: this._deskLampOn ? '💡 On' : '⚫ Off', onClick: () => { this.setDeskLampOn(!this._deskLampOn); this.selectWorkshopManipulator('lamp', opts); } },
                  { id: 'track', label: this._lampTrackTestBlock ? '🎯 Track: ON' : '🎯 Track Block', onClick: () => { this.setLuxoTrackTestBlock(!this._lampTrackTestBlock); this.selectWorkshopManipulator('lamp', opts); } },
                  { id: 'reset', label: '↺ Reset', onClick: () => { this.setLuxoTrackTestBlock(false); this.poseLuxoLamp(this._luxoRig.defaults); this.selectWorkshopManipulator('lamp', opts); } }
                ]
              });
              return this._workshopManipulator;
            }

            const allowed = ['planeFlip', 'dial', 'scale'];
            this._workshopManipulator = Manip.attach(threeCtx, this._luxoRig.group, {
              ...sharedOpts,
              mode: safeMode(this._manipMode, allowed),
              allowedModes: allowed,
              defaultPlane: 'top',
              planeBias: { y: 0.65 },
              hitPoint: opts.hitPoint || null,
              handleHitsOnly: false,
              allowBodyDrag: true,
              popToCursorOnDisc: false,
              discRadius: 0.16,
              dialRadius: 0.21,
              gravityAware: true,
              topUpOnSurface: true,
              supportSurfaceRegistry: surfReg,
              groundY: 0.0,
              minScale: 0.65,
              maxScale: 1.75,
              bounds: { minX: -3.65, maxX: 3.65, minY: 0.0, maxY: 3.55, minZ: -2.95, maxZ: 2.95 },
              showHud: true,
              hudTitle: '💡 Red Luxo Lamp (Whole Lamp)',
              onModeChanged: (m) => { this._manipMode = m; },
              onDismiss: handleDismiss,
              extraActions: [
                { id: 'ik', label: '🦾 IK Aim', onClick: () => { this._lampControlMode = 'ik'; this.selectWorkshopManipulator('lamp', opts); } },
                { id: 'bulb', label: this._deskLampOn ? '💡 On' : '⚫ Off', onClick: () => { this.setDeskLampOn(!this._deskLampOn); this.selectWorkshopManipulator('lamp', opts); } },
                {
                  id: 'reset',
                  label: '↺ Reset',
                  onClick: () => {
                    this.setLuxoTrackTestBlock(false);
                    this._luxoRig.group.position.set(-1.60, 0.895, -2.06);
                    this._luxoRig.group.rotation.set(0, 1.15, 0);
                    this._luxoRig.group.scale.set(1, 1, 1);
                    this.poseLuxoLamp(this._luxoRig.defaults);
                    this.selectWorkshopManipulator('lamp', opts);
                  }
                }
              ]
            });
            return this._workshopManipulator;
          }

          return null;
        }
  setLuxoTrackTestBlock(enabled) {
        this._lampTrackTestBlock = Boolean(enabled);
        return this._lampTrackTestBlock;
      }

  _updateLuxoTracking(dtSec = 0.016) {
        if (!this._lampTrackTestBlock || this._isDraggingLampIK || !this._deskTestBlock) return;
        if (this.luxoLamp) {
          this.luxoLamp.trackObject(this._deskTestBlock, dtSec);
        }
      }
  _buildBuildingShell(opts = {}) {
              this._buildFloor();
              this._buildCenterStageMarker();
              this._buildBackWall();
              this._buildLeftWall();
              this._buildRightWall(opts);
              this._buildFrontWallAndLoft();
              this._buildCeilingAndTrusses();
              this._buildDistantSkyline();
              this._setupWorkshopLighting();
            }

  _buildWorkshopAssets(opts = {}) {
                  this._buildFurniture();
                  this._buildGearsMountPlinth();
                  this._buildExtraDetails();
                  this._buildDeskTestProp();
                  this.buildPlants(this._plantLushness);
                  this._buildHangingEdisonLights();

                  const osc = this.groups.furniture?.getObjectByName('prop_oscilloscope_cart');
                  if (osc) osc.position.set(3.18, 0.0, 1.04);

                  const zWallIds = ['prop_wall_clock', 'prop_nixie_wall_shelf', 'prop_wall_gyro_art', 'prop_wall_chalkboard'];
                  const xWallIds = ['prop_left_gauge_cluster', 'prop_wall_dimmer', 'prop_wire_spools'];
                  for (const id of zWallIds) {
                    const obj = this.root?.getObjectByName(id);
                    if (obj) obj.userData.accuDrawHints = { ...(obj.userData.accuDrawHints || {}), defaultPlane: 'front', gravityAware: false };
                  }
                  for (const id of xWallIds) {
                    const obj = this.root?.getObjectByName(id);
                    if (obj) obj.userData.accuDrawHints = { ...(obj.userData.accuDrawHints || {}), defaultPlane: 'side', gravityAware: false };
                  }
                }

  async _mountHoloFireplace() {
            if (!this.app || !this.root) return null;
            if (typeof globalThis.HoloFireplace === 'undefined') {
              const url = this._resolveCrossAppUrl('Fireplace/src/HoloFireplace.js');
              await new Promise((resolve, reject) => {
                const s = document.createElement('script');
                s.src = url;
                s.onload = () => resolve();
                s.onerror = () => reject(new Error('Could not load ' + url));
                document.head.appendChild(s);
              });
            }
            if (!this.root || typeof globalThis.HoloFireplace === 'undefined') return null;
            if (this.holoFireplace) this.holoFireplace.dispose();

            const fc = this._fireplaceCutout || { wall: 'front', xCenter: -2.10, zCenter: 0.05, width: 1.06, height: 0.98 };
            const onFront = fc.wall !== 'right';
            const fx = fc.xCenter !== undefined ? fc.xCenter : -2.10;
            const pos = onFront ? [fx, 0.0, 2.84] : [3.92, 0.0, fc.zCenter];
            const rotY = onFront ? Math.PI : -Math.PI * 0.5;

            this.holoFireplace = globalThis.HoloFireplace.mountInto(this.app, this.root, {
              position: pos,
              rotationY: rotY,
              scale: 1.0,
              enabled: true,
              openingWidth: fc.width,
              openingHeight: fc.height,
              depth: 0.50,
              showStoneSurround: true,
              controlPodVisible: true,
              interactive: true,
              domElement: this.app?.renderer?.domElement || null,
              camera: this.app?.camera || null,
              renderer: this.app?.renderer || null,
              env: this.app?.env || null
            });

            const obj = this.holoFireplace.getObject3D();
            if (obj) {
              if (typeof globalThis.ScenePropKit !== 'undefined') {
                globalThis.ScenePropKit.registerProp(obj, {
                  id: 'holo_fireplace',
                  label: 'Cyberpunk Holo Fireplace',
                  forceDefault: true,
                  accuDrawHints: {
                    defaultPlane: onFront ? 'front' : 'side',
                    planeBias: onFront ? { z: 0.65 } : { x: 0.65 },
                    keepGrounded: true,
                    groundY: 0.0
                  }
                });
              } else {
                obj.userData.isRoomPropRoot = true;
                obj.userData.roomPropId = 'holo_fireplace';
                obj.userData.roomPropLabel = 'Cyberpunk Holo Fireplace';
              }
            }
            return this.holoFireplace;
          }
  async setFireplaceEnabled(enabled) {
          if (!enabled) {
            if (this.holoFireplace) {
              this.holoFireplace.dispose();
              this.holoFireplace = null;
            }
            return false;
          }
          await this._mountHoloFireplace();
          return Boolean(this.holoFireplace);
        }

  async _mountEspressoMachine() {
            if (!this.app || !this.root) return null;
            if (typeof globalThis.EspressoMachine === 'undefined') {
              const url = this._resolveCrossAppUrl('CyberSteamPunk/EspressoMachine.js');
              await new Promise((resolve, reject) => {
                const s = document.createElement('script');
                s.src = url;
                s.onload = () => resolve();
                s.onerror = () => reject(new Error('Could not load ' + url));
                document.head.appendChild(s);
              });
            }
            if (!this.root || typeof globalThis.EspressoMachine === 'undefined') return null;
            if (this.espressoMachine) this.espressoMachine.dispose();

            this.espressoMachine = globalThis.EspressoMachine.mountInto(this.app, this.root, {
              position: [3.42, 0.88, -1.05],
              rotationY: -Math.PI * 0.5,
              scale: 0.44,
              mode: 'espresso',
              interactive: true,
              soundEnabled: false,
              showPlinth: false,
              showEspressoCup: true,
              domElement: this.app?.renderer?.domElement || null,
              camera: this.app?.camera || null,
              renderer: this.app?.renderer || null,
              env: this.app?.env || null
            });

            const obj = this.espressoMachine.getObject3D();
            if (obj) {
              if (typeof globalThis.ScenePropKit !== 'undefined') {
                globalThis.ScenePropKit.registerProp(obj, {
                  id: 'steampunk_espresso',
                  label: 'Steampunk Coffee Maker',
                  forceDefault: true,
                  accuDrawHints: {
                    defaultPlane: 'top',
                    planeBias: { y: 0.65 },
                    keepGrounded: true,
                    groundY: 0.88
                  }
                });
              } else {
                obj.userData.isRoomPropRoot = true;
                obj.userData.roomPropId = 'steampunk_espresso';
                obj.userData.roomPropLabel = 'Steampunk Coffee Maker';
              }
            }
            return this.espressoMachine;
          }
  async setCoffeeMakerEnabled(enabled) {
          if (!enabled) {
            if (this.espressoMachine) {
              this.espressoMachine.dispose();
              this.espressoMachine = null;
            }
            return false;
          }
          await this._mountEspressoMachine();
          return Boolean(this.espressoMachine);
        }

  _registerSupportSurfaces() {
            const reg = globalThis.SupportSurface3D?.shared;
            if (!reg) return;
            reg.THREE = this.THREE || reg.THREE;
            reg.clearByOwner('workshop');

            const wbObj = this.groups.furniture?.getObjectByName('main_workbench') || null;
            const ebObj = this.groups.furniture?.getObjectByName('east_bench') || null;

            reg.registerSurface({
              id: 'workshop_floor',
              label: 'Workshop Floor',
              owner: 'workshop',
              topY: 0.0,
              minX: -3.90, maxX: 3.90,
              minZ: -3.10, maxZ: 3.10,
              priority: -10,
              isFloor: true
            });
            reg.registerSurface({
              id: 'main_workbench_top',
              label: 'Main Workbench',
              owner: 'workshop',
              object: wbObj,
              localBounds: wbObj ? { topY: 0.895, minX: -1.45, maxX: 1.45, minZ: -0.70, maxZ: 0.16 } : null,
              topY: 0.895,
              minX: -1.75, maxX: 1.15,
              minZ: -2.50, maxZ: -1.64,
              priority: 5
            });
            reg.registerSurface({
              id: 'desk_right_wing',
              label: 'Desk Right Wing',
              owner: 'workshop',
              object: wbObj,
              localBounds: wbObj ? { topY: 0.895, minX: 0.74, maxX: 1.46, minZ: 0.14, maxZ: 1.16 } : null,
              topY: 0.895,
              minX: 0.44, maxX: 1.16,
              minZ: -1.66, maxZ: -0.64,
              priority: 5
            });
            reg.registerSurface({
              id: 'east_side_bench',
              label: 'East Café Bench',
              owner: 'workshop',
              object: ebObj,
              localBounds: ebObj ? { topY: 0.88, minX: -0.34, maxX: 0.34, minZ: -0.98, maxZ: 0.98 } : null,
              topY: 0.88,
              minX: 3.14, maxX: 3.82,
              minZ: -2.60, maxZ: -0.64,
              priority: 5
            });
            reg.registerSurface({
              id: 'mezzanine_deck',
              label: 'Mezzanine Loft',
              owner: 'workshop',
              topY: 2.69,
              minX: -3.84, maxX: 0.28,
              minZ: 1.88, maxZ: 3.06,
              priority: 4
            });
            reg.registerSurface({
              id: 'window_sill',
              label: 'Window Sill',
              owner: 'workshop',
              topY: 0.965,
              minX: -1.46, maxX: 1.46,
              minZ: -3.42, maxZ: -2.94,
              priority: 3
            });

            const mp = this.getGearsMountPoint();
            const r = Math.max(0.45, Math.min(0.64, 0.5 * Math.max(mp.width, mp.depth)));
            reg.registerSurface({
              id: 'gears_table_top',
              label: 'Circular Gears Table',
              owner: 'workshop',
              object: this._gearsPlinthGroup || null,
              localBounds: this._gearsPlinthGroup ? { topY: mp.y, cx: 0, cz: 0, radius: r } : null,
              topY: mp.y,
              cx: mp.x,
              cz: mp.z,
              radius: r,
              priority: 6
            });

            // Vertical Wall Support Surfaces (for pictures, guitar, clocks, chalkboards, wall racks)
            reg.registerSurface({
              id: 'back_wall_interior',
              label: 'Back Brick Wall',
              owner: 'workshop',
              orientation: 'vertical',
              normal: [0, 0, 1],
              uAxis: [1, 0, 0],
              vAxis: [0, 1, 0],
              planeOffset: -3.04,
              minU: -3.80, maxU: 3.80,
              minV: 0.10, maxV: 4.10,
              priority: 4
            });
            reg.registerSurface({
              id: 'front_wall_interior',
              label: 'Front Wall',
              owner: 'workshop',
              orientation: 'vertical',
              normal: [0, 0, -1],
              uAxis: [1, 0, 0],
              vAxis: [0, 1, 0],
              planeOffset: -3.04,
              minU: -3.80, maxU: 3.80,
              minV: 0.10, maxV: 4.10,
              priority: 4
            });
            reg.registerSurface({
              id: 'left_wall_interior',
              label: 'Left Brick Wall',
              owner: 'workshop',
              orientation: 'vertical',
              normal: [1, 0, 0],
              uAxis: [0, 0, 1],
              vAxis: [0, 1, 0],
              planeOffset: -3.84,
              minU: -3.04, maxU: 3.04,
              minV: 0.10, maxV: 4.10,
              priority: 4
            });
            reg.registerSurface({
              id: 'right_wall_interior',
              label: 'Right Brick Wall',
              owner: 'workshop',
              orientation: 'vertical',
              normal: [-1, 0, 0],
              uAxis: [0, 0, 1],
              vAxis: [0, 1, 0],
              planeOffset: -3.84,
              minU: -3.04, maxU: 3.04,
              minV: 0.10, maxV: 4.10,
              priority: 4
            });
          }
  async setChristmasTreeEnabled(enabled) {
            if (!enabled) {
              if (this.holoTree) {
                this.holoTree.dispose();
                this.holoTree = null;
              }
              return false;
            }
            await this._mountHoloChristmasTree();
            return Boolean(this.holoTree);
          }
}

globalThis.CyberpunkWorkshop = CyberpunkWorkshop;
if (typeof module !== 'undefined' && module.exports) module.exports = CyberpunkWorkshop;