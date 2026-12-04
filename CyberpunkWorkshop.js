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
        floor: new THREE.Group(), backWall: new THREE.Group(), leftWall: new THREE.Group(),
        rightWall: new THREE.Group(), frontWall: new THREE.Group(), ceiling: new THREE.Group(),
        furniture: new THREE.Group(), quirkyProps: new THREE.Group(), plants: new THREE.Group(),
        machineCradle: new THREE.Group(), skyline: new THREE.Group(), glass: new THREE.Group()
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
        enabled: true, wall: 'front', xCenter: -2.10, zCenter: 0.05, width: 1.06, height: 0.98,
        ...(opts.fireplaceCutout || {})
      };

      this._initMaterials(THREE);
      if (opts.includeBuilding !== false) this._buildBuildingShell(opts);
      this._registerSupportSurfaces();
      if (opts.includeAssets !== false) this._buildWorkshopAssets(opts);

      this._initWorkshopManipulators();
      this.setRenderMode(this._renderMode);

      if (opts.includeChristmasTree !== false) {
        this._mountHoloChristmasTree().catch((e) => console.warn('[CyberpunkWorkshop] HoloTree:', e?.message || e));
      }
      if (opts.includeFireplace !== false) {
        this._mountHoloFireplace().catch((e) => console.warn('[CyberpunkWorkshop] Fireplace:', e?.message || e));
      }
      if (opts.includeCoffeeMaker !== false) {
        this._mountEspressoMachine().catch((e) => console.warn('[CyberpunkWorkshop] Espresso:', e?.message || e));
      }

      return { root: this.root, meshes: this.meshes, groups: this.groups };
    }
  _initMaterials(THREE) {
      this._textures = this._textures || [];
      if (typeof globalThis.WorkshopMaterials !== 'undefined') {
        const pal = globalThis.WorkshopMaterials.createPalette(THREE);
        this._textures.push(...(pal.textures || []));
        this._materials = pal.materials;
        this._clayMaterial = pal.clayMaterial;
        this._whiteMaskMaterial = pal.whiteMaskMaterial;
        this._darkMaskMaterial = pal.darkMaskMaterial;
        this._edgeMaterials = pal.edgeMaterials;
        return;
      }
      this._materials = {};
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
      const THREE = this.THREE;
      const g = this.groups.leftWall;
      const xWall = -4.0;

      const fc = this._fireplaceCutout || { enabled: true, wall: 'front', zCenter: 0.05, width: 1.06, height: 0.98 };
      const hasFireHole = Boolean(fc.enabled && fc.wall === 'left');
      const fz0 = (fc.zCenter ?? 0.05) - (fc.width || 1.06) * 0.5;
      const fz1 = (fc.zCenter ?? 0.05) + (fc.width || 1.06) * 0.5;
      const fTop = Math.max(0.90, fc.height || 0.98);

      if (hasFireHole) {
        const seg1Len = fz0 - (-3.2);
        if (seg1Len > 0.02) this._box(g, 0.34, 0.88, seg1Len, 'stoneDark', [xWall, 0.44, (-3.2 + fz0) * 0.5]);
        const seg2Len = 3.2 - fz1;
        if (seg2Len > 0.02) this._box(g, 0.34, 0.88, seg2Len, 'stoneDark', [xWall, 0.44, (fz1 + 3.2) * 0.5]);

        const wallShape = new THREE.Shape();
        wallShape.moveTo(-3.2, 0.88);
        wallShape.lineTo(fz0, 0.88);
        wallShape.lineTo(fz0, fTop);
        wallShape.lineTo(fz1, fTop);
        wallShape.lineTo(fz1, 0.88);
        wallShape.lineTo(3.2, 0.88);
        wallShape.lineTo(3.2, 4.20);
        wallShape.lineTo(-3.2, 4.20);
        wallShape.closePath();

        const wallGeo = new THREE.ExtrudeGeometry(wallShape, { depth: 0.32, bevelEnabled: false, curveSegments: 8 });
        wallGeo.translate(0, 0, -0.16);
        this._addPart(g, wallGeo, 'brick', [xWall, 0, 0], [0, Math.PI * 0.5, 0]);
        this._box(g, 0.48, 0.035, (fc.width || 1.06) + 0.16, 'stoneDark', [xWall + 0.05, 0.0175, fc.zCenter ?? 0.05]);
        this._box(g, 0.42, 0.08, (fc.width || 1.06) + 0.18, 'stone', [xWall + 0.02, fTop + 0.04, fc.zCenter ?? 0.05]);
      } else {
        this._box(g, 0.34, 0.88, 6.4, 'stoneDark', [xWall, 0.44, 0]);
        this._box(g, 0.32, 3.32, 6.4, 'brick', [xWall, 2.54, 0]);
      }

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
        const oculusGlass = this._cyl(this.groups.glass, 0.55, 0.55, 0.02, 20, 'glass', [0, 4.05, zWall], [Math.PI * 0.5, 0, 0], { isGlass: true, noEdge: true });
        if (oculusGlass) oculusGlass.userData._frontWallGlass = true;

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
      globalThis.WorkshopFurniture?.buildFurniture?.(this);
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
      globalThis.WorkshopFurniture?.clearMachineCradle?.(this);
    }

  buildMachineCradle(mountKey = 'floor-pedestal', scale = 0.42, gridDims = null, opts = {}) {
      return globalThis.WorkshopFurniture?.buildMachineCradle?.(this, mountKey, scale, gridDims, opts) || null;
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
      globalThis.WorkshopPropsAndPlants?.buildHangingEdisonLights?.(this);
    }

  _buildExtraDetails() {
      globalThis.WorkshopPropsAndPlants?.buildExtraDetails?.(this);
    }

  _buildHangingPlant() {}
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
      this.holoTree?.update?.(dtSec);
      this.holoFireplace?.update?.(dtSec);
      this.espressoMachine?.update?.(dtSec);
      this._workshopManipulator?.update?.(dtSec);
      this._updateLuxoTracking(dtSec);
      this.teslaFX?.update?.(dtSec);
      if (Array.isArray(this.teacups)) {
        for (const tc of this.teacups) tc?.update?.(dtSec);
      }
      globalThis.WorkshopRoomLayout?.updateAnimatedProps?.(this, dtSec);
    }
  _buildSpiralStaircase(g, cx, cz, yBottom, yTop, radius = 0.84, steps = 13) {
    globalThis.WorkshopFurniture?.buildSpiralStaircase?.(this, g, cx, cz, yBottom, yTop, radius, steps);
  }

  buildPlants(lushness = 1.25) {
      if (typeof globalThis.WorkshopRoomLayout !== 'undefined' && typeof globalThis.AssetCatalog !== 'undefined') {
        globalThis.WorkshopRoomLayout.populatePlants(this, lushness);
        this.setRenderMode(this._renderMode);
        return;
      }
      globalThis.WorkshopPropsAndPlants?.buildPlants?.(this, lushness);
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
      globalThis.WorkshopFurniture?.buildGearsMountPlinth?.(this);
    }

  async buildStudioTeacups(env = null, resolveUrlFn = null) {
      if (!this.THREE || !this.root || typeof globalThis.AssetCatalog === 'undefined') return [];
      if (Array.isArray(this.teacups)) {
        this.teacups.forEach((tc) => tc?.destroy?.());
      }
      this.teacups = [];

      const specs = [
        {
          id: 'desk_right_mug', title: 'Teacup Factory — Operator Desk Mug',
          pos: [0.62, 0.895, -1.36], rotY: 0.82, scale: 0.10,
          params: {
            color: '#0f766e', cupHeight: 1.24, cupRadius: 0.64, baseRadius: 0.50,
            wallThickness: 0.065, cupSquareness: 0.58, bulgeHeight: 0.50, bulgeScale: 0.96,
            handleSize: 0.74, handleStretch: 0.65, handleSquareness: 0.88, sectionSquareness: 0.78,
            hasCoffee: true, coffeeLevel: 0.74, cremaAmount: 0.32, steamEnabled: true, steamIntensity: 0.75, resolution: 18
          }
        },
        {
          id: 'workbench_left_cup', title: 'Teacup Factory — Workbench Espresso Cup',
          pos: [-1.18, 0.895, -1.74], rotY: 2.38, scale: 0.088,
          params: {
            color: '#d97706', cupHeight: 0.82, cupRadius: 0.70, baseRadius: 0.54,
            wallThickness: 0.06, cupSquareness: 0.28, bulgeHeight: 0.35, bulgeScale: 1.03,
            handleSize: 0.56, handleStretch: 0.75, handleAngle: 8.0,
            hasCoffee: true, coffeeLevel: 0.84, cremaAmount: 0.56, steamEnabled: true, steamIntensity: 0.82, resolution: 18
          }
        }
      ];

      for (const sp of specs) {
        const grp = await globalThis.AssetCatalog.buildAssetAsync(this.THREE, 'studio_teacup', {
          parent: this.root, instanceId: sp.id, title: sp.title, scale: sp.scale, env, params: sp.params, surfaceOwner: 'workshop'
        });
        if (grp?.userData?.teacupInstance) {
          grp.position.set(sp.pos[0], sp.pos[1], sp.pos[2]);
          grp.rotation.y = sp.rotY;
          grp.updateMatrixWorld(true);
          this.teacups.push(grp.userData.teacupInstance);
        }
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
      globalThis.WorkshopFurniture?.buildCenterStageMarker?.(this);
    }

  resizeGearsPlinth(width, depth) {
      globalThis.WorkshopFurniture?.resizeGearsPlinth?.(this, width, depth);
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
    return ThreeJSLoader.resolveAppUrl(relPath);
  }

  async _mountHoloChristmasTree() {
      if (!this.app || !this.root || typeof globalThis.AssetCatalog === 'undefined') return null;
      if (this.holoTree) this.holoTree.dispose();
      if (this._holoTreeGroup?.parent) this._holoTreeGroup.parent.remove(this._holoTreeGroup);

      const grp = await globalThis.AssetCatalog.buildAssetAsync(this.THREE, 'holo_christmas_tree', {
        app: this.app, parent: this.root, enabled: false, instanceId: 'holo_christmas_tree', surfaceOwner: 'workshop'
      });
      if (!grp) return null;
      grp.position.set(-2.46, 0.0, -1.58);
      grp.rotation.y = 0.42;
      grp.updateMatrixWorld(true);
      this._holoTreeGroup = grp;
      this.holoTree = grp.userData.holoTreeInstance || null;
      return this.holoTree;
    }
  _buildDeskTestProp() {
      return globalThis.WorkshopFurniture?.buildDeskTestProp?.(this) || null;
    }
  async _ensureAccuDrawManipulatorClass() {
        if (typeof globalThis.AccuDrawManipulator !== 'undefined') {
          return globalThis.AccuDrawManipulator;
        }
        const url = this._resolveCrossAppUrl('Library/AccuDrawManipulator.js');
        await ThreeJSLoader.loadGlobal('AccuDrawManipulator', url, { optional: true });
        return globalThis.AccuDrawManipulator || null;
      }

  _initWorkshopManipulators() {
    this._manipPointerCleanup = null;
  }
  async selectWorkshopManipulator(targetId = null, opts = {}) {
    return await (globalThis.WorkshopPropsAndPlants?.attachLuxoManipulator?.(this, targetId, opts) || null);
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
      this._buildBackWall();
      this._buildLeftWall();
      this._buildRightWall(opts);
      this._buildFrontWallAndLoft();
      this._buildCeilingAndTrusses();
      this._buildDistantSkyline();
      this._setupWorkshopLighting();
    }
  _buildWorkshopAssets(opts = {}) {
      if (typeof globalThis.WorkshopRoomLayout !== 'undefined' && typeof globalThis.AssetCatalog !== 'undefined') {
        globalThis.WorkshopRoomLayout.populateRoom(this, opts);
        return;
      }
      this._buildFurniture();
      this._buildGearsMountPlinth();
      this._buildExtraDetails();
      this._buildDeskTestProp();
      this.buildPlants(this._plantLushness);
      this._buildHangingEdisonLights();
    }

  async _mountHoloFireplace() {
      if (!this.app || !this.root || typeof globalThis.AssetCatalog === 'undefined') return null;
      if (this.holoFireplace) this.holoFireplace.dispose();
      if (this._holoFireplaceGroup?.parent) this._holoFireplaceGroup.parent.remove(this._holoFireplaceGroup);

      const grp = await globalThis.AssetCatalog.buildAssetAsync(this.THREE, 'holo_fireplace', {
        app: this.app, env: this.app?.env || null, parent: this.root, instanceId: 'holo_fireplace', surfaceOwner: 'workshop'
      });
      if (!grp) return null;
      this._holoFireplaceGroup = grp;
      this.holoFireplace = grp.userData.holoFireplaceInstance || null;
      this._syncFireplaceToCutout();
      return this.holoFireplace;
    }

  getFireplaceCutout() {
      const fc = this._fireplaceCutout || { enabled: true, wall: 'front', xCenter: -2.10, zCenter: 0.05, width: 1.06, height: 0.98 };
      return {
        ...fc,
        bounds: {
          front: { xMin: -3.20, xMax: 3.20 },
          right: { zMin: -2.35, zMax: 0.85 },
          left:  { zMin: -2.35, zMax: 2.35 },
          width: { min: 0.55, max: 2.20 },
          height:{ min: 0.65, max: 1.85 }
        }
      };
    }

  _clearGroupMeshes(group, clearFrontGlass = false) {
      if (!group) return;
      const toRemove = new Set();
      group.traverse((obj) => { if (obj !== group) toRemove.add(obj); });
      if (clearFrontGlass && this.groups?.glass) {
        this.groups.glass.children.forEach((c) => {
          if (c.userData?._frontWallGlass) toRemove.add(c);
        });
      }
      this.meshes = this.meshes.filter((m) => !toRemove.has(m));
      this.edgeLines = this.edgeLines.filter((l) => !toRemove.has(l) && !toRemove.has(l.parent));
      toRemove.forEach((obj) => {
        if (obj.parent) obj.parent.remove(obj);
        if (obj.geometry) {
          try { obj.geometry.dispose(); } catch (e) {}
        }
      });
    }

  _syncFireplaceToCutout() {
      const grp = this._holoFireplaceGroup;
      if (!grp) return null;
      const fc = this._fireplaceCutout || { enabled: true, wall: 'front', xCenter: -2.10, zCenter: 0.05, width: 1.06, height: 0.98 };
      const wall = fc.wall || 'front';
      let pos = [fc.xCenter ?? -2.10, 0.0, 2.84];
      let rotY = Math.PI;
      if (wall === 'right') {
        pos = [3.92, 0.0, fc.zCenter ?? 0.05];
        rotY = -Math.PI * 0.5;
      } else if (wall === 'left') {
        pos = [-3.92, 0.0, fc.zCenter ?? 0.05];
        rotY = Math.PI * 0.5;
      }
      const sx = Math.max(0.45, (fc.width || 1.06) / 1.06);
      const sy = Math.max(0.55, (fc.height || 0.98) / 0.98);
      grp.position.set(pos[0], pos[1], pos[2]);
      grp.rotation.set(0, rotY, 0);
      grp.scale.set(sx, sy, Math.min(1.35, (sx + 1.0) * 0.5));
      grp.visible = Boolean(fc.enabled);
      const onFront = wall === 'front';
      grp.userData.accuDrawHints = {
        ...(grp.userData.accuDrawHints || {}),
        defaultPlane: onFront ? 'front' : 'side',
        planeBias: onFront ? { z: 0.65 } : { x: 0.65 },
        keepGrounded: true,
        groundY: 0.0,
        wallCutoutCoupled: true
      };
      grp.updateMatrixWorld(true);
      return grp;
    }

  setFireplaceCutout(patch = {}, opts = {}) {
      const prev = this._fireplaceCutout || { enabled: true, wall: 'front', xCenter: -2.10, zCenter: 0.05, width: 1.06, height: 0.98 };
      const wall = ['front', 'right', 'left'].includes(patch.wall) ? patch.wall : (prev.wall || 'front');
      const width = Math.max(0.55, Math.min(2.20, Number(patch.width ?? prev.width ?? 1.06)));
      const height = Math.max(0.65, Math.min(1.85, Number(patch.height ?? prev.height ?? 0.98)));
      const halfW = width * 0.5;
      const xCenter = Math.max(-3.80 + halfW, Math.min(3.80 - halfW, Number(patch.xCenter ?? prev.xCenter ?? -2.10)));
      const zMax = wall === 'right' ? (1.35 - halfW) : (3.00 - halfW);
      const zCenter = Math.max(-3.00 + halfW, Math.min(zMax, Number(patch.zCenter ?? prev.zCenter ?? 0.05)));

      this._fireplaceCutout = {
        enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : Boolean(prev.enabled),
        wall,
        xCenter,
        zCenter,
        width,
        height
      };

      const wallsToRebuild = new Set();
      if (prev.wall !== wall) {
        wallsToRebuild.add(prev.wall || 'front');
        wallsToRebuild.add(wall);
      } else {
        wallsToRebuild.add(wall);
      }

      if (wallsToRebuild.has('front') && this.groups?.frontWall) {
        this._clearGroupMeshes(this.groups.frontWall, true);
        this._buildFrontWallAndLoft();
      }
      if (wallsToRebuild.has('right') && this.groups?.rightWall) {
        this._clearGroupMeshes(this.groups.rightWall, false);
        this._buildRightWall(opts);
      }
      if (wallsToRebuild.has('left') && this.groups?.leftWall) {
        this._clearGroupMeshes(this.groups.leftWall, false);
        this._buildLeftWall();
      }

      this.setRenderMode(this._renderMode);
      if (this._fireplaceCutout.enabled && !this._holoFireplaceGroup && opts.autoMount !== false) {
        this._mountHoloFireplace().catch(() => {});
      } else {
        this._syncFireplaceToCutout();
      }
      return this.getFireplaceCutout();
    }

  moveFireplaceCutout(center) {
      const wall = this._fireplaceCutout?.wall || 'front';
      return wall === 'front'
        ? this.setFireplaceCutout({ xCenter: center })
        : this.setFireplaceCutout({ zCenter: center });
    }

  resizeFireplaceCutout(width, height) {
      return this.setFireplaceCutout({ width, height });
    }

  setFireplaceWall(wall, center = undefined) {
      const patch = { wall };
      if (center !== undefined) {
        if (wall === 'front') patch.xCenter = center;
        else patch.zCenter = center;
      }
      return this.setFireplaceCutout(patch);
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
      if (!this.app || !this.root || typeof globalThis.AssetCatalog === 'undefined') return null;
      if (this.espressoMachine) this.espressoMachine.dispose();
      if (this._espressoGroup?.parent) this._espressoGroup.parent.remove(this._espressoGroup);

      const grp = await globalThis.AssetCatalog.buildAssetAsync(this.THREE, 'steampunk_espresso', {
        app: this.app, env: this.app?.env || null, parent: this.root, instanceId: 'steampunk_espresso', surfaceOwner: 'workshop'
      });
      if (!grp) return null;
      grp.position.set(3.42, 0.88, -1.05);
      grp.rotation.y = -Math.PI * 0.5;
      grp.userData.accuDrawHints = { ...(grp.userData.accuDrawHints || {}), keepGrounded: true, groundY: 0.88 };
      grp.updateMatrixWorld(true);
      this._espressoGroup = grp;
      this.espressoMachine = grp.userData.espressoInstance || null;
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

      reg.registerSurface({
        id: 'workshop_floor', label: 'Workshop Floor', owner: 'workshop',
        topY: 0.0, minX: -3.90, maxX: 3.90, minZ: -3.10, maxZ: 3.10, priority: -10, isFloor: true
      });
      reg.registerSurface({
        id: 'mezzanine_deck', label: 'Mezzanine Loft', owner: 'workshop',
        topY: 2.69, minX: -3.84, maxX: 0.28, minZ: 1.88, maxZ: 3.06, priority: 4
      });
      reg.registerSurface({
        id: 'window_sill', label: 'Window Sill', owner: 'workshop',
        topY: 0.965, minX: -1.46, maxX: 1.46, minZ: -3.42, maxZ: -2.94, priority: 3
      });

      const walls = [
        { id: 'back_wall_interior', label: 'Back Brick Wall', normal: [0, 0, 1], uAxis: [1, 0, 0], planeOffset: -3.04, minU: -3.80, maxU: 3.80 },
        { id: 'front_wall_interior', label: 'Front Wall', normal: [0, 0, -1], uAxis: [1, 0, 0], planeOffset: -3.04, minU: -3.80, maxU: 3.80 },
        { id: 'left_wall_interior', label: 'Left Brick Wall', normal: [1, 0, 0], uAxis: [0, 0, 1], planeOffset: -3.84, minU: -3.04, maxU: 3.04 },
        { id: 'right_wall_interior', label: 'Right Brick Wall', normal: [-1, 0, 0], uAxis: [0, 0, 1], planeOffset: -3.84, minU: -3.04, maxU: 3.04 }
      ];
      for (const w of walls) {
        reg.registerSurface({
          ...w, owner: 'workshop', orientation: 'vertical', vAxis: [0, 1, 0], minV: 0.10, maxV: 4.10, priority: 4
        });
      }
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