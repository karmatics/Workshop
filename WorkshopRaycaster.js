// ============================================================================
// WorkshopRaycaster - Picking, Context Bar, Multi-Select, Grouping & AccuDraw
// ============================================================================
class WorkshopRaycaster {
  constructor(workshop) {
    this.w = workshop;
  }

  _setupRaycasting() {
        const w = this.w;
        if (!w.app?.renderer || !w.app?.THREE) return;

        const THREE = w.app.THREE;
        const dom = w.app.renderer.domElement;
        w.pointer = new THREE.Vector2();
        w.intersected = null;
        w._lastRayTime = performance.now();
        w._pendingTentative = null;

        w._ensureControlRouter?.();

        if (typeof globalThis.ViewDepth3D !== 'undefined' && w.app.camera && w.app.controls) {
          const cleanupZoom = globalThis.ViewDepth3D.attachCursorZoom(dom, {
            THREE,
            camera: w.app.camera,
            controls: w.app.controls,
            domElement: dom,
            canZoom: () => !(w._cadToolsLoaded && w._activeCadTool !== 'orbit')
          });
          w.cleanupFns.push(cleanupZoom);
        }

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
          if (rect.width <= 0 || rect.height <= 0 || !w.app?.camera) return null;
          const ndc = new THREE.Vector2(
            ((clientX - rect.left) / rect.width) * 2 - 1,
            -((clientY - rect.top) / rect.height) * 2 + 1
          );
          const rc = new THREE.Raycaster();
          rc.setFromCamera(ndc, w.app.camera);

          const hits = rc.intersectObjects(w.app.scene.children, true);
          for (const h of hits) {
            const o = h.object;
            if (!o || !o.isMesh || !this._isAncestryVisible(o)) continue;
            if (
              o.userData?.isPivotMarker ||
              o.userData?.isGlass ||
              o.userData?.isDjActivityRing ||
              o.userData?.isInspectorHelper ||
              o.userData?.isInspectorOverlay ||
              o.userData?.isSupportSurfaceHighlight ||
              o.userData?.isTentativeReticle ||
              o.userData?.isCompassPart ||
              o.userData?.isAccuDrawManipulator
            ) continue;

            let inGizmo = false;
            let p = o;
            while (p) {
              if (
                p.name === 'HumanRotationGizmo' ||
                p.name === 'WorkshopHumanJointGizmo' ||
                p.name === 'WorkshopObjectAxisGizmo' ||
                p.name === 'WorkshopTargetIndicators' ||
                p.name === 'WorkshopMultiSelectHelpers' ||
                p.name === 'AccuDrawManipulatorRoot' ||
                p.name === 'TentativeSnapReticle3D'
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
          const g = w.workshopScene?.groups;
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

        let pendingAcceptDown = null;
        let pendingResetDown = null;
        let cadRmbDown = null;
        let suppressTentContextUntil = 0;

        if (typeof globalThis.TentativeSnap3D !== 'undefined') {
          w._tentativeSnap = new globalThis.TentativeSnap3D(THREE, w.app.scene, {
            camera: w.app.camera,
            domElement: dom
          });
          const cleanupChord = globalThis.TentativeSnap3D.attachChordHandler(dom, {
            camera: w.app.camera,
            controls: w.app.controls,
            isManipDragging: () => Boolean(
              w._activeManipulator?.isDragging?.() ||
              w.workshopScene?._workshopManipulator?.isDragging?.()
            ),
            hasManipMoved: () => Boolean(
              w._activeManipulator?.hasMoved?.() ||
              w.workshopScene?._workshopManipulator?.hasMoved?.()
            ),
            cancelManipMicroDrag: () => {
              w._activeManipulator?.cancelMicroDrag?.();
              w.workshopScene?._workshopManipulator?.cancelMicroDrag?.();
            },
            onDragChord: (ev) => {
              pendingAcceptDown = null;
              pendingResetDown = null;
              const curManip = w._activeManipulator || w.workshopScene?._workshopManipulator;
              if (curManip?.handleDragChord) {
                return curManip.handleDragChord(ev);
              }
              return false;
            },
            onChord: (ev) => {
              pendingAcceptDown = null;
              pendingResetDown = null;
              cadRmbDown = null;

              if (w._cadToolsLoaded && w._activeCadTool === 'moveObj' && w._accuDrawMoveCmd?.isMidAction?.()) {
                const destSnap = w._tentativeSnap.snapAtClientXY(ev.clientX, ev.clientY, {
                  excludeObject: w._selectedRoomObj || null
                });
                if (!destSnap) {
                  w._tentativeSnap.hideReticle();
                  this._showToast('⌖ Tentative failed: no destination geometry under cursor', { tone: 'warn' });
                  return false;
                }
                w._accuDrawMoveCmd.lockTentativeTarget(destSnap.point, ev.clientX, ev.clientY);
                w._tentativeSnap.showReticle(destSnap.point, destSnap.type, { variant: 'target', fadeHoldSec: 0, fadeDurSec: 0 });
                this._showToast(`⌖ TARGET [${destSnap.type.toUpperCase()}] Locked  •  LMB: Place  •  RMB: Reset`, {
                  tone: 'tentative',
                  sticky: true
                });
                return true;
              }

              if (w._cadToolsLoaded && w._activeCadTool !== 'orbit') return false;

              const curManip = w._activeManipulator || w.workshopScene?._workshopManipulator;
              if (curManip?.isPlacing?.() && typeof curManip.handleTentativeChord === 'function') {
                return curManip.handleTentativeChord(ev);
              }

              this._ensureAccuDrawObjectTools().catch(() => {});

              const snap = w._tentativeSnap.snapAtClientXY(ev.clientX, ev.clientY);
              if (!snap) {
                w._pendingTentative = null;
                w._tentativeSnap.hideReticle();
                this._showToast('⌖ Tentative failed: nothing under cursor to snap to', { tone: 'warn' });
                return false;
              }

              const hitObj = snap.mesh;
              if (isWallOrFloor(hitObj)) {
                w._pendingTentative = { snap, isArch: true, hitObj };
                w._tentativeSnap.showReticle(snap.point, snap.type, { variant: 'anchor', fadeHoldSec: 0, fadeDurSec: 0 });
                if (typeof globalThis.ViewDepth3D !== 'undefined') {
                  globalThis.ViewDepth3D.setViewDepth(snap.point, { camera: w.app.camera, controls: w.app.controls });
                }
                this._showToast(`⌖ [${snap.type.toUpperCase()}] Architecture  •  LMB: Confirm View Depth  •  RMB: Reset`, {
                  tone: 'tentative',
                  sticky: true
                });
                return true;
              }

              const hitHuman = findHumanAncestor(hitObj);
              if (hitHuman?.rootGroup) {
                w._pendingTentative = { snap, target: hitHuman.rootGroup, human: hitHuman, isHuman: true, hitObj };
                this._highlightPickedObject(hitHuman.rootGroup);
                w._tentativeSnap.showReticle(snap.point, snap.type, { variant: 'anchor', fadeHoldSec: 0, fadeDurSec: 0 });
                this._showToast(`⌖ [${snap.type.toUpperCase()}] Human  •  LMB: Accept & Start AccuDraw  •  RMB: Reset`, {
                  tone: 'tentative',
                  sticky: true
                });
                return true;
              }

              const resolved = this._resolveRoomObjectTarget(hitObj);
              if (!resolved) {
                w._pendingTentative = null;
                w._tentativeSnap.hideReticle();
                return false;
              }

              w._pendingTentative = { snap, target: resolved, isHuman: false, hitObj };
              this._highlightPickedObject(hitObj);
              w._tentativeSnap.showReticle(snap.point, snap.type, { variant: 'anchor', fadeHoldSec: 0, fadeDurSec: 0 });
              const lbl = resolved.userData?.roomPropLabel || resolved.name || 'Object';
              this._showToast(`⌖ [${snap.type.toUpperCase()}] ${lbl}  •  LMB: Accept & Start AccuDraw  •  RMB: Reset`, {
                tone: 'tentative',
                sticky: true
              });
              return true;
            }
          });

          const onPendingDown = (e) => {
            if (e.target?.closest?.('#accudraw-manip-hud, .uw-dialog, button, input, select, textarea')) return;
            if ((e.buttons & 3) === 3) return;

            if (w._cadToolsLoaded && w._activeCadTool === 'moveObj' && e.button === 2) {
              cadRmbDown = { x: e.clientX, y: e.clientY };
              return;
            }

            if (!w._pendingTentative) return;
            if (e.button === 0) {
              pendingAcceptDown = { x: e.clientX, y: e.clientY };
              e.stopImmediatePropagation();
              e.preventDefault();
            } else if (e.button === 2) {
              pendingResetDown = { x: e.clientX, y: e.clientY };
              e.stopImmediatePropagation();
              e.preventDefault();
            }
          };

          const onPendingUp = (e) => {
            if (e.button === 2 && cadRmbDown) {
              const d = Math.hypot(e.clientX - cadRmbDown.x, e.clientY - cadRmbDown.y);
              cadRmbDown = null;
              if (d <= 6 && w._cadToolsLoaded && w._activeCadTool === 'moveObj') {
                suppressTentContextUntil = performance.now() + 550;
                w._suppressNextRayClickUntil = performance.now() + 280;
                w._accuDrawMoveCmd?.reset?.();
                this._activateAccuDrawObjectTool('orbit');
                e.stopImmediatePropagation();
                e.preventDefault();
                this._showToast('↺ Reset: Cancelled AccuDraw move', { tone: 'warn', durationMs: 1800 });
                return;
              }
            }

            if (e.button === 0 && pendingAcceptDown) {
              const down = pendingAcceptDown;
              pendingAcceptDown = null;
              if (!w._pendingTentative) return;
              const pt = w._pendingTentative;
              w._pendingTentative = null;
              w._tentativeSnap?.hideReticle();
              w._suppressNextRayClickUntil = performance.now() + 280;
              e.stopImmediatePropagation();
              e.preventDefault();

              if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 16) return;

              if (pt.isArch) {
                if (typeof globalThis.ViewDepth3D !== 'undefined') {
                  globalThis.ViewDepth3D.setViewDepth(pt.snap.point, { camera: w.app.camera, controls: w.app.controls });
                }
                this._showToast(`⌖ View Depth set (${pt.snap.point.x.toFixed(2)}, ${pt.snap.point.y.toFixed(2)}, ${pt.snap.point.z.toFixed(2)})`, { tone: 'success' });
                return;
              }

              if (pt.isHuman && pt.human) {
                pt.human.deselectJoint?.();
                w._activeHuman = pt.human;
              }

              this._startAccuDrawMoveFromPoint(pt.target, pt.snap.point);
              return;
            }

            if (e.button === 2 && pendingResetDown) {
              pendingResetDown = null;
              suppressTentContextUntil = performance.now() + 550;
              w._pendingTentative = null;
              w._tentativeSnap?.hideReticle();
              e.stopImmediatePropagation();
              e.preventDefault();
              this._showToast('↺ Reset: Tentative point cleared', { tone: 'warn', durationMs: 1600 });
            }
          };

          const onPendingCtx = (e) => {
            if (performance.now() < suppressTentContextUntil) {
              e.preventDefault();
              e.stopPropagation();
            }
          };

          dom.addEventListener('pointerdown', onPendingDown, true);
          dom.addEventListener('contextmenu', onPendingCtx, true);
          window.addEventListener('pointerup', onPendingUp, true);

          w.cleanupFns.push(() => {
            dom.removeEventListener('pointerdown', onPendingDown, true);
            dom.removeEventListener('contextmenu', onPendingCtx, true);
            window.removeEventListener('pointerup', onPendingUp, true);
            cleanupChord();
            w._tentativeSnap?.dispose?.();
            w._tentativeSnap = null;
            w._pendingTentative = null;
          });
        }

        const onControlsStart = () => {
          w._camFlyAnim = null;
        };
        if (w.app.controls) {
          w.app.controls.addEventListener('start', onControlsStart);
        }

        let downPos = null;
        let draggingDj = false;

        const selectLamp = (hitObj, opts = {}) => {
          const rig = w.workshopScene?._luxoRig;
          if (!rig?.group) return;
          w._selectedRoomObj = rig.group;
          const isHeadOrArm = hitObj?.userData?.luxoPart && hitObj.userData.luxoPart !== 'base';
          const modeChoice = opts.lampMode || (isHeadOrArm ? 'ik' : 'base');
          this._attachManipulatorToObject(rig.group, { lampMode: modeChoice, hitPoint: opts.hitPoint || null });
          w.autoSummonMidiForTarget('lamp', 'operator_desk');
          this._showContextBar({
            title: `💡 Red Luxo Lamp (${modeChoice === 'ik' ? 'IK Aim' : 'Whole Lamp'})`,
            onZoom: () => w.flyToObject(rig.group, { cameraHint: { dir: [0.65, 0.45, 0.72], distance: 0.90 } }),
            onCenter: () => this._pickPivotFromClientXY(downPos?.x || window.innerWidth * 0.5, downPos?.y || window.innerHeight * 0.5),
            midiLabel: '🎛️ MIDI Lamp',
            onMidi: () => w.autoSummonMidiForTarget('lamp', 'operator_desk'),
            extras: [
              {
                label: w.workshopScene._lampControlMode === 'ik' ? '🔧 Whole Lamp' : '🦾 IK Aim',
                onClick: () => selectLamp(hitObj, { lampMode: w.workshopScene._lampControlMode === 'ik' ? 'base' : 'ik', hitPoint: opts.hitPoint || null })
              },
              {
                label: w.workshopScene?._deskLampOn !== false ? '💡 Off' : '💡 On',
                onClick: () => {
                  w.workshopScene?.setDeskLampOn?.(!(w.workshopScene._deskLampOn !== false));
                  selectLamp(hitObj, { lampMode: w.workshopScene._lampControlMode, hitPoint: opts.hitPoint || null });
                }
              },
              {
                label: '↺ Reset',
                onClick: () => {
                  w.workshopScene.poseLuxoLamp(rig.defaults);
                  w._syncTargetColorsAndIndicators();
                }
              }
            ]
          });
        };

        const onPointerDown = (e) => {
          if (e.button !== 0 || (e.buttons & 3) === 3 || w._pendingTentative) return;
          if (performance.now() < (w._suppressNextRayClickUntil || 0)) return;
          if (w._cadToolsLoaded && w._activeCadTool !== 'orbit') return;
          downPos = { x: e.clientX, y: e.clientY };

          if (w._flyInspectArmed || w._pivotArmed || w._pendingGroupSource || e.altKey) return;

          const frontHit = pickFrontmostHit(e.clientX, e.clientY);
          if (!frontHit) return;

          const hitObj = frontHit.object;

          if (
            w._djController &&
            w._djController.viewMode !== '2d' &&
            hitObj.userData?.controlId &&
            w._djController.interactiveMeshes?.includes(hitObj)
          ) {
            if (w._djController.handlePointerDown(frontHit, e.clientX, e.clientY, {
              camera: w.app.camera,
              scene: w.app.scene,
              domElement: dom
            })) {
              draggingDj = true;
              if (w.app.controls) w.app.controls.enabled = false;
            }
          }
        };

        const onPointerMove = (event) => {
          if (draggingDj && w._djController) {
            if (event.buttons !== undefined && (event.buttons & 1) === 0) {
              draggingDj = false;
              w._djController.handlePointerUp();
              if (w.app.controls) w.app.controls.enabled = true;
              return;
            }
            w._djController.handlePointerMove(event.clientX, event.clientY, {
              camera: w.app.camera,
              domElement: dom
            });
            return;
          }

          if (!w.raycastingEnabled) return;
          const rect = dom.getBoundingClientRect();
          w.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
          w.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        };

        const onDblClick = (e) => {
          if (!w.app?.camera || !w.workshopScene?.root) return;
          if (w._cadToolsLoaded && w._activeCadTool !== 'orbit') return;
          const frontHit = pickFrontmostHit(e.clientX, e.clientY);
          if (!frontHit || isWallOrFloor(frontHit.object)) return;
          const resolved = this._resolveRoomObjectTarget(frontHit.object);
          w._selectedRoomObj = resolved;
          this._highlightPickedObject(frontHit.object);
          w.flyToObject(resolved || frontHit.object);
        };

        const onPointerUp = (e) => {
          if (draggingDj) {
            draggingDj = false;
            w._djController?.handlePointerUp();
            if (w.app.controls) w.app.controls.enabled = true;
            downPos = null;
            return;
          }

          if (e.button !== 0 || !downPos) return;
          const dx = e.clientX - downPos.x;
          const dy = e.clientY - downPos.y;
          downPos = null;
          if (performance.now() < (w._suppressNextRayClickUntil || 0)) return;
          if (dx * dx + dy * dy > 36) return;
          if (w._cadToolsLoaded && w._activeCadTool !== 'orbit') return;

          const frontHit = pickFrontmostHit(e.clientX, e.clientY);

          if (w._flyInspectArmed) {
            if (frontHit) {
              this._highlightPickedObject(frontHit.object);
              w.flyToObject(frontHit.object);
            }
            this.armFlyInspect(false);
            return;
          }

          if (w._pivotArmed || e.altKey) {
            this._pickPivotFromClientXY(e.clientX, e.clientY);
            return;
          }

          if (!frontHit || isWallOrFloor(frontHit.object)) {
            w._pendingGroupSource = null;
            w._selectedRoomObj = null;
            this._clearMultiSelection();
            this._detachManipulator();
            this._hideContextBar();
            return;
          }

          const hitObj = frontHit.object;
          const hitPt = frontHit.point ? frontHit.point.clone() : null;

          if (e.ctrlKey || e.metaKey) {
            const target = this._resolveRoomObjectTarget(hitObj);
            this._highlightPickedObject(hitObj);
            this._toggleMultiSelect(target);
            this._attachManipulatorToObject(target, { hitPoint: hitPt });
            this._showContextBar({
              title: target?.userData?.roomPropLabel || target?.name || 'Object',
              onZoom: () => w.flyToObject(target),
              onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
              midiLabel: '🎛️ Move 3D',
              onMidi: () => w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front')
            });
            return;
          }

          if (w._pendingGroupSource) {
            const src = w._pendingGroupSource;
            w._pendingGroupSource = null;
            const targetB = this._resolveRoomObjectTarget(hitObj);
            const grouped = this._groupTwoObjects(src, targetB);
            if (grouped) {
              this._attachManipulatorToObject(grouped, { hitPoint: hitPt });
              w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front');
              this._showContextBar({
                title: `📦 ${grouped.userData.roomPropLabel}`,
                onZoom: () => w.flyToObject(grouped),
                onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
                midiLabel: '🎛️ Move Group',
                onMidi: () => w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front')
              });
              return;
            }
          }

          if (w.workshopScene?._deskTestBlock && hasAncestor(hitObj, w.workshopScene._deskTestBlock)) {
            w._selectedRoomObj = w.workshopScene._deskTestBlock;
            this._attachManipulatorToObject(w.workshopScene._deskTestBlock, { hitPoint: hitPt });
            this._showContextBar({
              title: '📦 Desk Calibration Block',
              onZoom: () => w.flyToObject(w.workshopScene._deskTestBlock),
              onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
              midiLabel: '🎛️ Move 3D',
              onMidi: () => w.autoSummonMidiForTarget('object', 'operator_desk')
            });
            return;
          }

          if (w.workshopScene?._luxoRig?.group && hasAncestor(hitObj, w.workshopScene._luxoRig.group)) {
            selectLamp(hitObj, { hitPoint: hitPt });
            return;
          }

          if (w._embeddedMachine?.machineRoot && hasAncestor(hitObj, w._embeddedMachine.machineRoot)) {
            w._selectedRoomObj = w._embeddedMachine.machineRoot;
            this._attachManipulatorToObject(w._embeddedMachine.machineRoot, { hitPoint: hitPt });
            w.autoSummonMidiForTarget('machine', 'console_stand');
            this._showContextBar({
              title: '🧠 Pleasure & Pain Rig',
              onZoom: () => w.focusOnMachine(true),
              onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
              midiLabel: '🎛️ MIDI Rig',
              onMidi: () => w.autoSummonMidiForTarget('machine', 'console_stand'),
              extras: [
                { label: '⚡ Fire', onClick: () => w._embeddedMachine?.triggerHighlightSequence?.() },
                { label: '👍', onClick: () => w._embeddedMachine?.rewardPunish?.(true) },
                { label: '👎', onClick: () => w._embeddedMachine?.rewardPunish?.(false) },
                { label: '🧬 Trainer', onClick: () => w.openPleasureAndPainTrainer() }
              ]
            });
            return;
          }

          if (w._gearsExhibit?.isMounted && w._gearsExhibit.mountGroup && !w._embeddedMachine && hasAncestor(hitObj, w._gearsExhibit.mountGroup)) {
            const plinthOrMount = w.workshopScene?._gearsPlinthGroup || w._gearsExhibit.mountGroup;
            w._selectedRoomObj = plinthOrMount;
            this._attachManipulatorToObject(plinthOrMount, { hitPoint: hitPt });
            w.autoSummonMidiForTarget('gears', 'gears_front');
            if (hitObj.userData?.gearAction === 'toggleMotor') {
              w._gearsExhibit.setMotorEnabled(!w._gearsExhibit.motorEnabled);
            }
            this._showContextBar({
              title: '⚙ Hypoid Gears',
              zoomLabel: '🔍 Zoom to Teeth',
              onZoom: () => w._gearsExhibit.zoomToMeshingTeeth(),
              onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
              midiLabel: '🎛️ MIDI Gears',
              onMidi: () => w.autoSummonMidiForTarget('gears', 'gears_front'),
              extras: [
                { label: '⚙ Tune', onClick: () => w._gearsExhibit.openSettingsDialog() },
                { label: '📋 Deck', onClick: () => w._applyCameraPreset?.('gears-table') }
              ]
            });
            return;
          }

          const hitHuman = findHumanAncestor(hitObj);
          if (hitHuman) {
            this._detachManipulator();
            w._activeHuman = hitHuman;
            w._selectedRoomObj = hitHuman.rootGroup;
            let jName = typeof hitObj.userData?.pickJointFn === 'function'
              ? hitObj.userData.pickJointFn(frontHit)
              : hitObj.userData?.jointName;
            if (!jName || !hitHuman.joints?.[jName]) {
              jName = hitHuman.selectedJoint || 'rightShoulder';
            }
            hitHuman.selectJoint(jName);
            const sock = hitHuman._variantKey === 'mini' ? 'operator_desk' : 'gears_front';
            w.autoSummonMidiForTarget('human', sock);
            w._updateHumanJointGizmo();
            this._showContextBar({
              title: `🧍 Human [${jName}]`,
              zoomLabel: '🔍 Zoom In',
              onZoom: () => w.flyToObject(hitHuman.rootGroup || hitObj, { cameraHint: hitHuman.rootGroup?.userData?.cameraHint }),
              onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
              midiLabel: '🎛️ MIDI Limb',
              onMidi: () => w.autoSummonMidiForTarget('human', sock),
              extras: [
                {
                  label: '✥ Move/Rotate Body',
                  onClick: () => {
                    hitHuman.deselectJoint?.();
                    this._attachManipulatorToObject(hitHuman.rootGroup, { groundY: 0, hitPoint: hitPt });
                  }
                },
                { label: '🤖 Swap Body', onClick: () => w.setHumanFigure() },
                { label: '💃 Dance', onClick: () => w.toggleHumanDance() },
                { label: '⚙ Human Studio', onClick: () => w.openHumanEditor() }
              ]
            });
            if (w._feedbackEl) {
              w._feedbackEl.textContent = `🧍 Selected [${jName}] — pose joint rings, or click "✥ Move/Rotate Body" for SmartPlane.`;
            }
            return;
          }

          if (hitObj.userData?.microphoneInstance) {
            const mic = hitObj.userData.microphoneInstance;
            w._selectedRoomObj = mic.group;
            this._highlightPickedObject(hitObj);
            this._attachManipulatorToObject(mic.group, { hitPoint: hitPt });
            w._ensureGlbInspector().then((gi) => {
              if (gi) gi.activeId = 'microphone';
            });
            w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front');
            this._showContextBar({
              title: '🎙️ Shure Microphone',
              onZoom: () => w.flyToObject(mic.group, { cameraHint: { dir: [0.35, 0.28, 0.90], distance: 0.50, targetOffset: [0, 0.14, 0] } }),
              onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
              midiLabel: '🎛️ Move 3D',
              onMidi: () => w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front'),
              extras: [
                { label: '💬 Dictate', onClick: () => { mic.openDialog(w.env); mic.toggleListening(); } },
                { label: '📏 JSON', onClick: () => w._ensureGlbInspector().then((gi) => { if (gi) { gi.activeId = 'microphone'; gi.openDialog(w.env); } }) }
              ]
            });
            return;
          }

          if (w._djWrapper && hasAncestor(hitObj, w._djWrapper)) {
            w._selectedRoomObj = w._djWrapper;
            this._highlightPickedObject(hitObj);
            this._attachManipulatorToObject(w._djWrapper, { hitPoint: hitPt });
            w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front');
            this._showContextBar({
              title: '🎛️ MIX-101 Stand',
              onBringMidi: false,
              onZoom: () => w.flyToObject(w._djWrapper, { cameraHint: { dir: [-0.25, 0.85, 0.85], distance: 0.72 } }),
              onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
              midiLabel: '🎛️ Move & Extend',
              onMidi: () => w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front'),
              extras: [{ label: '⚙ Setup / Targets', onClick: () => w._openDjInspectorDialog() }]
            });
            return;
          }

          if (hitObj.userData?.glbPropId) {
            const propId = hitObj.userData.glbPropId;
            const resolvedGlb = this._resolveRoomObjectTarget(hitObj);
            w._selectedRoomObj = resolvedGlb;
            this._highlightPickedObject(hitObj);
            this._attachManipulatorToObject(resolvedGlb, { hitPoint: hitPt });
            w._ensureGlbInspector().then((gi) => {
              if (!gi) return;
              gi.activeId = propId;
              const entry = gi._getActiveEntry?.();
              w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front');
              this._showContextBar({
                title: `📦 ${resolvedGlb?.userData?.roomPropLabel || entry?.label || propId}`,
                onZoom: () => w.flyToObject(resolvedGlb || entry?.group || hitObj),
                onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
                midiLabel: '🎛️ Move 3D',
                onMidi: () => w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front'),
                extras: [{ label: '📏 JSON / Specs', onClick: () => gi.openDialog(w.env) }]
              });
            });
            return;
          }

          const tc = findTeacup(hitObj);
          if (tc) {
            const cupObj = tc.getObject3D?.() || hitObj;
            w._selectedRoomObj = cupObj;
            this._attachManipulatorToObject(cupObj, { hitPoint: hitPt });
            const cups = w.workshopScene?.teacups || [];
            const cupIdx = Math.max(0, cups.indexOf(tc));
            const cupSock = tc.id === 'desk_right_mug' ? 'desk_right_wing' : 'operator_desk';
            w.autoSummonMidiForTarget('teacup', cupSock, { cupIndex: cupIdx });
            this._showContextBar({
              title: `☕ ${tc.title}`,
              onZoom: () => w.flyToObject(hitObj, { cameraHint: { dir: [0.55, 0.52, 0.75], distance: 0.42, targetOffset: [0, 0.04, 0] } }),
              onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
              midiLabel: '🎛️ MIDI Cup',
              onMidi: () => w.autoSummonMidiForTarget('teacup', cupSock, { cupIndex: cupIdx }),
              extras: [
                { label: '✥ Move 3D', onClick: () => w.autoSummonMidiForTarget('object', cupSock) },
                { label: '☕ Cup Controls', onClick: () => tc.openControlsDialog(w.env) }
              ]
            });
            return;
          }

          if (hitObj.userData?.workshopAction) {
            const act = hitObj.userData.workshopAction;
            const resolvedProp = this._resolveRoomObjectTarget(hitObj);
            w._selectedRoomObj = resolvedProp;
            if (resolvedProp) this._attachManipulatorToObject(resolvedProp, { hitPoint: hitPt });
            if (act === 'teslaCoil') {
              w.workshopScene.triggerTeslaBurst?.(4.5);
              w.autoSummonMidiForTarget('lights', 'gears_front');
              this._showToast('⚡ Tesla Coil Discharge!', { tone: 'info' });
            } else if (act === 'hologram') {
              w.workshopScene._holoSpinSpeed = (w.workshopScene._holoSpinSpeed || 0.55) > 1.2 ? 0.55 : 2.8;
              w.autoSummonMidiForTarget('lights', 'gears_front');
              w._playRoomTone([520, 780], 0.06, 'sine');
            } else if (act === 'dimmerSwitch') {
              const steps = [0.20, 0.45, 0.85, 1.30];
              const cur = Number(w._workshopSettings.lightLevel ?? 0.45);
              const next = steps.find((s) => s > cur + 0.05) ?? steps[0];
              w._workshopSettings.lightLevel = next;
              w._saveSettings();
              w.setWorkshopLightLevel(next);
              if (w.workshopScene._dimmerKnobMesh) {
                w.workshopScene._dimmerKnobMesh.rotation.x = next * 1.8;
              }
              w.autoSummonMidiForTarget('lights', 'gears_front');
              w._playRoomTone([380 + next * 220], 0.05, 'triangle');
              this._showToast(`💡 Room Lights: ${Math.round(next * 100)}%`, { tone: 'info' });
            }
            this._showContextBar({
              title: `✨ ${resolvedProp?.userData?.roomPropLabel || act}`,
              onZoom: () => w.flyToObject(resolvedProp || hitObj),
              onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
              midiLabel: '🎛️ Move 3D',
              onMidi: () => w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front'),
              extras: [{ label: '💡 Lights/FX', onClick: () => w.autoSummonMidiForTarget('lights', 'gears_front') }]
            });
            return;
          }

          const resolved = this._resolveRoomObjectTarget(hitObj);
          w._selectedRoomObj = resolved;
          this._highlightPickedObject(hitObj);
          this._attachManipulatorToObject(resolved, { hitPoint: hitPt });
          w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front');
          const lbl = resolved?.userData?.roomPropLabel || resolved?.name || 'Room Object';
          this._showContextBar({
            title: `📦 ${lbl}`,
            onZoom: () => w.flyToObject(resolved || hitObj),
            onCenter: () => this._pickPivotFromClientXY(e.clientX, e.clientY),
            midiLabel: '🎛️ Move 3D',
            onMidi: () => w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front')
          });
        };

        const onKeyDown = (e) => {
          if (e.key === 'Shift' && !w.isShiftDown) {
            w.isShiftDown = true;
            w.paintedObjectsThisStroke.clear();
          } else if (e.key === 'Escape') {
            if (w._pendingTentative) {
              w._pendingTentative = null;
              w._tentativeSnap?.hideReticle();
              this._showToast('↺ Cancelled Tentative Point', { tone: 'warn', durationMs: 1400 });
            }
            w._pendingGroupSource = null;
            this._clearMultiSelection();
            if (!w._activeManipulator?.isDragging?.() && !w._activeManipulator?.isPlacing?.() && !w.workshopScene?._workshopManipulator?.isDragging?.() && !w.workshopScene?._workshopManipulator?.isPlacing?.()) {
              this._detachManipulator();
            }
            if (w._freeMoveMode) this.toggleFreeMoveMode(false);
            if (w._pivotArmed) this.armSetDepth(false);
            if (w._flyInspectArmed) this.armFlyInspect(false);
            if (w._accuDrawActiveTool && w._accuDrawActiveTool !== 'orbit') {
              w._accuDrawMoveCmd?.reset?.();
              this._activateAccuDrawObjectTool('orbit');
              this._showToast('↺ Exited AccuDraw', { tone: 'warn', durationMs: 1400 });
            }
            this._hideContextBar();
          }
        };
        const onKeyUp = (e) => {
          if (e.key === 'Shift') w.isShiftDown = false;
        };

        dom.addEventListener('pointerdown', onPointerDown);
        dom.addEventListener('dblclick', onDblClick);
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);

        w.cleanupFns.push(() => {
          this._detachManipulator();
          if (w.app?.controls) {
            w.app.controls.removeEventListener('start', onControlsStart);
          }
          dom.removeEventListener('pointerdown', onPointerDown);
          dom.removeEventListener('dblclick', onDblClick);
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUp);
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
        });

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

          if (w._tentativeSnap) {
            w._tentativeSnap.update(dt);
          }
          if (w._activeManipulator) {
            w._activeManipulator.update(dt);
          }
          if (w._transientOutlineFX) {
            w._transientOutlineFX.update(dt);
          }

          if (w._camFlyAnim && w.app?.camera && w.app?.controls) {
            const a = w._camFlyAnim;
            if (a.elapsed < a.duration) {
              a.elapsed = Math.min(a.duration, a.elapsed + dt);
              const rawT = a.elapsed / a.duration;
              const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
              const u = 1 - t;
              const bx = u * u * a.startPos.x + 2 * u * t * a.midPos.x + t * t * a.endPos.x;
              const by = u * u * a.startPos.y + 2 * u * t * a.midPos.y + t * t * a.endPos.y;
              const bz = u * u * a.startPos.z + 2 * u * t * a.midPos.z + t * t * a.endPos.z;
              w.app.camera.position.set(bx, by, bz);
              w.app.controls.target.lerpVectors(a.startTarget, a.endTarget, t);
              w.app.controls.update();
            } else if (a.orbitRemaining && Math.abs(a.orbitRemaining) > 0.004) {
              const step = Math.min(Math.abs(a.orbitRemaining), dt * 0.36) * Math.sign(a.orbitRemaining);
              a.orbitRemaining -= step;
              const offset = w.app.camera.position.clone().sub(w.app.controls.target);
              offset.applyAxisAngle(new w.app.THREE.Vector3(0, 1, 0), step);
              w.app.camera.position.copy(w.app.controls.target).add(offset);
              w.app.controls.update();
            } else {
              w._camFlyAnim = null;
            }
          }

          if (w._pivotAnim && w.app?.controls) {
            w._pivotAnim.elapsed += dt;
            const rawT = Math.min(1, w._pivotAnim.elapsed / w._pivotAnim.duration);
            const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
            w.app.controls.target.lerpVectors(w._pivotAnim.startTarget, w._pivotAnim.endTarget, t);
            w.app.controls.update();
            if (rawT >= 1) w._pivotAnim = null;
          }

          if (w._pivotMarker && w._pivotMarker.visible) {
            w._pivotMarkerTimer -= dt;
            if (w._pivotMarkerTimer <= 0) {
              w._pivotMarker.visible = false;
            } else {
              w._pivotMarker.scale.setScalar(0.85 + 0.3 * Math.sin(now * 0.012));
            }
          }

          if (w._cadToolsLoaded && w._activeCadTool !== 'orbit') {
            if (w.intersected) {
              this._unhighlight(w.intersected);
              w.intersected = null;
            }
            return;
          }

          if (!w.app.raycaster || !w.raycastingEnabled) {
            if (w.intersected) {
              this._unhighlight(w.intersected);
              w.intersected = null;
            }
            return;
          }

          w.app.raycaster.setFromCamera(w.pointer, w.app.camera);
          if (w.thickLine) w.app.raycaster.params.Line.threshold = 0.02;

          const objectsToTest = w.thickLine ? [...w.meshes, w.thickLine] : w.meshes;
          const intersects = w.app.raycaster.intersectObjects(
            objectsToTest.filter((o) => o && o.visible),
            false
          );
          const newIntersect = intersects.length > 0 ? intersects[0] : null;

          if (w.isShiftDown) {
            if (w.intersected) {
              this._unhighlight(w.intersected);
              w.intersected = null;
            }
            if (newIntersect && !w.paintedObjectsThisStroke.has(newIntersect.object)) {
              this._applyPaintToObject(newIntersect);
              w.paintedObjectsThisStroke.add(newIntersect.object);
            }
            return;
          }

          const newIntersectedObject = newIntersect ? newIntersect.object : null;
          if (w.intersected !== newIntersectedObject) {
            this._unhighlight(w.intersected);
            w.intersected = newIntersectedObject;
            this._highlight(w.intersected);
          }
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
        const w = this.w;
        if (!obj || !w.app?.THREE || !w.app?.scene) return;

        if (typeof globalThis.SelectionOutlineFX !== 'undefined') {
          if (!w._transientOutlineFX) {
            w._transientOutlineFX = new globalThis.SelectionOutlineFX(w.app.THREE, w.app.scene);
          }
          w._transientOutlineFX.flashObject(obj, { durationSec: 1.05, holdSec: 0.35 });
          return;
        }

        const meshes = [];
        if (obj.isMesh) {
          meshes.push(obj);
        } else if (typeof obj.traverse === 'function') {
          obj.traverse((child) => {
            if (
              child.isMesh &&
              !child.userData?.isGlass &&
              !child.userData?.isPivotMarker &&
              !child.userData?.isAccuDrawManipulator
            ) {
              meshes.push(child);
            }
          });
        }

        for (const m of meshes) {
          if (!m.material || m.material.isShaderMaterial) continue;
          if (m.userData._hlRestoreTimer) {
            clearTimeout(m.userData._hlRestoreTimer);
            m.userData._hlRestoreTimer = null;
          } else {
            m.userData._hlOrigMat = m.material;
          }

          const orig = m.userData._hlOrigMat;
          const tint = (mat) => {
            if (!mat || typeof mat.clone !== 'function') return mat;
            const c = mat.clone();
            if (c.color) c.color.setHex(0x00f2fe);
            if (c.emissive) {
              c.emissive.setHex(0x00a8c8);
              c.emissiveIntensity = Math.max(0.85, c.emissiveIntensity || 0);
            }
            c.needsUpdate = true;
            return c;
          };

          const tempMat = Array.isArray(orig) ? orig.map(tint) : tint(orig);
          m.material = tempMat;

          m.userData._hlRestoreTimer = setTimeout(() => {
            if (m.userData._hlOrigMat) {
              m.material = m.userData._hlOrigMat;
              delete m.userData._hlOrigMat;
            }
            if (Array.isArray(tempMat)) tempMat.forEach((tm) => tm?.dispose?.());
            else tempMat?.dispose?.();
            m.userData._hlRestoreTimer = null;
          }, 650);
        }
      }
  _showPivotMarker(worldPt) {
    const w = this.w;
    if (!w.app?.scene || !w.app?.THREE) return;
    const THREE = w.app.THREE;
    if (!w._pivotMarker) {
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
      w._pivotMarker = grp;
      w.app.scene.add(grp);
      w.cleanupFns.push(() => {
        if (w._pivotMarker?.parent) w._pivotMarker.parent.remove(w._pivotMarker);
        ringGeo.dispose();
        mat.dispose();
        w._pivotMarker = null;
      });
    }
    w._pivotMarker.position.copy(worldPt);
    w._pivotMarker.scale.setScalar(1.0);
    w._pivotMarker.visible = true;
    w._pivotMarkerTimer = 1.3;
  }

