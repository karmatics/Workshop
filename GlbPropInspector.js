// ============================================================================
// GlbPropInspector - Auto-loads Workshop GLBs (officechair.glb, guitar.glb,
// microphone.glb), measures dimensions & materials, and provides live
// move/rotate/scale + JSON spec export for round-trip calibration.
// ============================================================================
class GlbPropInspector {
  constructor(app, workshopApp) {
    this.app = app;
    this.workshop = workshopApp;
    this.THREE = app?.THREE || globalThis.THREE;
    this.entries = new Map();
    this.activeId = 'officechair';
    this._dialog = null;
    this._ui = {};
    this._disposables = [];
    this._destroyed = false;
  }

  _getLoader() {
    if (this.app?.loaders?.gltf) return this.app.loaders.gltf;
    if (this.app?.modules?.GLTFLoader) return new this.app.modules.GLTFLoader();
    if (globalThis.GLTFLoader) return new globalThis.GLTFLoader();
    return null;
  }

  async _loadFirstAvailable(urls) {
      const loader = this._getLoader();
      if (!loader) return null;
      await this._ensureDraco(loader);
      for (const url of urls) {
        if (!url) continue;
        try {
          const res = await fetch(url);
          if (!res.ok) continue;
          const buf = await res.arrayBuffer();
          if (buf.byteLength < 12) continue;
          const hdr = new Uint8Array(buf, 0, 4);
          const isGlb = hdr[0] === 0x67 && hdr[1] === 0x6c && hdr[2] === 0x54 && hdr[3] === 0x46;
          const isJson = hdr[0] === 0x7b;
          if (!isGlb && !isJson) continue;
          const gltf = await new Promise((resolve, reject) => {
            loader.parse(buf, url.slice(0, url.lastIndexOf('/') + 1), resolve, reject);
          });
          if (gltf?.scene) return { gltf, url };
        } catch (e) {}
      }
      return null;
    }
  _analyzeMaterials(rootObj) {
    const list = [];
    rootObj.traverse((node) => {
      if (!node.isMesh) return;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      mats.forEach((m, idx) => {
        if (!m) return;
        let lum = 1.0;
        let hex = '#ffffff';
        if (m.color) {
          lum = 0.299 * m.color.r + 0.587 * m.color.g + 0.114 * m.color.b;
          hex = '#' + m.color.getHexString();
        }
        list.push({
          mesh: node.name || 'unnamed',
          matIndex: idx,
          material: m.name || 'default',
          color: hex,
          luminance: Number(lum.toFixed(3)),
          metalness: m.metalness !== undefined ? Number(m.metalness.toFixed(2)) : null,
          roughness: m.roughness !== undefined ? Number(m.roughness.toFixed(2)) : null,
          hasMap: Boolean(m.map),
          suggested: lum < 0.26 ? 'keep-dark' : (lum > 0.85 && !m.map ? 'chrome-candidate' : 'original')
        });
      });
    });
    return list;
  }

