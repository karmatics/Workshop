/**
 * WorkshopDemoReel — Continuous 7-Act Master Film (114s) on ONE uninterrupted
 * centripetal CatmullRomCurve3 camera glide (zero jumps, zero dead stops!).
 *
 * All hero coordinates dynamically measured against live scene geometry:
 *   - Act 2 Gears: aimed DEAD-ON at measured tooth meshing point [1.13, 1.13, 0.08]
 *   - Act 3 Pleasure & Pain: low-angle dimmed room framing BIG ARCHED WINDOW behind P&P
 *     (Christmas Tree pushed cleanly off-frame to the left!)
 *   - Act 4 Human & Robots: brief Samba groove -> pause & articulate arms via AccuDraw joint gizmo!
 *   - Act 5 The Subway Stage Void: ALL walls/ceiling/floor drop away behind ONLY Piano + alpha-clean Tree!
 *   - Act 6 Black Key Corner Macro: exact front-top-right corner triangular patch (~7cm away!)
 *   - Act 7 AccuDraw / SmartPlane live desk demo -> uninterrupted cutaway finale!
 */
class WorkshopDemoReel {
  static buildTimeline(director) {
    const D = globalThis.WorkshopDemoDirector;
    const pLoc = (lx, ly, lz, fb) => director.localToWorldArr(director.w?.workshopScene?._pianoGroup, lx, ly, lz, fb);
    const getPiano = () => director.w?.workshopScene?.piano;
    const getWs = () => director.w?.workshopScene;
    const getGears = () => director.w?._gearsExhibit?.gearsInstance;

    // Exact measured world targets
    const gearMeshPt = [1.13, 1.13, 0.08];
    const ppTarget = [-1.55, 0.86, 0.45];
    const dancerPos = [0.05, 0.0, 1.42];
    const djSafePos = [2.05, 0.0, 1.48];
    const keyMacro = director.getBlackKeyCornerMacro([56, 61, 66, 54, 58]) || {
      target: pLoc(0.0, 0.668, 0.05, [-2.54, 0.668, -0.32]),
      camA: pLoc(0.055, 0.71, 0.12, [-2.42, 0.71, -0.26]),
      camB: pLoc(-0.048, 0.70, 0.12, [-2.46, 0.70, -0.36])
    };

    const stops = [
      // Act 1 (0-8s): Warm Workshop arrival
      { t: 0,   pos: [2.65, 2.04, 2.15], target: [-0.55, 0.96, -0.35], fov: 52, light: 0.50 },
      { t: 5,   pos: [1.75, 1.56, 1.25], target: [0.95, 1.05, -0.15],  fov: 48, light: 0.42 },
      { t: 8,   pos: [0.85, 1.48, 0.92], target: gearMeshPt,           fov: 42, light: 0.30 },

      // Act 2 (8-20s): Hypoid Gears — elevated macro aimed DEAD-ON at the meshing tooth intersection!
      { t: 10.5, pos: [0.62, 1.44, 0.72], target: gearMeshPt, fov: 36, light: 0.22 },
      { t: 14,   pos: [1.10, 1.40, 0.78], target: gearMeshPt, fov: 32, light: 0.18 },
      { t: 17.5, pos: [1.66, 1.38, 0.62], target: gearMeshPt, fov: 34, light: 0.15 },
      { t: 20,   pos: [0.42, 1.18, 1.38], target: [-0.95, 0.96, 0.45], fov: 46, light: 0.12 },

      // Act 3 (20-40s): Dimmed room, LOW-ANGLE P&P framing the BIG ARCHED WINDOW (Tree off-frame left!)
      { t: 24,  pos: [-2.22, 0.66, 1.98], target: ppTarget,           fov: 48, light: 0.08 },
      { t: 31,  pos: [-2.42, 0.58, 1.84], target: [-1.42, 0.92, 0.32], fov: 46, light: 0.07 },
      { t: 37,  pos: [-1.96, 0.76, 2.08], target: ppTarget,           fov: 48, light: 0.10 },
      { t: 40,  pos: [-0.95, 1.12, 2.48], target: [-0.35, 0.96, 1.05], fov: 50, light: 0.28 },

      // Act 4 (40-58s): Samba groove -> pause & move arms with LIVE AccuDraw joint manipulator!
      { t: 44,  pos: [1.18, 1.36, 2.55],  target: [dancerPos[0], 0.96, dancerPos[2]], fov: 46, light: 0.36 },
      { t: 50,  pos: [0.58, 1.44, 2.38],  target: [dancerPos[0] + 0.12, 1.24, dancerPos[2]], fov: 40, light: 0.38 },
      { t: 55,  pos: [-0.45, 1.42, 2.42], target: [dancerPos[0] + 0.08, 1.22, dancerPos[2]], fov: 40, light: 0.34 },
      { t: 58,  pos: [-1.25, 1.36, 1.85], target: [-1.85, 1.05, 0.25], fov: 48, light: 0.26 },

      // Act 5 (58-82s): FULL-SCREEN "The Subway" Stage Void (walls/ceiling/floor drop away!)
      { t: 61,  pos: pLoc(0.75, 1.36, 1.32, [-1.25, 1.36, 0.18]),  target: pLoc(0.0, 0.88, -0.06, [-2.58, 0.88, -0.34]), fov: 50, light: 0.22 },
      { t: 66,  pos: pLoc(0.68, 1.18, 0.88, [-1.62, 1.18, 0.04]),  target: pLoc(0.0, 0.80, -0.22, [-2.58, 0.80, -0.34]), fov: 52, light: 0.16 },
      { t: 70,  pos: pLoc(0.05, 1.10, 0.98, [-1.58, 1.10, 0.06]),  target: pLoc(0.0, 0.74, -0.78, [-2.58, 0.74, -0.34]), fov: 58, light: 0.14 },
      { t: 74,  pos: pLoc(0.0, 1.98, 0.18, [-2.35, 1.98, -0.24]),  target: pLoc(0.0, 0.68, -0.14, [-2.58, 0.68, -0.34]), fov: 58, light: 0.14 },
      { t: 78,  pos: pLoc(-0.14, 1.06, 0.50, [-2.02, 1.06, -0.04]), target: pLoc(-0.02, 0.78, -0.08, [-2.58, 0.78, -0.34]), fov: 44, light: 0.28 },
      { t: 82,  pos: [djSafePos[0] - 0.58, 1.18, djSafePos[2] + 0.62], target: [djSafePos[0] + 0.08, 0.88, djSafePos[2]], fov: 42, light: 0.36 },

      // Act 6 (82-98s): EXACT Black Key Corner Triangular Patch Macro (~7cm away!)
      { t: 85,  pos: keyMacro.camA, target: keyMacro.target, fov: 32, light: 0.42 },
      { t: 91,  pos: keyMacro.camB, target: keyMacro.target, fov: 28, light: 0.44 },
      { t: 96,  pos: keyMacro.camA, target: keyMacro.target, fov: 34, light: 0.44 },
      { t: 98,  pos: [-1.45, 1.24, 0.25], target: [-1.85, 0.96, -0.85], fov: 46, light: 0.46 },

      // Act 7 (98-114s): AccuDraw / SmartPlane live desk demo -> uninterrupted cutaway finale!
      { t: 103, pos: [0.62, 1.46, -0.82], target: [-0.08, 0.96, -1.80], fov: 44, light: 0.48 },
      { t: 108, pos: [0.22, 1.50, -0.72], target: [-0.14, 0.98, -1.80], fov: 46, light: 0.48 },
      { t: 114, pos: [5.95, 4.95, 5.75],  target: [-0.25, 1.15, -0.45], fov: 50, light: 0.52 }
    ];

    const chapters = [
      {
        id: '01_workshop_arrival',
        label: 'Act 1 • Workshop Arrival',
        title: 'The Cyberpunk Workshop',
        subtitle: 'Restored shelves, espresso bench & Edison lights',
        startSec: 0,
        durationSec: 8,
        onEnter: ({ director: d }) => {
          d.setStageVoidProgress(0);
          d.w.workshopScene?.holoFireplace?.setEnabled?.(true);
          d.w.workshopScene?.holoTree?.setEnabled?.(true);
          d.w.workshopScene?.setDeskLampOn?.(true);
          d.w._gearsExhibit?.gearsInstance?.setTeethOnlyMode?.(false);
          d.w._gearsExhibit?.setRenderMode?.('machined');
          if (d.w._djWrapper) {
            d.w._djWrapper.position.set(djSafePos[0], djSafePos[1], djSafePos[2]);
            d.w._djWrapper.rotation.set(0, -0.68, 0);
            d.w._djWrapper.updateMatrixWorld(true);
          }
        },
        onStep: (info) => { director.stepWorld(info.dtSec, { stepPianoSong: true }); }
      },
      {
        id: '02_gears_mesh_wireframe',
        label: 'Act 2 • Hypoid Gears Mesh',
        title: 'Hypoid Gears • Meshing Teeth',
        subtitle: 'Wireframe teeth-only orbit locked on the exact tooth mesh',
        startSec: 8,
        durationSec: 12,
        onEnter: ({ director: d }) => {
          const g = getGears();
          g?.setTeethOnlyMode?.(true);
          g?.setRenderMode?.('isomesh');
          d.w._gearsExhibit?.setSpeed?.(0.85);
        },
        onStep: (info) => { director.stepWorld(info.dtSec, { stepPianoSong: true }); },
        onExit: () => {
          getGears()?.setTeethOnlyMode?.(false);
          getGears()?.setRenderMode?.('machined');
        }
      },
      {
        id: '03_pleasure_and_pain',
        label: 'Act 3 • Pleasure & Pain (Window)',
        title: 'Pleasure & Pain Neural Rig',
        subtitle: 'Dim low-angle shot framing the Big Arched Window behind',
        startSec: 20,
        durationSec: 20,
        onEnter: ({ director: d }) => {
          d._ppPulseTimer = 0;
          d.w._embeddedMachine?.triggerHighlightSequence?.();
          d.w.workshopScene?.triggerTeslaBurst?.(3.2);
        },
        onStep: (info) => {
          director.stepPleasureAndPainActivity(info.dtSec);
          director.stepWorld(info.dtSec, { stepPianoSong: true });
        }
      },
      {
        id: '04_human_samba_and_accudraw',
        label: 'Act 4 • Samba + Arm AccuDraw',
        title: 'Human & Robot • Samba + AccuDraw Rig',
        subtitle: 'Dance groove → live AccuDraw joint manipulation on the arm',
        startSec: 40,
        durationSec: 18,
        onEnter: async ({ director: d }) => {
          d._armManipStarted = false;
          d._swappedToBot = false;
          const h = await d.ensureSambaDancing();
          if (h) {
            if (h.fbxExplorer) h.fbxExplorer.followRootMotion = false;
            h.setTransform?.({ position: { x: dancerPos[0], y: 0.0, z: dancerPos[2] }, orientation: { x: 0, y: -15, z: 0 }, scale: 1.0 });
          }
          await d.w.setHumanFigure?.('sculpted').catch(() => {});
        },
        onStep: async (info) => {
          const u = info.u;
          const h = director.w._humans?.floor;
          if (u < 0.38) {
            // Lively Samba groove pinned on stage
            if (h?.rootGroup) { h.rootGroup.position.x = dancerPos[0]; h.rootGroup.position.z = dancerPos[2]; }
          } else {
            // Pause dance and attach AccuDraw manipulator right onto rightShoulder / rightElbow!
            if (!director._armManipStarted) {
              director._armManipStarted = true;
              if (h?.fbxExplorer) h.fbxExplorer.setControlMode?.('poseHuman');
              h?.setPosePreset?.('neutral');
              h?.selectJoint?.('rightShoulder');
            }
            if (u > 0.70 && !director._swappedToBot) {
              director._swappedToBot = true;
              await director.w.setHumanFigure?.('highpolyBot').catch(() => {});
              h?.selectJoint?.('rightElbow');
            }
            // Smoothly articulate arm joints so viewer sees AccuDraw ring & limb moving together!
            const phase = (u - 0.38) / 0.62;
            const wave = Math.sin(phase * Math.PI * 2);
            if (h?.pose?.rightShoulder) {
              h.pose.rightShoulder.flex = 45 + wave * 55;
              h.pose.rightShoulder.abduct = 35 + Math.cos(phase * Math.PI * 2) * 35;
            }
            if (h?.pose?.rightElbow) {
              h.pose.rightElbow.flex = 38 + Math.max(0, wave) * 65;
            }
            if (h?.pose?.leftShoulder) {
              h.pose.leftShoulder.flex = 20 - wave * 28;
            }
            h?.applyPose?.();
            h?.gizmo?.refresh?.();
            director.w._updateHumanJointGizmo?.();
          }
          director.stepWorld(info.dtSec, { stepPianoSong: true });
        },
        onExit: ({ director: d }) => {
          d.w._humans?.floor?.deselectJoint?.();
        }
      },
      {
        id: '05_glowtunes_subway',
        label: 'Act 5 • The Subway (Stage Void)',
        title: 'GlowTunes • Chappell Roan — The Subway',
        subtitle: 'Walls, ceiling & floor drop away • Alpha-clean sparkles over video',
        startSec: 58,
        durationSec: 24,
        onEnter: ({ director: d }) => {
          const p = getPiano();
          if (p) {
            p.setRainbowKeys?.('pastel');
            p.setFxMode?.('neon');
            p.setFxIntensity?.(1.1);
            p.setFlowAngleDeg?.(0, true);
          }
          d.w.workshopScene?.holoStand?.setExhibit?.('tree')?.catch?.(() => {});
          d.seekSongFraction(0.55);
          d.setSongSplit(true, 'smart');
          d.setSongTranspose(0);
          d.pulsePianoPanelControl('play', { lit: true, line1: 'SUBWAY', line2: 'PASTEL' });
        },
        onStep: (info) => {
          const u = info.u;
          const p = getPiano();
          let voidP = 0;
          if (u >= 0.08 && u < 0.22) voidP = D.seg(u, 0.08, 0.22);
          else if (u >= 0.22 && u < 0.80) voidP = 1;
          else if (u >= 0.80 && u < 0.94) voidP = 1 - D.seg(u, 0.80, 0.94);
          director.setStageVoidProgress(voidP, { showLiveYouTube: true });

          if (p) {
            if (u < 0.12) p.setFlowAngleDeg(0, false);
            else if (u < 0.26) p.setFlowAngleDeg(8, false);
            else if (u < 0.68) p.setFlowAngleDeg(D.lerp(8, 82, D.seg(u, 0.26, 0.46)), false);
            else p.setFlowAngleDeg(12, false);
            director._songMeta.flowDeg = p.fallingNotes?.flowAngleDeg || 0;
          }
          if (u >= 0.48 && u < 0.68 && p) {
            p.setFxMode?.('sparkles');
            director._songMeta.fxMode = 'sparkles';
          }
          if (u >= 0.72 && u < 0.85) {
            director.pulsePianoPanelControl('loop', { lit: true, highlight: true, line1: 'SPLIT ON', line2: 'LH+RH' });
            director.setSongTranspose(Math.min(4, Math.floor(((u - 0.72) / 0.13) * 4) + 1));
          } else if (u >= 0.85) {
            director.pulsePianoPanelControl('loop', { highlight: false });
            director.w._pulseDj3DControl?.('jogA', { value: 0.5 + 0.4 * Math.sin(u * Math.PI * 10) });
          }
          director.stepWorld(info.dtSec, { stepPianoSong: true });
        },
        onExit: ({ director: d }) => {
          d.setStageVoidProgress(0);
          d.setSongTranspose(0);
          d.pulsePianoPanelControl('loop', { highlight: false });
        }
      },
      {
        id: '06_piano_black_key_sculpt',
        label: 'Act 6 • Black Key Corner Patch',
        title: 'Black Key Triangular Corner Patch',
        subtitle: 'Exact corner macro: triangles, Beziers, control points & morph',
        startSec: 82,
        durationSec: 16,
        onEnter: ({ director: d }) => {
          const p = getPiano();
          if (!p) return;
          d._origKeyDims = { ...p.dimensions };
          p.fallingNotes?.setEnabled?.(false);
          p.setKeyDebugOptions?.({
            showOuterShape: true,
            showSurface: true,
            showTriangles: true,
            showBeziers: true,
            showTrueArcs: true,
            coloredSurfaces: true
          });
          d._lastKeySculptT = -1;
        },
        onStep: (info) => {
          const p = getPiano();
          if (p && d._origKeyDims && Math.abs(info.tSec - d._lastKeySculptT) >= 0.08) {
            d._lastKeySculptT = info.tSec;
            const w = Math.sin(info.u * Math.PI * 2);
            const w2 = Math.cos(info.u * Math.PI * 2);
            const o = d._origKeyDims;
            p.dimensions.triCenterBulge = (o.triCenterBulge ?? 0) + w * 0.14;
            p.dimensions.triShiftX = (o.triShiftX ?? 0) + w * 0.04;
            p.dimensions.triShiftY = (o.triShiftY ?? 0) + w2 * 0.05;
            p.dimensions.frontTaper = Math.max(0.02, (o.frontTaper ?? 0.08) + w * 0.055);
            p.dimensions.topBulgeOuter = (o.topBulgeOuter ?? 0) + w2 * 0.06;
            p.setKeyDebugOptions?.({
              showOuterShape: true,
              showSurface: true,
              showTriangles: true,
              showBeziers: true,
              showTrueArcs: true,
              coloredSurfaces: true
            });
          }
          director.stepWorld(info.dtSec, { stepPianoSong: false });
        },
        onExit: ({ director: d }) => {
          const p = getPiano();
          if (p && d._origKeyDims) {
            Object.assign(p.dimensions, d._origKeyDims);
            p.setKeyDebugOptions?.({
              showOuterShape: false,
              showSurface: true,
              showTriangles: false,
              showBeziers: false,
              showTrueArcs: false,
              coloredSurfaces: false
            });
            p.fallingNotes?.setEnabled?.(true);
            d._origKeyDims = null;
          }
        }
      },
      {
        id: '07_accudraw_finale',
        label: 'Act 7 • AccuDraw & Finale',
        title: 'AccuDraw & SmartPlane in 3D',
        subtitle: 'Surface slide, plane flip, float, local frame & rim dial spin',
        startSec: 98,
        durationSec: 16,
        onEnter: ({ director: d }) => {
          const block = getWs()?._deskTestBlock;
          const interactor = d.w._raycaster?._interactor;
          if (block && interactor) {
            d._accudrawOrig = { pos: block.position.clone(), quat: block.quaternion.clone(), scale: block.scale.clone() };
            d._accudrawManip = interactor.attachManipulator(block, { showHud: false, frameMode: 'world', defaultPlane: 'top', discRadius: 0.11, dialRadius: 0.17 });
            d._accudrawPhase = 0;
          }
        },
        onStep: (info) => {
          const u = info.u;
          const block = getWs()?._deskTestBlock;
          const manip = director._accudrawManip;
          const orig = director._accudrawOrig;
          if (block && orig) {
            if (u < 0.24) {
              const t = D.smoother(u / 0.24);
              block.position.set(orig.pos.x - t * 0.42, orig.pos.y, orig.pos.z + Math.sin(t * Math.PI) * 0.10);
            } else if (u < 0.44) {
              if (director._accudrawPhase < 1) { director._accudrawPhase = 1; manip?.planeFlipper?.flipNextPlane?.(); }
              const t = D.smoother((u - 0.24) / 0.20);
              block.position.set(orig.pos.x - 0.42, orig.pos.y + Math.sin(t * Math.PI) * 0.26, orig.pos.z);
            } else if (u < 0.62) {
              if (director._accudrawPhase < 2) { director._accudrawPhase = 2; manip?.frame?.setFrameMode?.('local'); manip?.setMode?.('dial'); }
              const t = D.smoother((u - 0.44) / 0.18);
              block.position.set(orig.pos.x - 0.42 + t * 0.42, orig.pos.y, orig.pos.z);
              block.rotation.y = t * Math.PI * 1.5;
            } else if (u < 0.72) {
              if (director._accudrawPhase < 3) { director._accudrawPhase = 3; manip?.setMode?.('planeFlip'); manip?.dropToGround?.(); }
            } else if (director._accudrawPhase < 4) {
              director._accudrawPhase = 4;
              director.w._raycaster?._interactor?.detachManipulator?.();
              director._accudrawManip = null;
            }
            block.updateMatrixWorld(true);
            manip?.refreshBounds?.();
          }
          director.stepWorld(info.dtSec, { stepPianoSong: true });
        },
        onExit: ({ director: d }) => {
          const block = getWs()?._deskTestBlock;
          if (block && d._accudrawOrig) {
            block.position.copy(d._accudrawOrig.pos);
            block.quaternion.copy(d._accudrawOrig.quat);
            block.scale.copy(d._accudrawOrig.scale);
            block.updateMatrixWorld(true);
          }
          d.w._raycaster?._interactor?.detachManipulator?.();
          d._accudrawManip = null;
        }
      }
    ];

    return { chapters, stops };
  }

  static buildChapters(director) {
    return WorkshopDemoReel.buildTimeline(director).chapters;
  }
}

globalThis.WorkshopDemoReel = WorkshopDemoReel;
if (typeof window !== 'undefined') window.WorkshopDemoReel = WorkshopDemoReel;
if (typeof module !== 'undefined' && module.exports) module.exports = WorkshopDemoReel;