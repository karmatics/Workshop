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
        this.workshopScene.buildStudioTeacups?.(this.env, (p) => this._resolveCrossAppUrl(p))
          .then(() => this._propStudio?.registerBuiltInAdapters?.())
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

          const makeGroup = (title, children, open = false, accent = '#7dd3fc') =>
            makeElement('details', { open, style: { marginBottom: '6px', padding: '4px 6px', background: '#11161f', border: '1px solid #263042', borderRadius: '5px' } }, [
              makeElement('summary', { style: { cursor: 'pointer', fontSize: '11px', fontWeight: 'bold', color: accent, userSelect: 'none' } }, title),
              makeElement('div', { style: { paddingTop: '5px' } }, children)
            ]);

          const exportBtn = makeElement('button', {
            style: {
              display: 'block', width: '100%', padding: '6px', marginTop: '6px',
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

          const studioRow = makeElement('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', marginBottom: '6px' } }, [
            makeElement('button', {
              style: {
                padding: '6px 4px', fontSize: '10.5px', fontWeight: 'bold', cursor: 'pointer',
                background: '#164e63', color: '#cffafe', border: '1px solid #22d3ee', borderRadius: '4px'
              },
              onclick: async () => {
                const ps = await this._ensurePropStudio();
                ps?.openDialog();
              }
            }, '🧰 Props'),
            makeElement('button', {
              style: {
                padding: '6px 4px', fontSize: '10.5px', fontWeight: 'bold', cursor: 'pointer',
                background: '#0f3d4c', color: '#67e8f9', border: '1px solid #22d3ee', borderRadius: '4px'
              },
              onclick: async () => {
                const gi = await this._ensureGlbInspector();
                gi?.openDialog(this.env);
              }
            }, '📏 GLB Specs'),
            makeElement('button', {
              style: {
                padding: '6px 4px', fontSize: '10.5px', fontWeight: 'bold', cursor: 'pointer',
                background: '#0f2942', color: '#93c5fd', border: '1px solid #38bdf8', borderRadius: '4px'
              },
              onclick: async () => {
                const bus = await this._ensurePluginBus();
                bus?.openDialog();
              }
            }, '🧩 Patchbay'),
            makeElement('button', {
              style: {
                padding: '6px 4px', fontSize: '10.5px', fontWeight: 'bold', cursor: 'pointer',
                background: '#312e81', color: '#e0e7ff', border: '1px solid #818cf8', borderRadius: '4px'
              },
              title: 'Copy Mic Dictation + Gears + MIDI + Human + GLB Scene JSON for LLM',
              onclick: () => this.copyLlmBundleToClipboard()
            }, '📋 LLM JSON')
          ]);

          const opticsSection = this._buildOpticsSection(st, feedback);
          const renderSection = this._buildRenderSection(st, feedback);
          const cameraSection = this._buildCameraSection(st, layerChecks, feedback);
          const layersSection = this._buildLayersSection(st, layerChecks, feedback);

          const content = makeElement('div', {}, [
            makeGroup('💡 Lighting & Render Mode', [opticsSection, renderSection], true, '#fbbf24'),
            makeGroup('🎛️ MIX-101 MIDI & 🎙️ Mic', [this._buildMidiAndMicSection(feedback)], true, '#84cc16'),
            makeGroup('🧍 Humans & Robotic Body', [this._buildHumanUiSection(feedback)], true, '#a5b4fc'),
            makeGroup('🧩 Exhibits & Lego Plug-ins', [
              this._buildMachineSection(st, feedback),
              this._buildGearsUiSection(feedback),
              studioRow
            ], true, '#7dd3fc'),
            makeGroup('📷 Camera & View Depth', [cameraSection], false, '#93c5fd'),
            makeGroup('🧱 Walls, Layers & Snapshot', [layersSection, exportBtn], false, '#cbd5e1'),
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
              size: [268, 'auto'],
              position: [16, 20],
              onGeometryChange: () => {}
            });
          }

          this._ensurePropStudio();
          this._ensurePluginBus();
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

          this._ensureControlRouter?.();

          const hasAncestor = (obj, ancestor) => {
            let cur = obj;
            while (cur) {
              if (cur === ancestor) return true;
              cur = cur.parent;
            }
            return false;
          };

          const pickFrontmostHit = (clientX, clientY) => {
            const rect = dom.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0 || !this.app?.camera) return null;
            const ndc = new THREE.Vector2(
              ((clientX - rect.left) / rect.width) * 2 - 1,
              -((clientY - rect.top) / rect.height) * 2 + 1
            );
            const rc = new THREE.Raycaster();
            rc.setFromCamera(ndc, this.app.camera);

            const hits = rc.intersectObjects(this.app.scene.children, true);
            for (const h of hits) {
              const o = h.object;
              if (!o || !o.isMesh || !this._isAncestryVisible(o)) continue;
              if (
                o.userData?.isPivotMarker ||
                o.userData?.isGlass ||
                o.userData?.isDjActivityRing ||
                o.userData?.isInspectorHelper ||
                o.userData?.isInspectorOverlay ||
                o.userData?.isCompassPart
              ) continue;

              let inGizmo = false;
              let p = o;
              while (p) {
                if (
                  p.name === 'HumanRotationGizmo' ||
                  p.name === 'WorkshopHumanJointGizmo' ||
                  p.name === 'WorkshopObjectAxisGizmo' ||
                  p.name === 'WorkshopTargetIndicators'
                ) {
                  inGizmo = true;
                  break;
                }
                p = p.parent;
              }
              if (inGizmo) continue;

              return h;
            }
            return null;
          };

          const findTeacup = (obj) => {
            let cur = obj;
            while (cur) {
              if (cur.userData?.teacupInstance) return cur.userData.teacupInstance;
              cur = cur.parent;
            }
            return null;
          };

          const findHumanAncestor = (obj) => {
            let cur = obj;
            while (cur) {
              if (cur.userData?.humanInstance) return cur.userData.humanInstance;
              cur = cur.parent;
            }
            return null;
          };

          const isWallOrFloor = (obj) => {
            const g = this.workshopScene?.groups;
            if (!g) return false;
            return (
              obj.parent === g.floor ||
              obj.parent === g.backWall ||
              obj.parent === g.leftWall ||
              obj.parent === g.rightWall ||
              obj.parent === g.frontWall ||
              obj.parent === g.ceiling ||
              obj.parent === g.skyline
            );
          };

          const onControlsStart = () => {
            this._camFlyAnim = null;
          };
          if (this.app.controls) {
            this.app.controls.addEventListener('start', onControlsStart);
          }

          let downPos = null;
          let draggingDj = false;
          let draggingLuxo = null;
          let draggingChair = null;

          const showLampBar = () => {
            const rig = this.workshopScene?._luxoRig;
            this._selectedRoomObj = rig?.group || null;
            this._showContextBar({
              title: '💡 Red Luxo Lamp (Drag head or use 3 Encoders)',
              onZoom: () => rig?.group && this.flyToObject(rig.group, { cameraHint: { dir: [0.65, 0.45, 0.72], distance: 0.90 } }),
              onCenter: () => rig?.group && this._pickPivotFromClientXY(downPos?.x || window.innerWidth * 0.5, downPos?.y || window.innerHeight * 0.5),
              midiLabel: '🎛️ MIDI Lamp',
              onMidi: () => this.autoSummonMidiForTarget('lamp', 'operator_desk'),
              extras: [
                { label: '💡 Room Lights', onClick: () => this.autoSummonMidiForTarget('lights', 'operator_desk') },
                { label: this.workshopScene?._deskLampOn !== false ? '💡 Turn Off' : '💡 Turn On', onClick: () => { this.workshopScene?.setDeskLampOn?.(!(this.workshopScene._deskLampOn !== false)); showLampBar(); } },
                { label: '↺ Reset Bend', onClick: () => { if (rig) { this.workshopScene.poseLuxoLamp(rig.defaults); this._syncTargetColorsAndIndicators(); } } }
              ]
            });
          };

          const showChairBar = (entry) => {
            if (!entry) return;
            this._selectedRoomObj = entry.group;
            this._showContextBar({
              title: `🪑 Office Chair (${Math.round(entry.chairRig?.swivelDeg || 0)}°, ${Math.round((entry.chairRig?.lift || 0) * 100)}cm)`,
              onZoom: () => this.flyToObject(entry.group, { cameraHint: { dir: [0.72, 0.38, 0.65], distance: 1.55, targetOffset: [0, 0.55, 0] } }),
              onCenter: () => this._pickPivotFromClientXY(window.innerWidth * 0.5, window.innerHeight * 0.5),
              midiLabel: '🎛️ MIDI Chair',
              onMidi: () => this.autoSummonMidiForTarget('chair', this._djSocketKey || 'desk_right_wing'),
              extras: [
                { label: '↺ Swivel +45°', onClick: () => { this._glbInspector?.setChairPose(entry, { swivelDeg: (entry.chairRig?.swivelDeg || 0) + 45 }); this._syncTargetColorsAndIndicators(); showChairBar(entry); } },
                { label: '⬆ Up', onClick: () => { this._glbInspector?.setChairPose(entry, { lift: (entry.chairRig?.lift || 0) + 0.05 }); this._syncTargetColorsAndIndicators(); showChairBar(entry); } },
                { label: '⬇ Down', onClick: () => { this._glbInspector?.setChairPose(entry, { lift: (entry.chairRig?.lift || 0) - 0.05 }); this._syncTargetColorsAndIndicators(); showChairBar(entry); } },
                { label: '📏 Recon JSON', onClick: () => this._glbInspector?.openDialog(this.env) }
              ]
            });
          };

          const onPointerDown = (e) => {
            if (e.button !== 0) return;
            if (this._cadToolsLoaded && this._activeCadTool !== 'orbit') return;
            downPos = { x: e.clientX, y: e.clientY };

            if (this._flyInspectArmed || this._pivotArmed || this._pendingGroupSource) return;

            const frontHit = pickFrontmostHit(e.clientX, e.clientY);
            if (!frontHit) return;

            const hitObj = frontHit.object;

            if (
              this._djController &&
              this._djController.viewMode !== '2d' &&
              hitObj.userData?.controlId &&
              this._djController.interactiveMeshes?.includes(hitObj)
            ) {
              if (this._djController.handlePointerDown(frontHit, e.clientX, e.clientY, {
                camera: this.app.camera,
                scene: this.app.scene,
                domElement: dom
              })) {
                draggingDj = true;
                if (this.app.controls) this.app.controls.enabled = false;
                return;
              }
            }

            const luxoRig = this.workshopScene?._luxoRig;
            if (luxoRig?.group && luxoRig.group.visible && hasAncestor(hitObj, luxoRig.group)) {
              const camDir = new THREE.Vector3();
              this.app.camera.getWorldDirection(camDir);
              const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camDir, frontHit.point);
              if (luxoRig.selRingMat) luxoRig.selRingMat.visible = true;
              draggingLuxo = {
                part: hitObj.userData.luxoPart || 'head',
                plane,
                startX: e.clientX,
                startY: e.clientY,
                hasDragged: false,
                startState: { ...luxoRig.state }
              };
              if (this.app.controls) this.app.controls.enabled = false;
              return;
            }

            const chairEntry = this._glbInspector?.entries?.get('officechair');
            if (chairEntry?.chairRig && chairEntry.group?.visible && hasAncestor(hitObj, chairEntry.group)) {
              draggingChair = {
                entry: chairEntry,
                part: hitObj.userData.chairPart || 'top',
                startX: e.clientX,
                startY: e.clientY,
                hasDragged: false,
                startSwivel: chairEntry.chairRig.swivelDeg,
                startLift: chairEntry.chairRig.lift,
                floorPlane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
                startHit: frontHit.point.clone(),
                startPos: { x: chairEntry.state.x, z: chairEntry.state.z }
              };
              if (this.app.controls) this.app.controls.enabled = false;
              return;
            }
          };

          const onPointerMove = (event) => {
            if (draggingDj && this._djController) {
              this._djController.handlePointerMove(event.clientX, event.clientY, {
                camera: this.app.camera,
                domElement: dom
              });
              return;
            }

            if (draggingLuxo && this.workshopScene?._luxoRig) {
              const dx = event.clientX - draggingLuxo.startX;
              const dy = event.clientY - draggingLuxo.startY;
              if (!draggingLuxo.hasDragged && dx * dx + dy * dy > 16) {
                draggingLuxo.hasDragged = true;
              }
              if (draggingLuxo.hasDragged) {
                if (event.shiftKey || draggingLuxo.part === 'base') {
                  this.workshopScene.poseLuxoLamp({
                    swivel: draggingLuxo.startState.swivel + dx * 0.014,
                    headPitch: draggingLuxo.startState.headPitch + dy * 0.014
                  });
                } else {
                  const rect = dom.getBoundingClientRect();
                  const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
                  const rc = new THREE.Raycaster();
                  rc.setFromCamera(ndc, this.app.camera);
                  const pt = new THREE.Vector3();
                  if (rc.ray.intersectPlane(draggingLuxo.plane, pt)) {
                    this.workshopScene.solveLuxoIK(pt);
                  }
                }
                if (this._djTargetId === 'lamp') {
                  this._syncTargetColorsAndIndicators();
                }
                if (this._feedbackEl) {
                  const R2D = 180 / Math.PI;
                  const s = this.workshopScene._luxoRig.state;
                  this._feedbackEl.textContent = `💡 Luxo IK: swivel ${Math.round(s.swivel * R2D)}° • shoulder ${Math.round(s.shoulder * R2D)}° • elbow ${Math.round(s.elbow * R2D)}°`;
                }
              }
              return;
            }

            if (draggingChair && this._glbInspector) {
              const dx = event.clientX - draggingChair.startX;
              const dy = event.clientY - draggingChair.startY;
              if (!draggingChair.hasDragged && dx * dx + dy * dy > 16) {
                draggingChair.hasDragged = true;
              }
              if (draggingChair.hasDragged) {
                const entry = draggingChair.entry;
                if (draggingChair.part === 'base' || event.shiftKey) {
                  const rect = dom.getBoundingClientRect();
                  const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
                  const rc = new THREE.Raycaster();
                  rc.setFromCamera(ndc, this.app.camera);
                  const pt = new THREE.Vector3();
                  if (rc.ray.intersectPlane(draggingChair.floorPlane, pt)) {
                    const ox = pt.x - draggingChair.startHit.x;
                    const oz = pt.z - draggingChair.startHit.z;
                    entry.state.x = Math.max(-3.3, Math.min(3.3, draggingChair.startPos.x + ox));
                    entry.state.z = Math.max(-2.6, Math.min(2.6, draggingChair.startPos.z + oz));
                    this._glbInspector._applyTransform(entry);
                    this._glbInspector._syncUi?.();
                  }
                } else {
                  const nextSwivel = draggingChair.startSwivel + dx * 0.70;
                  const nextLift = draggingChair.startLift - dy * 0.0024;
                  const res = this._glbInspector.setChairPose(entry, { swivelDeg: nextSwivel, lift: nextLift });
                  this._glbInspector._syncUi?.();
                  if (res && this._feedbackEl) {
                    this._feedbackEl.textContent = `🪑 Chair: Swivel ${Math.round(res.swivelDeg)}° • Height ${res.lift >= 0 ? '+' : ''}${Math.round(res.lift * 100)} cm (drag base or Shift to roll)`;
                  }
                }
                if (this._djTargetId === 'chair') {
                  this._syncTargetColorsAndIndicators();
                }
              }
              return;
            }

            if (!this.raycastingEnabled) return;
            const rect = dom.getBoundingClientRect();
            this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
          };

          const onDblClick = (e) => {
            if (!this.app?.camera || !this.workshopScene?.root) return;
            if (this._cadToolsLoaded && this._activeCadTool !== 'orbit') return;
            const frontHit = pickFrontmostHit(e.clientX, e.clientY);
            if (!frontHit || isWallOrFloor(frontHit.object)) return;
            const resolved = this._resolveRoomObjectTarget(frontHit.object);
            this._selectedRoomObj = resolved;
            this._highlightPickedObject(frontHit.object);
            this.flyToObject(resolved || frontHit.object);
          };

          const onPointerUp = (e) => {
            if (draggingDj) {
              draggingDj = false;
              this._djController?.handlePointerUp();
              if (this.app.controls) this.app.controls.enabled = true;
              downPos = null;
              return;
            }

            if (draggingLuxo) {
              const dl = draggingLuxo;
              draggingLuxo = null;
              downPos = null;
              if (this.app.controls) this.app.controls.enabled = true;
              if (this.workshopScene?._luxoRig?.selRingMat) {
                this.workshopScene._luxoRig.selRingMat.visible = false;
              }
              if (!dl.hasDragged) {
                this.workshopScene?.setDeskLampOn?.(!(this.workshopScene._deskLampOn !== false));
                this._playRoomTone([680], 0.05, 'sine');
              }
              this.autoSummonMidiForTarget('lamp', 'operator_desk');
              showLampBar();
              return;
            }

            if (draggingChair) {
              const dc = draggingChair;
              draggingChair = null;
              downPos = null;
              if (this.app.controls) this.app.controls.enabled = true;
              if (this._glbInspector) {
                this._glbInspector.activeId = 'officechair';
                this._glbInspector._syncUi?.();
              }
              if (dc.hasDragged) {
                this._recordRoomEdit(dc.entry.group);
              }
              this.autoSummonMidiForTarget('chair', this._djSocketKey || 'desk_right_wing');
              showChairBar(dc.entry);
              return;
            }

            if (e.button !== 0 || !downPos) return;
            const dx = e.clientX - downPos.x;
            const dy = e.clientY - downPos.y;
            downPos = null;
            if (dx * dx + dy * dy > 36) return;
            if (this._cadToolsLoaded && this._activeCadTool !== 'orbit') return;

            const frontHit = pickFrontmostHit(e.clientX, e.clientY);

            if (this._flyInspectArmed) {
              if (frontHit) {
                this._highlightPickedObject(frontHit.object);
                this.flyToObject(frontHit.object);
              }
              this.armFlyInspect(false);
              return;
            }

            if (this._pivotArmed || e.altKey) {
              this._pickPivotFromClientXY(e.clientX, e.clientY);
              return;
            }

            if (!frontHit) {
              this._pendingGroupSource = null;
              this._selectedRoomObj = null;
              this._updateObjectAxisGizmo();
              this._hideContextBar();
              return;
            }

            const hitObj = frontHit.object;

            if (this._pendingGroupSource) {
              const src = this._pendingGroupSource;
              this._pendingGroupSource = null;
              if (!isWallOrFloor(hitObj)) {
                const targetB = this._resolveRoomObjectTarget(hitObj);
                const grouped = this._groupTwoObjects(src, targetB);
                if (grouped) {
                  this.autoSummonMidiForTarget('object', this._djSocketKey || 'gears_front');
                  this._showContextBar({
                    title: `📦 ${grouped.userData.roomPropLabel}`,
                    onZoom: () => this.flyToObject(grouped),
                    onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
                    midiLabel: '🎛️ Move Group',
                    onMidi: () => this.autoSummonMidiForTarget('object', this._djSocketKey || 'gears_front')
                  });
                  return;
                }
              }
            }

            if (this._embeddedMachine?.machineRoot && hasAncestor(hitObj, this._embeddedMachine.machineRoot)) {
              this._selectedRoomObj = this._embeddedMachine.machineRoot;
              this.autoSummonMidiForTarget('machine', 'console_stand');
              this._showContextBar({
                title: '🧠 Pleasure & Pain Rig',
                onZoom: () => this.focusOnMachine(true),
                onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
                midiLabel: '🎛️ MIDI Rig',
                onMidi: () => this.autoSummonMidiForTarget('machine', 'console_stand'),
                extras: [
                  { label: '⚡ Fire', onClick: () => this._embeddedMachine?.triggerHighlightSequence?.() },
                  { label: '👍', onClick: () => this._embeddedMachine?.rewardPunish?.(true) },
                  { label: '👎', onClick: () => this._embeddedMachine?.rewardPunish?.(false) },
                  { label: '🧬 Trainer', onClick: () => this.openPleasureAndPainTrainer() }
                ]
              });
              return;
            }

            if (this._gearsExhibit?.isMounted && this._gearsExhibit.mountGroup && !this._embeddedMachine && hasAncestor(hitObj, this._gearsExhibit.mountGroup)) {
              this._selectedRoomObj = this._gearsExhibit.mountGroup;
              this.autoSummonMidiForTarget('gears', 'gears_front');
              if (hitObj.userData?.gearAction === 'toggleMotor') {
                this._gearsExhibit.setMotorEnabled(!this._gearsExhibit.motorEnabled);
              }
              this._showContextBar({
                title: '⚙ Hypoid Gears',
                zoomLabel: '🔍 Zoom to Teeth',
                onZoom: () => this._gearsExhibit.zoomToMeshingTeeth(),
                onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
                midiLabel: '🎛️ MIDI Gears',
                onMidi: () => this.autoSummonMidiForTarget('gears', 'gears_front'),
                extras: [
                  { label: '⚙ Tune', onClick: () => this._gearsExhibit.openSettingsDialog() },
                  { label: '📋 Deck', onClick: () => this._applyCameraPreset?.('gears-table') }
                ]
              });
              return;
            }

            const hitHuman = findHumanAncestor(hitObj);
            if (hitHuman) {
              this._activeHuman = hitHuman;
              this._selectedRoomObj = hitHuman.rootGroup;
              let jName = typeof hitObj.userData?.pickJointFn === 'function'
                ? hitObj.userData.pickJointFn(frontHit)
                : hitObj.userData?.jointName;
              if (!jName || !hitHuman.joints?.[jName]) {
                jName = hitHuman.selectedJoint || 'rightShoulder';
              }
              hitHuman.selectJoint(jName);
              const sock = hitHuman._variantKey === 'mini' ? 'operator_desk' : 'gears_front';
              this.autoSummonMidiForTarget('human', sock);
              this._updateHumanJointGizmo();
              this._showContextBar({
                title: `🧍 Human [${jName}]`,
                zoomLabel: '🔍 Zoom In',
                onZoom: () => this.flyToObject(hitHuman.rootGroup || hitObj, { cameraHint: hitHuman.rootGroup?.userData?.cameraHint }),
                onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
                midiLabel: '🎛️ MIDI Joint (3 Encoders)',
                onMidi: () => this.autoSummonMidiForTarget('human', sock),
                extras: [
                  { label: '✥ Move Body', onClick: () => this.autoSummonMidiForTarget('object', sock) },
                  { label: '🤖 Swap Body', onClick: () => this.setHumanFigure() },
                  { label: '💃 Dance', onClick: () => this.toggleHumanDance() },
                  { label: '⚙ Human Studio', onClick: () => this.openHumanEditor() }
                ]
              });
              if (this._feedbackEl) {
                this._feedbackEl.textContent = `🧍 Selected [${jName}] → Enc 1 (Red) / Load (Green) / 2 (Blue) rotate 3 axes!`;
              }
              return;
            }

            if (hitObj.userData?.microphoneInstance) {
              const mic = hitObj.userData.microphoneInstance;
              this._selectedRoomObj = mic.group;
              this._highlightPickedObject(hitObj);
              this._ensureGlbInspector().then((gi) => {
                if (gi) gi.activeId = 'microphone';
              });
              this.autoSummonMidiForTarget('object', this._djSocketKey || 'gears_front');
              mic.openDialog(this.env);
              if (!mic.listening) mic.toggleListening(true);
              this._showContextBar({
                title: '🎙️ Shure Microphone',
                onZoom: () => this.flyToObject(mic.group, { cameraHint: { dir: [0.35, 0.28, 0.90], distance: 0.50, targetOffset: [0, 0.14, 0] } }),
                onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
                midiLabel: '🎛️ Move 3D',
                onMidi: () => this.autoSummonMidiForTarget('object', this._djSocketKey || 'gears_front'),
                extras: [
                  { label: '💬 Dictate', onClick: () => { mic.openDialog(this.env); mic.toggleListening(); } },
                  { label: '📏 JSON', onClick: () => this._ensureGlbInspector().then((gi) => { if (gi) { gi.activeId = 'microphone'; gi.openDialog(this.env); } }) }
                ]
              });
              return;
            }

            if (this._djWrapper && hasAncestor(hitObj, this._djWrapper)) {
              this._selectedRoomObj = this._djWrapper;
              this._highlightPickedObject(hitObj);
              this.autoSummonMidiForTarget('object', this._djSocketKey || 'gears_front');
              this._showContextBar({
                title: '🎛️ MIX-101 Stand (Enc 1/Load: Scoot • Enc 2: Extend Stand)',
                onBringMidi: false,
                onZoom: () => this.flyToObject(this._djWrapper, { cameraHint: { dir: [-0.25, 0.85, 0.85], distance: 0.72 } }),
                onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
                midiLabel: '🎛️ Move & Extend',
                onMidi: () => this.autoSummonMidiForTarget('object', this._djSocketKey || 'gears_front'),
                extras: [{ label: '⚙ Setup / Targets', onClick: () => this._openDjInspectorDialog() }]
              });
              if (this._feedbackEl) {
                this._feedbackEl.textContent = '🎛️ MIX-101 Stand selected → Enc 1/Load scoot floor, Enc 2 extends stand height!';
              }
              return;
            }

            if (hitObj.userData?.glbPropId) {
              const propId = hitObj.userData.glbPropId;
              const resolvedGlb = this._resolveRoomObjectTarget(hitObj);
              this._selectedRoomObj = resolvedGlb;
              this._highlightPickedObject(hitObj);
              this._ensureGlbInspector().then((gi) => {
                if (!gi) return;
                gi.activeId = propId;
                const entry = gi._getActiveEntry?.();
                this.autoSummonMidiForTarget('object', this._djSocketKey || 'gears_front');
                this._showContextBar({
                  title: `📦 ${resolvedGlb?.userData?.roomPropLabel || entry?.label || propId}`,
                  onZoom: () => this.flyToObject(resolvedGlb || entry?.group || hitObj),
                  onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
                  midiLabel: '🎛️ Move 3D',
                  onMidi: () => this.autoSummonMidiForTarget('object', this._djSocketKey || 'gears_front'),
                  extras: [{ label: '📏 JSON / Specs', onClick: () => gi.openDialog(this.env) }]
                });
              });
              if (this._feedbackEl) this._feedbackEl.textContent = `Selected ${propId} (double-click to zoom).`;
              return;
            }

            const tc = findTeacup(hitObj);
            if (tc) {
              const cupObj = tc.getObject3D?.() || hitObj;
              this._selectedRoomObj = cupObj;
              const cups = this.workshopScene?.teacups || [];
              const cupIdx = Math.max(0, cups.indexOf(tc));
              const cupSock = tc.id === 'coffee_maker_cup' ? 'teacup_cafe_station'
                : (tc.id === 'synth_desk_mug' ? 'synth_desk'
                : (tc.id === 'desk_right_mug' ? 'desk_right_wing' : 'operator_desk'));
              this.autoSummonMidiForTarget('teacup', cupSock, { cupIndex: cupIdx });
              this._showContextBar({
                title: `☕ ${tc.title}`,
                onZoom: () => this.flyToObject(hitObj, { cameraHint: { dir: [0.55, 0.52, 0.75], distance: 0.42, targetOffset: [0, 0.04, 0] } }),
                onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
                midiLabel: '🎛️ MIDI Cup',
                onMidi: () => this.autoSummonMidiForTarget('teacup', cupSock, { cupIndex: cupIdx }),
                extras: [
                  { label: '✥ Move 3D', onClick: () => this.autoSummonMidiForTarget('object', cupSock) },
                  { label: '☕ Cup Controls', onClick: () => tc.openControlsDialog(this.env) }
                ]
              });
              if (this._feedbackEl) this._feedbackEl.textContent = `☕ ${tc.title} selected.`;
              return;
            }

            if (hitObj.userData?.workshopAction) {
              const act = hitObj.userData.workshopAction;
              const resolvedProp = this._resolveRoomObjectTarget(hitObj);
              this._selectedRoomObj = resolvedProp;
              if (act === 'droneCam') {
                const mMode = this.toggleMonitorLiveView();
                this._showContextBar({
                  title: `📺 Desk Monitor (${mMode})`,
                  onZoom: () => this.flyToObject(hitObj),
                  onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
                  extras: [
                    { label: '📺 Cycle Feed', onClick: () => this.toggleMonitorLiveView() },
                    { label: '✥ Move 3D', onClick: () => this.autoSummonMidiForTarget('object', this._djSocketKey || 'gears_front') }
                  ]
                });
                return;
              } else if (act === 'teslaCoil') {
                this.workshopScene.triggerTeslaBurst?.(4.5);
                this.autoSummonMidiForTarget('lights', 'gears_front');
              } else if (act === 'hologram') {
                this.workshopScene._holoSpinSpeed = (this.workshopScene._holoSpinSpeed || 0.55) > 1.2 ? 0.55 : 2.8;
                this.autoSummonMidiForTarget('lights', 'gears_front');
                this._playRoomTone([520, 780], 0.06, 'sine');
              } else if (act === 'floorBot') {
                this.workshopScene._floorBotHop = 1.0;
                this._playRoomTone([540, 810, 1080], 0.06, 'square');
              } else if (act === 'arcade') {
                this._playRoomTone([262, 330, 392, 523], 0.065, 'square');
              } else if (act === 'dimmerSwitch') {
                const steps = [0.20, 0.45, 0.85, 1.30];
                const cur = Number(this._workshopSettings.lightLevel ?? 0.45);
                const next = steps.find((s) => s > cur + 0.05) ?? steps[0];
                this._workshopSettings.lightLevel = next;
                this._saveSettings();
                this.setWorkshopLightLevel(next);
                if (this.workshopScene._dimmerKnobMesh) {
                  this.workshopScene._dimmerKnobMesh.rotation.x = next * 1.8;
                }
                this.autoSummonMidiForTarget('lights', 'gears_front');
                this._playRoomTone([380 + next * 220], 0.05, 'triangle');
              }
              this._showContextBar({
                title: `✨ ${resolvedProp?.userData?.roomPropLabel || act}`,
                onZoom: () => this.flyToObject(resolvedProp || hitObj),
                onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
                midiLabel: '🎛️ Move 3D',
                onMidi: () => this.autoSummonMidiForTarget('object', this._djSocketKey || 'gears_front'),
                extras: [{ label: '💡 Lights/FX', onClick: () => this.autoSummonMidiForTarget('lights', 'gears_front') }]
              });
              if (this._feedbackEl) this._feedbackEl.textContent = `Activated ${act}`;
              return;
            }

            if (!isWallOrFloor(hitObj)) {
              const resolved = this._resolveRoomObjectTarget(hitObj);
              this._selectedRoomObj = resolved;
              this._highlightPickedObject(hitObj);
              this.autoSummonMidiForTarget('object', this._djSocketKey || 'gears_front');
              const lbl = resolved?.userData?.roomPropLabel || resolved?.name || 'Room Object';
              this._showContextBar({
                title: `📦 ${lbl}`,
                onZoom: () => this.flyToObject(resolved || hitObj),
                onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
                midiLabel: '🎛️ Move 3D',
                onMidi: () => this.autoSummonMidiForTarget('object', this._djSocketKey || 'gears_front')
              });
              if (this._feedbackEl) {
                this._feedbackEl.textContent = `📦 Selected ${lbl} (double-click to zoom).`;
              }
              return;
            }

            this._selectedRoomObj = null;
            this._updateObjectAxisGizmo();
            this._hideContextBar();
          };

          const onKeyDown = (e) => {
            if (e.key === 'Shift' && !this.isShiftDown) {
              this.isShiftDown = true;
              this.paintedObjectsThisStroke.clear();
            } else if (e.key === 'Escape') {
              this._pendingGroupSource = null;
              if (this._pivotArmed) this.armSetDepth(false);
              if (this._flyInspectArmed) this.armFlyInspect(false);
              if (this._accuDrawActiveTool && this._accuDrawActiveTool !== 'orbit') {
                this._activateAccuDrawObjectTool('orbit');
              }
              this._hideContextBar();
            }
          };
          const onKeyUp = (e) => {
            if (e.key === 'Shift') this.isShiftDown = false;
          };

          dom.addEventListener('pointerdown', onPointerDown);
          dom.addEventListener('dblclick', onDblClick);
          window.addEventListener('pointermove', onPointerMove);
          window.addEventListener('pointerup', onPointerUp);
          window.addEventListener('keydown', onKeyDown);
          window.addEventListener('keyup', onKeyUp);

          this.cleanupFns.push(() => {
            if (this.app?.controls) {
              this.app.controls.removeEventListener('start', onControlsStart);
            }
            dom.removeEventListener('pointerdown', onPointerDown);
            dom.removeEventListener('dblclick', onDblClick);
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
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

      if (this._camFlyAnim && this.app?.camera && this.app?.controls) {
        const a = this._camFlyAnim;
        if (a.elapsed < a.duration) {
          a.elapsed = Math.min(a.duration, a.elapsed + dt);
          const rawT = a.elapsed / a.duration;
          const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
          const u = 1 - t;
          // Quadratic Bezier arc over obstacles + smooth target glide
          const bx = u * u * a.startPos.x + 2 * u * t * a.midPos.x + t * t * a.endPos.x;
          const by = u * u * a.startPos.y + 2 * u * t * a.midPos.y + t * t * a.endPos.y;
          const bz = u * u * a.startPos.z + 2 * u * t * a.midPos.z + t * t * a.endPos.z;
          this.app.camera.position.set(bx, by, bz);
          this.app.controls.target.lerpVectors(a.startTarget, a.endTarget, t);
          this.app.controls.update();
        } else if (a.orbitRemaining && Math.abs(a.orbitRemaining) > 0.004) {
          const step = Math.min(Math.abs(a.orbitRemaining), dt * 0.36) * Math.sign(a.orbitRemaining);
          a.orbitRemaining -= step;
          const offset = this.app.camera.position.clone().sub(this.app.controls.target);
          offset.applyAxisAngle(new this.app.THREE.Vector3(0, 1, 0), step);
          this.app.camera.position.copy(this.app.controls.target).add(offset);
          this.app.controls.update();
        } else {
          this._camFlyAnim = null;
        }
      }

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

        if (this._workshopAutoTrainTimer) {
          clearInterval(this._workshopAutoTrainTimer);
          this._workshopAutoTrainTimer = null;
        }
        if (this._ppTrainerDialog && typeof this._ppTrainerDialog.close === 'function') {
          try { this._ppTrainerDialog.close(); } catch (e) {}
          this._ppTrainerDialog = null;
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
      const onDragLeave = (e) => {
        if (!e.dataTransfer?.types?.includes('Files')) return;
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
        cameraPos: { x: 1.85, y: 1.72, z: 1.32 },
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
      this.toggleMonitorLiveView('drone');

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
        const startPreset = st.cameraPreset || 'inside-wide';
        this._applyCameraPreset(startPreset, { instant: true });
        if (this.workshopScene && st.layers) {
          Object.entries(st.layers).forEach(([k, v]) => this.workshopScene.setLayerVisibility(k, v));
        }
      } else if (this.app.controls) {
        this.app.controls.target.set(-0.35, 1.08, -0.65);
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
              gearsRenderMode: 'machined',
              gearsMaterialPreset: 'steel_bronze',
              midiAutoSummon: true,
              midiListen: true,
              micAutoSpawn: true,
              humanAutoSpawn: true,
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
              gearsEnabled: true,
              machineEnabled: false,
              consoleEnabled: true,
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

  async _mountNeuralMachine(feedbackEl) {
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
          if (firstMount) {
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
        if (repositionCamera) {
          this._flyCameraTo([mp.x + 2.45, mp.y + 0.65, mp.z + 1.95], [mp.x, mp.y, mp.z], { durationMs: 700 });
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
  _buildGearsUiSection(feedback) {
          const btnStyle = {
            padding: '4px 6px', fontSize: '10px', fontWeight: 'bold', cursor: 'pointer',
            background: '#1e293b', color: '#e2e8f0', border: '1px solid #334155', borderRadius: '3px'
          };
          const isGearsOn = this._workshopSettings.gearsEnabled !== false;
          const controlsWrap = makeElement('div', {
            style: { display: isGearsOn ? 'flex' : 'none', flexDirection: 'column', gap: '4px', marginTop: '5px' }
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

          // Gears Render Modes (including Iso-Mesh superimposed wireframe!)
          const gearsModes = [
            { id: 'machined', label: 'Machined' },
            { id: 'isomesh', label: 'Iso-Mesh' },
            { id: 'xray', label: 'X-Ray' },
            { id: 'zebra', label: 'Zebra' },
            { id: 'patches', label: 'Patches' }
          ];
          const modeBtns = {};
          const syncGearsModeBtns = (activeMode) => {
            gearsModes.forEach((m) => {
              const on = activeMode === m.id;
              modeBtns[m.id].style.background = on ? '#1d4ed8' : '#161b22';
              modeBtns[m.id].style.borderColor = on ? '#60a5fa' : '#334155';
              modeBtns[m.id].style.color = on ? '#ffffff' : '#94a3b8';
            });
          };
          const modeRow = makeElement('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '3px', marginTop: '2px' } }, gearsModes.map((m) => {
            const b = makeElement('button', {
              style: { ...btnStyle, fontSize: '9.5px', padding: '3px 4px', flex: '1 1 30%' },
              onclick: () => {
                this._workshopSettings.gearsRenderMode = m.id;
                this._saveSettings();
                syncGearsModeBtns(m.id);
                this._gearsExhibit?.gearsInstance?.setRenderMode?.(m.id);
                if (feedback) feedback.textContent = `Gears render: ${m.label}`;
              }
            }, m.label);
            modeBtns[m.id] = b;
            return b;
          }));
          syncGearsModeBtns(this._workshopSettings.gearsRenderMode || 'machined');

          // Gears Material Presets + Color Pickers
          const ringColInput = makeElement('input', {
            type: 'color', value: '#cbd5e1',
            style: { width: '24px', height: '18px', border: 'none', background: 'none', cursor: 'pointer' },
            oninput: (e) => this._gearsExhibit?.gearsInstance?.setMaterialSettings?.({ ringColor: e.target.value })
          });
          const pinColInput = makeElement('input', {
            type: 'color', value: '#d9a85c',
            style: { width: '24px', height: '18px', border: 'none', background: 'none', cursor: 'pointer' },
            oninput: (e) => this._gearsExhibit?.gearsInstance?.setMaterialSettings?.({ pinionColor: e.target.value })
          });

          const presetOptions = [
            ['steel_bronze', 'Mat: Steel & Bronze'],
            ['crimson_steel', 'Mat: Crimson & Steel'],
            ['crimson_gun', 'Mat: Gunmetal & Crimson'],
            ['cobalt_gold', 'Mat: Cobalt & Gold'],
            ['titanium_copper', 'Mat: Titanium & Copper'],
            ['emerald_brass', 'Mat: Emerald & Brass'],
            ['cad_clay', 'Mat: CAD Clay']
          ];
          const presetSel = makeElement('select', {
            style: { width: '100%', background: '#0d1117', color: '#fde68a', border: '1px solid #334155', borderRadius: '4px', padding: '3px 5px', fontSize: '10px', fontFamily: 'monospace' },
            onchange: (e) => {
              const key = e.target.value;
              this._workshopSettings.gearsMaterialPreset = key;
              this._saveSettings();
              const inst = this._gearsExhibit?.gearsInstance;
              if (inst?.setMaterialPreset?.(key)) {
                ringColInput.value = inst.matSettings.ringColor;
                pinColInput.value = inst.matSettings.pinionColor;
                if (feedback) feedback.textContent = `Gears material: ${e.target.options[e.target.selectedIndex].text}`;
              }
            }
          }, presetOptions.map(([val, lbl]) => makeElement('option', { value: val }, lbl)));
          presetSel.value = this._workshopSettings.gearsMaterialPreset || 'steel_bronze';

          // Gear Geometry & Jig Auto-Adjust Sliders
          const makeGeoRow = (label, key, min, max, step, fmt) => {
            const initVal = this._gearsExhibit?.gearsInstance?.gearParams?.[key] ?? (key === 'pinionTeeth' ? 11 : key === 'ringTeeth' ? 34 : key === 'offset' ? 0.42 : key === 'shaftAngleDeg' ? 90 : 23);
            const valSpan = makeElement('span', { style: { color: '#fbbf24', fontFamily: 'monospace', fontSize: '9.5px' } }, fmt(initVal));
            const inp = makeElement('input', {
              type: 'range', min: String(min), max: String(max), step: String(step), value: String(initVal),
              style: { width: '100%', cursor: 'pointer' },
              oninput: (e) => {
                const v = parseFloat(e.target.value);
                valSpan.textContent = fmt(v);
                const inst = this._gearsExhibit?.gearsInstance;
                if (inst?.updateGearParams) {
                  inst.updateGearParams({ [key]: v }, { debounceMs: 45 });
                } else {
                  this._gearsExhibit?.updateGearParams?.({ [key]: v });
                }
              }
            });
            return {
              sync: (v) => { inp.value = String(v); valSpan.textContent = fmt(v); },
              el: makeElement('div', { style: { display: 'flex', flexDirection: 'column', gap: '1px' } }, [
                makeElement('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '9.5px', color: '#94a3b8' } }, [
                  makeElement('span', {}, label), valSpan
                ]),
                inp
              ])
            };
          };

          const gPin = makeGeoRow('Pinion Teeth', 'pinionTeeth', 7, 16, 1, (v) => `${Math.round(v)}`);
          const gRng = makeGeoRow('Ring Teeth', 'ringTeeth', 20, 44, 1, (v) => `${Math.round(v)}`);
          const gOff = makeGeoRow('Hypoid Offset', 'offset', 0.10, 0.54, 0.02, (v) => v.toFixed(2));
          const gAng = makeGeoRow('Shaft Angle', 'shaftAngleDeg', 70, 110, 1, (v) => `${Math.round(v)}°`);
          const geoDetails = makeElement('details', { style: { background: '#090e17', borderRadius: '4px', border: '1px solid #1e293b', padding: '3px 5px' } }, [
            makeElement('summary', { style: { cursor: 'pointer', fontSize: '10px', color: '#93c5fd', userSelect: 'none' } }, '📐 Gear Teeth, Offset & Angle (Adjusts Jig)'),
            makeElement('div', { style: { display: 'flex', flexDirection: 'column', gap: '3px', paddingTop: '4px' } }, [gPin.el, gRng.el, gOff.el, gAng.el])
          ]);

          const teethChk = makeElement('input', {
            type: 'checkbox', id: 'wsGearsTeethOnly', checked: false,
            onchange: () => this._gearsExhibit?.setTeethOnly(teethChk.checked)
          });

          this._syncGearsUiFromInstance = () => {
            const inst = this._gearsExhibit?.gearsInstance;
            if (!inst) return;
            syncGearsModeBtns(inst.renderMode || 'machined');
            if (inst.matSettings?.ringColor) ringColInput.value = inst.matSettings.ringColor;
            if (inst.matSettings?.pinionColor) pinColInput.value = inst.matSettings.pinionColor;
            if (inst.matSettings?.preset) presetSel.value = inst.matSettings.preset;
            if (inst.gearParams) {
              gPin.sync(inst.gearParams.pinionTeeth);
              gRng.sync(inst.gearParams.ringTeeth);
              gOff.sync(inst.gearParams.offset);
              gAng.sync(inst.gearParams.shaftAngleDeg);
            }
          };

          controlsWrap.append(
            makeElement('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#94a3b8' } }, [
              makeElement('span', {}, 'Motor Speed'), speedSpan
            ]),
            speedSlider,
            makeElement('div', { style: { display: 'flex', gap: '4px' } }, [
              btnMotor,
              makeElement('button', { style: { ...btnStyle, flex: '1' }, onclick: () => this._gearsExhibit?.openSettingsDialog() }, '⚙ Tune'),
              makeElement('button', { style: { ...btnStyle, flex: '1' }, onclick: () => this._gearsExhibit?.zoomToMeshingTeeth() }, '🔍 Mesh'),
              makeElement('button', { style: { ...btnStyle, flex: '1' }, onclick: () => this._gearsExhibit?.focusOnTable() }, '📋 Deck')
            ]),
            modeRow,
            presetSel,
            makeElement('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10px', color: '#94a3b8' } }, [
              makeElement('span', {}, 'Ring'), ringColInput, makeElement('span', {}, 'Pinion'), pinColInput
            ]),
            geoDetails,
            makeElement('div', { style: { display: 'flex', alignItems: 'center', fontSize: '10.5px', color: '#fde68a' } }, [
              teethChk,
              makeElement('label', { htmlFor: 'wsGearsTeethOnly', style: { marginLeft: '5px', cursor: 'pointer' } }, '🦷 Teeth-Only (Hide Jig)')
            ])
          );

          const gearsChk = makeElement('input', {
            type: 'checkbox', id: 'wsGearsToggle', checked: isGearsOn,
            onchange: async () => {
              try {
                const mounted = await this.toggleGearsExhibit(gearsChk.checked);
                this._workshopSettings.gearsEnabled = mounted;
                this._saveSettings();
                controlsWrap.style.display = mounted ? 'flex' : 'none';
                if (!mounted) teethChk.checked = false;
                if (feedback) feedback.textContent = mounted ? 'Hypoid Gears mounted on circular table.' : 'Hypoid Gears unmounted.';
              } catch (err) {
                gearsChk.checked = false;
                this._workshopSettings.gearsEnabled = false;
                this._saveSettings();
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
              makeElement('label', { htmlFor: 'wsGearsToggle', style: { marginLeft: '5px', fontSize: '11px', fontWeight: 'bold', color: '#fbbf24', cursor: 'pointer' } }, '⚙ Hypoid Gears on Circular Table')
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
        if (next && this._flyInspectArmed) this.armFlyInspect(false);
        const dom = this.app?.renderer?.domElement;
        if (dom) dom.style.cursor = next ? 'crosshair' : '';
        if (this._depthBtnEl) {
          this._depthBtnEl.style.background = next ? '#00f2fe' : '#0f2d38';
          this._depthBtnEl.style.color = next ? '#050811' : '#7dd3fc';
          this._depthBtnEl.textContent = next ? '🎯 Click 3D Object... (Esc)' : '🎯 Set View Depth (Pivot)';
        }
        if (this._quickNavRefs?.pivotBtn) {
          this._quickNavRefs.pivotBtn.style.background = next ? '#00f2fe' : '#161f2e';
          this._quickNavRefs.pivotBtn.style.color = next ? '#050811' : '#7dd3fc';
        }
        const fb = feedbackEl || this._feedbackEl;
        if (fb) {
          fb.textContent = next
            ? 'Click any visible 3D point to set rotation depth pivot (or Esc).'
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
      const applyPreset = (presetKey, opts = {}) => {
        if (!this.workshopScene || !this.app?.camera || !this.app?.controls) return;
        const p = this.workshopScene.getCameraPresets()[presetKey];
        if (!p) return;

        st.cameraPreset = presetKey;
        if (opts.instant) {
          this.app.camera.position.set(p.pos[0], p.pos[1], p.pos[2]);
          this.app.controls.target.set(p.target[0], p.target[1], p.target[2]);
          this.app.controls.update();
        } else {
          this._flyCameraTo(p.pos, p.target, { durationMs: 700 });
        }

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
          style: { flex: '0.7', padding: '4px', fontSize: '10px', fontWeight: 'bold', background: '#2ecc71', color: '#081c10', border: 'none', borderRadius: '3px', cursor: 'pointer' },
          onclick: () => this._embeddedMachine?.rewardPunish(true)
        }, '👍'),
        makeElement('button', {
          style: { flex: '0.7', padding: '4px', fontSize: '10px', fontWeight: 'bold', background: '#e74c3c', color: '#fff', border: 'none', borderRadius: '3px', cursor: 'pointer' },
          onclick: () => this._embeddedMachine?.rewardPunish(false)
        }, '👎'),
        makeElement('button', {
          title: 'Open AutoTrainer, Evolution & Full P&P App launcher',
          style: { flex: '1.3', padding: '4px', fontSize: '10px', fontWeight: 'bold', background: '#312e81', color: '#e0e7ff', border: '1px solid #818cf8', borderRadius: '3px', cursor: 'pointer' },
          onclick: () => this.openPleasureAndPainTrainer()
        }, '🧬 Trainer'),
        makeElement('button', {
          title: 'Rotate machine counter-clockwise',
          style: { flex: '0.6', padding: '4px', fontSize: '10px', fontWeight: 'bold', background: '#1e293b', color: '#7dd3fc', border: '1px solid #334155', borderRadius: '3px', cursor: 'pointer' },
          onclick: () => this.rotateMachine(-Math.PI / 8)
        }, '⟲'),
        makeElement('button', {
          title: 'Rotate machine clockwise',
          style: { flex: '0.6', padding: '4px', fontSize: '10px', fontWeight: 'bold', background: '#1e293b', color: '#7dd3fc', border: '1px solid #334155', borderRadius: '3px', cursor: 'pointer' },
          onclick: () => this.rotateMachine(Math.PI / 8)
        }, '⟳'),
        makeElement('button', {
          style: { flex: '0.9', padding: '4px', fontSize: '10px', fontWeight: 'bold', background: '#1e3a5f', color: '#bae6fd', border: 'none', borderRadius: '3px', cursor: 'pointer' },
          onclick: () => this.focusOnMachine(true)
        }, '🎯')
      ]);
      this._machineQuickBtnsEl = machineQuickBtns;

      const consoleChk = makeElement('input', {
        type: 'checkbox', id: 'wsConsole3dToggle', checked: st.consoleEnabled !== false,
        onchange: () => this.setConsoleIncluded(consoleChk.checked)
      });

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
      this._machineToggleChk = machineChk;
      const machineLbl = makeElement('label', { htmlFor: 'machineToggle', style: { marginLeft: '5px', fontSize: '11px', fontWeight: 'bold', color: '#58d5ff', cursor: 'pointer' } }, 'Pleasure & Pain Neural Rig');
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
            machineQuickBtns.style.display = 'none';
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
        makeElement('div', { style: { display: 'flex', alignItems: 'center', marginTop: '4px', fontSize: '10.5px', color: '#fde68a' } }, [
          consoleChk,
          makeElement('label', { htmlFor: 'wsConsole3dToggle', style: { marginLeft: '5px', cursor: 'pointer' } }, '🎛 Include 3D Control Panel')
        ]),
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
        style: { display: 'block', margin: '4px auto 0', width: '100%', padding: '4px 6px', fontSize: '11px', cursor: 'pointer' },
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
      }, '🛠️ CAD Tools');

      return makeElement('details', { style: { marginTop: '4px', fontSize: '11px', padding: '4px 6px', background: '#11161f', border: '1px solid #263042', borderRadius: '5px' } }, [
        makeElement('summary', { style: { cursor: 'pointer', color: '#8b949e', userSelect: 'none', fontWeight: 'bold' } }, '🛠 CAD Tools & Reset'),
        makeElement('div', { style: { paddingTop: '4px' } }, [
          btnAccuDraw, accuStrip, btnTools, toolsStrip,
          makeElement('button', {
            style: { display: 'block', margin: '6px auto 0', width: '100%', padding: '5px', cursor: 'pointer', fontSize: '10.5px', background: '#2b1b1d', color: '#f88', border: '1px solid #553035', borderRadius: '4px' },
            onclick: () => { try { localStorage.removeItem(this._storageKey); } catch (e) {} this._workshopSettings = this._loadSavedSettings(); feedback.textContent = 'Cleared saved Workshop defaults.'; }
          }, 'Reset Saved Workshop Defaults')
        ])
      ]);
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

  async initMidi() {
      if (this._embeddedMachine?.initMidi) {
        return await this._embeddedMachine.initMidi();
      }
      if (typeof navigator === 'undefined' || typeof navigator.requestMIDIAccess !== 'function') {
        if (this._feedbackEl) this._feedbackEl.textContent = 'Web MIDI not supported in this browser.';
        return false;
      }
      try {
        const access = await navigator.requestMIDIAccess();
        this._midiAccess = access;
        const bind = () => {
          const names = [];
          for (const inp of access.inputs.values()) {
            names.push(inp.name || 'MIDI');
            inp.onmidimessage = (msg) => {
              this._pluginBus?.handleMidiMessage(msg);
            };
          }
          if (this._feedbackEl) {
            this._feedbackEl.textContent = names.length ? `MIDI linked: ${names.join(', ')}` : 'MIDI ready — connect DJ controller.';
          }
        };
        access.onstatechange = bind;
        bind();
        return true;
      } catch (e) {
        if (this._feedbackEl) this._feedbackEl.textContent = 'MIDI access denied.';
        return false;
      }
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

        // Scale gracefully so gears + carpenter wood jig sit cleanly inside the circular desk extension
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

          // Compute exact yaw pointing the console directly toward the floor machine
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

  getControllableTargets() {
        const teacups = Array.isArray(this.workshopScene?.teacups) ? this.workshopScene.teacups : [];
        return {
          lights: {
            label: 'Room Lights & Atmosphere',
            controls: ['lightLevel', 'studioLights', 'luxoLamp', 'teslaBurst', 'fanSpeed', 'hologramSpeed']
          },
          gears: {
            label: 'Hypoid Differential Gears',
            mounted: Boolean(this._gearsExhibit?.isMounted),
            controls: ['speed', 'reverse', 'motorOn', 'jogAngle', 'offset', 'shaftAngleDeg', 'pinionTeeth', 'ringTeeth']
          },
          machine: {
            label: 'Pleasure & Pain Machine',
            mounted: Boolean(this._embeddedMachine),
            controls: ['jogYaw', 'yaw', 'reward', 'punish', 'fire']
          },
          teacup: {
            label: 'Teacup / Coffee Cup',
            count: teacups.length,
            controls: ['coffeeLevel', 'cremaAmount', 'steamIntensity', 'cupHeight', 'cupRadius', 'cupSquareness', 'jogYaw', 'hue']
          },
          workshop: {
            label: 'Camera & Wobble',
            controls: ['fov', 'oscillationRadius', 'oscillationSpeed']
          }
        };
      }

  applyControlValue(targetId, controlName, value, opts = {}) {
        const v = Number(value);
        if (targetId === 'lights' && this.workshopScene) {
          if (controlName === 'lightLevel') {
            const lvl = Math.max(0, Math.min(1.5, v));
            this._workshopSettings.lightLevel = lvl;
            this.setWorkshopLightLevel(lvl);
            if (this.workshopScene._dimmerKnobMesh) this.workshopScene._dimmerKnobMesh.rotation.x = lvl * 1.8;
          } else if (controlName === 'studioLights') {
            this.setStudioLightsEnabled(Boolean(value));
          } else if (controlName === 'luxoLamp') {
            this.workshopScene.setDeskLampOn?.(Boolean(value));
          } else if (controlName === 'teslaBurst') {
            this.workshopScene.triggerTeslaBurst?.(v > 0 ? v : 4.5);
          } else if (controlName === 'fanSpeed') {
            this.workshopScene._exhaustFanSpeed = Math.max(0, Math.min(12, v));
          } else if (controlName === 'hologramSpeed') {
            this.workshopScene._holoSpinSpeed = Math.max(-6, Math.min(6, v));
          }
          return true;
        }

        if (targetId === 'gears' && this._gearsExhibit?.isMounted) {
          const g = this._gearsExhibit;
          if (controlName === 'speed') g.setSpeed(Math.max(0, Math.min(1.5, v)));
          else if (controlName === 'motorOn') g.setMotorEnabled(Boolean(value));
          else if (controlName === 'reverse') g.setReverseDirection?.(Boolean(value));
          else if (controlName === 'jogAngle') {
            const gearsInst = g.gearsInstance;
            if (gearsInst) {
              gearsInst.gearAngle = (gearsInst.gearAngle || 0) + v;
              const pAng = -(gearsInst.ringTeeth / gearsInst.pinionTeeth) * gearsInst.gearAngle;
              if (gearsInst.ringGearGroup) gearsInst.ringGearGroup.rotation.x = gearsInst.gearAngle;
              if (gearsInst.pinionGroup) gearsInst.pinionGroup.rotation.z = pAng;
            }
          } else if (['offset', 'shaftAngleDeg', 'pinionTeeth', 'ringTeeth', 'pressureAngleDeg'].includes(controlName)) {
            g.updateGearParams?.({ [controlName]: v });
          }
          return true;
        }

        if (targetId === 'machine' && this._embeddedMachine) {
          if (controlName === 'jogYaw') this.rotateMachine(v);
          else if (controlName === 'yaw') this.setMachineYaw(v);
          else if (controlName === 'reward' && value) this._embeddedMachine.rewardPunish(true);
          else if (controlName === 'punish' && value) this._embeddedMachine.rewardPunish(false);
          else if (controlName === 'fire' && value) this._embeddedMachine.triggerHighlightSequence();
          return true;
        }

        if (targetId === 'teacup' && Array.isArray(this.workshopScene?.teacups) && this.workshopScene.teacups.length > 0) {
          const idx = Math.max(0, Math.min(this.workshopScene.teacups.length - 1, opts.cupIndex || 0));
          const tc = this.workshopScene.teacups[idx];
          if (!tc) return false;
          if (controlName === 'jogYaw') {
            const obj = tc.getObject3D?.();
            if (obj) obj.rotation.y += v;
          } else if (controlName === 'hue' && this.app?.THREE) {
            const col = new this.app.THREE.Color().setHSL(((v % 1) + 1) % 1, 0.85, 0.45);
            tc.setParams({ color: '#' + col.getHexString() });
          } else {
            tc.setParams({ [controlName]: v });
          }
          return true;
        }

        if (targetId === 'workshop') {
          if (controlName === 'fov' && this.app?.camera) {
            this._workshopSettings.fov = Math.max(35, Math.min(75, v));
            this.app.camera.fov = this._workshopSettings.fov;
            this.app.camera.updateProjectionMatrix();
          } else if (controlName === 'oscillationRadius') {
            this._workshopSettings.oscillationRadius = Math.max(0.01, Math.min(0.35, v));
          } else if (controlName === 'oscillationSpeed') {
            this._workshopSettings.oscillationSpeed = Math.max(0.1, Math.min(2.5, v));
          }
          return true;
        }

        return false;
      }

  _getTargetControlProfiles() {
                this._customTargetColors = this._customTargetColors || {};
                const tgt = this._djTargetId || 'gears';

                if (this._controlRouter?.hasAdapter(tgt)) {
                  const res = this._controlRouter.getProfileAndColors(tgt, this._customTargetColors, {
                    workshop: this
                  });
                  if (res) return { profile: res.profile, colorMap: res.colorMap };
                }

                const h = this._activeHuman;
                const { jName, jMeta, slots } = this._getHumanAxisSlots(h);
                const jLabel = jMeta?.label || jName;
                const fmtSlot = (slot) => {
                  if (!slot.axis) return '(unused on joint)';
                  const cur = h?.pose?.[jName]?.[slot.axis.key];
                  return `${slot.axis.label}${cur !== undefined ? ` (${Math.round(cur)}°)` : ''}`;
                };

                const spdTxt = `${this._getEncoderSpeed().toFixed(2)}x`;
                const closestHumanAx = this._getHumanViewClosestAxis(h);
                const objMoveAxes = this._getObjectMoveAxes(this._selectedRoomObj);
                const isStandSel = Boolean(this._selectedRoomObj && this._selectedRoomObj === this._djWrapper && this._djStand);
                const objLabel = this._selectedRoomObj?.userData?.roomPropLabel || this._selectedRoomObj?.name || 'Click Any 3D Object';
                const moveModeTag = (objMoveAxes?.mode || 'view-radial') === 'view-radial' ? 'View-Radial' : 'World-XYZ';

                const objectProfile = {
                  label: `Move (${moveModeTag}): ${objLabel}`,
                  items: [
                    { id: 'enc1',       label: `Enc 1 → ${objMoveAxes?.labels?.enc1 || 'Move L/R'}`,     color: '#ef4444' },
                    { id: 'encLoad',    label: `Enc Load → ${objMoveAxes?.labels?.encLoad || 'Push/Pull'}`, color: '#22c55e' },
                    { id: 'enc2',       label: isStandSel ? `Enc 2 → Stand Height (${Number(this._workshopSettings?.djStandHeight ?? 0.78).toFixed(2)}m)` : `Enc 2 → ${objMoveAxes?.labels?.enc2 || 'Height'}`, color: '#3b82f6' },
                    { id: 'faderA',     label: `Fader A → Encoder Speed (${spdTxt})`,                   color: '#facc15' },
                    { id: 'jog',        label: 'Jog → Smooth Spin Upright (Yaw)',                       color: '#00f2fe' },
                    { id: 'faderB',     label: 'Fader B → Scale Object',                                color: '#38bdf8' },
                    { id: 'crossfader', label: 'Crossfader → Direct Yaw (Y)',                           color: '#c084fc' },
                    { id: 'fx2',        label: `FX2 → Mode (${moveModeTag})`,                           color: '#2dd4bf' },
                    { id: 'sync',       label: 'Sync → Pop into View Mode',                             color: '#93c5fd' },
                    { id: 'cue',        label: 'Cue → Drop to Floor (Y=0)',                             color: '#fb923c' },
                    { id: 'play',       label: 'Play → Snap Onto Open Desk',                            color: '#a3e635' }
                  ]
                };

                const humanItems = [];
                if (slots.red.axis) {
                  humanItems.push({ id: 'enc1',   label: `Enc 1 → ${fmtSlot(slots.red)}`,   color: slots.red.color });
                  humanItems.push({ id: 'faderA', label: `Fader A → ${fmtSlot(slots.red)}`, color: slots.red.color });
                }
                if (slots.green.axis) {
                  humanItems.push({ id: 'encLoad', label: `Enc Load → ${fmtSlot(slots.green)}`, color: slots.green.color });
                  humanItems.push({ id: 'faderB',  label: `Fader B → ${fmtSlot(slots.green)}`,  color: slots.green.color });
                }
                if (slots.blue.axis) {
                  humanItems.push({ id: 'enc2',       label: `Enc 2 → ${fmtSlot(slots.blue)}`,      color: slots.blue.color });
                  humanItems.push({ id: 'crossfader', label: `Crossfader → ${fmtSlot(slots.blue)}`, color: slots.blue.color });
                }
                humanItems.push(
                  { id: 'jog',  label: `Jog → View Plane (${closestHumanAx ? closestHumanAx.axis.label : 'Auto'})`, color: closestHumanAx?.color || '#00f2fe' },
                  { id: 'gainA', label: 'Gain A → Body Turn (Yaw)',       color: '#facc15' },
                  { id: 'hiA',   label: 'Hi A → Move Body L / R',         color: '#fb923c' },
                  { id: 'midA',  label: 'Mid A → Move Body Fwd / Back',   color: '#2dd4bf' },
                  { id: 'lowA',  label: `Low A → Rotary Speed (${spdTxt})`, color: '#fde047' },
                  { id: 'gainB', label: 'Gain B → Human Size / Scale',    color: '#c084fc' },
                  { id: 'hiB',   label: 'Hi B → Finger Curl',             color: '#f472b6' },
                  { id: 'midB',  label: 'Mid B → Finger Spread',          color: '#a3e635' },
                  { id: 'lowB',  label: 'Low B → Body Height Y',          color: '#a855f7' },
                  { id: 'pflA',  label: 'PFL A / B → Prev / Next Joint',  color: '#f43f5e' },
                  { id: 'ab',    label: 'A/B → Swap Human / Robot Body',  color: '#2dd4bf' },
                  { id: 'play',  label: 'Play → Cycle Pose Preset',       color: '#fbbf24' }
                );

                const base = {
                  object: objectProfile,
                  prop: objectProfile,
                  gears: {
                    label: 'Hypoid Gears',
                    items: [
                      { id: 'jog',        label: 'Jog Shuttle → Rotate Ring / Pinion', color: '#00f2fe' },
                      { id: 'faderA',     label: 'Fader A → Motor Speed',              color: '#00f2fe' },
                      { id: 'faderB',     label: 'Fader B → Hypoid Offset',            color: '#f43f5e' },
                      { id: 'crossfader', label: 'Crossfader → Shaft Angle',           color: '#a3e635' },
                      { id: 'gainA',      label: 'Gain A → Ring Color Hue',            color: '#facc15' },
                      { id: 'hiA',        label: 'Hi A → Pinion Color Hue',            color: '#fb923c' },
                      { id: 'midA',       label: 'Mid A → Metalness',                  color: '#38bdf8' },
                      { id: 'lowA',       label: 'Low A → Roughness',                  color: '#c084fc' },
                      { id: 'pflA',       label: 'PFL A → Jog Ring Gear',              color: '#00f2fe' },
                      { id: 'pflB',       label: 'PFL B → Jog Pinion Gear',            color: '#fbbf24' }
                    ]
                  },
                  human: {
                    label: `Human: ${jLabel}`,
                    items: humanItems
                  },
                  machine: {
                    label: 'Pleasure & Pain Machine',
                    items: [
                      { id: 'jog',        label: 'Jog Shuttle → Rotate Machine',       color: '#38bdf8' },
                      { id: 'faderA',     label: 'Fader A → Rig Scale',                color: '#00f2fe' },
                      { id: 'faderB',     label: 'Fader B → Room Dimmer',              color: '#facc15' },
                      { id: 'crossfader', label: 'Crossfader → Direct Yaw',            color: '#c084fc' },
                      { id: 'ab',         label: 'A/B → Reward 👍',                    color: '#10b981' },
                      { id: 'cue',        label: 'Cue → Punish 👎',                    color: '#ef4444' },
                      { id: 'play',       label: 'Play → Fire Signal ⚡',              color: '#f59e0b' }
                    ]
                  },
                  teacup: {
                    label: 'Teacup / Coffee Cup',
                    items: [
                      { id: 'enc1',       label: 'Enc 1 → Move Cup L / R (View)',      color: '#ef4444' },
                      { id: 'encLoad',    label: 'Enc Load → Push / Pull Cup',         color: '#22c55e' },
                      { id: 'enc2',       label: 'Enc 2 → Cup Height (Up / Down)',     color: '#3b82f6' },
                      { id: 'faderA',     label: `Fader A → Move Speed (${spdTxt})`,   color: '#facc15' },
                      { id: 'jog',        label: 'Jog Shuttle → Spin Cup',             color: '#00f2fe' },
                      { id: 'faderB',     label: 'Fader B → Coffee Level',             color: '#d97706' },
                      { id: 'crossfader', label: 'Crossfader → Squircle Shape',        color: '#a3e635' },
                      { id: 'gainA',      label: 'Gain A → Glaze Color Hue',           color: '#f43f5e' },
                      { id: 'midB',       label: 'Mid B → Steam Intensity',            color: '#e2e8f0' }
                    ]
                  },
                  lights: {
                    label: 'Room Lights & FX',
                    items: [
                      { id: 'jog',        label: 'Jog Shuttle → Fine Dimmer',          color: '#fbbf24' },
                      { id: 'faderA',     label: 'Fader A → Master Dimmer',            color: '#ff8c00' },
                      { id: 'faderB',     label: 'Fader B → Exhaust Fan',              color: '#38bdf8' },
                      { id: 'crossfader', label: 'Crossfader → Hologram Spin',         color: '#c084fc' },
                      { id: 'play',       label: 'Play → Desk Red Lamp',               color: '#ef4444' },
                      { id: 'cue',        label: 'Cue → Tesla Burst ⚡',               color: '#00f2fe' }
                    ]
                  },
                  view: {
                    label: 'Walk & Camera View Mode',
                    items: [
                      { id: 'enc1',       label: 'Enc 1 → Strafe Left / Right',        color: '#ef4444' },
                      { id: 'encLoad',    label: 'Enc Load → Walk Forward / Back',     color: '#22c55e' },
                      { id: 'enc2',       label: 'Enc 2 → Walk Elevation Up / Down',   color: '#3b82f6' },
                      { id: 'jog',        label: 'Jog Shuttle → Look Left / Right',    color: '#00f2fe' },
                      { id: 'faderA',     label: `Fader A → Walk Speed (${spdTxt})`,   color: '#facc15' },
                      { id: 'faderB',     label: 'Fader B → Look Pitch Up / Down',     color: '#38bdf8' },
                      { id: 'crossfader', label: 'Crossfader → Orbit Left / Right',    color: '#c084fc' },
                      { id: 'gainA',      label: 'Gain A → Pivot Depth Distance',      color: '#ff8c00' },
                      { id: 'hiA',        label: 'Hi A → Lens FOV',                    color: '#a3e635' },
                      { id: 'cue',        label: 'Cue → Reset Wide Room View',         color: '#ef4444' }
                    ]
                  },
                  drone: {
                    label: 'Fly Workshop Drone',
                    items: [
                      { id: 'jog',        label: 'Jog Shuttle → Drone Yaw',            color: '#00f2fe' },
                      { id: 'faderA',     label: 'Fader A → Climb / Descend (0.5=0)',  color: '#a3e635' },
                      { id: 'faderB',     label: 'Fader B → Fly Fwd / Back (0.5=0)',   color: '#ff8c00' },
                      { id: 'crossfader', label: 'Crossfader → Strafe L / R (0.5=0)',  color: '#facc15' },
                      { id: 'gainA',      label: 'Gain A → Cruise Speed',              color: '#f43f5e' },
                      { id: 'fx1',        label: 'FX1 → Toggle Drone FPV Cam',         color: '#c084fc' },
                      { id: 'cue',        label: 'Cue → Return Home to Desk',          color: '#ef4444' }
                    ]
                  }
                };

                const prof = base[tgt] || base.gears;
                const custom = this._customTargetColors[tgt] || {};
                const colorMap = {};
                prof.items.forEach((it) => {
                  colorMap[it.id] = custom[it.id] || it.color;
                });
                return { profile: prof, colorMap };
              }

  _syncTargetColorsAndIndicators() {
          const { profile, colorMap } = this._getTargetControlProfiles();
          const labelsMap = {};
          profile.items.forEach((it) => { labelsMap[it.id] = it.label; });
          if (this._djController) {
            this._djController.setControlColors(colorMap, labelsMap, profile.label);
            if (this._controlRouter?.hasAdapter(this._djTargetId) && !this._syncingRouterOutputs) {
              this._syncingRouterOutputs = true;
              try {
                this._controlRouter.syncToController(this._djTargetId, this._djController, { workshop: this });
              } finally {
                this._syncingRouterOutputs = false;
              }
            }
          }
          this._renderDjColorLegend?.(profile, colorMap);
          this._updateTargetIndicators(colorMap);
        }
  _ensureTargetIndicators() {
        if (this._targetIndicatorGroup || !this.app?.THREE || !this.workshopScene?.root) return;
        const THREE = this.app.THREE;

        const root = new THREE.Group();
        root.name = 'WorkshopTargetIndicators';
        root.raycast = () => {};

        const makeCircleGroup = (r, tube, withArrows = true) => {
          const g = new THREE.Group();
          const mat = new THREE.MeshBasicMaterial({
            color: 0xff8c00,
            transparent: true,
            opacity: 0.90,
            toneMapped: false
          });
          const torus = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 10, 48), mat);
          torus.raycast = () => {};
          g.add(torus);

          if (withArrows) {
            for (let i = 0; i < 4; i++) {
              const a = (i * Math.PI) / 2;
              const tick = new THREE.Mesh(new THREE.BoxGeometry(tube * 2.2, tube * 4.5, tube * 2.2), mat);
              tick.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
              tick.rotation.z = a;
              tick.raycast = () => {};
              g.add(tick);
            }
          }
          g.userData.mat = mat;
          g.visible = false;
          return g;
        };

        this._gearRingIndicator = makeCircleGroup(0.32, 0.011, true);
        this._gearRingIndicator.rotation.y = Math.PI / 2;

        this._gearPinionIndicator = makeCircleGroup(0.14, 0.009, true);

        this._machineYawIndicator = makeCircleGroup(0.56, 0.014, true);
        this._machineYawIndicator.rotation.x = Math.PI / 2;

        this._teacupIndicator = makeCircleGroup(0.13, 0.008, true);
        this._teacupIndicator.rotation.x = Math.PI / 2;

        this._dimmerIndicator = makeCircleGroup(0.11, 0.007, false);
        this._dimmerIndicator.rotation.y = Math.PI / 2;

        this._droneIndicator = makeCircleGroup(0.22, 0.009, true);
        this._droneIndicator.rotation.x = Math.PI / 2;

        root.add(
          this._gearRingIndicator,
          this._gearPinionIndicator,
          this._machineYawIndicator,
          this._teacupIndicator,
          this._dimmerIndicator,
          this._droneIndicator
        );
        this.workshopScene.root.add(root);
        this._targetIndicatorGroup = root;
      }

  _updateTargetIndicators(colorMap = null) {
          this._ensureTargetIndicators();
          if (!this._targetIndicatorGroup) return;

          const cMap = colorMap || this._getTargetControlProfiles().colorMap;
          const jogColor = cMap.jog || '#ff8c00';

          const all = [
            this._gearRingIndicator,
            this._gearPinionIndicator,
            this._machineYawIndicator,
            this._teacupIndicator,
            this._dimmerIndicator,
            this._droneIndicator
          ];
          all.forEach((g) => { if (g) g.visible = false; });

          if (!this._djController) return;
          const target = this._djTargetId || 'gears';
          const THREE = this.app.THREE;

          if (target === 'gears' && this._gearsExhibit?.isMounted && this._gearsExhibit.gearsInstance) {
            const gearsInst = this._gearsExhibit.gearsInstance;
            const part = this._gearsJogPart || 'ring';
            if (part === 'ring' && gearsInst.ringGearGroup) {
              const wp = new THREE.Vector3();
              gearsInst.ringGearGroup.getWorldPosition(wp);
              const quat = new THREE.Quaternion();
              gearsInst.ringGearGroup.getWorldQuaternion(quat);
              this._gearRingIndicator.position.copy(wp);
              const localFront = new THREE.Vector3(-0.08, 0, 0).applyQuaternion(quat);
              this._gearRingIndicator.position.add(localFront);
              this._gearRingIndicator.quaternion.copy(quat);
              this._gearRingIndicator.rotateY(Math.PI / 2);
              this._gearRingIndicator.userData.mat.color.set(jogColor);
              this._gearRingIndicator.visible = true;
            } else if (gearsInst.pinionGroup) {
              const wp = new THREE.Vector3();
              gearsInst.pinionGroup.getWorldPosition(wp);
              const quat = new THREE.Quaternion();
              gearsInst.pinionGroup.getWorldQuaternion(quat);
              this._gearPinionIndicator.position.copy(wp);
              const localFront = new THREE.Vector3(0, 0, 0.24).applyQuaternion(quat);
              this._gearPinionIndicator.position.add(localFront);
              this._gearPinionIndicator.quaternion.copy(quat);
              this._gearPinionIndicator.userData.mat.color.set(cMap.pflB || jogColor);
              this._gearPinionIndicator.visible = true;
            }
          } else if (target === 'machine' && this._embeddedMachine?.machineRoot) {
            const mp = this._embeddedMachine.machineRoot.position;
            this._machineYawIndicator.position.set(mp.x, 0.56, mp.z);
            this._machineYawIndicator.rotation.z = -(this._embeddedMachine.machineRoot.rotation.y || 0);
            this._machineYawIndicator.userData.mat.color.set(jogColor);
            this._machineYawIndicator.visible = true;
          } else if (target === 'teacup' && Array.isArray(this.workshopScene?.teacups) && this.workshopScene.teacups.length > 0) {
            const idx = (this._djCupIdx || 0) % this.workshopScene.teacups.length;
            const cupObj = this.workshopScene.teacups[idx]?.getObject3D?.();
            if (cupObj) {
              const wp = new THREE.Vector3();
              cupObj.getWorldPosition(wp);
              this._teacupIndicator.position.set(wp.x, wp.y + 0.015, wp.z);
              this._teacupIndicator.rotation.z = -(cupObj.rotation.y || 0);
              this._teacupIndicator.userData.mat.color.set(jogColor);
              this._teacupIndicator.visible = true;
            }
          } else if (target === 'lights' && this.workshopScene?._dimmerKnobMesh) {
            const wp = new THREE.Vector3();
            this.workshopScene._dimmerKnobMesh.getWorldPosition(wp);
            this._dimmerIndicator.position.set(wp.x - 0.03, wp.y, wp.z);
            this._dimmerIndicator.userData.mat.color.set(cMap.faderA || jogColor);
            this._dimmerIndicator.visible = true;
          } else if (target === 'drone' && this._workshopDrone) {
            this._droneIndicator.position.copy(this._workshopDrone.group.position);
            this._droneIndicator.position.y -= 0.04;
            this._droneIndicator.rotation.z = -(this._workshopDrone.group.rotation.y || 0);
            this._droneIndicator.userData.mat.color.set(jogColor);
            this._droneIndicator.visible = true;
          }

          if (target === 'object' || target === 'prop') {
            this._updateObjectAxisGizmo();
          }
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

      // Park on the front-left of the workbench facing diagonally across the room toward Gears & Human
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

          // 0. Smooth MIX-101 floor scoot animation (always stays upright on floor)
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

          // 1. View Walk / Fly Speed Sliders (from MIX-101 'view' target)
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

          // 2. Flyable Workshop Drone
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

  async spawnDjController(socketKey = null, targetId = null, opts = {}) {
            if (!this.workshopScene || !this.app?.THREE) return null;
            const THREE = this.app.THREE;
            await this._ensureDjControllerClass();

            const sockets = this.workshopScene.getMountSockets();
            const chosenSocketKey = socketKey || this._djSocketKey || 'gears_front';
            const sock = sockets[chosenSocketKey] || sockets.gears_front;
            this._djSocketKey = chosenSocketKey;
            this._djTargetId = targetId || this._djTargetId || sock.defaultTarget || 'gears';

            if (this._djTargetId === 'drone') {
              this._ensureDroneBuilt();
            }

            this.unmountDjController(true);

            if (chosenSocketKey === 'console_stand' && this._embeddedMachine) {
              this._swappedOutConsole = true;
              if (this._embeddedMachine.setConsoleEnabled) {
                await this._embeddedMachine.setConsoleEnabled(false);
              }
            }

            const wrapper = new THREE.Group();
            wrapper.name = 'WorkshopDjControllerWrapper';
            wrapper.userData.isRoomPropRoot = true;
            wrapper.userData.roomPropId = 'WorkshopDjControllerWrapper';
            wrapper.userData.roomPropLabel = 'MIX-101 Controller & Stand';
            wrapper.position.set(sock.pos[0], sock.pos[1], sock.pos[2]);
            wrapper.rotation.y = sock.rotY || 0;

            if (opts.resetPos) {
              if (Array.isArray(this._roomEdits)) {
                this._roomEdits = this._roomEdits.filter((r) => r.id !== 'WorkshopDjControllerWrapper');
                try { localStorage.setItem('luno_workshop_room_edits_v1', JSON.stringify(this._roomEdits)); } catch (e) {}
              }
            } else {
              try {
                const raw = localStorage.getItem('luno_workshop_room_edits_v1');
                const list = raw ? JSON.parse(raw) : [];
                const saved = Array.isArray(list) ? list.find((r) => r.id === 'WorkshopDjControllerWrapper') : null;
                if (saved) {
                  const D2R = Math.PI / 180;
                  if (Array.isArray(saved.position)) wrapper.position.set(saved.position[0], saved.position[1], saved.position[2]);
                  if (Array.isArray(saved.rotationDeg)) wrapper.rotation.set(saved.rotationDeg[0] * D2R, saved.rotationDeg[1] * D2R, saved.rotationDeg[2] * D2R);
                  if (Array.isArray(saved.scale)) wrapper.scale.set(saved.scale[0], saved.scale[1], saved.scale[2]);
                }
              } catch (e) {}
            }

            this.workshopScene.root.add(wrapper);
            this._djWrapper = wrapper;
            if (!this._selectedRoomObj) {
              this._selectedRoomObj = wrapper;
            }

            let ctrlParent = wrapper;
            let ctrlPos = [0, 0, 0];
            let tiltX = 0;

            const wantPairedMic = this._workshopSettings.micAutoSpawn !== false || this._micSocketKey === 'next_to_midi' || Boolean(this._microphone3D);
            if (sock.useStand) {
              const builtStand = this._buildControllerStand(THREE, wantPairedMic);
              wrapper.add(builtStand.stand);
              this._djStand = builtStand.stand;
              ctrlParent = builtStand.trayGrp;
              ctrlPos = [0, 0.002, 0];
              tiltX = 0;
            }

            const desiredMode = this._midiViewMode || this._workshopSettings.midiViewMode || '3d';
            const dj = globalThis.DjController.mountInto(THREE, ctrlParent, {
              position: ctrlPos,
              scale: 0.018,
              tiltX,
              mode: desiredMode,
              overlayContainer: this.rootElement,
              midiEnabled: this._djMidiListen !== false,
              env: this.env,
              onStatusChange: (msg) => {
                if (this._feedbackEl) this._feedbackEl.textContent = `🎛️ ${msg}`;
                if (this._djStatusEl) this._djStatusEl.textContent = msg;
              },
              onModeChange: (nextMode) => {
                this._midiViewMode = nextMode;
                this._workshopSettings.midiViewMode = nextMode;
                this._saveSettings();
                if (this._djWrapper) this._djWrapper.visible = (nextMode !== '2d');
                this._syncDjUiState?.();
              },
              onControlEvent: (evt) => this._routeDjControlEvent(evt)
            });

            this._djController = dj;
            if (desiredMode === '2d') {
              wrapper.visible = false;
            }
            this._syncTargetColorsAndIndicators();

            if (wantPairedMic && (this._microphone3D || this._micSocketKey === 'next_to_midi' || sock.useStand)) {
              await this.spawnMicrophone('next_to_midi');
            }

            this._syncDjUiState?.();
            if (this._feedbackEl) {
              this._feedbackEl.textContent = `MIX-101 ready (${desiredMode.toUpperCase()} • ${this._djMidiListen !== false ? 'Web MIDI ON' : 'Web MIDI paused'}) — hold any control + move hardware to bind.`;
            }
            return dj;
          }

  async unmountDjController(keepSwapState = false) {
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
          if (!keepSwapState && this._micSocketKey === 'next_to_midi') {
            this.unmountMicrophone(false);
          }
          if (!keepSwapState && this._swappedOutConsole) {
            this._swappedOutConsole = false;
            if (this._workshopSettings.consoleEnabled !== false && this._embeddedMachine?.setConsoleEnabled) {
              await this._embeddedMachine.setConsoleEnabled(true);
              this._repositionMachineConsole();
            }
          }
          this._updateTargetIndicators();
          this._syncDjUiState?.();
        }

  _routeDjControlEvent(evt) {
              if (!evt) return;
              if (!this._djLastControlValues) this._djLastControlValues = new Map();
              const target = this._djTargetId || 'gears';
              const { controlId, value, delta, active } = evt;

              if (this._djController?.viewMode !== '2d') {
                this._pulseDj3DControl(controlId, evt);
              }

              if (value !== undefined && Number.isFinite(Number(value))) {
                this._djLastControlValues.set(controlId, Number(value));
              }

              const btnOverrides = this._getButtonActionOverrides();
              if (btnOverrides[controlId] && btnOverrides[controlId] !== 'auto') {
                if (this._runCustomButtonAction(btnOverrides[controlId])) return;
              }

              if (controlId === 'select') {
                const order = ['human', 'lamp', 'chair', 'object', 'gears', 'machine', 'teacup', 'lights', 'view', 'drone'];
                const normTarget = target === 'prop' ? 'object' : target;
                const nextIdx = (order.indexOf(normTarget) + 1) % order.length;
                this._djTargetId = order[nextIdx];
                if (this._djTargetId === 'drone') this._ensureDroneBuilt();
                if (this._djTargetId === 'human' && !this._activeHuman) this.spawnHuman('floor', true);
                if (this._djTargetId === 'object' && !this._selectedRoomObj) this._selectedRoomObj = this._djWrapper || null;
                this._syncTargetColorsAndIndicators();
                this._updateHumanJointGizmo();
                this._updateObjectAxisGizmo();
                this._syncDjUiState?.();
                if (this._feedbackEl) this._feedbackEl.textContent = `🎛️ MIX-101 Target → ${this._djTargetId.toUpperCase()}`;
                return;
              }

              if (controlId === 'sync') {
                this._runCustomButtonAction('toggleViewMode');
                return;
              }

              if (this._controlRouter?.hasAdapter(target)) {
                const handled = this._controlRouter.routeEvent(target, evt, {
                  workshop: this,
                  getSpeed: () => this._getEncoderSpeed()
                });
                if (handled) {
                  this._syncTargetColorsAndIndicators();
                  return;
                }
              }

              const hslHex = (h01) => {
                const c = new this.app.THREE.Color().setHSL(((h01 % 1) + 1) % 1, 0.85, 0.52);
                return '#' + c.getHexString();
              };

              const moveObjInSpace = (obj, ctrlId, dVal, val01) => {
                const THREE = this.app.THREE;
                const gi = this._glbInspector;
                const speed = this._getEncoderSpeed();
                const propId = obj.userData?.glbPropId;
                const glbEntry = (propId && gi?.entries?.has(propId)) ? gi.entries.get(propId) : null;
                const isGearsPlinth = obj === this.workshopScene?._gearsPlinthGroup;

                if (ctrlId === 'enc2' && obj === this._djWrapper && this._djStand) {
                  const curH = Number(this._workshopSettings?.djStandHeight ?? 0.78);
                  const nextH = this.setDjStandHeight(curH + (-dVal) * 0.16 * speed);
                  if (this._feedbackEl) this._feedbackEl.textContent = `🎛️ Stand Height: ${nextH.toFixed(2)}m (Controller + Mic)`;
                  return;
                }

                const moveWorld = (dx, dy, dz) => {
                  if (glbEntry) {
                    glbEntry.state.x += dx;
                    glbEntry.state.y = Math.max(-0.5, glbEntry.state.y + dy);
                    glbEntry.state.z += dz;
                    gi._applyTransform(glbEntry);
                  } else {
                    const wp = new THREE.Vector3();
                    obj.getWorldPosition(wp);
                    const nextY = Math.max(0, wp.y + dy);
                    const actualDy = nextY - wp.y;
                    wp.x += dx;
                    wp.y = nextY;
                    wp.z += dz;
                    if (obj.parent) {
                      obj.position.copy(obj.parent.worldToLocal(wp));
                    } else {
                      obj.position.copy(wp);
                    }
                    obj.updateMatrixWorld(true);
                    if (obj.userData?.humanInstance) {
                      obj.userData.humanInstance.transformOptions.position = { x: obj.position.x, y: obj.position.y, z: obj.position.z };
                    }
                    if (isGearsPlinth && this._gearsExhibit?.mountGroup) {
                      this._gearsExhibit.mountGroup.position.x += dx;
                      this._gearsExhibit.mountGroup.position.y += actualDy;
                      this._gearsExhibit.mountGroup.position.z += dz;
                      this._gearsExhibit.mountGroup.updateMatrixWorld(true);
                    }
                  }
                };

                const syncRotToGlb = () => {
                  if (!glbEntry) return;
                  const R2D = 180 / Math.PI;
                  glbEntry.state.x = obj.position.x;
                  glbEntry.state.y = obj.position.y;
                  glbEntry.state.z = obj.position.z;
                  glbEntry.state.rx = obj.rotation.x * R2D;
                  glbEntry.state.ry = obj.rotation.y * R2D;
                  glbEntry.state.rz = obj.rotation.z * R2D;
                  glbEntry.state.scale = obj.scale.x;
                  gi._syncUi?.();
                };

                const moveRate = 0.35 * speed;
                const rotRate = 0.65 * speed;
                const moveAxes = this._getObjectMoveAxes(obj);

                if (ctrlId === 'enc1' && moveAxes) {
                  const step = (-dVal) * moveRate;
                  moveWorld(moveAxes.enc1Axis.x * step, moveAxes.enc1Axis.y * step, moveAxes.enc1Axis.z * step);
                } else if (ctrlId === 'encLoad' && moveAxes) {
                  const step = (-dVal) * moveRate;
                  moveWorld(moveAxes.encLoadAxis.x * step, moveAxes.encLoadAxis.y * step, moveAxes.encLoadAxis.z * step);
                } else if (ctrlId === 'enc2' && moveAxes) {
                  const step = (-dVal) * moveRate;
                  moveWorld(moveAxes.enc2Axis.x * step, moveAxes.enc2Axis.y * step, moveAxes.enc2Axis.z * step);
                } else if (ctrlId === 'jog') {
                  obj.rotation.y += dVal * rotRate;
                  obj.updateMatrixWorld(true);
                  if (isGearsPlinth && this._gearsExhibit?.mountGroup) {
                    this._syncGearsTableFit();
                  }
                  syncRotToGlb();
                } else if (ctrlId === 'crossfader') {
                  obj.rotation.y = (val01 - 0.5) * Math.PI * 2;
                  obj.updateMatrixWorld(true);
                  if (isGearsPlinth && this._gearsExhibit?.mountGroup) {
                    this._syncGearsTableFit();
                  }
                  syncRotToGlb();
                } else if (ctrlId === 'faderB') {
                  const sc = 0.25 + val01 * 2.0;
                  if (glbEntry) {
                    glbEntry.state.scale = sc;
                    gi._applyTransform(glbEntry);
                  } else {
                    obj.scale.setScalar(sc);
                    obj.updateMatrixWorld(true);
                    if (isGearsPlinth && this._gearsExhibit?.mountGroup) {
                      this._syncGearsTableFit();
                    }
                  }
                } else if (ctrlId === 'cue') {
                  const box = new THREE.Box3().setFromObject(obj);
                  if (!box.isEmpty()) moveWorld(0, -box.min.y, 0);
                } else if (ctrlId === 'play' && glbEntry && gi) {
                  gi.placeOnOpenDeskSpot(glbEntry);
                } else if (ctrlId === 'ab' && glbEntry && gi) {
                  gi._toggleChromeOnEntry(glbEntry, !glbEntry.chromeApplied);
                }

                if (glbEntry) gi._syncUi?.();
                this._recordRoomEdit(obj);
                this._updateObjectAxisGizmo();
              };

              if (target === 'object' || target === 'prop') {
                if (controlId === 'faderA') {
                  this._encoderSpeedScale = value;
                  if (this._feedbackEl) this._feedbackEl.textContent = `⚡ Encoder Speed: ${this._getEncoderSpeed().toFixed(2)}x`;
                  return;
                }
                if (controlId === 'fx2') {
                  this._toggleObjectMoveMode();
                  return;
                }

                const gi = this._glbInspector;
                const allGlb = gi?._getAllEntries?.() || [];
                if ((controlId === 'pflA' || controlId === 'pflB') && allGlb.length > 0 && gi) {
                  const curEntry = gi._getActiveEntry?.();
                  const curIdx = curEntry ? Math.max(0, allGlb.findIndex((e) => e.id === curEntry.id)) : 0;
                  const nextIdx = (curIdx + (controlId === 'pflB' ? 1 : allGlb.length - 1)) % allGlb.length;
                  gi.activeId = allGlb[nextIdx].id;
                  this._selectedRoomObj = allGlb[nextIdx].group;
                  gi._syncUi?.();
                  this._syncTargetColorsAndIndicators();
                  this._updateObjectAxisGizmo();
                  if (this._feedbackEl) this._feedbackEl.textContent = `📦 Selected: ${allGlb[nextIdx].label}`;
                  return;
                }
                if (controlId === 'fx1' && gi) {
                  gi.openDialog(this.env);
                  return;
                }

                const obj = this._selectedRoomObj || gi?._getActiveEntry?.()?.group || this._djWrapper;
                if (!obj) return;
                this._selectedRoomObj = obj;

                moveObjInSpace(obj, controlId, delta, value);
                const lbl = obj.userData?.roomPropLabel || obj.name || 'Object';
                if (this._feedbackEl && obj !== this._djWrapper) {
                  this._feedbackEl.textContent = `📦 ${lbl}: (${obj.position.x.toFixed(2)}, ${obj.position.y.toFixed(2)}, ${obj.position.z.toFixed(2)})`;
                }
                return;
              }

              if (target === 'human') {
                const h = this._activeHuman;
                if (!h) return;
                if (!h.selectedJoint) h.selectJoint('rightShoulder');

                const { jName, axes, slots } = this._getHumanAxisSlots(h);
                const speed = this._getEncoderSpeed();
                const degRate = 48 * speed;

                const driveAxisAbs = (ax, norm01) => {
                  if (!ax) return;
                  if (h.gizmo && h.gizmo.activeAxisKey !== ax.key) {
                    h.gizmo.setActiveAxis(ax.key);
                  }
                  const deg = ax.min + norm01 * (ax.max - ax.min);
                  h.applyJointAxesStream(jName, { valuesDeg: { [ax.key]: deg } });
                };

                const driveAxisDelta = (ax, dRad) => {
                  if (!ax) return;
                  if (h.gizmo && h.gizmo.activeAxisKey !== ax.key) {
                    h.gizmo.setActiveAxis(ax.key);
                  }
                  const dDeg = (-dRad) * degRate;
                  h.applyJointAxesStream(jName, { deltaDeg: { [ax.key]: dDeg } });
                };

                let jogLabel = '';
                if (controlId === 'enc1') {
                  driveAxisDelta(slots.red.axis, delta);
                } else if (controlId === 'encLoad') {
                  driveAxisDelta(slots.green.axis, delta);
                } else if (controlId === 'enc2') {
                  driveAxisDelta(slots.blue.axis, delta);
                } else if (controlId === 'faderA') {
                  driveAxisAbs(slots.red.axis, value);
                } else if (controlId === 'faderB') {
                  driveAxisAbs(slots.green.axis, value);
                } else if (controlId === 'crossfader') {
                  driveAxisAbs(slots.blue.axis, value);
                } else if (controlId === 'jog') {
                  const closest = this._getHumanViewClosestAxis(h);
                  if (closest) {
                    if (h.gizmo && h.gizmo.activeAxisKey !== closest.axis.key) {
                      h.gizmo.setActiveAxis(closest.axis.key);
                    }
                    const dDeg = closest.sign * (-delta) * degRate;
                    h.applyJointAxesStream(jName, { deltaDeg: { [closest.axis.key]: dDeg } });
                    jogLabel = ` • Jog→${closest.axis.key}`;
                  }
                } else if (controlId === 'lowA') {
                  this._encoderSpeedScale = value;
                  if (this._feedbackEl) this._feedbackEl.textContent = `⚡ Human Speed: ${this._getEncoderSpeed().toFixed(2)}x`;
                  return;
                } else if (controlId === 'gainA') {
                  h.setTransform({ orientation: { y: (value - 0.5) * 360 } });
                } else if (controlId === 'hiA') {
                  h.setTransform({ position: { x: (value - 0.5) * 3.0 } });
                } else if (controlId === 'midA') {
                  h.setTransform({ position: { z: (value - 0.5) * 3.0 } });
                } else if (controlId === 'lowB') {
                  h.setTransform({ position: { y: value * 2.62 } });
                } else if (controlId === 'gainB') {
                  h.setTransform({ scale: 0.14 + value * 1.15 });
                } else if (controlId === 'hiB') {
                  const side = jName.startsWith('right') ? 'right' : (jName.startsWith('left') ? 'left' : 'both');
                  h.setHandOptions?.({
                    fingerCurl: value,
                    thumbCurl: value * 0.85,
                    fingerCurls: { thumb: null, index: null, middle: null, ring: null, pinky: null }
                  }, side);
                } else if (controlId === 'midB') {
                  const side = jName.startsWith('right') ? 'right' : (jName.startsWith('left') ? 'left' : 'both');
                  h.setHandOptions?.({ fingerSpread: value, thumbSpread: 0.15 + value * 0.85 }, side);
                } else if (controlId === 'pflA' || controlId === 'pflB') {
                  const names = Object.keys(globalThis.HumanPresets?.JOINT_LIMITS || h.joints || {});
                  if (names.length) {
                    const idx = names.indexOf(jName);
                    const next = names[(idx + (controlId === 'pflB' ? 1 : names.length - 1)) % names.length];
                    h.selectJoint(next);
                    this._syncTargetColorsAndIndicators();
                  }
                } else if (controlId === 'play') {
                  const presets = Object.keys(globalThis.HumanPresets?.POSE_PRESETS || {});
                  if (presets.length) {
                    h._presetIdx = ((h._presetIdx || 0) + 1) % presets.length;
                    h.setPosePreset(presets[h._presetIdx]);
                  }
                } else if (controlId === 'ab') {
                  this.setHumanFigure();
                } else if (controlId === 'fx1') {
                  this.toggleHumanDance();
                } else if (controlId === 'fx2' && this._humans) {
                  this._activeHuman = (h._variantKey === 'floor' && this._humans.mini) ? this._humans.mini : (this._humans.floor || h);
                  this._syncTargetColorsAndIndicators();
                } else if (controlId === 'cue') {
                  h.setPosePreset('neutral');
                }

                this._updateHumanJointGizmo();
                const curPose = h.pose?.[h.selectedJoint] || {};
                const readout = axes.map((ax) => `${ax.key}:${Math.round(curPose[ax.key] || 0)}°`).join(' ');
                if (this._feedbackEl) {
                  this._feedbackEl.textContent = `🧍 ${h.selectedJoint} [${readout}]${jogLabel}`;
                }
                return;
              }

              if (target === 'gears') {
                const g = this._gearsExhibit;
                const gearsInst = g?.gearsInstance;

                if (controlId === 'pflA') {
                  this._gearsJogPart = 'ring';
                  this._updateTargetIndicators();
                  if (this._feedbackEl) this._feedbackEl.textContent = '⚙️ Jog coupled to LARGE RING GEAR (bidirectional)';
                  return;
                }
                if (controlId === 'pflB') {
                  this._gearsJogPart = 'pinion';
                  this._updateTargetIndicators();
                  if (this._feedbackEl) this._feedbackEl.textContent = '⚙️ Jog coupled to SMALL PINION GEAR (bidirectional)';
                  return;
                }

                if (!g?.isMounted) return;

                const updateGearsDebounced = (patch) => {
                  if (gearsInst && typeof gearsInst.updateGearParams === 'function') {
                    gearsInst.updateGearParams(patch, { debounceMs: 45 });
                  } else {
                    g.updateGearParams?.(patch);
                  }
                  setTimeout(() => this._syncGearsUiFromInstance?.(), 60);
                };

                if (controlId === 'jog' && gearsInst) {
                  if (!gearsInst.isPaused) g.setMotorEnabled(false);
                  const part = this._gearsJogPart || 'ring';
                  if (part === 'pinion') {
                    const dPinion = -delta * 1.4;
                    const dRing = -(gearsInst.pinionTeeth / gearsInst.ringTeeth) * dPinion;
                    gearsInst.gearAngle = (gearsInst.gearAngle || 0) + dRing;
                  } else {
                    gearsInst.gearAngle = (gearsInst.gearAngle || 0) - delta * 1.1;
                  }
                  const pAng = -(gearsInst.ringTeeth / gearsInst.pinionTeeth) * gearsInst.gearAngle;
                  if (gearsInst.ringGearGroup) gearsInst.ringGearGroup.rotation.x = gearsInst.gearAngle;
                  if (gearsInst.pinionGroup) gearsInst.pinionGroup.rotation.z = pAng;
                  if (gearsInst.ringCarrierCageGroup) gearsInst.ringCarrierCageGroup.rotation.z = 0.5 * gearsInst.gearAngle;
                  if (gearsInst.pinionCageGroup) gearsInst.pinionCageGroup.rotation.z = 0.5 * pAng;
                  this._updateTargetIndicators();
                } else if (controlId === 'play') {
                  g.setMotorEnabled(Boolean(active));
                } else if (controlId === 'cue' && gearsInst) {
                  gearsInst.gearAngle = 0;
                  if (gearsInst.ringGearGroup) gearsInst.ringGearGroup.rotation.x = 0;
                  if (gearsInst.pinionGroup) gearsInst.pinionGroup.rotation.z = 0;
                } else if (controlId === 'ab') {
                  g.setReverseDirection?.(Boolean(active));
                } else if (controlId === 'fx1') {
                  g.setTeethOnly(Boolean(active));
                } else if (controlId === 'fx2') {
                  const modes = ['machined', 'isomesh', 'xray', 'zebra', 'patches'];
                  const cur = gearsInst?.renderMode || 'machined';
                  const next = modes[(modes.indexOf(cur) + 1) % modes.length];
                  gearsInst?.setRenderMode?.(next);
                  this._workshopSettings.gearsRenderMode = next;
                  this._syncGearsUiFromInstance?.();
                } else if (controlId === 'faderA') {
                  g.setSpeed(value * 1.5);
                } else if (controlId === 'faderB') {
                  updateGearsDebounced({ offset: 0.10 + value * 0.44 });
                } else if (controlId === 'crossfader') {
                  updateGearsDebounced({ shaftAngleDeg: Math.round(70 + value * 40) });
                } else if (controlId === 'gainA') {
                  gearsInst?.setMaterialSettings?.({ ringColor: hslHex(value) });
                  this._syncGearsUiFromInstance?.();
                } else if (controlId === 'hiA') {
                  gearsInst?.setMaterialSettings?.({ pinionColor: hslHex(value) });
                  this._syncGearsUiFromInstance?.();
                } else if (controlId === 'midA') {
                  gearsInst?.setMaterialSettings?.({ metalness: value });
                } else if (controlId === 'lowA') {
                  gearsInst?.setMaterialSettings?.({ roughness: 0.04 + value * 0.80 });
                } else if (controlId === 'gainB') {
                  gearsInst?.setMaterialSettings?.({ envIntensity: value * 2.5 });
                } else if (controlId === 'hiB') {
                  updateGearsDebounced({ pressureAngleDeg: 18 + value * 10 });
                } else if (controlId === 'midB') {
                  updateGearsDebounced({ pinionTeeth: Math.round(7 + value * 9) });
                } else if (controlId === 'lowB') {
                  updateGearsDebounced({ ringTeeth: Math.round(20 + value * 24) });
                } else if (controlId === 'encLoad') {
                  const presets = ['steel_bronze', 'crimson_steel', 'crimson_gun', 'cobalt_gold', 'titanium_copper', 'emerald_brass', 'cad_clay'];
                  const step = Math.round((gearsInst?._presetIdx || 0) + Math.sign(-delta || 1));
                  const idx = ((step % presets.length) + presets.length) % presets.length;
                  if (gearsInst) gearsInst._presetIdx = idx;
                  gearsInst?.setMaterialPreset?.(presets[idx]);
                  this._syncGearsUiFromInstance?.();
                }
                return;
              }

              if (target === 'machine') {
                if (controlId === 'jog') {
                  this.applyControlValue('machine', 'jogYaw', -delta * 1.5);
                  this._updateTargetIndicators();
                } else if (controlId === 'crossfader') {
                  this.applyControlValue('machine', 'yaw', (value - 0.5) * Math.PI * 2);
                  this._updateTargetIndicators();
                } else if (controlId === 'play') {
                  this.applyControlValue('machine', 'fire', true);
                } else if (controlId === 'ab') {
                  this.applyControlValue('machine', 'reward', true);
                } else if (controlId === 'cue') {
                  this.applyControlValue('machine', 'punish', true);
                } else if (controlId === 'fx1') {
                  this.setConsoleIncluded(!this._workshopSettings.consoleEnabled);
                } else if (controlId === 'fx2') {
                  this.setMachineYaw(0);
                  this._updateTargetIndicators();
                } else if (controlId === 'faderA' && this._embeddedMachine && this.workshopScene) {
                  const val = 0.20 + value * 0.50;
                  this._workshopSettings.machineScale = val;
                  const placement = this.workshopScene.buildMachineCradle('floor-pedestal', val, this._embeddedMachine._getFrameDims());
                  this._embeddedMachine.setMountTransform([placement.x, placement.y, placement.z], placement.scale);
                } else if (controlId === 'faderB' || controlId === 'gainA') {
                  this.applyControlValue('lights', 'lightLevel', value * 1.5);
                }
                return;
              }

              if (target === 'lights') {
                if (controlId === 'faderA' || controlId === 'gainA') {
                  this.applyControlValue('lights', 'lightLevel', value * 1.5);
                } else if (controlId === 'faderB') {
                  this.applyControlValue('lights', 'fanSpeed', value * 12);
                } else if (controlId === 'crossfader') {
                  this.applyControlValue('lights', 'hologramSpeed', (value - 0.5) * 10);
                } else if (controlId === 'jog') {
                  const next = Math.max(0, Math.min(1.5, Number(this._workshopSettings.lightLevel ?? 0.45) - delta * 0.35));
                  this.applyControlValue('lights', 'lightLevel', next);
                } else if (controlId === 'play') {
                  this.applyControlValue('lights', 'luxoLamp', Boolean(active));
                } else if (controlId === 'cue') {
                  this.applyControlValue('lights', 'teslaBurst', 4.5);
                } else if (controlId === 'ab') {
                  this.workshopScene?.setTeslaContinuous?.(Boolean(active));
                } else if (controlId === 'fx1') {
                  this.applyControlValue('lights', 'studioLights', Boolean(active));
                } else if (controlId === 'fx2') {
                  const modes = ['shaded-edges', 'clay-edges', 'wireframe-dark', 'wireframe-white', 'shaded'];
                  const cur = this._workshopSettings.renderMode || 'shaded-edges';
                  const next = modes[(modes.indexOf(cur) + 1) % modes.length];
                  this._workshopSettings.renderMode = next;
                  this.workshopScene?.setRenderMode(next);
                  this._embeddedMachine?.setWorkshopRenderMode(next);
                }
                return;
              }

              if (target === 'teacup') {
                const cups = this.workshopScene?.teacups || [];
                if (cups.length === 0) return;
                this._djCupIdx = this._djCupIdx || 0;
                const opt = { cupIndex: this._djCupIdx % cups.length };
                const cupObj = cups[opt.cupIndex]?.getObject3D?.();

                if (controlId === 'faderA') {
                  this._encoderSpeedScale = value;
                  if (this._feedbackEl) this._feedbackEl.textContent = `⚡ Cup Move Speed: ${this._getEncoderSpeed().toFixed(2)}x`;
                } else if (controlId === 'enc1' || controlId === 'encLoad' || controlId === 'enc2') {
                  if (cupObj) {
                    this._selectedRoomObj = cupObj;
                    moveObjInSpace(cupObj, controlId, delta, value);
                  }
                } else if (controlId === 'pflA' || controlId === 'pflB') {
                  this._djCupIdx = (this._djCupIdx + (controlId === 'pflB' ? 1 : cups.length - 1)) % cups.length;
                  this._selectedRoomObj = cups[this._djCupIdx]?.getObject3D?.() || this._selectedRoomObj;
                  this._updateTargetIndicators();
                  this._updateObjectAxisGizmo();
                  if (this._feedbackEl) this._feedbackEl.textContent = `☕ Selected ${cups[this._djCupIdx].title}`;
                } else if (controlId === 'jog') {
                  this.applyControlValue('teacup', 'jogYaw', -delta * 2.0, opt);
                  if (cupObj) this._recordRoomEdit(cupObj);
                  this._updateTargetIndicators();
                } else if (controlId === 'faderB') {
                  this.applyControlValue('teacup', 'coffeeLevel', 0.10 + value * 0.85, opt);
                } else if (controlId === 'midB') {
                  this.applyControlValue('teacup', 'steamIntensity', value * 1.5, opt);
                } else if (controlId === 'crossfader') {
                  this.applyControlValue('teacup', 'cupSquareness', value, opt);
                } else if (controlId === 'gainA') {
                  this.applyControlValue('teacup', 'hue', value, opt);
                } else if (controlId === 'hiA') {
                  this.applyControlValue('teacup', 'metalness', value, opt);
                } else if (controlId === 'midA') {
                  this.applyControlValue('teacup', 'roughness', 0.05 + value * 0.9, opt);
                } else if (controlId === 'lowA') {
                  this.applyControlValue('teacup', 'clearcoat', value, opt);
                } else if (controlId === 'gainB') {
                  this.applyControlValue('teacup', 'cupHeight', 0.5 + value * 1.4, opt);
                } else if (controlId === 'hiB') {
                  this.applyControlValue('teacup', 'cupRadius', 0.4 + value * 0.9, opt);
                } else if (controlId === 'lowB') {
                  this.applyControlValue('teacup', 'handleSize', 0.3 + value * 1.1, opt);
                } else if (controlId === 'play') {
                  cups[opt.cupIndex].setParams({ hasCoffee: Boolean(active) });
                } else if (controlId === 'fx1') {
                  cups[opt.cupIndex].setParams({ steamEnabled: Boolean(active) });
                } else if (controlId === 'fx2') {
                  this._toggleObjectMoveMode();
                }
                return;
              }

              if (target === 'view' || target === 'workshop') {
                const THREE = this.app.THREE;
                const cam = this.app?.camera;
                const ctrl = this.app?.controls;
                if (!cam || !ctrl) return;

                if (controlId === 'faderA') {
                  this._encoderSpeedScale = value;
                  if (this._feedbackEl) this._feedbackEl.textContent = `🚶 Walk Speed: ${this._getEncoderSpeed().toFixed(2)}x`;
                  return;
                }

                const speed = this._getEncoderSpeed();
                const walkStep = (-delta) * 0.48 * speed;
                const fwd = new THREE.Vector3();
                cam.getWorldDirection(fwd);
                const fwdXZ = new THREE.Vector3(fwd.x, 0, fwd.z);
                if (fwdXZ.lengthSq() < 1e-4) fwdXZ.set(0, 0, -1);
                fwdXZ.normalize();
                const upY = new THREE.Vector3(0, 1, 0);
                const rightXZ = new THREE.Vector3().crossVectors(fwdXZ, upY).normalize();

                const translateBoth = (vec, amt) => {
                  const dVec = vec.clone().multiplyScalar(amt);
                  cam.position.add(dVec);
                  ctrl.target.add(dVec);
                  cam.position.x = Math.max(-10, Math.min(10, cam.position.x));
                  cam.position.z = Math.max(-10, Math.min(10, cam.position.z));
                  cam.position.y = Math.max(0.25, Math.min(8.5, cam.position.y));
                  ctrl.update();
                };

                if (controlId === 'enc1') {
                  translateBoth(rightXZ, walkStep);
                } else if (controlId === 'encLoad') {
                  translateBoth(fwdXZ, walkStep);
                } else if (controlId === 'enc2') {
                  translateBoth(upY, walkStep);
                } else if (controlId === 'jog') {
                  const lookVec = ctrl.target.clone().sub(cam.position);
                  lookVec.applyAxisAngle(upY, delta * 0.65 * speed);
                  ctrl.target.copy(cam.position).add(lookVec);
                  ctrl.update();
                } else if (controlId === 'faderB') {
                  const lookVec = ctrl.target.clone().sub(cam.position);
                  const dist = Math.max(0.4, lookVec.length());
                  const pitchAngle = (value - 0.5) * 1.35;
                  const horiz = fwdXZ.clone().multiplyScalar(Math.cos(pitchAngle) * dist);
                  ctrl.target.copy(cam.position).add(horiz).addScaledVector(upY, Math.sin(pitchAngle) * dist);
                  ctrl.update();
                } else if (controlId === 'crossfader') {
                  const offset = cam.position.clone().sub(ctrl.target);
                  const dist = offset.length();
                  const horizR = Math.hypot(offset.x, offset.z);
                  const ang = (value - 0.5) * Math.PI * 2;
                  cam.position.x = ctrl.target.x + Math.sin(ang) * horizR;
                  cam.position.z = ctrl.target.z + Math.cos(ang) * horizR;
                  cam.position.sub(ctrl.target).setLength(dist).add(ctrl.target);
                  ctrl.update();
                } else if (controlId === 'gainA') {
                  const dist = 0.6 + value * 7.5;
                  const dir = new THREE.Vector3().subVectors(ctrl.target, cam.position);
                  if (dir.lengthSq() > 1e-6) {
                    dir.normalize();
                    ctrl.target.copy(cam.position).addScaledVector(dir, dist);
                    ctrl.update();
                  }
                } else if (controlId === 'hiA') {
                  this.applyControlValue('workshop', 'fov', 35 + value * 45);
                } else if (controlId === 'midA') {
                  this.applyControlValue('workshop', 'oscillationRadius', 0.02 + value * 0.30);
                } else if (controlId === 'lowA') {
                  this.applyControlValue('workshop', 'oscillationSpeed', 0.1 + value * 2.2);
                } else if (controlId === 'play') {
                  this._workshopSettings.oscillationEnabled = Boolean(active);
                  this._saveSettings();
                } else if (controlId === 'cue') {
                  this._applyCameraPreset?.('inside-wide');
                } else if (controlId === 'ab') {
                  this.armSetDepth?.(true);
                }
                return;
              }

              if (target === 'drone') {
                const d = this._ensureDroneBuilt();
                if (!d) return;
                const dead = (v01) => {
                  const centered = (v01 - 0.5) * 2;
                  return Math.abs(centered) < 0.10 ? 0 : centered;
                };
                if (controlId === 'faderA') d.velUp = dead(value);
                else if (controlId === 'faderB') d.velForward = dead(value);
                else if (controlId === 'crossfader') d.velStrafe = dead(value);
                else if (controlId === 'gainA') d.cruiseSpeed = 0.4 + value * 3.2;
                else if (controlId === 'jog') d.yaw -= delta * 1.4;
                else if (controlId === 'fx1') {
                  d.fpvActive = !d.fpvActive;
                  if (!d.fpvActive) this._applyCameraPreset?.(this._workshopSettings.cameraPreset || 'inside-wide');
                  if (this._feedbackEl) this._feedbackEl.textContent = d.fpvActive ? '🚁 Drone FPV Camera ON' : '🚁 Drone FPV Camera OFF';
                } else if (controlId === 'cue') {
                  d.group.position.copy(d.homePos);
                  d.yaw = 0;
                  d.velForward = d.velUp = d.velStrafe = 0;
                  d.fpvActive = false;
                  this._djController?.setControlValue('faderA', 0.5);
                  this._djController?.setControlValue('faderB', 0.5);
                  this._djController?.setControlValue('crossfader', 0.5);
                  if (this._feedbackEl) this._feedbackEl.textContent = '🚁 Drone returned to landing pad';
                }
                this._updateTargetIndicators();
              }
            }

  _buildMidiAndMicSection(feedback) {
              const btnStyle = {
                padding: '4px 6px', fontSize: '10px', fontWeight: 'bold', cursor: 'pointer',
                background: '#161b22', color: '#e2e8f0', border: '1px solid #30363d', borderRadius: '4px'
              };

              const socketSel = makeElement('select', {
                style: { width: '100%', background: '#0d1117', color: '#93c5fd', border: '1px solid #30363d', borderRadius: '4px', padding: '3px 5px', fontSize: '10.5px', fontFamily: 'monospace' },
                onchange: async (e) => {
                  this._djSocketKey = e.target.value;
                  const sock = this.workshopScene?.getMountSockets()?.[this._djSocketKey];
                  if (sock?.defaultTarget && !this._djTargetLocked) {
                    this._djTargetId = sock.defaultTarget;
                    targetSel.value = this._djTargetId;
                  }
                  if (this._djController) await this.spawnDjController(this._djSocketKey, this._djTargetId);
                }
              }, [
                makeElement('option', { value: 'gears_front' }, 'Stand: Beside Gears Table'),
                makeElement('option', { value: 'desk_right_wing' }, 'Table: Desk Right Wing (Beside Gears)'),
                makeElement('option', { value: 'operator_desk' }, 'Table: Main Operator Desk'),
                makeElement('option', { value: 'teacup_cafe_station' }, 'Table: Café Bench (Beside Teacup)'),
                makeElement('option', { value: 'synth_desk' }, 'Table: Synth Desk (Back Left)'),
                makeElement('option', { value: 'console_stand' }, 'Stand: Swap P&P Control Panel')
              ]);

              const targetSel = makeElement('select', {
                style: { width: '100%', background: '#0d1117', color: '#84cc16', border: '1px solid #30363d', borderRadius: '4px', padding: '3px 5px', fontSize: '10.5px', fontFamily: 'monospace' },
                onchange: async (e) => {
                  this._djTargetId = e.target.value;
                  this._djTargetLocked = true;
                  if (this._djTargetId === 'drone') this._ensureDroneBuilt();
                  if (this._djTargetId === 'human' && !this._activeHuman) await this.spawnHuman('floor', true);
                  if (this._djTargetId === 'lamp' || this._djTargetId === 'chair') await this._ensureControlRouter();
                  if (this._djTargetId === 'view' && this._djController) {
                    this._djController.setControlValue('faderA', 0.5);
                    this._djController.setControlValue('faderB', 0.5);
                    this._djController.setControlValue('crossfader', 0.5);
                  }
                  this._syncTargetColorsAndIndicators();
                  this._updateHumanJointGizmo();
                  this._syncDjUiState();
                  if (feedback) feedback.textContent = `MIX-101 routed → ${this._djTargetId}`;
                }
              }, [
                makeElement('option', { value: 'human' }, 'Target: Human Joints (3 Encoders = R/G/B Axes)'),
                makeElement('option', { value: 'lamp' }, 'Target: Red Luxo Lamp (Swivel/Arms/Dimmer)'),
                makeElement('option', { value: 'chair' }, 'Target: Office Chair (Roll/Swivel/Lift)'),
                makeElement('option', { value: 'gears' }, 'Target: Hypoid Gears (Color/Mat/Jog)'),
                makeElement('option', { value: 'object' }, 'Target: Move Object 3D (Encoders)'),
                makeElement('option', { value: 'machine' }, 'Target: Pleasure & Pain (Jog Rotate)'),
                makeElement('option', { value: 'teacup' }, 'Target: Teacup / Coffee Cup'),
                makeElement('option', { value: 'lights' }, 'Target: Room Lights & FX'),
                makeElement('option', { value: 'view' }, 'Target: Walk, Depth & View'),
                makeElement('option', { value: 'drone' }, 'Target: Fly Workshop Drone')
              ]);

              const autoSummonChk = makeElement('input', {
                type: 'checkbox', id: 'wsMidiAutoSummonChk', checked: this._workshopSettings.midiAutoSummon !== false,
                onchange: async () => {
                  this._workshopSettings.midiAutoSummon = autoSummonChk.checked;
                  this._saveSettings();
                  if (autoSummonChk.checked && !this._djController) {
                    await this.spawnDjController(socketSel.value, targetSel.value);
                  }
                }
              });

              const btnMountPair = makeElement('button', {
                style: { ...btnStyle, flex: '1.2', background: '#172554', color: '#93c5fd', borderColor: '#38bdf8', fontSize: '10.5px', padding: '5px' },
                title: 'Toggle 3D MIX-101 + Stand + Microphone pair together (Both or Neither)',
                onclick: async () => {
                  try {
                    await this.setMidiAndMicEnabled();
                  } catch (err) {
                    djStatusEl.textContent = 'MIX-101 error: ' + err.message;
                  }
                }
              }, '🎛️+🎙️ Both / None');

              const btnMode2d3d = makeElement('button', {
                style: { ...btnStyle, flex: '0.9', background: '#0c2238', color: '#00f2fe', borderColor: '#00f2fe88', padding: '5px 6px' },
                title: 'Switch between floating 2D SVG overlay and 3D MIX-101 + Mic stand',
                onclick: () => this.toggleMidiViewMode()
              }, '2D / 3D');

              const btnFocusDj = makeElement('button', {
                style: { ...btnStyle, background: '#0f2d38', color: '#7dd3fc', borderColor: '#38bdf866', padding: '5px 7px' },
                title: 'Fly camera to 3D MIX-101 + Mic',
                onclick: async () => {
                  if (!this._djController) await this.spawnDjController(socketSel.value, targetSel.value);
                  if (this._djController?.viewMode === '2d') await this.setMidiViewMode('3d');
                  if (this._djWrapper) this.flyToObject(this._djWrapper, { cameraHint: { dir: [-0.25, 0.85, 0.85], distance: 0.95 } });
                }
              }, '🎯');

              const initStandH = Number(this._workshopSettings.djStandHeight ?? 0.78);
              const standHeightVal = makeElement('span', { style: { color: '#fbbf24', fontFamily: 'monospace', fontSize: '10px' } }, `${initStandH.toFixed(2)}m`);
              const standHeightSlider = makeElement('input', {
                type: 'range', min: '0.45', max: '1.32', step: '0.02', value: String(initStandH),
                style: { flex: '1', cursor: 'pointer', accentColor: '#fbbf24' },
                oninput: (e) => this.setDjStandHeight(parseFloat(e.target.value))
              });
              this._standHeightUi = { slider: standHeightSlider, label: standHeightVal };

              const midiListenChk = makeElement('input', {
                type: 'checkbox', id: 'wsMix101MidiChk', checked: this._djMidiListen !== false,
                onchange: async () => {
                  this._djMidiListen = midiListenChk.checked;
                  this._workshopSettings.midiListen = this._djMidiListen;
                  this._saveSettings();
                  if (!this._djController && this._djMidiListen) {
                    await this.spawnDjController(socketSel.value, targetSel.value);
                  }
                  await this._djController?.setMidiEnabled(this._djMidiListen);
                }
              });

              const btnClearMidi = makeElement('button', {
                style: { ...btnStyle, fontSize: '9.5px', padding: '2px 5px', color: '#fca5a5' },
                onclick: () => this._djController?.midi?.clearBindings()
              }, 'Clear');

              const djStatusEl = makeElement('div', {
                style: { fontSize: '9.5px', fontFamily: 'monospace', color: '#84cc16' }
              }, 'Click a Human limb, Lamp, Chair, or Gear to route MIX-101!');
              this._djStatusEl = djStatusEl;

              const colorLegend = makeElement('div', {
                style: { display: 'flex', flexDirection: 'column', gap: '2px', padding: '4px', background: '#090e17', borderRadius: '4px', border: '1px solid #1e293b' }
              });

              this._renderDjColorLegend = (profile, colorMap) => {
                colorLegend.innerHTML = '';
                const tgt = this._djTargetId || 'gears';
                profile.items.forEach((it) => {
                  const hex = colorMap[it.id] || it.color;
                  const pick = makeElement('input', {
                    type: 'color', value: hex,
                    style: { width: '18px', height: '14px', border: 'none', padding: '0', background: 'none', cursor: 'pointer' },
                    oninput: (e) => {
                      this._customTargetColors = this._customTargetColors || {};
                      this._customTargetColors[tgt] = this._customTargetColors[tgt] || {};
                      this._customTargetColors[tgt][it.id] = e.target.value;
                      this._syncTargetColorsAndIndicators();
                    }
                  });
                  const lbl = makeElement('span', {
                    style: { fontSize: '9.5px', fontFamily: 'monospace', color: '#cbd5e1', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }
                  }, it.label);
                  colorLegend.appendChild(makeElement('div', { style: { display: 'flex', alignItems: 'center', gap: '5px' } }, [pick, lbl]));
                });
              };

              const btnMicHud = makeElement('button', {
                style: { ...btnStyle, flex: '1', background: '#064e3b', color: '#a7f3d0', borderColor: '#34d399' },
                onclick: async () => {
                  if (!this._microphone3D) await this.spawnMicrophone(this._djStand ? 'next_to_midi' : 'operator_desk');
                  this._microphone3D?.openDialog(this.env);
                }
              }, '🎙️ Dictate / Voice');

              const btnMidiDebug = makeElement('button', {
                style: { ...btnStyle, flex: '1', color: '#fbbf24' },
                onclick: () => this._djController?.openMidiDebugDialog?.()
              }, '🔬 MIDI Debug');

              this._syncDjUiState = () => {
                const hasAny = Boolean(this._djController || this._microphone3D);
                const is2d = (this._djController?.viewMode || this._midiViewMode) === '2d';
                btnMountPair.textContent = hasAny ? '✕ Hide Both' : '🎛️+🎙️ Show Both';
                btnMode2d3d.textContent = is2d ? '🧊 3D Stand' : '🎛️ 2D SVG';
                if (this._quickNavRefs?.svg2dBtn) {
                  this._quickNavRefs.svg2dBtn.textContent = is2d ? '🧊 3D MIDI' : '🎛️ 2D SVG';
                  this._quickNavRefs.svg2dBtn.style.background = is2d ? '#00f2fe' : '#0c2238';
                  this._quickNavRefs.svg2dBtn.style.color = is2d ? '#050811' : '#00f2fe';
                }
                if (this._djTargetId && targetSel.value !== this._djTargetId) targetSel.value = this._djTargetId;
                if (this._djSocketKey && socketSel.value !== this._djSocketKey) socketSel.value = this._djSocketKey;
              };

              const { profile, colorMap } = this._getTargetControlProfiles();
              this._renderDjColorLegend(profile, colorMap);

              return makeElement('div', {
                style: { display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '6px', padding: '6px', background: '#0e1624', border: '1px solid #26415e', borderRadius: '5px' }
              }, [
                makeElement('div', { style: { display: 'flex', gap: '4px' } }, [btnMountPair, btnMode2d3d, btnFocusDj]),
                socketSel,
                targetSel,
                makeElement('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', fontSize: '10px', color: '#94a3b8' } }, [
                  makeElement('span', {}, 'Stand H:'),
                  standHeightSlider,
                  standHeightVal
                ]),
                makeElement('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px', fontSize: '10px', color: '#cbd5e1' } }, [
                  makeElement('div', { style: { display: 'flex', alignItems: 'center', gap: '4px' } }, [
                    autoSummonChk,
                    makeElement('label', { htmlFor: 'wsMidiAutoSummonChk', style: { cursor: 'pointer' } }, 'Auto-Summon')
                  ]),
                  makeElement('div', { style: { display: 'flex', alignItems: 'center', gap: '4px' } }, [
                    midiListenChk,
                    makeElement('label', { htmlFor: 'wsMix101MidiChk', style: { cursor: 'pointer' } }, 'Web MIDI'),
                    btnClearMidi
                  ])
                ]),
                djStatusEl,
                colorLegend,
                makeElement('div', { style: { display: 'flex', gap: '4px', marginTop: '2px' } }, [btnMicHud, btnMidiDebug])
              ]);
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

  async _ensureDjControllerClass() {
        const loadScript = (url) =>
          new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = url;
            s.onload = () => resolve();
            s.onerror = () => reject(new Error('Failed to load ' + url));
            document.head.appendChild(s);
          });

        if (typeof globalThis.PlaneDrag3D === 'undefined') {
          await loadScript(this._resolveCrossAppUrl('Library/PlaneDrag3D.js')).catch(() => {});
        }
        if (typeof globalThis.DjController === 'undefined') {
          await loadScript(this._resolveCrossAppUrl('DjController/src/DjController.js'));
        }
        return globalThis.DjController;
      }

  _buildControllerStand(THREE, hasMicNext = false) {
          const stand = new THREE.Group();
          stand.name = 'WorkshopDjControllerStand';
          const disposables = [];
          const reg = (g, m) => {
            if (g) disposables.push(g);
            if (m) disposables.push(m);
            return new THREE.Mesh(g, m);
          };

          const steelMat = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.42, metalness: 0.78 });
          const rubberMat = new THREE.MeshStandardMaterial({ color: 0x111419, roughness: 0.88, metalness: 0.05 });
          const brassMat = new THREE.MeshStandardMaterial({ color: 0xc89a45, roughness: 0.30, metalness: 0.82 });
          disposables.push(steelMat, rubberMat, brassMat);

          const lowerTopY = 0.38;
          const trayY = Math.max(0.45, Math.min(1.32, Number(this._workshopSettings?.djStandHeight ?? 0.78)));

          const baseDisk = reg(new THREE.CylinderGeometry(0.18, 0.21, 0.032, 24), steelMat);
          baseDisk.position.y = 0.016;
          const colLower = reg(new THREE.CylinderGeometry(0.024, 0.028, lowerTopY - 0.032, 16), steelMat);
          colLower.position.y = 0.032 + (lowerTopY - 0.032) * 0.5;
          const collar = reg(new THREE.CylinderGeometry(0.034, 0.034, 0.04, 16), brassMat);
          collar.position.y = lowerTopY;

          const upperLen = Math.max(0.06, trayY - lowerTopY);
          const colUpper = reg(new THREE.CylinderGeometry(0.018, 0.020, 1.0, 16), steelMat);
          colUpper.scale.set(1, upperLen, 1);
          colUpper.position.y = lowerTopY + upperLen * 0.5;
          stand.add(baseDisk, colLower, collar, colUpper);

          const trayGrp = new THREE.Group();
          trayGrp.position.set(0, trayY, 0);
          trayGrp.rotation.x = 0.22;

          const trayPlate = reg(new THREE.BoxGeometry(0.42, 0.016, 0.28), rubberMat);
          trayPlate.position.y = -0.008;
          const frontLip = reg(new THREE.BoxGeometry(0.42, 0.024, 0.014), steelMat);
          frontLip.position.set(0, 0.002, 0.142);
          trayGrp.add(trayPlate, frontLip);

          if (hasMicNext) {
            const wingArm = reg(new THREE.BoxGeometry(0.16, 0.012, 0.05), steelMat);
            wingArm.position.set(0.27, -0.012, 0.0);
            const micPad = reg(new THREE.CylinderGeometry(0.075, 0.075, 0.014, 20), rubberMat);
            micPad.position.set(0.30, 0.001, 0.0);
            trayGrp.add(wingArm, micPad);
            stand.userData.micTrayPos = [0.30, 0.008, 0.0];
          }

          stand.add(trayGrp);
          stand.traverse((o) => {
            if (o.isMesh) {
              o.castShadow = true;
              o.receiveShadow = true;
            }
          });
          stand.userData._disposables = disposables;
          stand.userData.colUpper = colUpper;
          stand.userData.lowerTopY = lowerTopY;
          stand.userData.trayGrp = trayGrp;
          return { stand, trayGrp };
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
            // Rebuild DJ stand with side mic tray if stand didn't have one yet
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

      const closest = this._getHumanViewClosestAxis(h);
      if (closest && this._djController && this._lastJogClosestColor !== closest.color) {
        this._lastJogClosestColor = closest.color;
        this._djController.setControlColor('jog', closest.color);
      }

      if (!this._syncingHumanFaders && this._djController) {
        this._syncingHumanFaders = true;
        try {
          if (this._controlRouter?.hasAdapter('human')) {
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
            this._feedbackEl.textContent = `Spawned ${isMini ? 'Mini Table Human (0.28m)' : 'Full-Scale Human (1.72m)'} — click any limb to pose in 3D or with MIX-101!`;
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

  _showContextBar(spec = {}) {
            if (!this.rootElement) return;
            if (!this._ctxBarEl) {
              const bar = makeElement('div', {
                style: {
                  position: 'absolute',
                  bottom: '14px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  display: 'none',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '7px 12px',
                  background: 'rgba(13, 18, 28, 0.93)',
                  border: '1px solid #38bdf866',
                  borderRadius: '14px',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.58)',
                  zIndex: '35',
                  fontFamily: 'monospace',
                  fontSize: '11px',
                  color: '#e2e8f0',
                  backdropFilter: 'blur(8px)',
                  maxWidth: 'calc(100% - 28px)'
                }
              });
              this.rootElement.appendChild(bar);
              this._ctxBarEl = bar;
            }

            const bar = this._ctxBarEl;
            bar.innerHTML = '';

            const btnCss = {
              padding: '4px 8px',
              fontSize: '10.5px',
              fontFamily: 'monospace',
              fontWeight: 'bold',
              borderRadius: '999px',
              border: '1px solid #334155',
              background: '#1e293b',
              color: '#e2e8f0',
              cursor: 'pointer'
            };

            const topRow = makeElement('div', {
              style: { display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap', justifyContent: 'center' }
            });

            topRow.appendChild(makeElement('span', { style: { color: '#7dd3fc', fontWeight: 'bold', marginRight: '2px' } }, spec.title || 'Selected Item'));

            if (spec.onBringMidi !== false && (this._selectedRoomObj || spec.bringTarget)) {
              topRow.appendChild(makeElement('button', {
                style: { ...btnCss, background: '#1e3a24', color: '#a3e635', borderColor: '#84cc1688' },
                title: 'Scoot the MIX-101 stand onto the floor right in front of you & frame both',
                onclick: () => this.scootMidiControllerToObject(spec.bringTarget || this._selectedRoomObj)
              }, '🎛️ Bring MIDI Here'));
            }

            if (spec.onZoom) {
              topRow.appendChild(makeElement('button', {
                style: { ...btnCss, background: '#0f2d38', color: '#38bdf8', borderColor: '#38bdf888' },
                onclick: () => spec.onZoom()
              }, spec.zoomLabel || '🔍 Zoom In'));
            }

            if (spec.onCenter) {
              topRow.appendChild(makeElement('button', {
                style: { ...btnCss, background: '#162436', color: '#7dd3fc' },
                title: 'Set camera orbit pivot depth to this object without zooming',
                onclick: () => spec.onCenter()
              }, '🎯 Center'));
            }

            if (spec.onMidi) {
              topRow.appendChild(makeElement('button', {
                style: { ...btnCss, background: '#172554', color: '#84cc16', borderColor: '#84cc1688' },
                onclick: () => spec.onMidi()
              }, spec.midiLabel || '🎛️ Use MIDI'));
            }

            const selObj = this._selectedRoomObj;
            const owningRoot = this._findOwningRootGroup(selObj);
            const isUngrouped = Boolean(owningRoot && this._ungroupedGroups?.has(owningRoot));
            const canUngroup = Boolean(selObj && (selObj.userData?.isCustomGroup || isUngrouped || (owningRoot && owningRoot.children.length > 0)));
            if (canUngroup && !selObj?.userData?.humanInstance) {
              topRow.appendChild(makeElement('button', {
                style: { ...btnCss, background: isUngrouped ? '#3b2412' : '#1b2434', color: '#fbbf24', borderColor: '#f59e0b66' },
                title: selObj.userData?.isCustomGroup
                  ? 'Dissolve custom group back into separate objects'
                  : (isUngrouped ? 'Re-lock all sub-parts into one group' : 'Drill into and manipulate individual sub-parts'),
                onclick: () => {
                  const nextObj = this._ungroupCustomOrToggleParts(selObj);
                  const nextTitle = nextObj?.userData?.roomPropLabel || nextObj?.name || spec.title;
                  this._showContextBar({ ...spec, title: `📦 ${nextTitle}` });
                }
              }, selObj.userData?.isCustomGroup ? '✂️ Dissolve' : (isUngrouped ? '🔒 Regroup' : '🔓 Parts')));
            }

            if (selObj && !selObj.userData?.humanInstance) {
              const isGrouping = Boolean(this._pendingGroupSource === selObj);
              topRow.appendChild(makeElement('button', {
                style: { ...btnCss, background: isGrouping ? '#854d0e' : '#1e293b', color: isGrouping ? '#fef08a' : '#cbd5e1', borderColor: isGrouping ? '#facc15' : '#334155' },
                title: 'Click, then click any second object in the scene to group them together',
                onclick: () => {
                  this._pendingGroupSource = isGrouping ? null : selObj;
                  if (this._feedbackEl) {
                    this._feedbackEl.textContent = this._pendingGroupSource
                      ? '🔗 Click a second object in the 3D scene to group with this one...'
                      : 'Grouping cancelled.';
                  }
                  this._showContextBar(spec);
                }
              }, isGrouping ? '🔗 Pick 2nd...' : '🔗 Group+'));
            }

            if (this._djTargetId === 'object' || this._djTargetId === 'prop' || this._djTargetId === 'teacup') {
              const isView = (this._objMoveMode || 'view-radial') === 'view-radial';
              topRow.appendChild(makeElement('button', {
                style: { ...btnCss, background: '#132a38', color: '#2dd4bf', borderColor: '#2dd4bf66' },
                title: 'Toggle Encoders between View-Perspective and World XYZ',
                onclick: () => {
                  this._toggleObjectMoveMode();
                  this._showContextBar(spec);
                }
              }, isView ? '🧭 View-Radial' : '🧭 World-XYZ'));
            }

            if (Array.isArray(spec.extras)) {
              for (const ex of spec.extras) {
                topRow.appendChild(makeElement('button', {
                  style: { ...btnCss, ...(ex.style || {}) },
                  onclick: () => ex.onClick()
                }, ex.label));
              }
            }

            topRow.appendChild(makeElement('button', {
              style: { ...btnCss, padding: '3px 7px', color: '#94a3b8', background: 'transparent', borderColor: 'transparent' },
              title: 'Dismiss',
              onclick: () => this._hideContextBar()
            }, '✕'));

            bar.appendChild(topRow);

            if (this._djController) {
              const { profile, colorMap } = this._getTargetControlProfiles();
              const chips = profile.items.slice(0, 5).map((it) => {
                const hex = colorMap[it.id] || it.color;
                const dot = makeElement('span', {
                  style: { display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: hex, boxShadow: `0 0 6px ${hex}` }
                });
                return makeElement('span', {
                  style: { display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '2px 6px', borderRadius: '999px', background: 'rgba(255,255,255,0.05)', fontSize: '9.5px', color: '#cbd5e1' }
                }, [dot, it.label]);
              });
              bar.appendChild(makeElement('div', {
                style: { display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap', justifyContent: 'center', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '4px' }
              }, chips));
            }

            bar.style.display = 'flex';
          }
  _buildHumanUiSection(feedback) {
            const btnStyle = {
              padding: '4px 6px', fontSize: '10px', fontWeight: 'bold', cursor: 'pointer',
              background: '#161b22', color: '#e2e8f0', border: '1px solid #30363d', borderRadius: '4px'
            };

            const figBtns = {};
            const figs = [
              ['sculpted', 'Sculpted'],
              ['maleBot', 'Male Bot'],
              ['femaleBot', 'Female Bot'],
              ['highpolyBot', 'Robot']
            ];
            const figRow = makeElement('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3px' } }, figs.map(([fk, fl]) => {
              const b = makeElement('button', {
                style: { ...btnStyle, fontSize: '10px' },
                onclick: async () => {
                  b.textContent = '⏳';
                  await this.setHumanFigure(fk);
                  b.textContent = fl;
                  this._syncHumanUi?.();
                }
              }, fl);
              figBtns[fk] = b;
              return b;
            }));

            const poseSel = makeElement('select', {
              style: { width: '100%', background: '#0d1117', color: '#a5f3fc', border: '1px solid #30363d', borderRadius: '4px', padding: '3px 5px', fontSize: '10.5px', fontFamily: 'monospace' },
              onchange: async (e) => {
                if (!this._activeHuman) await this.spawnHuman('floor', true);
                this._activeHuman?.setPosePreset?.(e.target.value);
                this._updateHumanJointGizmo();
              }
            }, [
              ['contrapposto', 'Pose: Contrapposto'],
              ['neutral', 'Pose: Neutral Stand'],
              ['sit', 'Pose: Sit Relaxed'],
              ['stride', 'Pose: Stride'],
              ['crouch', 'Pose: Crouch'],
              ['apose', 'Pose: A-Pose'],
              ['tpose', 'Pose: T-Pose']
            ].map(([pk, pl]) => makeElement('option', { value: pk }, pl)));

            const btnFloor = makeElement('button', {
              style: { ...btnStyle, flex: '1', background: '#1e1b4b', color: '#c7d2fe', borderColor: '#6366f1' },
              onclick: async () => {
                const h = await this.spawnHuman('floor');
                if (h) await this.autoSummonMidiForTarget('human', 'gears_front_table');
                this._syncHumanUi?.();
              }
            }, '🧍 1.72m');

            const btnMini = makeElement('button', {
              style: { ...btnStyle, flex: '1', background: '#1e1b4b', color: '#c7d2fe', borderColor: '#6366f1' },
              onclick: async () => {
                const h = await this.spawnHuman('mini');
                if (h) await this.autoSummonMidiForTarget('human', 'operator_desk');
                this._syncHumanUi?.();
              }
            }, '🗿 0.28m');

            const btnDance = makeElement('button', {
              style: { ...btnStyle, flex: '1', color: '#f9a8d4' },
              onclick: () => this.toggleHumanDance()
            }, '💃 Dance');

            const btnFullUi = makeElement('button', {
              style: { ...btnStyle, flex: '1', background: '#0f2d38', color: '#fde68a', borderColor: '#f59e0b66' },
              onclick: () => this.openHumanEditor()
            }, '⚙ Studio');

            const btnRobotJson = makeElement('button', {
              style: { ...btnStyle, flex: '1.1', background: '#164e63', color: '#a5f3fc', borderColor: '#22d3ee88' },
              title: 'Copy raw robot.glb node & hand-island JSON to clipboard for finger rigging',
              onclick: async () => {
                let h = this._activeHuman;
                if (!h) h = await this.spawnHuman('floor', true);
                if (!h) return;
                if (!h.fbxExplorer && typeof FBXExplorer !== 'undefined') {
                  h.fbxExplorer = new FBXExplorer(h);
                }
                if (!h.fbxExplorer) return;
                btnRobotJson.textContent = '⏳';
                const res = await h.fbxExplorer.copyRawRobotDiagnosticJSON();
                btnRobotJson.textContent = res.copied ? `✓ ${res.sizeKb}KB` : 'Console';
                if (feedback) {
                  feedback.textContent = res.copied
                    ? `✓ Copied Robot GLB + Hand-Island JSON (${res.sizeKb} KB)! Paste it into chat.`
                    : 'Clipboard blocked; see console for Robot JSON.';
                }
                setTimeout(() => { btnRobotJson.textContent = '📋 Robot JSON'; }, 2200);
              }
            }, '📋 Robot JSON');

            const btnZoomHuman = makeElement('button', {
              style: { ...btnStyle, flex: '0.7', color: '#38bdf8' },
              onclick: async () => {
                const h = this._activeHuman || await this.spawnHuman('floor', true);
                if (h?.rootGroup) this.flyToObject(h.rootGroup);
              }
            }, '🔍');

            const jointReadout = makeElement('div', {
              style: { fontSize: '9.5px', fontFamily: 'monospace', color: '#a5f3fc' }
            }, 'Click any limb to drag 3D rings or pose with MIX-101.');

            this._syncHumanUi = () => {
              const hasFloor = Boolean(this._humans?.floor);
              const hasMini = Boolean(this._humans?.mini);
              btnFloor.textContent = hasFloor ? '✓ 1.72m' : '🧍 1.72m';
              btnMini.textContent = hasMini ? '✓ 0.28m' : '🗿 0.28m';
              const actFig = this._activeHuman?.figureModel || 'sculpted';
              Object.entries(figBtns).forEach(([k, b]) => {
                const on = k === actFig;
                b.style.background = on ? '#1d4ed8' : '#161b22';
                b.style.borderColor = on ? '#60a5fa' : '#30363d';
              });
              if (this._activeHuman?.selectedJoint) {
                jointReadout.textContent = `Active: ${this._activeHuman._variantKey === 'mini' ? 'Mini' : '1.72m'} [${this._activeHuman.selectedJoint}]`;
              }
            };
            this._syncHumanUi();

            return makeElement('div', {
              style: { display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '6px', padding: '6px', background: '#111626', border: '1px solid #3730a3', borderRadius: '5px' }
            }, [
              makeElement('div', { style: { display: 'flex', gap: '3px' } }, [btnFloor, btnMini, btnZoomHuman]),
              figRow,
              poseSel,
              makeElement('div', { style: { display: 'flex', gap: '3px' } }, [btnDance, btnFullUi, btnRobotJson]),
              jointReadout
            ]);
          }

  _buildQuickNavHud() {
      if (!this.rootElement || (this.env && this.env.hideUi)) return;
      if (this._quickNavEl && this._quickNavEl.parentElement) {
        this._quickNavEl.parentElement.removeChild(this._quickNavEl);
      }

      const btnCss = {
        padding: '4px 8px',
        fontSize: '10.5px',
        fontFamily: 'monospace',
        fontWeight: 'bold',
        borderRadius: '999px',
        border: '1px solid #334155',
        background: '#161f2e',
        color: '#e2e8f0',
        cursor: 'pointer'
      };

      const freeMoveBtn = makeElement('button', {
        style: { ...btnCss, background: this._freeMoveMode ? '#00f2fe' : '#161f2e', color: this._freeMoveMode ? '#050811' : '#34d399', borderColor: '#10b98188' },
        title: 'Free 3D Drag Mode: Drag any clicked object/group across the floor or table (Shift+Drag = Up/Down Y)',
        onclick: () => this.toggleFreeMoveMode?.()
      }, this._freeMoveMode ? '✥ Free: ON' : '✥ Free Move');

      const accuBtn = makeElement('button', {
        style: { ...btnCss, color: '#00f2fe', borderColor: '#00f2fe66' },
        title: 'Toggle AccuDraw Precision Object Mode (Snap / Lock / Exact Distance)',
        onclick: () => {
          const next = (this._accuDrawActiveTool && this._accuDrawActiveTool !== 'orbit') ? 'orbit' : 'moveObj';
          this._activateAccuDrawObjectTool?.(next);
        }
      }, '🧭 AccuDraw');

      const viewModeBtn = makeElement('button', {
        style: { ...btnCss, background: '#172554', color: '#93c5fd', borderColor: '#38bdf8' },
        title: 'Pop MIX-101 into Walking View Mode (Encoders walk/strafe/height, Jog looks around)',
        onclick: () => {
          const next = this._djTargetId === 'view' ? (this._prevNonViewTarget || 'object') : 'view';
          if (next === 'view') this._prevNonViewTarget = this._djTargetId || 'object';
          this.autoSummonMidiForTarget(next, this._djSocketKey);
          viewModeBtn.style.background = next === 'view' ? '#00f2fe' : '#172554';
          viewModeBtn.style.color = next === 'view' ? '#050811' : '#93c5fd';
          viewModeBtn.textContent = next === 'view' ? '👁️ View: ON' : '👁️ View';
        }
      }, '👁️ View');

      const svg2dBtn = makeElement('button', {
        style: { ...btnCss, background: '#0c2238', color: '#00f2fe', borderColor: '#00f2fe88' },
        title: 'Open / Toggle 2D SVG MIDI Controller with Color Coding & Telemetry',
        onclick: () => this.toggleDj2DSurfaceDialog()
      }, '🎛️ 2D SVG');

      const ppBtn = makeElement('button', {
        style: { ...btnCss, background: '#1e1b4b', color: '#c7d2fe', borderColor: '#6366f1' },
        title: 'Mount & Open Pleasure & Pain AutoTrainer / Evolution',
        onclick: () => this.openPleasureAndPainTrainer()
      }, '🧠 P&P');

      const humanBtn = makeElement('button', {
        style: { ...btnCss, background: '#172554', color: '#93c5fd', borderColor: '#38bdf8' },
        title: 'Open Human Studio (Body Swap, Poses, Sculpt, Animations)',
        onclick: () => this.openHumanEditor()
      }, '🧍 Human');

      const monBtn = makeElement('button', {
        style: { ...btnCss, color: '#34d399', borderColor: '#10b98166' },
        title: 'Cycle Center Monitor Live Feed (Drone -> Gears -> Human -> Off)',
        onclick: () => this.toggleMonitorLiveView()
      }, '📺 Mon');

      const pivotBtn = makeElement('button', {
        style: { ...btnCss, color: '#7dd3fc', borderColor: '#38bdf866' },
        title: 'Click any surface point to set orbit rotation depth (or Alt+Click anytime)',
        onclick: () => this.armSetDepth(null, this._feedbackEl)
      }, '🎯 Pivot');

      const flyBtn = makeElement('button', {
        style: { ...btnCss, color: '#7dd3fc', borderColor: '#38bdf866' },
        title: 'Click any object to smoothly fly & circle around it (or Double-Click anytime)',
        onclick: () => this.armFlyInspect(null, this._feedbackEl)
      }, '🕊️ Fly');

      const roomBtn = makeElement('button', {
        style: btnCss,
        title: 'Fly back to wide Workshop view',
        onclick: () => this._applyCameraPreset?.('inside-wide')
      }, '🔭 Room');

      const docsBtn = makeElement('button', {
        style: { ...btnCss, background: '#072138', color: '#00f2fe', borderColor: '#00f2fe88' },
        title: 'Open Workshop Documentation (DocumentReader + Living Directives + Export)',
        onclick: () => this.openDocs()
      }, '📖 Docs');

      const llmBtn = makeElement('button', {
        style: { ...btnCss, background: '#312e81', color: '#e0e7ff', borderColor: '#818cf8' },
        title: 'Copy Mic Dictation + Room Edits + Gears + MIDI + Human + GLB JSON for LLM',
        onclick: async () => {
          await this.copyLlmBundleToClipboard();
          llmBtn.textContent = '✓ Copied!';
          setTimeout(() => { if (llmBtn) llmBtn.textContent = '📋 LLM'; }, 1200);
        }
      }, '📋 LLM');

      const hud = makeElement('div', {
        style: {
          position: 'absolute',
          top: '12px',
          right: '12px',
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          padding: '5px 8px',
          background: 'rgba(13, 18, 28, 0.88)',
          border: '1px solid #30363d',
          borderRadius: '999px',
          boxShadow: '0 6px 18px rgba(0,0,0,0.45)',
          zIndex: '30',
          backdropFilter: 'blur(8px)',
          flexWrap: 'wrap',
          maxWidth: 'calc(100% - 290px)'
        }
      }, [freeMoveBtn, accuBtn, viewModeBtn, svg2dBtn, ppBtn, humanBtn, monBtn, pivotBtn, flyBtn, roomBtn, docsBtn, llmBtn]);

      this.rootElement.appendChild(hud);
      this._quickNavEl = hud;
      this._quickNavRefs = { freeMoveBtn, accuBtn, viewModeBtn, svg2dBtn, ppBtn, humanBtn, monBtn, pivotBtn, flyBtn, roomBtn, docsBtn, llmBtn };
    }
  armFlyInspect(forceState = null, feedbackEl = null) {
        const next = forceState === null ? !this._flyInspectArmed : Boolean(forceState);
        this._flyInspectArmed = next;
        if (next && this._pivotArmed) this.armSetDepth(false);
        const dom = this.app?.renderer?.domElement;
        if (dom) dom.style.cursor = next ? 'zoom-in' : '';
        if (this._flyBtnEl) {
          this._flyBtnEl.style.background = next ? '#00f2fe' : '#0f2d38';
          this._flyBtnEl.style.color = next ? '#050811' : '#7dd3fc';
          this._flyBtnEl.textContent = next ? '🕊️ Click Any Object... (Esc)' : '🕊️ Click-to-Fly Inspect';
        }
        if (this._quickNavRefs?.flyBtn) {
          this._quickNavRefs.flyBtn.style.background = next ? '#00f2fe' : '#161f2e';
          this._quickNavRefs.flyBtn.style.color = next ? '#050811' : '#7dd3fc';
        }
        const fb = feedbackEl || this._feedbackEl;
        if (fb) {
          fb.textContent = next
            ? 'Click any object to fly camera in & zoom (or Esc).'
            : 'Click-to-Fly inspect disarmed.';
        }
        return next;
      }

  _openDjInspectorDialog() {
          if (this._djDialog?.element && document.body.contains(this._djDialog.element)) {
            this._djDialog.bringToFront?.();
            return this._djDialog;
          }
          if (typeof UITools === 'undefined') return null;

          this._ensureDj2DHooks?.();

          const wrap = makeElement('div', {
            style: { display: 'flex', flexDirection: 'column', gap: '8px', color: '#cbd5e1', fontSize: '11px', fontFamily: 'monospace' }
          });

          const status = makeElement('div', {
            style: { padding: '6px', background: '#090e17', border: '1px solid #1e293b', borderRadius: '4px', color: '#84cc16' }
          }, this._djStatusEl?.textContent || 'Hold any 3D/2D control + move hardware to bind.');

          const curTarget = this._djTargetId === 'prop' ? 'object' : (this._djTargetId || 'gears');
          const targetSel = makeElement('select', {
            style: { width: '100%', background: '#0d1117', color: '#84cc16', border: '1px solid #30363d', borderRadius: '4px', padding: '5px', fontSize: '11px', fontFamily: 'monospace' },
            onchange: async (e) => {
              await this.autoSummonMidiForTarget(e.target.value, this._djSocketKey);
              renderLegend();
              this._syncDj2DSurface?.();
            }
          }, [
            ['object', 'Target: Move Object 3D (Enc 1/Load/2)'],
            ['gears', 'Target: Hypoid Gears'],
            ['human', 'Target: Human Joints (Sliders + Jog)'],
            ['machine', 'Target: Pleasure & Pain Machine'],
            ['teacup', 'Target: Teacups (Move + Glaze)'],
            ['lights', 'Target: Room Lights & FX'],
            ['view', 'Target: Walk & Camera View Mode'],
            ['drone', 'Target: Fly Workshop Drone']
          ].map(([v, l]) => makeElement('option', { value: v, selected: curTarget === v }, l)));

          const surfaceHost = makeElement('div', { style: { width: '100%' } });
          let dlgSurface = null;

          const midiChk = makeElement('input', {
            type: 'checkbox',
            id: 'djDlgMidiChk',
            checked: Boolean(this._djMidiListen),
            onchange: async () => {
              this._djMidiListen = midiChk.checked;
              this._workshopSettings.midiListen = this._djMidiListen;
              this._saveSettings();
              await this._djController?.setMidiEnabled?.(this._djMidiListen);
              status.textContent = this._djMidiListen
                ? 'Web MIDI active: Hold any 3D/2D control + move real hardware.'
                : 'Web MIDI paused.';
            }
          });

          const legendBox = makeElement('div', {
            style: { display: 'flex', flexDirection: 'column', gap: '3px', padding: '6px', background: '#090e17', border: '1px solid #1e293b', borderRadius: '5px', maxHeight: '140px', overflowY: 'auto' }
          });

          const renderLegend = () => {
            legendBox.innerHTML = '';
            const { profile, colorMap } = this._getTargetControlProfiles();
            const tgt = this._djTargetId === 'prop' ? 'object' : (this._djTargetId || 'gears');
            legendBox.appendChild(makeElement('div', { style: { color: '#7dd3fc', fontWeight: 'bold', marginBottom: '2px' } }, profile.label));
            profile.items.forEach((it) => {
              const pick = makeElement('input', {
                type: 'color',
                value: colorMap[it.id] || it.color,
                style: { width: '20px', height: '16px', border: 'none', background: 'none', cursor: 'pointer' },
                oninput: (e) => {
                  this._customTargetColors = this._customTargetColors || {};
                  this._customTargetColors[tgt] = this._customTargetColors[tgt] || {};
                  this._customTargetColors[tgt][it.id] = e.target.value;
                  this._syncTargetColorsAndIndicators();
                  this._djSurface2D?.setControlColor(it.id, e.target.value);
                }
              });
              legendBox.appendChild(makeElement('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
                pick,
                makeElement('span', {}, it.label)
              ]));
            });
          };
          this._djDialogTargetSel = targetSel;
          this._djDialogRenderLegend = renderLegend;
          renderLegend();

          const overrides = this._getButtonActionOverrides();
          const catalog = this._getButtonActionCatalog();
          const btnIds = [
            ['play', 'Play'],
            ['cue', 'Cue'],
            ['ab', 'A / B'],
            ['fx1', 'FX 1'],
            ['fx2', 'FX 2'],
            ['pflA', 'PFL A'],
            ['pflB', 'PFL B'],
            ['sync', 'Sync'],
            ['select', 'Select']
          ];
          const btnAssignList = makeElement('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px', paddingTop: '5px' } });
          btnIds.forEach(([bId, bLbl]) => {
            const sel = makeElement('select', {
              style: { flex: '1', background: '#0d1117', color: '#e2e8f0', border: '1px solid #30363d', borderRadius: '4px', padding: '3px', fontSize: '10px', fontFamily: 'monospace' },
              onchange: (e) => {
                overrides[bId] = e.target.value;
                try { localStorage.setItem('luno_workshop_btn_actions_v1', JSON.stringify(overrides)); } catch (err) {}
                this._syncDj2DSurface?.();
                status.textContent = `Button ${bLbl} -> ${e.target.options[e.target.selectedIndex].text}`;
              }
            }, catalog.map(([val, lbl]) => makeElement('option', { value: val, selected: (overrides[bId] || 'auto') === val }, lbl)));
            btnAssignList.appendChild(makeElement('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
              makeElement('span', { style: { width: '52px', color: '#93c5fd', fontWeight: 'bold' } }, bLbl),
              sel
            ]));
          });
          const btnAssignDetails = makeElement('details', {
            style: { background: '#090e17', border: '1px solid #1e293b', borderRadius: '5px', padding: '5px' }
          }, [
            makeElement('summary', { style: { cursor: 'pointer', color: '#fbbf24', fontWeight: 'bold', userSelect: 'none' } }, '🔘 Assign MIX-101 Buttons'),
            btnAssignList
          ]);

          const btnRow = makeElement('div', { style: { display: 'flex', gap: '5px' } }, [
            makeElement('button', {
              style: { flex: '1', padding: '5px', background: '#0f2d38', color: '#38bdf8', border: '1px solid #38bdf866', borderRadius: '4px', cursor: 'pointer', fontFamily: 'monospace' },
              onclick: () => this.openDj2DSurfaceDialog()
            }, '🎛️ Pop Out 2D'),
            makeElement('button', {
              style: { flex: '1', padding: '5px', background: '#1a1730', color: '#fbbf24', border: '1px solid #f59e0b66', borderRadius: '4px', cursor: 'pointer', fontFamily: 'monospace' },
              onclick: () => this._djController?.openMidiDebugDialog?.()
            }, '🔬 MIDI Debug'),
            makeElement('button', {
              style: { flex: '1', padding: '5px', background: '#0f2d38', color: '#38bdf8', border: '1px solid #38bdf866', borderRadius: '4px', cursor: 'pointer', fontFamily: 'monospace' },
              onclick: () => { if (this._djWrapper) this.flyToObject(this._djWrapper, { cameraHint: { dir: [-0.25, 0.85, 0.85], distance: 0.85 } }); }
            }, '🔍 Zoom 3D'),
            makeElement('button', {
              style: { flex: '1', padding: '5px', background: '#2b1b1d', color: '#fca5a5', border: '1px solid #7f1d1d', borderRadius: '4px', cursor: 'pointer', fontFamily: 'monospace' },
              onclick: () => { this._djController?.midi?.clearBindings(); status.textContent = 'Cleared saved MIDI bindings.'; }
            }, 'Clear MIDI')
          ]);

          wrap.append(
            targetSel,
            surfaceHost,
            makeElement('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
              midiChk,
              makeElement('label', { htmlFor: 'djDlgMidiChk', style: { cursor: 'pointer' } }, 'Live Web MIDI Hardware Link (Hold 3D/2D + move HW)')
            ]),
            status,
            legendBox,
            btnAssignDetails,
            btnRow
          );

          this._djDialog = UITools.makeDialog({
            env: this.env,
            title: '🎛️ DJ-Tech MIX-101 Controller (2D + 3D)',
            contentElement: wrap,
            size: [430, 660],
            position: [Math.max(220, window.innerWidth - 450), 50],
            transparent: true,
            onClose: () => {
              if (dlgSurface) {
                this._djSurfaces2D?.delete(dlgSurface);
                if (this._djSurface2D === dlgSurface) this._djSurface2D = null;
                dlgSurface.destroy();
              }
              this._djDialogTargetSel = null;
              this._djDialogRenderLegend = null;
              this._djDialog = null;
            }
          });

          dlgSurface = this.mountDj2DSurface(surfaceHost);
          return this._djDialog;
        }

  _resolveRoomObjectTarget(obj) {
          if (!obj) return null;
          this._ungroupedGroups = this._ungroupedGroups || new Set();

          const chain = [];
          let cur = obj;
          while (cur && cur !== this.workshopScene?.root && cur !== this.app?.scene) {
            chain.push(cur);
            cur = cur.parent;
          }

          const isRootNode = (n) => Boolean(
            n.userData?.isRoomPropRoot ||
            n.name?.startsWith('GlbProp_') ||
            n.name?.startsWith('CustomGroup_') ||
            n.userData?.teacupInstance ||
            n.name === 'WorkshopMicrophone3D' ||
            n.userData?.humanInstance ||
            n.name === 'WorkshopDjControllerWrapper'
          );

          for (let i = chain.length - 1; i >= 0; i--) {
            const node = chain[i];
            if (isRootNode(node)) {
              if (this._ungroupedGroups.has(node)) {
                // Skip through transparent 1-child GLTF wrapper nodes when drilling into parts
                let j = i - 1;
                while (j > 0 && chain[j].children?.length === 1 && !chain[j].isMesh) {
                  j--;
                }
                if (j >= 0) return chain[j];
              }
              return node;
            }
          }
          return obj;
        }
  _cloneRoomObject(srcObj) {
        if (!srcObj || !srcObj.parent) return null;
        const clone = srcObj.clone(true);
        const baseId = srcObj.userData?.roomPropId || srcObj.userData?.glbPropId || srcObj.name || 'object';
        const copyId = `${baseId}_copy_${Date.now().toString(36).slice(-4)}`;
        clone.name = copyId;
        clone.userData = {
          ...srcObj.userData,
          isRoomPropRoot: true,
          roomPropId: copyId,
          roomPropLabel: `${srcObj.userData?.roomPropLabel || baseId} (Copy)`,
          isRoomCopy: true,
          copySourceId: baseId
        };
        clone.traverse((n) => {
          if (n.isMesh) {
            n.userData = { ...n.userData, roomPropId: copyId };
            delete n.userData.glbPropId;
          }
        });
        srcObj.parent.add(clone);
        return clone;
      }

  _recordRoomEdit(obj, extra = {}) {
        if (!obj || !this.app?.THREE) return;
        const id = obj.userData?.roomPropId || obj.userData?.glbPropId || obj.name;
        if (!id) return;
        const R2D = 180 / Math.PI;
        this._roomEdits = this._roomEdits || [];
        const rec = {
          id,
          label: obj.userData?.roomPropLabel || id,
          position: [+obj.position.x.toFixed(4), +obj.position.y.toFixed(4), +obj.position.z.toFixed(4)],
          rotationDeg: [+(obj.rotation.x * R2D).toFixed(2), +(obj.rotation.y * R2D).toFixed(2), +(obj.rotation.z * R2D).toFixed(2)],
          scale: [+obj.scale.x.toFixed(4), +obj.scale.y.toFixed(4), +obj.scale.z.toFixed(4)],
          ...(obj.userData?.isRoomCopy ? { copyOf: obj.userData.copySourceId } : {}),
          ...extra
        };
        const idx = this._roomEdits.findIndex((r) => r.id === id);
        if (idx >= 0) this._roomEdits[idx] = rec;
        else this._roomEdits.push(rec);

        try {
          localStorage.setItem('luno_workshop_room_edits_v1', JSON.stringify(this._roomEdits));
        } catch (e) {}

        // Sync GlbPropInspector if this is a GLB prop
        if (obj.userData?.glbPropId && this._glbInspector?.entries?.has(obj.userData.glbPropId)) {
          const entry = this._glbInspector.entries.get(obj.userData.glbPropId);
          entry.state.x = rec.position[0];
          entry.state.y = rec.position[1];
          entry.state.z = rec.position[2];
          entry.state.rx = rec.rotationDeg[0];
          entry.state.ry = rec.rotationDeg[1];
          entry.state.rz = rec.rotationDeg[2];
          entry.state.scale = rec.scale[0];
          this._glbInspector._syncUi?.();
        }
      }

  _applySavedRoomEdits() {
      try {
        const raw = localStorage.getItem('luno_workshop_room_edits_v1');
        if (!raw) return;
        const list = JSON.parse(raw);
        if (!Array.isArray(list)) return;
        this._roomEdits = list;
        const D2R = Math.PI / 180;
        const findById = (id) => {
          let found = null;
          this.workshopScene?.root?.traverse((o) => {
            if (!found && (o.userData?.roomPropId === id || o.userData?.glbPropId === id || o.name === id || o.name === `GlbProp_${id}`)) {
              found = o;
            }
          });
          return found;
        };

        for (const rec of list) {
          let target = findById(rec.id);
          if (!target && rec.copyOf) {
            const src = findById(rec.copyOf);
            if (src) {
              target = this._cloneRoomObject(src);
              if (target) {
                target.name = rec.id;
                target.userData.roomPropId = rec.id;
              }
            }
          }
          if (target) {
            const humanInst = target.userData?.humanInstance;
            if (Array.isArray(rec.position)) {
              const safeY = (humanInst && humanInst._variantKey === 'floor') ? 0 : rec.position[1];
              target.position.set(rec.position[0], safeY, rec.position[2]);
              if (humanInst) {
                humanInst.transformOptions.position = { x: rec.position[0], y: safeY, z: rec.position[2] };
              }
            }
            if (Array.isArray(rec.rotationDeg)) {
              target.rotation.set(rec.rotationDeg[0] * D2R, rec.rotationDeg[1] * D2R, rec.rotationDeg[2] * D2R);
              if (humanInst) {
                humanInst.transformOptions.orientation = { x: rec.rotationDeg[0], y: rec.rotationDeg[1], z: rec.rotationDeg[2] };
              }
            }
            if (Array.isArray(rec.scale)) {
              target.scale.set(rec.scale[0], rec.scale[1], rec.scale[2]);
              if (humanInst) {
                humanInst.transformOptions.scale = rec.scale[0];
              }
            }
            target.updateMatrixWorld(true);
          }
        }
      } catch (e) {}
    }
  async _ensureAccuDrawObjectTools() {
        if (!this._accuDrawSlice) {
          if (typeof this._ensureAccuDrawLoaded === 'function') {
            await this._ensureAccuDrawLoaded();
          } else if (this.app?.loadAccuDraw) {
            this._accuDrawSlice = await this.app.loadAccuDraw({
              size: 0.45,
              center: [0, 0.76, 0],
              showUi: false,
              keyboard: true,
              snapping: true,
              viewMode: 'modifiers',
              wheelZoomMode: 'always',
              keyboardContainer: this.rootElement
            });
          }
        }
        const slice = this._accuDrawSlice;
        if (!slice || slice._workshopObjToolsRegistered) return slice;
        slice._workshopObjToolsRegistered = true;

        const ws = this;
        const THREE = this.app.THREE;

        const getObjWorldOrigin = (obj) => {
          const box = new THREE.Box3().setFromObject(obj);
          if (!box.isEmpty()) {
            const ctr = box.getCenter(new THREE.Vector3());
            return [ctr.x, box.min.y, ctr.z];
          }
          const wp = new THREE.Vector3();
          obj.getWorldPosition(wp);
          return [wp.x, wp.y, wp.z];
        };

        const setObjWorldPos = (obj, worldPt) => {
          if (!obj.parent) return;
          const localPt = obj.parent.worldToLocal(worldPt.clone());
          obj.position.copy(localPt);
          obj.updateMatrixWorld(true);
        };

        // 1. AccuDraw Move Room Object
        slice.registerCustomCommand('moveObj', {
          anchor: null,
          startWorld: null,
          startLocal: null,
          hasPickableUnderPointer: () => false,
          isMidAction() { return Boolean(this.anchor); },
          onPoint(data) {
            const obj = ws._selectedRoomObj;
            if (!data?.point || !obj) return;
            if (data.mode === 'click') {
              if (data.event && data.event.button !== 0) return;
              if (!this.anchor) {
                this.anchor = data.point.slice();
                this.startLocal = obj.position.clone();
                this.startWorld = new THREE.Vector3();
                obj.getWorldPosition(this.startWorld);
                slice.setOrigin(this.anchor);
                if (ws._feedbackEl) ws._feedbackEl.textContent = `AccuDraw Move [${obj.userData?.roomPropLabel || obj.name}]: move & click to place (T/F/S, L=Lock)`;
              } else {
                const delta = new THREE.Vector3(data.point[0] - this.anchor[0], data.point[1] - this.anchor[1], data.point[2] - this.anchor[2]);
                setObjWorldPos(obj, this.startWorld.clone().add(delta));
                ws._recordRoomEdit(obj);
                this.anchor = null;
                this.startWorld = null;
                this.startLocal = null;
                slice.setOrigin(getObjWorldOrigin(obj));
                if (ws._feedbackEl) ws._feedbackEl.textContent = `✓ Moved ${obj.userData?.roomPropLabel || obj.name} (saved)`;
              }
            } else if (data.mode === 'hover' && this.anchor && this.startWorld) {
              const delta = new THREE.Vector3(data.point[0] - this.anchor[0], data.point[1] - this.anchor[1], data.point[2] - this.anchor[2]);
              setObjWorldPos(obj, this.startWorld.clone().add(delta));
            }
          },
          reset() {
            if (this.anchor && this.startLocal && ws._selectedRoomObj) {
              ws._selectedRoomObj.position.copy(this.startLocal);
            }
            this.anchor = null;
            this.startWorld = null;
            this.startLocal = null;
          }
        }, { activate: false });

        // 2. AccuDraw Rotate Room Object
        slice.registerCustomCommand('rotateObj', {
          pivot: null,
          refPoint: null,
          startQuat: null,
          hasPickableUnderPointer: () => false,
          isMidAction() { return Boolean(this.pivot); },
          onPoint(data) {
            const obj = ws._selectedRoomObj;
            if (!data?.point || !obj) return;
            const rm = slice.adapter?.rotationMatrix || [[1,0,0],[0,0,-1],[0,1,0]];
            const uAxis = new THREE.Vector3(...rm[0]).normalize();
            const vAxis = new THREE.Vector3(...rm[1]).normalize();
            const nAxis = new THREE.Vector3(...rm[2]).normalize();

            const applyRot = (pt) => {
              const pVec = new THREE.Vector3(...this.pivot);
              const sVec = new THREE.Vector3(...this.refPoint).sub(pVec);
              const eVec = new THREE.Vector3(...pt).sub(pVec);
              const a0 = Math.atan2(sVec.dot(vAxis), sVec.dot(uAxis));
              const a1 = Math.atan2(eVec.dot(vAxis), eVec.dot(uAxis));
              const qRot = new THREE.Quaternion().setFromAxisAngle(nAxis, a1 - a0);
              obj.quaternion.copy(this.startQuat).premultiply(qRot).normalize();
              obj.updateMatrixWorld(true);
            };

            if (data.mode === 'click') {
              if (data.event && data.event.button !== 0) return;
              if (!this.pivot) {
                this.pivot = getObjWorldOrigin(obj);
                this.refPoint = data.point.slice();
                this.startQuat = obj.quaternion.clone();
                slice.setOrigin(this.pivot);
                slice.setMode('polar');
                if (ws._feedbackEl) ws._feedbackEl.textContent = `AccuDraw Rotate: sweep angle & click to commit`;
              } else {
                applyRot(data.point);
                ws._recordRoomEdit(obj);
                this.pivot = null;
                this.refPoint = null;
                this.startQuat = null;
                if (ws._feedbackEl) ws._feedbackEl.textContent = `✓ Rotated ${obj.userData?.roomPropLabel || obj.name} (saved)`;
              }
            } else if (data.mode === 'hover' && this.pivot && this.refPoint) {
              applyRot(data.point);
            }
          },
          reset() {
            if (this.pivot && this.startQuat && ws._selectedRoomObj) {
              ws._selectedRoomObj.quaternion.copy(this.startQuat);
            }
            this.pivot = null;
            this.refPoint = null;
            this.startQuat = null;
          }
        }, { activate: false });

        // 3. AccuDraw Copy Room Object
        slice.registerCustomCommand('copyObj', {
          cloneObj: null,
          anchor: null,
          startWorld: null,
          hasPickableUnderPointer: () => false,
          isMidAction() { return Boolean(this.cloneObj); },
          onPoint(data) {
            const obj = ws._selectedRoomObj;
            if (!data?.point || !obj) return;
            if (data.mode === 'click') {
              if (data.event && data.event.button !== 0) return;
              if (!this.cloneObj) {
                this.cloneObj = ws._cloneRoomObject(obj);
                if (!this.cloneObj) return;
                this.anchor = data.point.slice();
                this.startWorld = new THREE.Vector3();
                this.cloneObj.getWorldPosition(this.startWorld);
                slice.setOrigin(this.anchor);
                if (ws._feedbackEl) ws._feedbackEl.textContent = `AccuDraw Copy: move copy & click to drop`;
              } else {
                const delta = new THREE.Vector3(data.point[0] - this.anchor[0], data.point[1] - this.anchor[1], data.point[2] - this.anchor[2]);
                setObjWorldPos(this.cloneObj, this.startWorld.clone().add(delta));
                ws._recordRoomEdit(this.cloneObj);
                ws._selectedRoomObj = this.cloneObj;
                this.cloneObj = null;
                this.anchor = null;
                this.startWorld = null;
                if (ws._feedbackEl) ws._feedbackEl.textContent = `✓ Placed copy (saved)`;
              }
            } else if (data.mode === 'hover' && this.cloneObj && this.anchor && this.startWorld) {
              const delta = new THREE.Vector3(data.point[0] - this.anchor[0], data.point[1] - this.anchor[1], data.point[2] - this.anchor[2]);
              setObjWorldPos(this.cloneObj, this.startWorld.clone().add(delta));
            }
          },
          reset() {
            if (this.cloneObj && this.cloneObj.parent) {
              this.cloneObj.parent.remove(this.cloneObj);
            }
            this.cloneObj = null;
            this.anchor = null;
            this.startWorld = null;
          }
        }, { activate: false });

        return slice;
      }

  async _activateAccuDrawObjectTool(toolName = 'moveObj') {
        const slice = await this._ensureAccuDrawObjectTools();
        if (!slice) return null;

        this._accuDrawActiveTool = toolName;
        if (toolName !== 'orbit') {
          this._cadToolsLoaded = true;
          this._activeCadTool = toolName;
          const obj = this._selectedRoomObj;
          if (obj && this.app?.THREE) {
            const box = new this.app.THREE.Box3().setFromObject(obj);
            if (!box.isEmpty()) {
              const ctr = box.getCenter(new this.app.THREE.Vector3());
              slice.setOrigin([ctr.x, box.min.y, ctr.z]);
            }
          }
          await slice.setTool(toolName);
        } else {
          this._activeCadTool = 'orbit';
          await slice.setTool('orbit');
        }

        if (this._quickNavRefs?.accuBtn) {
          const on = toolName !== 'orbit';
          this._quickNavRefs.accuBtn.style.background = on ? '#00f2fe' : '#161f2e';
          this._quickNavRefs.accuBtn.style.color = on ? '#050811' : '#00f2fe';
        }

        this._showAccuMiniStrip(toolName !== 'orbit');
        return slice;
      }

  _showAccuMiniStrip(visible) {
        if (!this.rootElement) return;
        if (!visible) {
          if (this._accuMiniBarEl) this._accuMiniBarEl.style.display = 'none';
          return;
        }

        if (!this._accuMiniBarEl) {
          const btnCss = {
            padding: '3px 7px',
            fontSize: '10px',
            fontFamily: 'monospace',
            fontWeight: 'bold',
            borderRadius: '4px',
            border: '1px solid #334155',
            background: '#161b22',
            color: '#e2e8f0',
            cursor: 'pointer'
          };

          const strip = makeElement('div', {
            style: {
              position: 'absolute',
              top: '52px',
              right: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              padding: '6px 8px',
              background: 'rgba(10, 16, 26, 0.92)',
              border: '1px solid #00f2fe66',
              borderRadius: '8px',
              zIndex: '32',
              fontFamily: 'monospace',
              fontSize: '10px',
              color: '#e2e8f0',
              backdropFilter: 'blur(8px)'
            }
          });

          const objLbl = makeElement('div', { style: { color: '#7dd3fc', fontWeight: 'bold' } }, 'AccuDraw Object Mode');
          const toolRow = makeElement('div', { style: { display: 'flex', gap: '4px' } }, [
            makeElement('button', { style: btnCss, onclick: () => this._activateAccuDrawObjectTool('moveObj') }, '✥ Move'),
            makeElement('button', { style: btnCss, onclick: () => this._activateAccuDrawObjectTool('rotateObj') }, '⟳ Rotate'),
            makeElement('button', { style: btnCss, onclick: () => this._activateAccuDrawObjectTool('copyObj') }, '📋 Copy'),
            makeElement('button', { style: { ...btnCss, color: '#34d399' }, onclick: () => this._activateAccuDrawObjectTool('orbit') }, '✓ Done')
          ]);
          const planeRow = makeElement('div', { style: { display: 'flex', gap: '3px' } }, [
            makeElement('button', { style: btnCss, onclick: () => this._accuDrawSlice?.setPlane('top') }, 'T'),
            makeElement('button', { style: btnCss, onclick: () => this._accuDrawSlice?.setPlane('front') }, 'F'),
            makeElement('button', { style: btnCss, onclick: () => this._accuDrawSlice?.setPlane('side') }, 'S'),
            makeElement('button', { style: btnCss, onclick: () => this._accuDrawSlice?.logic?.switchMode() }, 'Spc'),
            makeElement('button', { style: btnCss, onclick: () => this._accuDrawSlice?.logic?.handleSmartLock() }, 'Lock'),
            makeElement('button', {
              style: { ...btnCss, color: '#fca5a5' },
              onclick: () => {
                localStorage.removeItem('luno_workshop_room_edits_v1');
                this._roomEdits = [];
                if (this._feedbackEl) this._feedbackEl.textContent = 'Cleared saved room layout edits (reload to reset).';
              }
            }, 'Reset')
          ]);
          const hint = makeElement('div', { style: { color: '#94a3b8', fontSize: '9.5px' } }, 'Alt+Drag=Orbit • Type distance + Enter • Click to place');
          strip.append(objLbl, toolRow, planeRow, hint);
          strip._objLbl = objLbl;
          this.rootElement.appendChild(strip);
          this._accuMiniBarEl = strip;
        }

        const name = this._selectedRoomObj?.userData?.roomPropLabel || this._selectedRoomObj?.name || '(click any object first)';
        this._accuMiniBarEl._objLbl.textContent = `🧭 AccuDraw [${this._accuDrawActiveTool}]: ${name}`;
        this._accuMiniBarEl.style.display = 'flex';
      }

  async autoSummonMidiForTarget(targetId, socketKey = null, opts = {}) {
      const aliasMap = {
        gears_front_table: 'gears_front'
      };
      const resolvedSocket = aliasMap[socketKey] || socketKey || this._djSocketKey || 'desk_right_wing';
      this._djTargetId = targetId || this._djTargetId || 'gears';
      if (opts.cupIndex !== undefined) {
        this._djCupIdx = opts.cupIndex;
      }

      if (this._djTargetId === 'drone') {
        this._ensureDroneBuilt();
      }

      if (this._workshopSettings.midiAutoSummon !== false) {
        if (!this._djController) {
          await this.spawnDjController(resolvedSocket, this._djTargetId);
        }
      }

      this._syncTargetColorsAndIndicators();
      this._updateHumanJointGizmo();
      this._syncDjUiState?.();
      if (this._feedbackEl) {
        this._feedbackEl.textContent = `🎛️ MIX-101 targeted → ${this._djTargetId.toUpperCase()}`;
      }
      return this._djController;
    }

  _hideContextBar() {
      if (this._ctxBarEl) {
        this._ctxBarEl.style.display = 'none';
      }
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

      // Preserve live feed material when shaded modes are active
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

      // Clamp candidate camera positions away from room walls & desk/bench backsides
      const clampClearOfFurniture = (pos) => {
        pos.x = Math.max(-3.45, Math.min(3.45, pos.x));
        pos.z = Math.max(-2.65, Math.min(2.65, pos.z));
        pos.y = Math.max(0.65, Math.min(3.75, pos.y));

        // Main Operator Desk (-1.85..+1.25, z < -1.55): view from front (+Z) & above desk surface
        if (center.x > -1.95 && center.x < 1.30 && center.z < -1.45) {
          pos.z = Math.max(-1.25, pos.z);
          pos.y = Math.max(1.12, pos.y);
        }
        // East Bench (x > 2.85, z < 0.05): view from west (-X) & above bench
        if (center.x > 2.80 && center.z < 0.05) {
          pos.x = Math.min(2.72, pos.x);
          pos.y = Math.max(1.08, pos.y);
        }
        // Synth Desk (x < -0.85, z > 1.85): view from front (-Z) & above synth desk
        if (center.x < -0.85 && center.z > 1.80) {
          pos.z = Math.min(1.75, pos.z);
          pos.y = Math.max(1.02, pos.y);
        }
        // Left Shelves / Server Rack (x < -2.75): view from east (+X)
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

      // Direction toward the open center of the room (0, 1.35, 0)
      const toCenter = new THREE.Vector3(0, 1.35, 0).sub(center);
      if (toCenter.lengthSq() > 0.04) {
        toCenter.y = Math.max(0.25, Math.min(0.65, toCenter.normalize().y));
        candidates.push(toCenter.normalize());
      }

      // Ring of horizontal fallback directions biased slightly elevated so we look over tables
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        candidates.push(new THREE.Vector3(Math.cos(a), 0.42, Math.sin(a)).normalize());
      }

      // Build occlusion raycast list (furniture + walls, excluding the target object itself)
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

      // Midpoint rises slightly above the direct chord so the camera flies over tables smoothly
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

  async openPleasureAndPainTrainer() {
      if (!this._embeddedMachine) {
        this._workshopSettings.machineEnabled = true;
        this._saveSettings();
        await this._mountNeuralMachine(this._feedbackEl);
        if (this._machineToggleChk) this._machineToggleChk.checked = true;
        if (this._machineQuickBtnsEl) this._machineQuickBtnsEl.style.display = 'flex';
      }
      const m = this._embeddedMachine;
      if (!m) return null;

      // Try opening any native embedded PleasureAndPain / AutoTrainer UI first if exposed
      let openedNative = false;
      try {
        if (typeof m.openTrainerDialog === 'function') { m.openTrainerDialog(); openedNative = true; }
        else if (typeof m.openAutoTrainer === 'function') { m.openAutoTrainer(); openedNative = true; }
        else if (typeof m.autoTrainer?.openDialog === 'function') { m.autoTrainer.openDialog(); openedNative = true; }
        else if (m.controlsDialog?.element) {
          m.controlsDialog.element.style.display = 'flex';
          m.controlsDialog.bringToFront?.();
          openedNative = true;
        }
      } catch (e) {}

      if (this._ppTrainerDialog?.element && document.body.contains(this._ppTrainerDialog.element)) {
        this._ppTrainerDialog.bringToFront?.();
        return this._ppTrainerDialog;
      }

      const wrap = makeElement('div', {
        style: { display: 'flex', flexDirection: 'column', gap: '8px', color: '#cbd5e1', fontSize: '11px', fontFamily: 'monospace' }
      });
      const btnCss = {
        padding: '5px 8px', fontSize: '11px', fontFamily: 'monospace', fontWeight: 'bold',
        borderRadius: '4px', border: '1px solid #334155', background: '#161b22', color: '#e2e8f0', cursor: 'pointer'
      };

      const status = makeElement('div', {
        style: { padding: '6px', background: '#090e17', border: '1px solid #1e293b', borderRadius: '4px', color: '#38bdf8' }
      }, openedNative ? 'Pleasure & Pain Machine + Native Trainer active.' : 'Pleasure & Pain Neural Rig ready.');

      // Probe AutoTrainer / Evolution hooks on _embeddedMachine
      const trainer = m.autoTrainer || null;
      const isAutoRunning = () => Boolean(trainer?.running || trainer?.enabled || trainer?.isRunning || this._workshopAutoTrainTimer);

      const autoBtn = makeElement('button', {
        style: { ...btnCss, background: '#172554', color: '#93c5fd', borderColor: '#38bdf8' },
        onclick: () => {
          if (trainer) {
            if (typeof trainer.toggle === 'function') {
              trainer.toggle();
            } else if (isAutoRunning() && typeof trainer.stop === 'function') {
              trainer.stop();
            } else if (typeof trainer.start === 'function') {
              trainer.start();
            }
          }
          if (!trainer || (typeof trainer.toggle !== 'function' && typeof trainer.start !== 'function')) {
            if (this._workshopAutoTrainTimer) {
              clearInterval(this._workshopAutoTrainTimer);
              this._workshopAutoTrainTimer = null;
            } else {
              this._workshopAutoTrainTimer = setInterval(() => {
                if (!this._embeddedMachine || this.destroyed) {
                  clearInterval(this._workshopAutoTrainTimer);
                  this._workshopAutoTrainTimer = null;
                  return;
                }
                this._embeddedMachine.triggerHighlightSequence?.();
                setTimeout(() => this._embeddedMachine?.rewardPunish?.(Math.random() > 0.35), 220);
              }, 1400);
            }
          }
          const on = isAutoRunning();
          autoBtn.textContent = on ? '⏹ Stop AutoTrainer' : '▶ Run AutoTrainer Loop';
          autoBtn.style.background = on ? '#7f1d1d' : '#172554';
          status.textContent = on ? 'AutoTrainer running (signals + reinforcement)...' : 'AutoTrainer paused.';
        }
      }, isAutoRunning() ? '⏹ Stop AutoTrainer' : '▶ Run AutoTrainer Loop');

      const evoBtn = makeElement('button', {
        style: { ...btnCss, background: '#312e81', color: '#e0e7ff', borderColor: '#818cf8' },
        onclick: () => {
          if (typeof m.evolve === 'function') m.evolve();
          else if (typeof m.runEvolution === 'function') m.runEvolution();
          else if (typeof trainer?.evolve === 'function') trainer.evolve();
          else if (typeof trainer?.stepGeneration === 'function') trainer.stepGeneration();
          else if (typeof m.grid?.evolve === 'function') m.grid.evolve();
          else {
            m.triggerHighlightSequence?.();
            m.rewardPunish?.(true);
          }
          status.textContent = '🧬 Triggered Evolution / Generation step!';
        }
      }, '🧬 Step Evolution');

      const appBtn = makeElement('button', {
        style: { ...btnCss, background: '#0f2d38', color: '#7dd3fc', borderColor: '#38bdf866' },
        onclick: () => {
          const url = this._resolveCrossAppUrl('PleasureAndPain/index.html');
          window.open(url, '_blank');
        }
      }, '↗ Open Full Pleasure & Pain App');

      wrap.append(
        status,
        makeElement('div', { style: { display: 'flex', gap: '4px' } }, [
          makeElement('button', { style: { ...btnCss, flex: '1', background: '#ffdd00', color: '#111' }, onclick: () => { m.triggerHighlightSequence?.(); status.textContent = '⚡ Fired neural signal!'; } }, '⚡ Fire'),
          makeElement('button', { style: { ...btnCss, flex: '1', background: '#2ecc71', color: '#081c10' }, onclick: () => { m.rewardPunish?.(true); status.textContent = '👍 Rewarded network!'; } }, '👍 Reward'),
          makeElement('button', { style: { ...btnCss, flex: '1', background: '#e74c3c', color: '#fff' }, onclick: () => { m.rewardPunish?.(false); status.textContent = '👎 Punished network!'; } }, '👎 Punish')
        ]),
        autoBtn,
        evoBtn,
        makeElement('div', { style: { display: 'flex', gap: '4px' } }, [
          makeElement('button', { style: { ...btnCss, flex: '1' }, onclick: () => this.focusOnMachine(true) }, '🎯 Focus Rig'),
          makeElement('button', { style: { ...btnCss, flex: '1' }, onclick: () => this.autoSummonMidiForTarget('machine', 'console_stand') }, '🎛️ MIDI Rig')
        ]),
        appBtn
      );

      this._ppTrainerDialog = UITools.makeDialog({
        env: this.env,
        title: '🧠 Pleasure & Pain — Trainer & Evolution',
        contentElement: wrap,
        size: [305, 290],
        position: [285, 30],
        transparent: true,
        onClose: () => { this._ppTrainerDialog = null; }
      });
      return this._ppTrainerDialog;
    }

  _getEncoderSpeed() {
        const s = this._encoderSpeedScale !== undefined ? Number(this._encoderSpeedScale) : 0.72;
        return 0.08 * Math.pow(37.5, Math.max(0, Math.min(1, s)));
      }

  _getHumanViewClosestAxis(h) {
          if (!h || !h.selectedJoint || !this.app?.camera || !this.app?.THREE) return null;
          const THREE = this.app.THREE;
          const jName = h.selectedJoint;
          const jMeta = globalThis.HumanPresets?.JOINT_LIMITS?.[jName];
          const jAxes = jMeta?.axes || [];
          if (!jAxes.length) return null;

          const camDir = new THREE.Vector3();
          this.app.camera.getWorldDirection(camDir);

          const colorForKey = (k) => {
            if (k === 'x' || k === 'flex') return '#ff5f56';
            if (k === 'y' || k === 'twist') return '#3fb950';
            return '#58a6ff';
          };

          let best = null;
          let bestAbs = -1;
          let bestDot = 1;

          if (h.gizmo && typeof h.gizmo.getWorldAxisFrame === 'function') {
            for (const ax of jAxes) {
              const frame = h.gizmo.getWorldAxisFrame(jName, ax.key);
              if (!frame?.worldAxis) continue;
              const dot = frame.worldAxis.dot(camDir);
              if (Math.abs(dot) > bestAbs) {
                bestAbs = Math.abs(dot);
                best = ax;
                bestDot = dot;
              }
            }
          } else {
            const wq = new THREE.Quaternion();
            if (h.joints?.[jName]) h.joints[jName].getWorldQuaternion(wq);
            for (const ax of jAxes) {
              const localVec = (ax.key === 'x' || ax.key === 'flex')
                ? new THREE.Vector3(1, 0, 0)
                : ((ax.key === 'y' || ax.key === 'twist') ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1));
              const worldVec = localVec.applyQuaternion(wq).normalize();
              const dot = worldVec.dot(camDir);
              if (Math.abs(dot) > bestAbs) {
                bestAbs = Math.abs(dot);
                best = ax;
                bestDot = dot;
              }
            }
          }

          if (!best) return null;
          return { axis: best, dot: bestDot, sign: bestDot >= 0 ? 1 : -1, color: colorForKey(best.key) };
        }
  _getObjectViewClosestAxis(obj) {
        if (!obj || !this.app?.camera || !this.app?.THREE) return null;
        const THREE = this.app.THREE;
        const camDir = new THREE.Vector3();
        this.app.camera.getWorldDirection(camDir);
        const axes = [
          { key: 'x', label: 'X', vec: new THREE.Vector3(1, 0, 0), color: '#ef4444' },
          { key: 'y', label: 'Y', vec: new THREE.Vector3(0, 1, 0), color: '#22c55e' },
          { key: 'z', label: 'Z', vec: new THREE.Vector3(0, 0, 1), color: '#3b82f6' }
        ];
        let best = axes[1];
        let bestAbs = -1;
        let bestDot = 1;
        for (const ax of axes) {
          const d = ax.vec.dot(camDir);
          if (Math.abs(d) > bestAbs) {
            bestAbs = Math.abs(d);
            best = ax;
            bestDot = d;
          }
        }
        return { ...best, dot: bestDot, sign: bestDot >= 0 ? 1 : -1 };
      }

  _updateObjectAxisGizmo() {
          const obj = this._selectedRoomObj;
          const active = (this._djTargetId === 'object' || this._djTargetId === 'prop' || this._djTargetId === 'teacup') && obj && obj.parent;
          if (!active || !this.app?.THREE || !this.workshopScene?.root) {
            if (this._objectAxisGizmo) this._objectAxisGizmo.visible = false;
            return;
          }

          const THREE = this.app.THREE;
          if (!this._objectAxisGizmo) {
            const g = new THREE.Group();
            g.name = 'WorkshopObjectAxisGizmo';
            g.raycast = () => {};

            const mkArrow = (colorHex) => {
              const holder = new THREE.Group();
              const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92, depthTest: false, toneMapped: false });
              const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.34, 8), mat);
              bar.position.y = 0.17;
              bar.renderOrder = 935;
              bar.raycast = () => {};
              const tip = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.055, 10), mat);
              tip.position.y = 0.36;
              tip.renderOrder = 935;
              tip.raycast = () => {};
              holder.add(bar, tip);
              return holder;
            };

            const yawRing = new THREE.Mesh(
              new THREE.TorusGeometry(0.20, 0.006, 8, 40),
              new THREE.MeshBasicMaterial({ color: 0xff8c00, transparent: true, opacity: 0.85, depthTest: false, toneMapped: false })
            );
            yawRing.rotation.x = Math.PI / 2;
            yawRing.renderOrder = 934;
            yawRing.raycast = () => {};

            const arrow1 = mkArrow(0xef4444);
            const arrowLoad = mkArrow(0x22c55e);
            const arrow2 = mkArrow(0x3b82f6);

            g.add(arrow1, arrowLoad, arrow2, yawRing);
            g.userData.arrows = [arrow1, arrowLoad, arrow2];
            g.userData.yawRing = yawRing;
            this.workshopScene.root.add(g);
            this._objectAxisGizmo = g;
          }

          obj.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(obj);
          const center = new THREE.Vector3();
          if (!box.isEmpty()) box.getCenter(center);
          else obj.getWorldPosition(center);

          this._objectAxisGizmo.position.copy(center);

          const axes = this._getObjectMoveAxes(obj);
          const arrows = this._objectAxisGizmo.userData.arrows;
          if (axes && arrows) {
            const yUp = new THREE.Vector3(0, 1, 0);
            arrows[0].quaternion.setFromUnitVectors(yUp, axes.enc1Axis);
            arrows[1].quaternion.setFromUnitVectors(yUp, axes.encLoadAxis);
            arrows[2].quaternion.setFromUnitVectors(yUp, axes.enc2Axis);
          }

          this._objectAxisGizmo.visible = true;
        }
  _getObjectMoveAxes(obj) {
        const THREE = this.app?.THREE;
        if (!THREE) return null;
        const mode = this._objMoveMode || 'view-radial';

        if (mode === 'world-xyz' || !this.app?.camera || !obj) {
          return {
            mode: 'world-xyz',
            enc1Axis: new THREE.Vector3(1, 0, 0),
            encLoadAxis: new THREE.Vector3(0, 0, 1),
            enc2Axis: new THREE.Vector3(0, 1, 0),
            labels: {
              enc1: 'Move World X',
              encLoad: 'Move World Z (Depth)',
              enc2: 'Move World Y (Height)'
            }
          };
        }

        obj.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(obj);
        const objPos = new THREE.Vector3();
        if (!box.isEmpty()) box.getCenter(objPos);
        else obj.getWorldPosition(objPos);

        const camPos = this.app.camera.position;
        const upY = new THREE.Vector3(0, 1, 0);

        // enc1: straight line on the horizontal floor plane perpendicular to the center view direction
        const camDir = new THREE.Vector3();
        this.app.camera.getWorldDirection(camDir);
        const centerFwdXZ = new THREE.Vector3(camDir.x, 0, camDir.z);
        if (centerFwdXZ.lengthSq() < 1e-4) centerFwdXZ.set(0, 0, -1);
        centerFwdXZ.normalize();
        const viewRightXZ = new THREE.Vector3().crossVectors(centerFwdXZ, upY).normalize();

        // encLoad: straight horizontal radial ray away from / toward the camera's perspective position
        const radialXZ = new THREE.Vector3(objPos.x - camPos.x, 0, objPos.z - camPos.z);
        if (radialXZ.lengthSq() < 1e-4) radialXZ.copy(centerFwdXZ);
        radialXZ.normalize();

        return {
          mode: 'view-radial',
          enc1Axis: viewRightXZ,
          encLoadAxis: radialXZ,
          enc2Axis: upY,
          labels: {
            enc1: 'Move Straight L / R (View)',
            encLoad: 'Push Away / Pull Closer (Camera)',
            enc2: 'Height Up / Down'
          }
        };
      }
  _toggleObjectMoveMode(forceMode = null) {
        const cur = this._objMoveMode || 'view-radial';
        this._objMoveMode = forceMode || (cur === 'view-radial' ? 'world-xyz' : 'view-radial');
        this._syncTargetColorsAndIndicators();
        this._updateObjectAxisGizmo();
        if (this._feedbackEl) {
          this._feedbackEl.textContent = this._objMoveMode === 'view-radial'
            ? '🧭 Encoder Mode: View-Perspective (L/R, Camera Away/Closer, Height)'
            : '🧭 Encoder Mode: World XYZ (X, Z, Height Y)';
        }
        return this._objMoveMode;
      }

  async scootMidiControllerToObject(targetObj = null) {
        if (!this.app?.THREE || !this.app?.camera || !this.app?.controls || !this.workshopScene) return false;
        const THREE = this.app.THREE;

        if (!this._djController || !this._djStand) {
          await this.spawnDjController('gears_front', this._djTargetId || 'object', { resetPos: true });
        }
        if (!this._djWrapper) return false;

        // Find the object we're looking at if none was explicitly passed
        let obj = targetObj || this._selectedRoomObj;
        if (!obj && this.workshopScene?.root) {
          const rc = new THREE.Raycaster();
          rc.setFromCamera(new THREE.Vector2(0, 0), this.app.camera);
          const hits = rc.intersectObject(this.workshopScene.root, true)
            .filter((h) => h.object?.isMesh && this._isAncestryVisible(h.object) && !h.object.userData?.isGlass);
          const hit = hits.find((h) => h.object.parent !== this.workshopScene.groups?.floor);
          if (hit) {
            obj = this._resolveRoomObjectTarget(hit.object);
            this._selectedRoomObj = obj;
          }
        }

        const objPos = new THREE.Vector3();
        let objRadiusXZ = 0.22;
        if (obj && obj.isObject3D) {
          obj.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(obj);
          if (!box.isEmpty()) {
            box.getCenter(objPos);
            const sz = box.getSize(new THREE.Vector3());
            objRadiusXZ = Math.min(0.85, Math.max(0.14, 0.5 * Math.hypot(sz.x, sz.z)));
          } else {
            obj.getWorldPosition(objPos);
          }
        } else {
          objPos.copy(this.app.controls.target);
        }

        const camPos = this.app.camera.position.clone();
        const fwdXZ = new THREE.Vector3(objPos.x - camPos.x, 0, objPos.z - camPos.z);
        if (fwdXZ.lengthSq() < 1e-4) {
          const dir = new THREE.Vector3();
          this.app.camera.getWorldDirection(dir);
          fwdXZ.set(dir.x, 0, dir.z);
        }
        if (fwdXZ.lengthSq() < 1e-4) fwdXZ.set(0, 0, -1);
        fwdXZ.normalize();

        const rightXZ = new THREE.Vector3().crossVectors(fwdXZ, new THREE.Vector3(0, 1, 0)).normalize();

        // Place MIX-101 stand upright on the ground directly between object and camera, as close as possible
        const standClearance = objRadiusXZ + 0.30;
        const sideBias = objPos.y < 0.72 ? -0.18 : 0.0; // slight nudge only if object is low on floor so tray doesn't block it
        const standPos = new THREE.Vector3(objPos.x, 0, objPos.z)
          .addScaledVector(fwdXZ, -standClearance)
          .addScaledVector(rightXZ, sideBias);

        standPos.x = Math.max(-3.15, Math.min(3.15, standPos.x));
        standPos.z = Math.max(-2.45, Math.min(2.45, standPos.z));
        standPos.y = 0;

        // Position camera back behind the stand so BOTH the MIX-101 and the object behind it fit comfortably in view
        const trayPos = new THREE.Vector3(standPos.x, 0.78, standPos.z);
        const camBackFromStand = Math.max(0.95, camPos.distanceTo(trayPos));
        const desiredCamPos = new THREE.Vector3(standPos.x, 0, standPos.z)
          .addScaledVector(fwdXZ, -camBackFromStand);

        const minCamY = objPos.y < 0.72 ? Math.max(1.68, objPos.y + 1.15) : Math.max(1.42, objPos.y + 0.52);
        desiredCamPos.y = Math.max(minCamY, Math.min(3.60, Math.max(camPos.y, minCamY)));
        desiredCamPos.x = Math.max(-3.45, Math.min(3.45, desiredCamPos.x));
        desiredCamPos.z = Math.max(-2.65, Math.min(2.65, desiredCamPos.z));

        // Look between the MIX-101 tray and the object behind it
        const frameTarget = trayPos.clone().lerp(objPos, 0.52);

        // Front face (+Z) of MIX-101 points straight at the camera, with stand upright (X/Z rot = 0)
        const endYaw = Math.atan2(desiredCamPos.x - standPos.x, desiredCamPos.z - standPos.z);

        this._djScootAnim = {
          elapsed: 0,
          duration: 0.55,
          startPos: this._djWrapper.position.clone(),
          endPos: standPos,
          startYaw: this._djWrapper.rotation.y || 0,
          endYaw
        };

        this._flyCameraTo(desiredCamPos, frameTarget, { durationMs: 650 });
        this._syncTargetColorsAndIndicators();

        if (this._feedbackEl) {
          this._feedbackEl.textContent = '🎛️ MIX-101 scooted between you and the object — front face aimed at camera!';
        }
        return true;
      }

  _getButtonActionCatalog() {
        return [
          ['auto', 'Default (Per Target)'],
          ['toggle2DSvg', '🎛️ Toggle 2D SVG Controller'],
          ['toggleViewMode', '👁️ Pop Into / Out of View Mode'],
          ['bringMidiHere', '🎛️ Bring MIDI Here'],
          ['toggleMoveSpace', '🧭 Toggle View-Radial / World-XYZ'],
          ['resetWalkView', '🔭 Reset Wide Room View'],
          ['dropToFloor', '⬇ Drop Selected Object to Floor'],
          ['fireMachine', '⚡ Fire P&P Signal'],
          ['rewardMachine', '👍 Reward P&P'],
          ['punishMachine', '👎 Punish P&P'],
          ['toggleGearsMotor', '⚙ Toggle Gears Motor'],
          ['teslaBurst', '⚡ Trigger Tesla Burst'],
          ['toggleDeskLamp', '💡 Toggle Red Desk Lamp'],
          ['toggleHumanDance', '💃 Toggle Human Dance'],
          ['swapHumanBody', '🤖 Swap Human / Robot Body']
        ];
      }
  _getButtonActionOverrides() {
        if (!this._buttonActionOverrides) {
          try {
            const raw = localStorage.getItem('luno_workshop_btn_actions_v1');
            this._buttonActionOverrides = raw ? JSON.parse(raw) : {};
          } catch (e) {
            this._buttonActionOverrides = {};
          }
        }
        return this._buttonActionOverrides;
      }

  _runCustomButtonAction(actionId) {
        if (!actionId || actionId === 'auto') return false;
        if (actionId === 'toggle2DSvg') {
          this.toggleDj2DSurfaceDialog();
          return true;
        }
        if (actionId === 'toggleViewMode') {
          if (this._djTargetId === 'view') {
            this.autoSummonMidiForTarget(this._prevNonViewTarget || 'object', this._djSocketKey);
          } else {
            this._prevNonViewTarget = this._djTargetId || 'object';
            this.autoSummonMidiForTarget('view', this._djSocketKey);
          }
          if (this._quickNavRefs?.viewModeBtn) {
            const isV = this._djTargetId === 'view';
            this._quickNavRefs.viewModeBtn.style.background = isV ? '#00f2fe' : '#172554';
            this._quickNavRefs.viewModeBtn.style.color = isV ? '#050811' : '#93c5fd';
            this._quickNavRefs.viewModeBtn.textContent = isV ? '👁️ View: ON' : '👁️ View';
          }
          return true;
        }
        if (actionId === 'bringMidiHere') {
          this.scootMidiControllerToObject(this._selectedRoomObj);
          return true;
        }
        if (actionId === 'toggleMoveSpace') {
          this._toggleObjectMoveMode();
          return true;
        }
        if (actionId === 'resetWalkView') {
          this._applyCameraPreset?.('inside-wide');
          return true;
        }
        if (actionId === 'dropToFloor') {
          const obj = this._selectedRoomObj;
          if (obj && this.app?.THREE) {
            const THREE = this.app.THREE;
            const box = new THREE.Box3().setFromObject(obj);
            if (!box.isEmpty()) {
              const dy = -box.min.y;
              const gi = this._glbInspector;
              const propId = obj.userData?.glbPropId;
              const glbEntry = (propId && gi?.entries?.has(propId)) ? gi.entries.get(propId) : null;
              if (glbEntry) {
                glbEntry.state.y = Math.max(-0.5, glbEntry.state.y + dy);
                gi._applyTransform(glbEntry);
                gi._syncUi?.();
              } else {
                const wp = new THREE.Vector3();
                obj.getWorldPosition(wp);
                wp.y = Math.max(0, wp.y + dy);
                if (obj.parent) obj.position.copy(obj.parent.worldToLocal(wp));
                else obj.position.copy(wp);
                obj.updateMatrixWorld(true);
                if (obj.userData?.humanInstance) {
                  obj.userData.humanInstance.transformOptions.position = {
                    x: obj.position.x, y: obj.position.y, z: obj.position.z
                  };
                }
                if (obj === this.workshopScene?._gearsPlinthGroup && this._gearsExhibit?.mountGroup) {
                  this._gearsExhibit.mountGroup.position.y += dy;
                  this._gearsExhibit.mountGroup.updateMatrixWorld(true);
                }
              }
              this._recordRoomEdit(obj);
              this._updateObjectAxisGizmo();
            }
          }
          return true;
        }
        if (actionId === 'fireMachine') { this._embeddedMachine?.triggerHighlightSequence?.(); return true; }
        if (actionId === 'rewardMachine') { this._embeddedMachine?.rewardPunish?.(true); return true; }
        if (actionId === 'punishMachine') { this._embeddedMachine?.rewardPunish?.(false); return true; }
        if (actionId === 'toggleGearsMotor') {
          this._gearsExhibit?.setMotorEnabled?.(!this._gearsExhibit.motorEnabled);
          this._syncDj2DSurface?.();
          return true;
        }
        if (actionId === 'teslaBurst') { this.workshopScene?.triggerTeslaBurst?.(4.5); return true; }
        if (actionId === 'toggleDeskLamp') {
          this.workshopScene?.setDeskLampOn?.(!(this.workshopScene._deskLampOn !== false));
          this._syncDj2DSurface?.();
          return true;
        }
        if (actionId === 'toggleHumanDance') { this.toggleHumanDance(); return true; }
        if (actionId === 'swapHumanBody') { this.setHumanFigure(); return true; }
        return false;
      }

  mountDj2DSurface(containerEl, options = {}) {
        if (!containerEl) return null;
        if (!this._djSurfaces2D) this._djSurfaces2D = new Set();

        const createSurface = () => {
          if (!containerEl.isConnected && !options.allowDetached) return null;
          this._ensureDj2DHooks?.();
          const surface = new globalThis.MidiSurface2D(containerEl, {
            schema: options.schema || this._activeMidiSchemaId || 'djtech_mix101',
            onSchemaChange: (schema) => {
              this._activeMidiSchemaId = schema?.id || 'djtech_mix101';
              this._syncDj2DSurface();
            },
            onControl: (evt) => {
              this._routeDjControlEvent(evt);
            },
            onLearnHold: ({ controlId, holding }) => {
              const ctrl = this._djController;
              if (!ctrl) return;
              if (typeof ctrl.setActiveLearnControl === 'function') {
                ctrl.setActiveLearnControl(holding ? controlId : null);
              } else if (ctrl.midi && typeof ctrl.midi.setActiveLearnControl === 'function') {
                ctrl.midi.setActiveLearnControl(holding ? controlId : null);
              } else if (ctrl.midi && 'learnControlId' in ctrl.midi) {
                ctrl.midi.learnControlId = holding ? controlId : null;
              }
            }
          });

          this._djSurfaces2D.add(surface);
          this._djSurface2D = surface;
          this._syncDj2DSurface();
          return surface;
        };

        if (typeof globalThis.MidiSurface2D === 'function') {
          return createSurface();
        }

        containerEl.innerHTML = '<div style="padding:8px;color:#7dd3fc;font-size:11px;font-family:monospace;border:1px solid #1e293b;border-radius:6px;background:#090e17;">Loading 2D MIDI Telemetry Surface...</div>';
        this._loadMidiSurface2D().then((Cls) => {
          if (typeof Cls === 'function') {
            createSurface();
          } else if (containerEl.isConnected) {
            containerEl.innerHTML = '<div style="padding:8px;color:#fca5a5;font-size:11px;font-family:monospace;border:1px solid #7f1d1d;border-radius:6px;background:#1f1215;">Could not load Workshop/MidiSurface2D.js.</div>';
          }
        });
        return null;
      }

  _ensureDj2DHooks() {
        if (!this._djLastControlValues) this._djLastControlValues = new Map();
        this.ensureDj2DLauncherButton?.();

        if (!this._dj2dMethodsHooked) {
          this._dj2dMethodsHooked = true;
          if (typeof this._syncTargetColorsAndIndicators === 'function') {
            const origSync = this._syncTargetColorsAndIndicators.bind(this);
            this._syncTargetColorsAndIndicators = (...args) => {
              const res = origSync(...args);
              this._syncDj2DSurface();
              return res;
            };
          }
          if (typeof this._updateTargetIndicators === 'function') {
            const origInd = this._updateTargetIndicators.bind(this);
            this._updateTargetIndicators = (...args) => {
              const res = origInd(...args);
              this._syncDj2DSurface();
              return res;
            };
          }
        }

        const ctrl = this._djController;
        if (ctrl && typeof ctrl.setControlValue === 'function' && !ctrl._ms2dValueHooked) {
          ctrl._ms2dValueHooked = true;
          const origSetVal = ctrl.setControlValue.bind(ctrl);
          ctrl.setControlValue = (id, val, opts) => {
            const prev = this._djLastControlValues.get(id);
            const res = origSetVal(id, val, opts);
            const numVal = Number(val);
            const diff = (prev !== undefined && Number.isFinite(numVal)) ? (numVal - prev) : 0;
            if (!this._syncingFrom2D) {
              this._djSurface2D?.setControlValue(id, val, { silent: true });
              if (prev === undefined || Math.abs(diff) > 1e-4) {
                this._pulseDj3DControl?.(id, { value: val, delta: diff, source: 'midi' });
              }
            }
            if (Number.isFinite(numVal)) this._djLastControlValues.set(id, numVal);
            return res;
          };
        }
      }
  _syncDj2DSurface() {
        const surfaces = [];
        if (this._djSurfaces2D) {
          for (const s of this._djSurfaces2D) {
            if (s?.rootEl && s.rootEl.isConnected) surfaces.push(s);
            else this._djSurfaces2D.delete(s);
          }
        }
        if (this._djSurface2D && !surfaces.includes(this._djSurface2D)) {
          surfaces.push(this._djSurface2D);
        }
        if (surfaces.length === 0) return;

        const rawTarget = this._djTargetId || 'gears';
        const targetId = rawTarget === 'prop' ? 'object' : rawTarget;
        const { profile, colorMap } = this._getTargetControlProfiles?.() || { profile: null, colorMap: {} };

        const rawOverrides = this._getButtonActionOverrides?.() || {};
        const catalog = this._getButtonActionCatalog?.() || [];
        const shortCatalogLabels = {
          toggleViewMode: '👁️ View',
          toggle2DSvg: '🎛️ 2D SVG',
          bringMidiHere: '🎛️ Summon',
          toggleMoveSpace: '🧭 Space',
          resetWalkView: '🔭 Reset',
          dropToFloor: '⬇ Floor',
          fireMachine: '⚡ Fire',
          rewardMachine: '👍 Reward',
          punishMachine: '👎 Punish',
          toggleGearsMotor: '⚙ Motor',
          teslaBurst: '⚡ Tesla',
          toggleDeskLamp: '💡 Lamp',
          toggleHumanDance: '💃 Dance',
          swapHumanBody: '🤖 Body'
        };
        const buttonOverrides = {};
        for (const [bId, actionId] of Object.entries(rawOverrides)) {
          if (!actionId || actionId === 'auto') continue;
          const found = catalog.find(([v]) => v === actionId);
          buttonOverrides[bId] = {
            actionId,
            label: found ? found[1] : actionId,
            shortLabel: shortCatalogLabels[actionId] || actionId
          };
        }

        for (const s2d of surfaces) {
          s2d.applyColorProfile({ targetId, profile, colorMap, buttonOverrides });

          if (targetId === 'gears') {
            s2d.setControlState('play', { active: Boolean(this._gearsExhibit?.motorEnabled) });
            s2d.setControlState('ab', { active: Boolean(this._gearsExhibit?.reverseDirection) });
            s2d.setControlState('fx1', { active: Boolean(this._gearsExhibit?.teethOnly) });
            s2d.setControlState('jog', { hubText: (this._gearsJogPart || 'ring').toUpperCase() });
          } else if (targetId === 'lights') {
            s2d.setControlState('play', { active: this.workshopScene?._deskLampOn !== false });
            s2d.setControlState('ab', { active: Boolean(this.workshopScene?._teslaContinuous) });
            s2d.setControlState('jog', { hubText: 'LIGHT' });
          } else if (targetId === 'view' || targetId === 'workshop') {
            s2d.setControlState('play', { active: Boolean(this._workshopSettings?.oscillationEnabled) });
            s2d.setControlState('jog', { hubText: 'LOOK' });
          } else if (targetId === 'teacup') {
            const cups = this.workshopScene?.teacups || [];
            const cup = cups[(this._djCupIdx || 0) % Math.max(1, cups.length)];
            if (cup?.params) {
              s2d.setControlState('play', { active: Boolean(cup.params.hasCoffee) });
              s2d.setControlState('fx1', { active: Boolean(cup.params.steamEnabled) });
            }
            s2d.setControlState('jog', { hubText: 'CUP' });
          } else {
            s2d.setControlState('play', { active: false });
            s2d.setControlState('ab', { active: false });
            s2d.setControlState('fx1', { active: false });
            s2d.setControlState('jog', { hubText: targetId.slice(0, 5).toUpperCase() });
          }
        }

        if (this._djDialogTargetSel && this._djDialogTargetSel.value !== targetId) {
          this._djDialogTargetSel.value = targetId;
          this._djDialogRenderLegend?.();
        }
        if (this._dj2dPopoutTargetSel && this._dj2dPopoutTargetSel.value !== targetId) {
          this._dj2dPopoutTargetSel.value = targetId;
        }
      }
  _resolveDj3DControlObject(controlId) {
        const ctrl = this._djController;
        const host = this._djWrapper || ctrl?.group || ctrl?.rootGroup || null;
        if (!host || !controlId) return { host: null, target: null };

        if (!this._dj3dCtrlCache || this._dj3dCtrlCacheHost !== host) {
          this._dj3dCtrlCache = new Map();
          this._dj3dCtrlCacheHost = host;
        }
        if (this._dj3dCtrlCache.has(controlId)) {
          const cached = this._dj3dCtrlCache.get(controlId);
          if (cached && cached.parent) return { host, target: cached };
        }

        let target = null;
        const pickObj = (cand) => {
          if (!cand) return null;
          if (cand.isObject3D) return cand;
          return cand.group || cand.rootGroup || cand.mesh || cand.knob || cand.cap || cand.platter || cand.object3D || null;
        };

        if (ctrl) {
          target = pickObj(ctrl.getControlObject?.(controlId))
            || pickObj(ctrl.getControlMesh?.(controlId))
            || pickObj(ctrl.controlMeshes?.[controlId])
            || pickObj(ctrl.meshes?.[controlId])
            || pickObj(ctrl.controls instanceof Map ? ctrl.controls.get(controlId) : ctrl.controls?.[controlId]);
        }

        if (!target) {
          const norm = String(controlId).toLowerCase();
          host.traverse((o) => {
            if (target || o.userData?.isDjActivityRing) return;
            const ud = o.userData || {};
            const keys = [ud.controlId, ud.djControlId, ud.ctrlId, ud.id, o.name];
            for (const k of keys) {
              if (!k) continue;
              const sk = String(k).toLowerCase();
              if (sk === norm || sk === `ctrl_${norm}` || sk === `mix101_${norm}`) {
                target = o;
                return;
              }
            }
          });
        }

        if (target) this._dj3dCtrlCache.set(controlId, target);
        return { host, target };
      }

  _pulseDj3DControl(controlId, evt = {}) {
        if (this._djController && typeof this._djController._pulseControlActivity === 'function') {
          const isDragging3D = Boolean(this._djController.activeDrag?.ctrl?.id === controlId);
          let dir = Number(evt.delta);
          if (!Number.isFinite(dir) || Math.abs(dir) < 1e-5) {
            const val = Number(evt.value);
            const prev = this._djLastControlValues?.get(controlId);
            if (Number.isFinite(val) && prev !== undefined && Math.abs(val - prev) > 1e-5) {
              dir = -(val - prev) * 4;
            } else {
              dir = evt.active === false ? 0.5 : -0.5;
            }
          }
          this._djController._pulseControlActivity(controlId, dir, isDragging3D);
          return;
        }
      }
  _startDj3DActivityRaf() {
        if (this._dj3dRingRaf) return;
        this._dj3dLastTick = performance.now();
        const step = (now) => {
          this._dj3dRingRaf = 0;
          if (!this._dj3dRings || this._dj3dRings.size === 0) return;

          const dt = Math.min(0.05, Math.max(0.001, (now - this._dj3dLastTick) / 1000));
          this._dj3dLastTick = now;

          let anyAlive = false;
          for (const entry of this._dj3dRings.values()) {
            if (entry.life <= 0) {
              entry.pivot.visible = false;
              continue;
            }
            anyAlive = true;
            entry.rotGroup.rotation.y += entry.spinVel * dt;
            entry.spinVel *= Math.pow(0.12, dt);
            entry.life -= dt * 1.15;

            const op = Math.max(0, Math.min(1, entry.life * 1.4));
            for (const m of entry.segMats) m.opacity = 0.95 * op;
            entry.cometMat.opacity = op;
            entry.baseRingMat.opacity = 0.35 * op;

            if (entry.life <= 0) entry.pivot.visible = false;
          }

          if (anyAlive) {
            this._dj3dRingRaf = requestAnimationFrame(step);
          }
        };
        this._dj3dRingRaf = requestAnimationFrame(step);
      }

  async _loadMidiSurface2D() {
        if (typeof globalThis.MidiSurface2D === 'function' && typeof globalThis.MidiControllerProfiles === 'object') {
          return globalThis.MidiSurface2D;
        }
        if (this._loadingMidiSurface2D) return this._loadingMidiSurface2D;

        const loadScriptList = (candidates) => new Promise((resolve) => {
          let idx = 0;
          const tryNext = () => {
            if (idx >= candidates.length) { resolve(false); return; }
            const s = document.createElement('script');
            s.src = candidates[idx++];
            s.async = true;
            s.onload = () => resolve(true);
            s.onerror = tryNext;
            document.head.appendChild(s);
          };
          tryNext();
        });

        this._loadingMidiSurface2D = (async () => {
          if (!globalThis.MidiControllerProfiles) {
            await loadScriptList(['Workshop/MidiControllerProfiles.js', './Workshop/MidiControllerProfiles.js', '/Workshop/MidiControllerProfiles.js']);
          }
          if (typeof globalThis.MidiSurface2D !== 'function') {
            await loadScriptList(['Workshop/MidiSurface2D.js', './Workshop/MidiSurface2D.js', '/Workshop/MidiSurface2D.js']);
          }
          return typeof globalThis.MidiSurface2D === 'function' ? globalThis.MidiSurface2D : null;
        })();

        return this._loadingMidiSurface2D;
      }

  openDj2DSurfaceDialog() {
          return this.setMidiViewMode('2d');
        }

  toggleDj2DSurfaceDialog() {
          return this.toggleMidiViewMode();
        }

  ensureDj2DLauncherButton() {
          return null;
        }
  setDjStandHeight(heightMeters = 0.78) {
        const h = Math.max(0.45, Math.min(1.32, Number(heightMeters) || 0.78));
        this._workshopSettings.djStandHeight = h;
        this._saveSettings();

        const ud = this._djStand?.userData;
        if (ud?.trayGrp && ud?.colUpper) {
          const lowerTopY = ud.lowerTopY || 0.38;
          const upperLen = Math.max(0.06, h - lowerTopY);
          ud.colUpper.scale.set(1, upperLen, 1);
          ud.colUpper.position.y = lowerTopY + upperLen * 0.5;
          ud.trayGrp.position.y = h;
          this._djStand.updateMatrixWorld(true);
        }

        if (this._standHeightUi) {
          this._standHeightUi.slider.value = String(h);
          this._standHeightUi.label.textContent = `${h.toFixed(2)}m`;
        }
        return h;
      }

  async setMidiViewMode(mode = '3d') {
          const next = mode === '2d' ? '2d' : '3d';
          this._midiViewMode = next;
          this._workshopSettings.midiViewMode = next;
          this._saveSettings();

          if (!this._djController) {
            await this.spawnDjController(this._djSocketKey || 'gears_front', this._djTargetId || 'gears');
          }
          if (this._djController) {
            await this._djController.setViewMode(next, { overlayContainer: this.rootElement });
          }
          if (this._djWrapper) {
            this._djWrapper.visible = (next !== '2d');
          }
          this._syncTargetColorsAndIndicators();
          this._syncDjUiState?.();
          return next;
        }

  async toggleMidiViewMode() {
          const cur = this._djController?.viewMode || this._midiViewMode || '3d';
          return await this.setMidiViewMode(cur === '2d' ? '3d' : '2d');
        }

  async setMidiAndMicEnabled(forceState = null) {
          const hasAny = Boolean(this._djController || this._microphone3D);
          const want = forceState === null ? !hasAny : Boolean(forceState);
          if (!want) {
            await this.unmountDjController(false);
            this.unmountMicrophone(false);
          } else {
            await this.spawnDjController(this._djSocketKey || 'gears_front', this._djTargetId || 'gears');
            if (!this._microphone3D) {
              await this.spawnMicrophone(this._djStand ? 'next_to_midi' : 'operator_desk');
            }
          }
          this._syncDjUiState?.();
          return want;
        }

  _getHumanAxisSlots(h) {
          const jName = h?.selectedJoint || 'rightShoulder';
          const jMeta = globalThis.HumanPresets?.JOINT_LIMITS?.[jName];
          const axes = jMeta?.axes || [];
          const slots = {
            red:   { controlId: 'enc1',    faderId: 'faderA',     color: '#ff5f56', axis: null },
            green: { controlId: 'encLoad', faderId: 'faderB',     color: '#3fb950', axis: null },
            blue:  { controlId: 'enc2',    faderId: 'crossfader', color: '#58a6ff', axis: null }
          };
          for (const ax of axes) {
            if (ax.key === 'x' || ax.key === 'flex') slots.red.axis = ax;
            else if (ax.key === 'y' || ax.key === 'twist') slots.green.axis = ax;
            else slots.blue.axis = ax;
          }
          return { jName, jMeta, axes, slots };
        }

  async _ensureControlRouter() {
      if (this._controlRouter) return this._controlRouter;
      if (typeof globalThis.SceneControlRouter === 'undefined') {
        const url = this._resolveCrossAppUrl('Workshop/SceneControlRouter.js');
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = url;
          s.onload = () => resolve();
          s.onerror = () => reject(new Error('Failed to load ' + url));
          document.head.appendChild(s);
        }).catch(() => {});
      }
      if (!this.destroyed && typeof globalThis.SceneControlRouter !== 'undefined' && !this._controlRouter) {
        const router = new globalThis.SceneControlRouter();
        router.registerAdapter(globalThis.SceneControlRouter.createLuxoLampAdapter({
          getWorkshopScene: () => this.workshopScene,
          onFeedback: (msg) => { if (this._feedbackEl) this._feedbackEl.textContent = msg; }
        }));
        router.registerAdapter(globalThis.SceneControlRouter.createChairAdapter({
          getGlbInspector: () => this._glbInspector,
          onEdited: (obj) => this._recordRoomEdit(obj),
          onFeedback: (msg) => { if (this._feedbackEl) this._feedbackEl.textContent = msg; }
        }));
        if (typeof globalThis.SceneControlRouter.createHumanLimbAdapter === 'function') {
          router.registerAdapter(globalThis.SceneControlRouter.createHumanLimbAdapter({
            getHuman: () => this._activeHuman,
            onFeedback: (msg) => { if (this._feedbackEl) this._feedbackEl.textContent = msg; }
          }));
        }
        this._controlRouter = router;
        this._syncTargetColorsAndIndicators();
      }
      return this._controlRouter;
    }
  _findOwningRootGroup(obj) {
          let cur = obj;
          let found = null;
          while (cur && cur !== this.workshopScene?.root && cur !== this.app?.scene) {
            if (
              cur.userData?.isRoomPropRoot ||
              cur.name?.startsWith('GlbProp_') ||
              cur.name?.startsWith('CustomGroup_')
            ) {
              found = cur;
            }
            cur = cur.parent;
          }
          return found;
        }

  _groupTwoObjects(objA, objB) {
          if (!objA || !objB || objA === objB || !this.app?.THREE || !this.workshopScene?.root) return null;
          const THREE = this.app.THREE;

          // Avoid ancestor/descendant cycles
          let p = objB;
          while (p) { if (p === objA) return null; p = p.parent; }
          p = objA;
          while (p) { if (p === objB) return null; p = p.parent; }

          let grp;
          if (objA.userData?.isCustomGroup) {
            grp = objA;
            grp.attach(objB);
          } else if (objB.userData?.isCustomGroup) {
            grp = objB;
            grp.attach(objA);
          } else {
            grp = new THREE.Group();
            const gid = `CustomGroup_${Date.now().toString(36).slice(-4)}`;
            grp.name = gid;
            grp.userData.isRoomPropRoot = true;
            grp.userData.isCustomGroup = true;
            grp.userData.roomPropId = gid;
            this.workshopScene.root.add(grp);
            grp.attach(objA);
            grp.attach(objB);
          }

          const count = grp.children.length;
          const nA = objA.userData?.roomPropLabel || objA.name || 'Item';
          grp.userData.roomPropLabel = `Group (${count}: ${nA}...)`;
          this._ungroupedGroups?.delete(grp);
          this._selectedRoomObj = grp;
          this._updateObjectAxisGizmo();
          if (this._feedbackEl) {
            this._feedbackEl.textContent = `🔗 Grouped ${count} objects into ${grp.userData.roomPropLabel}!`;
          }
          return grp;
        }

  _ungroupCustomOrToggleParts(obj) {
          if (!obj) return null;
          this._ungroupedGroups = this._ungroupedGroups || new Set();

          if (obj.userData?.isCustomGroup && obj.parent) {
            const parent = obj.parent;
            const children = [...obj.children];
            for (const ch of children) {
              parent.attach(ch);
            }
            parent.remove(obj);
            this._ungroupedGroups.delete(obj);
            this._selectedRoomObj = children[0] || null;
            this._updateObjectAxisGizmo();
            if (this._feedbackEl) this._feedbackEl.textContent = `✂️ Dissolved group into ${children.length} separate objects.`;
            return this._selectedRoomObj;
          }

          const owningRoot = this._findOwningRootGroup(obj);
          if (owningRoot && this._ungroupedGroups.has(owningRoot)) {
            this._ungroupedGroups.delete(owningRoot);
            this._selectedRoomObj = owningRoot;
            this._updateObjectAxisGizmo();
            if (this._feedbackEl) this._feedbackEl.textContent = `🔒 Regrouped ${owningRoot.userData?.roomPropLabel || owningRoot.name}`;
            return owningRoot;
          }

          const targetRoot = owningRoot || obj;
          this._ungroupedGroups.add(targetRoot);
          this._updateObjectAxisGizmo();
          if (this._feedbackEl) {
            this._feedbackEl.textContent = `🔓 Ungrouped ${targetRoot.userData?.roomPropLabel || targetRoot.name} — click any individual part to edit it!`;
          }
          return obj;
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
}

globalThis.Workshop = Workshop;
window.Workshop = Workshop;
if (typeof module !== "undefined" && module.exports) module.exports = Workshop;
