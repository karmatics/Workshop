// ============================================================================
// WorkshopRaycaster - Thin Workshop Exhibit Picker & SceneObjectInteractor Glue
// Generic point/object manipulation, TentativeSnap3D, SmartPlane, Grouping,
// Multi-Select, Context Bar & KeyCommands now live in Library/SceneObjectInteractor.
// ============================================================================
class WorkshopRaycaster {
  constructor(workshop) {
    this.w = workshop;
    this._interactor = null;
  }

  _hasAncestor(obj, ancestor) {
    let cur = obj;
    while (cur) {
      if (cur === ancestor) return true;
      cur = cur.parent;
    }
    return false;
  }

  _isWallOrFloor(obj) {
    const g = this.w.workshopScene?.groups;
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
  }

  _setupRaycasting() {
      const w = this.w;
      if (!w.app?.renderer || !w.app?.THREE || typeof SceneObjectInteractor === 'undefined') return;
      const THREE = w.app.THREE;
      const dom = w.app.renderer.domElement;
      w.pointer = new THREE.Vector2();
      w.intersected = null;
      w._lastRayTime = performance.now();
      w._ensureControlRouter?.();

      this._interactor = new SceneObjectInteractor({
        app: w.app, rootElement: w.rootElement, env: w.env,
        storageKey: 'luno_workshop_room_edits_v1',
        getRootGroup: () => w.workshopScene?.root,
        isBackgroundMesh: (obj) => this._isWallOrFloor(obj),
        getWallPropIds: () => ({
          zWall: new Set(['guitar', 'wall_clock', 'nixie_wall_shelf', 'wall_gyro_art', 'wall_chalkboard', 'neon_cat_sign', 'exhaust_fan', 'blueprint_poster']),
          xWall: new Set(['left_gauge_cluster', 'wall_dimmer', 'wire_spools', 'tool_pegboard', 'wall_monitor', 'breaker_box', 'steam_valve_0', 'steam_valve_1', 'steam_valve_2'])
        }),
        getCadPaused: () => Boolean(w._cadToolsLoaded && w._activeCadTool !== 'orbit'),
        setCadToolState: (loaded, tool) => { if (loaded !== null) w._cadToolsLoaded = Boolean(loaded); if (tool) w._activeCadTool = tool; },
        onFeedback: (msg) => { if (w._feedbackEl && msg) w._feedbackEl.textContent = msg; },
        onFlyTo: (obj, opts) => { if (opts?.flyState) { w._camFlyAnim = opts.flyState; return; } w.flyToObject(obj, opts); },
        onBringMidi: (obj) => w.scootMidiControllerToObject(obj),
        onOpenMoveMidi: (obj) => { w._selectedRoomObj = obj; w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front'); },
        onResolveTentative: (hitObj) => {
          let c = hitObj;
          while (c) {
            if (c.userData?.humanInstance?.rootGroup) {
              const hh = c.userData.humanInstance;
              return { target: hh.rootGroup, highlightObj: hh.rootGroup, label: 'Human', onAccept: () => { hh.deselectJoint?.(); w._activeHuman = hh; } };
            }
            c = c.parent;
          }
          return null;
        },
        onObjectTransformChanged: (obj, fullSave) => {
          w._selectedRoomObj = obj;
          const R2D = 180 / Math.PI;
          const gi = w._glbInspector;
          const pid = obj.userData?.glbPropId;
          if (pid && gi?.entries?.has(pid)) {
            const entry = gi.entries.get(pid);
            Object.assign(entry.state, {
              x: obj.position.x, y: obj.position.y, z: obj.position.z,
              rx: obj.rotation.x * R2D, ry: obj.rotation.y * R2D, rz: obj.rotation.z * R2D, scale: obj.scale.x
            });
            if (fullSave) gi._syncUi?.();
          }
          if (obj.userData?.humanInstance) {
            const h = obj.userData.humanInstance;
            h.transformOptions.position = { x: obj.position.x, y: obj.position.y, z: obj.position.z };
            h.transformOptions.orientation = { x: obj.rotation.x * R2D, y: obj.rotation.y * R2D, z: obj.rotation.z * R2D };
            h.transformOptions.scale = obj.scale.x;
            h.gizmo?.refresh?.();
          }
          if (obj === w.workshopScene?._gearsPlinthGroup && w._gearsExhibit?.mountGroup) w._syncGearsTableFit?.();
          if (obj === w.workshopScene?._holoFireplaceGroup && !w._syncingFireplaceCutout && typeof w.workshopScene.setFireplaceCutout === 'function') {
            w._syncingFireplaceCutout = true;
            try {
              const cur = w.workshopScene.getFireplaceCutout();
              let nextWall = cur.wall || 'front';
              if (obj.position.z > 2.0 && Math.abs(obj.position.x) < 3.45) nextWall = 'front';
              else if (obj.position.x > 2.75) nextWall = 'right';
              else if (obj.position.x < -2.75) nextWall = 'left';
              const nextW = Math.max(0.55, Math.min(2.20, obj.scale.x * 1.06));
              const nextH = Math.max(0.65, Math.min(1.85, obj.scale.y * 0.98));
              const nextCenter = nextWall === 'front' ? obj.position.x : obj.position.z;
              const curCenter = nextWall === 'front' ? cur.xCenter : cur.zCenter;
              const moved = Math.abs(nextCenter - curCenter) > 0.02 || Math.abs(nextW - cur.width) > 0.02 || Math.abs(nextH - cur.height) > 0.02 || nextWall !== cur.wall;
              if (moved || fullSave) {
                const patch = { wall: nextWall, width: nextW, height: nextH };
                if (nextWall === 'front') patch.xCenter = obj.position.x;
                else patch.zCenter = obj.position.z;
                w.workshopScene.setFireplaceCutout(patch);
              }
            } finally {
              w._syncingFireplaceCutout = false;
            }
          }
        },
        onRestoreDefaultsExtra: () => {
          let n = 0;
          if (w.workshopScene?._luxoRig) {
            const rig = w.workshopScene._luxoRig;
            rig.group.position.set(-1.60, 0.895, -2.06); rig.group.rotation.set(0, 1.15, 0); rig.group.scale.set(1, 1, 1);
            rig.group.updateMatrixWorld(true); w.workshopScene.poseLuxoLamp(rig.defaults); n++;
          }
          if (w._djWrapper && w.workshopScene?.getMountSockets) {
            const sock = w.workshopScene.getMountSockets()[w._djSocketKey || 'gears_front'];
            if (sock) { w._djWrapper.position.set(...sock.pos); w._djWrapper.rotation.set(0, sock.rotY || 0, 0); w._djWrapper.scale.set(1, 1, 1); w._djWrapper.updateMatrixWorld(true); n++; }
          }
          if (w._humans?.floor) { w._humans.floor.setTransform({ position: { x: 0.25, y: 0.0, z: 0.25 }, orientation: { x: 0, y: -15, z: 0 }, scale: 1.0 }); w._humans.floor.setPosePreset?.('contrapposto'); n++; }
          if (w._humans?.mini) { w._humans.mini.setTransform({ position: { x: 0.08, y: 0.76, z: -1.78 }, orientation: { x: 0, y: -10, z: 0 }, scale: 0.28 / 1.72 }); w._humans.mini.setPosePreset?.('contrapposto'); n++; }
          if (w._gearsExhibit?.isMounted) w._syncGearsTableFit?.();
          return n;
        },
        onSelectHit: (frontHit, e, interactor) => this._handleExhibitHit(frontHit, e, interactor),
        onRegisterKeyCommands: (scope, interactor, isReady) => this._registerWorkshopKeyCommands(scope, interactor, isReady)
      });

      this._interactor.attach();
      const cleanupDj = this._bindDjPointerEvents(dom);
      w.cleanupFns.push(() => { this._interactor?.dispose(); this._interactor = null; cleanupDj(); });

      const originalOnUpdate = w.app.onUpdateCallback;
      w.app.onUpdateCallback = () => {
        if (originalOnUpdate) originalOnUpdate();
        this._updateRaycasting();
      };
    }
  _updateRaycasting() {
    const w = this.w;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - (w._lastRayTime || now)) * 0.001));
    w._lastRayTime = now;

    this._interactor?.update(dt);
    if (w._camFlyAnim && typeof CameraViewTools !== 'undefined') {
      if (!CameraViewTools.stepCameraFly(w.app.THREE, w.app.camera, w.app.controls, w._camFlyAnim, dt)) {
        w._camFlyAnim = null;
      }
    }
  }

  _initWorkshopKeyScope() { return this._interactor?.keyScope || null; }
  _isAncestryVisible(obj) { return CameraViewTools?.isAncestryVisible?.(obj) ?? true; }
  _highlightPickedObject(obj) { return this._interactor?.highlightPickedObject(obj); }
  _showPivotMarker(pt) { return this._interactor?.showPivotMarker(pt); }
  armSetDepth(f = null) { return this._interactor?.armSetDepth(f); }
  _pickPivotFromClientXY(x, y) { return this._interactor?.pickPivotFromClientXY(x, y); }
  armFlyInspect(f = null) { return this._interactor?.armFlyInspect(f); }
  _showContextBar(spec = {}) { return this._interactor?.showContextBar(spec); }
  _hideContextBar() { return this._interactor?.hideContextBar(); }
  _resolveRoomObjectTarget(obj) { return this._interactor?.resolveTarget(obj) || obj; }
  _recordRoomEdit(obj, extra = {}) { return this._interactor?.recordEdit(obj, extra); }
  _applySavedRoomEdits() { return this._interactor?.applySavedEdits(); }
  _activateAccuDrawObjectTool(t = 'moveObj') { return this._interactor?.activateAccuDrawObjectTool(t); }
  _updateObjectAxisGizmo() { this._interactor?.activeManipulator?.update(0.016); }
  restoreAllRoomRotations() { return this._interactor?.restoreAllRotations() || 0; }
  restoreAllRoomTransforms() { return this._interactor?.restoreAllTransforms() || 0; }
  snapshotDefaultRoomTransforms(force = false) { return this._interactor?.snapshotDefaultTransforms(force) || 0; }
  _showToast(msg, opts = {}) { return this._interactor?.showToast(msg, opts); }

  _selectLampHit(hitObj, opts = {}) {
      const w = this.w;
      const THREE = w.app.THREE;
      const rig = w.workshopScene?._luxoRig;
      if (!rig?.group) return;

      this._interactor.selectedObject = rig.group;
      w._selectedRoomObj = rig.group;
      const isHeadOrArm = hitObj?.userData?.luxoPart && hitObj.userData.luxoPart !== 'base';
      const modeChoice = opts.lampMode || (isHeadOrArm ? 'ik' : 'base');
      this._interactor.detachManipulator();
      w.workshopScene._lampControlMode = modeChoice;

      w.workshopScene.selectWorkshopManipulator('lamp', {
        hitPoint: opts.hitPoint || null,
        frameMode: this._interactor.preferredFrameMode,
        env: w.env,
        onFrameModeChanged: (fm) => {
          this._interactor.preferredFrameMode = fm;
          this._interactor.updateMultiSelectionBoxes();
        },
        onStepHierarchy: (dir, curObj) => dir === 'up' ? this._interactor.stepSelectionParent(curObj) : this._interactor.stepSelectionChild(curObj),
        onMaterialAction: (curObj) => globalThis.MaterialStudio3D?.openDialog({ THREE, scene: w.app.scene, camera: w.app.camera, renderer: w.app.renderer, env: w.env }, curObj)
      });
      w.autoSummonMidiForTarget('lamp', 'operator_desk');
      this._interactor.showContextBar({
        title: `💡 Red Luxo Lamp (${modeChoice === 'ik' ? 'IK Aim' : 'Whole Lamp'})`,
        onZoom: () => w.flyToObject(rig.group, { cameraHint: { dir: [0.65, 0.45, 0.72], distance: 0.90 } }),
        onCenter: () => this._interactor.showPivotMarker(new THREE.Box3().setFromObject(rig.group).getCenter(new THREE.Vector3())),
        midiLabel: '🎛️ MIDI Lamp',
        onMidi: () => w.autoSummonMidiForTarget('lamp', 'operator_desk'),
        extras: [
          { label: w.workshopScene._lampControlMode === 'ik' ? '🔧 Whole Lamp' : '🦾 IK Aim', onClick: () => this._selectLampHit(hitObj, { lampMode: w.workshopScene._lampControlMode === 'ik' ? 'base' : 'ik', hitPoint: opts.hitPoint || null }) },
          { label: w.workshopScene?._deskLampOn !== false ? '💡 Off' : '💡 On', onClick: () => { w.workshopScene?.setDeskLampOn?.(!(w.workshopScene._deskLampOn !== false)); this._selectLampHit(hitObj, { lampMode: w.workshopScene._lampControlMode, hitPoint: opts.hitPoint || null }); } },
          { label: '↺ Reset', onClick: () => { w.workshopScene.poseLuxoLamp(rig.defaults); w._syncTargetColorsAndIndicators(); } }
        ]
      });
    }

  _registerWorkshopKeyCommands(scope, interactor, isReady) {
      const w = this.w;
      const wsReady = () => Boolean(isReady() && !w.destroyed && !globalThis.WorkshopDocs?._instance?.isOpen);

      scope.addKeyCommand('&inside wide', '', 'wide Workshop view', (type) => {
        if (type === 'command') { w._applyCameraPreset?.('inside-wide'); return 'Inside Wide'; }
        if (type === 'queryactive') return wsReady();
      });
      scope.addKeyCommand('&view', '&oscillate', 'VO: Toggle 3D camera wobble', (type) => {
        if (type === 'command') {
          const st = w._workshopSettings;
          st.oscillationEnabled = !st.oscillationEnabled;
          w._saveSettings();
          const chk = document.getElementById('wsOscToggle');
          if (chk) chk.checked = st.oscillationEnabled;
          return st.oscillationEnabled ? 'Wobble ON' : 'Wobble OFF';
        }
        if (type === 'queryactive') return wsReady();
        if (type === 'querystate') return Boolean(w._workshopSettings?.oscillationEnabled);
      });
      scope.addKeyCommand('&view', '&wide room', 'VW: Reset wide room camera', (type) => {
        if (type === 'command') { w._applyCameraPreset?.('inside-wide'); return 'Inside Wide'; }
        if (type === 'queryactive') return wsReady();
      });
      scope.addKeyCommand('&view', '&frame mode', 'VF: Cycle shaded/wireframe mode', (type) => {
        if (type === 'command') {
          const modes = ['shaded-edges', 'clay-edges', 'wireframe-dark', 'wireframe-white', 'shaded'];
          const next = modes[(modes.indexOf(w._workshopSettings.renderMode || 'shaded-edges') + 1) % modes.length];
          w._workshopSettings.renderMode = next;
          w._saveSettings();
          w.workshopScene?.setRenderMode(next);
          w._embeddedMachine?.setWorkshopRenderMode(next);
          w._gearsExhibit?.setRenderMode(next);
          return 'Render: ' + next;
        }
        if (type === 'queryactive') return wsReady();
      });

      const addEx = (sub, desc, fn, stFn) => scope.addKeyCommand('&exhibits', sub, desc, (t) => t === 'command' ? fn() : (t === 'queryactive' ? wsReady() : (t === 'querystate' ? stFn?.() : undefined)));
      addEx('&gears', 'EG: Toggle Hypoid Gears', () => { const n = !(w._gearsExhibit?.isMounted); w.toggleGearsExhibit(n); w._workshopSettings.gearsEnabled = n; w._saveSettings(); return n ? 'Gears ON' : 'Gears OFF'; }, () => Boolean(w._gearsExhibit?.isMounted));
      addEx('&machine', 'EM: Toggle Pleasure & Pain Rig', () => { const n = !w._embeddedMachine; w._workshopSettings.machineEnabled = n; w._saveSettings(); if (n) w._mountNeuralMachine(w._feedbackEl); else w._unmountNeuralMachine(); return n ? 'P&P Rig ON' : 'P&P Rig OFF'; }, () => Boolean(w._embeddedMachine));
      addEx('&human', 'EH: Toggle Human Figure', () => { const n = !w._humans?.floor; w.spawnHuman('floor', n); return n ? 'Human ON' : 'Human OFF'; }, () => Boolean(w._humans?.floor));
      addEx('&tree', 'ET: Toggle Holo Christmas Tree', () => { const n = !(w.workshopScene?.holoTree); w._workshopSettings.christmasTreeEnabled = n; w._saveSettings(); w.workshopScene?.setChristmasTreeEnabled?.(n); return n ? 'Holo Tree ON' : 'Holo Tree OFF'; }, () => Boolean(w.workshopScene?.holoTree));
      addEx('&fireplace', 'EF: Toggle Holo Fireplace', () => { const n = !(w.workshopScene?.holoFireplace); w._workshopSettings.fireplaceEnabled = n; w._saveSettings(); w.workshopScene?.setFireplaceEnabled?.(n); return n ? 'Fireplace ON' : 'Fireplace OFF'; }, () => Boolean(w.workshopScene?.holoFireplace));
      addEx('&coffee', 'EC: Toggle Steampunk Coffee Maker', () => { const n = !(w.workshopScene?.espressoMachine); w._workshopSettings.coffeeMakerEnabled = n; w._saveSettings(); w.workshopScene?.setCoffeeMakerEnabled?.(n); return n ? 'Coffee Maker ON' : 'Coffee Maker OFF'; }, () => Boolean(w.workshopScene?.espressoMachine));
      addEx('&joystick / midi', 'EJ: Toggle MIX-101 MIDI + Mic', () => { w.setMidiAndMicEnabled(); return 'Toggled MIDI + Mic'; }, () => Boolean(w._djController));
    }

  _bindDjPointerEvents(dom) {
      const w = this.w;
      let draggingDj = false;
      const onDjDown = (e) => {
        if (e.button !== 0 || (e.buttons & 3) === 3 || this._interactor.pendingTentative) return;
        if (!w._djController || w._djController.viewMode === '2d') return;
        const hit = this._interactor.pickFrontmostHit(e.clientX, e.clientY);
        if (hit && hit.object.userData?.controlId && w._djController.interactiveMeshes?.includes(hit.object)) {
          if (w._djController.handlePointerDown(hit, e.clientX, e.clientY, { camera: w.app.camera, scene: w.app.scene, domElement: dom })) {
            draggingDj = true;
            if (w.app.controls) w.app.controls.enabled = false;
          }
        }
      };
      const onDjMove = (e) => {
        if (draggingDj && w._djController) {
          if (e.buttons !== undefined && (e.buttons & 1) === 0) {
            draggingDj = false;
            w._djController.handlePointerUp();
            if (w.app.controls) w.app.controls.enabled = true;
            return;
          }
          w._djController.handlePointerMove(e.clientX, e.clientY, { camera: w.app.camera, domElement: dom });
        }
      };
      const onDjUp = () => {
        if (draggingDj) {
          draggingDj = false;
          w._djController?.handlePointerUp();
          if (w.app.controls) w.app.controls.enabled = true;
        }
      };
      const onControlsStart = () => { w._camFlyAnim = null; };
      w.app.controls?.addEventListener('start', onControlsStart);
      dom.addEventListener('pointerdown', onDjDown);
      window.addEventListener('pointermove', onDjMove);
      window.addEventListener('pointerup', onDjUp);
      return () => {
        w.app?.controls?.removeEventListener('start', onControlsStart);
        dom.removeEventListener('pointerdown', onDjDown);
        window.removeEventListener('pointermove', onDjMove);
        window.removeEventListener('pointerup', onDjUp);
      };
    }

  _handleExhibitHit(frontHit, e, interactor) {
      const w = this.w;
      const hitObj = frontHit.object;
      const hitPt = frontHit.point ? frontHit.point.clone() : null;
      const findAnc = (pred) => { let c = hitObj; while (c) { if (pred(c)) return c; c = c.parent; } return null; };

      if (w.workshopScene?._luxoRig?.group && this._hasAncestor(hitObj, w.workshopScene._luxoRig.group)) {
        this._selectLampHit(hitObj, { hitPoint: hitPt });
        return true;
      }

      if (w._embeddedMachine?.machineRoot && this._hasAncestor(hitObj, w._embeddedMachine.machineRoot)) {
        w._selectedRoomObj = w._embeddedMachine.machineRoot;
        interactor.selectedObject = w._selectedRoomObj;
        interactor.attachManipulator(w._selectedRoomObj, { hitPoint: hitPt });
        w.autoSummonMidiForTarget('machine', 'console_stand');
        interactor.showContextBar({
          title: '🧠 Pleasure & Pain Rig',
          onZoom: () => w.focusOnMachine(true),
          onCenter: () => interactor.pickPivotFromClientXY(e.clientX, e.clientY),
          midiLabel: '🎛️ MIDI Rig',
          onMidi: () => w.autoSummonMidiForTarget('machine', 'console_stand'),
          extras: [
            { label: '⚡ Fire', onClick: () => w._embeddedMachine?.triggerHighlightSequence?.() },
            { label: '👍', onClick: () => w._embeddedMachine?.rewardPunish?.(true) },
            { label: '👎', onClick: () => w._embeddedMachine?.rewardPunish?.(false) },
            { label: '🧬 Trainer', onClick: () => w.openPleasureAndPainTrainer() }
          ]
        });
        return true;
      }

      if (w._gearsExhibit?.isMounted && w._gearsExhibit.mountGroup && !w._embeddedMachine && this._hasAncestor(hitObj, w._gearsExhibit.mountGroup)) {
        const target = w.workshopScene?._gearsPlinthGroup || w._gearsExhibit.mountGroup;
        w._selectedRoomObj = target;
        interactor.selectedObject = target;
        interactor.attachManipulator(target, { hitPoint: hitPt });
        w.autoSummonMidiForTarget('gears', 'gears_front');
        if (hitObj.userData?.gearAction === 'toggleMotor') w._gearsExhibit.setMotorEnabled(!w._gearsExhibit.motorEnabled);
        interactor.showContextBar({
          title: '⚙ Hypoid Gears', zoomLabel: '🔍 Zoom to Teeth',
          onZoom: () => w._gearsExhibit.zoomToMeshingTeeth(),
          onCenter: () => interactor.pickPivotFromClientXY(e.clientX, e.clientY),
          midiLabel: '🎛️ MIDI Gears', onMidi: () => w.autoSummonMidiForTarget('gears', 'gears_front'),
          extras: [{ label: '⚙ Tune', onClick: () => w._gearsExhibit.openSettingsDialog() }, { label: '📋 Deck', onClick: () => w._applyCameraPreset?.('gears-table') }]
        });
        return true;
      }

      const hitHuman = findAnc((c) => c.userData?.humanInstance)?.userData?.humanInstance;
      if (hitHuman) {
        interactor.detachManipulator();
        w._activeHuman = hitHuman;
        w._selectedRoomObj = hitHuman.rootGroup;
        interactor.selectedObject = hitHuman.rootGroup;
        let jName = typeof hitObj.userData?.pickJointFn === 'function' ? hitObj.userData.pickJointFn(frontHit) : hitObj.userData?.jointName;
        if (!jName || !hitHuman.joints?.[jName]) jName = hitHuman.selectedJoint || 'rightShoulder';
        hitHuman.selectJoint(jName);
        const sock = hitHuman._variantKey === 'mini' ? 'operator_desk' : 'gears_front';
        w.autoSummonMidiForTarget('human', sock);
        w._updateHumanJointGizmo();
        interactor.showContextBar({
          title: `🧍 Human [${jName}]`, zoomLabel: '🔍 Zoom In',
          onZoom: () => w.flyToObject(hitHuman.rootGroup || hitObj, { cameraHint: hitHuman.rootGroup?.userData?.cameraHint }),
          onCenter: () => interactor.pickPivotFromClientXY(e.clientX, e.clientY),
          midiLabel: '🎛️ MIDI Limb', onMidi: () => w.autoSummonMidiForTarget('human', sock),
          extras: [
            { label: '✥ Move/Rotate Body', onClick: () => { hitHuman.deselectJoint?.(); interactor.attachManipulator(hitHuman.rootGroup, { groundY: 0, hitPoint: hitPt }); } },
            { label: '🤖 Swap Body', onClick: () => w.setHumanFigure() },
            { label: '💃 Dance', onClick: () => w.toggleHumanDance() },
            { label: '⚙ Human Studio', onClick: () => w.openHumanEditor() }
          ]
        });
        return true;
      }

      if (hitObj.userData?.microphoneInstance) {
        const mic = hitObj.userData.microphoneInstance;
        w._selectedRoomObj = mic.group;
        interactor.selectedObject = mic.group;
        interactor.highlightPickedObject(hitObj);
        interactor.attachManipulator(mic.group, { hitPoint: hitPt });
        w._ensureGlbInspector().then((gi) => { if (gi) gi.activeId = 'microphone'; });
        w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front');
        interactor.showContextBar({
          title: '🎙️ Shure Microphone',
          onZoom: () => w.flyToObject(mic.group, { cameraHint: { dir: [0.35, 0.28, 0.90], distance: 0.50, targetOffset: [0, 0.14, 0] } }),
          onCenter: () => interactor.pickPivotFromClientXY(e.clientX, e.clientY),
          midiLabel: '🎛️ Move 3D', onMidi: () => w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front'),
          extras: [{ label: '💬 Dictate', onClick: () => { mic.openDialog(w.env); mic.toggleListening(); } }]
        });
        return true;
      }

      if (w._djWrapper && this._hasAncestor(hitObj, w._djWrapper)) {
        w._selectedRoomObj = w._djWrapper;
        interactor.selectedObject = w._djWrapper;
        interactor.highlightPickedObject(hitObj);
        interactor.attachManipulator(w._djWrapper, { hitPoint: hitPt });
        w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front');
        interactor.showContextBar({
          title: '🎛️ MIX-101 Stand', onBringMidi: false,
          onZoom: () => w.flyToObject(w._djWrapper, { cameraHint: { dir: [-0.25, 0.85, 0.85], distance: 0.72 } }),
          onCenter: () => interactor.pickPivotFromClientXY(e.clientX, e.clientY),
          midiLabel: '🎛️ Move & Extend', onMidi: () => w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front'),
          extras: [{ label: '⚙ Setup / Targets', onClick: () => w._openDjInspectorDialog() }]
        });
        return true;
      }

      const tc = findAnc((c) => c.userData?.teacupInstance)?.userData?.teacupInstance;
      if (tc) {
        const cupObj = tc.getObject3D?.() || hitObj;
        w._selectedRoomObj = cupObj;
        interactor.selectedObject = cupObj;
        interactor.attachManipulator(cupObj, { hitPoint: hitPt });
        const cups = w.workshopScene?.teacups || [];
        const cupIdx = Math.max(0, cups.indexOf(tc));
        const cupSock = tc.id === 'desk_right_mug' ? 'desk_right_wing' : 'operator_desk';
        w.autoSummonMidiForTarget('teacup', cupSock, { cupIndex: cupIdx });
        interactor.showContextBar({
          title: `☕ ${tc.title}`,
          onZoom: () => w.flyToObject(hitObj, { cameraHint: { dir: [0.55, 0.52, 0.75], distance: 0.42, targetOffset: [0, 0.04, 0] } }),
          onCenter: () => interactor.pickPivotFromClientXY(e.clientX, e.clientY),
          midiLabel: '🎛️ MIDI Cup', onMidi: () => w.autoSummonMidiForTarget('teacup', cupSock, { cupIndex: cupIdx }),
          extras: [{ label: '☕ Cup Controls', onClick: () => tc.openControlsDialog(w.env) }]
        });
        return true;
      }

      if (hitObj.userData?.workshopAction) {
        const act = hitObj.userData.workshopAction;
        const resolvedProp = interactor.resolveTarget(hitObj);
        w._selectedRoomObj = resolvedProp;
        interactor.selectedObject = resolvedProp;
        if (resolvedProp) interactor.attachManipulator(resolvedProp, { hitPoint: hitPt });
        if (act === 'teslaCoil') { w.workshopScene.triggerTeslaBurst?.(4.5); interactor.showToast('⚡ Tesla Coil Discharge!', { tone: 'info' }); }
        else if (act === 'dimmerSwitch') {
          const steps = [0.20, 0.45, 0.85, 1.30];
          const cur = Number(w._workshopSettings.lightLevel ?? 0.45);
          const next = steps.find((s) => s > cur + 0.05) ?? steps[0];
          w._workshopSettings.lightLevel = next;
          w._saveSettings();
          w.setWorkshopLightLevel(next);
          if (w.workshopScene._dimmerKnobMesh) w.workshopScene._dimmerKnobMesh.rotation.x = next * 1.8;
          interactor.showToast(`💡 Room Lights: ${Math.round(next * 100)}%`, { tone: 'info' });
        }
        w.autoSummonMidiForTarget('lights', 'gears_front');
        interactor.showContextBar({
          title: `✨ ${resolvedProp?.userData?.roomPropLabel || act}`,
          onZoom: () => w.flyToObject(resolvedProp || hitObj),
          onCenter: () => interactor.pickPivotFromClientXY(e.clientX, e.clientY),
          midiLabel: '🎛️ Move 3D', onMidi: () => w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front'),
          extras: [{ label: '💡 Lights/FX', onClick: () => w.autoSummonMidiForTarget('lights', 'gears_front') }]
        });
        return true;
      }
      return false;
    }
}

globalThis.WorkshopRaycaster = WorkshopRaycaster;
if (typeof window !== 'undefined') window.WorkshopRaycaster = WorkshopRaycaster;
if (typeof module !== 'undefined' && module.exports) module.exports = WorkshopRaycaster;