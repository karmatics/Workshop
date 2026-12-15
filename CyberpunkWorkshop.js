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
          this.piano = null;
          this.studioMonitor = null;
          this._pianoGroup = null;
          this._studioMonitorGroup = null;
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
            this.piano = null;
            this.studioMonitor = null;
            this._pianoGroup = null;
            this._studioMonitorGroup = null;
            this._fireplaceCutout = {
              enabled: true, wall: 'front', xCenter: -2.10, zCenter: 0.05, width: 1.06, height: 0.98,
              ...(opts.fireplaceCutout || {})
            };

            const mountPianoAndMonitor = async () => {
              if (!this.app || !this.root || typeof globalThis.AssetCatalog === 'undefined') return null;
              if (this.piano) { this.piano.dispose?.(); this.piano = null; }
              if (this._pianoGroup?.parent) this._pianoGroup.parent.remove(this._pianoGroup);
              if (this.studioMonitor) { this.studioMonitor.dispose?.(); this.studioMonitor = null; }
              if (this._studioMonitorGroup?.parent) this._studioMonitorGroup.parent.remove(this._studioMonitorGroup);

              const pGrp = await globalThis.AssetCatalog.buildAssetAsync(this.THREE, 'electronic_piano_3d', {
                app: this.app, env: this.app?.env || null, parent: this.root,
                instanceId: 'electronic_piano_3d', surfaceOwner: 'workshop',
                caseStyle: 'wood', midiPanelStyle: opts.midiPanelStyle || 'walnut-clean',
                showLegs: true, rainbowKeys: opts.rainbowKeys !== undefined ? opts.rainbowKeys : 'pastel',
                targetWidth: 0.98, whiteKeyHeight: 0.72
              });
              if (pGrp) {
                pGrp.position.set(-2.58, 0.0, -0.34);
                pGrp.rotation.y = 1.18;
                pGrp.userData.accuDrawHints = { ...(pGrp.userData.accuDrawHints || {}), keepGrounded: true, groundY: 0.0 };
                pGrp.updateMatrixWorld(true);
                this._pianoGroup = pGrp;
                this.piano = pGrp.userData.pianoInstance || null;
              }

              const mGrp = await globalThis.AssetCatalog.buildAssetAsync(this.THREE, 'studio_monitor_3d', {
                app: this.app, env: this.app?.env || null, parent: this.root,
                instanceId: 'studio_monitor_3d', surfaceOwner: 'workshop',
                screenW: 0.68, screenH: 0.38, standH: 0.14,
                bigScale: 3.35, bigLiftY: 0.42, bigForwardZ: 0.68,
                title: 'GLOWTUNES STUDIO',
                subtitle: 'Click 📺 YouTube on TV or 🔍 Big TV!',
                onPlayAlong: () => this.piano?.openStudioDialog?.(this.app?.env || null, 'playlists'),
                onMonitorMode: () => {
                  const p = this.piano;
                  if (!p) return;
                  p.openGlowTunesDialog?.(this.app?.env || null, 'monitor');
                  if (p._glowBridge && !p._glowBridge.videoPlayer) {
                    p._glowBridge.loadSong(globalThis.GlowTunesBridge?.PRESET_SONGS?.[0]?.id || 'V9PVRfjEBTI');
                  }
                },
                onStageMode: () => this.piano?.openGlowTunesDialog?.(this.app?.env || null, 'stage')
              });
              if (mGrp) {
                mGrp.position.set(-0.30, 0.895, -2.31);
                mGrp.rotation.y = 0;
                mGrp.userData.accuDrawHints = { ...(mGrp.userData.accuDrawHints || {}), keepGrounded: true, groundY: 0.895 };
                mGrp.updateMatrixWorld(true);
                this._studioMonitorGroup = mGrp;
                this.studioMonitor = mGrp.userData.monitorInstance || null;
                if (this.studioMonitor?.screenMesh) {
                  this.droneCamScreenMesh = this.studioMonitor.screenMesh;
                }
              }
              return this.piano;
            };

            this.setPianoEnabled = async (enabled) => {
              if (!enabled) {
                if (this.piano) { this.piano.dispose?.(); this.piano = null; }
                if (this._pianoGroup?.parent) { this._pianoGroup.parent.remove(this._pianoGroup); this._pianoGroup = null; }
                if (this.studioMonitor) { this.studioMonitor.dispose?.(); this.studioMonitor = null; }
                if (this._studioMonitorGroup?.parent) { this._studioMonitorGroup.parent.remove(this._studioMonitorGroup); this._studioMonitorGroup = null; }
                return false;
              }
              await mountPianoAndMonitor();
              return Boolean(this.piano);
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
            if (opts.includePiano !== false) {
              mountPianoAndMonitor().catch((e) => console.warn('[CyberpunkWorkshop] Piano3D:', e?.message || e));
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
      const g = this.groups.backWall;
      const zWall = -3.2;
      this._buildCutoutBrickAndPlinth(g, 'back', false, zWall, -4.0, 4.0, true);
      [-3.75, 3.75].forEach((px) => this._box(g, 0.50, 3.30, 0.36, 'brickDark', [px, 2.53, zWall]));
      [1.85, 2.95, 4.10].forEach((py) => {
        this._box(g, 2.15, 0.08, 0.35, 'brickDark', [-2.68, py, zWall]);
        this._box(g, 2.15, 0.08, 0.35, 'brickDark', [2.68, py, zWall]);
      });
      this._box(g, 0.55, 0.24, 0.22, 'darkMetal', [1.95, 1.25, zWall + 0.18]);
      this._cyl(g, 0.045, 0.045, 2.8, 10, 'copper', [1.95, 2.7, zWall + 0.20]);
    }

  _buildLeftWall() {
        const g = this.groups.leftWall;
        const xWall = -4.0;
        this._buildCutoutBrickAndPlinth(g, 'left', true, xWall, -3.2, 3.2, false);
        const fireC = this._wallCutouts.get('holo_fireplace');
        const hasFire = Boolean(fireC?.enabled && fireC.wall === 'left');
        const fz0 = (fireC?.centerU ?? 0.05) - (fireC?.width || 1.06) * 0.5;
        const fz1 = (fireC?.centerU ?? 0.05) + (fireC?.width || 1.06) * 0.5;

        [-3.05, -0.70, 0.80, 2.30, 3.05].forEach((pz) => {
          if (hasFire && pz + 0.19 > fz0 - 0.14 && pz - 0.19 < fz1 + 0.14) return;
          this._box(g, 0.42, 4.18, 0.34, 'stone', [xWall + 0.02, 2.09, pz]);
        });
        this._box(g, 0.22, 0.05, 6.0, 'steel', [xWall + 0.28, 3.62, 0]);
        this._cyl(g, 0.04, 0.04, 6.0, 10, 'copper', [xWall + 0.22, 3.82, 0], [Math.PI * 0.5, 0, 0]);
        this._cyl(g, 0.032, 0.032, 6.0, 10, 'darkMetal', [xWall + 0.22, 3.94, 0], [Math.PI * 0.5, 0, 0]);
        [-1.4, 1.45, 2.05].forEach((cz) => this._cyl(g, 0.028, 0.028, 1.75, 8, 'steel', [xWall + 0.22, 2.75, cz]));
      }

  _buildRightWall(opts = {}) {
          const g = this.groups.rightWall;
          const xWall = 4.0;
          this._buildCutoutBrickAndPlinth(g, 'right', true, xWall, -3.2, 3.2, false);
          const fireC = this._wallCutouts.get('holo_fireplace');
          const hasFire = Boolean(fireC?.enabled && fireC.wall === 'right');
          const fz0 = (fireC?.centerU ?? 0.05) - (fireC?.width || 1.06) * 0.5;
          const fz1 = (fireC?.centerU ?? 0.05) + (fireC?.width || 1.06) * 0.5;

          [-3.05, -0.70, 0.80, 3.05].forEach((pz) => {
            if (hasFire && pz + 0.19 > fz0 - 0.14 && pz - 0.19 < fz1 + 0.14) return;
            this._box(g, 0.42, 4.18, 0.34, 'stone', [xWall - 0.02, 2.09, pz]);
          });
          this._cyl(g, 0.035, 0.035, 6.0, 10, 'steel', [xWall - 0.24, 3.78, 0], [Math.PI * 0.5, 0, 0]);
        }

  _buildFrontWallAndLoft() {
          const g = this.groups.frontWall;
          const zWall = 3.2;
          this._buildCutoutBrickAndPlinth(g, 'front', false, zWall, -4.0, 4.0, true);
          this._box(g, 0.42, 0.52, 0.18, 'darkMetal', [3.28, 1.65, 2.95]);
          this._box(g, 0.24, 0.06, 0.04, 'accentAmber', [3.28, 1.78, 2.85]);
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
      // Skyline towers are placed as toggleable assets in WorkshopRoomLayout; fallback if AssetCatalog absent
      if (typeof globalThis.AssetCatalog !== 'undefined') return;
      const g = this.groups.skyline;
      this._box(g, 3.2, 11.0, 2.5, 'stoneDark', [-3.4, 3.5, -8.5]);
      this._box(g, 2.8, 14.0, 2.8, 'concrete', [0.6, 4.8, -10.2]);
      this._box(g, 3.6, 9.5, 2.4, 'stoneDark', [4.2, 2.8, -8.8]);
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

        this.scene.background = new THREE.Color(isWhiteBg ? 0xffffff : (isDarkWire ? 0x090d14 : 0x11161f));
        const targetEdgeMat = isWhiteBg ? this._edgeMaterials.whiteBg : (isDarkWire ? this._edgeMaterials.darkBg : this._edgeMaterials.subtleDark);

        this.edgeLines.forEach((line) => { line.visible = showEdges; line.material = targetEdgeMat; });
        if (Array.isArray(this._hangingSprites)) {
          const showSprites = !isWhiteBg && !isDarkWire && !isClay && !isXray;
          this._hangingSprites.forEach((sp) => { sp.visible = showSprites; });
        }

        this.meshes.forEach((m) => {
          if (!m.userData || !m.userData.architectural) return;
          if (m.userData._hiddenForMachine) { m.visible = false; return; }
          if (isXray) {
            m.visible = true;
            if (!this._xrayInvisibleMat) this._xrayInvisibleMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
            m.material = this._xrayInvisibleMat;
            return;
          }
          m.visible = true;
          if (this._renderMode === 'wireframe-white') m.material = m.userData.isGlass ? this._materials.glass : this._whiteMaskMaterial;
          else if (this._renderMode === 'wireframe-dark') m.material = m.userData.isGlass ? this._materials.glass : this._darkMaskMaterial;
          else if (isClay) m.material = m.userData.isGlass ? this._materials.glass : this._clayMaterial;
          else m.material = m.userData.originalMaterial;
        });

        if (this._boundingBoxOnly && this.root && typeof globalThis.AssetCatalog !== 'undefined') {
          globalThis.AssetCatalog.setBoundingBoxMode(THREE, this.root, true);
        }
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
                'piano-studio': {
                  label: '🎹 Piano & GlowTunes',
                  pos: [-1.38, 1.30, 0.24],
                  target: [-2.58, 0.56, -0.34],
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
                if (this.piano) {
                  this.piano.dispose?.();
                  this.piano = null;
                }
                if (this.studioMonitor) {
                  this.studioMonitor.dispose?.();
                  this.studioMonitor = null;
                }
                this._pianoGroup = null;
                this._studioMonitorGroup = null;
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
        if (this.luxoLamp) { this.luxoLamp.dispose(); this.luxoLamp = null; }
        const lamp = globalThis.LuxoLamp3D.mountInto({ THREE, scene: this.scene }, g, {
          position: [bx, by, bz], rotationY: yaw, materials: this._materials,
          edgeMaterial: this._edgeMaterials.subtleDark, enabled: true,
          onPartCreated: (mesh, line) => { this.meshes.push(mesh); if (line) this.edgeLines.push(line); },
          onLightCreated: (spot, target) => { if (this.scene) this.lights.push(spot, target); }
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
        globalThis.WorkshopPropsAndPlants?.configureLuxoCapabilities?.(this, lamp);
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
        this.piano?.update?.(dtSec);
        this.studioMonitor?.update?.(dtSec);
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
      if (this.holoStand) this.holoStand.dispose();
      else if (this.holoTree) this.holoTree.dispose();
      if (this._holoTreeGroup?.parent) this._holoTreeGroup.parent.remove(this._holoTreeGroup);

      const grp = await globalThis.AssetCatalog.buildAssetAsync(this.THREE, 'holo_stand', {
        app: this.app,
        env: this.app?.env || null,
        parent: this.root,
        enabled: false,
        exhibit: 'tree',
        instanceId: 'holo_stand',
        surfaceOwner: 'workshop'
      });
      if (!grp) return null;
      grp.position.set(-2.46, 0.0, -1.58);
      grp.rotation.y = 0.42;
      grp.updateMatrixWorld(true);
      this._holoTreeGroup = grp;
      this.holoStand = grp.userData.holoStandInstance || null;
      this.holoTree = this.holoStand || grp.userData.holoTreeInstance || null;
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
          const sx = Math.max(0.45, (fc.width || 1.06) / 1.06);
          const sy = Math.max(0.55, (fc.height || 0.98) / 0.98);
          const sz = Math.min(1.35, (sx + 1.0) * 0.5);

          const lb = this._measureFireplaceLocalBox(grp) || { minY: 0, minZ: -0.25, maxZ: 0.25 };
          const localD = Math.max(0.25, lb.maxZ - lb.minZ);
          const backTarget = Math.min(0.13, Math.max(-0.06, localD * sz - 0.34));
          const yPos = -lb.minY * sy;

          let pos = [fc.xCenter ?? -2.10, yPos, 3.20 + backTarget + lb.minZ * sz];
          let rotY = Math.PI;
          if (wall === 'right') {
            pos = [4.00 + backTarget + lb.minZ * sz, yPos, fc.zCenter ?? 0.05];
            rotY = -Math.PI * 0.5;
          } else if (wall === 'left') {
            pos = [-4.00 - backTarget - lb.minZ * sz, yPos, fc.zCenter ?? 0.05];
            rotY = Math.PI * 0.5;
          }

          grp.position.set(pos[0], pos[1], pos[2]);
          grp.rotation.set(0, rotY, 0);
          grp.scale.set(sx, sy, sz);
          grp.visible = Boolean(fc.enabled);

          const ws = this;
          const onFront = wall === 'front';
          grp.userData.accuDrawHints = {
            ...(grp.userData.accuDrawHints || {}),
            defaultPlane: onFront ? 'front' : 'side',
            planeBias: onFront ? { z: 0.65 } : { x: 0.65 },
            allowRotate: false,
            keepGrounded: true, groundY: 0.0, wallCutoutCoupled: true
          };

          if (typeof globalThis.ScenePropKit !== 'undefined') {
            globalThis.ScenePropKit.setCapabilities(grp, {
              midiTarget: 'fireplace',
              midiLabel: '🎛️ MIDI Fire',
              manipulatorHints: {
                defaultPlane: onFront ? 'front' : 'side',
                allowRotate: false,
                gravityAware: false,
                keepGrounded: true,
                groundY: 0.0,
                clampFn: (nextWorld, ctxInfo) => {
                  const cur = ws.getFireplaceCutout();
                  let nextWall = cur.wall || 'front';
                  if (ctxInfo?.planeKey === 'y' || Math.abs(nextWorld.x) > 2.65 || nextWorld.z < 2.05) {
                    const dFront = Math.max(0, 3.04 - nextWorld.z);
                    const dRight = nextWorld.z < 1.38 ? Math.max(0, 3.84 - nextWorld.x) : 99;
                    const dLeft = nextWorld.z < 2.35 ? Math.max(0, nextWorld.x - (-3.84)) : 99;
                    if (dRight <= dFront && dRight <= dLeft && nextWorld.x > 2.55 && nextWorld.z < 1.38) nextWall = 'right';
                    else if (dLeft <= dFront && dLeft <= dRight && nextWorld.x < -2.55 && nextWorld.z < 2.35) nextWall = 'left';
                    else if (nextWorld.z > 2.00 && Math.abs(nextWorld.x) < 3.25) nextWall = 'front';
                  }
                  if (nextWall !== cur.wall && ctxInfo?.manip && ctxInfo.manip.planeFlipper?.activePlane !== 'y') {
                    ctxInfo.manip.setPlane?.(nextWall === 'front' ? 'z' : 'x');
                  }
                  ws._syncingFireplaceCutout = true;
                  try {
                    const patch = { wall: nextWall };
                    if (nextWall === 'front') patch.xCenter = nextWorld.x;
                    else patch.zCenter = nextWorld.z;
                    ws.setFireplaceCutout(patch);
                  } finally {
                    ws._syncingFireplaceCutout = false;
                  }
                  return grp.position.clone();
                }
              },
              onTransformChanged: (obj, fullSave) => {
                if (ws._syncingFireplaceCutout) return;
                const cur = ws.getFireplaceCutout();
                const nextW = Math.max(0.55, Math.min(2.20, obj.scale.x * 1.06));
                const nextH = Math.max(0.65, Math.min(1.85, obj.scale.y * 0.98));
                if (Math.abs(nextW - cur.width) > 0.015 || Math.abs(nextH - cur.height) > 0.015 || fullSave) {
                  ws._syncingFireplaceCutout = true;
                  try { ws.setFireplaceCutout({ width: nextW, height: nextH }); }
                  finally { ws._syncingFireplaceCutout = false; }
                }
              },
              contextActions: () => [
                { label: '🔥 Fire On/Off', onClick: () => ws.holoFireplace?.setEnabled?.(!ws.holoFireplace.enabled) },
                {
                  label: '🧱 Next Wall',
                  onClick: () => {
                    const walls = ['front', 'right', 'left'];
                    const curW = ws.getFireplaceCutout().wall || 'front';
                    ws.setFireplaceWall(walls[(walls.indexOf(curW) + 1) % walls.length]);
                  }
                }
              ]
            });
          }

          grp.updateMatrixWorld(true);
          return grp;
        }
  setFireplaceCutout(patch = {}, opts = {}) {
        const prev = this._fireplaceCutout || { enabled: true, wall: 'front', xCenter: -2.10, zCenter: 0.05, width: 1.06, height: 0.98 };
        const wall = ['front', 'right', 'left'].includes(patch.wall) ? patch.wall : (prev.wall || 'front');
        const width = Math.max(0.55, Math.min(2.20, Number(patch.width ?? prev.width ?? 1.06)));
        const height = Math.max(0.65, Math.min(1.85, Number(patch.height ?? prev.height ?? 0.98)));
        const halfW = width * 0.5;
        const xCenter = Math.max(-3.35 + halfW, Math.min(3.35 - halfW, Number(patch.xCenter ?? prev.xCenter ?? -2.10)));
        const zMax = wall === 'right' ? (1.30 - halfW) : (2.70 - halfW);
        const zCenter = Math.max(-2.75 + halfW, Math.min(zMax, Number(patch.zCenter ?? prev.zCenter ?? 0.05)));

        this._fireplaceCutout = {
          enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : Boolean(prev.enabled),
          wall, xCenter, zCenter, width, height
        };

        this.setWallCutout('holo_fireplace', {
          enabled: this._fireplaceCutout.enabled,
          wall,
          centerU: wall === 'front' ? xCenter : zCenter,
          bottomY: 0.0,
          width,
          height
        });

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

  _measureFireplaceLocalBox(grp) {
      const THREE = this.THREE;
      if (!grp || !THREE) return null;
      if (grp.userData._fpLocalBox) return grp.userData._fpLocalBox;
      const p = grp.position.clone(), r = grp.rotation.clone(), s = grp.scale.clone();
      grp.position.set(0, 0, 0); grp.rotation.set(0, 0, 0); grp.scale.set(1, 1, 1);
      grp.updateMatrixWorld(true);
      const box = new THREE.Box3();
      grp.traverse((n) => {
        if (!n.isMesh || n.userData?.isAccuDrawManipulator || n.userData?.isInspectorHelper) return;
        box.expandByObject(n);
      });
      grp.position.copy(p); grp.rotation.copy(r); grp.scale.copy(s); grp.updateMatrixWorld(true);
      if (box.isEmpty()) return null;
      const lb = { minX: box.min.x, maxX: box.max.x, minY: box.min.y, maxY: box.max.y, minZ: box.min.z, maxZ: box.max.z };
      grp.userData._fpLocalBox = lb;
      return lb;
    }

  _ensureWallCutouts() {
      if (this._wallCutouts) return this._wallCutouts;
      const fc = this._fireplaceCutout || { enabled: true, wall: 'front', xCenter: -2.10, zCenter: 0.05, width: 1.06, height: 0.98 };
      this._wallCutouts = new Map([
        ['back_arched_window', { id: 'back_arched_window', wall: 'back', kind: 'arch', centerU: 0, bottomY: 0.88, width: 2.40, archCenterY: 2.55, radius: 1.20, enabled: true }],
        ['right_arched_door', { id: 'right_arched_door', wall: 'right', kind: 'arch', centerU: 2.00, bottomY: 0.0, width: 1.10, archCenterY: 2.10, radius: 0.55, enabled: true }],
        ['front_oculus_window', { id: 'front_oculus_window', wall: 'front', kind: 'circle', centerU: 0, centerY: 4.05, radius: 0.56, enabled: true }],
        ['left_wall_vent', { id: 'left_wall_vent', wall: 'left', kind: 'rect', centerU: 1.55, bottomY: 2.925, width: 1.10, height: 0.65, enabled: true }],
        ['holo_fireplace', { id: 'holo_fireplace', wall: fc.wall || 'front', kind: 'rect', centerU: fc.wall === 'front' ? (fc.xCenter ?? -2.10) : (fc.zCenter ?? 0.05), bottomY: 0.0, width: fc.width || 1.06, height: fc.height || 0.98, enabled: Boolean(fc.enabled) }]
      ]);
      return this._wallCutouts;
    }

  setWallCutout(id, patch = {}) {
      this._ensureWallCutouts();
      const prev = this._wallCutouts.get(id);
      if (!prev) return null;
      const next = { ...prev, ...patch };
      this._wallCutouts.set(id, next);
      const walls = new Set([next.wall]);
      if (prev.wall !== next.wall) walls.add(prev.wall);
      if (walls.has('back') && this.groups?.backWall) { this._clearGroupMeshes(this.groups.backWall, false); this._buildBackWall(); }
      if (walls.has('left') && this.groups?.leftWall) { this._clearGroupMeshes(this.groups.leftWall, false); this._buildLeftWall(); }
      if (walls.has('right') && this.groups?.rightWall) { this._clearGroupMeshes(this.groups.rightWall, false); this._buildRightWall(); }
      if (walls.has('front') && this.groups?.frontWall) { this._clearGroupMeshes(this.groups.frontWall, true); this._buildFrontWallAndLoft(); }
      this.setRenderMode(this._renderMode);
      return next;
    }

  _buildCutoutBrickAndPlinth(g, wallKey, isXWall, wallCoord, uMin, uMax, isGable = false) {
      const THREE = this.THREE;
      const cutouts = Array.from(this._ensureWallCutouts().values()).filter((c) => c.enabled && c.wall === wallKey);
      const rotY = isXWall ? (wallKey === 'left' ? Math.PI * 0.5 : -Math.PI * 0.5) : 0;
      const toShapeU = (worldU) => (wallKey === 'left' ? -worldU : worldU);

      // 1. Stone Plinth (y: 0..0.88) in world coordinates
      const plinthCuts = cutouts
        .filter((c) => c.kind !== 'circle' && (c.bottomY || 0) < 0.88)
        .map((c) => {
          const topY = c.kind === 'arch' ? (c.archCenterY + c.radius) : ((c.bottomY || 0) + (c.height || 0.98));
          return { u0: c.centerU - c.width * 0.5, u1: c.centerU + c.width * 0.5, bottomY: c.bottomY || 0, topY };
        })
        .sort((a, b) => a.u0 - b.u0);

      let cursor = uMin;
      const addPlinthBox = (a, b, y0, y1) => {
        const len = b - a, h = y1 - y0;
        if (len <= 0.02 || h <= 0.02) return;
        const mid = (a + b) * 0.5, my = (y0 + y1) * 0.5;
        if (isXWall) this._box(g, 0.34, h, len, 'stoneDark', [wallCoord, my, mid]);
        else this._box(g, len, h, 0.34, 'stoneDark', [mid, my, wallCoord]);
      };

      for (const pc of plinthCuts) {
        addPlinthBox(cursor, Math.min(uMax, pc.u0), 0, 0.88);
        if (pc.bottomY > 0.02) addPlinthBox(Math.max(uMin, pc.u0), Math.min(uMax, pc.u1), 0, Math.min(0.88, pc.bottomY));
        if (pc.topY < 0.86) addPlinthBox(Math.max(uMin, pc.u0), Math.min(uMax, pc.u1), pc.topY, 0.88);
        cursor = Math.max(cursor, pc.u1);
      }
      addPlinthBox(cursor, uMax, 0, 0.88);

      // 2. Brick Wall (y: 0.88..4.20 / gable 5.45) in shape U-space
      const shapeBottomCuts = cutouts
        .filter((c) => c.kind !== 'circle' && (c.bottomY || 0) <= 0.90)
        .map((c) => {
          const sCenter = toShapeU(c.centerU);
          const topY = c.kind === 'arch' ? c.archCenterY : ((c.bottomY || 0) + (c.height || 0.98));
          if (c.kind === 'rect' && topY <= 0.88) return null;
          return { ...c, sCenter, s0: sCenter - c.width * 0.5, s1: sCenter + c.width * 0.5, topY };
        })
        .filter(Boolean)
        .sort((a, b) => a.s0 - b.s0);

      const wallShape = new THREE.Shape();
      wallShape.moveTo(uMin, 0.88);
      for (const sc of shapeBottomCuts) {
        wallShape.lineTo(sc.s0, 0.88);
        if (sc.kind === 'arch') {
          wallShape.lineTo(sc.s0, sc.archCenterY);
          wallShape.absarc(sc.sCenter, sc.archCenterY, sc.radius, Math.PI, 0, true);
        } else {
          wallShape.lineTo(sc.s0, sc.topY);
          wallShape.lineTo(sc.s1, sc.topY);
        }
        wallShape.lineTo(sc.s1, 0.88);
      }
      wallShape.lineTo(uMax, 0.88);
      wallShape.lineTo(uMax, 4.20);
      if (isGable) wallShape.lineTo(0, 5.45);
      wallShape.lineTo(uMin, 4.20);
      wallShape.closePath();

      // Inner holes (circles & elevated rectangles like vents)
      for (const c of cutouts) {
        const sCenter = toShapeU(c.centerU);
        if (c.kind === 'circle') {
          const p = new THREE.Path();
          p.absarc(sCenter, c.centerY, c.radius, 0, Math.PI * 2, true);
          wallShape.holes.push(p);
        } else if (c.kind === 'rect' && (c.bottomY || 0) > 0.90) {
          const p = new THREE.Path();
          const hw = c.width * 0.5, y0 = c.bottomY, y1 = y0 + c.height;
          p.moveTo(sCenter - hw, y0);
          p.lineTo(sCenter - hw, y1);
          p.lineTo(sCenter + hw, y1);
          p.lineTo(sCenter + hw, y0);
          p.closePath();
          wallShape.holes.push(p);
        }
      }

      const wallGeo = new THREE.ExtrudeGeometry(wallShape, { depth: 0.32, bevelEnabled: false, curveSegments: 20 });
      wallGeo.translate(0, 0, -0.16);
      const wallPos = isXWall ? [wallCoord, 0, 0] : [0, 0, wallCoord];
      this._addPart(g, wallGeo, 'brick', wallPos, [0, rotY, 0]);
    }
}

globalThis.CyberpunkWorkshop = CyberpunkWorkshop;
if (typeof module !== 'undefined' && module.exports) module.exports = CyberpunkWorkshop;