  armSetDepth(forceState = null, feedbackEl = null) {
    const w = this.w;
    const next = forceState === null ? !w._pivotArmed : Boolean(forceState);
    w._pivotArmed = next;
    if (next && w._flyInspectArmed) this.armFlyInspect(false);
    const dom = w.app?.renderer?.domElement;
    if (dom) dom.style.cursor = next ? 'crosshair' : '';
    if (w._depthBtnEl) {
      w._depthBtnEl.style.background = next ? '#00f2fe' : '#0f2d38';
      w._depthBtnEl.style.color = next ? '#050811' : '#7dd3fc';
      w._depthBtnEl.textContent = next ? '🎯 Click 3D Object... (Esc)' : '🎯 Set View Depth (Pivot)';
    }
    if (w._quickNavRefs?.pivotBtn) {
      w._quickNavRefs.pivotBtn.style.background = next ? '#00f2fe' : '#161f2e';
      w._quickNavRefs.pivotBtn.style.color = next ? '#050811' : '#7dd3fc';
    }
    const fb = feedbackEl || w._feedbackEl;
    if (fb) {
      fb.textContent = next
        ? 'Click any visible 3D point to set rotation depth pivot (or Esc).'
        : 'View depth tool disarmed.';
    }
    return next;
  }

  _pickPivotFromClientXY(clientX, clientY) {
    const w = this.w;
    const dom = w.app?.renderer?.domElement;
    const THREE = w.app?.THREE;
    if (!dom || !THREE || !w.app?.camera || !w.app?.controls) return false;

    const rect = dom.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    const rc = new THREE.Raycaster();
    rc.setFromCamera(ndc, w.app.camera);

    const hits = rc.intersectObjects(w.app.scene.children, true);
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
    w._pivotAnim = {
      elapsed: 0,
      duration: 0.28,
      startTarget: w.app.controls.target.clone(),
      endTarget: pt.clone()
    };

    if (w._feedbackEl) {
      w._feedbackEl.textContent = `Pivot depth set: (${pt.x.toFixed(2)}, ${pt.y.toFixed(2)}, ${pt.z.toFixed(2)})`;
    }
    if (w._pivotArmed) {
      this.armSetDepth(false);
    }
    return true;
  }

