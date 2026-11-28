class Workshop {
  getThemeColors() {
    const THREE = this.app.THREE;
    return [
      new THREE.Color(0xff0000), // Red
      new THREE.Color(0x00ff00), // Green
      new THREE.Color(0x0044ff), // Blue
      new THREE.Color(0xffff00), // Yellow
      // new THREE.Color(0x00ffff), // Cyan
      // new THREE.Color(0xff00ff), // Magenta
      // new THREE.Color(0xff8800), // Orange
      new THREE.Color(0x8800ff), // Purple
      // new THREE.Color(0xff1493), // Pink
      //  new THREE.Color(0xccff00), // Lime
      //new THREE.Color(0x008080), // Teal
      //new THREE.Color(0x8b4513), // Brown
      //new THREE.Color(0x808080), // Gray
      //new THREE.Color(0x000080), // Navy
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
        }
  _buildPrimitives() {
      const THREE = this.app.THREE;
      if (typeof CyberpunkWorkshop !== 'undefined') {
        this.workshopScene = new CyberpunkWorkshop();
        const built = this.workshopScene.build(this.app, this.app.scene);
        this.meshes.push(...built.meshes);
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

  _setupUI() {
      if (this.env && this.env.hideUi) return;

      const st = this._workshopSettings;
      const layerChecks = {};
      const feedback = makeElement(
        'div',
        { style: { marginTop: '6px', fontSize: '11px', color: '#888', fontFamily: 'monospace' } },
        'Cyberpunk Workshop ready.'
      );
      this._feedbackEl = feedback;

      const exportBtn = makeElement('button', {
        style: {
          display: 'block', width: '100%', padding: '6px', marginBottom: '6px',
          fontSize: '11px', fontWeight: 'bold', cursor: 'pointer',
          background: '#0f2d38', color: '#00f2fe', border: '1px solid #00f2fe66', borderRadius: '4px'
        },
        onclick: () => {
          if (!this.app?.renderer || !this.app?.scene || !this.app?.camera) return;
          this.app.renderer.render(this.app.scene, this.app.camera);
          const a = document.createElement('a');
          a.href = this.app.renderer.domElement.toDataURL('image/png');
          a.download = `cyberpunk-workshop-${this.workshopScene?._renderMode || 'view'}.png`;
          a.click();
          feedback.textContent = 'Saved PNG snapshot!';
        }
      }, '📷 Save PNG Snapshot');

      const content = makeElement('div', {}, [
        this._buildRenderSection(st, feedback),
        this._buildCameraSection(st, layerChecks, feedback),
        this._buildOpticsSection(st, feedback),
        this._buildMachineSection(st, feedback),
        this._buildGearsUiSection(feedback),
        this._buildLayersSection(st, layerChecks, feedback),
        exportBtn,
        this._buildAdvancedSection(feedback),
        feedback
      ]);

      if (this.env && (this.env.inlineUi || this.env.uiContainer)) {
        const host = this.env.uiContainer || this.rootElement;
        const panel = makeElement('div', {
          style: {
            position: this.env.uiContainer ? 'relative' : 'absolute',
            top: this.env.uiContainer ? 'auto' : '10px',
            left: this.env.uiContainer ? 'auto' : '10px',
            width: this.env.uiContainer ? '100%' : '236px',
            maxHeight: this.env.uiContainer ? 'none' : 'calc(100% - 20px)',
            overflowY: 'auto',
            background: 'rgba(15, 20, 28, 0.94)',
            border: this.env.uiContainer ? 'none' : '1px solid #30363d',
            borderRadius: '8px',
            padding: '10px',
            zIndex: 20,
            color: '#c9d1d9',
            fontSize: '12px',
            boxSizing: 'border-box'
          }
        }, [content]);
        host.appendChild(panel);
        this._inlineControlsEl = panel;
      } else {
        this.controlsDialog = UITools.makeDialog({
          env: this.env,
          title: 'Workshop Controls',
          contentElement: content,
          size: [256, 'auto'],
          position: [16, 20],
          onGeometryChange: () => {}
        });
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
        linewidth: 5,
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

  _setupRaycasting() {
      if (!this.app?.renderer || !this.app?.THREE) return;

      const THREE = this.app.THREE;
      const dom = this.app.renderer.domElement;
      this.pointer = new THREE.Vector2();
      this.intersected = null;
      this._lastRayTime = performance.now();

      let downPos = null;
      const onPointerDown = (e) => {
        if (e.button !== 0) return;
        downPos = { x: e.clientX, y: e.clientY };
      };
      const onPointerUp = (e) => {
        if (e.button !== 0 || !downPos) return;
        const dx = e.clientX - downPos.x;
        const dy = e.clientY - downPos.y;
        downPos = null;
        if (dx * dx + dy * dy > 36) return;
        if (!this._pivotArmed && !e.altKey) return;
        this._pickPivotFromClientXY(e.clientX, e.clientY);
      };
      const onPointerMove = (event) => {
        if (!this.raycastingEnabled) return;
        const rect = dom.getBoundingClientRect();
        this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      };
      const onKeyDown = (e) => {
        if (e.key === 'Shift' && !this.isShiftDown) {
          this.isShiftDown = true;
          this.paintedObjectsThisStroke.clear();
        } else if (e.key === 'Escape' && this._pivotArmed) {
          this.armSetDepth(false);
        }
      };
      const onKeyUp = (e) => {
        if (e.key === 'Shift') this.isShiftDown = false;
      };

      dom.addEventListener('pointerdown', onPointerDown);
      dom.addEventListener('pointerup', onPointerUp);
      dom.addEventListener('pointermove', onPointerMove);
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);

      this.cleanupFns.push(() => {
        dom.removeEventListener('pointerdown', onPointerDown);
        dom.removeEventListener('pointerup', onPointerUp);
        dom.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
      });

      const originalOnUpdate = this.app.onUpdateCallback;
      this.app.onUpdateCallback = () => {
        if (originalOnUpdate) originalOnUpdate();
        this._updateRaycasting();
      };
    }

  _updateRaycasting() {
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0, (now - (this._lastRayTime || now)) * 0.001));
      this._lastRayTime = now;

      if (this._pivotAnim && this.app?.controls) {
        this._pivotAnim.elapsed += dt;
        const rawT = Math.min(1, this._pivotAnim.elapsed / this._pivotAnim.duration);
        const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
        this.app.controls.target.lerpVectors(this._pivotAnim.startTarget, this._pivotAnim.endTarget, t);
        this.app.controls.update();
        if (rawT >= 1) this._pivotAnim = null;
      }

      if (this._pivotMarker && this._pivotMarker.visible) {
        this._pivotMarkerTimer -= dt;
        if (this._pivotMarkerTimer <= 0) {
          this._pivotMarker.visible = false;
        } else {
          this._pivotMarker.scale.setScalar(0.85 + 0.3 * Math.sin(now * 0.012));
        }
      }

      if (this._cadToolsLoaded && this._activeCadTool !== 'orbit') {
        if (this.intersected) {
          this._unhighlight(this.intersected);
          this.intersected = null;
        }
        return;
      }

      if (!this.app.raycaster || !this.raycastingEnabled) {
        if (this.intersected) {
          this._unhighlight(this.intersected);
          this.intersected = null;
        }
        return;
      }

      this.app.raycaster.setFromCamera(this.pointer, this.app.camera);
      if (this.thickLine) this.app.raycaster.params.Line.threshold = 0.02;

      const objectsToTest = this.thickLine ? [...this.meshes, this.thickLine] : this.meshes;
      const intersects = this.app.raycaster.intersectObjects(
        objectsToTest.filter((o) => o && o.visible),
        false
      );
      const newIntersect = intersects.length > 0 ? intersects[0] : null;

      if (this.isShiftDown) {
        if (this.intersected) {
          this._unhighlight(this.intersected);
          this.intersected = null;
        }
        if (newIntersect && !this.paintedObjectsThisStroke.has(newIntersect.object)) {
          this._applyPaintToObject(newIntersect);
          this.paintedObjectsThisStroke.add(newIntersect.object);
        }
        return;
      }

      const newIntersectedObject = newIntersect ? newIntersect.object : null;
      if (this.intersected !== newIntersectedObject) {
        this._unhighlight(this.intersected);
        this.intersected = newIntersectedObject;
        this._highlight(this.intersected);
      }
    }
  _loadGLB(file, feedbackElement) {
    ModelLoader.loadGLB(file, this.app, feedbackElement, (loadedModel) => {
      this._clearSceneGeometry();
      this.loadedModel = loadedModel;
      this.app.add(this.loadedModel);
      this.loadedModel.traverse((child) => {
        if (child.isMesh) {
          this.meshes.push(child);
        }
      });
    });
  }

  _clearSceneGeometry() {
    ModelLoader.clearSceneGeometry(this.app, this.meshes, this.loadedModel);
    this.loadedModel = null;
  }

  _generateSaturatedColor() {
    const THREE = this.app.THREE;
    const c = new THREE.Color(),
      v = [0, 1, Math.random()];
    v.sort(() => Math.random() - 0.5);
    return c.setRGB(v[0], v[1], v[2]), c;
  }

  _applyPaintToObject(intersect) {
    const THREE = this.app.THREE;
    const object = intersect.object;
    if (!object) return;

    object.userData.locked = true;

    if (object.isLine2) {
      const colors = this.getThemeColors();
      const randomColor = colors[Math.floor(Math.random() * colors.length)];
      object.material.color.copy(randomColor);
      return;
    }

    if (object.isMesh) {
      const newMaterial = new THREE.MeshPhysicalMaterial({});
      newMaterial.color.set(this._generateSaturatedColor());

      if (Math.random() > 0.4) {
        newMaterial.metalness = Math.random();
        newMaterial.roughness = Math.random() * 0.4;
        newMaterial.clearcoat = Math.random() > 0.5 ? Math.random() : 0.0;
        newMaterial.clearcoatRoughness = Math.random() * 0.3;
      } else {
        newMaterial.metalness = 0.0;
        newMaterial.roughness = 0.9;
        newMaterial.clearcoat = 0.0;
      }

      if (Array.isArray(object.material)) {
        const materialIndex = intersect.face.materialIndex;
        if (materialIndex !== undefined) {
          const oldMaterial = object.material[materialIndex];
          if (oldMaterial.map) newMaterial.map = oldMaterial.map;

          const newMaterials = object.material.slice();
          newMaterials[materialIndex] = newMaterial;
          object.material = newMaterials;
          if (oldMaterial.dispose) oldMaterial.dispose();
        }
      } else {
        const oldMaterial = object.material;
        if (oldMaterial.map) newMaterial.map = oldMaterial.map;

        object.material = newMaterial;
        if (oldMaterial.dispose) oldMaterial.dispose();
      }
    }
  }

  _highlight(object) {
    const THREE = this.app.THREE;
    if (!object) return;

    if (object.isMesh && object.material && object.material.emissive) {
      object.originalEmissive = object.material.emissive.getHex();
      object.material.emissive.setHex(0xff0000);
    } else if (object.isLine2) {
      object.originalColor = object.material.color.clone();
      object.material.color.lerp(new THREE.Color(0xffffff), 0.3);
    }
  }

  _unhighlight(object) {
    if (!object) return;

    if (
      object.isMesh &&
      object.material &&
      object.material.emissive &&
      object.originalEmissive !== undefined
    ) {
      object.material.emissive.setHex(object.originalEmissive);
    } else if (object.isLine2 && object.originalColor) {
      object.material.color.copy(object.originalColor);
    }
  }

  destroy() {
      this.destroyed = true;

      this._unmountNeuralMachine();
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
          try {
            cleanup();
          } catch (error) {}
        }
      }

      if (
        this.controlsDialog &&
        typeof this.controlsDialog.close === 'function'
      ) {
        try {
          this.controlsDialog.close();
        } catch (e) {}
        this.controlsDialog = null;
      }

      if (this.rootElement?.parentElement?._vibesAppResizeObserver) {
        try {
          this.rootElement.parentElement._vibesAppResizeObserver.disconnect();
          delete this.rootElement.parentElement._vibesAppResizeObserver;
        } catch (e) {}
      }

      if (this.app && typeof this.app.destroy === 'function') {
        try {
          this.app.destroy();
        } catch (error) {}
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
        },
      });
      parentElement.appendChild(canvasContainer);
      this.rootElement = canvasContainer;

      if (
        !parentElement._vibesAppResizeObserver &&
        typeof ResizeObserver !== 'undefined'
      ) {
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
        cameraPos: { x: 2.75, y: 2.15, z: 2.35 },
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

      this._buildPrimitives();
      this._setupUI();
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
        if (this._gearsExhibit) {
          this._gearsExhibit.step(dtSec);
        }
        if (
          this.workshopScene &&
          typeof this.workshopScene.updateAutoCutaway === 'function' &&
          this._workshopSettings.autoCutaway !== false &&
          this.app?.camera
        ) {
          this.workshopScene.updateAutoCutaway(this.app.camera.position, this._workshopSettings.layers);
        }
      };

      const st = this._workshopSettings;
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
        this._applyCameraPreset(st.cameraPreset || 'inside-wide');
        if (this.workshopScene && st.layers) {
          Object.entries(st.layers).forEach(([k, v]) => this.workshopScene.setLayerVisibility(k, v));
        }
      } else if (this.app.controls) {
        this.app.controls.target.set(-0.55, 1.55, -1.60);
        this.app.controls.update();
      }

      if (st.machineEnabled) {
        this._mountNeuralMachine().catch((err) => console.warn('[Workshop] Auto-mount machine note:', err.message));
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
            size: 0.9,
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
        const defaults = {
          renderMode: 'shaded-edges',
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
          machineEnabled: false,
          machineScale: 0.42
        };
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
        const marker = pathname.indexOf('/Workshop/') !== -1
          ? '/Workshop/'
          : (pathname.indexOf('/PleasureAndPain/') !== -1 ? '/PleasureAndPain/' : null);
        if (marker && origin) {
          const prefix = pathname.slice(0, pathname.indexOf(marker));
          return `${origin}${prefix}/${clean}`;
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
        ['PleasureAndPain', 'PleasureAndPain/src/PleasureAndPain.js']
      ];
      for (const [globalName, rel] of scripts) {
        if (typeof globalThis[globalName] === 'undefined') {
          await loadScript(this._resolveCrossAppUrl(rel));
        }
      }
    }
  async _mountNeuralMachine(feedbackEl) {
      if (!this.workshopScene || !this.app) return;
      if (feedbackEl) feedbackEl.textContent = 'Loading Pleasure & Pain machine...';
      await this._loadPleasureAndPainModules();
      if (this.destroyed) return;

      const scale = Number(this._workshopSettings.machineScale) || 0.42;
      this.workshopScene.setIslandPropVisible(true);

      let firstMount = false;
      if (!this._embeddedMachine) {
        firstMount = true;
        this._embeddedMachine = new PleasureAndPain();
        this._embeddedMachine.mountInto(this.app, this.workshopScene.root, {
          pos: [0, 0, 0],
          scale,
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
      this._embeddedMachine.setWorkshopRenderMode(this._workshopSettings.renderMode || 'shaded-edges');
      if (firstMount) {
        this.focusOnMachine(true);
      }
      if (feedbackEl) feedbackEl.textContent = 'Floor-standing Neural Machine mounted & centered.';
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
      // Keep studio lights off at low levels and gently capped when enabled so they never blow out the room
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
      this._wsOscDelta = new THREE.Vector3();
      this._wsOscPhase = 0;
      this._wsOscLastTime = 0;

      const offset = new THREE.Vector3();
      const forward = new THREE.Vector3();
      const right = new THREE.Vector3();
      const up = new THREE.Vector3();
      const oscDir = new THREE.Vector3();

      controls.update = () => {
        if (this._wsOscDelta.lengthSq() > 0) {
          camera.position.sub(this._wsOscDelta);
          this._wsOscDelta.set(0, 0, 0);
        }

        const res = origUpdate();

        const now = performance.now();
        const dtSec = this._wsOscLastTime ? Math.min(0.1, (now - this._wsOscLastTime) / 1000) : 0.016;
        this._wsOscLastTime = now;

        const st = this._workshopSettings;
        const amp = Number(st.oscillationRadius ?? 0.10);
        const spd = Number(st.oscillationSpeed ?? 0.32);

        if (st.oscillationEnabled && amp > 0.001) {
          this._wsOscPhase += dtSec * spd * Math.PI * 2 * 0.35;
          offset.copy(camera.position).sub(controls.target);
          const dist = offset.length();
          if (dist > 0.05) {
            forward.copy(offset).divideScalar(dist);
            right.crossVectors(camera.up, forward);
            if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
            else right.normalize();
            up.crossVectors(forward, right).normalize();

            const ox = Math.cos(this._wsOscPhase) * amp;
            const oy = Math.sin(this._wsOscPhase) * amp;
            oscDir.copy(forward).addScaledVector(right, ox).addScaledVector(up, oy).normalize();

            this._wsOscDelta.copy(oscDir).multiplyScalar(dist).sub(offset);
            camera.position.add(this._wsOscDelta);
            camera.lookAt(controls.target);
          }
        }
        return res;
      };

      this.cleanupFns.push(() => {
        if (this._wsOscDelta && this._wsOscDelta.lengthSq() > 0) {
          camera.position.sub(this._wsOscDelta);
          this._wsOscDelta.set(0, 0, 0);
        }
        controls.update = origUpdate;
        this._wsOscInstalled = false;
      });
    }

  focusOnMachine(repositionCamera = true) {
      if (!this.app?.controls || !this.app?.camera) return;
      if (this._embeddedMachine && this._embeddedMachine.machineRoot) {
        const mp = this._embeddedMachine.machineRoot.position;
        this.app.controls.target.set(mp.x, mp.y, mp.z);
        if (repositionCamera) {
          this.app.camera.position.set(mp.x + 2.55, mp.y + 0.55, mp.z + 2.05);
        }
        this.app.controls.update();
      }
    }

  async toggleGearsExhibit(forceState = null) {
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
        this._gearsExhibit.setRenderMode(this._workshopSettings.renderMode || 'shaded-edges');
        this._gearsExhibit.focusOnTable();
        return true;
      }
      this._gearsExhibit.unmount();
      return false;
    }

  _buildGearsUiSection(feedback) {
      const btnStyle = {
        padding: '4px 6px', fontSize: '10px', fontWeight: 'bold', cursor: 'pointer',
        background: '#1e293b', color: '#e2e8f0', border: '1px solid #334155', borderRadius: '3px'
      };
      const controlsWrap = makeElement('div', {
        style: { display: 'none', flexDirection: 'column', gap: '4px', marginTop: '5px' }
      });

      let lastNonZeroSpeed = 0.42;
      let isRunning = true;
      const speedSpan = makeElement('span', { style: { color: '#fbbf24', fontFamily: 'monospace' } }, '0.42');
      const speedSlider = makeElement('input', {
        type: 'range', min: '0', max: '1.50', step: '0.02', value: '0.42',
        style: { width: '100%', cursor: 'pointer', accentColor: '#fbbf24' },
        oninput: (e) => {
          const v = parseFloat(e.target.value);
          if (v > 0) { lastNonZeroSpeed = v; isRunning = true; }
          else { isRunning = false; }
          btnMotor.textContent = isRunning ? '⏸ Pause' : '▶ Run';
          speedSpan.textContent = v.toFixed(2);
          this._gearsExhibit?.setSpeed(v);
        }
      });

      const btnMotor = makeElement('button', {
        style: { ...btnStyle, flex: '1', background: '#2a2214', color: '#fde68a', borderColor: '#d97706' },
        onclick: () => {
          isRunning = !isRunning;
          const target = isRunning ? lastNonZeroSpeed : 0;
          speedSlider.value = String(target);
          speedSpan.textContent = target.toFixed(2);
          btnMotor.textContent = isRunning ? '⏸ Pause' : '▶ Run';
          this._gearsExhibit?.setSpeed(target);
        }
      }, '⏸ Pause');

      const teethChk = makeElement('input', {
        type: 'checkbox', id: 'wsGearsTeethOnly', checked: false,
        onchange: () => this._gearsExhibit?.setTeethOnly(teethChk.checked)
      });

      controlsWrap.append(
        makeElement('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#94a3b8' } }, [
          makeElement('span', {}, 'Motor Speed'), speedSpan
        ]),
        speedSlider,
        makeElement('div', { style: { display: 'flex', gap: '4px' } }, [
          btnMotor,
          makeElement('button', { style: { ...btnStyle, flex: '1' }, onclick: () => this._gearsExhibit?.zoomToMeshingTeeth() }, '🔍 Mesh'),
          makeElement('button', { style: { ...btnStyle, flex: '1' }, onclick: () => this._gearsExhibit?.focusOnTable() }, '📋 Table')
        ]),
        makeElement('div', { style: { display: 'flex', alignItems: 'center', fontSize: '10.5px', color: '#fde68a' } }, [
          teethChk,
          makeElement('label', { htmlFor: 'wsGearsTeethOnly', style: { marginLeft: '5px', cursor: 'pointer' } }, '🦷 Teeth-Only (Hide Table & Rig)')
        ])
      );

      const gearsChk = makeElement('input', {
        type: 'checkbox', id: 'wsGearsToggle', checked: false,
        onchange: async () => {
          try {
            const mounted = await this.toggleGearsExhibit(gearsChk.checked);
            controlsWrap.style.display = mounted ? 'flex' : 'none';
            if (!mounted) teethChk.checked = false;
            if (feedback) feedback.textContent = mounted ? 'Hypoid Gears mounted on island.' : 'Hypoid Gears unmounted.';
          } catch (err) {
            gearsChk.checked = false;
            controlsWrap.style.display = 'none';
            if (feedback) feedback.textContent = 'Gears error: ' + err.message;
          }
        }
      });

      return makeElement('div', {
        style: { marginBottom: '7px', padding: '5px 6px', background: '#11161f', border: '1px solid #45351e', borderRadius: '5px' }
      }, [
        makeElement('div', { style: { display: 'flex', alignItems: 'center' } }, [
          gearsChk,
          makeElement('label', { htmlFor: 'wsGearsToggle', style: { marginLeft: '5px', fontSize: '11px', fontWeight: 'bold', color: '#fbbf24', cursor: 'pointer' } }, '⚙ Mount Hypoid Gears on Island')
        ]),
        controlsWrap
      ]);
    }

  _isAncestryVisible(obj) {
      let cur = obj;
      while (cur) {
        if (cur.visible === false) return false;
        cur = cur.parent;
      }
      return true;
    }

  _highlightPickedObject(obj) {
      if (!obj || !obj.isMesh || !obj.material || !this.app?.THREE) return;
      if (obj.material.isShaderMaterial) return;

      if (obj.userData._hlRestoreTimer) {
        clearTimeout(obj.userData._hlRestoreTimer);
        obj.userData._hlRestoreTimer = null;
      } else {
        obj.userData._hlOrigMat = obj.material;
      }

      const orig = obj.userData._hlOrigMat;
      const tint = (m) => {
        if (!m || typeof m.clone !== 'function') return m;
        const c = m.clone();
        if (c.color) c.color.setHex(0x00f2fe);
        if (c.emissive) {
          c.emissive.setHex(0x00a8c8);
          c.emissiveIntensity = Math.max(0.85, c.emissiveIntensity || 0);
        }
        c.needsUpdate = true;
        return c;
      };

      const tempMat = Array.isArray(orig) ? orig.map(tint) : tint(orig);
      obj.material = tempMat;

      obj.userData._hlRestoreTimer = setTimeout(() => {
        if (obj.userData._hlOrigMat) {
          obj.material = obj.userData._hlOrigMat;
          delete obj.userData._hlOrigMat;
        }
        if (Array.isArray(tempMat)) tempMat.forEach((m) => m?.dispose?.());
        else tempMat?.dispose?.();
        obj.userData._hlRestoreTimer = null;
      }, 650);
    }

  _showPivotMarker(worldPt) {
      if (!this.app?.scene || !this.app?.THREE) return;
      const THREE = this.app.THREE;
      if (!this._pivotMarker) {
        const grp = new THREE.Group();
        const ringGeo = new THREE.RingGeometry(0.038, 0.056, 24);
        const mat = new THREE.MeshBasicMaterial({
          color: 0x00f2fe,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
          depthTest: false
        });
        const r1 = new THREE.Mesh(ringGeo, mat);
        const r2 = new THREE.Mesh(ringGeo, mat);
        r2.rotation.x = Math.PI / 2;
        const r3 = new THREE.Mesh(ringGeo, mat);
        r3.rotation.y = Math.PI / 2;
        grp.add(r1, r2, r3);
        grp.renderOrder = 999;
        grp.userData.isPivotMarker = true;
        grp.raycast = () => {};
        this._pivotMarker = grp;
        this.app.scene.add(grp);
        this.cleanupFns.push(() => {
          if (this._pivotMarker?.parent) this._pivotMarker.parent.remove(this._pivotMarker);
          ringGeo.dispose();
          mat.dispose();
          this._pivotMarker = null;
        });
      }
      this._pivotMarker.position.copy(worldPt);
      this._pivotMarker.scale.setScalar(1.0);
      this._pivotMarker.visible = true;
      this._pivotMarkerTimer = 1.3;
    }

  armSetDepth(forceState = null, feedbackEl = null) {
      const next = forceState === null ? !this._pivotArmed : Boolean(forceState);
      this._pivotArmed = next;
      const dom = this.app?.renderer?.domElement;
      if (dom) dom.style.cursor = next ? 'crosshair' : '';
      if (this._depthBtnEl) {
        this._depthBtnEl.style.background = next ? '#00f2fe' : '#0f2d38';
        this._depthBtnEl.style.color = next ? '#050811' : '#7dd3fc';
        this._depthBtnEl.textContent = next ? '🎯 Click 3D Object... (Esc)' : '🎯 Set View Depth (Pivot)';
      }
      const fb = feedbackEl || this._feedbackEl;
      if (fb) {
        fb.textContent = next
          ? 'Click any visible 3D object to set rotation depth (or Esc).'
          : 'View depth tool disarmed.';
      }
      return next;
    }

  _pickPivotFromClientXY(clientX, clientY) {
      const dom = this.app?.renderer?.domElement;
      const THREE = this.app?.THREE;
      if (!dom || !THREE || !this.app?.camera || !this.app?.controls) return false;

      const rect = dom.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      const rc = new THREE.Raycaster();
      rc.setFromCamera(ndc, this.app.camera);

      const hits = rc.intersectObjects(this.app.scene.children, true);
      const validHit = hits.find((h) =>
        h.object?.isMesh &&
        !h.object.userData?.isPivotMarker &&
        !h.object.material?.isShaderMaterial &&
        this._isAncestryVisible(h.object)
      );
      if (!validHit) return false;

      const pt = validHit.point;
      this._highlightPickedObject(validHit.object);
      this._showPivotMarker(pt);
      this._pivotAnim = {
        elapsed: 0,
        duration: 0.28,
        startTarget: this.app.controls.target.clone(),
        endTarget: pt.clone()
      };

      if (this._feedbackEl) {
        this._feedbackEl.textContent = `Pivot depth set: (${pt.x.toFixed(2)}, ${pt.y.toFixed(2)}, ${pt.z.toFixed(2)})`;
      }
      if (this._pivotArmed) {
        this.armSetDepth(false);
      }
      return true;
    }

  _buildRenderSection(st, feedback) {
      const renderModeSelect = makeElement('select', {
        style: {
          width: '100%', marginTop: '3px', background: '#0d1117', color: '#00f2fe',
          border: '1px solid #30363d', borderRadius: '4px', padding: '4px 6px',
          fontSize: '11px', fontFamily: 'monospace'
        },
        onchange: (e) => {
          const mode = e.target.value;
          st.renderMode = mode;
          this._saveSettings();
          this.workshopScene?.setRenderMode(mode);
          this._embeddedMachine?.setWorkshopRenderMode(mode);
          this._gearsExhibit?.setRenderMode(mode);
          feedback.textContent = 'View: ' + e.target.options[e.target.selectedIndex].text;
        }
      }, [
        makeElement('option', { value: 'shaded-edges' }, 'Shaded + Crisp Edges'),
        makeElement('option', { value: 'clay-edges' }, 'Clay Maquette + Edges'),
        makeElement('option', { value: 'wireframe-white' }, 'Wireframe (White BG, Hidden-Line)'),
        makeElement('option', { value: 'wireframe-dark' }, 'Wireframe (Dark BG, Hidden-Line)'),
        makeElement('option', { value: 'xray-white' }, 'X-Ray Wireframe (White BG)'),
        makeElement('option', { value: 'xray-dark' }, 'X-Ray Wireframe (Dark BG)'),
        makeElement('option', { value: 'shaded' }, 'Shaded Only (No Edges)')
      ]);
      renderModeSelect.value = st.renderMode || 'shaded-edges';

      return makeElement('div', { style: { marginBottom: '7px' } }, [
        makeElement('div', { style: { fontSize: '10px', color: '#8b949e', textTransform: 'uppercase', letterSpacing: '0.05em' } }, 'Render / Wireframe Mode'),
        renderModeSelect
      ]);
    }

  _buildCameraSection(st, layerChecks, feedback) {
      const applyPreset = (presetKey) => {
        if (!this.workshopScene || !this.app?.camera || !this.app?.controls) return;
        const p = this.workshopScene.getCameraPresets()[presetKey];
        if (!p) return;

        st.cameraPreset = presetKey;
        this.app.camera.position.set(p.pos[0], p.pos[1], p.pos[2]);
        this.app.controls.target.set(p.target[0], p.target[1], p.target[2]);
        this.app.controls.update();

        if (p.layers) {
          Object.entries(p.layers).forEach(([layerName, vis]) => {
            this.workshopScene.setLayerVisibility(layerName, vis);
            st.layers[layerName] = vis;
            if (layerChecks['layer_' + layerName]) layerChecks['layer_' + layerName].checked = vis;
          });
        }
        this._saveSettings();
        feedback.textContent = 'Camera: ' + p.label;
      };
      this._applyCameraPreset = applyPreset;

      const presetGrid = makeElement('div', {
        style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', marginTop: '3px' }
      });
      if (this.workshopScene) {
        Object.entries(this.workshopScene.getCameraPresets()).forEach(([key, p]) => {
          presetGrid.appendChild(makeElement('button', {
            style: {
              padding: '4px 5px', fontSize: '10.5px', cursor: 'pointer',
              background: '#161b22', color: '#e6edf3', border: '1px solid #30363d', borderRadius: '4px'
            },
            onclick: () => applyPreset(key)
          }, p.label));
        });
      }

      const depthBtn = makeElement('button', {
        title: 'Click any 3D object to set rotation depth (or hold Alt+Click anytime)',
        style: {
          display: 'block', width: '100%', marginTop: '5px', padding: '5px 6px',
          fontSize: '10.5px', fontWeight: 'bold', cursor: 'pointer',
          background: '#0f2d38', color: '#7dd3fc', border: '1px solid #38bdf866', borderRadius: '4px'
        },
        onclick: () => this.armSetDepth(null, feedback)
      }, '🎯 Set View Depth (Pivot)');
      this._depthBtnEl = depthBtn;

      return makeElement('div', { style: { marginBottom: '7px' } }, [
        makeElement('div', { style: { fontSize: '10px', color: '#8b949e', textTransform: 'uppercase', letterSpacing: '0.05em' } }, 'Camera Perspectives'),
        presetGrid,
        depthBtn
      ]);
    }

  _buildOpticsSection(st, feedback) {
      const studioChk = makeElement('input', { type: 'checkbox', id: 'wsStudioLights', checked: Boolean(st.studioLightsEnabled) });
      studioChk.onchange = () => {
        this.setStudioLightsEnabled(studioChk.checked);
        feedback.textContent = studioChk.checked ? 'Studio lights ON (slider-scaled)' : 'Studio lights OFF';
      };

      const lightVal = st.lightLevel !== undefined ? Number(st.lightLevel) : 0.45;
      const lightLabel = makeElement('span', { style: { color: '#fbbf24', fontFamily: 'monospace' } }, Math.round(lightVal * 100) + '%');
      const lightSlider = makeElement('input', {
        type: 'range', min: 0.0, max: 1.5, step: 0.05, value: lightVal,
        style: { width: '100%', cursor: 'pointer', marginTop: '2px', accentColor: '#fbbf24' },
        oninput: (e) => {
          const val = parseFloat(e.target.value);
          st.lightLevel = val;
          this._saveSettings();
          lightLabel.textContent = Math.round(val * 100) + '%';
          this.setWorkshopLightLevel(val);
        }
      });

      const fovVal = Number(st.fov) || 50;
      const fovLabel = makeElement('span', { style: { color: '#00f2fe', fontFamily: 'monospace' } }, fovVal + '°');
      const fovSlider = makeElement('input', {
        type: 'range', min: 35, max: 75, value: fovVal,
        style: { width: '100%', cursor: 'pointer', marginTop: '2px' },
        oninput: (e) => {
          const val = Number(e.target.value);
          st.fov = val;
          this._saveSettings();
          fovLabel.textContent = val + '°';
          if (this.app?.camera) {
            this.app.camera.fov = val;
            this.app.camera.updateProjectionMatrix();
          }
        }
      });

      const oscChk = makeElement('input', { type: 'checkbox', id: 'wsOscToggle', checked: Boolean(st.oscillationEnabled) });
      oscChk.onchange = () => {
        st.oscillationEnabled = oscChk.checked;
        this._saveSettings();
        if (st.oscillationEnabled && st.machineEnabled && this._embeddedMachine) {
          this.focusOnMachine(false);
        } else if (!st.oscillationEnabled && this._wsOscDelta?.lengthSq() > 0 && this.app?.camera && this.app?.controls) {
          this.app.camera.position.sub(this._wsOscDelta);
          this._wsOscDelta.set(0, 0, 0);
          this.app.camera.lookAt(this.app.controls.target);
        }
      };

      const oscAmpSpan = makeElement('span', { style: { color: '#a5f3fc', fontFamily: 'monospace' } }, Number(st.oscillationRadius ?? 0.10).toFixed(2));
      const oscAmpSlider = makeElement('input', {
        type: 'range', min: 0.02, max: 0.35, step: 0.01, value: st.oscillationRadius ?? 0.10,
        style: { width: '100%', cursor: 'pointer', marginTop: '2px' },
        oninput: (e) => {
          const v = parseFloat(e.target.value);
          st.oscillationRadius = v;
          oscAmpSpan.textContent = v.toFixed(2);
          this._saveSettings();
        }
      });

      const oscSpdSpan = makeElement('span', { style: { color: '#a5f3fc', fontFamily: 'monospace' } }, Number(st.oscillationSpeed ?? 0.32).toFixed(2));
      const oscSpdSlider = makeElement('input', {
        type: 'range', min: 0.1, max: 2.5, step: 0.05, value: st.oscillationSpeed ?? 0.32,
        style: { width: '100%', cursor: 'pointer', marginTop: '2px' },
        oninput: (e) => {
          const v = parseFloat(e.target.value);
          st.oscillationSpeed = v;
          oscSpdSpan.textContent = v.toFixed(2);
          this._saveSettings();
        }
      });

      return makeElement('div', { style: { marginBottom: '7px' } }, [
        makeElement('div', { style: { display: 'flex', alignItems: 'center', marginBottom: '4px', fontSize: '11px', color: '#fde68a' } }, [
          studioChk,
          makeElement('label', { htmlFor: 'wsStudioLights', style: { marginLeft: '5px', cursor: 'pointer' } }, '💡 Studio Lights (Upper Boost)')
        ]),
        makeElement('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', color: '#8b949e' } }, [
          makeElement('span', {}, 'Workshop Lights'), lightLabel
        ]),
        lightSlider,
        makeElement('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', color: '#8b949e', marginTop: '4px' } }, [
          makeElement('span', {}, 'Lens FOV'), fovLabel
        ]),
        fovSlider,
        makeElement('div', { style: { display: 'flex', alignItems: 'center', marginTop: '5px', fontSize: '11px', color: '#a5f3fc', fontWeight: 'bold' } }, [
          oscChk,
          makeElement('label', { htmlFor: 'wsOscToggle', style: { marginLeft: '5px', cursor: 'pointer' } }, '🌀 3D Camera Wobble')
        ]),
        makeElement('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#8b949e', marginTop: '2px' } }, [
          makeElement('span', {}, 'Wobble Circle Size'), oscAmpSpan
        ]),
        oscAmpSlider,
        makeElement('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#8b949e', marginTop: '2px' } }, [
          makeElement('span', {}, 'Wobble Speed'), oscSpdSpan
        ]),
        oscSpdSlider
      ]);
    }

  _buildMachineSection(st, feedback) {
      const machineQuickBtns = makeElement('div', {
        style: { display: st.machineEnabled ? 'flex' : 'none', gap: '4px', marginTop: '5px', flexWrap: 'wrap' }
      }, [
        makeElement('button', {
          style: { flex: '1', padding: '4px', fontSize: '10px', fontWeight: 'bold', background: '#ffdd00', color: '#111', border: 'none', borderRadius: '3px', cursor: 'pointer' },
          onclick: () => this._embeddedMachine?.triggerHighlightSequence()
        }, '⚡ Fire'),
        makeElement('button', {
          style: { flex: '1', padding: '4px', fontSize: '10px', fontWeight: 'bold', background: '#2ecc71', color: '#081c10', border: 'none', borderRadius: '3px', cursor: 'pointer' },
          onclick: () => this._embeddedMachine?.rewardPunish(true)
        }, '👍'),
        makeElement('button', {
          style: { flex: '1', padding: '4px', fontSize: '10px', fontWeight: 'bold', background: '#e74c3c', color: '#fff', border: 'none', borderRadius: '3px', cursor: 'pointer' },
          onclick: () => this._embeddedMachine?.rewardPunish(false)
        }, '👎'),
        makeElement('button', {
          style: { flex: '1.2', padding: '4px', fontSize: '10px', fontWeight: 'bold', background: '#1e3a5f', color: '#bae6fd', border: 'none', borderRadius: '3px', cursor: 'pointer' },
          onclick: () => this.focusOnMachine(true)
        }, '🎯 Focus')
      ]);

      const scaleSpan = makeElement('span', { style: { color: '#00f2fe', fontFamily: 'monospace' } }, Number(st.machineScale || 0.42).toFixed(2));
      const machineScaleSlider = makeElement('input', {
        type: 'range', min: 0.20, max: 0.70, step: 0.01, value: st.machineScale || 0.42,
        style: { width: '100%', cursor: 'pointer', marginTop: '2px' },
        oninput: (e) => {
          const val = parseFloat(e.target.value);
          st.machineScale = val;
          scaleSpan.textContent = val.toFixed(2);
          this._saveSettings();
          if (st.machineEnabled && this._embeddedMachine && this.workshopScene) {
            const placement = this.workshopScene.buildMachineCradle('floor-pedestal', val, this._embeddedMachine._getFrameDims());
            this._embeddedMachine.setMountTransform([placement.x, placement.y, placement.z], placement.scale);
          }
        }
      });

      const machineChk = makeElement('input', { type: 'checkbox', id: 'machineToggle', checked: Boolean(st.machineEnabled) });
      const machineLbl = makeElement('label', { htmlFor: 'machineToggle', style: { marginLeft: '5px', fontSize: '11px', fontWeight: 'bold', color: '#58d5ff', cursor: 'pointer' } }, 'Mount Floor-Standing Machine');
      machineChk.onchange = async () => {
        st.machineEnabled = machineChk.checked;
        this._saveSettings();
        if (machineChk.checked) {
          try {
            await this._mountNeuralMachine(feedback);
            machineQuickBtns.style.display = 'flex';
          } catch (err) {
            machineChk.checked = false;
            st.machineEnabled = false;
            this._saveSettings();
            feedback.textContent = 'Machine load error: ' + err.message;
          }
        } else {
          this._unmountNeuralMachine();
          machineQuickBtns.style.display = 'none';
          feedback.textContent = 'Neural Machine unmounted.';
        }
      };

      return makeElement('div', { style: { marginBottom: '7px', padding: '5px 6px', background: '#11161f', border: '1px solid #26384e', borderRadius: '5px' } }, [
        makeElement('div', { style: { display: 'flex', alignItems: 'center' } }, [machineChk, machineLbl]),
        makeElement('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#8b949e', marginTop: '4px' } }, [
          makeElement('span', {}, 'Floor Rig Scale'), scaleSpan
        ]),
        machineScaleSlider,
        machineQuickBtns
      ]);
    }

  _buildLayersSection(st, layerChecks, feedback) {
      const makeLayerToggle = (id, label, defaultVal, onChange) => {
        const chk = makeElement('input', { type: 'checkbox', id, checked: defaultVal });
        const lbl = makeElement('label', { htmlFor: id, style: { marginLeft: '5px', fontSize: '11px', cursor: 'pointer' } }, label);
        chk.onchange = () => onChange(chk.checked);
        layerChecks[id] = chk;
        return makeElement('div', { style: { display: 'flex', alignItems: 'center', marginTop: '3px' } }, [chk, lbl]);
      };

      const autoCutChk = makeElement('input', { type: 'checkbox', id: 'autoCutToggle', checked: st.autoCutaway !== false });
      autoCutChk.onchange = () => {
        st.autoCutaway = autoCutChk.checked;
        this._saveSettings();
        if (!st.autoCutaway && this.workshopScene) {
          Object.entries(st.layers).forEach(([k, v]) => this.workshopScene.setLayerVisibility(k, v !== false));
        }
      };

      const btnHalfRoom = makeElement('button', {
        style: {
          display: 'block', width: '100%', padding: '4px', marginTop: '5px', marginBottom: '3px',
          fontSize: '10.5px', cursor: 'pointer', background: '#1c2533', color: '#cbd5e1',
          border: '1px solid #334155', borderRadius: '4px'
        },
        onclick: () => {
          const hide = st.layers.frontWall !== false || st.layers.rightWall !== false || st.layers.ceiling !== false;
          const nextVal = !hide;
          ['frontWall', 'rightWall', 'ceiling'].forEach((k) => {
            st.layers[k] = nextVal;
            this.workshopScene?.setLayerVisibility(k, nextVal);
            if (layerChecks['layer_' + k]) layerChecks['layer_' + k].checked = nextVal;
          });
          this._saveSettings();
          feedback.textContent = nextVal ? 'All walls restored.' : 'Half-room cutaway ON.';
        }
      }, 'Toggle Half-Room (Front/Right/Roof)');

      return makeElement('div', { style: { marginBottom: '7px', padding: '5px 6px', background: '#11161f', border: '1px solid #263042', borderRadius: '5px' } }, [
        makeElement('div', { style: { fontSize: '10px', color: '#8b949e', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '2px' } }, 'Walls & Layers'),
        makeElement('div', { style: { display: 'flex', alignItems: 'center', marginBottom: '2px' } }, [
          autoCutChk,
          makeElement('label', { htmlFor: 'autoCutToggle', style: { marginLeft: '5px', fontSize: '11px', color: '#7dd3fc', fontWeight: '600', cursor: 'pointer' } }, 'Auto-Hide Blocking Walls')
        ]),
        btnHalfRoom,
        makeLayerToggle('layer_quirkyProps', 'Quirky Lab Clutter & Props', st.layers.quirkyProps !== false, (v) => { st.layers.quirkyProps = v; this._saveSettings(); this.workshopScene?.setLayerVisibility('quirkyProps', v); }),
        makeLayerToggle('layer_ceiling', 'Ceiling & Wood Beams', st.layers.ceiling !== false, (v) => { st.layers.ceiling = v; this._saveSettings(); this.workshopScene?.setLayerVisibility('ceiling', v); }),
        makeLayerToggle('layer_frontWall', 'Front Wall & Loft (+Z)', st.layers.frontWall !== false, (v) => { st.layers.frontWall = v; this._saveSettings(); this.workshopScene?.setLayerVisibility('frontWall', v); }),
        makeLayerToggle('layer_backWall', 'Back Wall & Window (-Z)', st.layers.backWall !== false, (v) => { st.layers.backWall = v; this._saveSettings(); this.workshopScene?.setLayerVisibility('backWall', v); }),
        makeLayerToggle('layer_leftWall', 'Left Wall & Rack (-X)', st.layers.leftWall !== false, (v) => { st.layers.leftWall = v; this._saveSettings(); this.workshopScene?.setLayerVisibility('leftWall', v); }),
        makeLayerToggle('layer_rightWall', 'Right Wall & Door (+X)', st.layers.rightWall !== false, (v) => { st.layers.rightWall = v; this._saveSettings(); this.workshopScene?.setLayerVisibility('rightWall', v); }),
        makeLayerToggle('layer_skyline', 'Distant Skyline', st.layers.skyline !== false, (v) => { st.layers.skyline = v; this._saveSettings(); this.workshopScene?.setLayerVisibility('skyline', v); }),
        makeLayerToggle('layer_glass', 'Window Glass Panes', st.layers.glass !== false, (v) => { st.layers.glass = v; this._saveSettings(); this.workshopScene?.setLayerVisibility('glass', v); }),
        makeLayerToggle('gridToggle', 'Reference Floor Grid', Boolean(st.showGrid), (v) => { st.showGrid = v; this._saveSettings(); if (this.grid) this.grid.visible = v; })
      ]);
    }

  _buildAdvancedSection(feedback) {
      const thickLineChk = makeElement('input', { type: 'checkbox', id: 'thickLineToggle', checked: false });
      thickLineChk.onchange = () => {
        if (this.thickLine) {
          this.thickLine.visible = thickLineChk.checked;
          feedback.textContent = thickLineChk.checked ? 'Thick line ON' : 'Thick line OFF';
        }
      };
      const raycastChk = makeElement('input', { type: 'checkbox', id: 'raycastToggle', checked: false });
      raycastChk.onchange = () => {
        this._userHoverEnabled = raycastChk.checked;
        this.raycastingEnabled = raycastChk.checked && (!this._cadToolsLoaded || this._activeCadTool === 'orbit');
        feedback.textContent = this.raycastingEnabled ? 'Hover ON' : 'Hover OFF';
        if (!this.raycastingEnabled && this.intersected) {
          this._unhighlight(this.intersected);
          this.intersected = null;
        }
      };

      const deltaReadout = makeElement('div', {
        style: {
          marginTop: '4px', padding: '4px 6px', background: '#11161f', border: '1px solid #263042',
          borderRadius: '4px', fontFamily: 'monospace', fontSize: '10px', color: '#00f2fe', textAlign: 'center', display: 'none'
        }
      }, 'DX: 0.00  DY: 0.00');

      const btnStyle = { padding: '2px 5px', fontSize: '10px', cursor: 'pointer', fontFamily: 'monospace' };
      const btnKeys = makeElement('button', {
        style: { ...btnStyle, color: '#10b981' },
        onclick: () => {
          if (!this._accuDrawSlice) return;
          const next = !this._accuDrawSlice.isKeyboardEnabled();
          this._accuDrawSlice.setKeyboardEnabled(next);
          btnKeys.textContent = next ? '⌨️ Keys:ON' : '⌨️ Keys:OFF';
          btnKeys.style.color = next ? '#10b981' : '#888';
        }
      }, '⌨️ Keys:ON');

      const btnHud = makeElement('button', {
        style: btnStyle,
        onclick: () => {
          if (!this._accuDrawSlice) return;
          this._accuDrawUiVisible = !this._accuDrawUiVisible;
          this._accuDrawSlice.setUiVisible(this._accuDrawUiVisible);
          btnHud.style.color = this._accuDrawUiVisible ? '#00f2fe' : '';
        }
      }, 'HUD');

      const touchTray = makeElement('div', {
        style: { display: 'none', marginTop: '4px', padding: '6px', background: '#0e131d', border: '1px solid #263042', borderRadius: '5px' }
      });
      const btnPhone = makeElement('button', {
        style: btnStyle,
        onclick: async () => {
          if (!this._accuDrawSlice) return;
          if (touchTray.style.display !== 'none') { touchTray.style.display = 'none'; return; }
          btnPhone.textContent = '⏳';
          try {
            await this._accuDrawSlice.loadTouchController(touchTray);
            touchTray.style.display = 'block';
          } finally { btnPhone.textContent = '📱'; }
        }
      }, '📱');

      const accuStrip = makeElement('div', { style: { display: 'none', flexDirection: 'column', gap: '4px', marginTop: '5px' } }, [
        makeElement('div', { style: { display: 'flex', justifyContent: 'center', gap: '3px', flexWrap: 'wrap' } }, [
          makeElement('button', { style: btnStyle, onclick: () => this._accuDrawSlice?.setPlane('top') }, 'T'),
          makeElement('button', { style: btnStyle, onclick: () => this._accuDrawSlice?.setPlane('front') }, 'F'),
          makeElement('button', { style: btnStyle, onclick: () => this._accuDrawSlice?.setPlane('side') }, 'S'),
          makeElement('button', { style: btnStyle, onclick: () => this._accuDrawSlice?.setPlane('view') }, 'V'),
          makeElement('button', { style: btnStyle, onclick: () => this._accuDrawSlice?.logic?.switchMode() }, 'Space')
        ]),
        makeElement('div', { style: { display: 'flex', justifyContent: 'center', gap: '3px', flexWrap: 'wrap' } }, [
          makeElement('button', { style: btnStyle, onclick: () => this._accuDrawSlice?.logic?.handleSmartLock() }, 'L'),
          makeElement('button', { style: btnStyle, onclick: () => { const pt = this._accuDrawSlice?.adapter?.getLastWorldPoint(); if (pt) this._accuDrawSlice.setOrigin(pt); } }, 'G'),
          btnHud, btnKeys, btnPhone
        ]),
        deltaReadout, touchTray
      ]);

      const toolsStrip = makeElement('div', {
        style: { display: 'none', flexDirection: 'column', gap: '5px', marginTop: '6px', padding: '6px', background: '#141923', border: '1px solid #2b3545', borderRadius: '5px' }
      });
      const navModeSelect = makeElement('select', {
        style: { width: '100%', background: '#0d1117', color: '#38bdf8', border: '1px solid #30363d', borderRadius: '3px', padding: '3px 4px', fontSize: '10px', fontFamily: 'monospace' },
        onchange: (e) => this._accuDrawSlice?.setViewMode(e.target.value)
      }, [
        makeElement('option', { value: 'smart-drag', selected: true }, 'Nav: Click=Draw | L-Drag=Orbit'),
        makeElement('option', { value: 'middle-right' }, 'Nav: R-Drag=Orbit | Mid=Pan'),
        makeElement('option', { value: 'modifiers' }, 'Nav: Alt+Drag=Orbit | Shift=Pan')
      ]);

      const ensureAccuDrawLoaded = async () => {
        if (this._accuDrawSlice) return true;
        btnAccuDraw.textContent = '⏳ Loading...';
        try {
          const extraContainers = this.controlsDialog?.element
            ? [this.controlsDialog.element]
            : (this._inlineControlsEl ? [this._inlineControlsEl] : []);
          this._accuDrawSlice = await this.app.loadAccuDraw({
            size: 0.9, center: [0, 0.02, 0], showUi: false,
            keyboard: this.env?.keyboard !== false, snapping: true,
            viewMode: this.env?.viewMode || navModeSelect.value || 'smart-drag',
            wheelZoomMode: (this.env && (this.env.inlineUi || this.env.uiContainer)) ? 'when-focused' : 'always',
            keyboardContainer: this.rootElement, extraContainers,
            onMotion: (delta, logic) => {
              if (!delta) return;
              deltaReadout.textContent = logic.mode === 'polar'
                ? `D:${delta.dist.toFixed(2)} ∠:${delta.angle.toFixed(1)}°`
                : `DX:${delta.x.toFixed(2)} DY:${delta.y.toFixed(2)}`;
            }
          });
          accuStrip.style.display = 'flex';
          deltaReadout.style.display = 'block';
          btnAccuDraw.textContent = '🧭 Unload AccuDraw';
          return true;
        } catch (err) {
          btnAccuDraw.textContent = '🧭 Load AccuDraw';
          feedback.textContent = 'AccuDraw unavailable: ' + err.message;
          return false;
        }
      };

      const toolButtonsMap = {};
      const selectTool = async (toolId) => {
        if (toolId !== 'orbit' && !(await ensureAccuDrawLoaded())) return;
        this._activeCadTool = toolId;
        if (this._accuDrawSlice) await this._accuDrawSlice.setTool(toolId);
        this.raycastingEnabled = this._userHoverEnabled && (toolId === 'orbit');
        if (!this.raycastingEnabled && this.intersected) {
          this._unhighlight(this.intersected);
          this.intersected = null;
        }
        Object.entries(toolButtonsMap).forEach(([k, b]) => {
          const active = k === toolId;
          b.style.background = active ? '#00f2fe' : '#1f2937';
          b.style.color = active ? '#050811' : '#e2e8f0';
        });
      };

      const toolGrid = makeElement('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '3px' } });
      [['orbit', '🖱️ Orbit'], ['rectangle', 'Rect'], ['path', 'Path'], ['curve', 'Curve'], ['circle', 'Circle'], ['arc', 'Arc'], ['capsule', 'Capsule'], ['move', 'Move'], ['rotate', 'Rotate'], ['scale', 'Scale'], ['delete', 'Delete']].forEach(([id, label]) => {
        const b = makeElement('button', {
          style: { padding: '3px 4px', fontSize: '10px', cursor: 'pointer', borderRadius: '3px', border: '1px solid #374151', background: '#1f2937', color: '#e2e8f0', fontFamily: 'monospace' },
          onclick: () => selectTool(id)
        }, label);
        toolButtonsMap[id] = b;
        toolGrid.appendChild(b);
      });
      toolsStrip.append(toolGrid, navModeSelect);
      this._ensureAccuDrawLoaded = ensureAccuDrawLoaded;
      this._selectCadTool = selectTool;

      const btnAccuDraw = makeElement('button', {
        style: { display: 'block', margin: '6px auto 0', width: '100%', padding: '4px 6px', fontSize: '11px', cursor: 'pointer' },
        onclick: async () => {
          if (this._accuDrawSlice) {
            this._accuDrawSlice.destroy();
            this._accuDrawSlice = null; this._cadToolsLoaded = false; this._activeCadTool = 'orbit';
            accuStrip.style.display = 'none'; deltaReadout.style.display = 'none'; toolsStrip.style.display = 'none';
            btnAccuDraw.textContent = '🧭 Load AccuDraw'; btnTools.textContent = '🛠️ CAD Tools';
            return;
          }
          await ensureAccuDrawLoaded();
        }
      }, '🧭 Load AccuDraw');

      const btnTools = makeElement('button', {
        style: { display: 'block', margin: '5px auto 0', width: '100%', padding: '4px 6px', fontSize: '11px', cursor: 'pointer' },
        onclick: async () => {
          if (this._cadToolsLoaded) {
            const showing = toolsStrip.style.display !== 'none';
            toolsStrip.style.display = showing ? 'none' : 'flex';
            await selectTool(showing ? 'orbit' : (this._activeCadTool === 'orbit' ? 'rectangle' : this._activeCadTool));
            btnTools.textContent = showing ? '🛠️ Show CAD Tools' : '🛠️ Hide CAD Tools';
            return;
          }
          this._cadToolsLoaded = true; toolsStrip.style.display = 'flex'; btnTools.textContent = '🛠️ Hide CAD Tools';
          await selectTool('rectangle');
        }
      }, '🛠️ CAD Tools (Lazy)');

      const dropZone = makeElement('div', {
        id: 'drop-zone',
        style: { border: '2px dashed #555', borderRadius: '5px', padding: '7px', textAlign: 'center', marginTop: '6px', color: '#888', fontSize: '10.5px' }
      }, 'Drop .glb file here');
      dropZone.ondragover = (e) => { e.preventDefault(); dropZone.style.backgroundColor = '#333'; };
      dropZone.ondragleave = () => { dropZone.style.backgroundColor = 'transparent'; };
      dropZone.ondrop = (e) => {
        e.preventDefault(); dropZone.style.backgroundColor = 'transparent';
        const file = e.dataTransfer.files[0];
        if (file && file.name.toLowerCase().endsWith('.glb')) this._loadGLB(file, feedback);
        else feedback.textContent = 'Please drop a .glb file.';
      };

      return makeElement('details', { style: { marginTop: '4px', fontSize: '11px' } }, [
        makeElement('summary', { style: { cursor: 'pointer', color: '#8b949e', userSelect: 'none' } }, 'Advanced / CAD / GLB'),
        makeElement('div', { style: { paddingTop: '4px' } }, [
          makeElement('div', { style: { marginTop: '4px', display: 'flex', alignItems: 'center' } }, [raycastChk, makeElement('label', { htmlFor: 'raycastToggle', style: { marginLeft: '4px', fontSize: '11px', cursor: 'pointer' } }, 'Enable hover highlight')]),
          makeElement('div', { style: { marginTop: '4px', display: 'flex', alignItems: 'center' } }, [thickLineChk, makeElement('label', { htmlFor: 'thickLineToggle', style: { marginLeft: '4px', fontSize: '11px', cursor: 'pointer' } }, 'Show thick line')]),
          makeElement('button', { style: { display: 'block', margin: '4px auto 0', width: '100%', padding: '4px', cursor: 'pointer', fontSize: '11px' }, onclick: () => { this._assignColorsRandomly(); feedback.textContent = 'Accent colors updated.'; } }, 'Randomize Accent Colors'),
          makeElement('button', { style: { display: 'block', margin: '4px auto 0', width: '100%', padding: '4px', cursor: 'pointer', fontSize: '11px', background: '#2b1b1d', color: '#f88', border: '1px solid #553035', borderRadius: '4px' }, onclick: () => { try { localStorage.removeItem(this._storageKey); } catch (e) {} this._workshopSettings = this._loadSavedSettings(); feedback.textContent = 'Cleared saved Workshop settings.'; } }, 'Reset Saved Workshop Defaults'),
          btnAccuDraw, accuStrip, btnTools, toolsStrip, dropZone
        ])
      ]);
    }
}

globalThis.Workshop = Workshop;
window.Workshop = Workshop;
if (typeof module !== "undefined" && module.exports) module.exports = Workshop;
