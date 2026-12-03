class Workshop {
  getThemeColors() {
    const THREE = this.app.THREE;
    return [
      new THREE.Color(0xff0000),
      new THREE.Color(0x00ff00),
      new THREE.Color(0x0044ff),
      new THREE.Color(0xffff00),
      new THREE.Color(0x8800ff)
    ];
  }

  constructor() {
    this.app = null;
    this.meshes = [];
    this.grid = null;
    this.thickLine = null;
    this.workshopScene = null;
    this.raycastingEnabled = false;
    this._userHoverEnabled = false;
    this.intersected = null;
    this.loadedModel = null;
    this.isShiftDown = false;
    this.paintedObjectsThisStroke = new Set();
    this._accuDrawSlice = null;
    this._cadToolsLoaded = false;
    this._activeCadTool = 'orbit';
    this._accuDrawUiVisible = false;
    this._embeddedMachine = null;
    this._storageKey = 'luno_workshop_settings_v1';
    this._workshopSettings = this._loadSavedSettings();
    this._midiBridge = null;
    this._raycaster = null;
    this._sidebarUI = null;
  }

  _ensureMidiBridge() {
    if (!this._midiBridge && typeof globalThis.WorkshopMidiBridge !== 'undefined') {
      this._midiBridge = new globalThis.WorkshopMidiBridge(this);
    }
    return this._midiBridge;
  }

  _ensureRaycaster() {
    if (!this._raycaster && typeof globalThis.WorkshopRaycaster !== 'undefined') {
      this._raycaster = new globalThis.WorkshopRaycaster(this);
    }
    return this._raycaster;
  }

  _ensureSidebarUI() {
    if (!this._sidebarUI && typeof globalThis.WorkshopSidebarUI !== 'undefined') {
      this._sidebarUI = new globalThis.WorkshopSidebarUI(this);
    }
    return this._sidebarUI;
  }

  _buildPrimitives() {
        const THREE = this.app.THREE;
        if (typeof CyberpunkWorkshop !== 'undefined') {
          this.workshopScene = new CyberpunkWorkshop();
          const st = this._workshopSettings || {};
          const built = this.workshopScene.build(this.app, this.app.scene, {
            includeChristmasTree: st.christmasTreeEnabled !== false,
            includeFireplace: st.fireplaceEnabled !== false,
            includeCoffeeMaker: st.coffeeMakerEnabled !== false
          });
          this.meshes.push(...built.meshes);
          this._ensureRaycaster()?.snapshotDefaultRoomTransforms();
          this.workshopScene.buildStudioTeacups?.(this.env, (p) => this._resolveCrossAppUrl(p))
            .then(() => {
              this._ensureRaycaster()?.snapshotDefaultRoomTransforms();
              this._propStudio?.registerBuiltInAdapters?.();
            })
            .catch(() => {});
        } else {
          const result = Simple3dShapes.buildPrimitives(this.app, this.app.scene);
          this.meshes.push(...result.meshes);
        }

        const grid = new THREE.GridHelper(12, 24, 0x00f2fe, 0x21262d);
        grid.position.y = -0.015;
        grid.visible = false;
        this.app.scene.add(grid);
        this.grid = grid;
      }
  _assignColorsRandomly() {
    const colors = this.getThemeColors();
    const shuffled = [...colors].sort(() => Math.random() - 0.5);

    this.meshes.forEach((m, i) => {
      if (m.userData.locked !== true && m.userData.preserveMaterial !== true && m.material && m.material.color) {
        m.material.color.copy(shuffled[i % shuffled.length]);
      }
    });

    if (this.thickLine && this.thickLine.userData.locked !== true) {
      const randomColor = colors[Math.floor(Math.random() * colors.length)];
      this.thickLine.material.color.copy(randomColor);
    }
  }

  _buildThickLine() {
    const { Line2, LineGeometry, LineMaterial } = this.app.modules;
    if (!Line2 || !LineGeometry || !LineMaterial) {
      console.warn('Thick lines modules not loaded. Cannot build thick line.');
      return;
    }

    const points = [];
    const radius = 0.8;
    const y = 0.56;
    const segments = 64;

    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      points.push(radius * Math.cos(theta), y, radius * Math.sin(theta));
    }

    const geometry = new LineGeometry();
    geometry.setPositions(points);

    const material = new LineMaterial({
      color: 0xffaa00,
      linewidth: 5
    });

    const line = new Line2(geometry, material);
    line.computeLineDistances();
    line.scale.set(1, 1, 1);
    line.userData.locked = false;
    this.app.scene.add(line);
    this.thickLine = line;

    const { clientWidth, clientHeight } = this.app.renderer.domElement;
    material.resolution.set(clientWidth, clientHeight);

    const chk = document.getElementById('thickLineToggle');
    this.thickLine.visible = chk ? chk.checked : false;

    this._assignColorsRandomly();
  }

  async _loadGLB(file, feedbackElement) {
    if (!file) return null;
    const gi = await this._ensureGlbInspector();
    if (gi) {
      const entry = await gi.loadDroppedFile(file);
      if (entry && entry.group) {
        this._selectedRoomObj = entry.group;
        this.autoSummonMidiForTarget('object', this._djSocketKey || 'desk_right_wing');
        this._updateObjectAxisGizmo();
        this._showContextBar({
          title: `📦 ${entry.label}`,
          onZoom: () => this.flyToObject(entry.group),
          onCenter: () => {
            const ctr = new this.app.THREE.Box3().setFromObject(entry.group).getCenter(new this.app.THREE.Vector3());
            this._showPivotMarker(ctr);
            this.app.controls?.target.copy(ctr);
            this.app.controls?.update();
          },
          midiLabel: '🎛️ Move 3D',
          onMidi: () => this.autoSummonMidiForTarget('object', this._djSocketKey || 'desk_right_wing'),
          extras: [{ label: '📏 JSON / Specs', onClick: () => gi.openDialog(this.env) }]
        });
        if (feedbackElement) {
          feedbackElement.textContent = `Placed grouped "${file.name}" on desk (all parts move together)!`;
        }
        return entry;
      }
    }
    if (feedbackElement) feedbackElement.textContent = `Could not parse ${file.name}`;
    return null;
  }

  _clearSceneGeometry() {
    ModelLoader.clearSceneGeometry(this.app, this.meshes, this.loadedModel);
    this.loadedModel = null;
  }

  destroy() {
      this.destroyed = true;

      if (globalThis.WorkshopDocs?._instance?.isOpen) {
        try { globalThis.WorkshopDocs._instance.close(); } catch (e) {}
      }

      if (this._workshopAutoTrainTimer) {
        clearInterval(this._workshopAutoTrainTimer);
        this._workshopAutoTrainTimer = null;
      }
      if (this._ppTrainerDialog && typeof this._ppTrainerDialog.close === 'function') {
        try { this._ppTrainerDialog.close(); } catch (e) {}
        this._ppTrainerDialog = null;
      }

      if (this._transientOutlineFX) {
        try { this._transientOutlineFX.dispose(); } catch (e) {}
        this._transientOutlineFX = null;
      }
      if (typeof globalThis.SupportSurface3D !== 'undefined') {
        try {
          globalThis.SupportSurface3D.shared.clearByOwner('workshop');
          globalThis.SupportSurface3D.shared.hideHighlight();
        } catch (e) {}
      }

      this.unmountMicrophone();
      if (this._djDialog && typeof this._djDialog.close === 'function') {
        try { this._djDialog.close(); } catch (e) {}
        this._djDialog = null;
      }
      for (const elKey of ['_ctxBarEl', '_quickNavEl', '_accuMiniBarEl']) {
        if (this[elKey] && this[elKey].parentElement) {
          this[elKey].parentElement.removeChild(this[elKey]);
          this[elKey] = null;
        }
      }
      this._quickNavRefs = null;
      if (this._humanJointGizmo) {
        if (this._humanJointGizmo.parent) this._humanJointGizmo.parent.remove(this._humanJointGizmo);
        this._humanJointGizmo.traverse((c) => {
          if (c.geometry) c.geometry.dispose();
          if (c.material) c.material.dispose();
        });
        this._humanJointGizmo = null;
      }
      if (this._objectAxisGizmo) {
        if (this._objectAxisGizmo.parent) this._objectAxisGizmo.parent.remove(this._objectAxisGizmo);
        this._objectAxisGizmo.traverse((c) => {
          if (c.geometry) c.geometry.dispose();
          if (c.material) c.material.dispose();
        });
        this._objectAxisGizmo = null;
      }
      if (this._humans) {
        Object.values(this._humans).forEach((h) => { try { h?.destroy?.(); } catch (e) {} });
        this._humans = {};
        this._activeHuman = null;
      }
      if (this._monitorRT) {
        try { this._monitorRT.dispose(); } catch (e) {}
        this._monitorRT = null;
      }
      if (this._monitorLiveMat) {
        try { this._monitorLiveMat.dispose(); } catch (e) {}
        this._monitorLiveMat = null;
      }
      this._monitorMode = 'off';
      this._camFlyAnim = null;

      if (this._glbInspector) {
        try { this._glbInspector.destroy(); } catch (e) {}
        this._glbInspector = null;
      }
      if (this._targetIndicatorGroup) {
        if (this._targetIndicatorGroup.parent) this._targetIndicatorGroup.parent.remove(this._targetIndicatorGroup);
        this._targetIndicatorGroup.traverse((c) => {
          if (c.geometry) c.geometry.dispose();
          if (c.material) c.material.dispose();
        });
        this._targetIndicatorGroup = null;
      }
      if (this._workshopDrone) {
        if (this._workshopDrone.group?.parent) this._workshopDrone.group.parent.remove(this._workshopDrone.group);
        this._workshopDrone.group?.traverse((c) => {
          if (c.geometry) c.geometry.dispose();
          if (c.material) c.material.dispose();
        });
        this._workshopDrone = null;
      }
      this._viewWalkState = null;

      if (this._djController) {
        try { this._djController.destroyEmbedded(); } catch (e) {}
        this._djController = null;
      }
      if (this._djStand) {
        (this._djStand.userData._disposables || []).forEach((d) => { try { d.dispose(); } catch (e) {} });
        this._djStand = null;
      }
      if (this._djWrapper && this._djWrapper.parent) {
        this._djWrapper.parent.remove(this._djWrapper);
        this._djWrapper = null;
      }

      this._unmountNeuralMachine();
      if (this._midiAccess) {
        try {
          for (const inp of this._midiAccess.inputs.values()) inp.onmidimessage = null;
        } catch (e) {}
        this._midiAccess = null;
      }
      if (this._pluginBus) {
        try { this._pluginBus.destroy(); } catch (e) {}
        this._pluginBus = null;
      }
      if (this._propStudio) {
        try { this._propStudio.destroy(); } catch (e) {}
        this._propStudio = null;
      }
      if (this._llmBridge) {
        try { this._llmBridge.destroy(); } catch (e) {}
        this._llmBridge = null;
      }
      if (this._gearsExhibit) {
        try { this._gearsExhibit.destroy(); } catch (e) {}
        this._gearsExhibit = null;
      }

      if (this._accuDrawSlice) {
        try { this._accuDrawSlice.destroy(); } catch (e) {}
        this._accuDrawSlice = null;
      }
      this._cadToolsLoaded = false;
      this._activeCadTool = 'orbit';

      if (this.workshopScene && typeof this.workshopScene.dispose === 'function') {
        try { this.workshopScene.dispose(); } catch (e) {}
        this.workshopScene = null;
      }

      if (this._inlineControlsEl && this._inlineControlsEl.parentElement) {
        this._inlineControlsEl.parentElement.removeChild(this._inlineControlsEl);
        this._inlineControlsEl = null;
      }

      if (Array.isArray(this.cleanupFns)) {
        for (const cleanup of this.cleanupFns.splice(0)) {
          try { cleanup(); } catch (error) {}
        }
      }

      if (this.controlsDialog && typeof this.controlsDialog.close === 'function') {
        try { this.controlsDialog.close(); } catch (e) {}
        this.controlsDialog = null;
      }

      if (this.rootElement?.parentElement?._vibesAppResizeObserver) {
        try {
          this.rootElement.parentElement._vibesAppResizeObserver.disconnect();
          delete this.rootElement.parentElement._vibesAppResizeObserver;
        } catch (e) {}
      }

      if (this.app && typeof this.app.destroy === 'function') {
        try { this.app.destroy(); } catch (error) {}
      }

      if (this.rootElement && this.rootElement.parentElement) {
        this.rootElement.parentElement.removeChild(this.rootElement);
      }

      this.rootElement = null;
      this.app = null;
      this.meshes = [];
      this.grid = null;
      this.thickLine = null;
      this.intersected = null;
      this.loadedModel = null;
      this._midiBridge = null;
      this._raycaster = null;
      this._sidebarUI = null;

      if (window.basic3d === this) {
        window.basic3d = null;
      }
    }

  async run(env) {
      if (this.rootElement) {
        this.destroy();
      }

      const params = (typeof window !== 'undefined' && window.location?.search)
        ? new URLSearchParams(window.location.search)
        : null;

      const mergedEnv = Object.assign({}, env || {});
      if (params) {
        if (params.get('inline') === '1') mergedEnv.inlineUi = true;
        if (params.get('hideUi') === '1') mergedEnv.hideUi = true;
        if (params.get('accudraw') === '1') mergedEnv.autoAccuDraw = true;
        if (params.get('tools') === '1') mergedEnv.autoTools = true;
        if (params.get('tool')) mergedEnv.autoTool = params.get('tool');
        if (params.get('viewMode')) mergedEnv.viewMode = params.get('viewMode');
        if (params.get('keys') === '0') mergedEnv.keyboard = false;
        if (params.get('machine') === '1') this._workshopSettings.machineEnabled = true;
      }

      this.destroyed = false;
      this.cleanupFns = [];
      this.env = mergedEnv;

      if (!mergedEnv || !mergedEnv.container) {
        throw new Error("[Workshop] run() requires an environment object with a valid container.");
      }

      const parentElement = mergedEnv.container;

      parentElement.style.position = 'relative';
      parentElement.style.width = '100%';
      parentElement.style.height = '100%';
      parentElement.style.margin = '0';
      parentElement.style.padding = '0';
      parentElement.style.overflow = 'hidden';
      parentElement.style.background = '#11161f';

      const canvasId = 'basic3d-canvas-' + Math.random().toString(36).slice(2);
      const canvasContainer = makeElement('div', {
        id: canvasId,
        tabIndex: 0,
        style: {
          position: 'absolute',
          top: '0',
          left: '0',
          right: '0',
          bottom: '0',
          overflow: 'hidden',
          background: '#11161f',
          outline: 'none'
        }
      });
      parentElement.appendChild(canvasContainer);
      this.rootElement = canvasContainer;

      const dropOverlay = makeElement('div', {
        style: {
          position: 'absolute',
          inset: '0',
          display: 'none',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'rgba(10, 18, 30, 0.76)',
          border: '3px dashed #38bdf8',
          color: '#e0f2fe',
          fontFamily: 'monospace',
          fontSize: '15px',
          fontWeight: 'bold',
          zIndex: '60',
          pointerEvents: 'none'
        }
      }, 'Drop .glb / .gltf prop into Workshop');
      canvasContainer.appendChild(dropOverlay);

      let dragDepth = 0;
      const onDragEnter = (e) => {
        if (!e.dataTransfer?.types?.includes('Files')) return;
        e.preventDefault();
        dragDepth++;
        dropOverlay.style.display = 'flex';
      };
      const onDragOver = (e) => {
        if (!e.dataTransfer?.types?.includes('Files')) return;
        e.preventDefault();
        dropOverlay.style.display = 'flex';
      };
      const onDragLeave = () => {
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0) dropOverlay.style.display = 'none';
      };
      const onDrop = (e) => {
        dragDepth = 0;
        dropOverlay.style.display = 'none';
        const file = e.dataTransfer?.files?.[0];
        if (!file) return;
        const lower = (file.name || '').toLowerCase();
        if (lower.endsWith('.glb') || lower.endsWith('.gltf')) {
          e.preventDefault();
          e.stopPropagation();
          this._loadGLB(file, this._feedbackEl).catch((err) => {
            if (this._feedbackEl) this._feedbackEl.textContent = 'Drop error: ' + err.message;
          });
        }
      };
      canvasContainer.addEventListener('dragenter', onDragEnter);
      canvasContainer.addEventListener('dragover', onDragOver);
      canvasContainer.addEventListener('dragleave', onDragLeave);
      canvasContainer.addEventListener('drop', onDrop);
      this.cleanupFns.push(() => {
        canvasContainer.removeEventListener('dragenter', onDragEnter);
        canvasContainer.removeEventListener('dragover', onDragOver);
        canvasContainer.removeEventListener('dragleave', onDragLeave);
        canvasContainer.removeEventListener('drop', onDrop);
      });

      if (!parentElement._vibesAppResizeObserver && typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver((entries) => {
          for (const entry of entries) {
            if (typeof this.onResize === 'function') {
              this.onResize(entry.contentRect.width, entry.contentRect.height);
            }
          }
        });
        ro.observe(parentElement);
        parentElement._vibesAppResizeObserver = ro;
      }

      this.app = new ThreeJSLoader(canvasId, {
        cameraPos: { x: 2.15, y: 1.80, z: 0.85 },
        enableControls: true,
        useThickLines: true,
        useRaycaster: true,
        commonLoaders: true,
        environment: false,
        hdrPath: ''
      });

      await this.app.init(canvasContainer);

      const THREE = this.app.getTHREE ? this.app.getTHREE() : (this.app.THREE || window.THREE);
      this.pointer = new THREE.Vector2();

      if (this.app.renderer) {
        this.app.renderer.shadowMap.enabled = true;
        this.app.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      }
      if (this.app.controls) {
        this.app.controls.minDistance = 0.4;
        this.app.controls.maxDistance = 24;
      }

      const st = this._workshopSettings;
      this._djMidiListen = st.midiListen !== false;
      this._encoderSpeedScale = 0.72;

      this._buildPrimitives();
      this._setupUI();
      this._buildQuickNavHud();
      this._buildThickLine();
      this._setupRaycasting();
      this._installWorkshopOscillation();

      this._lastFrameMs = performance.now();
      const prevOnUpdate = this.app.onUpdateCallback;
      this.app.onUpdateCallback = () => {
        const nowMs = performance.now();
        const dtSec = Math.min(0.1, (nowMs - this._lastFrameMs) / 1000);
        this._lastFrameMs = nowMs;

        if (prevOnUpdate) prevOnUpdate();
        if (this.workshopScene && typeof this.workshopScene.update === 'function') {
          this.workshopScene.update(dtSec);
        }
        if (this._embeddedMachine) {
          this._embeddedMachine._updateAnimations();
        }
        if (this._propStudio) {
          this._propStudio.update(dtSec);
        }
        if (this._pluginBus && !this._embeddedMachine) {
          this._pluginBus.update(dtSec);
        }
        if (this._gearsExhibit) {
          this._gearsExhibit.step(dtSec);
        }
        if (this._microphone3D) {
          this._microphone3D.update(dtSec);
        }
        this._stepWalkAndDrone(dtSec);
        this._updateHumanJointGizmo();
        this._updateObjectAxisGizmo();
        this._updateMonitorLiveView();
        if (
          this.workshopScene &&
          typeof this.workshopScene.updateAutoCutaway === 'function' &&
          this._workshopSettings.autoCutaway !== false &&
          this.app?.camera
        ) {
          this.workshopScene.updateAutoCutaway(this.app.camera.position, this._workshopSettings.layers);
        }
      };

      if (this.workshopScene) {
        if (st.renderMode) this.workshopScene.setRenderMode(st.renderMode);
        if (st.layers) {
          Object.entries(st.layers).forEach(([k, v]) => this.workshopScene.setLayerVisibility(k, v));
        }
      }
      this.setStudioLightsEnabled(Boolean(st.studioLightsEnabled));
      this.setWorkshopLightLevel(st.lightLevel !== undefined ? st.lightLevel : 0.45);
      if (this.grid) {
        this.grid.visible = Boolean(st.showGrid);
      }
      if (this.app.camera && st.fov) {
        this.app.camera.fov = Number(st.fov);
        this.app.camera.updateProjectionMatrix();
      }
      if (typeof this._applyCameraPreset === 'function') {
        this._applyCameraPreset('inside-wide', { instant: true });
        if (this.workshopScene && st.layers) {
          Object.entries(st.layers).forEach(([k, v]) => this.workshopScene.setLayerVisibility(k, v));
        }
      } else if (this.app.controls) {
        this.app.controls.target.set(-0.45, 1.05, -0.55);
        this.app.controls.update();
      }

      if (st.gearsEnabled !== false) {
        this.toggleGearsExhibit(true, { focusCamera: false }).catch((err) => console.warn('[Workshop] Auto-mount gears note:', err.message));
      }

      if (st.midiAutoSummon !== false) {
        this.spawnDjController('gears_front', 'gears').then(() => {
          if (st.micAutoSpawn !== false && !this.destroyed) {
            return this.spawnMicrophone('next_to_midi');
          }
        }).catch(() => {});
      } else if (st.micAutoSpawn !== false) {
        this.spawnMicrophone('operator_desk').catch(() => {});
      }

      if (st.humanAutoSpawn !== false) {
        this.spawnHuman('floor', true).catch((err) => console.warn('[Workshop] Auto-spawn human note:', err.message));
      }

      this._ensureGlbInspector()
        .then((gi) => gi?.loadDefaultWorkshopProps?.())
        .then(() => { if (!this.destroyed) this._applySavedRoomEdits(); })
        .catch(() => {});

      if (st.machineEnabled) {
        this._mountNeuralMachine(null, { focusCamera: false }).catch((err) => console.warn('[Workshop] Auto-mount machine note:', err.message));
      }

      if (mergedEnv && typeof mergedEnv.requestKeystrokeControl === 'function') {
        mergedEnv.requestKeystrokeControl((active) => {
          this.isKeystrokeCaptureActive = active;
          this.raycastingEnabled = active && this._userHoverEnabled && (!this._cadToolsLoaded || this._activeCadTool === 'orbit');
          if (this._accuDrawSlice) {
            this._accuDrawSlice.setKeyboardEnabled(active);
          }
        });
      } else {
        this.isKeystrokeCaptureActive = true;
      }

      if (mergedEnv.autoAccuDraw || mergedEnv.autoTools || mergedEnv.autoTool) {
        if (typeof this._ensureAccuDrawLoaded === 'function') {
          await this._ensureAccuDrawLoaded();
        } else {
          this._accuDrawSlice = await this.app.loadAccuDraw({
            size: 0.18,
            center: [0, 0.02, 0],
            showUi: false,
            keyboard: mergedEnv.keyboard !== false,
            snapping: true,
            viewMode: mergedEnv.viewMode || 'smart-drag',
            wheelZoomMode: mergedEnv.inlineUi ? 'when-focused' : 'always',
            keyboardContainer: this.rootElement
          });
        }
        if (this._accuDrawSlice) {
          if (mergedEnv.autoTools) {
            await this._accuDrawSlice.loadTools({ initialTool: mergedEnv.autoTool || 'rectangle' });
            this._cadToolsLoaded = true;
          } else if (mergedEnv.autoTool) {
            if (typeof this._selectCadTool === 'function') await this._selectCadTool(mergedEnv.autoTool);
            else await this._accuDrawSlice.loadTool(mergedEnv.autoTool, true);
            this._cadToolsLoaded = true;
          }
        }
      }

      const msgHandler = async (event) => {
        const d = event.data;
        if (!d || typeof d !== 'object' || typeof d.type !== 'string') return;
        if (!d.type.startsWith('basic3d:')) return;

        if (d.type === 'basic3d:loadAccuDraw') {
          if (!this._accuDrawSlice) {
            if (typeof this._ensureAccuDrawLoaded === 'function') await this._ensureAccuDrawLoaded();
            else this._accuDrawSlice = await this.app.loadAccuDraw(d.options || {});
          }
        } else if (d.type === 'basic3d:loadTool') {
          if (!this._accuDrawSlice && typeof this._ensureAccuDrawLoaded === 'function') await this._ensureAccuDrawLoaded();
          if (this._accuDrawSlice) await this._accuDrawSlice.loadTool(d.tool || 'rectangle', true);
        } else if (d.type === 'basic3d:setPlane') {
          this._accuDrawSlice?.setPlane(d.plane || 'top');
        } else if (d.type === 'basic3d:setViewMode') {
          this._accuDrawSlice?.setViewMode(d.mode || 'smart-drag');
        } else if (d.type === 'basic3d:setKeyboard') {
          this._accuDrawSlice?.setKeyboardEnabled(d.enabled !== false);
        }
      };
      window.addEventListener('message', msgHandler);
      this.cleanupFns.push(() => window.removeEventListener('message', msgHandler));

      window.threeApp = this.app;
      window.basic3d = this;

      return this;
    }
  onResize(width, height) {
    if (this.app && typeof this.app.resize === 'function') {
      this.app.resize(width, height);
    }
  }

  static buildInto(THREE, parentObj, opts = {}) {
    if (typeof CyberpunkWorkshop === 'undefined' || !THREE || !parentObj) return null;
    const cw = new CyberpunkWorkshop();
    cw.build({ THREE }, parentObj);
    if (opts.includeLights === false && cw.lights.length > 0) {
      cw.lights.forEach((l) => {
        if (l && l.parent) l.parent.remove(l);
      });
      cw.lights = [];
    }
    if (opts.renderMode) cw.setRenderMode(opts.renderMode);
    if (cw.root) {
      cw.root.userData.workshopInstance = cw;
    }
    return cw.root;
  }

  buildIntoInstance(THREE, parentObj, opts = {}) {
    const root = Workshop.buildInto(THREE, parentObj, opts);
    this.workshopScene = root?.userData?.workshopInstance || null;
    if (this.workshopScene) {
      this.meshes = [...this.workshopScene.meshes];
    }
    return root;
  }

  _loadSavedSettings() {
        const params = (typeof window !== 'undefined' && window.location?.search)
          ? new URLSearchParams(window.location.search)
          : null;
        const minimalUrl = params?.get('minimal') === '1';

        const defaults = {
          renderMode: 'shaded-edges',
          gearsRenderMode: 'machined',
          gearsMaterialPreset: 'steel_bronze',
          midiAutoSummon: !minimalUrl,
          midiListen: true,
          micAutoSpawn: !minimalUrl,
          humanAutoSpawn: !minimalUrl,
          cameraPreset: 'inside-wide',
          fov: 50,
          studioLightsEnabled: false,
          lightLevel: 0.45,
          autoCutaway: true,
          oscillationEnabled: false,
          oscillationRadius: 0.10,
          oscillationSpeed: 0.32,
          layers: {
            ceiling: true,
            frontWall: true,
            backWall: true,
            leftWall: true,
            rightWall: true,
            skyline: true,
            glass: true,
            quirkyProps: true
          },
          showGrid: false,
          gearsEnabled: !minimalUrl,
          machineEnabled: false,
          consoleEnabled: true,
          machineScale: 0.42,
          christmasTreeEnabled: !minimalUrl,
          fireplaceEnabled: !minimalUrl,
          coffeeMakerEnabled: !minimalUrl
        };
        if (minimalUrl) return defaults;
        try {
          const raw = localStorage.getItem('luno_workshop_settings_v1');
          if (!raw) return defaults;
          const parsed = JSON.parse(raw);
          return {
            ...defaults,
            ...parsed,
            layers: { ...defaults.layers, ...(parsed.layers || {}) }
          };
        } catch (e) {
          return defaults;
        }
      }
  _saveSettings() {
    try {
      localStorage.setItem(this._storageKey, JSON.stringify(this._workshopSettings));
    } catch (e) {}
  }

  _resolveCrossAppUrl(relPath) {
    const clean = String(relPath || '').replace(/^\/+/, '');
    const resolveFromLoc = (loc) => {
      if (!loc) return null;
      const origin = loc.origin && loc.origin !== 'null' ? loc.origin : '';
      const pathname = loc.pathname || '';
      for (const appName of ['Workshop', 'PleasureAndPain', 'DjController', 'Gears', 'human']) {
        const idx = pathname.indexOf('/' + appName);
        if (idx !== -1 && (pathname.length === idx + appName.length + 1 || pathname[idx + appName.length + 1] === '/')) {
          const prefix = pathname.slice(0, idx);
          return origin ? `${origin}${prefix}/${clean}` : `${prefix}/${clean}`;
        }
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
      const directUrl = resolveFromLoc(window.location);
      if (directUrl) return directUrl;
    }
    return `/${clean}`;
  }

  async _loadPleasureAndPainModules() {
    const loadScript = (url) =>
      new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = url;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('Failed to load ' + url));
        document.head.appendChild(s);
      });

    if (typeof globalThis.Simple3dShapes === 'undefined') {
      await loadScript(this._resolveCrossAppUrl('PleasureAndPain/src/Simple3dShapes.js'));
    } else if (typeof globalThis.Simple3dShapes.createBulb !== 'function') {
      const res = await fetch(this._resolveCrossAppUrl('PleasureAndPain/src/Simple3dShapes.js'));
      if (!res.ok) throw new Error('HTTP ' + res.status + ' loading PleasureAndPain Simple3dShapes.js');
      const code = await res.text();
      const prevShapes = globalThis.Simple3dShapes;
      const factory = new Function('module', 'exports', code + '\nreturn Simple3dShapes;');
      const PpShapes = factory({}, {});
      globalThis.Simple3dShapes = prevShapes;
      if (PpShapes) {
        if (PpShapes.createBulb) prevShapes.createBulb = PpShapes.createBulb;
        if (PpShapes.createButton) prevShapes.createButton = PpShapes.createButton;
        if (PpShapes.alignGroup) prevShapes.alignGroup = PpShapes.alignGroup;
        if (PpShapes._getBulbGlowTexture) prevShapes._getBulbGlowTexture = PpShapes._getBulbGlowTexture;
      }
    }

    const scripts = [
      ['NeuronGrid', 'PleasureAndPain/src/NeuronGrid.js'],
      ['ExternalDeviceManager', 'PleasureAndPain/src/ExternalDeviceManager.js'],
      ['GridWalker', 'PleasureAndPain/src/GridWalker.js'],
      ['FeedbackWave', 'PleasureAndPain/src/FeedbackWave.js'],
      ['FluidReservoirs', 'PleasureAndPain/src/FluidReservoirs.js'],
      ['DroneCamMonitor', 'PleasureAndPain/src/DroneCamMonitor.js'],
      ['WorkshopFlyIn', 'PleasureAndPain/src/WorkshopFlyIn.js'],
      ['AutoTrainer', 'PleasureAndPain/src/AutoTrainer.js'],
      ['AnalogConsole3D', 'PleasureAndPain/src/AnalogConsole3D.js'],
      ['PropStudio', 'PleasureAndPain/src/PropStudio.js'],
      ['LLMBridge', 'PleasureAndPain/src/LLMBridge.js'],
      ['PleasureAndPain', 'PleasureAndPain/src/PleasureAndPain.js']
    ];
    for (const [globalName, rel] of scripts) {
      if (typeof globalThis[globalName] === 'undefined') {
        await loadScript(this._resolveCrossAppUrl(rel)).catch(() => {});
      }
    }
  }

  async _mountNeuralMachine(feedbackEl, opts = {}) {
    if (!this.workshopScene || !this.app) return;
    if (feedbackEl) feedbackEl.textContent = 'Loading Pleasure & Pain machine...';
    await this._loadPleasureAndPainModules();
    if (this.destroyed) return;

    const scale = Number(this._workshopSettings.machineScale) || 0.42;
    const includeConsole = this._workshopSettings.consoleEnabled !== false;
    const sock = this.workshopScene.getMountSockets().console_stand;
    const aimYaw = sock ? Math.atan2(sock.pos[0] - (-1.55), sock.pos[2] - 0.45) : 0.46;
    this.workshopScene.setIslandPropVisible(true);

    let firstMount = false;
    if (!this._embeddedMachine) {
      firstMount = true;
      this._embeddedMachine = new PleasureAndPain();
      this._embeddedMachine.mountInto(this.app, this.workshopScene.root, {
        pos: [0, 0, 0],
        scale,
        workshopScene: this.workshopScene,
        includeConsole,
        consoleParent: this.workshopScene.root,
        consolePos: sock?.pos,
        consoleRotY: aimYaw,
        enablePropStudio: !this._propStudio,
        installOscillation: false,
        canInteract: () => !this._cadToolsLoaded || this._activeCadTool === 'orbit',
        onGridRebuilt: (dims) => {
          const s = Number(this._workshopSettings.machineScale) || 0.42;
          const p = this.workshopScene.buildMachineCradle('floor-pedestal', s, dims);
          if (p) this._embeddedMachine.setMountTransform([p.x, p.y, p.z], p.scale);
        },
        onStatus: (msg) => {
          if (feedbackEl && msg) feedbackEl.textContent = msg;
        }
      });
    }

    const placement = this.workshopScene.buildMachineCradle(
      'floor-pedestal',
      scale,
      this._embeddedMachine._getFrameDims()
    );
    this._embeddedMachine.setMountTransform([placement.x, placement.y, placement.z], placement.scale);
    if (this._machineYawRad) {
      this.setMachineYaw(this._machineYawRad);
    }
    this._repositionMachineConsole();
    setTimeout(() => { if (!this.destroyed) this._repositionMachineConsole(); }, 150);
    this._embeddedMachine.setWorkshopRenderMode(this._workshopSettings.renderMode || 'shaded-edges');
    if (firstMount && opts.focusCamera !== false) {
      this.focusOnMachine(true);
    }
    if (feedbackEl) feedbackEl.textContent = `Neural Machine mounted${includeConsole ? ' + 3D Control Panel' : ''}.`;
  }

  _unmountNeuralMachine() {
    if (this._embeddedMachine) {
      this._embeddedMachine.unmountEmbedded();
      this._embeddedMachine = null;
    }
    if (this.workshopScene) {
      this.workshopScene.clearMachineCradle();
      this.workshopScene.setIslandPropVisible(true);
    }
    if (this.app?.controls) {
      this.app.controls.target.set(-0.35, 1.35, -0.95);
      this.app.controls.update();
    }
  }

  setWorkshopLightLevel(level = 0.45) {
    const clamped = Math.max(0.0, Math.min(2.0, Number(level)));
    if (this.workshopScene && typeof this.workshopScene.setLightLevel === 'function') {
      this.workshopScene.setLightLevel(clamped);
    }
    const studioOn = Boolean(this._workshopSettings.studioLightsEnabled);
    const studioFactor = studioOn
      ? (clamped <= 0.10 ? 0.0 : Math.min(0.45, clamped * 0.36))
      : (clamped <= 0.85 ? 0.0 : Math.min(0.24, ((clamped - 0.85) / 0.65) * 0.24));

    if (this.app && Array.isArray(this.app.studioLights)) {
      this.app.studioLights.forEach((l) => {
        if (l && l.isLight) {
          if (l.userData.baseIntensity === undefined) {
            l.userData.baseIntensity = l.intensity;
          }
          l.intensity = l.userData.baseIntensity * studioFactor;
        }
      });
    }
  }

  setStudioLightsEnabled(enabled = false) {
    this._workshopSettings.studioLightsEnabled = Boolean(enabled);
    this._saveSettings();
    this.setWorkshopLightLevel(this._workshopSettings.lightLevel !== undefined ? this._workshopSettings.lightLevel : 0.45);
  }

  _installWorkshopOscillation() {
          if (!this.app || !this.app.controls || !this.app.camera || !this.app.THREE) return;
          if (this._wsOscInstalled) return;
          this._wsOscInstalled = true;

          const THREE = this.app.THREE;
          const controls = this.app.controls;
          const camera = this.app.camera;
          const origUpdate = controls.update.bind(controls);

          this._wsOscCamDelta = new THREE.Vector3();
          this._wsOscTargetDelta = new THREE.Vector3();
          this._wsOscDelta = this._wsOscCamDelta;
          this._wsWobblePivot = null;
          this._wsOscPhase = 0;
          this._wsOscLastTime = 0;

          const clearStickyOnManualView = () => {
            controls._stickyWobblePivot = null;
          };
          controls.addEventListener('start', clearStickyOnManualView);

          const unwrap = () => {
            if (this._wsOscCamDelta.lengthSq() > 0) {
              camera.position.sub(this._wsOscCamDelta);
              this._wsOscCamDelta.set(0, 0, 0);
            }
            if (this._wsOscTargetDelta.lengthSq() > 0) {
              controls.target.sub(this._wsOscTargetDelta);
              this._wsOscTargetDelta.set(0, 0, 0);
            }
          };
          controls._unwrapWobble = unwrap;
          controls._scaleWobbleDelta = (s) => {
            this._wsOscCamDelta.multiplyScalar(s);
            this._wsOscTargetDelta.multiplyScalar(s);
          };

          const forward = new THREE.Vector3();
          const right = new THREE.Vector3();
          const up = new THREE.Vector3();
          const qYaw = new THREE.Quaternion();
          const qPitch = new THREE.Quaternion();
          const qWobble = new THREE.Quaternion();
          const newCam = new THREE.Vector3();
          const newTgt = new THREE.Vector3();

          const resolveActiveWobblePivot = () => {
            const manip =
              this._activeManipulator ||
              this.workshopScene?._workshopManipulator ||
              this._activeHuman?.gizmo?.jointManipulator ||
              null;

            if (manip && manip.group?.visible) {
              controls._stickyWobblePivot = null;
              const isMoving = manip.isDragging?.() && manip.mode === 'planeFlip' && manip.planeFlipper?._drag?.subMode === 'move';
              const pt = isMoving ? manip.planeFlipper._liveWorld : manip._anchorWorld;
              return { point: pt, lockInstant: Boolean(manip.isDragging?.() || manip.isPlacing?.()) };
            }
            if (controls._stickyWobblePivot) {
              return { point: controls._stickyWobblePivot, lockInstant: false };
            }
            return { point: controls.target, lockInstant: false };
          };

          controls.update = () => {
            unwrap();

            const res = origUpdate();

            const now = performance.now();
            const dtSec = this._wsOscLastTime ? Math.min(0.1, (now - this._wsOscLastTime) / 1000) : 0.016;
            this._wsOscLastTime = now;

            const st = this._workshopSettings;
            const amp = Number(st.oscillationRadius ?? 0.10);
            const spd = Number(st.oscillationSpeed ?? 0.32);

            if (st.oscillationEnabled && amp > 0.001) {
              this._wsOscPhase += dtSec * spd * Math.PI * 2 * 0.35;

              const { point: desiredPivot, lockInstant } = resolveActiveWobblePivot();
              if (!this._wsWobblePivot) {
                this._wsWobblePivot = desiredPivot.clone();
              } else if (lockInstant) {
                this._wsWobblePivot.copy(desiredPivot);
              } else {
                this._wsWobblePivot.lerp(desiredPivot, Math.min(1, dtSec * 8.0));
              }

              forward.copy(controls.target).sub(camera.position);
              const dist = forward.length();
              if (dist > 0.05) {
                forward.divideScalar(dist);
                right.crossVectors(forward, camera.up);
                if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
                else right.normalize();
                up.crossVectors(right, forward).normalize();

                const yawRad = Math.cos(this._wsOscPhase) * amp;
                const pitchRad = Math.sin(this._wsOscPhase) * amp;
                qYaw.setFromAxisAngle(up, yawRad);
                qPitch.setFromAxisAngle(right, pitchRad);
                qWobble.multiplyQuaternions(qYaw, qPitch).normalize();

                const P = this._wsWobblePivot;
                newCam.copy(camera.position).sub(P).applyQuaternion(qWobble).add(P);
                newTgt.copy(controls.target).sub(P).applyQuaternion(qWobble).add(P);

                this._wsOscCamDelta.copy(newCam).sub(camera.position);
                this._wsOscTargetDelta.copy(newTgt).sub(controls.target);

                camera.position.copy(newCam);
                controls.target.copy(newTgt);
                camera.lookAt(controls.target);
              }
            } else {
              this._wsWobblePivot = null;
            }
            return res;
          };

          this.cleanupFns.push(() => {
            unwrap();
            controls.removeEventListener('start', clearStickyOnManualView);
            delete controls._stickyWobblePivot;
            delete controls._unwrapWobble;
            delete controls._scaleWobbleDelta;
            controls.update = origUpdate;
            this._wsWobblePivot = null;
            this._wsOscInstalled = false;
          });
        }
  focusOnMachine(repositionCamera = true) {
    if (!this.app?.controls || !this.app?.camera) return;
    if (this._embeddedMachine && this._embeddedMachine.machineRoot) {
      const mp = this._embeddedMachine.machineRoot.position;
      if (repositionCamera) {
        this._flyCameraTo([0.25, 1.55, 1.32], [mp.x, mp.y + 0.12, mp.z], { durationMs: 700 });
      } else {
        this.app.controls.target.set(mp.x, mp.y, mp.z);
        this.app.controls.update();
      }
    }
  }

  async toggleGearsExhibit(forceState = null, opts = {}) {
    if (!this.workshopScene || !this.app) return false;
    if (!this._gearsExhibit) {
      if (typeof globalThis.GearsExhibit === 'undefined') {
        const url = this._resolveCrossAppUrl('PleasureAndPain/src/GearsExhibit.js');
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = url;
          s.onload = () => resolve();
          s.onerror = () => reject(new Error('Failed to load ' + url));
          document.head.appendChild(s);
        });
      }
      this._gearsExhibit = new globalThis.GearsExhibit(this.app, this);
    }

    const want = forceState === null ? !this._gearsExhibit.isMounted : Boolean(forceState);
    if (want) {
      await this._gearsExhibit.mount();
      const gearsInst = this._gearsExhibit.gearsInstance;
      if (gearsInst) {
        if (!gearsInst.app?.renderer && this.app?.renderer) {
          gearsInst.app = { ...gearsInst.app, renderer: this.app.renderer };
        }
        if (!gearsInst._studioEnvMap && gearsInst.app?.renderer) {
          gearsInst._buildStudioEnvironments();
        }
        gearsInst.setBodiesVisible?.(true);
        gearsInst.setJigVisible?.(true);
        if (this._workshopSettings.gearsMaterialPreset) {
          gearsInst.setMaterialPreset?.(this._workshopSettings.gearsMaterialPreset);
        }
        gearsInst.setRenderMode?.(this._workshopSettings.gearsRenderMode || 'machined');
      }
      this._syncGearsTableFit();
      if (opts.focusCamera !== false) {
        this._gearsExhibit.focusOnTable();
      }
      if (this._embeddedMachine) {
        this._embeddedMachine.gearsExhibit = this._gearsExhibit;
      }
      this._propStudio?.registerBuiltInAdapters?.();
      this._pluginBus?._registerCorePlugins?.();
      this._syncGearsUiFromInstance?.();
      return true;
    }
    this._gearsExhibit.unmount();
    return false;
  }

  async setConsoleIncluded(enabled) {
    this._workshopSettings.consoleEnabled = Boolean(enabled);
    this._saveSettings();
    if (this._embeddedMachine?.setConsoleEnabled) {
      await this._embeddedMachine.setConsoleEnabled(Boolean(enabled));
      if (enabled) this._repositionMachineConsole();
    }
  }

  async _openLLMBridge() {
    if (this._embeddedMachine?.openLLMBridge) {
      return await this._embeddedMachine.openLLMBridge();
    }
    if (typeof globalThis.LLMBridge === 'undefined') {
      const url = this._resolveCrossAppUrl('PleasureAndPain/src/LLMBridge.js');
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = url;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('Failed to load ' + url));
        document.head.appendChild(s);
      }).catch(() => {});
    }
    if (!this._llmBridge && typeof globalThis.LLMBridge !== 'undefined') {
      this._llmBridge = new globalThis.LLMBridge(this);
    }
    this._llmBridge?.openDialog();
    return this._llmBridge;
  }

  async _ensurePropStudio() {
    if (this._embeddedMachine?.propStudio) return this._embeddedMachine.propStudio;
    if (this._propStudio) return this._propStudio;
    if (typeof globalThis.PropStudio === 'undefined') {
      const url = this._resolveCrossAppUrl('PleasureAndPain/src/PropStudio.js');
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = url;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('Failed to load ' + url));
        document.head.appendChild(s);
      }).catch(() => {});
    }
    if (!this.destroyed && typeof globalThis.PropStudio !== 'undefined' && !this._propStudio) {
      this._propStudio = new globalThis.PropStudio(this.app, this);
    }
    return this._propStudio;
  }

  async _ensurePluginBus() {
    if (this._embeddedMachine) {
      return await this._embeddedMachine._ensurePluginBus();
    }
    if (this._pluginBus) return this._pluginBus;
    if (typeof globalThis.WorkshopPluginBus === 'undefined') {
      const url = this._resolveCrossAppUrl('PleasureAndPain/src/WorkshopPluginBus.js');
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = url;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('Failed to load ' + url));
        document.head.appendChild(s);
      }).catch(() => {});
    }
    if (!this.destroyed && typeof globalThis.WorkshopPluginBus !== 'undefined' && !this._pluginBus) {
      this._pluginBus = new globalThis.WorkshopPluginBus(this.app, this);
    }
    return this._pluginBus;
  }

  _syncGearsTableFit() {
    if (!this._gearsExhibit || !this.workshopScene) return;
    const mountGroup = this._gearsExhibit.mountGroup;
    if (!mountGroup) return;

    const mp = this.workshopScene.getGearsMountPoint();
    mountGroup.position.set(mp.x, mp.y, mp.z);
    mountGroup.rotation.set(0, mp.rotY, 0);
    mountGroup.updateMatrixWorld(true);

    let gearsRoot = null;
    mountGroup.traverse((c) => {
      if (!gearsRoot && c.userData?.gearsInstance) {
        gearsRoot = c;
      }
    });
    const gearsInst = gearsRoot?.userData?.gearsInstance;
    if (!gearsRoot || !gearsInst) return;

    if (!gearsInst._wsFitHooked) {
      gearsInst._wsFitHooked = true;
      const prevCb = gearsInst._onRebuildCallback;
      gearsInst._onRebuildCallback = (info) => {
        if (typeof prevCb === 'function') prevCb(info);
        this._syncGearsTableFit();
      };
    }

    const b = gearsInst.jigController?.bounds;
    if (!b) return;

    const diag = Math.hypot(b.plateW, b.plateD);
    const fitScale = Math.min(0.22, Math.max(0.14, 0.90 / Math.max(1.0, diag)));
    gearsRoot.scale.setScalar(fitScale);

    gearsRoot.position.set(-b.centerX * fitScale, -b.baseY * fitScale, -b.centerZ * fitScale);
    if (gearsRoot.parent !== mountGroup) {
      gearsRoot.updateMatrixWorld(true);
      const worldPt = new this.app.THREE.Vector3(b.centerX, b.baseY, b.centerZ).applyMatrix4(gearsRoot.matrixWorld);
      mountGroup.position.set(
        mountGroup.position.x + (mp.x - worldPt.x),
        mountGroup.position.y + (mp.y - worldPt.y),
        mountGroup.position.z + (mp.z - worldPt.z)
      );
    }
    mountGroup.updateMatrixWorld(true);

    const tableW = Math.max(0.88, b.plateW * fitScale + 0.12);
    const tableD = Math.max(0.88, b.plateD * fitScale + 0.12);
    this.workshopScene.resizeGearsPlinth(tableW, tableD);
  }

  _repositionMachineConsole() {
    if (!this._embeddedMachine || !this.workshopScene) return;
    const sock = this.workshopScene.getMountSockets().console_stand;
    if (!sock) return;

    const candidates = [
      this._embeddedMachine.analogConsole?.group,
      this._embeddedMachine.analogConsole?.root,
      this._embeddedMachine.console3D?.group,
      this._embeddedMachine.console?.group,
      this._embeddedMachine.console?.root,
      this._embeddedMachine.consoleGroup,
      this._embeddedMachine.consoleRoot,
      this._embeddedMachine._consoleGroup
    ].filter(Boolean);

    const scanTree = (rootObj) => {
      if (!rootObj) return;
      rootObj.traverse((obj) => {
        const nm = (obj.name || '').toLowerCase();
        if (
          (nm.includes('analogconsole') || nm.includes('console3d') || nm.includes('machineconsole') || obj.userData?.isAnalogConsole || obj.userData?.consoleInstance) &&
          !candidates.includes(obj)
        ) {
          candidates.push(obj);
        }
      });
    };
    scanTree(this.workshopScene.root);
    scanTree(this.app?.scene);

    const mp = this._embeddedMachine.machineRoot?.position || { x: -1.55, y: 0, z: 0.45 };
    const aimYaw = Math.atan2(sock.pos[0] - mp.x, sock.pos[2] - mp.z);

    candidates.forEach((conObj) => {
      conObj.position.set(sock.pos[0], sock.pos[1], sock.pos[2]);
      conObj.rotation.set(0, aimYaw, 0);
      conObj.updateMatrixWorld(true);
    });
  }

  rotateMachine(deltaRad = 0) {
    if (!this._embeddedMachine?.machineRoot) return 0;
    const cur = this._embeddedMachine.machineRoot.rotation.y || 0;
    return this.setMachineYaw(cur + Number(deltaRad || 0));
  }

  setMachineYaw(rad = 0) {
    this._machineYawRad = Number(rad || 0);
    if (this._embeddedMachine?.machineRoot) {
      this._embeddedMachine.machineRoot.rotation.y = this._machineYawRad;
      this._embeddedMachine.machineRoot.updateMatrixWorld(true);
    }
    return this._machineYawRad;
  }

  _playRoomTone(freqs = [440, 660], dur = 0.08, type = 'triangle') {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!this._roomAudioCtx || this._roomAudioCtx.state === 'closed') {
        this._roomAudioCtx = new AudioCtx();
      }
      if (this._roomAudioCtx.state === 'suspended') {
        this._roomAudioCtx.resume().catch(() => {});
      }
      const ctx = this._roomAudioCtx;
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t0 = ctx.currentTime + idx * dur;
        osc.type = type;
        osc.frequency.setValueAtTime(f, t0);
        gain.gain.setValueAtTime(0.04, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + dur);
      });
    } catch (e) {}
  }

  _ensureDroneBuilt() {
    if (this._workshopDrone || !this.app?.THREE || !this.workshopScene?.root) return this._workshopDrone;
    const THREE = this.app.THREE;

    const grp = new THREE.Group();
    grp.name = 'WorkshopFlyableDrone';

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.35, metalness: 0.72 });
    const carbonMat = new THREE.MeshStandardMaterial({ color: 0x2d3748, roughness: 0.48, metalness: 0.55 });
    const cyanLed = new THREE.MeshStandardMaterial({ color: 0x00f2fe, emissive: 0x00f2fe, emissiveIntensity: 1.8 });
    const amberLed = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.6 });
    const bladeMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.75, side: THREE.DoubleSide });

    const core = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.038, 0.16), bodyMat);
    const topShell = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.018, 0.12), carbonMat);
    topShell.position.y = 0.025;
    const camPod = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), bodyMat);
    camPod.position.set(0, -0.015, -0.075);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 12), cyanLed);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, -0.015, -0.092);
    grp.add(core, topShell, camPod, lens);

    const rotors = [];
    const armCoords = [
      [-0.11, -0.11, cyanLed],
      [0.11, -0.11, cyanLed],
      [-0.11, 0.11, amberLed],
      [0.11, 0.11, amberLed]
    ];
    armCoords.forEach(([ax, az, ledMat], idx) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 0.16), carbonMat);
      arm.position.set(ax * 0.55, 0.005, az * 0.55);
      arm.rotation.y = Math.atan2(ax, az);
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.020, 0.026, 12), bodyMat);
      pod.position.set(ax, 0.012, az);
      const navLed = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), ledMat);
      navLed.position.set(ax, -0.003, az);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.003, 0.014), bladeMat);
      blade.position.set(ax, 0.028, az);
      blade.userData.spinDir = idx % 2 === 0 ? 1 : -1;
      rotors.push(blade);
      grp.add(arm, pod, navLed, blade);
    });

    const homePos = new THREE.Vector3(-1.08, 0.94, -1.72);
    const homeYaw = -2.38;
    grp.position.copy(homePos);
    grp.rotation.y = homeYaw;
    grp.traverse((o) => {
      if (o.isMesh) o.userData.workshopAction = 'drone';
    });
    this.workshopScene.root.add(grp);

    this._workshopDrone = {
      group: grp,
      rotors,
      homePos,
      yaw: homeYaw,
      velForward: 0,
      velUp: 0,
      velStrafe: 0,
      cruiseSpeed: 1.6,
      fpvActive: false
    };
    return this._workshopDrone;
  }

  _stepWalkAndDrone(dtSec) {
    if (!this.app?.THREE || !this.app?.camera || !this.app?.controls) return;
    const THREE = this.app.THREE;

    if (this._djScootAnim && this._djWrapper) {
      const sa = this._djScootAnim;
      sa.elapsed = Math.min(sa.duration, sa.elapsed + dtSec);
      const rawT = sa.elapsed / sa.duration;
      const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
      this._djWrapper.position.lerpVectors(sa.startPos, sa.endPos, t);

      let dYaw = sa.endYaw - sa.startYaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      this._djWrapper.rotation.set(0, sa.startYaw + dYaw * t, 0);
      this._djWrapper.updateMatrixWorld(true);

      if (rawT >= 1) {
        this._djScootAnim = null;
        this._recordRoomEdit(this._djWrapper);
        this._updateObjectAxisGizmo();
      }
    }

    const vs = this._viewWalkState;
    if (vs && (Math.abs(vs.forward) > 0.01 || Math.abs(vs.up) > 0.01 || Math.abs(vs.strafe) > 0.01)) {
      const cam = this.app.camera;
      const ctrl = this.app.controls;
      const fwd = new THREE.Vector3();
      cam.getWorldDirection(fwd);
      fwd.y = 0;
      if (fwd.lengthSq() > 1e-6) fwd.normalize();
      else fwd.set(0, 0, -1);
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();

      const move = new THREE.Vector3();
      move.addScaledVector(fwd, vs.forward * dtSec * 2.4);
      move.addScaledVector(right, vs.strafe * dtSec * 2.2);
      move.y += vs.up * dtSec * 1.8;

      cam.position.add(move);
      ctrl.target.add(move);
      cam.position.x = Math.max(-10, Math.min(10, cam.position.x));
      cam.position.z = Math.max(-10, Math.min(10, cam.position.z));
      cam.position.y = Math.max(0.25, Math.min(8.5, cam.position.y));
      ctrl.update();
    }

    const d = this._workshopDrone;
    if (d) {
      const moving = Math.abs(d.velForward) > 0.01 || Math.abs(d.velUp) > 0.01 || Math.abs(d.velStrafe) > 0.01 || d.group.position.y > d.homePos.y + 0.03;
      const rotorRate = moving ? 26.0 : 4.5;
      d.rotors.forEach((r) => {
        r.rotation.y += dtSec * rotorRate * r.userData.spinDir;
      });

      const spd = d.cruiseSpeed || 1.6;
      const fwd = new THREE.Vector3(-Math.sin(d.yaw), 0, -Math.cos(d.yaw));
      const right = new THREE.Vector3(Math.cos(d.yaw), 0, -Math.sin(d.yaw));

      d.group.position.addScaledVector(fwd, d.velForward * spd * dtSec);
      d.group.position.addScaledVector(right, d.velStrafe * spd * dtSec);
      d.group.position.y += d.velUp * spd * 0.85 * dtSec;

      d.group.position.x = Math.max(-3.6, Math.min(3.6, d.group.position.x));
      d.group.position.z = Math.max(-2.9, Math.min(2.9, d.group.position.z));
      d.group.position.y = Math.max(0.35, Math.min(3.8, d.group.position.y));

      d.group.rotation.y = d.yaw;
      d.group.rotation.x = -d.velForward * 0.22;
      d.group.rotation.z = -d.velStrafe * 0.22;

      if (d.fpvActive) {
        const chaseOffset = new THREE.Vector3(0, 0.18, 0.42).applyAxisAngle(new THREE.Vector3(0, 1, 0), d.yaw);
        const lookAhead = new THREE.Vector3(0, -0.06, -1.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), d.yaw);
        this.app.camera.position.copy(d.group.position).add(chaseOffset);
        this.app.controls.target.copy(d.group.position).add(lookAhead);
        this.app.controls.update();
      }
    }

    if (this._djTargetId === 'gears' || this._djTargetId === 'teacup' || this._djTargetId === 'machine' || this._djTargetId === 'drone') {
      this._updateTargetIndicators();
    }
  }

  async _ensureGlbInspector() {
    if (this._glbInspector) return this._glbInspector;
    if (typeof globalThis.GlbPropInspector === 'undefined') {
      const url = this._resolveCrossAppUrl('Workshop/GlbPropInspector.js');
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = url;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('Failed to load ' + url));
        document.head.appendChild(s);
      }).catch(() => {});
    }
    if (!this.destroyed && typeof globalThis.GlbPropInspector !== 'undefined' && !this._glbInspector) {
      this._glbInspector = new globalThis.GlbPropInspector(this.app, this);
    }
    return this._glbInspector;
  }

  async spawnMicrophone(socketKey = 'operator_desk') {
    if (!this.workshopScene || !this.app?.THREE) return null;
    if (typeof globalThis.Microphone3D === 'undefined') {
      const url = this._resolveCrossAppUrl('Workshop/Microphone3D.js');
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = url;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('Failed to load ' + url));
        document.head.appendChild(s);
      });
    }

    if (socketKey === 'next_to_midi' && !this._djController) {
      await this.spawnDjController(this._djSocketKey || 'gears_front', this._djTargetId || 'gears');
    }

    this._micSocketKey = socketKey;
    const hadMicBefore = Boolean(this._microphone3D);
    this.unmountMicrophone(true);

    const mic = new globalThis.Microphone3D(this.app, this);
    this._microphone3D = mic;

    if (socketKey === 'next_to_midi' && this._djWrapper) {
      if (!this._djStand?.userData?.micTrayPos && !hadMicBefore) {
        await this.spawnDjController(this._djSocketKey || 'gears_front', this._djTargetId || 'gears');
        return this._microphone3D;
      }
      const trayGrp = this._djController?.mountGroup?.parent || this._djWrapper;
      const pos = this._djStand?.userData?.micTrayPos || [0.27, 0.0, 0.04];
      await mic.mount(trayGrp, { position: pos, rotY: 0.0, targetHeight: 0.25 });
    } else {
      await mic.mount(this.workshopScene.root, {
        position: [0.10, 0.895, -1.70],
        rotY: -0.25,
        targetHeight: 0.28
      });
    }

    this._glbInspector?._syncUi?.();
    this._syncDjUiState?.();
    if (this._feedbackEl) {
      this._feedbackEl.textContent = `Studio Mic mounted (${socketKey === 'next_to_midi' ? 'next to MIX-101' : 'Operator Desk'}).`;
    }
    return mic;
  }

  unmountMicrophone(keepSocketKey = false) {
    if (this._microphone3D) {
      try { this._microphone3D.destroy(); } catch (e) {}
      this._microphone3D = null;
    }
    if (!keepSocketKey) {
      this._micSocketKey = null;
      this._syncDjUiState?.();
    }
    this._glbInspector?._syncUi?.();
  }

  async _loadHumanModules() {
    const loadScript = (url) =>
      new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = url;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('Failed to load ' + url));
        document.head.appendChild(s);
      });

    const modules = [
      ['SquircleSurface', 'human/src/SquircleSurface.js'],
      ['HumanPresets', 'human/src/HumanPresets.js'],
      ['HeadBuilder', 'human/src/HeadBuilder.js'],
      ['TorsoBuilder', 'human/src/TorsoBuilder.js'],
      ['HandBuilder', 'human/src/HandBuilder.js'],
      ['FootBuilder', 'human/src/FootBuilder.js'],
      ['RigAdapter', 'human/src/RigAdapter.js'],
      ['HumanHistory', 'human/src/HumanHistory.js'],
      ['RotationGizmo', 'human/src/RotationGizmo.js'],
      ['FBXExplorer', 'human/src/FBXExplorer.js'],
      ['HumanUI', 'human/src/HumanUI.js'],
      ['Human', 'human/src/Human.js']
    ];

    for (const [globalName, rel] of modules) {
      if (typeof globalThis[globalName] === 'undefined') {
        await loadScript(this._resolveCrossAppUrl(rel));
      }
    }
    return globalThis.Human;
  }

  _updateHumanJointGizmo() {
    const h = this._activeHuman;
    const show = Boolean(this._djTargetId === 'human' && h && h.selectedJoint);
    if (this._humanJointGizmo) {
      this._humanJointGizmo.visible = false;
    }
    if (!show) {
      this._lastJogClosestColor = null;
      return;
    }

    h.gizmo?.refresh?.();

    const hasRouterHuman = Boolean(this._controlRouter?.hasAdapter('human'));
    if (!hasRouterHuman) {
      const closest = this._getHumanViewClosestAxis(h);
      if (closest && this._djController && this._lastJogClosestColor !== closest.color) {
        this._lastJogClosestColor = closest.color;
        this._djController.setControlColor('jog', closest.color);
      }
    }

    if (!this._syncingHumanFaders && this._djController) {
      this._syncingHumanFaders = true;
      try {
        if (hasRouterHuman) {
          this._controlRouter.syncToController('human', this._djController, { workshop: this });
        } else {
          const { jName, slots } = this._getHumanAxisSlots(h);
          const curPose = h.pose?.[jName] || {};
          [slots.red, slots.green, slots.blue].forEach((slot) => {
            if (!slot.axis) return;
            const deg = curPose[slot.axis.key] ?? 0;
            const span = Math.max(1e-4, slot.axis.max - slot.axis.min);
            const norm = Math.max(0, Math.min(1, (deg - slot.axis.min) / span));
            this._djController.setControlValue(slot.faderId, norm);
          });
        }
      } finally {
        this._syncingHumanFaders = false;
      }
    }
  }

  async spawnHuman(variant = 'floor', forceState = null) {
      if (!this.workshopScene?.root || !this.app?.THREE) return null;
      await this._loadHumanModules();

      this._humans = this._humans || {};
      const existing = this._humans[variant];
      const want = forceState === null ? !existing : Boolean(forceState);

      if (!want) {
        if (existing) {
          existing.destroy();
          delete this._humans[variant];
        }
        if (this._activeHuman === existing) {
          this._activeHuman = this._humans.floor || this._humans.mini || null;
        }
        this._updateHumanJointGizmo();
        this._syncHumanUi?.();
        return null;
      }

      if (existing) {
        this._activeHuman = existing;
        this._updateHumanJointGizmo();
        this._syncHumanUi?.();
        return existing;
      }

      const isMini = variant === 'mini';
      const THREE = this.app.THREE;
      const scale = isMini ? (0.28 / 1.72) : 1.0;
      const pos = isMini ? { x: 0.08, y: 0.76, z: -1.78 } : { x: 0.25, y: 0.0, z: 0.25 };
      const orient = isMini ? { x: 0, y: -10, z: 0 } : { x: 0, y: -15, z: 0 };

      const h = new globalThis.Human({
        THREE,
        viewerMode: true,
        selectedJoint: null,
        position: pos,
        orientation: orient,
        scale,
        pose: 'contrapposto',
        shapeOptions: {
          highlightSelectedLimb: true,
          showJointSpheres: true,
          groundSnap: true,
          materialPreset: isMini ? 'wood' : 'bronze'
        }
      });

      h.loader = this.app;
      h._fbxParentGroup = this.workshopScene.root;
      h._resolveAssetUrl = (p) => this._resolveCrossAppUrl(p);
      h._variantKey = variant;
      h.buildInto(THREE, this.workshopScene.root);

      h.attachEditor({
        THREE,
        scene: this.app.scene,
        camera: this.app.camera,
        renderer: this.app.renderer,
        controls: this.app.controls,
        domElement: this.app.renderer?.domElement,
        openUI: false,
        selectedJoint: null,
        activeCommandGuard: () => Boolean(
          (this._cadToolsLoaded && this._activeCadTool !== 'orbit') ||
          this._flyInspectArmed ||
          this._pivotArmed
        )
      });
      h.deselectJoint();

      h._onGizmoAxisChanged = () => {
        if (this._djTargetId === 'human' && this._activeHuman === h) {
          this._syncTargetColorsAndIndicators();
        }
      };

      const origSelect = h.selectJoint.bind(h);
      h.selectJoint = (jName) => {
        origSelect(jName);
        if (!jName) return;
        this._activeHuman = h;
        this._updateHumanJointGizmo();
        if (this._djTargetId === 'human') {
          this._syncTargetColorsAndIndicators();
        }
        this._syncHumanUi?.();
      };

      const origApplyPose = h.applyPose.bind(h);
      h.applyPose = () => {
        origApplyPose();
        if (this._djTargetId === 'human' && this._activeHuman === h && !this._syncingHumanFaders) {
          this._updateHumanJointGizmo();
        }
      };

      if (h.rootGroup) {
        h.rootGroup.userData.cameraHint = isMini
          ? { dir: [0.35, 0.35, 0.90], distance: 0.55, targetOffset: [0, 0.14, 0] }
          : { dir: [0.45, 0.22, 0.88], distance: 2.25, targetOffset: [0, 0.85, 0] };
      }

      this._humans[variant] = h;
      this._activeHuman = h;
      this._updateHumanJointGizmo();
      this._syncHumanUi?.();

      if (this._feedbackEl) {
        this._feedbackEl.textContent = `Spawned ${isMini ? 'Mini Table Human (0.28m)' : 'Full-Scale Human (1.72m)'} — click any limb to pose with SmartPlane or MIX-101!`;
      }
      return h;
    }
  async setHumanFigure(figureKey = null) {
    let h = this._activeHuman;
    if (!h) h = await this.spawnHuman('floor', true);
    if (!h) return null;

    const order = ['sculpted', 'highpolyBot', 'maleBot', 'femaleBot'];
    const next = figureKey || order[(order.indexOf(h.figureModel || 'sculpted') + 1) % order.length];
    if (this._feedbackEl) this._feedbackEl.textContent = `Loading human figure: ${next}...`;

    await h.setFigureModel(next);
    if (h.fbxExplorer?.containerGroup) {
      h.fbxExplorer.containerGroup.userData.humanInstance = h;
    }
    this._updateHumanJointGizmo();
    if (this._feedbackEl) this._feedbackEl.textContent = `Human figure: ${next}`;
    return next;
  }

  async toggleHumanDance(forceState = null) {
    let h = this._activeHuman;
    if (!h) h = await this.spawnHuman('floor', true);
    if (!h) return false;
    const dancing = await h.toggleFigureDance(forceState);
    if (h.fbxExplorer?.containerGroup) {
      h.fbxExplorer.containerGroup.userData.humanInstance = h;
    }
    if (this._feedbackEl) this._feedbackEl.textContent = dancing ? '💃 Human animation ON' : '🧍 Human animation paused (pose mode)';
    return dancing;
  }

  async openHumanEditor() {
    let h = this._activeHuman;
    if (!h) h = await this.spawnHuman('floor', true);
    if (!h) return null;

    if (!h._editorAttached || !h.dialog) {
      h.attachEditor({
        THREE: this.app.THREE,
        scene: this.app.scene,
        camera: this.app.camera,
        renderer: this.app.renderer,
        controls: this.app.controls,
        domElement: this.app.renderer?.domElement,
        openUI: true,
        selectedJoint: h.selectedJoint || 'rightShoulder',
        activeCommandGuard: () => Boolean(
          (this._cadToolsLoaded && this._activeCadTool !== 'orbit') ||
          this._flyInspectArmed ||
          this._pivotArmed
        )
      });
    } else if (h.dialog?.element) {
      h.dialog.element.style.display = 'flex';
      h.dialog.bringToFront?.();
    }
    this._syncHumanUi?.();
    return h;
  }

  exportWorkshopLLMBundle(dictationOverride = null) {
    const dictation = dictationOverride !== null
      ? dictationOverride
      : (this._microphone3D?.getTranscript?.() || '');

    const gearsInst = this._gearsExhibit?.gearsInstance;
    const gearsSummary = gearsInst ? {
      mounted: Boolean(this._gearsExhibit?.isMounted),
      renderMode: gearsInst.renderMode,
      gearParams: { ...gearsInst.gearParams },
      matSettings: { ...gearsInst.matSettings },
      angularSpeed: gearsInst.angularSpeed,
      isPaused: gearsInst.isPaused,
      reverseDirection: Boolean(gearsInst.reverseDirection),
      showJig: Boolean(gearsInst.showJig),
      jigBounds: gearsInst.jigController?.bounds || null
    } : null;

    const midiSummary = {
      mounted: Boolean(this._djController),
      socket: this._djSocketKey || null,
      target: this._djTargetId || null,
      webMidiListening: Boolean(this._djMidiListen),
      bindings: this._djController?.midi?.bindings || {},
      controlColors: this._getTargetControlProfiles().colorMap
    };

    const humansSummary = {};
    if (this._humans) {
      Object.entries(this._humans).forEach(([k, h]) => {
        if (!h) return;
        humansSummary[k] = {
          figureModel: h.figureModel || 'sculpted',
          selectedJoint: h.selectedJoint,
          transform: h.transformOptions,
          pose: h.pose
        };
      });
    }

    const glbProps = this._glbInspector
      ? JSON.parse(this._glbInspector.buildAllJsonSpec())
      : [];

    const cam = this.app?.camera;
    const tgt = this.app?.controls?.target;

    return {
      type: 'workshop-llm-bundle',
      timestamp: new Date().toISOString(),
      units: '1 unit = 1 meter',
      dictation,
      dimensionsMeters: {
        operatorDeskTopY: 0.76,
        gearsTableTopY: 0.82,
        eastBenchTopY: 0.88,
        spiralStairRadius: 0.94,
        spiralStairClearTreadWidth: 0.83,
        mezzanineDeckY: 2.62,
        mezzanineRailingHeight: 0.94
      },
      camera: cam ? {
        position: [+cam.position.x.toFixed(3), +cam.position.y.toFixed(3), +cam.position.z.toFixed(3)],
        target: tgt ? [+tgt.x.toFixed(3), +tgt.y.toFixed(3), +tgt.z.toFixed(3)] : null,
        fov: cam.fov
      } : null,
      gears: gearsSummary,
      midi: midiSummary,
      humans: humansSummary,
      glbProps,
      roomEdits: this._roomEdits || []
    };
  }

  async copyLlmBundleToClipboard(dictationOverride = null) {
    const json = JSON.stringify(this.exportWorkshopLLMBundle(dictationOverride), null, 2);
    try {
      await navigator.clipboard.writeText(json);
      if (this._feedbackEl) {
        this._feedbackEl.textContent = `✓ Copied LLM Bundle (${Math.round(json.length / 1024)} KB) to clipboard!`;
      }
      return true;
    } catch (e) {
      console.log('[Workshop LLM Bundle]', json);
      if (this._feedbackEl) this._feedbackEl.textContent = 'Clipboard blocked; logged LLM Bundle to console.';
      return false;
    }
  }

  flyToObject(targetObjOrPt, opts = {}) {
    if (!this.app?.camera || !this.app?.controls || !this.app?.THREE) return false;
    const THREE = this.app.THREE;

    let hint = opts.cameraHint || null;
    let frameObj = null;
    let center = new THREE.Vector3();
    let radius = 0.40;

    if (targetObjOrPt && targetObjOrPt.isVector3) {
      center.copy(targetObjOrPt);
    } else if (targetObjOrPt && targetObjOrPt.isObject3D) {
      let cur = targetObjOrPt;
      while (cur) {
        if (!hint && cur.userData?.cameraHint) hint = cur.userData.cameraHint;
        if (!frameObj && (cur.userData?.glbPropId && cur.name?.startsWith('GlbProp_'))) frameObj = cur;
        if (!frameObj && cur.userData?.isRoomPropRoot) frameObj = cur;
        if (!frameObj && cur.userData?.teacupInstance) frameObj = cur.userData.teacupInstance.getObject3D?.() || cur;
        if (!frameObj && cur.name === 'WorkshopMicrophone3D') frameObj = cur;
        if (!frameObj && cur.userData?.humanInstance && !targetObjOrPt.userData?.jointName) frameObj = cur;
        cur = cur.parent;
      }
      const measureTarget = frameObj || targetObjOrPt;
      measureTarget.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(measureTarget);
      if (!box.isEmpty()) {
        box.getCenter(center);
        const sz = box.getSize(new THREE.Vector3());
        radius = Math.max(0.14, 0.5 * Math.hypot(sz.x, sz.y, sz.z));
      } else {
        measureTarget.getWorldPosition(center);
      }
    } else {
      return false;
    }

    if (hint?.targetOffset) {
      center.add(new THREE.Vector3(...hint.targetOffset));
    }

    const endPos = this._computeSafeFlyPose(center, radius, hint, frameObj || targetObjOrPt);
    this._showPivotMarker(center);
    return this._flyCameraTo(endPos, center, {
      durationMs: opts.durationMs || 720,
      orbitRemaining: opts.circleAround !== false ? (opts.orbitRad || 0.42) : 0
    });
  }

  toggleMonitorLiveView(forceMode = null) {
    const screen = this.workshopScene?.droneCamScreenMesh;
    const THREE = this.app?.THREE;
    if (!screen || !THREE) return 'off';

    const order = ['drone', 'gears', 'human', 'off'];
    const cur = this._monitorMode || 'off';
    const next = forceMode || order[(order.indexOf(cur) + 1) % order.length];
    this._monitorMode = next;

    if (next === 'off') {
      if (screen.userData.originalMaterial) {
        screen.material = screen.userData.originalMaterial;
      }
      if (this._feedbackEl) this._feedbackEl.textContent = '📺 Desk Monitor: Static Standby';
      return next;
    }

    if (!this._monitorRT) {
      this._monitorRT = new THREE.WebGLRenderTarget(512, 288, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter
      });
      this._monitorCam = new THREE.PerspectiveCamera(58, 0.68 / 0.36, 0.05, 45);
      this._monitorLiveMat = new THREE.MeshBasicMaterial({ map: this._monitorRT.texture });
    }

    if (next === 'drone') {
      this._ensureDroneBuilt();
    }

    screen.material = this._monitorLiveMat;
    if (this._feedbackEl) {
      const labels = { drone: 'Drone FPV Cam', gears: 'Hypoid Gears Macro Cam', human: 'Human Follow Cam' };
      this._feedbackEl.textContent = `📺 Desk Monitor LIVE: ${labels[next] || next}`;
    }
    return next;
  }

  _updateMonitorLiveView() {
    if (!this._monitorMode || this._monitorMode === 'off') return;
    if (this._renderingMonitor) return;
    const screen = this.workshopScene?.droneCamScreenMesh;
    const renderer = this.app?.renderer;
    const scene = this.app?.scene;
    const THREE = this.app?.THREE;
    if (!screen || !renderer || !scene || !THREE || !this._monitorRT || !this._monitorCam) return;

    const now = performance.now();
    if (this._lastMonitorRenderMs && now - this._lastMonitorRenderMs < 36) return;
    this._lastMonitorRenderMs = now;

    const rm = this.workshopScene?._renderMode || 'shaded-edges';
    if (rm === 'shaded-edges' || rm === 'shaded') {
      if (screen.material !== this._monitorLiveMat) screen.material = this._monitorLiveMat;
    }

    const cam = this._monitorCam;
    if (this._monitorMode === 'drone') {
      const d = this._ensureDroneBuilt();
      if (d?.group) {
        d.group.updateMatrixWorld(true);
        const camPos = new THREE.Vector3(0, -0.015, -0.11).applyMatrix4(d.group.matrixWorld);
        const lookAt = new THREE.Vector3(0, -0.24, -1.65).applyMatrix4(d.group.matrixWorld);
        cam.position.copy(camPos);
        cam.lookAt(lookAt);
      }
    } else if (this._monitorMode === 'gears' && this.workshopScene) {
      const mp = this.workshopScene.getGearsMountPoint();
      const t = now * 0.00035;
      cam.position.set(mp.x - 0.56 * Math.cos(t), mp.y + 0.40, mp.z + 0.56 * Math.sin(t) + 0.25);
      cam.lookAt(mp.x, mp.y + 0.16, mp.z);
    } else if (this._monitorMode === 'human' && this._activeHuman?.rootGroup) {
      const hp = this._activeHuman.rootGroup.position;
      const sc = this._activeHuman.transformOptions?.scale || 1;
      const t = now * 0.0003;
      cam.position.set(hp.x + Math.sin(t) * 1.45 * sc, hp.y + 1.28 * sc, hp.z + Math.cos(t) * 1.45 * sc);
      cam.lookAt(hp.x, hp.y + 0.95 * sc, hp.z);
    } else {
      cam.position.set(-0.2, 1.85, -1.2);
      cam.lookAt(0.4, 0.95, 0.2);
    }

    this._renderingMonitor = true;
    const prevTarget = renderer.getRenderTarget();
    const prevXr = renderer.xr?.enabled;
    const prevVis = screen.visible;
    screen.visible = false;
    if (renderer.xr) renderer.xr.enabled = false;
    try {
      renderer.setRenderTarget(this._monitorRT);
      renderer.clear();
      renderer.render(scene, cam);
    } finally {
      screen.visible = prevVis;
      renderer.setRenderTarget(prevTarget);
      if (renderer.xr) renderer.xr.enabled = prevXr;
      this._renderingMonitor = false;
    }
  }

  _computeSafeFlyPose(center, radius, hint = null, targetObj = null) {
    const THREE = this.app.THREE;
    const cam = this.app.camera;
    const fovRad = ((cam.fov || 50) * Math.PI) / 180;
    const aspect = Math.max(0.5, cam.aspect || 1.5);
    const halfV = fovRad * 0.5;
    const halfH = Math.atan(Math.tan(halfV) * aspect);
    const fitDist = (radius / Math.sin(Math.min(halfV, halfH))) * 1.24;
    const dist = hint?.distance || Math.max(0.45, Math.min(3.3, fitDist));

    const clampClearOfFurniture = (pos) => {
      pos.x = Math.max(-3.45, Math.min(3.45, pos.x));
      pos.z = Math.max(-2.65, Math.min(2.65, pos.z));
      pos.y = Math.max(0.65, Math.min(3.75, pos.y));

      if (center.x > -1.95 && center.x < 1.30 && center.z < -1.45) {
        pos.z = Math.max(-1.25, pos.z);
        pos.y = Math.max(1.12, pos.y);
      }
      if (center.x > 2.80 && center.z < 0.05) {
        pos.x = Math.min(2.72, pos.x);
        pos.y = Math.max(1.08, pos.y);
      }
      if (center.x < -0.85 && center.z > 1.80) {
        pos.z = Math.min(1.75, pos.z);
        pos.y = Math.max(1.02, pos.y);
      }
      if (center.x < -2.75 && center.z < 1.85) {
        pos.x = Math.max(-2.55, pos.x);
      }
      return pos;
    };

    const candidates = [];
    if (hint?.dir) {
      candidates.push(new THREE.Vector3(...hint.dir).normalize());
    }

    const curDir = cam.position.clone().sub(center);
    if (curDir.lengthSq() < 1e-4) curDir.set(0.45, 0.35, 0.80);
    curDir.y = Math.max(0.22, Math.min(0.62, curDir.normalize().y));
    curDir.normalize();
    candidates.push(curDir);

    const toCenter = new THREE.Vector3(0, 1.35, 0).sub(center);
    if (toCenter.lengthSq() > 0.04) {
      toCenter.y = Math.max(0.25, Math.min(0.65, toCenter.normalize().y));
      candidates.push(toCenter.normalize());
    }

    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      candidates.push(new THREE.Vector3(Math.cos(a), 0.42, Math.sin(a)).normalize());
    }

    const targetSet = new Set();
    if (targetObj && targetObj.isObject3D) {
      targetObj.traverse((n) => targetSet.add(n));
    }
    const blockers = [];
    if (this.workshopScene?.groups) {
      for (const gName of ['furniture', 'backWall', 'leftWall', 'rightWall', 'frontWall', 'machineCradle']) {
        const grp = this.workshopScene.groups[gName];
        if (!grp || !grp.visible) continue;
        grp.traverse((n) => {
          if (n.isMesh && n.visible && !targetSet.has(n) && !n.userData?.isGlass) {
            blockers.push(n);
          }
        });
      }
    }

    const rc = new THREE.Raycaster();
    let bestPos = null;
    let bestScore = -Infinity;

    for (let i = 0; i < candidates.length; i++) {
      const dVec = candidates[i];
      const candPos = clampClearOfFurniture(center.clone().addScaledVector(dVec, dist));
      const toTarget = center.clone().sub(candPos);
      const segLen = toTarget.length();
      if (segLen < 0.25) continue;

      let occluded = false;
      if (blockers.length > 0) {
        rc.set(candPos, toTarget.clone().divideScalar(segLen));
        rc.far = Math.max(0.05, segLen - Math.max(0.12, radius * 0.85));
        const hits = rc.intersectObjects(blockers, false);
        if (hits.length > 0 && hits[0].distance < rc.far) {
          occluded = true;
        }
      }

      const alignScore = dVec.dot(curDir);
      const heightBonus = candPos.y >= center.y + 0.12 ? 0.35 : 0;
      const hintBonus = (i === 0 && hint?.dir) ? 0.6 : 0;
      const score = (occluded ? -10 : 1.0) + alignScore + heightBonus + hintBonus;

      if (score > bestScore) {
        bestScore = score;
        bestPos = candPos;
      }
    }

    return bestPos || clampClearOfFurniture(center.clone().addScaledVector(curDir, dist));
  }

  _flyCameraTo(endPos, endTarget, opts = {}) {
    if (!this.app?.camera || !this.app?.controls || !this.app?.THREE) return false;
    const THREE = this.app.THREE;
    const startPos = this.app.camera.position.clone();
    const startTarget = this.app.controls.target.clone();
    const ep = endPos.isVector3 ? endPos.clone() : new THREE.Vector3(...endPos);
    const et = endTarget.isVector3 ? endTarget.clone() : new THREE.Vector3(...endTarget);

    const mid = startPos.clone().lerp(ep, 0.5);
    const flyDist = startPos.distanceTo(ep);
    mid.y = Math.min(3.85, Math.max(startPos.y, ep.y) + Math.min(0.45, flyDist * 0.14));

    this._camFlyAnim = {
      elapsed: 0,
      duration: Math.max(0.32, (opts.durationMs || 700) / 1000),
      startPos,
      midPos: mid,
      endPos: ep,
      startTarget,
      endTarget: et,
      orbitSweepRad: opts.orbitSweepRad !== undefined ? opts.orbitSweepRad : 0.0,
      orbitRemaining: opts.orbitRemaining || 0.0
    };
    return true;
  }

  async openDocs(pageId = null) {
    const loadScript = (url) =>
      new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = url;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('Failed to load ' + url));
        document.head.appendChild(s);
      });

    if (typeof globalThis.WorkshopOverviewDoc === 'undefined') {
      await loadScript(this._resolveCrossAppUrl('Workshop/WorkshopDocsContent.js')).catch(() => {});
    }
    if (typeof globalThis.WorkshopDocs === 'undefined') {
      await loadScript(this._resolveCrossAppUrl('Workshop/WorkshopDocs.js')).catch(() => {});
    }
    if (typeof globalThis.WorkshopDocs !== 'undefined') {
      if (pageId) {
        if (!globalThis.WorkshopDocs._instance) {
          globalThis.WorkshopDocs._instance = new globalThis.WorkshopDocs(this);
        }
        return await globalThis.WorkshopDocs._instance.open(pageId);
      }
      return await globalThis.WorkshopDocs.toggle(this);
    }
    if (this._feedbackEl) this._feedbackEl.textContent = 'WorkshopDocs not loaded.';
    return false;
  }

  // --- Thin Delegators to WorkshopSidebarUI ---
  _setupUI() { return this._ensureSidebarUI()?._setupUI(); }
  _buildOpticsSection(st, fb) { return this._ensureSidebarUI()?._buildOpticsSection(st, fb); }
  _buildRenderSection(st, fb) { return this._ensureSidebarUI()?._buildRenderSection(st, fb); }
  _buildCameraSection(st, lc, fb) { return this._ensureSidebarUI()?._buildCameraSection(st, lc, fb); }
  _buildMachineSection(st, fb) { return this._ensureSidebarUI()?._buildMachineSection(st, fb); }
  _buildGearsUiSection(fb) { return this._ensureSidebarUI()?._buildGearsUiSection(fb); }
  _buildHumanUiSection(fb) { return this._ensureSidebarUI()?._buildHumanUiSection(fb); }
  _buildLayersSection(st, lc, fb) { return this._ensureSidebarUI()?._buildLayersSection(st, lc, fb); }
  _buildAdvancedSection(fb) { return this._ensureSidebarUI()?._buildAdvancedSection(fb); }
  _buildQuickNavHud() { return this._ensureSidebarUI()?._buildQuickNavHud(); }
  openPleasureAndPainTrainer() { return this._ensureSidebarUI()?.openPleasureAndPainTrainer(); }

  _setupRaycasting() {
      const r = this._ensureRaycaster();
      const res = r?._setupRaycasting();
      r?._initWorkshopKeyScope?.();
      return res;
    }
  _updateRaycasting() { return this._ensureRaycaster()?._updateRaycasting(); }
  _isAncestryVisible(obj) { return this._ensureRaycaster()?._isAncestryVisible(obj); }
  _highlightPickedObject(obj) { return this._ensureRaycaster()?._highlightPickedObject(obj); }
  _showPivotMarker(pt) { return this._ensureRaycaster()?._showPivotMarker(pt); }
  armSetDepth(f = null, fb = null) { return this._ensureRaycaster()?.armSetDepth(f, fb); }
  _pickPivotFromClientXY(x, y) { return this._ensureRaycaster()?._pickPivotFromClientXY(x, y); }
  armFlyInspect(f = null, fb = null) { return this._ensureRaycaster()?.armFlyInspect(f, fb); }
  _showContextBar(spec = {}) { return this._ensureRaycaster()?._showContextBar(spec); }
  _hideContextBar() { return this._ensureRaycaster()?._hideContextBar(); }
  _resolveRoomObjectTarget(obj) { return this._ensureRaycaster()?._resolveRoomObjectTarget(obj); }
  _cloneRoomObject(src) { return this._ensureRaycaster()?._cloneRoomObject(src); }
  _recordRoomEdit(obj, extra = {}) { return this._ensureRaycaster()?._recordRoomEdit(obj, extra); }
  _applySavedRoomEdits() { return this._ensureRaycaster()?._applySavedRoomEdits(); }
  _ensureAccuDrawObjectTools() { return this._ensureRaycaster()?._ensureAccuDrawObjectTools(); }
  _activateAccuDrawObjectTool(t = 'moveObj') { return this._ensureRaycaster()?._activateAccuDrawObjectTool(t); }
  _showAccuDrawMiniStrip(v) { return this._ensureRaycaster()?._showAccuDrawMiniStrip(v); }
  _updateObjectAxisGizmo() { return this._ensureRaycaster()?._updateObjectAxisGizmo(); }
  _findOwningRootGroup(obj) { return this._ensureRaycaster()?._findOwningRootGroup(obj); }
  _groupTwoObjects(a, b) { return this._ensureRaycaster()?._groupTwoObjects(a, b); }
  _ungroupCustomOrToggleParts(obj) { return this._ensureRaycaster()?._ungroupCustomOrToggleParts(obj); }
  toggleFreeMoveMode(f = null) { return this._ensureRaycaster()?.toggleFreeMoveMode(f); }
  _ensureMultiSelectHelpers() { return this._ensureRaycaster()?._ensureMultiSelectHelpers(); }
  _clearMultiSelectionHelpersOnly() { return this._ensureRaycaster()?._clearMultiSelectionHelpersOnly(); }
  _updateMultiSelectionBoxes() { return this._ensureRaycaster()?._updateMultiSelectionBoxes(); }
  _toggleMultiSelect(obj, f = null) { return this._ensureRaycaster()?._toggleMultiSelect(obj, f); }
  _clearMultiSelection() { return this._ensureRaycaster()?._clearMultiSelection(); }
  _groupMultiSelection() { return this._ensureRaycaster()?._groupMultiSelection(); }
  _applyWorldDeltaToObject(obj, dx, dy, dz) { return this._ensureRaycaster()?._applyWorldDeltaToObject(obj, dx, dy, dz); }
  _generateSaturatedColor() { return this._ensureRaycaster()?._generateSaturatedColor(); }
  _applyPaintToObject(i) { return this._ensureRaycaster()?._applyPaintToObject(i); }
  _highlight(obj) { return this._ensureRaycaster()?._highlight(obj); }
  _unhighlight(obj) { return this._ensureRaycaster()?._unhighlight(obj); }

  // --- Thin Delegators to WorkshopMidiBridge ---
  initMidi() { return this._ensureMidiBridge()?.initMidi(); }
  getControllableTargets() { return this._ensureMidiBridge()?.getControllableTargets(); }
  applyControlValue(t, c, v, o = {}) { return this._ensureMidiBridge()?.applyControlValue(t, c, v, o); }
  _getTargetControlProfiles() { return this._ensureMidiBridge()?._getTargetControlProfiles(); }
  _syncTargetColorsAndIndicators() { return this._ensureMidiBridge()?._syncTargetColorsAndIndicators(); }
  _ensureTargetIndicators() { return this._ensureMidiBridge()?._ensureTargetIndicators(); }
  _updateTargetIndicators(m = null) { return this._ensureMidiBridge()?._updateTargetIndicators(m); }
  spawnDjController(s = null, t = null, o = {}) { return this._ensureMidiBridge()?.spawnDjController(s, t, o); }
  unmountDjController(k = false) { return this._ensureMidiBridge()?.unmountDjController(k); }
  _routeDjControlEvent(evt) { return this._ensureMidiBridge()?._routeDjControlEvent(evt); }
  _buildMidiAndMicSection(fb) { return this._ensureMidiBridge()?._buildMidiAndMicSection(fb); }
  _ensureDjControllerClass() { return this._ensureMidiBridge()?._ensureDjControllerClass(); }
  _buildControllerStand(T, h = false) { return this._ensureMidiBridge()?._buildControllerStand(T, h); }
  _openDjInspectorDialog() { return this._ensureMidiBridge()?._openDjInspectorDialog(); }
  _getEncoderSpeed() { return this._ensureMidiBridge()?._getEncoderSpeed(); }
  _getHumanViewClosestAxis(h) { return this._ensureMidiBridge()?._getHumanViewClosestAxis(h); }
  _getObjectMoveAxes(obj) { return this._ensureMidiBridge()?._getObjectMoveAxes(obj); }
  _toggleObjectMoveMode(m = null) { return this._ensureMidiBridge()?._toggleObjectMoveMode(m); }
  scootMidiControllerToObject(o = null) { return this._ensureMidiBridge()?.scootMidiControllerToObject(o); }
  _getButtonActionCatalog() { return this._ensureMidiBridge()?._getButtonActionCatalog(); }
  _getButtonActionOverrides() { return this._ensureMidiBridge()?._getButtonActionOverrides(); }
  _runCustomButtonAction(id) { return this._ensureMidiBridge()?._runCustomButtonAction(id); }
  mountDj2DSurface(el, o = {}) { return this._ensureMidiBridge()?.mountDj2DSurface(el, o); }
  _ensureDj2DHooks() { return this._ensureMidiBridge()?._ensureDj2DHooks(); }
  _syncDj2DSurface() { return this._ensureMidiBridge()?._syncDj2DSurface(); }
  _pulseDj3DControl(id, evt = {}) { return this._ensureMidiBridge()?._pulseDj3DControl(id, evt); }
  _loadMidiSurface2D() { return this._ensureMidiBridge()?._loadMidiSurface2D(); }
  openDj2DSurfaceDialog() { return this.setMidiViewMode('2d'); }
  toggleDj2DSurfaceDialog() { return this.toggleMidiViewMode(); }
  ensureDj2DLauncherButton() { return null; }
  setDjStandHeight(h = 0.78) { return this._ensureMidiBridge()?.setDjStandHeight(h); }
  setMidiViewMode(m = '3d') { return this._ensureMidiBridge()?.setMidiViewMode(m); }
  toggleMidiViewMode() { return this._ensureMidiBridge()?.toggleMidiViewMode(); }
  setMidiAndMicEnabled(f = null) { return this._ensureMidiBridge()?.setMidiAndMicEnabled(f); }
  _getHumanAxisSlots(h) { return this._ensureMidiBridge()?._getHumanAxisSlots(h); }
  _ensureControlRouter() { return this._ensureMidiBridge()?._ensureControlRouter(); }
  autoSummonMidiForTarget(t, s = null, o = {}) { return this._ensureMidiBridge()?.autoSummonMidiForTarget(t, s, o); }

  restoreAllRoomTransforms() { return this._ensureRaycaster()?.restoreAllRoomTransforms(); }
}

globalThis.Workshop = Workshop;
window.Workshop = Workshop;
if (typeof module !== 'undefined' && module.exports) module.exports = Workshop;