  async loadDefaultWorkshopProps() {
      if (this._destroyed || !this.workshop?.workshopScene?.root) return;
      const loader = this._getLoader();
      if (loader) await this._ensureDraco(loader);
      const resolve = (p) => this.workshop._resolveCrossAppUrl(p);

      // 1. Office Chair (human-scale 1.26m high-back chair replacing primitive desk chair)
      const chairHit = await this._loadFirstAvailable([
        resolve('Workshop/officechair.glb'),
        resolve('Workshop/office_chair.glb'),
        resolve('officechair.glb'),
        resolve('office_chair.glb'),
        './officechair.glb',
        'officechair.glb'
      ]);
      if (chairHit && !this._destroyed) {
        const cScene = chairHit.gltf.scene;
        cScene.updateMatrixWorld(true);
        const rawBox = new this.THREE.Box3().setFromObject(cScene);
        const rSz = rawBox.getSize(new this.THREE.Vector3());
        const rx = (rSz.y < rSz.z * 0.65 && rSz.y < rSz.x * 0.65) ? -90 : 0;

        this._mountLoadedProp({
          id: 'officechair',
          label: 'Office Chair (officechair.glb)',
          url: chairHit.url,
          scene: cScene,
          targetHeight: 1.26,
          scaleAxis: rx === 0 ? 'y' : 'z',
          position: [-0.35, 0.0, -1.12],
          rotationDeg: [rx, 180, 0],
          seatMode: 'floor',
          cameraHint: { dir: [0.68, 0.40, 0.72], distance: 1.65, targetOffset: [0, 0.60, 0] },
          onMounted: () => {
            if (this.workshop.workshopScene?._primitiveChairGroup) {
              this.workshop.workshopScene._primitiveChairGroup.visible = false;
            }
          }
        });
      }

      // 2. Acoustic Guitar (1.02m tall, hung prominently on brick wall between desk & shelves)
      const guitarHit = await this._loadFirstAvailable([
        resolve('Workshop/guitar.glb'),
        resolve('guitar.glb'),
        './guitar.glb',
        'guitar.glb'
      ]);
      if (guitarHit && !this._destroyed) {
        const gScene = guitarHit.gltf.scene;
        gScene.updateMatrixWorld(true);
        const rawBox = new this.THREE.Box3().setFromObject(gScene);
        const rSz = rawBox.getSize(new this.THREE.Vector3());

        let rotDeg = [0, 0, 5];
        if (rSz.z > rSz.y * 1.35 && rSz.z >= rSz.x) {
          rotDeg = [-90, 0, 5];
        } else if (rSz.x > rSz.y * 1.35 && rSz.x > rSz.z) {
          rotDeg = [0, 0, 95];
        }

        this._buildWallGuitarHanger([-2.28, 2.22, -2.99]);
        this._mountLoadedProp({
          id: 'guitar',
          label: 'Acoustic Guitar (guitar.glb)',
          url: guitarHit.url,
          scene: gScene,
          targetHeight: 1.02,
          position: [-2.28, 1.80, -2.90],
          rotationDeg: rotDeg,
          seatMode: 'center',
          cameraHint: { dir: [0.22, 0.05, 1.0], distance: 1.45, targetOffset: [0, 0, 0] }
        });
      }
    }
  _buildWallGuitarHanger(pos) {
    const ws = this.workshop?.workshopScene;
    if (!ws?.root || !this.THREE) return;
    const THREE = this.THREE;
    const hGrp = new THREE.Group();
    hGrp.name = 'GuitarWallHanger';
    hGrp.position.set(pos[0], pos[1], pos[2]);

    const walnut = new THREE.MeshStandardMaterial({ color: 0x4b2d19, roughness: 0.62, metalness: 0.05 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xd1a24a, roughness: 0.28, metalness: 0.88 });
    this._disposables.push(walnut, brass);

    const reg = (m) => {
      this._disposables.push(m.geometry);
      m.castShadow = true;
      hGrp.add(m);
      return m;
    };
    reg(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.03), walnut));
    const stem = reg(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.085, 10), brass));
    stem.rotation.x = Math.PI / 2;
    stem.position.z = 0.05;
    const cradle = reg(new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.007, 8, 18, Math.PI * 1.15), brass));
    cradle.rotation.x = Math.PI / 2;
    cradle.rotation.z = Math.PI * 0.92;
    cradle.position.z = 0.095;

    ws.root.add(hGrp);
    this._hangerGroup = hGrp;
  }

  _mountLoadedProp(cfg) {
          const THREE = this.THREE;
          const parent = this.workshop?.workshopScene?.root;
          if (!parent || !cfg.scene) return null;

          const model = cfg.scene;
          model.updateMatrixWorld(true);
          const rawBox = new THREE.Box3().setFromObject(model);
          const rawSize = rawBox.getSize(new THREE.Vector3());
          const rawCenter = rawBox.getCenter(new THREE.Vector3());
          const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);
          const autoScale = (cfg.targetHeight || 1.0) / maxDim;

          const normGroup = new THREE.Group();
          normGroup.name = `GlbProp_${cfg.id}`;
          normGroup.userData.isRoomPropRoot = true;
          normGroup.userData.roomPropId = cfg.id;
          normGroup.userData.roomPropLabel = cfg.label || cfg.id;
          normGroup.userData.isGlbGroup = true;

          const r = cfg.rotationDeg || [0, 0, 0];
          const D2R = Math.PI / 180;

          let normRotation = [r[0], r[1], r[2]];
          let uprightWrap = null;
          if (cfg.id === 'officechair') {
            uprightWrap = new THREE.Group();
            uprightWrap.name = 'ChairUprightWrap';
            model.scale.setScalar(autoScale);
            uprightWrap.add(model);
            uprightWrap.rotation.set(r[0] * D2R, 0, r[2] * D2R);
            uprightWrap.updateMatrixWorld(true);
            const uBox = new THREE.Box3().setFromObject(uprightWrap);
            const uCtr = uBox.getCenter(new THREE.Vector3());
            uprightWrap.position.set(-uCtr.x, -uBox.min.y, -uCtr.z);
            normGroup.add(uprightWrap);
            normRotation = [0, r[1], 0];
          } else {
            model.scale.setScalar(autoScale);
            model.updateMatrixWorld(true);
            const scaledBox = new THREE.Box3().setFromObject(model);
            const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
            model.position.set(
              -scaledCenter.x,
              cfg.seatMode === 'floor' ? -scaledBox.min.y : -scaledCenter.y,
              -scaledCenter.z
            );
            normGroup.add(model);
          }

          const materialsMeta = this._analyzeMaterials(model);
          model.traverse((node) => {
            if (!node.isMesh) return;
            node.castShadow = true;
            node.receiveShadow = true;
            node.userData._origPropMat = node.material;
            node.userData.glbPropId = cfg.id;
            node.userData.roomPropRoot = normGroup;
          });

          const p = cfg.position || [0, 0, 0];
          normGroup.position.set(p[0], p[1], p[2]);
          normGroup.rotation.set(normRotation[0] * D2R, normRotation[1] * D2R, normRotation[2] * D2R);
          normGroup.scale.setScalar(1.0);
          if (cfg.cameraHint) normGroup.userData.cameraHint = cfg.cameraHint;

          const isWallProp = cfg.id === 'guitar';
          if (typeof globalThis.ScenePropKit !== 'undefined') {
            globalThis.ScenePropKit.registerProp(normGroup, {
              id: cfg.id,
              label: cfg.label || cfg.id,
              forceDefault: true,
              accuDrawHints: {
                defaultPlane: isWallProp ? 'front' : 'top',
                planeBias: isWallProp ? { z: 0.65 } : { y: 0.55 },
                gravityAware: !isWallProp,
                topUpOnSurface: !isWallProp
              }
            });
          }
          if (typeof globalThis.MaterialStudio3D !== 'undefined') {
            globalThis.MaterialStudio3D.snapshotOriginals(normGroup);
          }

          parent.add(normGroup);

          const entry = {
            id: cfg.id,
            label: cfg.label || cfg.id,
            url: cfg.url,
            group: normGroup,
            model,
            rawSize: [Number(rawSize.x.toFixed(4)), Number(rawSize.y.toFixed(4)), Number(rawSize.z.toFixed(4))],
            rawCenter: [Number(rawCenter.x.toFixed(4)), Number(rawCenter.y.toFixed(4)), Number(rawCenter.z.toFixed(4))],
            autoScale: Number(autoScale.toFixed(5)),
            materialsMeta,
            chromeApplied: false,
            state: {
              x: p[0], y: p[1], z: p[2],
              rx: normRotation[0], ry: normRotation[1], rz: normRotation[2],
              scale: 1.0
            }
          };

          if (cfg.id === 'officechair') {
            this._setupArticulatedChair(entry, uprightWrap);
          }

          this.entries.set(cfg.id, entry);
          this.activeId = cfg.id;
          cfg.onMounted?.(entry);
          this._syncUi();
          return entry;
        }
  _getAllEntries() {
    const list = Array.from(this.entries.values());
    const mic = this.workshop?._microphone3D;
    if (mic?.group) {
      list.unshift({
        id: 'microphone',
        label: 'Studio Mic (microphone.glb)',
        url: mic.inspectionReport?.url || 'Workshop/microphone.glb',
        group: mic.group,
        isExternalMic: true,
        rawSize: mic.inspectionReport?.rawSize || [0.1, 0.26, 0.1],
        autoScale: mic.inspectionReport?.autoScale || 1,
        materialsMeta: mic.inspectionReport?.materials || [],
        state: {
          x: mic.group.position.x,
          y: mic.group.position.y,
          z: mic.group.position.z,
          rx: Math.round((mic.group.rotation.x * 180) / Math.PI),
          ry: Math.round((mic.group.rotation.y * 180) / Math.PI),
          rz: Math.round((mic.group.rotation.z * 180) / Math.PI),
          scale: mic.group.scale.x
        }
      });
    }
    return list;
  }

  _getActiveEntry() {
    const all = this._getAllEntries();
    return all.find((e) => e.id === this.activeId) || all[0] || null;
  }

  _applyTransform(entry) {
    if (!entry?.group) return;
    const s = entry.state;
    const D2R = Math.PI / 180;
    entry.group.position.set(s.x, s.y, s.z);
    entry.group.rotation.set(s.rx * D2R, s.ry * D2R, s.rz * D2R);
    entry.group.scale.setScalar(s.scale);
    entry.group.updateMatrixWorld(true);
    this._syncJsonBox(entry);
  }

  buildJsonSpec(entry) {
      if (!entry?.group) return '{}';
      entry.group.updateMatrixWorld(true);
      const box = new this.THREE.Box3().setFromObject(entry.group);
      const sz = box.getSize(new this.THREE.Vector3());
      const wp = new this.THREE.Vector3();
      entry.group.getWorldPosition(wp);

      const payload = {
        id: entry.id,
        url: entry.url,
        transform: {
          position: [Number(entry.state.x.toFixed(3)), Number(entry.state.y.toFixed(3)), Number(entry.state.z.toFixed(3))],
          worldPosition: [Number(wp.x.toFixed(3)), Number(wp.y.toFixed(3)), Number(wp.z.toFixed(3))],
          rotationDeg: [Math.round(entry.state.rx), Math.round(entry.state.ry), Math.round(entry.state.rz)],
          scale: Number(entry.state.scale.toFixed(3))
        },
        measured: {
          rawSize: entry.rawSize,
          autoScale: entry.autoScale,
          worldSize: [Number(sz.x.toFixed(3)), Number(sz.y.toFixed(3)), Number(sz.z.toFixed(3))],
          worldMinY: Number(box.min.y.toFixed(3)),
          worldMaxY: Number(box.max.y.toFixed(3))
        },
        ...(entry.chairRig ? {
          chairRig: {
            swivelDeg: Math.round(entry.chairRig.swivelDeg),
            liftMeters: Number(entry.chairRig.lift.toFixed(3)),
            recon: entry.chairRig.recon
          }
        } : {}),
        materials: entry.materialsMeta
      };
      return JSON.stringify(payload, null, 2);
    }

  _toggleChromeOnEntry(entry, enable) {
      if (!entry?.model) return;
      const THREE = this.THREE;
      entry.chromeApplied = Boolean(enable);

      if (typeof globalThis.MaterialStudio3D !== 'undefined') {
        const micEnv = this.workshop?._microphone3D?._getChromeEnvMap?.() || this.app?.scene?.environment || null;
        globalThis.MaterialStudio3D.applyPreset(THREE, entry.group || entry.model, entry.chromeApplied ? 'chrome' : 'original', {
          envMap: micEnv,
          preserveDarkTrim: true
        });
        this._syncJsonBox(entry);
        return;
      }

      if (!enable) {
        entry.model.traverse((n) => {
          if (n.isMesh && n.userData._origPropMat) n.material = n.userData._origPropMat;
        });
        this._syncJsonBox(entry);
        return;
      }

      const micEnv = this.workshop?._microphone3D?._getChromeEnvMap?.() || this.app?.scene?.environment || null;
      const chromeMat = new THREE.MeshPhysicalMaterial({
        color: 0xf2f6fa, metalness: 0.96, roughness: 0.08, clearcoat: 0.75,
        envMap: micEnv, envMapIntensity: 1.75
      });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.78, metalness: 0.12 });
      this._disposables.push(chromeMat, darkMat);

      entry.model.traverse((n) => {
        if (!n.isMesh) return;
        const orig = Array.isArray(n.userData._origPropMat) ? n.userData._origPropMat[0] : n.userData._origPropMat;
        const lum = orig?.color ? (0.299 * orig.color.r + 0.587 * orig.color.g + 0.114 * orig.color.b) : 1.0;
        n.material = lum < 0.26 ? darkMat : chromeMat;
      });
      this._syncJsonBox(entry);
    }
  _syncJsonBox(entry) {
    if (this._ui.jsonBox && entry && document.activeElement !== this._ui.jsonBox) {
      this._ui.jsonBox.value = this.buildJsonSpec(entry);
    }
  }

  _syncUi() {
      if (!this._ui.root) return;
      const all = this._getAllEntries();
      const sel = this._ui.propSel;
      if (sel) {
        sel.innerHTML = '';
        all.forEach((e) => {
          const opt = document.createElement('option');
          opt.value = e.id;
          opt.textContent = e.label;
          sel.appendChild(opt);
        });
        const act = this._getActiveEntry();
        if (act) sel.value = act.id;
      }
      const entry = this._getActiveEntry();
      if (!entry) return;

      ['x', 'y', 'z', 'scale'].forEach((k) => {
        if (this._ui[k]) {
          this._ui[k].inp.value = String(entry.state[k]);
          this._ui[k].val.textContent = entry.state[k].toFixed(2);
        }
      });
      if (this._ui.chairBox) {
        if (entry.chairRig) {
          const cr = entry.chairRig;
          this._ui.chairBox.style.display = 'flex';
          this._ui.chairReconLbl.textContent = `🪑 Recon: ${cr.recon.mode} (splitY=${cr.recon.splitY}m, ${cr.recon.submeshCount} mesh, ${cr.recon.baseTris}+${cr.recon.topTris} tris)`;
          this._ui.swivelInp.value = String(cr.swivelDeg);
          this._ui.swivelVal.textContent = `${Math.round(cr.swivelDeg)}°`;
          this._ui.liftInp.value = String(cr.lift);
          this._ui.liftVal.textContent = `${cr.lift >= 0 ? '+' : ''}${Math.round(cr.lift * 100)} cm`;
        } else {
          this._ui.chairBox.style.display = 'none';
        }
      }
      if (this._ui.rotLbl) {
        this._ui.rotLbl.textContent = `Rot: ${Math.round(entry.state.rx)}°, ${Math.round(entry.state.ry)}°, ${Math.round(entry.state.rz)}°`;
      }
      this._syncJsonBox(entry);
    }

  openDialog(envOverride = null) {
        if (envOverride) this.env = envOverride;
        if (this._dialog?.element && document.body.contains(this._dialog.element)) {
          this._syncUi();
          this._dialog.bringToFront();
          return this._dialog;
        }

        const wrap = document.createElement('div');
        wrap.style.cssText = 'display:flex; flex-direction:column; gap:6px; color:#cbd5e1; font-size:11px; font-family:monospace;';

        const btnCss = 'padding:4px 6px; font-size:10px; font-family:monospace; background:#161b22; color:#e2e8f0; border:1px solid #30363d; border-radius:4px; cursor:pointer;';

        const propSel = document.createElement('select');
        propSel.style.cssText = btnCss + 'width:100%; color:#38bdf8;';
        propSel.onchange = () => {
          this.activeId = propSel.value;
          this._syncUi();
        };

        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = '.glb,.gltf';
        fileInput.style.display = 'none';
        fileInput.onchange = async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            await this.loadDroppedFile(f);
            status.textContent = `Dropped "${f.name}" onto desk!`;
          } catch (err) {
            status.textContent = 'GLB error: ' + err.message;
          }
        };

        const dropBar = document.createElement('div');
        dropBar.textContent = '📦 Drop or Click to Load .glb / .gltf Knick-Knack';
        dropBar.style.cssText = 'border:1px dashed #38bdf8; border-radius:4px; padding:5px; text-align:center; font-size:10px; color:#bae6fd; background:#091526; cursor:pointer;';
        dropBar.onclick = () => fileInput.click();
        dropBar.ondragover = (e) => { e.preventDefault(); dropBar.style.background = '#132a4a'; };
        dropBar.ondragleave = () => { dropBar.style.background = '#091526'; };
        dropBar.ondrop = async (e) => {
          e.preventDefault();
          e.stopPropagation();
          dropBar.style.background = '#091526';
          const f = e.dataTransfer?.files?.[0];
          if (f) {
            try {
              await this.loadDroppedFile(f);
              status.textContent = `Dropped "${f.name}" onto desk!`;
            } catch (err) {
              status.textContent = 'GLB error: ' + err.message;
            }
          }
        };

        const makeSlider = (lbl, key, min, max, step) => {
          const val = document.createElement('span');
          val.style.color = '#fbbf24';
          const inp = document.createElement('input');
          inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step;
          inp.style.width = '100%';
          inp.oninput = () => {
            const e = this._getActiveEntry();
            if (!e) return;
            e.state[key] = parseFloat(inp.value);
            val.textContent = e.state[key].toFixed(2);
            this._applyTransform(e);
          };
          this._ui[key] = { inp, val };
          const row = document.createElement('div');
          const hdr = document.createElement('div');
          hdr.style.cssText = 'display:flex; justify-content:space-between; font-size:10px;';
          hdr.append(document.createTextNode(lbl), val);
          row.append(hdr, inp);
          return row;
        };

        const chairBox = document.createElement('div');
        chairBox.style.cssText = 'display:none; flex-direction:column; gap:4px; padding:6px; background:#0c1626; border:1px solid #38bdf866; border-radius:5px;';
        const chairReconLbl = document.createElement('div');
        chairReconLbl.style.cssText = 'font-size:10px; color:#7dd3fc;';
        const swivelVal = document.createElement('span');
        swivelVal.style.color = '#fbbf24';
        const swivelInp = document.createElement('input');
        swivelInp.type = 'range'; swivelInp.min = '-180'; swivelInp.max = '180'; swivelInp.step = '2'; swivelInp.value = '0';
        swivelInp.style.width = '100%';
        swivelInp.oninput = () => {
          const e = this._getActiveEntry();
          if (e?.chairRig) {
            this.setChairPose(e, { swivelDeg: parseFloat(swivelInp.value) });
            swivelVal.textContent = `${Math.round(e.chairRig.swivelDeg)}°`;
          }
        };
        const liftVal = document.createElement('span');
        liftVal.style.color = '#fbbf24';
        const liftInp = document.createElement('input');
        liftInp.type = 'range'; liftInp.min = '-0.09'; liftInp.max = '0.22'; liftInp.step = '0.01'; liftInp.value = '0';
        liftInp.style.width = '100%';
        liftInp.oninput = () => {
          const e = this._getActiveEntry();
          if (e?.chairRig) {
            this.setChairPose(e, { lift: parseFloat(liftInp.value) });
            liftVal.textContent = `${e.chairRig.lift >= 0 ? '+' : ''}${Math.round(e.chairRig.lift * 100)} cm`;
          }
        };
        const swivelHdr = document.createElement('div');
        swivelHdr.style.cssText = 'display:flex; justify-content:space-between; font-size:10px;';
        swivelHdr.append(document.createTextNode('Chair Top Swivel'), swivelVal);
        const liftHdr = document.createElement('div');
        liftHdr.style.cssText = 'display:flex; justify-content:space-between; font-size:10px;';
        liftHdr.append(document.createTextNode('Pneumatic Seat Height'), liftVal);
        chairBox.append(chairReconLbl, swivelHdr, swivelInp, liftHdr, liftInp);
        this._ui.chairBox = chairBox;
        this._ui.chairReconLbl = chairReconLbl;
        this._ui.swivelInp = swivelInp;
        this._ui.swivelVal = swivelVal;
        this._ui.liftInp = liftInp;
        this._ui.liftVal = liftVal;

        const rotLbl = document.createElement('div');
        rotLbl.style.color = '#fbbf24';
        const rotRow = document.createElement('div');
        rotRow.style.cssText = 'display:grid; grid-template-columns:repeat(3, 1fr); gap:3px;';
        [['x', -90, 'X-90°'], ['x', 90, 'X+90°'], ['y', -45, 'Y-45°'], ['y', 45, 'Y+45°'], ['z', -90, 'Z-90°'], ['z', 90, 'Z+90°']].forEach(([ax, deg, lbl]) => {
          const b = document.createElement('button');
          b.textContent = lbl;
          b.style.cssText = btnCss;
          b.onclick = () => {
            const e = this._getActiveEntry();
            if (!e) return;
            const k = 'r' + ax;
            e.state[k] = ((e.state[k] + deg + 180) % 360 + 360) % 360 - 180;
            this._applyTransform(e);
            this._syncUi();
          };
          rotRow.appendChild(b);
        });

        const actRow = document.createElement('div');
        actRow.style.cssText = 'display:flex; gap:4px; flex-wrap:wrap;';
        const mkBtn = (txt, bg, fn) => {
          const b = document.createElement('button');
          b.textContent = txt;
          b.style.cssText = btnCss + `flex:1; background:${bg};`;
          b.onclick = fn;
          return b;
        };
        actRow.append(
          mkBtn('⬇ Seat', '#1e293b', () => {
            const e = this._getActiveEntry();
            if (!e?.group) return;
            if (typeof globalThis.SupportSurface3D !== 'undefined') {
              globalThis.SupportSurface3D.shared.seatObjectOnSurface(e.group, { THREE: this.THREE });
              const R2D = 180 / Math.PI;
              e.state.x = e.group.position.x;
              e.state.y = e.group.position.y;
              e.state.z = e.group.position.z;
              e.state.rx = e.group.rotation.x * R2D;
              e.state.ry = e.group.rotation.y * R2D;
              e.state.rz = e.group.rotation.z * R2D;
            } else {
              const box = new this.THREE.Box3().setFromObject(e.group);
              e.state.y -= box.min.y;
              this._applyTransform(e);
            }
            this._syncUi();
          }),
          mkBtn('🪑 On Desk', '#1e293b', () => {
            const e = this._getActiveEntry();
            if (e && !e.isExternalMic) {
              this.placeOnOpenDeskSpot(e);
              status.textContent = 'Placed on open desk spot.';
            }
          }),
          mkBtn('✨ Chrome', '#164e63', () => {
            const e = this._getActiveEntry();
            if (e && !e.isExternalMic) this._toggleChromeOnEntry(e, !e.chromeApplied);
          }),
          mkBtn('🎨 Mats', '#2e1065', () => {
            const e = this._getActiveEntry();
            if (e?.group && typeof globalThis.MaterialStudio3D !== 'undefined') {
              globalThis.MaterialStudio3D.openDialog(
                { THREE: this.THREE, scene: this.app?.scene, renderer: this.app?.renderer, env: this.env },
                e.group,
                { onChanged: () => this._syncJsonBox(e) }
              );
            }
          }),
          mkBtn('🎯 Focus', '#172554', () => {
            const e = this._getActiveEntry();
            if (!e?.group || !this.workshop?.flyToObject) return;
            this.workshop.flyToObject(e.group);
          })
        );

        const jsonBox = document.createElement('textarea');
        jsonBox.rows = 8;
        jsonBox.style.cssText = 'width:100%; background:#060a10; color:#a5f3fc; border:1px solid #263042; border-radius:4px; padding:5px; font-size:9.5px; font-family:monospace; resize:vertical;';

        const jsonBtns = document.createElement('div');
        jsonBtns.style.cssText = 'display:flex; gap:4px; flex-wrap:wrap;';
        const status = document.createElement('div');
        status.style.color = '#34d399';

        jsonBtns.append(
          mkBtn('📏 Measure', '#0f2d38', () => {
            const e = this._getActiveEntry();
            if (e) this._syncJsonBox(e);
            status.textContent = 'Measured live world bounds & materials.';
          }),
          mkBtn('📋 Copy JSON', '#065f46', () => {
            navigator.clipboard?.writeText?.(jsonBox.value).catch(() => {});
            status.textContent = 'Copied selected GLB JSON!';
          }),
          mkBtn('📋 Copy All', '#064e3b', () => {
            const allJson = this.buildAllJsonSpec();
            jsonBox.value = allJson;
            navigator.clipboard?.writeText?.(allJson).catch(() => {});
            status.textContent = 'Copied ALL GLB specs JSON!';
          }),
          mkBtn('Apply JSON', '#1e293b', () => {
            try {
              const e = this._getActiveEntry();
              if (!e) return;
              const parsed = JSON.parse(jsonBox.value);
              const xf = parsed.transform || parsed;
              if (Array.isArray(xf.position)) {
                e.state.x = xf.position[0]; e.state.y = xf.position[1]; e.state.z = xf.position[2];
              }
              if (Array.isArray(xf.rotationDeg)) {
                e.state.rx = xf.rotationDeg[0]; e.state.ry = xf.rotationDeg[1]; e.state.rz = xf.rotationDeg[2];
              }
              if (typeof xf.scale === 'number') e.state.scale = xf.scale;
              this._applyTransform(e);
              this._syncUi();
              status.textContent = 'Applied JSON transform!';
            } catch (err) {
              status.textContent = 'JSON error: ' + err.message;
            }
          })
        );

        wrap.append(
          fileInput,
          dropBar,
          propSel,
          chairBox,
          makeSlider('Pos X', 'x', -4, 4, 0.02),
          makeSlider('Pos Y', 'y', -0.5, 3.8, 0.02),
          makeSlider('Pos Z', 'z', -3.5, 3.5, 0.02),
          makeSlider('Scale', 'scale', 0.1, 3.0, 0.02),
          rotLbl,
          rotRow,
          actRow,
          jsonBox,
          jsonBtns,
          status
        );

        this._ui = { ...this._ui, root: wrap, propSel, rotLbl, jsonBox };
        this._syncUi();

        this._dialog = UITools.makeDialog({
          env: this.env,
          title: '📏 GLB Inspector & Chair Recon',
          contentElement: wrap,
          size: [350, 595],
          position: [285, 20],
          transparent: true,
          onClose: () => {
            this._dialog = null;
            this._ui = {};
          }
        });
        return this._dialog;
      }
  destroy() {
    this._destroyed = true;
    if (this._dialog && typeof this._dialog.close === 'function') {
      try { this._dialog.close(); } catch (e) {}
      this._dialog = null;
    }
    this.entries.forEach((e) => {
      if (e.group?.parent) e.group.parent.remove(e.group);
      e.group?.traverse((c) => {
        if (c.geometry) try { c.geometry.dispose(); } catch (err) {}
      });
    });
    this.entries.clear();
    if (this._hangerGroup?.parent) this._hangerGroup.parent.remove(this._hangerGroup);
    this._hangerGroup = null;
    for (const d of this._disposables) {
      try { d.dispose(); } catch (e) {}
    }
    this._disposables = [];
    this._ui = {};
  }

  placeOnOpenDeskSpot(entry) {
      if (!entry?.group || !this.workshop?.workshopScene?.getDeskDropZones) return false;
      const zones = this.workshop.workshopScene.getDeskDropZones();
      if (!zones || !zones.length) return false;

      const placedBoxes = [];
      this.entries.forEach((other) => {
        if (other !== entry && other.group) {
          placedBoxes.push({ x: other.state.x, z: other.state.z });
        }
      });

      for (const zZone of zones) {
        for (let gx = zZone.xMin + 0.12; gx <= zZone.xMax - 0.12; gx += 0.22) {
          for (let gz = zZone.zMin + 0.12; gz <= zZone.zMax - 0.12; gz += 0.22) {
            const hitsReserved = (zZone.reserved || []).some((r) => Math.hypot(gx - r.x, gz - r.z) < r.r + 0.08);
            const hitsOther = placedBoxes.some((p) => Math.hypot(gx - p.x, gz - p.z) < 0.20);
            if (!hitsReserved && !hitsOther) {
              entry.state.x = Number(gx.toFixed(3));
              entry.state.y = Number(zZone.y.toFixed(3));
              entry.state.z = Number(gz.toFixed(3));
              this._applyTransform(entry);
              // Ensure bottom sits flush on desk surface
              const box = new this.THREE.Box3().setFromObject(entry.group);
              if (isFinite(box.min.y)) {
                entry.state.y += zZone.y - box.min.y;
                this._applyTransform(entry);
              }
              this._syncUi();
              return true;
            }
          }
        }
      }
      return false;
    }

  async loadDroppedFile(file, opts = {}) {
      if (!file || this._destroyed) return null;
      const lower = (file.name || '').toLowerCase();
      if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) return null;

      const loader = this._getLoader();
      if (!loader) throw new Error('GLTFLoader is unavailable.');
      await this._ensureDraco(loader);

      const buffer = await file.arrayBuffer();
      const gltf = await new Promise((resolve, reject) => {
        loader.parse(buffer, '', resolve, reject);
      });

      const baseName = file.name.replace(/\.(glb|gltf)$/i, '');
      const id = opts.id || `${baseName}_${Date.now().toString(36).slice(-4)}`;

      const entry = this._mountLoadedProp({
        id,
        label: `${file.name}`,
        url: `dropped:${file.name}`,
        scene: gltf.scene,
        targetHeight: opts.targetHeight || 0.28,
        position: opts.position || [0.0, 0.76, -1.78],
        rotationDeg: opts.rotationDeg || [0, 0, 0],
        seatMode: 'floor',
        cameraHint: { dir: [0.45, 0.42, 0.88], distance: 0.75, targetOffset: [0, 0.12, 0] }
      });

      if (entry && !opts.position) {
        this.placeOnOpenDeskSpot(entry);
      }
      return entry;
    }
  buildAllJsonSpec() {
      const all = this._getAllEntries();
      const items = all.map((e) => JSON.parse(this.buildJsonSpec(e)));
      return JSON.stringify(items, null, 2);
    }

  async _ensureDraco(loader) {
      if (!loader) return;
      if (!loader._dracoPromise) {
        loader._dracoPromise = (async () => {
          try {
            if (typeof this.app?._fetchAndRewrite === 'function') {
              const CDN = 'https://cdn.jsdelivr.net/npm/three@0.153.0';
              const mod = await this.app._fetchAndRewrite(
                CDN + '/examples/jsm/loaders/DRACOLoader.js',
                CDN + '/build/three.module.js',
                1
              ).then((u) => import(u));
              if (mod?.DRACOLoader) {
                const draco = new mod.DRACOLoader();
                draco.setDecoderPath(CDN + '/examples/jsm/libs/draco/');
                loader.setDRACOLoader(draco);
              }
            }
          } catch (e) {}
        })();
      }
      await loader._dracoPromise;
    }

  _splitGeometryByY(mesh, splitY, relMatrix) {
      const THREE = this.THREE;
      const src = mesh.geometry;
      if (!src || !src.attributes?.position) return null;

      const geo = src.index ? src.toNonIndexed() : src.clone();
      geo.applyMatrix4(relMatrix);

      const pos = geo.attributes.position;
      const norm = geo.attributes.normal;
      const uv = geo.attributes.uv;
      const col = geo.attributes.color;
      const triCount = Math.floor(pos.count / 3);

      const makeBucket = () => ({ pos: [], norm: [], uv: [], col: [], groups: [] });
      const bot = makeBucket();
      const top = makeBucket();

      const srcGroups = (geo.groups && geo.groups.length > 0)
        ? geo.groups
        : [{ start: 0, count: pos.count, materialIndex: 0 }];

      const triMatIdx = new Int32Array(triCount);
      for (const grp of srcGroups) {
        const tStart = Math.floor(grp.start / 3);
        const tEnd = Math.min(triCount, Math.ceil((grp.start + grp.count) / 3));
        for (let t = tStart; t < tEnd; t++) triMatIdx[t] = grp.materialIndex || 0;
      }

      const pushVert = (b, vi) => {
        b.pos.push(pos.getX(vi), pos.getY(vi), pos.getZ(vi));
        if (norm) b.norm.push(norm.getX(vi), norm.getY(vi), norm.getZ(vi));
        if (uv) b.uv.push(uv.getX(vi), uv.getY(vi));
        if (col) b.col.push(col.getX(vi), col.getY(vi), col.getZ(vi));
      };

      // Group triangles by materialIndex so multi-material chairs preserve materials cleanly
      const byMatBot = new Map();
      const byMatTop = new Map();
      for (let t = 0; t < triCount; t++) {
        const i0 = t * 3;
        const cy = (pos.getY(i0) + pos.getY(i0 + 1) + pos.getY(i0 + 2)) / 3;
        const mIdx = triMatIdx[t];
        const map = cy < splitY ? byMatBot : byMatTop;
        if (!map.has(mIdx)) map.set(mIdx, []);
        map.get(mIdx).push(i0);
      }

      const finalize = (byMat, bucket) => {
        let cursor = 0;
        for (const [mIdx, triStarts] of byMat.entries()) {
          const start = cursor;
          for (const i0 of triStarts) {
            pushVert(bucket, i0);
            pushVert(bucket, i0 + 1);
            pushVert(bucket, i0 + 2);
            cursor += 3;
          }
          if (cursor > start) {
            bucket.groups.push({ start, count: cursor - start, materialIndex: mIdx });
          }
        }
        const out = new THREE.BufferGeometry();
        out.setAttribute('position', new THREE.Float32BufferAttribute(bucket.pos, 3));
        if (bucket.norm.length) out.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.norm, 3));
        else if (bucket.pos.length) out.computeVertexNormals();
        if (bucket.uv.length) out.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uv, 2));
        if (bucket.col.length) out.setAttribute('color', new THREE.Float32BufferAttribute(bucket.col, 3));
        if (Array.isArray(mesh.material)) {
          for (const g of bucket.groups) out.addGroup(g.start, g.count, g.materialIndex);
        }
        out.computeBoundingBox();
        out.computeBoundingSphere();
        return out;
      };

      const baseGeo = finalize(byMatBot, bot);
      const topGeo = finalize(byMatTop, top);
      geo.dispose();
      return {
        baseGeo,
        topGeo,
        baseTris: Math.floor(bot.pos.length / 9),
        topTris: Math.floor(top.pos.length / 9)
      };
    }

  _setupArticulatedChair(entry, uprightWrap) {
      const THREE = this.THREE;
      const normGroup = entry.group;
      normGroup.updateMatrixWorld(true);
      const invNorm = normGroup.matrixWorld.clone().invert();

      const meshList = [];
      normGroup.traverse((n) => {
        if (!n.isMesh) return;
        n.updateMatrixWorld(true);
        const rel = new THREE.Matrix4().multiplyMatrices(invNorm, n.matrixWorld);
        const box = new THREE.Box3();
        const pos = n.geometry?.attributes?.position;
        const v = new THREE.Vector3();
        if (pos) {
          for (let i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i).applyMatrix4(rel);
            box.expandByPoint(v);
          }
        }
        const sz = box.getSize(new THREE.Vector3());
        const ctr = box.getCenter(new THREE.Vector3());
        meshList.push({
          mesh: n,
          name: n.name || 'unnamed',
          rel,
          box,
          minY: +box.min.y.toFixed(3),
          maxY: +box.max.y.toFixed(3),
          centerY: +ctr.y.toFixed(3),
          size: [+sz.x.toFixed(3), +sz.y.toFixed(3), +sz.z.toFixed(3)],
          tris: n.geometry.index ? Math.floor(n.geometry.index.count / 3) : Math.floor((pos?.count || 0) / 3)
        });
      });

      const baseGroup = new THREE.Group();
      baseGroup.name = 'ChairBaseGroup';
      const topGroup = new THREE.Group();
      topGroup.name = 'ChairTopSwivelGroup';

      const baseItems = [];
      const topItems = [];
      if (meshList.length >= 2) {
        for (const info of meshList) {
          const isBaseName = /wheel|caster|base|star|leg|foot|stand|piston|cyl/i.test(info.name);
          if ((info.maxY < 0.39 && info.centerY < 0.27) || (isBaseName && info.maxY < 0.48)) {
            baseItems.push(info);
          } else {
            topItems.push(info);
          }
        }
      }

      let mode = 'multi-mesh';
      let splitY = 0.30;
      let baseTris = 0;
      let topTris = 0;

      if (baseItems.length > 0 && topItems.length > 0) {
        for (const info of baseItems) {
          const gClone = info.mesh.geometry.clone();
          gClone.applyMatrix4(info.rel);
          const m = new THREE.Mesh(gClone, info.mesh.material);
          m.name = info.name + '_base';
          m.castShadow = true;
          m.receiveShadow = true;
          m.userData._origPropMat = info.mesh.material;
          m.userData.glbPropId = 'officechair';
          m.userData.chairPart = 'base';
          baseGroup.add(m);
          baseTris += info.tris;
          this._disposables.push(gClone);
        }
        for (const info of topItems) {
          const gClone = info.mesh.geometry.clone();
          gClone.applyMatrix4(info.rel);
          const m = new THREE.Mesh(gClone, info.mesh.material);
          m.name = info.name + '_top';
          m.castShadow = true;
          m.receiveShadow = true;
          m.userData._origPropMat = info.mesh.material;
          m.userData.glbPropId = 'officechair';
          m.userData.chairPart = 'top';
          topGroup.add(m);
          topTris += info.tris;
          this._disposables.push(gClone);
        }
      } else {
        // Automatic Y-waist scan to find the gas-cylinder neck between wheel star and seat pan
        mode = 'y-waist-split';
        const sliceMaxR = new Float32Array(20);
        const v = new THREE.Vector3();
        for (const info of meshList) {
          const pos = info.mesh.geometry?.attributes?.position;
          if (!pos) continue;
          for (let i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i).applyMatrix4(info.rel);
            if (v.y >= 0.12 && v.y <= 0.44) {
              const bin = Math.min(19, Math.max(0, Math.floor(((v.y - 0.12) / 0.32) * 20)));
              const r = Math.hypot(v.x, v.z);
              if (r > sliceMaxR[bin]) sliceMaxR[bin] = r;
            }
          }
        }
        let bestBin = 11;
        let bestR = Infinity;
        for (let b = 3; b < 17; b++) {
          if (sliceMaxR[b] > 0.005 && sliceMaxR[b] < bestR) {
            bestR = sliceMaxR[b];
            bestBin = b;
          }
        }
        splitY = Number((0.12 + ((bestBin + 0.5) / 20) * 0.32).toFixed(3));

        for (const info of meshList) {
          const split = this._splitGeometryByY(info.mesh, splitY, info.rel);
          if (!split) continue;
          if (split.baseTris > 0) {
            const bm = new THREE.Mesh(split.baseGeo, info.mesh.material);
            bm.name = info.name + '_base';
            bm.castShadow = true;
            bm.receiveShadow = true;
            bm.userData._origPropMat = info.mesh.material;
            bm.userData.glbPropId = 'officechair';
            bm.userData.chairPart = 'base';
            baseGroup.add(bm);
            baseTris += split.baseTris;
            this._disposables.push(split.baseGeo);
          }
          if (split.topTris > 0) {
            const tm = new THREE.Mesh(split.topGeo, info.mesh.material);
            tm.name = info.name + '_top';
            tm.castShadow = true;
            tm.receiveShadow = true;
            tm.userData._origPropMat = info.mesh.material;
            tm.userData.glbPropId = 'officechair';
            tm.userData.chairPart = 'top';
            topGroup.add(tm);
            topTris += split.topTris;
            this._disposables.push(split.topGeo);
          }
        }
      }

      // Telescoping chrome pneumatic lift column so raising the seat reveals a sleek steel shaft
      const pistonMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, metalness: 0.92, roughness: 0.16 });
      const pistonGeo = new THREE.CylinderGeometry(0.022, 0.024, 0.28, 16);
      this._disposables.push(pistonMat, pistonGeo);
      const pistonMesh = new THREE.Mesh(pistonGeo, pistonMat);
      pistonMesh.position.set(0, 0.22, 0);
      pistonMesh.castShadow = true;
      pistonMesh.userData.glbPropId = 'officechair';
      pistonMesh.userData.chairPart = 'base';
      baseGroup.add(pistonMesh);

      if (uprightWrap && uprightWrap.parent === normGroup) {
        normGroup.remove(uprightWrap);
      }
      normGroup.add(baseGroup, topGroup);

      entry.model = normGroup;
      entry.chairRig = {
        baseGroup,
        topGroup,
        pistonMesh,
        swivelDeg: 0,
        lift: 0,
        minLift: -0.09,
        maxLift: 0.22,
        recon: {
          mode,
          splitY,
          submeshCount: meshList.length,
          baseTris,
          topTris,
          submeshes: meshList.map(({ mesh, rel, box, ...rest }) => rest)
        }
      };
    }

  setChairPose(entry, patch = {}) {
      if (!entry?.chairRig) return null;
      const rig = entry.chairRig;
      if (patch.swivelDeg !== undefined) {
        rig.swivelDeg = ((Number(patch.swivelDeg) + 180) % 360 + 360) % 360 - 180;
      }
      if (patch.lift !== undefined) {
        rig.lift = Math.max(rig.minLift, Math.min(rig.maxLift, Number(patch.lift)));
      }
      rig.topGroup.rotation.y = (rig.swivelDeg * Math.PI) / 180;
      rig.topGroup.position.y = rig.lift;
      if (rig.pistonMesh) {
        const h = Math.max(0.12, 0.28 + rig.lift);
        rig.pistonMesh.scale.y = h / 0.28;
        rig.pistonMesh.position.y = 0.08 + h * 0.5;
      }
      entry.group.updateMatrixWorld(true);
      this._syncJsonBox(entry);
      return { swivelDeg: rig.swivelDeg, lift: rig.lift };
    }
}

globalThis.GlbPropInspector = GlbPropInspector;
if (typeof window !== 'undefined') window.GlbPropInspector = GlbPropInspector;
if (typeof module !== 'undefined' && module.exports) module.exports = GlbPropInspector;