  armFlyInspect(forceState = null, feedbackEl = null) {
    const w = this.w;
    const next = forceState === null ? !w._flyInspectArmed : Boolean(forceState);
    w._flyInspectArmed = next;
    if (next && w._pivotArmed) this.armSetDepth(false);
    const dom = w.app?.renderer?.domElement;
    if (dom) dom.style.cursor = next ? 'zoom-in' : '';
    if (w._flyBtnEl) {
      w._flyBtnEl.style.background = next ? '#00f2fe' : '#0f2d38';
      w._flyBtnEl.style.color = next ? '#050811' : '#7dd3fc';
      w._flyBtnEl.textContent = next ? '🕊️ Click Any Object... (Esc)' : '🕊️ Click-to-Fly Inspect';
    }
    if (w._quickNavRefs?.flyBtn) {
      w._quickNavRefs.flyBtn.style.background = next ? '#00f2fe' : '#161f2e';
      w._quickNavRefs.flyBtn.style.color = next ? '#050811' : '#7dd3fc';
    }
    const fb = feedbackEl || w._feedbackEl;
    if (fb) {
      fb.textContent = next
        ? 'Click any object to fly camera in & zoom (or Esc).'
        : 'Click-to-Fly inspect disarmed.';
    }
    return next;
  }

  _showContextBar(spec = {}) {
            const w = this.w;
            if (!w.rootElement) return;
            if (!w._ctxBarEl) {
              const bar = makeElement('div', {
                style: {
                  position: 'absolute',
                  bottom: '12px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  display: 'none',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '6px 11px',
                  background: 'rgba(13, 18, 28, 0.92)',
                  border: '1px solid #38bdf855',
                  borderRadius: '999px',
                  boxShadow: '0 8px 22px rgba(0,0,0,0.55)',
                  zIndex: '35',
                  fontFamily: 'monospace',
                  fontSize: '10.5px',
                  color: '#e2e8f0',
                  backdropFilter: 'blur(8px)',
                  maxWidth: 'calc(100% - 28px)'
                }
              });
              w.rootElement.appendChild(bar);
              w._ctxBarEl = bar;
            }

            const bar = w._ctxBarEl;
            bar.innerHTML = '';

            const btnCss = {
              padding: '3px 8px',
              fontSize: '10px',
              fontFamily: 'monospace',
              fontWeight: 'bold',
              borderRadius: '999px',
              border: '1px solid #334155',
              background: '#1e293b',
              color: '#e2e8f0',
              cursor: 'pointer'
            };

            const topRow = makeElement('div', {
              style: { display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap', justifyContent: 'center' }
            });

            const hasManipHud = Boolean(w._activeManipulator || w.workshopScene?._workshopManipulator);
            const multiCount = (w._multiSelection || []).length;
            const titlePrefix = multiCount > 1 ? `📦 ${multiCount} Selected • ` : '';
            topRow.appendChild(makeElement('span', { style: { color: '#7dd3fc', fontWeight: 'bold', marginRight: '2px' } }, `${titlePrefix}${spec.title || 'Selected Item'}`));

            if (spec.onZoom) {
              topRow.appendChild(makeElement('button', {
                style: { ...btnCss, background: '#0f2d38', color: '#38bdf8', borderColor: '#38bdf888' },
                onclick: () => spec.onZoom()
              }, spec.zoomLabel || '🔍 Zoom'));
            }

            if (spec.onCenter) {
              topRow.appendChild(makeElement('button', {
                style: { ...btnCss, background: '#162436', color: '#7dd3fc' },
                title: 'Set camera orbit pivot depth to this object without zooming',
                onclick: () => spec.onCenter()
              }, '🎯 Pivot'));
            }

            if (spec.onBringMidi !== false && (w._selectedRoomObj || spec.bringTarget)) {
              topRow.appendChild(makeElement('button', {
                style: { ...btnCss, background: '#1e3a24', color: '#a3e635', borderColor: '#84cc1688' },
                title: 'Scoot the MIX-101 stand right in front of you & frame both',
                onclick: () => w.scootMidiControllerToObject(spec.bringTarget || w._selectedRoomObj)
              }, '🎛️ Bring MIDI'));
            }

            if (spec.onMidi) {
              topRow.appendChild(makeElement('button', {
                style: { ...btnCss, background: '#172554', color: '#84cc16', borderColor: '#84cc1688' },
                onclick: () => spec.onMidi()
              }, spec.midiLabel || '🎛️ MIDI'));
            }

            if (!hasManipHud && w._selectedRoomObj && typeof globalThis.MaterialStudio3D !== 'undefined') {
              topRow.appendChild(makeElement('button', {
                style: { ...btnCss, background: '#2e1065', color: '#e9d5ff', borderColor: '#a855f788' },
                onclick: () => globalThis.MaterialStudio3D.openDialog(
                  { THREE: w.app?.THREE, scene: w.app?.scene, renderer: w.app?.renderer, env: w.env },
                  w._selectedRoomObj
                )
              }, '🎨 Mat'));
            }

            const selObj = w._selectedRoomObj;
            const owningRoot = this._findOwningRootGroup(selObj);
            const isUngrouped = Boolean(owningRoot && w._ungroupedGroups?.has(owningRoot));
            const canUngroup = Boolean(selObj && (selObj.userData?.isCustomGroup || isUngrouped || (owningRoot && owningRoot.children.length > 0)));
            if (canUngroup && !selObj?.userData?.humanInstance) {
              topRow.appendChild(makeElement('button', {
                style: { ...btnCss, background: isUngrouped ? '#3b2412' : '#1b2434', color: '#fbbf24', borderColor: '#f59e0b66' },
                onclick: () => {
                  const nextObj = this._ungroupCustomOrToggleParts(selObj);
                  const nextTitle = nextObj?.userData?.roomPropLabel || nextObj?.name || spec.title;
                  this._showContextBar({ ...spec, title: `📦 ${nextTitle}` });
                }
              }, selObj.userData?.isCustomGroup ? '✂️ Dissolve' : (isUngrouped ? '🔒 Regroup' : '🔓 Parts')));
            }

            if (selObj && !selObj.userData?.humanInstance) {
              const inMulti = Boolean(w._multiSelection?.includes(selObj));
              topRow.appendChild(makeElement('button', {
                style: { ...btnCss, background: inMulti ? '#0e7490' : '#1e293b', color: '#cffafe', borderColor: '#22d3ee66' },
                title: 'Multi-select (or Ctrl/Cmd+Click)',
                onclick: () => {
                  this._toggleMultiSelect(selObj);
                  this._showContextBar(spec);
                }
              }, inMulti ? '✓ Multi' : '➕ Multi'));

              if (multiCount >= 2) {
                topRow.appendChild(makeElement('button', {
                  style: { ...btnCss, background: '#854d0e', color: '#fef08a', borderColor: '#facc15' },
                  onclick: () => {
                    const grp = this._groupMultiSelection();
                    if (grp) {
                      this._attachManipulatorToObject(grp);
                      this._showContextBar({ ...spec, title: `📦 ${grp.userData.roomPropLabel}` });
                    }
                  }
                }, `🔗 Group (${multiCount})`));
                topRow.appendChild(makeElement('button', {
                  style: { ...btnCss, color: '#fca5a5' },
                  onclick: () => {
                    this._clearMultiSelection();
                    this._showContextBar(spec);
                  }
                }, 'Clear'));
              }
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
              style: { ...btnCss, padding: '2px 6px', color: '#94a3b8', background: 'transparent', borderColor: 'transparent' },
              title: 'Dismiss',
              onclick: () => this._hideContextBar()
            }, '✕'));

