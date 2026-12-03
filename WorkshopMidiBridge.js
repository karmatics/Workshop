// ============================================================================
// WorkshopMidiBridge - Extracted MIX-101 3D/2D MIDI Routing, Stand & Inspector
// ============================================================================
class WorkshopMidiBridge {
  constructor(workshop) {
    this.w = workshop;
    this._dj2dMethodsHooked = false;
  }

  getControllableTargets() {
    const w = this.w;
    const teacups = Array.isArray(w.workshopScene?.teacups) ? w.workshopScene.teacups : [];
    return {
      lights: {
        label: 'Room Lights & Atmosphere',
        controls: ['lightLevel', 'studioLights', 'luxoLamp', 'teslaBurst', 'fanSpeed', 'hologramSpeed']
      },
      gears: {
        label: 'Hypoid Differential Gears',
        mounted: Boolean(w._gearsExhibit?.isMounted),
        controls: ['speed', 'reverse', 'motorOn', 'jogAngle', 'offset', 'shaftAngleDeg', 'pinionTeeth', 'ringTeeth']
      },
      machine: {
        label: 'Pleasure & Pain Machine',
        mounted: Boolean(w._embeddedMachine),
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
    const w = this.w;
    const v = Number(value);

    if (targetId === 'lights' && w.workshopScene) {
      if (controlName === 'lightLevel') {
        const lvl = Math.max(0, Math.min(1.5, v));
        w._workshopSettings.lightLevel = lvl;
        w.setWorkshopLightLevel(lvl);
        if (w.workshopScene._dimmerKnobMesh) w.workshopScene._dimmerKnobMesh.rotation.x = lvl * 1.8;
      } else if (controlName === 'studioLights') {
        w.setStudioLightsEnabled(Boolean(value));
      } else if (controlName === 'luxoLamp') {
        w.workshopScene.setDeskLampOn?.(Boolean(value));
      } else if (controlName === 'teslaBurst') {
        w.workshopScene.triggerTeslaBurst?.(v > 0 ? v : 4.5);
      } else if (controlName === 'fanSpeed') {
        w.workshopScene._exhaustFanSpeed = Math.max(0, Math.min(12, v));
      } else if (controlName === 'hologramSpeed') {
        w.workshopScene._holoSpinSpeed = Math.max(-6, Math.min(6, v));
      }
      return true;
    }

    if (targetId === 'gears' && w._gearsExhibit?.isMounted) {
      const g = w._gearsExhibit;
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

    if (targetId === 'machine' && w._embeddedMachine) {
      if (controlName === 'jogYaw') w.rotateMachine(v);
      else if (controlName === 'yaw') w.setMachineYaw(v);
      else if (controlName === 'reward' && value) w._embeddedMachine.rewardPunish(true);
      else if (controlName === 'punish' && value) w._embeddedMachine.rewardPunish(false);
      else if (controlName === 'fire' && value) w._embeddedMachine.triggerHighlightSequence();
      return true;
    }

    if (targetId === 'teacup' && Array.isArray(w.workshopScene?.teacups) && w.workshopScene.teacups.length > 0) {
      const idx = Math.max(0, Math.min(w.workshopScene.teacups.length - 1, opts.cupIndex || 0));
      const tc = w.workshopScene.teacups[idx];
      if (!tc) return false;
      if (controlName === 'jogYaw') {
        const obj = tc.getObject3D?.();
        if (obj) obj.rotation.y += v;
      } else if (controlName === 'hue' && w.app?.THREE) {
        const col = new w.app.THREE.Color().setHSL(((v % 1) + 1) % 1, 0.85, 0.45);
        tc.setParams({ color: '#' + col.getHexString() });
      } else {
        tc.setParams({ [controlName]: v });
      }
      return true;
    }

    if (targetId === 'workshop') {
      if (controlName === 'fov' && w.app?.camera) {
        w._workshopSettings.fov = Math.max(35, Math.min(75, v));
        w.app.camera.fov = w._workshopSettings.fov;
        w.app.camera.updateProjectionMatrix();
      } else if (controlName === 'oscillationRadius') {
        w._workshopSettings.oscillationRadius = Math.max(0.01, Math.min(0.35, v));
      } else if (controlName === 'oscillationSpeed') {
        w._workshopSettings.oscillationSpeed = Math.max(0.1, Math.min(2.5, v));
      }
      return true;
    }

    return false;
  }

  _getTargetControlProfiles() {
    const w = this.w;
    w._customTargetColors = w._customTargetColors || {};
    const tgt = w._djTargetId || 'gears';

    if (w._controlRouter?.hasAdapter(tgt)) {
      const res = w._controlRouter.getProfileAndColors(tgt, w._customTargetColors, {
        workshop: w
      });
      if (res) return { profile: res.profile, colorMap: res.colorMap };
    }

    const h = w._activeHuman;
    const { jName, jMeta, slots } = this._getHumanAxisSlots(h);
    const jLabel = jMeta?.label || jName;
    const fmtSlot = (slot) => {
      if (!slot.axis) return '(unused on joint)';
      const cur = h?.pose?.[jName]?.[slot.axis.key];
      return `${slot.axis.label}${cur !== undefined ? ` (${Math.round(cur)}°)` : ''}`;
    };

    const spdTxt = `${this._getEncoderSpeed().toFixed(2)}x`;
    const closestHumanAx = this._getHumanViewClosestAxis(h);
    const objMoveAxes = this._getObjectMoveAxes(w._selectedRoomObj);
    const isStandSel = Boolean(w._selectedRoomObj && w._selectedRoomObj === w._djWrapper && w._djStand);
    const objLabel = w._selectedRoomObj?.userData?.roomPropLabel || w._selectedRoomObj?.name || 'Click Any 3D Object';
    const moveModeTag = (objMoveAxes?.mode || 'view-radial') === 'view-radial' ? 'View-Radial' : 'World-XYZ';

    const objectProfile = {
      label: `Move (${moveModeTag}): ${objLabel}`,
      items: [
        { id: 'enc1',       label: `Enc 1 → ${objMoveAxes?.labels?.enc1 || 'Move L/R'}`,     color: '#ef4444' },
        { id: 'encLoad',    label: `Enc Load → ${objMoveAxes?.labels?.encLoad || 'Push/Pull'}`, color: '#22c55e' },
        { id: 'enc2',       label: isStandSel ? `Enc 2 → Stand Height (${Number(w._workshopSettings?.djStandHeight ?? 0.78).toFixed(2)}m)` : `Enc 2 → ${objMoveAxes?.labels?.enc2 || 'Height'}`, color: '#3b82f6' },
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
    const custom = w._customTargetColors[tgt] || {};
    const colorMap = {};
    prof.items.forEach((it) => {
      colorMap[it.id] = custom[it.id] || it.color;
    });
    return { profile: prof, colorMap };
  }

  _syncTargetColorsAndIndicators() {
    const w = this.w;
    const { profile, colorMap } = this._getTargetControlProfiles();
    const labelsMap = {};
    profile.items.forEach((it) => { labelsMap[it.id] = it.label; });
    if (w._djController) {
      w._djController.setControlColors(colorMap, labelsMap, profile.label);
      if (w._controlRouter?.hasAdapter(w._djTargetId) && !w._syncingRouterOutputs) {
        w._syncingRouterOutputs = true;
        try {
          w._controlRouter.syncToController(w._djTargetId, w._djController, { workshop: w });
        } finally {
          w._syncingRouterOutputs = false;
        }
      }
    }
    w._renderDjColorLegend?.(profile, colorMap);
    this._updateTargetIndicators(colorMap);
    this._syncDj2DSurface();
  }

  _ensureTargetIndicators() {
    const w = this.w;
    if (w._targetIndicatorGroup || !w.app?.THREE || !w.workshopScene?.root) return;
    const THREE = w.app.THREE;

    const root = new THREE.Group();
    root.name = 'WorkshopTargetIndicators';
    root.raycast = () => {};

    const makeCircleGroup = (r, tube, withArrows = true) => {
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff8c00,
        transparent: true,
        opacity: 0.62,
        toneMapped: false
      });
      const torus = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 10, 48), mat);
      torus.raycast = () => {};
      g.add(torus);

      if (withArrows) {
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          const tick = new THREE.Mesh(new THREE.BoxGeometry(tube * 2.1, tube * 4.0, tube * 2.1), mat);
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

    w._gearRingIndicator = makeCircleGroup(0.31, 0.006, true);
    w._gearRingIndicator.rotation.y = Math.PI / 2;
    w._gearPinionIndicator = makeCircleGroup(0.135, 0.005, true);
    w._machineYawIndicator = makeCircleGroup(0.55, 0.007, true);
    w._machineYawIndicator.rotation.x = Math.PI / 2;
    w._teacupIndicator = makeCircleGroup(0.12, 0.0045, true);
    w._teacupIndicator.rotation.x = Math.PI / 2;
    w._dimmerIndicator = makeCircleGroup(0.10, 0.004, false);
    w._dimmerIndicator.rotation.y = Math.PI / 2;
    w._droneIndicator = makeCircleGroup(0.21, 0.005, true);
    w._droneIndicator.rotation.x = Math.PI / 2;

    root.add(
      w._gearRingIndicator,
      w._gearPinionIndicator,
      w._machineYawIndicator,
      w._teacupIndicator,
      w._dimmerIndicator,
      w._droneIndicator
    );
    w.workshopScene.root.add(root);
    w._targetIndicatorGroup = root;
  }

  _updateTargetIndicators(colorMap = null) {
    const w = this.w;
    this._ensureTargetIndicators();
    if (!w._targetIndicatorGroup) return;

    const cMap = colorMap || this._getTargetControlProfiles().colorMap;
    const jogColor = cMap.jog || '#ff8c00';

    const all = [
      w._gearRingIndicator,
      w._gearPinionIndicator,
      w._machineYawIndicator,
      w._teacupIndicator,
      w._dimmerIndicator,
      w._droneIndicator
    ];
    all.forEach((g) => { if (g) g.visible = false; });

    if (!w._djController) {
      this._syncDj2DSurface();
      return;
    }
    const target = w._djTargetId || 'gears';
    const THREE = w.app.THREE;

    if (target === 'gears' && w._gearsExhibit?.isMounted && w._gearsExhibit.gearsInstance) {
      const gearsInst = w._gearsExhibit.gearsInstance;
      const part = w._gearsJogPart || 'ring';
      if (part === 'ring' && gearsInst.ringGearGroup) {
        const wp = new THREE.Vector3();
        gearsInst.ringGearGroup.getWorldPosition(wp);
        const quat = new THREE.Quaternion();
        gearsInst.ringGearGroup.getWorldQuaternion(quat);
        w._gearRingIndicator.position.copy(wp);
        const localFront = new THREE.Vector3(-0.08, 0, 0).applyQuaternion(quat);
        w._gearRingIndicator.position.add(localFront);
        w._gearRingIndicator.quaternion.copy(quat);
        w._gearRingIndicator.rotateY(Math.PI / 2);
        w._gearRingIndicator.userData.mat.color.set(jogColor);
        w._gearRingIndicator.visible = true;
      } else if (gearsInst.pinionGroup) {
        const wp = new THREE.Vector3();
        gearsInst.pinionGroup.getWorldPosition(wp);
        const quat = new THREE.Quaternion();
        gearsInst.pinionGroup.getWorldQuaternion(quat);
        w._gearPinionIndicator.position.copy(wp);
        const localFront = new THREE.Vector3(0, 0, 0.24).applyQuaternion(quat);
        w._gearPinionIndicator.position.add(localFront);
        w._gearPinionIndicator.quaternion.copy(quat);
        w._gearPinionIndicator.userData.mat.color.set(cMap.pflB || jogColor);
        w._gearPinionIndicator.visible = true;
      }
    } else if (target === 'machine' && w._embeddedMachine?.machineRoot) {
      const mp = w._embeddedMachine.machineRoot.position;
      w._machineYawIndicator.position.set(mp.x, 0.56, mp.z);
      w._machineYawIndicator.rotation.z = -(w._embeddedMachine.machineRoot.rotation.y || 0);
      w._machineYawIndicator.userData.mat.color.set(jogColor);
      w._machineYawIndicator.visible = true;
    } else if (target === 'teacup' && Array.isArray(w.workshopScene?.teacups) && w.workshopScene.teacups.length > 0) {
      const idx = (w._djCupIdx || 0) % w.workshopScene.teacups.length;
      const cupObj = w.workshopScene.teacups[idx]?.getObject3D?.();
      if (cupObj) {
        const wp = new THREE.Vector3();
        cupObj.getWorldPosition(wp);
        w._teacupIndicator.position.set(wp.x, wp.y + 0.015, wp.z);
        w._teacupIndicator.rotation.z = -(cupObj.rotation.y || 0);
        w._teacupIndicator.userData.mat.color.set(jogColor);
        w._teacupIndicator.visible = true;
      }
    } else if (target === 'lights' && w.workshopScene?._dimmerKnobMesh) {
      const wp = new THREE.Vector3();
      w.workshopScene._dimmerKnobMesh.getWorldPosition(wp);
      w._dimmerIndicator.position.set(wp.x - 0.03, wp.y, wp.z);
      w._dimmerIndicator.userData.mat.color.set(cMap.faderA || jogColor);
      w._dimmerIndicator.visible = true;
    } else if (target === 'drone' && w._workshopDrone) {
      w._droneIndicator.position.copy(w._workshopDrone.group.position);
      w._droneIndicator.position.y -= 0.04;
      w._droneIndicator.rotation.z = -(w._workshopDrone.group.rotation.y || 0);
      w._droneIndicator.userData.mat.color.set(jogColor);
      w._droneIndicator.visible = true;
    }

    if (target === 'object' || target === 'prop') {
      w._updateObjectAxisGizmo();
    }
    this._syncDj2DSurface();
  }

  async spawnDjController(socketKey = null, targetId = null, opts = {}) {
    const w = this.w;
    if (!w.workshopScene || !w.app?.THREE) return null;
    const THREE = w.app.THREE;
    await this._ensureDjControllerClass();

    const sockets = w.workshopScene.getMountSockets();
    const chosenSocketKey = socketKey || w._djSocketKey || 'gears_front';
    const sock = sockets[chosenSocketKey] || sockets.gears_front;
    w._djSocketKey = chosenSocketKey;
    w._djTargetId = targetId || w._djTargetId || sock.defaultTarget || 'gears';

    if (w._djTargetId === 'drone') {
      w._ensureDroneBuilt();
    }

    await this.unmountDjController(true);

    if (chosenSocketKey === 'console_stand' && w._embeddedMachine) {
      w._swappedOutConsole = true;
      if (w._embeddedMachine.setConsoleEnabled) {
        await w._embeddedMachine.setConsoleEnabled(false);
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
      if (Array.isArray(w._roomEdits)) {
        w._roomEdits = w._roomEdits.filter((r) => r.id !== 'WorkshopDjControllerWrapper');
        try { localStorage.setItem('luno_workshop_room_edits_v1', JSON.stringify(w._roomEdits)); } catch (e) {}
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

    w.workshopScene.root.add(wrapper);
    w._djWrapper = wrapper;
    if (!w._selectedRoomObj) {
      w._selectedRoomObj = wrapper;
    }

    let ctrlParent = wrapper;
    let ctrlPos = [0, 0, 0];
    let tiltX = 0;

    const wantPairedMic = w._workshopSettings.micAutoSpawn !== false || w._micSocketKey === 'next_to_midi' || Boolean(w._microphone3D);
    if (sock.useStand) {
      const builtStand = this._buildControllerStand(THREE, wantPairedMic);
      wrapper.add(builtStand.stand);
      w._djStand = builtStand.stand;
      ctrlParent = builtStand.trayGrp;
      ctrlPos = [0, 0.002, 0];
      tiltX = 0;
    }

    const desiredMode = w._midiViewMode || w._workshopSettings.midiViewMode || '3d';
    const dj = globalThis.DjController.mountInto(THREE, ctrlParent, {
      position: ctrlPos,
      scale: 0.018,
      tiltX,
      mode: desiredMode,
      overlayContainer: w.rootElement,
      midiEnabled: w._djMidiListen !== false,
      env: w.env,
      onStatusChange: (msg) => {
        if (w._feedbackEl) w._feedbackEl.textContent = `🎛️ ${msg}`;
        if (w._djStatusEl) w._djStatusEl.textContent = msg;
      },
      onModeChange: (nextMode) => {
        w._midiViewMode = nextMode;
        w._workshopSettings.midiViewMode = nextMode;
        w._saveSettings();
        if (w._djWrapper) w._djWrapper.visible = (nextMode !== '2d');
        w._syncDjUiState?.();
      },
      onControlEvent: (evt) => this._routeDjControlEvent(evt)
    });

    w._djController = dj;
    if (desiredMode === '2d') {
      wrapper.visible = false;
    }
    this._syncTargetColorsAndIndicators();

    if (wantPairedMic && (w._microphone3D || w._micSocketKey === 'next_to_midi' || sock.useStand)) {
      await w.spawnMicrophone('next_to_midi');
    }

    w._syncDjUiState?.();
    if (w._feedbackEl) {
      w._feedbackEl.textContent = `MIX-101 ready (${desiredMode.toUpperCase()} • ${w._djMidiListen !== false ? 'Web MIDI ON' : 'Web MIDI paused'}) — hold any control + move hardware to bind.`;
    }
    return dj;
  }

  async unmountDjController(keepSwapState = false) {
    const w = this.w;
    if (w._djController) {
      try { w._djController.destroyEmbedded(); } catch (e) {}
      w._djController = null;
    }
    if (w._djStand) {
      (w._djStand.userData._disposables || []).forEach((d) => { try { d.dispose(); } catch (e) {} });
      w._djStand = null;
    }
    if (w._djWrapper && w._djWrapper.parent) {
      w._djWrapper.parent.remove(w._djWrapper);
      w._djWrapper = null;
    }
    if (!keepSwapState && w._micSocketKey === 'next_to_midi') {
      w.unmountMicrophone(false);
    }
    if (!keepSwapState && w._swappedOutConsole) {
      w._swappedOutConsole = false;
      if (w._workshopSettings.consoleEnabled !== false && w._embeddedMachine?.setConsoleEnabled) {
        await w._embeddedMachine.setConsoleEnabled(true);
        w._repositionMachineConsole();
      }
    }
    this._updateTargetIndicators();
    w._syncDjUiState?.();
  }

  _routeDjControlEvent(evt) {
    const w = this.w;
    if (!evt) return;
    if (!w._djLastControlValues) w._djLastControlValues = new Map();
    const target = w._djTargetId || 'gears';
    const { controlId, value, delta, active } = evt;

    if (w._djController?.viewMode !== '2d') {
      this._pulseDj3DControl(controlId, evt);
    }

    if (value !== undefined && Number.isFinite(Number(value))) {
      w._djLastControlValues.set(controlId, Number(value));
    }

    const btnOverrides = this._getButtonActionOverrides();
    if (btnOverrides[controlId] && btnOverrides[controlId] !== 'auto') {
      if (this._runCustomButtonAction(btnOverrides[controlId])) return;
    }

    if (controlId === 'select') {
      const order = ['human', 'lamp', 'chair', 'object', 'gears', 'machine', 'teacup', 'lights', 'view', 'drone'];
      const normTarget = target === 'prop' ? 'object' : target;
      const nextIdx = (order.indexOf(normTarget) + 1) % order.length;
      w._djTargetId = order[nextIdx];
      if (w._djTargetId === 'drone') w._ensureDroneBuilt();
      if (w._djTargetId === 'human' && !w._activeHuman) w.spawnHuman('floor', true);
      if (w._djTargetId === 'object' && !w._selectedRoomObj) w._selectedRoomObj = w._djWrapper || null;
      this._syncTargetColorsAndIndicators();
      w._updateHumanJointGizmo();
      w._updateObjectAxisGizmo();
      w._syncDjUiState?.();
      if (w._feedbackEl) w._feedbackEl.textContent = `🎛️ MIX-101 Target → ${w._djTargetId.toUpperCase()}`;
      return;
    }

    if (controlId === 'sync') {
      this._runCustomButtonAction('toggleViewMode');
      return;
    }

    if (w._controlRouter?.hasAdapter(target)) {
      const handled = w._controlRouter.routeEvent(target, evt, {
        workshop: w,
        getSpeed: () => this._getEncoderSpeed()
      });
      if (handled) {
        this._syncTargetColorsAndIndicators();
        return;
      }
    }

    const hslHex = (h01) => {
      const c = new w.app.THREE.Color().setHSL(((h01 % 1) + 1) % 1, 0.85, 0.52);
      return '#' + c.getHexString();
    };

    const moveObjInSpace = (obj, ctrlId, dVal, val01) => {
      const THREE = w.app.THREE;
      const gi = w._glbInspector;
      const speed = this._getEncoderSpeed();
      const propId = obj.userData?.glbPropId;
      const glbEntry = (propId && gi?.entries?.has(propId)) ? gi.entries.get(propId) : null;
      const isGearsPlinth = obj === w.workshopScene?._gearsPlinthGroup;

      if (ctrlId === 'enc2' && obj === w._djWrapper && w._djStand) {
        const curH = Number(w._workshopSettings?.djStandHeight ?? 0.78);
        const nextH = this.setDjStandHeight(curH + (-dVal) * 0.16 * speed);
        if (w._feedbackEl) w._feedbackEl.textContent = `🎛️ Stand Height: ${nextH.toFixed(2)}m (Controller + Mic)`;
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
          if (isGearsPlinth && w._gearsExhibit?.mountGroup) {
            w._gearsExhibit.mountGroup.position.x += dx;
            w._gearsExhibit.mountGroup.position.y += actualDy;
            w._gearsExhibit.mountGroup.position.z += dz;
            w._gearsExhibit.mountGroup.updateMatrixWorld(true);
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
        if (isGearsPlinth && w._gearsExhibit?.mountGroup) {
          w._syncGearsTableFit();
        }
        syncRotToGlb();
      } else if (ctrlId === 'crossfader') {
        obj.rotation.y = (val01 - 0.5) * Math.PI * 2;
        obj.updateMatrixWorld(true);
        if (isGearsPlinth && w._gearsExhibit?.mountGroup) {
          w._syncGearsTableFit();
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
          if (isGearsPlinth && w._gearsExhibit?.mountGroup) {
            w._syncGearsTableFit();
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
      w._recordRoomEdit(obj);
      w._updateObjectAxisGizmo();
    };

    if (target === 'object' || target === 'prop') {
      if (controlId === 'faderA') {
        w._encoderSpeedScale = value;
        if (w._feedbackEl) w._feedbackEl.textContent = `⚡ Encoder Speed: ${this._getEncoderSpeed().toFixed(2)}x`;
        return;
      }
      if (controlId === 'fx2') {
        this._toggleObjectMoveMode();
        return;
      }

      const gi = w._glbInspector;
      const allGlb = gi?._getAllEntries?.() || [];
      if ((controlId === 'pflA' || controlId === 'pflB') && allGlb.length > 0 && gi) {
        const curEntry = gi._getActiveEntry?.();
        const curIdx = curEntry ? Math.max(0, allGlb.findIndex((e) => e.id === curEntry.id)) : 0;
        const nextIdx = (curIdx + (controlId === 'pflB' ? 1 : allGlb.length - 1)) % allGlb.length;
        gi.activeId = allGlb[nextIdx].id;
        w._selectedRoomObj = allGlb[nextIdx].group;
        gi._syncUi?.();
        this._syncTargetColorsAndIndicators();
        w._updateObjectAxisGizmo();
        if (w._feedbackEl) w._feedbackEl.textContent = `📦 Selected: ${allGlb[nextIdx].label}`;
        return;
      }
      if (controlId === 'fx1' && gi) {
        gi.openDialog(w.env);
        return;
      }

      const obj = w._selectedRoomObj || gi?._getActiveEntry?.()?.group || w._djWrapper;
      if (!obj) return;
      w._selectedRoomObj = obj;

      moveObjInSpace(obj, controlId, delta, value);
      const lbl = obj.userData?.roomPropLabel || obj.name || 'Object';
      if (w._feedbackEl && obj !== w._djWrapper) {
        w._feedbackEl.textContent = `📦 ${lbl}: (${obj.position.x.toFixed(2)}, ${obj.position.y.toFixed(2)}, ${obj.position.z.toFixed(2)})`;
      }
      return;
    }

    if (target === 'human') {
      const h = w._activeHuman;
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
        w._encoderSpeedScale = value;
        if (w._feedbackEl) w._feedbackEl.textContent = `⚡ Human Speed: ${this._getEncoderSpeed().toFixed(2)}x`;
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
        w.setHumanFigure();
      } else if (controlId === 'fx1') {
        w.toggleHumanDance();
      } else if (controlId === 'fx2' && w._humans) {
        w._activeHuman = (h._variantKey === 'floor' && w._humans.mini) ? w._humans.mini : (w._humans.floor || h);
        this._syncTargetColorsAndIndicators();
      } else if (controlId === 'cue') {
        h.setPosePreset('neutral');
      }

      w._updateHumanJointGizmo();
      const curPose = h.pose?.[h.selectedJoint] || {};
      const readout = axes.map((ax) => `${ax.key}:${Math.round(curPose[ax.key] || 0)}°`).join(' ');
      if (w._feedbackEl) {
        w._feedbackEl.textContent = `🧍 ${h.selectedJoint} [${readout}]${jogLabel}`;
      }
      return;
    }

    if (target === 'gears') {
      const g = w._gearsExhibit;
      const gearsInst = g?.gearsInstance;

      if (controlId === 'pflA') {
        w._gearsJogPart = 'ring';
        this._updateTargetIndicators();
        if (w._feedbackEl) w._feedbackEl.textContent = '⚙️ Jog coupled to LARGE RING GEAR (bidirectional)';
        return;
      }
      if (controlId === 'pflB') {
        w._gearsJogPart = 'pinion';
        this._updateTargetIndicators();
        if (w._feedbackEl) w._feedbackEl.textContent = '⚙️ Jog coupled to SMALL PINION GEAR (bidirectional)';
        return;
      }

      if (!g?.isMounted) return;

      const updateGearsDebounced = (patch) => {
        if (gearsInst && typeof gearsInst.updateGearParams === 'function') {
          gearsInst.updateGearParams(patch, { debounceMs: 45 });
        } else {
          g.updateGearParams?.(patch);
        }
        setTimeout(() => w._syncGearsUiFromInstance?.(), 60);
      };

      if (controlId === 'jog' && gearsInst) {
        if (!gearsInst.isPaused) g.setMotorEnabled(false);
        const part = w._gearsJogPart || 'ring';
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
        w._workshopSettings.gearsRenderMode = next;
        w._syncGearsUiFromInstance?.();
      } else if (controlId === 'faderA') {
        g.setSpeed(value * 1.5);
      } else if (controlId === 'faderB') {
        updateGearsDebounced({ offset: 0.10 + value * 0.44 });
      } else if (controlId === 'crossfader') {
        updateGearsDebounced({ shaftAngleDeg: Math.round(70 + value * 40) });
      } else if (controlId === 'gainA') {
        gearsInst?.setMaterialSettings?.({ ringColor: hslHex(value) });
        w._syncGearsUiFromInstance?.();
      } else if (controlId === 'hiA') {
        gearsInst?.setMaterialSettings?.({ pinionColor: hslHex(value) });
        w._syncGearsUiFromInstance?.();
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
        w._syncGearsUiFromInstance?.();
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
        w.setConsoleIncluded(!w._workshopSettings.consoleEnabled);
      } else if (controlId === 'fx2') {
        w.setMachineYaw(0);
        this._updateTargetIndicators();
      } else if (controlId === 'faderA' && w._embeddedMachine && w.workshopScene) {
        const val = 0.20 + value * 0.50;
        w._workshopSettings.machineScale = val;
        const placement = w.workshopScene.buildMachineCradle('floor-pedestal', val, w._embeddedMachine._getFrameDims());
        w._embeddedMachine.setMountTransform([placement.x, placement.y, placement.z], placement.scale);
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
        const next = Math.max(0, Math.min(1.5, Number(w._workshopSettings.lightLevel ?? 0.45) - delta * 0.35));
        this.applyControlValue('lights', 'lightLevel', next);
      } else if (controlId === 'play') {
        this.applyControlValue('lights', 'luxoLamp', Boolean(active));
      } else if (controlId === 'cue') {
        this.applyControlValue('lights', 'teslaBurst', 4.5);
      } else if (controlId === 'ab') {
        w.workshopScene?.setTeslaContinuous?.(Boolean(active));
      } else if (controlId === 'fx1') {
        this.applyControlValue('lights', 'studioLights', Boolean(active));
      } else if (controlId === 'fx2') {
        const modes = ['shaded-edges', 'clay-edges', 'wireframe-dark', 'wireframe-white', 'shaded'];
        const cur = w._workshopSettings.renderMode || 'shaded-edges';
        const next = modes[(modes.indexOf(cur) + 1) % modes.length];
        w._workshopSettings.renderMode = next;
        w.workshopScene?.setRenderMode(next);
        w._embeddedMachine?.setWorkshopRenderMode(next);
      }
      return;
    }

    if (target === 'teacup') {
      const cups = w.workshopScene?.teacups || [];
      if (cups.length === 0) return;
      w._djCupIdx = w._djCupIdx || 0;
      const opt = { cupIndex: w._djCupIdx % cups.length };
      const cupObj = cups[opt.cupIndex]?.getObject3D?.();

      if (controlId === 'faderA') {
        w._encoderSpeedScale = value;
        if (w._feedbackEl) w._feedbackEl.textContent = `⚡ Cup Move Speed: ${this._getEncoderSpeed().toFixed(2)}x`;
      } else if (controlId === 'enc1' || controlId === 'encLoad' || controlId === 'enc2') {
        if (cupObj) {
          w._selectedRoomObj = cupObj;
          moveObjInSpace(cupObj, controlId, delta, value);
        }
      } else if (controlId === 'pflA' || controlId === 'pflB') {
        w._djCupIdx = (w._djCupIdx + (controlId === 'pflB' ? 1 : cups.length - 1)) % cups.length;
        w._selectedRoomObj = cups[w._djCupIdx]?.getObject3D?.() || w._selectedRoomObj;
        this._updateTargetIndicators();
        w._updateObjectAxisGizmo();
        if (w._feedbackEl) w._feedbackEl.textContent = `☕ Selected ${cups[w._djCupIdx].title}`;
      } else if (controlId === 'jog') {
        this.applyControlValue('teacup', 'jogYaw', -delta * 2.0, opt);
        if (cupObj) w._recordRoomEdit(cupObj);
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
      const THREE = w.app.THREE;
      const cam = w.app?.camera;
      const ctrl = w.app?.controls;
      if (!cam || !ctrl) return;

      if (controlId === 'faderA') {
        w._encoderSpeedScale = value;
        if (w._feedbackEl) w._feedbackEl.textContent = `🚶 Walk Speed: ${this._getEncoderSpeed().toFixed(2)}x`;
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
        w._workshopSettings.oscillationEnabled = Boolean(active);
        w._saveSettings();
      } else if (controlId === 'cue') {
        w._applyCameraPreset?.('inside-wide');
      } else if (controlId === 'ab') {
        w.armSetDepth?.(true);
      }
      return;
    }

    if (target === 'drone') {
      const d = w._ensureDroneBuilt();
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
        if (!d.fpvActive) w._applyCameraPreset?.(w._workshopSettings.cameraPreset || 'inside-wide');
        if (w._feedbackEl) w._feedbackEl.textContent = d.fpvActive ? '🚁 Drone FPV Camera ON' : '🚁 Drone FPV Camera OFF';
      } else if (controlId === 'cue') {
        d.group.position.copy(d.homePos);
        d.yaw = 0;
        d.velForward = d.velUp = d.velStrafe = 0;
        d.fpvActive = false;
        w._djController?.setControlValue('faderA', 0.5);
        w._djController?.setControlValue('faderB', 0.5);
        w._djController?.setControlValue('crossfader', 0.5);
        if (w._feedbackEl) w._feedbackEl.textContent = '🚁 Drone returned to landing pad';
      }
      this._updateTargetIndicators();
    }
  }

  _buildMidiAndMicSection(feedback) {
    const w = this.w;
    const btnStyle = {
      padding: '4px 6px', fontSize: '10px', fontWeight: 'bold', cursor: 'pointer',
      background: '#161b22', color: '#e2e8f0', border: '1px solid #30363d', borderRadius: '4px'
    };

    const socketSel = makeElement('select', {
      style: { width: '100%', background: '#0d1117', color: '#93c5fd', border: '1px solid #30363d', borderRadius: '4px', padding: '3px 5px', fontSize: '10.5px', fontFamily: 'monospace' },
      onchange: async (e) => {
        w._djSocketKey = e.target.value;
        const sock = w.workshopScene?.getMountSockets()?.[w._djSocketKey];
        if (sock?.defaultTarget && !w._djTargetLocked) {
          w._djTargetId = sock.defaultTarget;
          targetSel.value = w._djTargetId;
        }
        if (w._djController) await this.spawnDjController(w._djSocketKey, w._djTargetId);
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
        w._djTargetId = e.target.value;
        w._djTargetLocked = true;
        if (w._djTargetId === 'drone') w._ensureDroneBuilt();
        if (w._djTargetId === 'human' && !w._activeHuman) await w.spawnHuman('floor', true);
        if (w._djTargetId === 'lamp' || w._djTargetId === 'chair') await this._ensureControlRouter();
        if (w._djTargetId === 'view' && w._djController) {
          w._djController.setControlValue('faderA', 0.5);
          w._djController.setControlValue('faderB', 0.5);
          w._djController.setControlValue('crossfader', 0.5);
        }
        this._syncTargetColorsAndIndicators();
        w._updateHumanJointGizmo();
        w._syncDjUiState();
        if (feedback) feedback.textContent = `MIX-101 routed → ${w._djTargetId}`;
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
      type: 'checkbox', id: 'wsMidiAutoSummonChk', checked: w._workshopSettings.midiAutoSummon !== false,
      onchange: async () => {
        w._workshopSettings.midiAutoSummon = autoSummonChk.checked;
        w._saveSettings();
        if (autoSummonChk.checked && !w._djController) {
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
        if (!w._djController) await this.spawnDjController(socketSel.value, targetSel.value);
        if (w._djController?.viewMode === '2d') await this.setMidiViewMode('3d');
        if (w._djWrapper) w.flyToObject(w._djWrapper, { cameraHint: { dir: [-0.25, 0.85, 0.85], distance: 0.95 } });
      }
    }, '🎯');

    const initStandH = Number(w._workshopSettings.djStandHeight ?? 0.78);
    const standHeightVal = makeElement('span', { style: { color: '#fbbf24', fontFamily: 'monospace', fontSize: '10px' } }, `${initStandH.toFixed(2)}m`);
    const standHeightSlider = makeElement('input', {
      type: 'range', min: '0.45', max: '1.32', step: '0.02', value: String(initStandH),
      style: { flex: '1', cursor: 'pointer', accentColor: '#fbbf24' },
      oninput: (e) => this.setDjStandHeight(parseFloat(e.target.value))
    });
    w._standHeightUi = { slider: standHeightSlider, label: standHeightVal };

    const midiListenChk = makeElement('input', {
      type: 'checkbox', id: 'wsMix101MidiChk', checked: w._djMidiListen !== false,
      onchange: async () => {
        w._djMidiListen = midiListenChk.checked;
        w._workshopSettings.midiListen = w._djMidiListen;
        w._saveSettings();
        if (!w._djController && w._djMidiListen) {
          await this.spawnDjController(socketSel.value, targetSel.value);
        }
        await w._djController?.setMidiEnabled(w._djMidiListen);
      }
    });

    const btnClearMidi = makeElement('button', {
      style: { ...btnStyle, fontSize: '9.5px', padding: '2px 5px', color: '#fca5a5' },
      onclick: () => w._djController?.midi?.clearBindings()
    }, 'Clear');

    const djStatusEl = makeElement('div', {
      style: { fontSize: '9.5px', fontFamily: 'monospace', color: '#84cc16' }
    }, 'Click a Human limb, Lamp, Chair, or Gear to route MIX-101!');
    w._djStatusEl = djStatusEl;

    const colorLegend = makeElement('div', {
      style: { display: 'flex', flexDirection: 'column', gap: '2px', padding: '4px', background: '#090e17', borderRadius: '4px', border: '1px solid #1e293b' }
    });

    w._renderDjColorLegend = (profile, colorMap) => {
      colorLegend.innerHTML = '';
      const tgt = w._djTargetId || 'gears';
      profile.items.forEach((it) => {
        const hex = colorMap[it.id] || it.color;
        const pick = makeElement('input', {
          type: 'color', value: hex,
          style: { width: '18px', height: '14px', border: 'none', padding: '0', background: 'none', cursor: 'pointer' },
          oninput: (e) => {
            w._customTargetColors = w._customTargetColors || {};
            w._customTargetColors[tgt] = w._customTargetColors[tgt] || {};
            w._customTargetColors[tgt][it.id] = e.target.value;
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
        if (!w._microphone3D) await w.spawnMicrophone(w._djStand ? 'next_to_midi' : 'operator_desk');
        w._microphone3D?.openDialog(w.env);
      }
    }, '🎙️ Dictate / Voice');

    const btnMidiDebug = makeElement('button', {
      style: { ...btnStyle, flex: '1', color: '#fbbf24' },
      onclick: () => w._djController?.openMidiDebugDialog?.()
    }, '🔬 MIDI Debug');

    w._syncDjUiState = () => {
      const hasAny = Boolean(w._djController || w._microphone3D);
      const is2d = (w._djController?.viewMode || w._midiViewMode) === '2d';
      btnMountPair.textContent = hasAny ? '✕ Hide Both' : '🎛️+🎙️ Show Both';
      btnMode2d3d.textContent = is2d ? '🧊 3D Stand' : '🎛️ 2D SVG';
      if (w._quickNavRefs?.svg2dBtn) {
        w._quickNavRefs.svg2dBtn.textContent = is2d ? '🧊 3D MIDI' : '🎛️ 2D SVG';
        w._quickNavRefs.svg2dBtn.style.background = is2d ? '#00f2fe' : '#0c2238';
        w._quickNavRefs.svg2dBtn.style.color = is2d ? '#050811' : '#00f2fe';
      }
      if (w._djTargetId && targetSel.value !== w._djTargetId) targetSel.value = w._djTargetId;
      if (w._djSocketKey && socketSel.value !== w._djSocketKey) socketSel.value = w._djSocketKey;
    };

    const { profile, colorMap } = this._getTargetControlProfiles();
    w._renderDjColorLegend(profile, colorMap);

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

  async _ensureDjControllerClass() {
    const w = this.w;
    const loadScript = (url) =>
      new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = url;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('Failed to load ' + url));
        document.head.appendChild(s);
      });

    if (typeof globalThis.PlaneDrag3D === 'undefined') {
      await loadScript(w._resolveCrossAppUrl('Library/PlaneDrag3D.js')).catch(() => {});
    }
    if (typeof globalThis.DjController === 'undefined') {
      await loadScript(w._resolveCrossAppUrl('DjController/src/DjController.js'));
    }
    return globalThis.DjController;
  }

  _buildControllerStand(THREE, hasMicNext = false) {
    const w = this.w;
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
    const trayY = Math.max(0.45, Math.min(1.32, Number(w._workshopSettings?.djStandHeight ?? 0.78)));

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

  _openDjInspectorDialog() {
    const w = this.w;
    if (w._djDialog?.element && document.body.contains(w._djDialog.element)) {
      w._djDialog.bringToFront?.();
      return w._djDialog;
    }
    if (typeof UITools === 'undefined') return null;

    this._ensureDj2DHooks();

    const wrap = makeElement('div', {
      style: { display: 'flex', flexDirection: 'column', gap: '8px', color: '#cbd5e1', fontSize: '11px', fontFamily: 'monospace' }
    });

    const status = makeElement('div', {
      style: { padding: '6px', background: '#090e17', border: '1px solid #1e293b', borderRadius: '4px', color: '#84cc16' }
    }, w._djStatusEl?.textContent || 'Hold any 3D/2D control + move hardware to bind.');

    const curTarget = w._djTargetId === 'prop' ? 'object' : (w._djTargetId || 'gears');
    const targetSel = makeElement('select', {
      style: { width: '100%', background: '#0d1117', color: '#84cc16', border: '1px solid #30363d', borderRadius: '4px', padding: '5px', fontSize: '11px', fontFamily: 'monospace' },
      onchange: async (e) => {
        await this.autoSummonMidiForTarget(e.target.value, w._djSocketKey);
        renderLegend();
        this._syncDj2DSurface();
      }
    }, [
      ['object', 'Target: Move Object 3D (Enc 1/Load/2)'],
      ['gears', 'Target: Hypoid Gears'],
      ['human', 'Target: Human Joints (Sliders + Jog)'],
      ['lamp', 'Target: Red Luxo Lamp'],
      ['chair', 'Target: Office Chair'],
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
      checked: Boolean(w._djMidiListen),
      onchange: async () => {
        w._djMidiListen = midiChk.checked;
        w._workshopSettings.midiListen = w._djMidiListen;
        w._saveSettings();
        await w._djController?.setMidiEnabled?.(w._djMidiListen);
        status.textContent = w._djMidiListen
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
      const tgt = w._djTargetId === 'prop' ? 'object' : (w._djTargetId || 'gears');
      legendBox.appendChild(makeElement('div', { style: { color: '#7dd3fc', fontWeight: 'bold', marginBottom: '2px' } }, profile.label));
      profile.items.forEach((it) => {
        const pick = makeElement('input', {
          type: 'color',
          value: colorMap[it.id] || it.color,
          style: { width: '20px', height: '16px', border: 'none', background: 'none', cursor: 'pointer' },
          oninput: (e) => {
            w._customTargetColors = w._customTargetColors || {};
            w._customTargetColors[tgt] = w._customTargetColors[tgt] || {};
            w._customTargetColors[tgt][it.id] = e.target.value;
            this._syncTargetColorsAndIndicators();
            w._djSurface2D?.setControlColor(it.id, e.target.value);
          }
        });
        legendBox.appendChild(makeElement('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
          pick,
          makeElement('span', {}, it.label)
        ]));
      });
    };
    w._djDialogTargetSel = targetSel;
    w._djDialogRenderLegend = renderLegend;
    renderLegend();

    const overrides = this._getButtonActionOverrides();
    const catalog = this._getButtonActionCatalog();
    const btnIds = [
      ['play', 'Play'], ['cue', 'Cue'], ['ab', 'A / B'],
      ['fx1', 'FX 1'], ['fx2', 'FX 2'], ['pflA', 'PFL A'],
      ['pflB', 'PFL B'], ['sync', 'Sync'], ['select', 'Select']
    ];
    const btnAssignList = makeElement('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px', paddingTop: '5px' } });
    btnIds.forEach(([bId, bLbl]) => {
      const sel = makeElement('select', {
        style: { flex: '1', background: '#0d1117', color: '#e2e8f0', border: '1px solid #30363d', borderRadius: '4px', padding: '3px', fontSize: '10px', fontFamily: 'monospace' },
        onchange: (e) => {
          overrides[bId] = e.target.value;
          try { localStorage.setItem('luno_workshop_btn_actions_v1', JSON.stringify(overrides)); } catch (err) {}
          this._syncDj2DSurface();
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
        onclick: () => this.setMidiViewMode('2d')
      }, '🎛️ Pop Out 2D'),
      makeElement('button', {
        style: { flex: '1', padding: '5px', background: '#1a1730', color: '#fbbf24', border: '1px solid #f59e0b66', borderRadius: '4px', cursor: 'pointer', fontFamily: 'monospace' },
        onclick: () => w._djController?.openMidiDebugDialog?.()
      }, '🔬 MIDI Debug'),
      makeElement('button', {
        style: { flex: '1', padding: '5px', background: '#0f2d38', color: '#38bdf8', border: '1px solid #38bdf866', borderRadius: '4px', cursor: 'pointer', fontFamily: 'monospace' },
        onclick: () => { if (w._djWrapper) w.flyToObject(w._djWrapper, { cameraHint: { dir: [-0.25, 0.85, 0.85], distance: 0.85 } }); }
      }, '🔍 Zoom 3D'),
      makeElement('button', {
        style: { flex: '1', padding: '5px', background: '#2b1b1d', color: '#fca5a5', border: '1px solid #7f1d1d', borderRadius: '4px', cursor: 'pointer', fontFamily: 'monospace' },
        onclick: () => { w._djController?.midi?.clearBindings(); status.textContent = 'Cleared saved MIDI bindings.'; }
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

    w._djDialog = UITools.makeDialog({
      env: w.env,
      title: '🎛️ DJ-Tech MIX-101 Controller (2D + 3D)',
      contentElement: wrap,
      size: [430, 660],
      position: [Math.max(220, window.innerWidth - 450), 50],
      transparent: true,
      onClose: () => {
        if (dlgSurface) {
          w._djSurfaces2D?.delete(dlgSurface);
          if (w._djSurface2D === dlgSurface) w._djSurface2D = null;
          dlgSurface.destroy();
        }
        w._djDialogTargetSel = null;
        w._djDialogRenderLegend = null;
        w._djDialog = null;
      }
    });

    dlgSurface = this.mountDj2DSurface(surfaceHost);
    return w._djDialog;
  }

  _getEncoderSpeed() {
    const s = this.w._encoderSpeedScale !== undefined ? Number(this.w._encoderSpeedScale) : 0.72;
    return 0.08 * Math.pow(37.5, Math.max(0, Math.min(1, s)));
  }

  _getHumanViewClosestAxis(h) {
    const w = this.w;
    if (!h || !h.selectedJoint || !w.app?.camera || !w.app?.THREE) return null;
    const THREE = w.app.THREE;
    const jName = h.selectedJoint;
    const jMeta = globalThis.HumanPresets?.JOINT_LIMITS?.[jName];
    const jAxes = jMeta?.axes || [];
    if (!jAxes.length) return null;

    const camDir = new THREE.Vector3();
    w.app.camera.getWorldDirection(camDir);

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

  _getObjectMoveAxes(obj) {
    const w = this.w;
    const THREE = w.app?.THREE;
    if (!THREE) return null;
    const mode = w._objMoveMode || 'view-radial';

    if (mode === 'world-xyz' || !w.app?.camera || !obj) {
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

    const camPos = w.app.camera.position;
    const upY = new THREE.Vector3(0, 1, 0);

    const camDir = new THREE.Vector3();
    w.app.camera.getWorldDirection(camDir);
    const centerFwdXZ = new THREE.Vector3(camDir.x, 0, camDir.z);
    if (centerFwdXZ.lengthSq() < 1e-4) centerFwdXZ.set(0, 0, -1);
    centerFwdXZ.normalize();
    const viewRightXZ = new THREE.Vector3().crossVectors(centerFwdXZ, upY).normalize();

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
    const w = this.w;
    const cur = w._objMoveMode || 'view-radial';
    w._objMoveMode = forceMode || (cur === 'view-radial' ? 'world-xyz' : 'view-radial');
    this._syncTargetColorsAndIndicators();
    w._updateObjectAxisGizmo();
    if (w._feedbackEl) {
      w._feedbackEl.textContent = w._objMoveMode === 'view-radial'
        ? '🧭 Encoder Mode: View-Perspective (L/R, Camera Away/Closer, Height)'
        : '🧭 Encoder Mode: World XYZ (X, Z, Height Y)';
    }
    return w._objMoveMode;
  }

  async scootMidiControllerToObject(targetObj = null) {
    const w = this.w;
    if (!w.app?.THREE || !w.app?.camera || !w.app?.controls || !w.workshopScene) return false;
    const THREE = w.app.THREE;

    if (!w._djController || !w._djStand) {
      await this.spawnDjController('gears_front', w._djTargetId || 'object', { resetPos: true });
    }
    if (!w._djWrapper) return false;

    let obj = targetObj || w._selectedRoomObj;
    if (!obj && w.workshopScene?.root) {
      const rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(0, 0), w.app.camera);
      const hits = rc.intersectObject(w.workshopScene.root, true)
        .filter((h) => h.object?.isMesh && w._isAncestryVisible(h.object) && !h.object.userData?.isGlass);
      const hit = hits.find((h) => h.object.parent !== w.workshopScene.groups?.floor);
      if (hit) {
        obj = w._resolveRoomObjectTarget(hit.object);
        w._selectedRoomObj = obj;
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
      objPos.copy(w.app.controls.target);
    }

    const camPos = w.app.camera.position.clone();
    const fwdXZ = new THREE.Vector3(objPos.x - camPos.x, 0, objPos.z - camPos.z);
    if (fwdXZ.lengthSq() < 1e-4) {
      const dir = new THREE.Vector3();
      w.app.camera.getWorldDirection(dir);
      fwdXZ.set(dir.x, 0, dir.z);
    }
    if (fwdXZ.lengthSq() < 1e-4) fwdXZ.set(0, 0, -1);
    fwdXZ.normalize();

    const rightXZ = new THREE.Vector3().crossVectors(fwdXZ, new THREE.Vector3(0, 1, 0)).normalize();

    const standClearance = objRadiusXZ + 0.30;
    const sideBias = objPos.y < 0.72 ? -0.18 : 0.0;
    const standPos = new THREE.Vector3(objPos.x, 0, objPos.z)
      .addScaledVector(fwdXZ, -standClearance)
      .addScaledVector(rightXZ, sideBias);

    standPos.x = Math.max(-3.15, Math.min(3.15, standPos.x));
    standPos.z = Math.max(-2.45, Math.min(2.45, standPos.z));
    standPos.y = 0;

    const trayPos = new THREE.Vector3(standPos.x, 0.78, standPos.z);
    const camBackFromStand = Math.max(0.95, camPos.distanceTo(trayPos));
    const desiredCamPos = new THREE.Vector3(standPos.x, 0, standPos.z)
      .addScaledVector(fwdXZ, -camBackFromStand);

    const minCamY = objPos.y < 0.72 ? Math.max(1.68, objPos.y + 1.15) : Math.max(1.42, objPos.y + 0.52);
    desiredCamPos.y = Math.max(minCamY, Math.min(3.60, Math.max(camPos.y, minCamY)));
    desiredCamPos.x = Math.max(-3.45, Math.min(3.45, desiredCamPos.x));
    desiredCamPos.z = Math.max(-2.65, Math.min(2.65, desiredCamPos.z));

    const frameTarget = trayPos.clone().lerp(objPos, 0.52);
    const endYaw = Math.atan2(desiredCamPos.x - standPos.x, desiredCamPos.z - standPos.z);

    w._djScootAnim = {
      elapsed: 0,
      duration: 0.55,
      startPos: w._djWrapper.position.clone(),
      endPos: standPos,
      startYaw: w._djWrapper.rotation.y || 0,
      endYaw
    };

    w._flyCameraTo(desiredCamPos, frameTarget, { durationMs: 650 });
    this._syncTargetColorsAndIndicators();

    if (w._feedbackEl) {
      w._feedbackEl.textContent = '🎛️ MIX-101 scooted between you and the object — front face aimed at camera!';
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
    const w = this.w;
    if (!w._buttonActionOverrides) {
      try {
        const raw = localStorage.getItem('luno_workshop_btn_actions_v1');
        w._buttonActionOverrides = raw ? JSON.parse(raw) : {};
      } catch (e) {
        w._buttonActionOverrides = {};
      }
    }
    return w._buttonActionOverrides;
  }

  _runCustomButtonAction(actionId) {
    const w = this.w;
    if (!actionId || actionId === 'auto') return false;
    if (actionId === 'toggle2DSvg') {
      this.toggleMidiViewMode();
      return true;
    }
    if (actionId === 'toggleViewMode') {
      if (w._djTargetId === 'view') {
        this.autoSummonMidiForTarget(w._prevNonViewTarget || 'object', w._djSocketKey);
      } else {
        w._prevNonViewTarget = w._djTargetId || 'object';
        this.autoSummonMidiForTarget('view', w._djSocketKey);
      }
      if (w._quickNavRefs?.viewModeBtn) {
        const isV = w._djTargetId === 'view';
        w._quickNavRefs.viewModeBtn.style.background = isV ? '#00f2fe' : '#172554';
        w._quickNavRefs.viewModeBtn.style.color = isV ? '#050811' : '#93c5fd';
        w._quickNavRefs.viewModeBtn.textContent = isV ? '👁️ View: ON' : '👁️ View';
      }
      return true;
    }
    if (actionId === 'bringMidiHere') {
      this.scootMidiControllerToObject(w._selectedRoomObj);
      return true;
    }
    if (actionId === 'toggleMoveSpace') {
      this._toggleObjectMoveMode();
      return true;
    }
    if (actionId === 'resetWalkView') {
      w._applyCameraPreset?.('inside-wide');
      return true;
    }
    if (actionId === 'dropToFloor') {
      const obj = w._selectedRoomObj;
      if (obj && w.app?.THREE) {
        const THREE = w.app.THREE;
        const box = new THREE.Box3().setFromObject(obj);
        if (!box.isEmpty()) {
          const dy = -box.min.y;
          const gi = w._glbInspector;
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
            if (obj === w.workshopScene?._gearsPlinthGroup && w._gearsExhibit?.mountGroup) {
              w._gearsExhibit.mountGroup.position.y += dy;
              w._gearsExhibit.mountGroup.updateMatrixWorld(true);
            }
          }
          w._recordRoomEdit(obj);
          w._updateObjectAxisGizmo();
        }
      }
      return true;
    }
    if (actionId === 'fireMachine') { w._embeddedMachine?.triggerHighlightSequence?.(); return true; }
    if (actionId === 'rewardMachine') { w._embeddedMachine?.rewardPunish?.(true); return true; }
    if (actionId === 'punishMachine') { w._embeddedMachine?.rewardPunish?.(false); return true; }
    if (actionId === 'toggleGearsMotor') {
      w._gearsExhibit?.setMotorEnabled?.(!w._gearsExhibit.motorEnabled);
      this._syncDj2DSurface();
      return true;
    }
    if (actionId === 'teslaBurst') { w.workshopScene?.triggerTeslaBurst?.(4.5); return true; }
    if (actionId === 'toggleDeskLamp') {
      w.workshopScene?.setDeskLampOn?.(!(w.workshopScene._deskLampOn !== false));
      this._syncDj2DSurface();
      return true;
    }
    if (actionId === 'toggleHumanDance') { w.toggleHumanDance(); return true; }
    if (actionId === 'swapHumanBody') { w.setHumanFigure(); return true; }
    return false;
  }

  mountDj2DSurface(containerEl, options = {}) {
    const w = this.w;
    if (!containerEl) return null;
    if (!w._djSurfaces2D) w._djSurfaces2D = new Set();

    const createSurface = () => {
      if (!containerEl.isConnected && !options.allowDetached) return null;
      this._ensureDj2DHooks();
      const surface = new globalThis.MidiSurface2D(containerEl, {
        schema: options.schema || w._activeMidiSchemaId || 'djtech_mix101',
        onSchemaChange: (schema) => {
          w._activeMidiSchemaId = schema?.id || 'djtech_mix101';
          this._syncDj2DSurface();
        },
        onControl: (evt) => {
          this._routeDjControlEvent(evt);
        },
        onLearnHold: ({ controlId, holding }) => {
          const ctrl = w._djController;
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

      w._djSurfaces2D.add(surface);
      w._djSurface2D = surface;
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
    const w = this.w;
    if (!w._djLastControlValues) w._djLastControlValues = new Map();

    const ctrl = w._djController;
    if (ctrl && typeof ctrl.setControlValue === 'function' && !ctrl._ms2dValueHooked) {
      ctrl._ms2dValueHooked = true;
      const origSetVal = ctrl.setControlValue.bind(ctrl);
      ctrl.setControlValue = (id, val, opts) => {
        const prev = w._djLastControlValues.get(id);
        const res = origSetVal(id, val, opts);
        const numVal = Number(val);
        const diff = (prev !== undefined && Number.isFinite(numVal)) ? (numVal - prev) : 0;
        if (!w._syncingFrom2D) {
          w._djSurface2D?.setControlValue(id, val, { silent: true });
          if (prev === undefined || Math.abs(diff) > 1e-4) {
            this._pulseDj3DControl(id, { value: val, delta: diff, source: 'midi' });
          }
        }
        if (Number.isFinite(numVal)) w._djLastControlValues.set(id, numVal);
        return res;
      };
    }
  }

  _syncDj2DSurface() {
    const w = this.w;
    const surfaces = [];
    if (w._djSurfaces2D) {
      for (const s of w._djSurfaces2D) {
        if (s?.rootEl && s.rootEl.isConnected) surfaces.push(s);
        else w._djSurfaces2D.delete(s);
      }
    }
    if (w._djSurface2D && !surfaces.includes(w._djSurface2D)) {
      surfaces.push(w._djSurface2D);
    }
    if (surfaces.length === 0) return;

    const rawTarget = w._djTargetId || 'gears';
    const targetId = rawTarget === 'prop' ? 'object' : rawTarget;
    const { profile, colorMap } = this._getTargetControlProfiles() || { profile: null, colorMap: {} };

    const rawOverrides = this._getButtonActionOverrides() || {};
    const catalog = this._getButtonActionCatalog() || [];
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
        s2d.setControlState('play', { active: Boolean(w._gearsExhibit?.motorEnabled) });
        s2d.setControlState('ab', { active: Boolean(w._gearsExhibit?.reverseDirection) });
        s2d.setControlState('fx1', { active: Boolean(w._gearsExhibit?.teethOnly) });
        s2d.setControlState('jog', { hubText: (w._gearsJogPart || 'ring').toUpperCase() });
      } else if (targetId === 'lights') {
        s2d.setControlState('play', { active: w.workshopScene?._deskLampOn !== false });
        s2d.setControlState('ab', { active: Boolean(w.workshopScene?._teslaContinuous) });
        s2d.setControlState('jog', { hubText: 'LIGHT' });
      } else if (targetId === 'view' || targetId === 'workshop') {
        s2d.setControlState('play', { active: Boolean(w._workshopSettings?.oscillationEnabled) });
        s2d.setControlState('jog', { hubText: 'LOOK' });
      } else if (targetId === 'teacup') {
        const cups = w.workshopScene?.teacups || [];
        const cup = cups[(w._djCupIdx || 0) % Math.max(1, cups.length)];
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

    if (w._djDialogTargetSel && w._djDialogTargetSel.value !== targetId) {
      w._djDialogTargetSel.value = targetId;
      w._djDialogRenderLegend?.();
    }
    if (w._dj2dPopoutTargetSel && w._dj2dPopoutTargetSel.value !== targetId) {
      w._dj2dPopoutTargetSel.value = targetId;
    }
  }

  _pulseDj3DControl(controlId, evt = {}) {
    const w = this.w;
    if (w._djController && typeof w._djController._pulseControlActivity === 'function') {
      const isDragging3D = Boolean(w._djController.activeDrag?.ctrl?.id === controlId);
      let dir = Number(evt.delta);
      if (!Number.isFinite(dir) || Math.abs(dir) < 1e-5) {
        const val = Number(evt.value);
        const prev = w._djLastControlValues?.get(controlId);
        if (Number.isFinite(val) && prev !== undefined && Math.abs(val - prev) > 1e-5) {
          dir = -(val - prev) * 4;
        } else {
          dir = evt.active === false ? 0.5 : -0.5;
        }
      }
      w._djController._pulseControlActivity(controlId, dir, isDragging3D);
    }
  }

  async _loadMidiSurface2D() {
    const w = this.w;
    if (typeof globalThis.MidiSurface2D === 'function' && typeof globalThis.MidiControllerProfiles === 'object') {
      return globalThis.MidiSurface2D;
    }
    if (w._loadingMidiSurface2D) return w._loadingMidiSurface2D;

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

    w._loadingMidiSurface2D = (async () => {
      if (!globalThis.MidiControllerProfiles) {
        await loadScriptList(['Workshop/MidiControllerProfiles.js', './Workshop/MidiControllerProfiles.js', '/Workshop/MidiControllerProfiles.js']);
      }
      if (typeof globalThis.MidiSurface2D !== 'function') {
        await loadScriptList(['Workshop/MidiSurface2D.js', './Workshop/MidiSurface2D.js', '/Workshop/MidiSurface2D.js']);
      }
      return typeof globalThis.MidiSurface2D === 'function' ? globalThis.MidiSurface2D : null;
    })();

    return w._loadingMidiSurface2D;
  }

  setDjStandHeight(heightMeters = 0.78) {
    const w = this.w;
    const h = Math.max(0.45, Math.min(1.32, Number(heightMeters) || 0.78));
    w._workshopSettings.djStandHeight = h;
    w._saveSettings();

    const ud = w._djStand?.userData;
    if (ud?.trayGrp && ud?.colUpper) {
      const lowerTopY = ud.lowerTopY || 0.38;
      const upperLen = Math.max(0.06, h - lowerTopY);
      ud.colUpper.scale.set(1, upperLen, 1);
      ud.colUpper.position.y = lowerTopY + upperLen * 0.5;
      ud.trayGrp.position.y = h;
      w._djStand.updateMatrixWorld(true);
    }

    if (w._standHeightUi) {
      w._standHeightUi.slider.value = String(h);
      w._standHeightUi.label.textContent = `${h.toFixed(2)}m`;
    }
    return h;
  }

  async setMidiViewMode(mode = '3d') {
    const w = this.w;
    const next = mode === '2d' ? '2d' : '3d';
    w._midiViewMode = next;
    w._workshopSettings.midiViewMode = next;
    w._saveSettings();

    if (!w._djController) {
      await this.spawnDjController(w._djSocketKey || 'gears_front', w._djTargetId || 'gears');
    }
    if (w._djController) {
      await w._djController.setViewMode(next, { overlayContainer: w.rootElement });
    }
    if (w._djWrapper) {
      w._djWrapper.visible = (next !== '2d');
    }
    this._syncTargetColorsAndIndicators();
    w._syncDjUiState?.();
    return next;
  }

  async toggleMidiViewMode() {
    const w = this.w;
    const cur = w._djController?.viewMode || w._midiViewMode || '3d';
    return await this.setMidiViewMode(cur === '2d' ? '3d' : '2d');
  }

  async setMidiAndMicEnabled(forceState = null) {
    const w = this.w;
    const hasAny = Boolean(w._djController || w._microphone3D);
    const want = forceState === null ? !hasAny : Boolean(forceState);
    if (!want) {
      await this.unmountDjController(false);
      w.unmountMicrophone(false);
    } else {
      await this.spawnDjController(w._djSocketKey || 'gears_front', w._djTargetId || 'gears');
      if (!w._microphone3D) {
        await w.spawnMicrophone(w._djStand ? 'next_to_midi' : 'operator_desk');
      }
    }
    w._syncDjUiState?.();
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
    const w = this.w;
    if (w._controlRouter) return w._controlRouter;
    if (typeof globalThis.SceneControlRouter === 'undefined') {
      const url = w._resolveCrossAppUrl('Workshop/SceneControlRouter.js');
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = url;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('Failed to load ' + url));
        document.head.appendChild(s);
      }).catch(() => {});
    }
    if (!w.destroyed && typeof globalThis.SceneControlRouter !== 'undefined' && !w._controlRouter) {
      const router = new globalThis.SceneControlRouter();
      router.registerAdapter(globalThis.SceneControlRouter.createLuxoLampAdapter({
        getWorkshopScene: () => w.workshopScene,
        onFeedback: (msg) => { if (w._feedbackEl) w._feedbackEl.textContent = msg; }
      }));
      router.registerAdapter(globalThis.SceneControlRouter.createChairAdapter({
        getGlbInspector: () => w._glbInspector,
        onEdited: (obj) => w._recordRoomEdit(obj),
        onFeedback: (msg) => { if (w._feedbackEl) w._feedbackEl.textContent = msg; }
      }));
      if (typeof globalThis.SceneControlRouter.createHumanLimbAdapter === 'function') {
        router.registerAdapter(globalThis.SceneControlRouter.createHumanLimbAdapter({
          getHuman: () => w._activeHuman,
          onFeedback: (msg) => { if (w._feedbackEl) w._feedbackEl.textContent = msg; }
        }));
      }
      w._controlRouter = router;
      this._syncTargetColorsAndIndicators();
    }
    return w._controlRouter;
  }

  async autoSummonMidiForTarget(targetId, socketKey = null, opts = {}) {
    const w = this.w;
    const aliasMap = { gears_front_table: 'gears_front' };
    const resolvedSocket = aliasMap[socketKey] || socketKey || w._djSocketKey || 'desk_right_wing';
    w._djTargetId = targetId || w._djTargetId || 'gears';
    if (opts.cupIndex !== undefined) {
      w._djCupIdx = opts.cupIndex;
    }

    if (w._djTargetId === 'drone') {
      w._ensureDroneBuilt();
    }

    if (w._workshopSettings.midiAutoSummon !== false && !w._djController) {
      await this.spawnDjController(resolvedSocket, w._djTargetId);
    }

    this._syncTargetColorsAndIndicators();
    w._updateHumanJointGizmo();
    w._syncDjUiState?.();
    if (w._feedbackEl) {
      w._feedbackEl.textContent = `🎛️ MIX-101 targeted → ${w._djTargetId.toUpperCase()}`;
    }
    return w._djController;
  }

  async initMidi() {
    const w = this.w;
    if (w._embeddedMachine?.initMidi) {
      return await w._embeddedMachine.initMidi();
    }
    if (typeof navigator === 'undefined' || typeof navigator.requestMIDIAccess !== 'function') {
      if (w._feedbackEl) w._feedbackEl.textContent = 'Web MIDI not supported in this browser.';
      return false;
    }
    try {
      const access = await navigator.requestMIDIAccess();
      w._midiAccess = access;
      const bind = () => {
        const names = [];
        for (const inp of access.inputs.values()) {
          names.push(inp.name || 'MIDI');
          inp.onmidimessage = (msg) => {
            w._pluginBus?.handleMidiMessage(msg);
          };
        }
        if (w._feedbackEl) {
          w._feedbackEl.textContent = names.length ? `MIDI linked: ${names.join(', ')}` : 'MIDI ready — connect DJ controller.';
        }
      };
      access.onstatechange = bind;
      bind();
      return true;
    } catch (e) {
      if (w._feedbackEl) w._feedbackEl.textContent = 'MIDI access denied.';
      return false;
    }
  }
}

globalThis.WorkshopMidiBridge = WorkshopMidiBridge;
if (typeof window !== 'undefined') window.WorkshopMidiBridge = WorkshopMidiBridge;
if (typeof module !== 'undefined' && module.exports) module.exports = WorkshopMidiBridge;