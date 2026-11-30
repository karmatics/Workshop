// ============================================================================
// Microphone3D - Interactive Studio Chrome Microphone + Web Speech Dictation
// Loads Workshop/microphone.glb (with sleek procedural fallback) & routes voice
// ============================================================================
class Microphone3D {
  constructor(app, workshopApp) {
    this.app = app;
    this.workshop = workshopApp;
    this.THREE = app?.THREE || globalThis.THREE;

    this.group = new this.THREE.Group();
    this.group.name = 'WorkshopMicrophone3D';
    this.inspectionReport = null;

    this._chromeEnvRT = null;
    this._chromeEnvMap = null;
    this._ledMat = null;
    this._disposables = [];

    this.listening = false;
    this._recognition = null;
    this._dialog = null;
    this._transcriptEl = null;
    this._statusEl = null;
    this._listenBtn = null;
    this._pulsePhase = 0;
  }

  _getChromeEnvMap() {
    if (this._chromeEnvMap) return this._chromeEnvMap;
    const renderer = this.app?.renderer;
    const THREE = this.THREE;
    if (!renderer || !THREE) return null;

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#334155');
    grad.addColorStop(0.45, '#0f172a');
    grad.addColorStop(0.55, '#090d14');
    grad.addColorStop(1.0, '#1e293b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(45, 24, 150, 34);
    ctx.fillRect(310, 36, 140, 24);
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(190, 175, 160, 18);

    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    if ('SRGBColorSpace' in THREE) tex.colorSpace = THREE.SRGBColorSpace;
    this._chromeEnvRT = pmrem.fromEquirectangular(tex);
    this._chromeEnvMap = this._chromeEnvRT.texture;
    tex.dispose();
    pmrem.dispose();
    return this._chromeEnvMap;
  }

  _getLoader() {
    if (this.app?.loaders?.gltf) return this.app.loaders.gltf;
    if (this.app?.modules?.GLTFLoader) return new this.app.modules.GLTFLoader();
    if (globalThis.GLTFLoader) return new globalThis.GLTFLoader();
    return null;
  }

  async _tryLoadMicGlb() {
      const loader = this._getLoader();
      if (!loader) return null;
      await this._ensureDraco(loader);

      const resolve = (p) => (this.workshop?._resolveCrossAppUrl ? this.workshop._resolveCrossAppUrl(p) : p);
      const urls = Array.from(new Set([
        resolve('microphone.glb'),
        '/microphone.glb',
        '../microphone.glb',
        resolve('Microphone.glb'),
        resolve('shure.glb'),
        resolve('Shure.glb'),
        resolve('Workshop/microphone.glb'),
        resolve('Workshop/Microphone.glb'),
        './microphone.glb',
        'microphone.glb'
      ].filter(Boolean)));

      for (const url of urls) {
        try {
          const res = await fetch(url);
          if (!res.ok) continue;
          const buf = await res.arrayBuffer();
          if (buf.byteLength < 12) continue;
          const hdr = new Uint8Array(buf, 0, 4);
          const isGlb = hdr[0] === 0x67 && hdr[1] === 0x6c && hdr[2] === 0x54 && hdr[3] === 0x46;
          const isJson = hdr[0] === 0x7b;
          if (!isGlb && !isJson) continue;

          const gltf = await new Promise((resolveParse, rejectParse) => {
            loader.parse(buf, url.slice(0, url.lastIndexOf('/') + 1), resolveParse, rejectParse);
          });
          if (gltf?.scene) {
            console.log('[Microphone3D] Loaded microphone GLB from:', url);
            return { gltf, url };
          }
        } catch (e) {
          console.warn('[Microphone3D] Failed to parse candidate', url, e?.message || e);
        }
      }
      return null;
    }

  async mount(parentGroup, options = {}) {
      const THREE = this.THREE;
      while (this.group.children.length > 0) {
        this.group.remove(this.group.children[0]);
      }
      this._transcriptHistory = this._transcriptHistory || [];

      const envMap = this._getChromeEnvMap();
      const chromeMat = new THREE.MeshPhysicalMaterial({
        color: 0xf1f5f9,
        metalness: 0.96,
        roughness: 0.08,
        clearcoat: 0.8,
        envMap,
        envMapIntensity: 1.75
      });
      const darkMat = new THREE.MeshStandardMaterial({
        color: 0x161920,
        metalness: 0.25,
        roughness: 0.72,
        envMap,
        envMapIntensity: 0.8
      });
      this._ledMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.2,
        roughness: 0.2
      });
      this._disposables.push(chromeMat, darkMat, this._ledMat);