            bar.appendChild(topRow);
            bar.style.display = 'flex';
          }
  _hideContextBar() {
    if (this.w._ctxBarEl) {
      this.w._ctxBarEl.style.display = 'none';
    }
  }

  _resolveRoomObjectTarget(obj) {
      const w = this.w;
      if (!obj) return null;
      w._lastPickedLeafMesh = obj;
      w._ungroupedGroups = w._ungroupedGroups || new Set();

      if (typeof globalThis.HierarchyGroupKit !== 'undefined') {
        return globalThis.HierarchyGroupKit.resolveTarget(obj, w.workshopScene?.root, {
          ungroupedSet: w._ungroupedGroups
        });
      }

      const chain = [];
      let cur = obj;
      while (cur && cur !== w.workshopScene?.root && cur !== w.app?.scene) {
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
        if (chain[i].userData?.isCustomGroup && !w._ungroupedGroups.has(chain[i])) {
          return chain[i];
        }
      }
      for (let i = 0; i < chain.length; i++) {
        const node = chain[i];
        if (isRootNode(node)) {
          if (w._ungroupedGroups.has(node)) {
            let j = i - 1;
            while (j > 0 && chain[j].children?.length === 1 && !chain[j].isMesh) j--;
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
    const w = this.w;
    if (!obj || !w.app?.THREE) return;
    const id = obj.userData?.roomPropId || obj.userData?.glbPropId || obj.name;
    if (!id) return;
    const R2D = 180 / Math.PI;
    w._roomEdits = w._roomEdits || [];
    const rec = {
      id,
      label: obj.userData?.roomPropLabel || id,
      position: [+obj.position.x.toFixed(4), +obj.position.y.toFixed(4), +obj.position.z.toFixed(4)],
      rotationDeg: [+(obj.rotation.x * R2D).toFixed(2), +(obj.rotation.y * R2D).toFixed(2), +(obj.rotation.z * R2D).toFixed(2)],
      scale: [+obj.scale.x.toFixed(4), +obj.scale.y.toFixed(4), +obj.scale.z.toFixed(4)],
      ...(obj.userData?.isRoomCopy ? { copyOf: obj.userData.copySourceId } : {}),
      ...extra
    };
    const idx = w._roomEdits.findIndex((r) => r.id === id);
    if (idx >= 0) w._roomEdits[idx] = rec;
    else w._roomEdits.push(rec);

    try {
      localStorage.setItem('luno_workshop_room_edits_v1', JSON.stringify(w._roomEdits));
    } catch (e) {}

    if (obj.userData?.glbPropId && w._glbInspector?.entries?.has(obj.userData.glbPropId)) {
      const entry = w._glbInspector.entries.get(obj.userData.glbPropId);
      entry.state.x = rec.position[0];
      entry.state.y = rec.position[1];
      entry.state.z = rec.position[2];
      entry.state.rx = rec.rotationDeg[0];
      entry.state.ry = rec.rotationDeg[1];
      entry.state.rz = rec.rotationDeg[2];
      entry.state.scale = rec.scale[0];
      w._glbInspector._syncUi?.();
    }
  }

  _applySavedRoomEdits() {
      const w = this.w;
      try {
        const raw = localStorage.getItem('luno_workshop_room_edits_v1');
        if (!raw) return;
        const list = JSON.parse(raw);
        if (!Array.isArray(list)) return;
        w._roomEdits = list;
        const D2R = Math.PI / 180;
        const findById = (id) => {
          let found = null;
          w.workshopScene?.root?.traverse((o) => {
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
            if (!target.userData._origRoomTransform) {
              target.userData._origRoomTransform = {
                position: target.position.clone(),
                quaternion: target.quaternion.clone(),
                scale: target.scale.clone()
              };
            }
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
        const w = this.w;
        if (!w._accuDrawSlice) {
          if (w.app?.loadAccuDraw) {
            w._accuDrawSlice = await w.app.loadAccuDraw({
              size: 0.35,
              autoScaleWithCamera: true,
              center: [0, 0.76, 0],
              showUi: false,
              keyboard: true,
              snapping: true,
              viewMode: 'modifiers',
              wheelZoomMode: 'always',
              keyboardContainer: w.rootElement,
              onActiveChange: (isActive) => {
                w._workshopKeyScope?.setPaused?.(Boolean(isActive));
              }
            });
          } else if (typeof w._ensureAccuDrawLoaded === 'function') {
            await w._ensureAccuDrawLoaded();
          }
        }
        const slice = w._accuDrawSlice;
        if (!slice || slice._workshopObjToolsRegistered) return slice;
        slice._workshopObjToolsRegistered = true;

        const THREE = w.app.THREE;
        const self = this;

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
          if (!obj || !obj.parent) return;
          const curWorld = new THREE.Vector3();
          obj.getWorldPosition(curWorld);
          const dx = worldPt.x - curWorld.x;
          const dy = worldPt.y - curWorld.y;
          const dz = worldPt.z - curWorld.z;
          self._applyWorldDeltaToObject(obj, dx, dy, dz);
        };

        const moveCmd = {
          anchor: null,
          startWorld: null,
          startLocal: null,
          startQuat: null,
          lockedTentativePt: null,
          lockedClient: null,
          hasPickableUnderPointer: () => false,
          isMidAction() { return Boolean(this.anchor); },
          beginFromTentative(obj, worldPt) {
            if (!obj || !worldPt) return;
            this.anchor = [worldPt.x, worldPt.y, worldPt.z];
            this.startLocal = obj.position.clone();
            this.startQuat = obj.quaternion.clone();
            this.startWorld = new THREE.Vector3();
            obj.getWorldPosition(this.startWorld);
            this.lockedTentativePt = null;
            this.lockedClient = null;
            if (slice.adapter) slice.adapter._contextObject = obj;
            slice.setOrigin(this.anchor);
            slice.accuDraw?.syncScaleToView?.(w.app?.camera);
            slice.setUiVisible?.(true);
            slice.setKeyboardEnabled?.(true);
            const lbl = obj.userData?.roomPropLabel || obj.name || 'Object';
            self._showToast(`📐 ACCUDRAW MOVE [${lbl}]  •  LMB: Place  •  LMB+RMB: Target Vertex  •  T/F/Space/AL: Plane  •  RMB: Reset`, {
              tone: 'accudraw',
              sticky: true
            });
          },
          lockTentativeTarget(worldPt, clientX, clientY) {
            const obj = w._selectedRoomObj;
            if (!this.anchor || !this.startWorld || !obj) return false;
            this.lockedTentativePt = worldPt.clone();
            this.lockedClient = { x: clientX, y: clientY };
            const delta = new THREE.Vector3(
              worldPt.x - this.anchor[0],
              worldPt.y - this.anchor[1],
              worldPt.z - this.anchor[2]
            );
            setObjWorldPos(obj, this.startWorld.clone().add(delta));
            return true;
          },
          onPoint(data) {
            const obj = w._selectedRoomObj;
            if (!data?.point || !obj) return;
            if (data.mode === 'click') {
              if (data.event && data.event.button !== 0) return;
              if (!this.anchor) {
                this.anchor = data.point.slice();
                this.startLocal = obj.position.clone();
                this.startQuat = obj.quaternion.clone();
                this.startWorld = new THREE.Vector3();
                obj.getWorldPosition(this.startWorld);
                this.lockedTentativePt = null;
                if (slice.adapter) slice.adapter._contextObject = obj;
                slice.setOrigin(this.anchor);
                slice.accuDraw?.syncScaleToView?.(w.app?.camera);
                const lbl = obj.userData?.roomPropLabel || obj.name || 'Object';
                self._showToast(`📐 ACCUDRAW MOVE [${lbl}]  •  Move & LMB: Place  •  T/F/S/Space/AL  •  L: Lock  •  RMB: Reset`, {
                  tone: 'accudraw',
                  sticky: true
                });
              } else {
                const pt = this.lockedTentativePt
                  ? [this.lockedTentativePt.x, this.lockedTentativePt.y, this.lockedTentativePt.z]
                  : data.point;
                const delta = new THREE.Vector3(pt[0] - this.anchor[0], pt[1] - this.anchor[1], pt[2] - this.anchor[2]);
                setObjWorldPos(obj, this.startWorld.clone().add(delta));
                self._recordRoomEdit(obj);
                this.anchor = null;
                this.startWorld = null;
                this.startLocal = null;
                this.startQuat = null;
                this.lockedTentativePt = null;
                this.lockedClient = null;
                w._tentativeSnap?.hideReticle?.();
                w._suppressNextRayClickUntil = performance.now() + 280;
                const lbl = obj.userData?.roomPropLabel || obj.name || 'Object';
                if (w._accuDrawReturnToOrbitOnCommit) {
                  w._accuDrawReturnToOrbitOnCommit = false;
                  slice.setUiVisible?.(false);
                  self._activateAccuDrawObjectTool('orbit');
                } else {
                  slice.setOrigin(getObjWorldOrigin(obj));
                }
                self._showToast(`✓ Placed ${lbl}`, { tone: 'success' });
              }
            } else if (data.mode === 'hover' && this.anchor && this.startWorld) {
              if (this.lockedTentativePt) {
                const ev = data.event;
                if (ev && this.lockedClient && Math.hypot(ev.clientX - this.lockedClient.x, ev.clientY - this.lockedClient.y) > 32) {
                  this.lockedTentativePt = null;
                  this.lockedClient = null;
                  w._tentativeSnap?.hideReticle?.();
                } else {
                  return;
                }
              }
              const delta = new THREE.Vector3(data.point[0] - this.anchor[0], data.point[1] - this.anchor[1], data.point[2] - this.anchor[2]);
              setObjWorldPos(obj, this.startWorld.clone().add(delta));
            }
          },
          reset() {
            const obj = w._selectedRoomObj;
            if (this.anchor && this.startLocal && obj) {
              obj.position.copy(this.startLocal);
              if (this.startQuat) obj.quaternion.copy(this.startQuat);
              obj.updateMatrixWorld(true);
              self._applyWorldDeltaToObject(obj, 0, 0, 0);
              self._recordRoomEdit(obj);
            }
            this.anchor = null;
            this.startWorld = null;
            this.startLocal = null;
            this.startQuat = null;
            this.lockedTentativePt = null;
            this.lockedClient = null;
            w._tentativeSnap?.hideReticle?.();
          }
        };

        w._accuDrawMoveCmd = moveCmd;
        slice.registerCustomCommand('moveObj', moveCmd, { activate: false });

        slice.registerCustomCommand('rotateObj', {
          pivot: null,
          refPoint: null,
          startQuat: null,
          hasPickableUnderPointer: () => false,
          isMidAction() { return Boolean(this.pivot); },
          onPoint(data) {
            const obj = w._selectedRoomObj;
            if (!data?.point || !obj) return;
            const rm = slice.adapter?.rotationMatrix || [[1, 0, 0], [0, 0, -1], [0, 1, 0]];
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
                self._showToast('📐 AccuDraw Rotate: sweep angle & LMB click to commit', { tone: 'accudraw', sticky: true });
              } else {
                applyRot(data.point);
                self._recordRoomEdit(obj);
                this.pivot = null;
                this.refPoint = null;
                this.startQuat = null;
                self._showToast(`✓ Rotated ${obj.userData?.roomPropLabel || obj.name}`, { tone: 'success' });
              }
            } else if (data.mode === 'hover' && this.pivot && this.refPoint) {
              applyRot(data.point);
            }
          },
          reset() {
            if (this.pivot && this.startQuat && w._selectedRoomObj) {
              w._selectedRoomObj.quaternion.copy(this.startQuat);
            }
            this.pivot = null;
            this.refPoint = null;
            this.startQuat = null;
          }
        }, { activate: false });

        slice.registerCustomCommand('copyObj', {
          cloneObj: null,
          anchor: null,
          startWorld: null,
          hasPickableUnderPointer: () => false,
          isMidAction() { return Boolean(this.cloneObj); },
          onPoint(data) {
            const obj = w._selectedRoomObj;
            if (!data?.point || !obj) return;
            if (data.mode === 'click') {
              if (data.event && data.event.button !== 0) return;
              if (!this.cloneObj) {
                this.cloneObj = self._cloneRoomObject(obj);
                if (!this.cloneObj) return;
                this.anchor = data.point.slice();
                this.startWorld = new THREE.Vector3();
                this.cloneObj.getWorldPosition(this.startWorld);
                slice.setOrigin(this.anchor);
                self._showToast('📐 AccuDraw Copy: move copy & LMB click to drop', { tone: 'accudraw', sticky: true });
              } else {
                const delta = new THREE.Vector3(data.point[0] - this.anchor[0], data.point[1] - this.anchor[1], data.point[2] - this.anchor[2]);
                setObjWorldPos(this.cloneObj, this.startWorld.clone().add(delta));
                self._recordRoomEdit(this.cloneObj);
                w._selectedRoomObj = this.cloneObj;
                this.cloneObj = null;
                this.anchor = null;
                this.startWorld = null;
                self._showToast('✓ Placed copy', { tone: 'success' });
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
      const w = this.w;
      const slice = await this._ensureAccuDrawObjectTools();
      if (!slice) return null;

      w._accuDrawActiveTool = toolName;
      if (toolName !== 'orbit') {
        w._cadToolsLoaded = true;
        w._activeCadTool = toolName;
        const obj = w._selectedRoomObj;
        if (obj && w.app?.THREE) {
          const box = new w.app.THREE.Box3().setFromObject(obj);
          if (!box.isEmpty()) {
            const ctr = box.getCenter(new w.app.THREE.Vector3());
            slice.setOrigin([ctr.x, box.min.y, ctr.z]);
          }
        }
        await slice.setTool(toolName);
      } else {
        w._activeCadTool = 'orbit';
        w._accuDrawReturnToOrbitOnCommit = false;
        await slice.setTool('orbit');
        slice.setUiVisible?.(false);
        if (w.app?.controls) {
          w.app.controls._accuCadPaused = false;
          w.app.controls.enabled = true;
        }
      }

      if (w._quickNavRefs?.accuBtn) {
        const on = toolName !== 'orbit';
        w._quickNavRefs.accuBtn.style.background = on ? '#00f2fe' : '#161f2e';
        w._quickNavRefs.accuBtn.style.color = on ? '#050811' : '#00f2fe';
      }

      this._showAccuDrawMiniStrip(toolName !== 'orbit');
      return slice;
    }

  _showAccuDrawMiniStrip(visible) {
      const w = this.w;
      if (!w.rootElement) return;
      if (!visible) {
        if (w._accuMiniBarEl) w._accuMiniBarEl.style.display = 'none';
        return;
      }

      const qRect = w._quickNavEl?.getBoundingClientRect?.();
      const rRect = w.rootElement.getBoundingClientRect();
      const topPx = qRect && qRect.height > 0 ? Math.round((qRect.bottom - rRect.top) + 8) : 56;

      if (!w._accuMiniBarEl) {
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
            top: `${topPx}px`,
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
          makeElement('button', {
            style: { ...btnCss, color: '#34d399' },
            onclick: () => {
              w._accuDrawMoveCmd?.reset?.();
              this._activateAccuDrawObjectTool('orbit');
              this._showToast('', {});
            }
          }, '✓ Done')
        ]);
        const planeRow = makeElement('div', { style: { display: 'flex', gap: '3px' } }, [
          makeElement('button', { style: btnCss, title: 'Top Plane [T]', onclick: () => w._accuDrawSlice?.setPlane('top') }, 'T'),
          makeElement('button', { style: btnCss, title: 'Front Plane [F]', onclick: () => w._accuDrawSlice?.setPlane('front') }, 'F'),
          makeElement('button', { style: btnCss, title: 'Side Plane [S]', onclick: () => w._accuDrawSlice?.setPlane('side') }, 'S'),
          makeElement('button', { style: btnCss, title: 'Rect / Polar [Space]', onclick: () => w._accuDrawSlice?.logic?.switchMode() }, 'Spc'),
          makeElement('button', { style: btnCss, title: 'Smart Lock [L]', onclick: () => w._accuDrawSlice?.logic?.handleSmartLock() }, 'Lock')
        ]);
        const hint = makeElement('div', { style: { color: '#94a3b8', fontSize: '9.5px' } }, 'Alt+Drag=Orbit • LMB+RMB=Snap • RMB/Esc=Reset');
        strip.append(objLbl, toolRow, planeRow, hint);
        strip._objLbl = objLbl;
        w.rootElement.appendChild(strip);
        w._accuMiniBarEl = strip;
      }

      w._accuMiniBarEl.style.top = `${topPx}px`;
      const name = w._selectedRoomObj?.userData?.roomPropLabel || w._selectedRoomObj?.name || '(pick any object)';
      w._accuMiniBarEl._objLbl.textContent = `📐 AccuDraw [${w._accuDrawActiveTool}]: ${name}`;
      w._accuMiniBarEl.style.display = 'flex';
    }
  _updateObjectAxisGizmo() {
      const w = this.w;
      if (w._objectAxisGizmo) w._objectAxisGizmo.visible = false;
      if (w._activeManipulator) {
        w._activeManipulator.update(0.016);
      }
    }

  _findOwningRootGroup(obj) {
      const w = this.w;
      if (typeof globalThis.HierarchyGroupKit !== 'undefined') {
        return globalThis.HierarchyGroupKit.findOwningRootGroup(obj, w.workshopScene?.root);
      }
      let cur = obj;
      let found = null;
      while (cur && cur !== w.workshopScene?.root && cur !== w.app?.scene) {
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
      const w = this.w;
      if (!objA || !objB || objA === objB || !w.app?.THREE || !w.workshopScene?.root) return null;
      const THREE = w.app.THREE;

      let grp = null;
      if (typeof globalThis.HierarchyGroupKit !== 'undefined') {
        grp = globalThis.HierarchyGroupKit.groupObjects(THREE, [objA, objB], w.workshopScene.root);
      } else {
        let p = objB;
        while (p) { if (p === objA) return null; p = p.parent; }
        p = objA;
        while (p) { if (p === objB) return null; p = p.parent; }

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
          w.workshopScene.root.add(grp);
          grp.attach(objA);
          grp.attach(objB);
        }
        const count = grp.children.length;
        const nA = objA.userData?.roomPropLabel || objA.name || 'Item';
        grp.userData.roomPropLabel = `Group (${count}: ${nA}...)`;
      }

      if (!grp) return null;
      w._ungroupedGroups?.delete(grp);
      w._selectedRoomObj = grp;
      this._attachManipulatorToObject(grp);
      if (w._feedbackEl) {
        w._feedbackEl.textContent = `🔗 Grouped ${grp.children.length} objects into ${grp.userData.roomPropLabel}!`;
      }
      return grp;
    }
  _ungroupCustomOrToggleParts(obj) {
      const w = this.w;
      if (!obj) return null;
      w._ungroupedGroups = w._ungroupedGroups || new Set();
      const R2D = 180 / Math.PI;
      const gi = w._glbInspector;

      const syncFreed = (ch) => {
        const propId = ch.userData?.glbPropId;
        if (propId && gi?.entries?.has(propId)) {
          const entry = gi.entries.get(propId);
          entry.state.x = ch.position.x;
          entry.state.y = ch.position.y;
          entry.state.z = ch.position.z;
          entry.state.rx = ch.rotation.x * R2D;
          entry.state.ry = ch.rotation.y * R2D;
          entry.state.rz = ch.rotation.z * R2D;
          entry.state.scale = ch.scale.x;
          gi._syncUi?.();
        }
        this._recordRoomEdit(ch);
      };

      if (typeof globalThis.HierarchyGroupKit !== 'undefined') {
        const res = globalThis.HierarchyGroupKit.ungroupObject(obj, {
          ungroupedSet: w._ungroupedGroups,
          boundaryRoot: w.workshopScene?.root,
          onChildFreed: syncFreed
        });
        if (res.mode === 'dissolved') {
          w._selectedRoomObj = res.target;
          this._attachManipulatorToObject(w._selectedRoomObj);
          if (w._feedbackEl) w._feedbackEl.textContent = `✂️ Dissolved group into ${res.freed.length} separate objects.`;
          return w._selectedRoomObj;
        }
        if (res.mode === 'regrouped') {
          w._selectedRoomObj = res.target;
          this._attachManipulatorToObject(w._selectedRoomObj);
          if (w._feedbackEl) w._feedbackEl.textContent = `🔒 Regrouped ${res.target?.userData?.roomPropLabel || res.target?.name}`;
          return res.target;
        }
        if (res.mode === 'opened') {
          if (w._feedbackEl) w._feedbackEl.textContent = `🔓 Opened sub-parts — click any individual part or press 🔽 to drill in!`;
          return obj;
        }
      }

      return obj;
    }
  toggleFreeMoveMode(forceState = null) {
    const w = this.w;
    const next = forceState === null ? !w._freeMoveMode : Boolean(forceState);
    w._freeMoveMode = next;

    if (next && w._accuDrawActiveTool && w._accuDrawActiveTool !== 'orbit') {
      this._activateAccuDrawObjectTool('orbit');
    }

    const dom = w.app?.renderer?.domElement;
    if (dom && !w._pivotArmed && !w._flyInspectArmed) {
      dom.style.cursor = next ? 'grab' : '';
    }

    if (w._quickNavRefs?.freeMoveBtn) {
      const btn = w._quickNavRefs.freeMoveBtn;
      btn.style.background = next ? '#00f2fe' : '#161f2e';
      btn.style.color = next ? '#050811' : '#34d399';
      btn.textContent = next ? '✥ Free: ON' : '✥ Free Move';
    }

    if (w._feedbackEl) {
      w._feedbackEl.textContent = next
        ? '✥ Free 3D Move ON: Drag any object across floor/desk (Shift+Drag = Up/Down Y, Esc = Exit)'
        : '✥ Free 3D Move OFF';
    }
    return next;
  }

  _ensureMultiSelectHelpers() {
    const w = this.w;
    w._multiSelection = w._multiSelection || [];
    if (!w._multiSelectGroup && w.app?.THREE && w.workshopScene?.root) {
      const grp = new w.app.THREE.Group();
      grp.name = 'WorkshopMultiSelectHelpers';
      grp.raycast = () => {};
      w.workshopScene.root.add(grp);
      w._multiSelectGroup = grp;
      w.cleanupFns.push(() => {
        this._clearMultiSelectionHelpersOnly();
        if (w._multiSelectGroup?.parent) w._multiSelectGroup.parent.remove(w._multiSelectGroup);
        w._multiSelectGroup = null;
      });
    }
    return w._multiSelectGroup;
  }

  _clearMultiSelectionHelpersOnly() {
      const w = this.w;
      if (!w._multiSelectGroup) return;
      while (w._multiSelectGroup.children.length > 0) {
        const ch = w._multiSelectGroup.children[0];
        w._multiSelectGroup.remove(ch);
        if (ch.userData?.dispose) {
          ch.userData.dispose();
        } else {
          ch.geometry?.dispose?.();
          ch.material?.dispose?.();
        }
      }
    }
  _updateMultiSelectionBoxes() {
      const w = this.w;
      const grp = this._ensureMultiSelectHelpers();
      const THREE = w.app?.THREE;
      if (!grp || !THREE) return;
      this._clearMultiSelectionHelpersOnly();

      w._multiSelection = (w._multiSelection || []).filter((o) => o && o.parent);
      const useLocal = w._preferredFrameMode === 'local';

      for (let i = 0; i < w._multiSelection.length; i++) {
        const obj = w._multiSelection[i];
        obj.updateMatrixWorld(true);
        const col = typeof globalThis.SelectionOutlineFX !== 'undefined'
          ? globalThis.SelectionOutlineFX.PALETTE[i % globalThis.SelectionOutlineFX.PALETTE.length]
          : 0x00f2fe;

        if (useLocal && typeof globalThis.SelectionOutlineFX !== 'undefined') {
          const e = obj.matrixWorld.elements;
          const ax = new THREE.Vector3(e[0], e[1], e[2]);
          const ay = new THREE.Vector3(e[4], e[5], e[6]);
          if (ax.lengthSq() > 1e-8) ax.normalize(); else ax.set(1, 0, 0);
          ay.addScaledVector(ax, -ay.dot(ax));
          if (ay.lengthSq() > 1e-8) ay.normalize(); else ay.set(0, 1, 0);
          const az = new THREE.Vector3().crossVectors(ax, ay).normalize();
          const axes = { x: ax, y: ay, z: az };

          let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity, minW = Infinity, maxW = -Infinity;
          const vTmp = new THREE.Vector3();
          let hasMesh = false;
          obj.traverse((n) => {
            if (!n.isMesh || !n.geometry || n.userData?.isAccuDrawManipulator) return;
            if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
            const gb = n.geometry.boundingBox;
            if (!gb || gb.isEmpty()) return;
            hasMesh = true;
            n.updateMatrixWorld(true);
            for (let ix = 0; ix < 2; ix++) {
              for (let iy = 0; iy < 2; iy++) {
                for (let iz = 0; iz < 2; iz++) {
                  vTmp.set(ix ? gb.max.x : gb.min.x, iy ? gb.max.y : gb.min.y, iz ? gb.max.z : gb.min.z).applyMatrix4(n.matrixWorld);
                  const u = vTmp.dot(axes.x);
                  const v = vTmp.dot(axes.y);
                  const wVal = vTmp.dot(axes.z);
                  if (u < minU) minU = u; if (u > maxU) maxU = u;
                  if (v < minV) minV = v; if (v > maxV) maxV = v;
                  if (wVal < minW) minW = wVal; if (wVal > maxW) maxW = wVal;
                }
              }
            }
          });
          if (hasMesh && Number.isFinite(minU)) {
            const cage = globalThis.SelectionOutlineFX.createOrientedBox(THREE, col);
            const ctr = new THREE.Vector3()
              .addScaledVector(axes.x, (minU + maxU) * 0.5)
              .addScaledVector(axes.y, (minV + maxV) * 0.5)
              .addScaledVector(axes.z, (minW + maxW) * 0.5);
            const sz = new THREE.Vector3(Math.max(0.05, maxU - minU), Math.max(0.05, maxV - minV), Math.max(0.05, maxW - minW));
            cage.userData.updateBox(ctr, sz, axes, 1.0, 0.72);
            grp.add(cage);
            continue;
          }
        }

        const box = new THREE.Box3().setFromObject(obj);
        if (box.isEmpty()) continue;
        if (typeof globalThis.SelectionOutlineFX !== 'undefined') {
          const cage = globalThis.SelectionOutlineFX.createOrientedBox(THREE, col);
          cage.userData.updateBox(box.getCenter(new THREE.Vector3()), box.getSize(new THREE.Vector3()), null, 1.0, 0.72);
          grp.add(cage);
        } else {
          const helper = new THREE.Box3Helper(box, col);
          helper.raycast = () => {};
          grp.add(helper);
        }
      }
    }
  _toggleMultiSelect(obj, forceAdd = null) {
      const w = this.w;
      if (!obj) return [];
      w._multiSelection = (w._multiSelection || []).filter((o) => o && o.parent);

      if (w._multiSelection.length === 0 && w._selectedRoomObj && w._selectedRoomObj !== obj && w._selectedRoomObj.parent) {
        w._multiSelection.push(w._selectedRoomObj);
      }

      const idx = w._multiSelection.indexOf(obj);
      const shouldAdd = forceAdd === null ? idx === -1 : Boolean(forceAdd);
      if (shouldAdd && idx === -1) {
        w._multiSelection.push(obj);
      } else if (!shouldAdd && idx !== -1) {
        w._multiSelection.splice(idx, 1);
      }

      w._selectedRoomObj = w._multiSelection[w._multiSelection.length - 1] || obj;
      this._updateMultiSelectionBoxes();

      if (typeof globalThis.SelectionOutlineFX !== 'undefined' && w._multiSelection.length > 0 && w.app?.THREE && w.app?.scene) {
        if (!w._transientOutlineFX) {
          w._transientOutlineFX = new globalThis.SelectionOutlineFX(w.app.THREE, w.app.scene);
        }
        w._transientOutlineFX.flashObject(w._selectedRoomObj, {
          objects: w._multiSelection,
          durationSec: 1.25,
          holdSec: 0.44
        });
      }

      this._updateObjectAxisGizmo();
      if (w._feedbackEl) {
        w._feedbackEl.textContent = `📦 Multi-Selected: ${w._multiSelection.length} item(s) — click "🔗 Group" or drag together with Free Move!`;
      }
      return w._multiSelection;
    }
  _clearMultiSelection() {
    this.w._multiSelection = [];
    this._clearMultiSelectionHelpersOnly();
  }

  _groupMultiSelection() {
    const w = this.w;
    const items = (w._multiSelection || []).filter((o) => o && o.parent && !o.userData?.humanInstance);
    if (items.length < 2) {
      if (w._feedbackEl) w._feedbackEl.textContent = 'Select at least 2 props (Ctrl/Cmd+Click or + Multi) to group.';
      return null;
    }

    let grp = items[0];
    for (let i = 1; i < items.length; i++) {
      const merged = this._groupTwoObjects(grp, items[i]);
      if (merged) grp = merged;
    }
    this._clearMultiSelection();
    w._selectedRoomObj = grp;
    this._updateObjectAxisGizmo();
    return grp;
  }

  _applyWorldDeltaToObject(obj, dx, dy, dz) {
    const w = this.w;
    if (!obj || !w.app?.THREE) return;
    const THREE = w.app.THREE;
    const gi = w._glbInspector;
    const propId = obj.userData?.glbPropId;
    const glbEntry = (propId && gi?.entries?.has(propId)) ? gi.entries.get(propId) : null;
    const isGearsPlinth = obj === w.workshopScene?._gearsPlinthGroup;

    if (glbEntry) {
      glbEntry.state.x += dx;
      glbEntry.state.y = Math.max(-0.5, glbEntry.state.y + dy);
      glbEntry.state.z += dz;
      gi._applyTransform(glbEntry);
    } else {
      const wp = new THREE.Vector3();
      obj.getWorldPosition(wp);
      const nextY = obj.userData?.humanInstance?._variantKey === 'floor'
        ? Math.max(0, wp.y + dy)
        : Math.max(-0.2, wp.y + dy);
      const actualDy = nextY - wp.y;
      wp.x += dx;
      wp.y = nextY;
      wp.z += dz;
      if (obj.parent) obj.position.copy(obj.parent.worldToLocal(wp));
      else obj.position.copy(wp);
      obj.updateMatrixWorld(true);

      if (obj.userData?.humanInstance) {
        obj.userData.humanInstance.transformOptions.position = {
          x: obj.position.x, y: obj.position.y, z: obj.position.z
        };
        obj.userData.humanInstance.gizmo?.refresh?.();
      }
      if (isGearsPlinth && w._gearsExhibit?.mountGroup) {
        w._gearsExhibit.mountGroup.position.x += dx;
        w._gearsExhibit.mountGroup.position.y += actualDy;
        w._gearsExhibit.mountGroup.position.z += dz;
        w._gearsExhibit.mountGroup.updateMatrixWorld(true);
      }
    }
  }

  _generateSaturatedColor() {
    const THREE = this.w.app.THREE;
    const c = new THREE.Color();
    const v = [0, 1, Math.random()];
    v.sort(() => Math.random() - 0.5);
    c.setRGB(v[0], v[1], v[2]);
    return c;
  }

  _applyPaintToObject(intersect) {
    const w = this.w;
    const THREE = w.app.THREE;
    const object = intersect.object;
    if (!object) return;

    object.userData.locked = true;

    if (object.isLine2) {
      const colors = w.getThemeColors();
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
    const THREE = this.w.app.THREE;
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

  _detachManipulator() {
      const w = this.w;
      if (w._activeManipulator) {
        const old = w._activeManipulator;
        w._activeManipulator = null;
        old.dispose();
      }
      if (w.workshopScene?._workshopManipulator || w.workshopScene?._activeManipTarget) {
        w.workshopScene.selectWorkshopManipulator(null);
      }
    }

  async _attachManipulatorToObject(targetObj, opts = {}) {
          const w = this.w;
          this._detachManipulator();
          if (!targetObj || !w.app?.THREE || !w.app?.camera || !w.app?.renderer?.domElement) return null;

          const THREE = w.app.THREE;
          const sharedCallbacks = {
            frameMode: opts.frameMode || w._preferredFrameMode || 'world',
            env: w.env,
            onFrameModeChanged: (fm) => {
              w._preferredFrameMode = fm;
              this._updateMultiSelectionBoxes();
            },
            onStepHierarchy: (dir, curObj) => {
              if (dir === 'up') this._stepSelectionParent(curObj);
              else this._stepSelectionChild(curObj);
            },
            onSelectHierarchyNode: (node) => {
              if (!node) return;
              w._selectedRoomObj = node;
              this._attachManipulatorToObject(node);
            },
            onGroupAction: (curObj) => {
              if (curObj.userData?.isCustomGroup) {
                const next = this._ungroupCustomOrToggleParts(curObj);
                if (next) this._showContextBar({ title: `📦 ${next.userData?.roomPropLabel || next.name || 'Item'}` });
              } else {
                w._pendingGroupSource = curObj;
                if (w._feedbackEl) w._feedbackEl.textContent = '🔗 Click a second object in the 3D scene to group with this one...';
              }
            },
            onMaterialAction: (curObj) => {
              globalThis.MaterialStudio3D?.openDialog(
                { THREE, scene: w.app.scene, camera: w.app.camera, renderer: w.app.renderer, env: w.env },
                curObj
              );
            }
          };

          if (w.workshopScene?._deskTestBlock && targetObj === w.workshopScene._deskTestBlock) {
            return await w.workshopScene.selectWorkshopManipulator('deskBlock', { ...opts, ...sharedCallbacks });
          }
          if (w.workshopScene?._luxoRig?.group && targetObj === w.workshopScene._luxoRig.group) {
            if (opts.lampMode) w.workshopScene._lampControlMode = opts.lampMode;
            return await w.workshopScene.selectWorkshopManipulator('lamp', { ...opts, ...sharedCallbacks });
          }

          let Manip = globalThis.AccuDrawManipulator;
          if (!Manip && w.workshopScene?._ensureAccuDrawManipulatorClass) {
            Manip = await w.workshopScene._ensureAccuDrawManipulatorClass();
          }
          if (!Manip) return null;

          this._detachManipulator();

          const isGearsPlinth = targetObj === w.workshopScene?._gearsPlinthGroup;
          const isFloorHuman = Boolean(targetObj.userData?.humanInstance?._variantKey === 'floor');
          const propId = targetObj.userData?.glbPropId;
          const roomPropId = targetObj.userData?.roomPropId;
          const gi = w._glbInspector;
          const glbEntry = (propId && gi?.entries?.has(propId)) ? gi.entries.get(propId) : null;
          const chairEntry = (propId === 'officechair' || targetObj === gi?.entries?.get('officechair')?.group)
            ? gi?.entries?.get('officechair')
            : null;

          const zWallProps = new Set(['guitar', 'wall_clock', 'nixie_wall_shelf', 'wall_gyro_art', 'wall_chalkboard']);
          const xWallProps = new Set(['left_gauge_cluster', 'wall_dimmer', 'wire_spools']);
          const isWallProp = Boolean(
            zWallProps.has(propId) || zWallProps.has(roomPropId) ||
            xWallProps.has(propId) || xWallProps.has(roomPropId) ||
            targetObj.parent === w.workshopScene?.groups?.backWall ||
            targetObj.parent === w.workshopScene?.groups?.frontWall ||
            targetObj.parent === w.workshopScene?.groups?.leftWall ||
            targetObj.parent === w.workshopScene?.groups?.rightWall
          );

          let defaultPlane = 'top';
          let planeBias = { y: 0.55 };
          if (zWallProps.has(propId) || zWallProps.has(roomPropId) || targetObj.parent === w.workshopScene?.groups?.backWall || targetObj.parent === w.workshopScene?.groups?.frontWall) {
            defaultPlane = 'front';
            planeBias = { z: 0.65 };
          } else if (xWallProps.has(propId) || xWallProps.has(roomPropId) || targetObj.parent === w.workshopScene?.groups?.leftWall || targetObj.parent === w.workshopScene?.groups?.rightWall) {
            defaultPlane = 'side';
            planeBias = { x: 0.65 };
          }

          const label = targetObj.userData?.roomPropLabel || glbEntry?.label || targetObj.name || 'Object';
          const baseMinY = isFloorHuman ? 0.0 : (opts.groundY !== undefined ? opts.groundY : 0.0);
          const gravityAware = !isGearsPlinth && !targetObj.userData?.isSupportSurface && opts.disableGravity !== true;
          const surfaceKind = isWallProp ? 'wall' : 'floor';
          const surfReg = globalThis.SupportSurface3D?.shared || null;
          let dragPrevPos = targetObj.position.clone();

          const syncObjMeta = (obj, fullSave = false) => {
            const pid = obj.userData?.glbPropId;
            if (pid && gi?.entries?.has(pid)) {
              const entry = gi.entries.get(pid);
              const R2D = 180 / Math.PI;
              entry.state.x = obj.position.x;
              entry.state.y = obj.position.y;
              entry.state.z = obj.position.z;
              entry.state.rx = obj.rotation.x * R2D;
              entry.state.ry = obj.rotation.y * R2D;
              entry.state.rz = obj.rotation.z * R2D;
              entry.state.scale = obj.scale.x;
              gi._syncUi?.();
            }
            if (obj.userData?.humanInstance) {
              const h = obj.userData.humanInstance;
              const R2D = 180 / Math.PI;
              h.transformOptions.position = { x: obj.position.x, y: obj.position.y, z: obj.position.z };
              h.transformOptions.orientation = { x: obj.rotation.x * R2D, y: obj.rotation.y * R2D, z: obj.rotation.z * R2D };
              h.transformOptions.scale = obj.scale.x;
              h.gizmo?.refresh?.();
            }
            if (fullSave) {
              this._recordRoomEdit(obj);
            }
          };

          const syncSideEffects = (fullSave = false) => {
            if (isGearsPlinth && w._gearsExhibit?.mountGroup) {
              const dx = targetObj.position.x - dragPrevPos.x;
              const dy = targetObj.position.y - dragPrevPos.y;
              const dz = targetObj.position.z - dragPrevPos.z;
              w._gearsExhibit.mountGroup.position.x += dx;
              w._gearsExhibit.mountGroup.position.y += dy;
              w._gearsExhibit.mountGroup.position.z += dz;
              w._gearsExhibit.mountGroup.rotation.y = targetObj.rotation.y;
              w._gearsExhibit.mountGroup.updateMatrixWorld(true);
            }
            dragPrevPos.copy(targetObj.position);
            syncObjMeta(targetObj, fullSave);
            this._updateMultiSelectionBoxes();
          };

          const extraActions = [
            { id: 'drop', label: isWallProp ? '🧲 Wall Seat' : '⬇ Seat', onClick: (m) => { m.dropToGround(); syncSideEffects(true); } },
            { id: 'zoom', label: '🔍 Zoom', onClick: () => w.flyToObject(targetObj) }
          ];

          if (chairEntry?.chairRig) {
            extraActions.push(
              { id: 'swivel', label: '↺ Swivel +45°', onClick: () => { gi.setChairPose(chairEntry, { swivelDeg: (chairEntry.chairRig.swivelDeg || 0) + 45 }); } },
              { id: 'liftUp', label: '⬆ Seat', onClick: () => { gi.setChairPose(chairEntry, { lift: (chairEntry.chairRig.lift || 0) + 0.05 }); } },
              { id: 'liftDn', label: '⬇ Seat', onClick: () => { gi.setChairPose(chairEntry, { lift: (chairEntry.chairRig.lift || 0) - 0.05 }); } }
            );
          }

          if (Array.isArray(opts.extraActions)) {
            extraActions.push(...opts.extraActions);
          }

          const allowed = ['planeFlip', 'dial', 'scale'];
          const prefMode = allowed.includes(w._preferredManipMode) ? w._preferredManipMode : 'planeFlip';

          w._activeManipulator = Manip.attach({
            THREE,
            scene: w.app.scene,
            camera: w.app.camera,
            domElement: w.app.renderer.domElement,
            renderer: w.app.renderer,
            controls: w.app.controls
          }, targetObj, {
            ...sharedCallbacks,
            mode: prefMode,
            allowedModes: allowed,
            defaultPlane,
            planeBias,
            surfaceKind,
            hitPoint: opts.hitPoint || null,
            multiAxisDial: false,
            handleHitsOnly: false,
            allowBodyDrag: true,
            popToCursorOnDisc: false,
            idleDismissSec: 0,
            discRadius: 0.14,
            dialRadius: 0.22,
            gravityAware,
            topUpOnSurface: gravityAware && surfaceKind !== 'wall',
            supportSurfaceRegistry: surfReg,
            carrySupportedProps: true,
            onCarriedMoved: (carriedObj, fullSave) => syncObjMeta(carriedObj, Boolean(fullSave)),
            keepGrounded: isFloorHuman,
            groundY: baseMinY,
            hierarchyRoot: w.workshopScene?.root || w.app?.scene,
            lastPickedLeaf: w._lastPickedLeafMesh || null,
            showHud: true,
            hudTitle: `🧭 ${label}`,
            extraActions,
            onModeChanged: (m) => { w._preferredManipMode = m; },
            onDragStart: () => {
              dragPrevPos.copy(targetObj.position);
            },
            onDragMove: () => {
              syncSideEffects(false);
            },
            onDragEnd: () => {
              syncSideEffects(true);
            },
            onDismiss: () => {
              if (w._activeManipulator) {
                w._activeManipulator = null;
              }
            }
          });

          return w._activeManipulator;
        }
  restoreAllRoomRotations() {
      const w = this.w;
      if (!w.workshopScene?.root || !w.app?.THREE) return 0;
      let count = 0;
      const gi = w._glbInspector;
      const R2D = 180 / Math.PI;

      w.workshopScene.root.traverse((obj) => {
        const orig = obj.userData?._origRoomTransform;
        if (!orig || !orig.quaternion) return;
        obj.quaternion.copy(orig.quaternion);
        obj.updateMatrixWorld(true);
        count++;

        const propId = obj.userData?.glbPropId;
        if (propId && gi?.entries?.has(propId)) {
          const entry = gi.entries.get(propId);
          entry.state.rx = obj.rotation.x * R2D;
          entry.state.ry = obj.rotation.y * R2D;
          entry.state.rz = obj.rotation.z * R2D;
          gi._syncUi?.();
        }
        if (obj.userData?.humanInstance) {
          const h = obj.userData.humanInstance;
          h.transformOptions.orientation = {
            x: obj.rotation.x * R2D,
            y: obj.rotation.y * R2D,
            z: obj.rotation.z * R2D
          };
          h.gizmo?.refresh?.();
        }
        this._recordRoomEdit(obj);
      });

      if (w.workshopScene?._luxoRig) {
        w.workshopScene.poseLuxoLamp(w.workshopScene._luxoRig.defaults);
      }

      w._activeManipulator?.refreshBounds?.();
      w.workshopScene?._workshopManipulator?.refreshBounds?.();
      if (w._feedbackEl) {
        w._feedbackEl.textContent = `↺ Restored normal rotation on ${count} element(s).`;
      }
      return count;
    }

  _stepSelectionParent(obj) {
        const w = this.w;
        if (!obj || !obj.parent) return null;
        const next = (typeof globalThis.HierarchyGroupKit !== 'undefined')
          ? globalThis.HierarchyGroupKit.stepParent(obj, w.workshopScene?.root)
          : null;
        if (next) {
          w._selectedRoomObj = next;
          this._highlightPickedObject(next);
          this._attachManipulatorToObject(next);
          this._showContextBar({
            title: `📦 ${next.userData?.roomPropLabel || next.name || 'Assembly'}`,
            onZoom: () => w.flyToObject(next),
            onCenter: () => this._showPivotMarker(new w.app.THREE.Box3().setFromObject(next).getCenter(new w.app.THREE.Vector3())),
            midiLabel: '🎛️ Move 3D',
            onMidi: () => w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front')
          });
          if (w._feedbackEl) w._feedbackEl.textContent = `🔼 Selected parent: ${next.userData?.roomPropLabel || next.name}`;
          return next;
        }
        return null;
      }

  _stepSelectionChild(obj) {
        const w = this.w;
        if (!obj) return null;
        const leaf = w._lastPickedLeafMesh || null;
        const next = (typeof globalThis.HierarchyGroupKit !== 'undefined')
          ? globalThis.HierarchyGroupKit.stepChild(obj, leaf)
          : null;
        if (next) {
          w._selectedRoomObj = next;
          this._highlightPickedObject(next);
          this._attachManipulatorToObject(next);
          this._showContextBar({
            title: `📦 ${next.userData?.roomPropLabel || next.name || 'Sub-Part'}`,
            onZoom: () => w.flyToObject(next),
            onCenter: () => this._showPivotMarker(new w.app.THREE.Box3().setFromObject(next).getCenter(new w.app.THREE.Vector3())),
            midiLabel: '🎛️ Move 3D',
            onMidi: () => w.autoSummonMidiForTarget('object', w._djSocketKey || 'gears_front')
          });
          if (w._feedbackEl) w._feedbackEl.textContent = `🔽 Selected sub-item: ${next.userData?.roomPropLabel || next.name}`;
          return next;
        }
        return null;
      }

  restoreAllRoomTransforms() {
          const w = this.w;
          if (!w.workshopScene?.root || !w.app?.THREE) return 0;
          const gi = w._glbInspector;
          const R2D = 180 / Math.PI;

          const syncObjMeta = (obj) => {
            const propId = obj.userData?.glbPropId;
            if (propId && gi?.entries?.has(propId)) {
              const entry = gi.entries.get(propId);
              entry.state.x = obj.position.x;
              entry.state.y = obj.position.y;
              entry.state.z = obj.position.z;
              entry.state.rx = obj.rotation.x * R2D;
              entry.state.ry = obj.rotation.y * R2D;
              entry.state.rz = obj.rotation.z * R2D;
              entry.state.scale = obj.scale.x;
              if (entry.chairRig) {
                gi.setChairPose?.(entry, { swivelDeg: 0, lift: 0 });
              }
              gi._syncUi?.();
            }
            if (obj.userData?.humanInstance) {
              const h = obj.userData.humanInstance;
              h.transformOptions.position = { x: obj.position.x, y: obj.position.y, z: obj.position.z };
              h.transformOptions.orientation = {
                x: obj.rotation.x * R2D,
                y: obj.rotation.y * R2D,
                z: obj.rotation.z * R2D
              };
              h.transformOptions.scale = obj.scale.x;
              h.gizmo?.refresh?.();
            }
          };

          const customGroups = [];
          w.workshopScene.root.traverse((obj) => {
            if (obj.userData?.isCustomGroup) customGroups.push(obj);
          });
          for (const cg of customGroups) {
            this._ungroupCustomOrToggleParts(cg);
          }

          let count = 0;
          if (typeof globalThis.ScenePropKit !== 'undefined') {
            count = globalThis.ScenePropKit.restoreAllDefaultTransforms(w.workshopScene.root, {
              onRestored: syncObjMeta
            });
          } else {
            w.workshopScene.root.traverse((obj) => {
              const orig = obj.userData?._origRoomTransform;
              if (!orig) return;
              if (orig.position) obj.position.copy(orig.position);
              if (orig.quaternion) obj.quaternion.copy(orig.quaternion);
              if (orig.scale) obj.scale.copy(orig.scale);
              obj.updateMatrixWorld(true);
              count++;
              syncObjMeta(obj);
            });
          }

          if (w.workshopScene?._luxoRig) {
            const rig = w.workshopScene._luxoRig;
            rig.group.position.set(-1.60, 0.895, -2.06);
            rig.group.rotation.set(0, 1.15, 0);
            rig.group.scale.set(1, 1, 1);
            rig.group.updateMatrixWorld(true);
            w.workshopScene.poseLuxoLamp(rig.defaults);
            count++;
          }

          if (w.workshopScene?._deskTestBlock) {
            const blk = w.workshopScene._deskTestBlock;
            blk.position.set(0.22, 0.895, -1.80);
            blk.rotation.set(0, 0, 0);
            blk.scale.set(1, 1, 1);
            blk.updateMatrixWorld(true);
            count++;
          }

          if (w._djWrapper && w.workshopScene?.getMountSockets) {
            const socks = w.workshopScene.getMountSockets();
            const sock = socks[w._djSocketKey || 'gears_front'] || socks.gears_front;
            if (sock) {
              w._djWrapper.position.set(sock.pos[0], sock.pos[1], sock.pos[2]);
              w._djWrapper.rotation.set(0, sock.rotY || 0, 0);
              w._djWrapper.scale.set(1, 1, 1);
              w._djWrapper.updateMatrixWorld(true);
              count++;
            }
          }

          if (w._humans) {
            if (w._humans.floor) {
              w._humans.floor.setTransform({ position: { x: 0.25, y: 0.0, z: 0.25 }, orientation: { x: 0, y: -15, z: 0 }, scale: 1.0 });
              w._humans.floor.setPosePreset?.('contrapposto');
              count++;
            }
            if (w._humans.mini) {
              w._humans.mini.setTransform({ position: { x: 0.08, y: 0.76, z: -1.78 }, orientation: { x: 0, y: -10, z: 0 }, scale: 0.28 / 1.72 });
              w._humans.mini.setPosePreset?.('contrapposto');
              count++;
            }
          }

          if (w._gearsExhibit?.isMounted) {
            w._syncGearsTableFit?.();
          }

          w._roomEdits = [];
          try {
            localStorage.removeItem('luno_workshop_room_edits_v1');
          } catch (e) {}

          w._pendingTentative = null;
          this._clearMultiSelection();
          this._detachManipulator();
          this._hideContextBar();
          w._tentativeSnap?.hideReticle?.();
          this._showToast(`↺ Reset all ${count} Workshop objects to original positions & upright orientations.`, { tone: 'success' });
          return count;
        }
  snapshotDefaultRoomTransforms(force = false) {
        const w = this.w;
        if (!w.workshopScene?.root) return 0;
        if (typeof globalThis.ScenePropKit !== 'undefined') {
          return globalThis.ScenePropKit.snapshotDefaultTransforms(w.workshopScene.root, { force });
        }
        let count = 0;
        w.workshopScene.root.traverse((obj) => {
          if (!obj.userData?.isRoomPropRoot && !obj.userData?.glbPropId && !obj.userData?.teacupInstance) return;
          if (force || !obj.userData._origRoomTransform) {
            obj.userData._origRoomTransform = {
              position: obj.position.clone(),
              quaternion: obj.quaternion.clone(),
              scale: obj.scale.clone()
            };
          }
          count++;
        });
        return count;
      }

  async _startAccuDrawMoveFromPoint(targetObj, worldPt) {
        const w = this.w;
        if (!targetObj || !worldPt) return null;
        this._detachManipulator();
        w._selectedRoomObj = targetObj;
        w._accuDrawReturnToOrbitOnCommit = true;

        try {
          const slice = await this._activateAccuDrawObjectTool('moveObj');
          if (slice && w._accuDrawMoveCmd) {
            if (slice.adapter) slice.adapter._contextObject = targetObj;
            if (w._preferredFrameMode === 'local') {
              slice.alignToObject?.(targetObj);
            }
            w._accuDrawMoveCmd.beginFromTentative(targetObj, worldPt);
            if (typeof globalThis.ViewDepth3D !== 'undefined' && w.app?.camera && w.app?.controls) {
              globalThis.ViewDepth3D.setViewDepth(worldPt, { camera: w.app.camera, controls: w.app.controls });
            }
            return slice;
          }
        } catch (err) {
          console.warn('[WorkshopRaycaster] Classic AccuDraw fallback to SmartPlane:', err?.message || err);
        }

        w._accuDrawReturnToOrbitOnCommit = false;
        const m = await this._attachManipulatorToObject(targetObj, { hitPoint: worldPt });
        m?.beginPlaceMode?.();
        return m;
      }
  _showToast(message, opts = {}) {
      const w = this.w;
      if (w._feedbackEl && message) {
        w._feedbackEl.textContent = message;
      }
      if (!w.rootElement) return;

      if (!w._toastEl) {
        const el = makeElement('div', {
          style: {
            position: 'absolute',
            bottom: '64px',
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '6px 14px',
            borderRadius: '999px',
            background: 'rgba(9, 13, 22, 0.94)',
            border: '1.5px solid #00f2fe',
            color: '#e2e8f0',
            fontFamily: 'monospace',
            fontSize: '11px',
            fontWeight: 'bold',
            boxShadow: '0 8px 24px rgba(0,0,0,0.65), 0 0 14px rgba(0,242,254,0.25)',
            backdropFilter: 'blur(8px)',
            zIndex: '36',
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
            maxWidth: 'calc(100% - 32px)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            transition: 'opacity 0.2s ease'
          }
        });
        w.rootElement.appendChild(el);
        w._toastEl = el;
      }

      if (w._toastTimer) {
        clearTimeout(w._toastTimer);
        w._toastTimer = null;
      }

      if (!message) {
        w._toastEl.style.opacity = '0';
        w._toastEl.style.display = 'none';
        return;
      }

      const tone = opts.tone || 'info';
      const colors = {
        info:      { border: '#38bdf8', text: '#e0f2fe' },
        tentative: { border: '#00f2fe', text: '#a5f3fc' },
        accudraw:  { border: '#34d399', text: '#a7f3d0' },
        success:   { border: '#10b981', text: '#6ee7b7' },
        warn:      { border: '#fbbf24', text: '#fde68a' }
      }[tone] || { border: '#38bdf8', text: '#e2e8f0' };

      w._toastEl.style.borderColor = colors.border;
      w._toastEl.style.color = colors.text;
      w._toastEl.textContent = message;
      w._toastEl.style.display = 'block';
      w._toastEl.style.opacity = '1';

      if (!opts.sticky) {
        const ms = opts.durationMs !== undefined ? Number(opts.durationMs) : 2600;
        w._toastTimer = setTimeout(() => {
          if (w._toastEl) {
            w._toastEl.style.opacity = '0';
            setTimeout(() => {
              if (w._toastEl && w._toastEl.style.opacity === '0') {
                w._toastEl.style.display = 'none';
              }
            }, 220);
          }
        }, ms);
      }
    }

  _initWorkshopKeyScope() {
        const w = this.w;
        if (w._workshopKeyScope || typeof globalThis.KeyCommandHandler === 'undefined' || typeof globalThis.PopupBox === 'undefined') {
          return w._workshopKeyScope || null;
        }
        const KCH = globalThis.KeyCommandHandler;
        KCH.init();
        globalThis.PopupBox.init();

        const dom = w.app?.renderer?.domElement;
        const scope = KCH.createScope('workshop_' + Math.random().toString(36).slice(2, 8), {
          container: w.rootElement || dom,
          extraContainers: [dom, w._inlineControlsEl, w.controlsDialog?.element].filter(Boolean),
          requireFocusOrHover: true,
          priority: 10
        });

        const isReady = () => Boolean(
          !w.destroyed &&
          !globalThis.WorkshopDocs?._instance?.isOpen &&
          !(w._accuDrawSlice?.isActive?.())
        );

        const flyOrthoView = (axis) => {
          const cam = w.app?.camera;
          const ctrl = w.app?.controls;
          if (!cam || !ctrl) return;
          const tgt = ctrl.target.clone();
          const dist = Math.max(0.8, Math.min(6.0, cam.position.distanceTo(tgt)));
          let pos;
          if (axis === 'top') pos = [tgt.x, Math.min(4.0, tgt.y + dist), tgt.z + 0.02];
          else if (axis === 'front') pos = [tgt.x, Math.max(0.4, tgt.y), Math.min(2.7, tgt.z + dist)];
          else pos = [Math.min(3.5, tgt.x + dist), Math.max(0.4, tgt.y), tgt.z];
          w._flyCameraTo(pos, tgt, { durationMs: 520 });
        };

        scope.addKeyCommand('top', '', 'camera top view over target', (type) => {
          if (type === 'command') { flyOrthoView('top'); return 'Top View'; }
          if (type === 'queryactive') return isReady();
        });
        scope.addKeyCommand('front', '', 'camera front view', (type) => {
          if (type === 'command') { flyOrthoView('front'); return 'Front View'; }
          if (type === 'queryactive') return isReady();
        });
        scope.addKeyCommand('side', '', 'camera side view', (type) => {
          if (type === 'command') { flyOrthoView('side'); return 'Side View'; }
          if (type === 'queryactive') return isReady();
        });
        scope.addKeyCommand('&inside wide', '', 'wide Workshop view', (type) => {
          if (type === 'command') { w._applyCameraPreset?.('inside-wide'); return 'Inside Wide'; }
          if (type === 'queryactive') return isReady();
        });

        const addCadCmd = (label, desc, toolName) => {
          scope.addKeyCommand('command', label, desc, (type) => {
            if (type === 'command') {
              if (toolName === 'orbit') {
                this._activateAccuDrawObjectTool?.('orbit');
                return 'Orbit Mode';
              }
              (async () => {
                if (typeof w._selectCadTool === 'function') {
                  await w._selectCadTool(toolName);
                } else {
                  const slice = await this._ensureAccuDrawObjectTools();
                  await slice?.setTool?.(toolName);
                }
              })();
              return 'CAD: ' + toolName;
            }
            if (type === 'queryactive') return !w.destroyed && !globalThis.WorkshopDocs?._instance?.isOpen;
          });
        };
        addCadCmd('rectangle', 'CR: Draw Rectangle (AccuDraw)', 'rectangle');
        addCadCmd('linear path', 'CL: Draw SmartLine / Path', 'path');
        addCadCmd('circle', 'CC: Draw Circle', 'circle');
        addCadCmd('arc', 'CA: Draw Arc', 'arc');
        addCadCmd('bezier', 'CB: Draw Bezier Curve', 'curve');
        addCadCmd('ca&psule', 'CP: Draw Capsule', 'capsule');
        addCadCmd('move', 'CM: CAD Move Element', 'move');
        addCadCmd('ro&tate', 'CT: CAD Rotate Element', 'rotate');
        addCadCmd('scale', 'CS: CAD Scale Element', 'scale');
        addCadCmd('delete', 'CD: CAD Delete Element', 'delete');
        addCadCmd('&orbit', 'CO: Exit CAD to View Mode', 'orbit');

        scope.addKeyCommand('&view', '&depth', 'VD: Set view depth pivot', (type) => {
          if (type === 'command') { this.armSetDepth(true); return 'Click 3D point'; }
          if (type === 'queryactive') return isReady();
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
          if (type === 'queryactive') return isReady();
          if (type === 'querystate') return Boolean(w._workshopSettings?.oscillationEnabled);
        });
        scope.addKeyCommand('&view', '&center', 'VC: Fly camera to selected object', (type) => {
          if (type === 'command') {
            if (w._selectedRoomObj) w.flyToObject(w._selectedRoomObj);
            return w._selectedRoomObj ? 'Flying to object' : 'No object selected';
          }
          if (type === 'queryactive') return isReady() && Boolean(w._selectedRoomObj);
        });
        scope.addKeyCommand('&view', '&wide room', 'VW: Reset wide room camera', (type) => {
          if (type === 'command') { w._applyCameraPreset?.('inside-wide'); return 'Inside Wide'; }
          if (type === 'queryactive') return isReady();
        });
        scope.addKeyCommand('&view', '&reset transforms', 'VR: Reset all object transforms', (type) => {
          if (type === 'command') { this.restoreAllRoomTransforms(); return 'Reset All'; }
          if (type === 'queryactive') return isReady();
        });
        scope.addKeyCommand('&view', '&frame mode', 'VF: Cycle shaded/wireframe mode', (type) => {
          if (type === 'command') {
            const modes = ['shaded-edges', 'clay-edges', 'wireframe-dark', 'wireframe-white', 'shaded'];
            const cur = w._workshopSettings.renderMode || 'shaded-edges';
            const next = modes[(modes.indexOf(cur) + 1) % modes.length];
            w._workshopSettings.renderMode = next;
            w._saveSettings();
            w.workshopScene?.setRenderMode(next);
            w._embeddedMachine?.setWorkshopRenderMode(next);
            w._gearsExhibit?.setRenderMode(next);
            return 'Render: ' + next;
          }
          if (type === 'queryactive') return isReady();
        });

        const addExhibit = (sub, desc, fn, stateFn) => {
          scope.addKeyCommand('&exhibits', sub, desc, (type) => {
            if (type === 'command') return fn();
            if (type === 'queryactive') return isReady();
            if (type === 'querystate' && stateFn) return stateFn();
          });
        };
        addExhibit('&gears', 'EG: Toggle Hypoid Gears', () => {
          const next = !(w._gearsExhibit?.isMounted);
          w.toggleGearsExhibit(next);
          w._workshopSettings.gearsEnabled = next;
          w._saveSettings();
          return next ? 'Gears ON' : 'Gears OFF';
        }, () => Boolean(w._gearsExhibit?.isMounted));
        addExhibit('&machine', 'EM: Toggle Pleasure & Pain Rig', () => {
          const next = !w._embeddedMachine;
          w._workshopSettings.machineEnabled = next;
          w._saveSettings();
          if (next) w._mountNeuralMachine(w._feedbackEl);
          else w._unmountNeuralMachine();
          return next ? 'P&P Rig ON' : 'P&P Rig OFF';
        }, () => Boolean(w._embeddedMachine));
        addExhibit('&human', 'EH: Toggle Human Figure', () => {
          const next = !w._humans?.floor;
          w.spawnHuman('floor', next);
          return next ? 'Human ON' : 'Human OFF';
        }, () => Boolean(w._humans?.floor));
        addExhibit('&tree', 'ET: Toggle Holo Christmas Tree', () => {
          const next = !(w.workshopScene?.holoTree);
          w._workshopSettings.christmasTreeEnabled = next;
          w._saveSettings();
          w.workshopScene?.setChristmasTreeEnabled?.(next);
          return next ? 'Holo Tree ON' : 'Holo Tree OFF';
        }, () => Boolean(w.workshopScene?.holoTree));
        addExhibit('&fireplace', 'EF: Toggle Holo Fireplace', () => {
          const next = !(w.workshopScene?.holoFireplace);
          w._workshopSettings.fireplaceEnabled = next;
          w._saveSettings();
          w.workshopScene?.setFireplaceEnabled?.(next);
          return next ? 'Fireplace ON' : 'Fireplace OFF';
        }, () => Boolean(w.workshopScene?.holoFireplace));
        addExhibit('&coffee', 'EC: Toggle Steampunk Coffee Maker', () => {
          const next = !(w.workshopScene?.espressoMachine);
          w._workshopSettings.coffeeMakerEnabled = next;
          w._saveSettings();
          w.workshopScene?.setCoffeeMakerEnabled?.(next);
          return next ? 'Coffee Maker ON' : 'Coffee Maker OFF';
        }, () => Boolean(w.workshopScene?.espressoMachine));
        addExhibit('&joystick / midi', 'EJ: Toggle MIX-101 MIDI + Mic', () => {
          w.setMidiAndMicEnabled();
          return 'Toggled MIDI + Mic';
        }, () => Boolean(w._djController));

        scope.addKeyCommand('&keyboard shortcuts', '', 'show Workshop key commands', (type) => {
          if (type === 'command') {
            if (typeof globalThis.SmartDrawKeys !== 'undefined') {
              globalThis.SmartDrawKeys.showHelpDialog({ domElement: dom, keyScope: scope }, scope);
            } else {
              this._showToast('Shortcuts: T/F/S/I Views • C+R/L/C/A Draw • V+O/D/C/W/R/F View • E+G/M/H/T/F/C Exhibits', { tone: 'info', durationMs: 4200 });
            }
            return null;
          }
          if (type === 'queryactive') return isReady();
        });

        scope.activate();
        w._workshopKeyScope = scope;
        w.cleanupFns.push(() => {
          if (w._workshopKeyScope) {
            w._workshopKeyScope.destroy();
            w._workshopKeyScope = null;
          }
        });
        return scope;
      }
}

globalThis.WorkshopRaycaster = WorkshopRaycaster;
if (typeof window !== 'undefined') window.WorkshopRaycaster = WorkshopRaycaster;
if (typeof module !== 'undefined' && module.exports) module.exports = WorkshopRaycaster;