      const hit = await this._tryLoadMicGlb();
      const targetHeight = options.targetHeight || 0.28;

      if (hit?.gltf?.scene) {
        const model = hit.gltf.scene;
        model.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(model);
        const rawSize = rawBox.getSize(new THREE.Vector3());
        const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);
        const autoScale = targetHeight / maxDim;

        model.scale.setScalar(autoScale);
        model.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(model);
        const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
        model.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);

        const materialsMeta = [];
        model.traverse((node) => {
          if (!node.isMesh) return;
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          mats.forEach((orig) => {
            if (!orig) return;
            const lum = orig.color ? (0.299 * orig.color.r + 0.587 * orig.color.g + 0.114 * orig.color.b) : 1.0;
            const hasTex = Boolean(orig.map || orig.normalMap || orig.roughnessMap || orig.metalnessMap);
            materialsMeta.push({
              mesh: node.name || 'unnamed',
              material: orig.name || 'default',
              color: orig.color ? '#' + orig.color.getHexString() : '#ffffff',
              luminance: Number(lum.toFixed(3)),
              hasMap: hasTex
            });
            if ('envMap' in orig) {
              orig.envMap = envMap;
              orig.envMapIntensity = Math.max(orig.envMapIntensity || 1.0, 1.35);
              orig.needsUpdate = true;
            }
          });
          node.castShadow = true;
          node.receiveShadow = true;
        });

        this.inspectionReport = {
          url: hit.url,
          rawSize: [Number(rawSize.x.toFixed(4)), Number(rawSize.y.toFixed(4)), Number(rawSize.z.toFixed(4))],
          autoScale: Number(autoScale.toFixed(5)),
          materials: materialsMeta
        };
        this.group.add(model);
      } else {
        const baseGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.018, 24);
        const stemGeo = new THREE.CylinderGeometry(0.010, 0.012, 0.13, 14);
        const forkGeo = new THREE.TorusGeometry(0.045, 0.007, 10, 24, Math.PI);
        const capsuleGeo = new THREE.SphereGeometry(0.036, 20, 16);
        const grillGeo = new THREE.CylinderGeometry(0.035, 0.032, 0.048, 20);
        this._disposables.push(baseGeo, stemGeo, forkGeo, capsuleGeo, grillGeo);

        const base = new THREE.Mesh(baseGeo, darkMat);
        base.position.y = 0.009;
        const stem = new THREE.Mesh(stemGeo, chromeMat);
        stem.position.y = 0.083;
        const fork = new THREE.Mesh(forkGeo, chromeMat);
        fork.position.y = 0.185;
        fork.rotation.z = Math.PI;
        const grill = new THREE.Mesh(grillGeo, darkMat);
        grill.position.y = 0.195;
        const capTop = new THREE.Mesh(capsuleGeo, chromeMat);
        capTop.position.y = 0.22;
        capTop.scale.set(1, 0.95, 1);

        this.group.add(base, stem, fork, grill, capTop);
        this.inspectionReport = {
          url: 'procedural-fallback (microphone.glb not found)',
          rawSize: [0.13, 0.255, 0.13],
          autoScale: 1,
          materials: [{ mesh: 'procedural', material: 'studioChrome', color: '#f1f5f9', luminance: 0.95 }]
        };
      }

      const ledRingGeo = new THREE.TorusGeometry(0.058, 0.0045, 8, 32);
      ledRingGeo.rotateX(Math.PI / 2);
      this._disposables.push(ledRingGeo);
      const ledRing = new THREE.Mesh(ledRingGeo, this._ledMat);
      ledRing.position.y = 0.012;
      this.group.add(ledRing);

      if (Array.isArray(options.position)) {
        this.group.position.set(options.position[0], options.position[1], options.position[2]);
      }
      if (typeof options.rotY === 'number') {
        this.group.rotation.y = options.rotY;
      }

      this.group.traverse((n) => {
        if (n.isMesh) {
          n.castShadow = true;
          n.receiveShadow = true;
          n.userData.microphoneInstance = this;
          n.userData.glbPropId = 'microphone';
        }
      });

      if (parentGroup) {
        parentGroup.add(this.group);
      }
      return this.group;
    }
  _handleVoiceCommand(rawText) {
      const clean = String(rawText || '').trim();
      if (!clean) return;
      this._transcriptHistory = this._transcriptHistory || [];
      this._transcriptHistory.push(clean);
      if (this._transcriptHistory.length > 50) this._transcriptHistory.shift();

      if (!this.workshop) return;
      const t = clean.toLowerCase();
      const ws = this.workshop;
      const gears = ws._gearsExhibit;

      if (t.includes('stop gear') || t.includes('pause gear')) {
        gears?.setMotorEnabled?.(false);
      } else if (t.includes('spin gear') || t.includes('run gear') || t.includes('start gear')) {
        gears?.setMotorEnabled?.(true);
      } else if (t.includes('reverse gear')) {
        gears?.setReverseDirection?.(!(gears.gearsInstance?.reverseDirection));
      } else if (t.includes('crimson')) {
        gears?.gearsInstance?.setMaterialPreset?.('crimson_steel');
        ws._syncGearsUiFromInstance?.();
      } else if (t.includes('iso') || t.includes('superimposed')) {
        gears?.gearsInstance?.setRenderMode?.('isomesh');
        ws._syncGearsUiFromInstance?.();
      } else if (t.includes('machined')) {
        gears?.gearsInstance?.setRenderMode?.('machined');
        ws._syncGearsUiFromInstance?.();
      } else if (t.includes('zoom gear') || t.includes('focus gear')) {
        gears?.zoomToMeshingTeeth?.();
      } else if (t.includes('zoom guitar') || t.includes('focus guitar')) {
        const gEntry = ws._glbInspector?.entries?.get('guitar');
        if (gEntry?.group) ws.flyToObject(gEntry.group);
      } else if (t.includes('zoom chair') || t.includes('focus chair')) {
        const cEntry = ws._glbInspector?.entries?.get('officechair');
        if (cEntry?.group) ws.flyToObject(cEntry.group);
      } else if (t.includes('robot')) {
        ws.setHumanFigure?.('highpolyBot');
      } else if (t.includes('stop dance')) {
        ws.toggleHumanDance?.(false);
      } else if (t.includes('dance')) {
        ws.toggleHumanDance?.(true);
      } else if (t.includes('fire') || t.includes('signal')) {
        ws._embeddedMachine?.triggerHighlightSequence?.();
      } else if (t.includes('reward')) {
        ws._embeddedMachine?.rewardPunish?.(true);
      } else if (t.includes('punish')) {
        ws._embeddedMachine?.rewardPunish?.(false);
      } else if (t.includes('tesla')) {
        ws.workshopScene?.triggerTeslaBurst?.(4.8);
      } else if (t.includes('lights up') || t.includes('bright')) {
        ws.applyControlValue?.('lights', 'lightLevel', 1.15);
      } else if (t.includes('lights dim') || t.includes('dark')) {
        ws.applyControlValue?.('lights', 'lightLevel', 0.25);
      } else if (t.includes('midi') || t.includes('controller')) {
        if (!ws._djController) ws.spawnDjController?.();
      } else if (t.includes('wireframe')) {
        ws.workshopScene?.setRenderMode?.('wireframe-dark');
      } else if (t.includes('shaded')) {
        ws.workshopScene?.setRenderMode?.('shaded-edges');
      }
    }
  toggleListening(forceState = null) {
    const next = forceState === null ? !this.listening : Boolean(forceState);
    if (!next) {
      this.listening = false;
      if (this._recognition) {
        try { this._recognition.stop(); } catch (e) {}
      }
      this._syncDialogUi('Mic standby.');
      return false;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      this.listening = false;
      this._syncDialogUi('Web Speech API unavailable here — type a command below.');
      return false;
    }

    if (!this._recognition) {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      rec.onresult = (event) => {
        let finalStr = '';
        let interimStr = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const txt = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalStr += txt + ' ';
            this._handleVoiceCommand(txt);
          } else {
            interimStr += txt;
          }
        }
        if (this._transcriptEl) {
          if (finalStr) {
            this._transcriptEl.value = (this._transcriptEl.value + (this._transcriptEl.value ? '\n' : '') + finalStr.trim()).trim();
          }
          if (this._statusEl) {
            this._statusEl.textContent = interimStr ? `Hearing: "${interimStr}"` : 'Listening...';
          }
        }
      };
      rec.onerror = (e) => {
        this._syncDialogUi('Speech note: ' + (e.error || 'stopped'));
        this.listening = false;
      };
      rec.onend = () => {
        if (this.listening) {
          try { rec.start(); } catch (e) { this.listening = false; }
        }
        this._syncDialogUi(this.listening ? 'Listening...' : 'Mic standby.');
      };
      this._recognition = rec;
    }

    try {
      this.listening = true;
      this._recognition.start();
      this._syncDialogUi('Listening... try "spin gears", "tesla", "lights up"');
      return true;
    } catch (e) {
      this.listening = false;
      this._syncDialogUi('Mic start note: ' + e.message);
      return false;
    }
  }

  _syncDialogUi(msg = null) {
    if (this._listenBtn) {
      this._listenBtn.textContent = this.listening ? '⏹ Stop Listening' : '🎙️ Start Speech Mic';
      this._listenBtn.style.background = this.listening ? '#991b1b' : '#065f46';
    }
    if (msg && this._statusEl) {
      this._statusEl.textContent = msg;
    }
  }

  openDialog(env = null) {
      if (this._dialog?.element && document.body.contains(this._dialog.element)) {
        this._dialog.bringToFront();
        return this._dialog;
      }

      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:flex; flex-direction:column; gap:7px; color:#cbd5e1; font-size:11px; font-family:monospace;';

      const btnCss = 'padding:5px 8px; font-size:11px; font-family:monospace; color:#e2e8f0; border:1px solid #30363d; border-radius:4px; cursor:pointer;';

      const listenBtn = document.createElement('button');
      listenBtn.style.cssText = btnCss + 'background:#065f46; font-weight:bold;';
      listenBtn.onclick = () => this.toggleListening();
      this._listenBtn = listenBtn;

      const statusEl = document.createElement('div');
      statusEl.style.color = '#38bdf8';
      statusEl.textContent = 'Ready. Say "crimson", "iso mesh", "spin gears", "robot", "zoom guitar".';
      this._statusEl = statusEl;

      const transcriptEl = document.createElement('textarea');
      transcriptEl.rows = 6;
      transcriptEl.value = (this._transcriptHistory || []).join('\n');
      transcriptEl.placeholder = 'Live speech dictation or type voice notes/commands...';
      transcriptEl.style.cssText = 'width:100%; background:#060a10; color:#a5f3fc; border:1px solid #263042; border-radius:4px; padding:6px; font-size:10.5px; font-family:monospace; resize:vertical;';
      this._transcriptEl = transcriptEl;

      const cmdRow = document.createElement('div');
      cmdRow.style.cssText = 'display:flex; gap:4px;';
      const cmdInput = document.createElement('input');
      cmdInput.type = 'text';
      cmdInput.placeholder = 'Test command or note (e.g. crimson)...';
      cmdInput.style.cssText = 'flex:1; background:#0d1117; color:#e2e8f0; border:1px solid #30363d; border-radius:4px; padding:4px 6px; font-size:10.5px; font-family:monospace;';
      const runBtn = document.createElement('button');
      runBtn.textContent = 'Run';
      runBtn.style.cssText = btnCss + 'background:#1e3a5f;';
      const execCmd = () => {
        const txt = cmdInput.value.trim();
        if (!txt) return;
        transcriptEl.value = (transcriptEl.value + (transcriptEl.value ? '\n' : '') + txt).trim();
        this._handleVoiceCommand(txt);
        cmdInput.value = '';
        statusEl.textContent = `Executed: "${txt}"`;
      };
      runBtn.onclick = execCmd;
      cmdInput.onkeydown = (e) => { if (e.key === 'Enter') execCmd(); };
      cmdRow.append(cmdInput, runBtn);

      const llmBtn = document.createElement('button');
      llmBtn.textContent = '📋 Copy Dictation + Scene JSON (LLM)';
      llmBtn.style.cssText = btnCss + 'background:#312e81; border-color:#818cf8; color:#e0e7ff; font-weight:bold;';
      llmBtn.onclick = async () => {
        const ok = await this.workshop?.copyLlmBundleToClipboard?.(this.getTranscript());
        statusEl.textContent = ok
          ? '✓ Copied Dictation + Full Workshop Scene JSON to clipboard!'
          : 'Generated LLM JSON bundle (check console if clipboard blocked).';
      };

      wrap.append(listenBtn, statusEl, transcriptEl, cmdRow, llmBtn);
      this._syncDialogUi();

      this._dialog = UITools.makeDialog({
        env: env || this.workshop?.env,
        title: '🎙️ Studio Microphone & Speech',
        contentElement: wrap,
        size: [325, 330],
        position: [310, 40],
        transparent: true,
        onClose: () => {
          this._dialog = null;
          this._listenBtn = null;
          this._statusEl = null;
          this._transcriptEl = null;
        }
      });
      return this._dialog;
    }
  update(dtSec = 0.016) {
    if (!this._ledMat) return;
    if (this.listening) {
      this._pulsePhase += dtSec * 6.0;
      this._ledMat.color.setHex(0x34d399);
      this._ledMat.emissive.setHex(0x10b981);
      this._ledMat.emissiveIntensity = 1.4 + 0.8 * Math.sin(this._pulsePhase);
    } else {
      this._ledMat.color.setHex(0x38bdf8);
      this._ledMat.emissive.setHex(0x0ea5e9);
      this._ledMat.emissiveIntensity = 0.75;
    }
  }

  destroy() {
    this.toggleListening(false);
    if (this._dialog && typeof this._dialog.close === 'function') {
      try { this._dialog.close(); } catch (e) {}
      this._dialog = null;
    }
    if (this.group?.parent) this.group.parent.remove(this.group);
    this.group.traverse((c) => {
      if (c.geometry) try { c.geometry.dispose(); } catch (e) {}
    });
    for (const d of this._disposables) {
      try { d.dispose(); } catch (e) {}
    }
    this._disposables = [];
    if (this._chromeEnvRT) {
      try { this._chromeEnvRT.dispose(); } catch (e) {}
      this._chromeEnvRT = null;
    }
    this._chromeEnvMap = null;
    this._ledMat = null;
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
  getTranscript() {
      if (this._transcriptEl && this._transcriptEl.value) {
        return this._transcriptEl.value.trim();
      }
      return (this._transcriptHistory || []).join('\n').trim();
    }
}

globalThis.Microphone3D = Microphone3D;
if (typeof window !== 'undefined') window.Microphone3D = Microphone3D;
if (typeof module !== 'undefined' && module.exports) module.exports = Microphone3D;