// ============================================================================
// SceneControlRouter - Generalized Color-Coded 3D Rig <-> MIDI Target Router
// Reusable across 3D spaces: any articulated object, character, or light rig
// can register a declarative adapter with rotary axes, faders, and buttons.
// ============================================================================
class SceneControlRouter {
  constructor() {
    this.adapters = new Map();
  }

  registerAdapter(adapter) {
    if (!adapter || !adapter.id) {
      throw new Error('SceneControlRouter.registerAdapter requires an id.');
    }
    this.adapters.set(adapter.id, adapter);
    return adapter;
  }

  unregisterAdapter(id) {
    return this.adapters.delete(id);
  }

  hasAdapter(id) {
    return this.adapters.has(id);
  }

  getAdapter(id) {
    return this.adapters.get(id) || null;
  }

  listAdapterIds() {
    return Array.from(this.adapters.keys());
  }

  getProfileAndColors(targetId, customColors = {}, ctx = {}) {
    const adapter = this.adapters.get(targetId);
    if (!adapter) return null;

    const spec = typeof adapter.getSpec === 'function' ? adapter.getSpec(ctx) : adapter;
    const rawItems = Array.isArray(spec?.items) ? spec.items : [];
    const custom = customColors[targetId] || {};

    const colorMap = {};
    const labelsMap = {};
    const items = rawItems.map((it) => {
      const color = custom[it.id] || it.color || '#38bdf8';
      colorMap[it.id] = color;
      labelsMap[it.id] = it.label || it.id;
      return {
        id: it.id,
        label: it.label || it.id,
        color
      };
    });

    return {
      profile: {
        id: targetId,
        label: spec?.label || targetId,
        items
      },
      colorMap,
      labelsMap
    };
  }

  syncToController(targetId, djController, ctx = {}) {
    const adapter = this.adapters.get(targetId);
    if (!adapter || !djController) return false;
    const spec = typeof adapter.getSpec === 'function' ? adapter.getSpec(ctx) : adapter;
    const bindings = spec?.bindings || {};

    for (const [ctrlId, b] of Object.entries(bindings)) {
      if (typeof b?.get === 'function') {
        const val = b.get(ctx);
        if (val !== undefined && val !== null && Number.isFinite(Number(val))) {
          djController.setControlValue(ctrlId, Math.max(0, Math.min(1, Number(val))));
        }
      }
    }
    return true;
  }

  routeEvent(targetId, evt, ctx = {}) {
    const adapter = this.adapters.get(targetId);
    if (!adapter || !evt) return false;

    const spec = typeof adapter.getSpec === 'function' ? adapter.getSpec(ctx) : adapter;
    const binding = spec?.bindings?.[evt.controlId];
    if (!binding) return false;

    const speed = typeof ctx.getSpeed === 'function' ? ctx.getSpeed() : 1.0;

    if (evt.type === 'encoder' || evt.type === 'jog') {
      if (typeof binding.delta === 'function') {
        binding.delta(Number(evt.delta || 0), speed, evt, ctx);
        return true;
      }
    } else if (evt.type === 'button') {
      if (typeof binding.press === 'function') {
        binding.press(Boolean(evt.active), evt, ctx);
        return true;
      }
    } else if (typeof binding.set === 'function') {
      binding.set(Number(evt.value ?? 0.5), evt, ctx);
      return true;
    }

    return false;
  }

  static createLuxoLampAdapter({ getWorkshopScene, onFeedback }) {
    const R2D = 180 / Math.PI;
    const norm = (val, min, max) => Math.max(0, Math.min(1, (val - min) / Math.max(1e-5, max - min)));
    const denorm = (t, min, max) => min + Math.max(0, Math.min(1, t)) * (max - min);

    const poses = [
      { swivel: 0.0,   shoulder: -0.36, elbow: 1.22, headPitch: -1.24, headRoll: 0.0 },
      { swivel: 0.45,  shoulder: -0.62, elbow: 1.55, headPitch: -1.45, headRoll: 0.0 },
      { swivel: -0.35, shoulder: 0.08,  elbow: 0.65, headPitch: -0.75, headRoll: 0.12 },
      { swivel: 0.0,   shoulder: -0.95, elbow: 2.05, headPitch: -1.80, headRoll: -0.15 }
    ];

    const lerpPose = (t01) => {
      const scaled = Math.max(0, Math.min(1, t01)) * (poses.length - 1);
      const i = Math.min(poses.length - 2, Math.floor(scaled));
      const f = scaled - i;
      const a = poses[i];
      const b = poses[i + 1];
      return {
        swivel: a.swivel + (b.swivel - a.swivel) * f,
        shoulder: a.shoulder + (b.shoulder - a.shoulder) * f,
        elbow: a.elbow + (b.elbow - a.elbow) * f,
        headPitch: a.headPitch + (b.headPitch - a.headPitch) * f,
        headRoll: a.headRoll + (b.headRoll - a.headRoll) * f
      };
    };

    return {
      id: 'lamp',
      getSpec() {
        const ws = getWorkshopScene();
        const rig = ws?._luxoRig;
        const st = rig?.state || { swivel: 0, shoulder: -0.36, elbow: 1.22, headPitch: -1.24, headRoll: 0 };

        const report = () => {
          if (!rig) return;
          const s = rig.state;
          onFeedback?.(
            `💡 Luxo: Swivel ${Math.round(s.swivel * R2D)}° • Shoulder ${Math.round(s.shoulder * R2D)}° • Elbow ${Math.round(s.elbow * R2D)}° • Pitch ${Math.round(s.headPitch * R2D)}°`
          );
        };

        return {
          label: 'Articulated Red Luxo Lamp',
          items: [
            { id: 'enc1',       label: `Enc 1 → Base Swivel (${Math.round(st.swivel * R2D)}°)`,       color: '#ff5f56' },
            { id: 'encLoad',    label: `Enc Load → Shoulder Arm (${Math.round(st.shoulder * R2D)}°)`, color: '#3fb950' },
            { id: 'enc2',       label: `Enc 2 → Elbow Bend (${Math.round(st.elbow * R2D)}°)`,        color: '#58a6ff' },
            { id: 'jog',        label: `Jog → Head Pitch (${Math.round(st.headPitch * R2D)}°)`,      color: '#fbbf24' },
            { id: 'faderA',     label: 'Fader A → Spot Intensity',                                     color: '#ff8c00' },
            { id: 'faderB',     label: `Fader B → Head Roll (${Math.round(st.headRoll * R2D)}°)`,     color: '#38bdf8' },
            { id: 'crossfader', label: 'Crossfader → Pose Preset Morph',                               color: '#c084fc' },
            { id: 'play',       label: 'Play → Toggle Bulb On / Off',                                  color: '#84cc16' },
            { id: 'cue',        label: 'Cue → Reset Lamp Pose',                                        color: '#ef4444' }
          ],
          bindings: {
            enc1: {
              delta: (d, spd) => {
                if (!rig) return;
                ws.poseLuxoLamp({ swivel: rig.state.swivel - d * 0.48 * spd });
                report();
              }
            },
            encLoad: {
              delta: (d, spd) => {
                if (!rig) return;
                ws.poseLuxoLamp({ shoulder: rig.state.shoulder - d * 0.36 * spd });
                report();
              }
            },
            enc2: {
              delta: (d, spd) => {
                if (!rig) return;
                ws.poseLuxoLamp({ elbow: rig.state.elbow - d * 0.42 * spd });
                report();
              }
            },
            jog: {
              delta: (d, spd) => {
                if (!rig) return;
                ws.poseLuxoLamp({ headPitch: rig.state.headPitch - d * 0.45 * spd });
                report();
              }
            },
            faderA: {
              get: () => {
                if (!ws?._deskLampLight) return ws?._deskLampOn !== false ? 0.78 : 0.0;
                return norm(ws._deskLampLight.intensity, 0.0, 2.4);
              },
              set: (v) => {
                if (!ws) return;
                ws.setDeskLampOn?.(v > 0.03);
                if (ws._deskLampLight) {
                  ws._deskLampLight.intensity = v * 2.4;
                  ws._deskLampLight.userData.baseIntensity = Math.max(0.25, v * 2.4);
                }
                if (ws._luxoBulbMat) {
                  ws._luxoBulbMat.emissiveIntensity = v > 0.03 ? 0.4 + v * 2.6 : 0.04;
                }
                onFeedback?.(`💡 Luxo Spot Dimmer: ${Math.round(v * 100)}%`);
              }
            },
            faderB: {
              get: () => norm(st.headRoll, -0.85, 0.85),
              set: (v) => {
                if (!rig) return;
                ws.poseLuxoLamp({ headRoll: denorm(v, -0.85, 0.85) });
                report();
              }
            },
            crossfader: {
              set: (v) => {
                if (!rig) return;
                ws.poseLuxoLamp(lerpPose(v));
                report();
              }
            },
            gainA: {
              get: () => norm(st.swivel, -Math.PI, Math.PI),
              set: (v) => { if (rig) { ws.poseLuxoLamp({ swivel: denorm(v, -Math.PI, Math.PI) }); report(); } }
            },
            hiA: {
              get: () => norm(st.shoulder, -1.15, 1.05),
              set: (v) => { if (rig) { ws.poseLuxoLamp({ shoulder: denorm(v, -1.15, 1.05) }); report(); } }
            },
            midA: {
              get: () => norm(st.elbow, 0.22, 2.35),
              set: (v) => { if (rig) { ws.poseLuxoLamp({ elbow: denorm(v, 0.22, 2.35) }); report(); } }
            },
            lowA: {
              get: () => norm(st.headPitch, -2.45, 0.65),
              set: (v) => { if (rig) { ws.poseLuxoLamp({ headPitch: denorm(v, -2.45, 0.65) }); report(); } }
            },
            play: {
              press: () => {
                const next = ws?._deskLampOn === false;
                ws?.setDeskLampOn?.(next);
                onFeedback?.(next ? '💡 Luxo Lamp ON' : '💡 Luxo Lamp OFF');
              }
            },
            cue: {
              press: () => {
                if (rig) {
                  ws.poseLuxoLamp(rig.defaults);
                  report();
                }
              }
            }
          }
        };
      }
    };
  }

  static createChairAdapter({ getGlbInspector, onEdited, onFeedback }) {
    const norm = (val, min, max) => Math.max(0, Math.min(1, (val - min) / Math.max(1e-5, max - min)));
    const denorm = (t, min, max) => min + Math.max(0, Math.min(1, t)) * (max - min);

    return {
      id: 'chair',
      getSpec() {
        const gi = getGlbInspector();
        const entry = gi?.entries?.get('officechair');
        const rig = entry?.chairRig;
        const swivel = rig?.swivelDeg || 0;
        const lift = rig?.lift || 0;
        const px = entry?.state?.x ?? -0.35;
        const pz = entry?.state?.z ?? -1.12;

        const report = () => {
          if (!entry || !rig) return;
          onFeedback?.(
            `🪑 Chair: Swivel ${Math.round(rig.swivelDeg)}° • Lift ${rig.lift >= 0 ? '+' : ''}${Math.round(rig.lift * 100)}cm • Pos (${entry.state.x.toFixed(2)}, ${entry.state.z.toFixed(2)})`
          );
        };

        return {
          label: 'Articulated Office Chair',
          items: [
            { id: 'enc1',       label: `Enc 1 → Roll Floor X (${px.toFixed(2)}m)`,          color: '#ff5f56' },
            { id: 'encLoad',    label: `Enc Load → Swivel Seat (${Math.round(swivel)}°)`,   color: '#3fb950' },
            { id: 'enc2',       label: `Enc 2 → Roll Floor Z (${pz.toFixed(2)}m)`,          color: '#58a6ff' },
            { id: 'jog',        label: `Jog → Smooth Seat Swivel (${Math.round(swivel)}°)`, color: '#00f2fe' },
            { id: 'faderA',     label: `Fader A → Pneumatic Lift (${Math.round(lift * 100)}cm)`, color: '#fbbf24' },
            { id: 'faderB',     label: 'Fader B → Base Turn Yaw',                           color: '#a78bfa' },
            { id: 'crossfader', label: 'Crossfader → Direct Seat Swivel',                   color: '#f472b6' },
            { id: 'play',       label: 'Play → Zero Swivel (Face Desk)',                    color: '#84cc16' },
            { id: 'cue',        label: 'Cue → Park Under Desk',                             color: '#ef4444' }
          ],
          bindings: {
            enc1: {
              delta: (d, spd) => {
                if (!entry) return;
                entry.state.x = Math.max(-3.3, Math.min(3.3, entry.state.x - d * 0.28 * spd));
                gi._applyTransform(entry);
                onEdited?.(entry.group);
                report();
              }
            },
            encLoad: {
              delta: (d, spd) => {
                if (!entry || !rig) return;
                gi.setChairPose(entry, { swivelDeg: rig.swivelDeg - d * 36 * spd });
                report();
              }
            },
            enc2: {
              delta: (d, spd) => {
                if (!entry) return;
                entry.state.z = Math.max(-2.6, Math.min(2.6, entry.state.z - d * 0.28 * spd));
                gi._applyTransform(entry);
                onEdited?.(entry.group);
                report();
              }
            },
            jog: {
              delta: (d, spd) => {
                if (!entry || !rig) return;
                gi.setChairPose(entry, { swivelDeg: rig.swivelDeg - d * 42 * spd });
                report();
              }
            },
            faderA: {
              get: () => rig ? norm(rig.lift, rig.minLift, rig.maxLift) : 0.3,
              set: (v) => {
                if (!entry || !rig) return;
                gi.setChairPose(entry, { lift: denorm(v, rig.minLift, rig.maxLift) });
                report();
              }
            },
            faderB: {
              get: () => entry ? norm(entry.state.ry, -180, 180) : 0.5,
              set: (v) => {
                if (!entry) return;
                entry.state.ry = denorm(v, -180, 180);
                gi._applyTransform(entry);
                onEdited?.(entry.group);
                report();
              }
            },
            crossfader: {
              get: () => rig ? norm(rig.swivelDeg, -180, 180) : 0.5,
              set: (v) => {
                if (!entry || !rig) return;
                gi.setChairPose(entry, { swivelDeg: denorm(v, -180, 180) });
                report();
              }
            },
            play: {
              press: () => {
                if (!entry || !rig) return;
                gi.setChairPose(entry, { swivelDeg: 0 });
                report();
              }
            },
            cue: {
              press: () => {
                if (!entry) return;
                entry.state.x = -0.35;
                entry.state.z = -1.12;
                entry.state.ry = 180;
                gi._applyTransform(entry);
                if (rig) gi.setChairPose(entry, { swivelDeg: 0, lift: 0 });
                onEdited?.(entry.group);
                report();
              }
            }
          }
        };
      }
    };
  }

  static applySmartSlider(anchorMap, controlId, rawHwVal, currentNormVal) {
      const hw = Math.max(0, Math.min(1, Number(rawHwVal) || 0));
      const cur = Math.max(0, Math.min(1, Number(currentNormVal) || 0));
      let anc = anchorMap.get(controlId);

      if (!anc) {
        const latched = Math.abs(hw - cur) < 0.035;
        anc = { hwStart: hw, valStart: cur, latched };
        anchorMap.set(controlId, anc);
        return latched ? hw : cur;
      }

      if (anc.latched) {
        return hw;
      }

      let out;
      if (hw >= anc.hwStart) {
        const span = Math.max(1e-4, 1.0 - anc.hwStart);
        const t = (hw - anc.hwStart) / span;
        out = anc.valStart + t * (1.0 - anc.valStart);
      } else {
        const span = Math.max(1e-4, anc.hwStart);
        const t = hw / span;
        out = t * anc.valStart;
      }

      if (hw <= 0.015 || hw >= 0.985 || Math.abs(hw - out) < 0.02) {
        anc.latched = true;
        return hw;
      }
      return Math.max(0, Math.min(1, out));
    }

  static createHumanLimbAdapter({ getHuman, onFeedback }) {
      const norm = (val, min, max) => Math.max(0, Math.min(1, (Number(val || 0) - min) / Math.max(1e-5, max - min)));
      const denorm = (t, min, max) => min + Math.max(0, Math.min(1, t)) * (max - min);
      const anchors = new Map();
      let lastAnchorChain = null;

      const COL = {
        shoulder: '#ff5f56',
        elbow:    '#fbbf24',
        wrist:    '#3fb950',
        fingers:  '#00f2fe',
        thumb:    '#f472b6',
        turntable:'#c084fc',
        blue:     '#58a6ff'
      };

      const resolveGroup = (jointName) => {
        if (!jointName) return { kind: 'arm', side: 'right', joint: 'rightShoulder' };
        if (jointName.startsWith('left') && (jointName.endsWith('Shoulder') || jointName.endsWith('Elbow') || jointName.endsWith('Wrist'))) {
          return { kind: 'arm', side: 'left', joint: jointName };
        }
        if (jointName.startsWith('right') && (jointName.endsWith('Shoulder') || jointName.endsWith('Elbow') || jointName.endsWith('Wrist'))) {
          return { kind: 'arm', side: 'right', joint: jointName };
        }
        if (jointName.startsWith('left') && (jointName.endsWith('Hip') || jointName.endsWith('Knee') || jointName.endsWith('Ankle'))) {
          return { kind: 'leg', side: 'left', joint: jointName };
        }
        if (jointName.startsWith('right') && (jointName.endsWith('Hip') || jointName.endsWith('Knee') || jointName.endsWith('Ankle'))) {
          return { kind: 'leg', side: 'right', joint: jointName };
        }
        return { kind: 'spine', side: null, joint: jointName };
      };

      const getLimits = (jName, axisKey) => {
        const meta = globalThis.HumanPresets?.JOINT_LIMITS?.[jName];
        const ax = meta?.axes?.find((a) => a.key === axisKey);
        return ax || { min: -90, max: 90, label: axisKey };
      };

      const setJointAxisNorm = (human, ctrlId, jName, axisKey, rawHw) => {
        const lim = getLimits(jName, axisKey);
        const cur = human.pose?.[jName]?.[axisKey] ?? 0;
        const curNorm = norm(cur, lim.min, lim.max);
        const smartNorm = SceneControlRouter.applySmartSlider(anchors, ctrlId, rawHw, curNorm);
        const deg = denorm(smartNorm, lim.min, lim.max);
        human.applyJointAxesStream(jName, { valuesDeg: { [axisKey]: deg } });
        onFeedback?.(`🦾 ${jName}.${axisKey}: ${Math.round(deg)}°`);
      };

      const getJointAxisNorm = (human, jName, axisKey) => {
        const lim = getLimits(jName, axisKey);
        return norm(human.pose?.[jName]?.[axisKey] ?? 0, lim.min, lim.max);
      };

      const stepJointAxis = (human, jName, axisKey, deltaRad, speed, mult = 32) => {
        const lim = getLimits(jName, axisKey);
        const cur = human.pose?.[jName]?.[axisKey] ?? 0;
        const next = Math.max(lim.min, Math.min(lim.max, cur - deltaRad * mult * speed));
        human.applyJointAxesStream(jName, { valuesDeg: { [axisKey]: next } });
        onFeedback?.(`🦾 ${jName}.${axisKey}: ${Math.round(next)}°`);
      };

      const rotateHumanTurntable = (human, deltaRad, speed) => {
        const curY = human.transformOptions?.orientation?.y || 0;
        const nextY = curY - deltaRad * 55 * speed;
        human.setTransform({ orientation: { y: nextY } });
        human.gizmo?.refresh?.();
        onFeedback?.(`🔄 Turntable Yaw: ${Math.round(((nextY % 360) + 360) % 360)}°`);
      };

      return {
        id: 'human',
        resetSmartAnchors() {
          anchors.clear();
        },
        getSpec() {
          const human = getHuman();
          if (!human) return { label: 'Human Rig', items: [], bindings: {} };

          const grp = resolveGroup(human.selectedJoint);
          const chainTag = `${grp.kind}:${grp.side || 'c'}`;
          if (lastAnchorChain !== chainTag) {
            anchors.clear();
            lastAnchorChain = chainTag;
          }

          const activeMeta = globalThis.HumanPresets?.JOINT_LIMITS?.[grp.joint];
          const activePlane = human.gizmo?.activeAxisKey || activeMeta?.axes?.[0]?.key || 'flex';
          const planeTag = activePlane ? ` • ${activePlane.toUpperCase()}` : '';
          const ax0 = activeMeta?.axes?.[0]?.key || 'flex';
          const ax1 = activeMeta?.axes?.[1]?.key || ax0;
          const ax2 = activeMeta?.axes?.[2]?.key || ax1;

          if (grp.kind === 'arm') {
            const s = grp.side;
            const sh = `${s}Shoulder`;
            const el = `${s}Elbow`;
            const wr = `${s}Wrist`;
            const cap = s === 'left' ? 'L' : 'R';
            const getHand = () => (typeof HandBuilder !== 'undefined' && HandBuilder.getSideHandOptions)
              ? HandBuilder.getSideHandOptions(human.handOptions, s)
              : (human.handOptions || {});

            const handPresetKeys = typeof HandBuilder !== 'undefined' && HandBuilder.HAND_POSE_PRESETS
              ? Object.keys(HandBuilder.HAND_POSE_PRESETS)
              : [];

            return {
              label: `${s === 'left' ? 'Left' : 'Right'} Arm + Hand (${activeMeta?.label || grp.joint}${planeTag})`,
              items: [
                { id: 'enc1',       label: `Enc1 → ${grp.joint} ${ax0}`,   color: COL.shoulder },
                { id: 'encLoad',    label: `EncL → ${grp.joint} ${ax1}`,   color: COL.wrist },
                { id: 'enc2',       label: `Enc2 → ${grp.joint} ${ax2}`,   color: COL.blue },
                { id: 'jog',        label: `Jog → Turntable Body Yaw`,     color: COL.turntable },
                { id: 'gainA',      label: `${cap} Shldr Flex`,            color: COL.shoulder },
                { id: 'hiA',        label: `${cap} Shldr Abduct`,          color: COL.shoulder },
                { id: 'midA',       label: `${cap} Shldr Twist`,           color: COL.shoulder },
                { id: 'lowA',       label: `${cap} Elbow Flex`,            color: COL.elbow },
                { id: 'gainB',      label: `${cap} Wrist Flex`,            color: COL.wrist },
                { id: 'hiB',        label: `${cap} Forearm Twist`,         color: COL.elbow },
                { id: 'midB',       label: `${cap} Wrist Deviate`,         color: COL.wrist },
                { id: 'lowB',       label: `${cap} Thumb Opp`,             color: COL.thumb },
                { id: 'faderA',     label: `${cap} 4-Finger Curl`,         color: COL.fingers },
                { id: 'faderB',     label: `${cap} Finger Spread`,         color: COL.fingers },
                { id: 'crossfader', label: `${cap} Thumb Curl`,            color: COL.thumb },
                { id: 'pflA',       label: `Focus ${cap} Shldr`,           color: COL.shoulder },
                { id: 'pflB',       label: `Focus ${cap} Elbow`,           color: COL.elbow },
                { id: 'fx1',        label: `Focus ${cap} Wrist`,           color: COL.wrist },
                { id: 'fx2',        label: `Cycle Hand Pose`,              color: COL.fingers },
                { id: 'play',       label: `Mirror Arm L↔R`,               color: '#84cc16' },
                { id: 'cue',        label: `Zero ${cap} Arm`,              color: '#ef4444' },
              ],
              bindings: {
                enc1:    { delta: (d, spd) => stepJointAxis(human, grp.joint, ax0, d, spd, 32) },
                encLoad: { delta: (d, spd) => stepJointAxis(human, grp.joint, ax1, d, spd, 32) },
                enc2:    { delta: (d, spd) => stepJointAxis(human, grp.joint, ax2, d, spd, 32) },
                jog:     { delta: (d, spd) => rotateHumanTurntable(human, d, spd) },

                gainA: { get: () => getJointAxisNorm(human, sh, 'flex'),   set: (v) => setJointAxisNorm(human, 'gainA', sh, 'flex', v) },
                hiA:   { get: () => getJointAxisNorm(human, sh, 'abduct'), set: (v) => setJointAxisNorm(human, 'hiA',   sh, 'abduct', v) },
                midA:  { get: () => getJointAxisNorm(human, sh, 'twist'),  set: (v) => setJointAxisNorm(human, 'midA',  sh, 'twist', v) },
                lowA:  { get: () => getJointAxisNorm(human, el, 'flex'),   set: (v) => setJointAxisNorm(human, 'lowA',  el, 'flex', v) },

                gainB: { get: () => getJointAxisNorm(human, wr, 'flex'),    set: (v) => setJointAxisNorm(human, 'gainB', wr, 'flex', v) },
                hiB:   { get: () => getJointAxisNorm(human, wr, 'twist'),   set: (v) => setJointAxisNorm(human, 'hiB',   wr, 'twist', v) },
                midB:  { get: () => getJointAxisNorm(human, wr, 'deviate'), set: (v) => setJointAxisNorm(human, 'midB',  wr, 'deviate', v) },
                lowB: {
                  get: () => getHand().thumbOpposition ?? 0.32,
                  set: (v) => {
                    const smart = SceneControlRouter.applySmartSlider(anchors, 'lowB', v, getHand().thumbOpposition ?? 0.32);
                    human.setHandOptions({ thumbOpposition: smart }, s);
                    onFeedback?.(`👍 ${cap} Thumb Opposition: ${Math.round(smart * 100)}%`);
                  }
                },

                faderA: {
                  get: () => getHand().fingerCurl ?? 0.34,
                  set: (v) => {
                    const smart = SceneControlRouter.applySmartSlider(anchors, 'faderA', v, getHand().fingerCurl ?? 0.34);
                    human.setHandOptions({ fingerCurl: smart, fingerCurls: { index: null, middle: null, ring: null, pinky: null } }, s);
                    onFeedback?.(`✋ ${cap} 4-Finger Curl: ${Math.round(smart * 100)}%`);
                  }
                },
                faderB: {
                  get: () => getHand().fingerSpread ?? 0.14,
                  set: (v) => {
                    const smart = SceneControlRouter.applySmartSlider(anchors, 'faderB', v, getHand().fingerSpread ?? 0.14);
                    human.setHandOptions({ fingerSpread: smart }, s);
                    onFeedback?.(`✋ ${cap} Finger Spread: ${Math.round(smart * 100)}%`);
                  }
                },
                crossfader: {
                  get: () => getHand().thumbCurl ?? 0.28,
                  set: (v) => {
                    const smart = SceneControlRouter.applySmartSlider(anchors, 'crossfader', v, getHand().thumbCurl ?? 0.28);
                    human.setHandOptions({ thumbCurl: smart, fingerCurls: { thumb: null } }, s);
                    onFeedback?.(`👍 ${cap} Thumb Curl: ${Math.round(smart * 100)}%`);
                  }
                },

                pflA: { press: (on) => { if (on) human.selectJoint(sh); } },
                pflB: { press: (on) => { if (on) human.selectJoint(el); } },
                fx1:  { press: (on) => { if (on) human.selectJoint(wr); } },
                fx2:  {
                  press: (on) => {
                    if (!on || handPresetKeys.length === 0) return;
                    human._handPresetIdx = ((human._handPresetIdx || 0) + 1) % handPresetKeys.length;
                    const key = handPresetKeys[human._handPresetIdx];
                    const pVal = HandBuilder.HAND_POSE_PRESETS[key];
                    human.setHandOptions({
                      fingerCurl: pVal.fingerCurl,
                      fingerSpread: pVal.fingerSpread,
                      thumbSpread: pVal.thumbSpread,
                      thumbCurl: pVal.thumbCurl,
                      thumbOpposition: pVal.thumbOpposition,
                      fingerCurls: { ...pVal.fingerCurls },
                    }, s);
                    onFeedback?.(`✋ ${cap} Hand Preset: ${pVal.label}`);
                  }
                },
                play: {
                  press: () => {
                    const other = s === 'left' ? 'right' : 'left';
                    ['Shoulder', 'Elbow', 'Wrist'].forEach((part) => {
                      if (human.pose[`${other}${part}`] && human.pose[`${s}${part}`]) {
                        human.pose[`${other}${part}`] = { ...human.pose[`${s}${part}`] };
                      }
                    });
                    human.applyPose();
                    onFeedback?.(`🪞 Mirrored ${s} arm → ${other}`);
                  }
                },
                cue: {
                  press: () => {
                    const neut = globalThis.HumanPresets?.POSE_PRESETS?.neutral?.joints;
                    if (!neut) return;
                    human.history?.pushSnapshot();
                    ['Shoulder', 'Elbow', 'Wrist'].forEach((part) => {
                      if (neut[`${s}${part}`]) human.pose[`${s}${part}`] = { ...neut[`${s}${part}`] };
                    });
                    human.applyPose();
                    anchors.clear();
                    onFeedback?.(`↺ Reset ${s} arm to neutral`);
                  }
                }
              }
            };
          }

          if (grp.kind === 'leg') {
            const s = grp.side;
            const hip = `${s}Hip`;
            const knee = `${s}Knee`;
            const ankle = `${s}Ankle`;
            const cap = s === 'left' ? 'L' : 'R';

            return {
              label: `${s === 'left' ? 'Left' : 'Right'} Leg (${activeMeta?.label || grp.joint}${planeTag})`,
              items: [
                { id: 'enc1',       label: `Enc1 → ${grp.joint} ${ax0}`, color: COL.shoulder },
                { id: 'encLoad',    label: `EncL → ${grp.joint} ${ax1}`, color: COL.wrist },
                { id: 'enc2',       label: `Enc2 → ${grp.joint} ${ax2}`, color: COL.blue },
                { id: 'jog',        label: `Jog → Turntable Body Yaw`,   color: COL.turntable },
                { id: 'gainA',      label: `${cap} Hip Flex`,            color: COL.shoulder },
                { id: 'hiA',        label: `${cap} Hip Abduct`,          color: COL.shoulder },
                { id: 'midA',       label: `${cap} Hip Twist`,           color: COL.shoulder },
                { id: 'lowA',       label: `${cap} Knee Flex`,           color: COL.elbow },
                { id: 'gainB',      label: `${cap} Ankle Flex`,          color: COL.wrist },
                { id: 'hiB',        label: `${cap} Ankle Roll`,          color: COL.wrist },
                { id: 'midB',       label: `${cap} Ankle Twist`,         color: COL.wrist },
                { id: 'faderA',     label: `${cap} Hip Flex`,            color: COL.shoulder },
                { id: 'faderB',     label: `${cap} Knee Flex`,           color: COL.elbow },
                { id: 'crossfader', label: `${cap} Ankle Flex`,          color: COL.wrist },
                { id: 'pflA',       label: `Focus ${cap} Hip`,           color: COL.shoulder },
                { id: 'pflB',       label: `Focus ${cap} Knee`,          color: COL.elbow },
                { id: 'fx1',        label: `Focus ${cap} Ankle`,         color: COL.wrist },
                { id: 'cue',        label: `Zero ${cap} Leg`,            color: '#ef4444' },
              ],
              bindings: {
                enc1:    { delta: (d, spd) => stepJointAxis(human, grp.joint, ax0, d, spd, 32) },
                encLoad: { delta: (d, spd) => stepJointAxis(human, grp.joint, ax1, d, spd, 32) },
                enc2:    { delta: (d, spd) => stepJointAxis(human, grp.joint, ax2, d, spd, 32) },
                jog:     { delta: (d, spd) => rotateHumanTurntable(human, d, spd) },
                gainA:   { get: () => getJointAxisNorm(human, hip, 'flex'),   set: (v) => setJointAxisNorm(human, 'gainA', hip, 'flex', v) },
                hiA:     { get: () => getJointAxisNorm(human, hip, 'abduct'), set: (v) => setJointAxisNorm(human, 'hiA',   hip, 'abduct', v) },
                midA:    { get: () => getJointAxisNorm(human, hip, 'twist'),  set: (v) => setJointAxisNorm(human, 'midA',  hip, 'twist', v) },
                lowA:    { get: () => getJointAxisNorm(human, knee, 'flex'),  set: (v) => setJointAxisNorm(human, 'lowA',  knee, 'flex', v) },
                gainB:   { get: () => getJointAxisNorm(human, ankle, 'flex'),  set: (v) => setJointAxisNorm(human, 'gainB', ankle, 'flex', v) },
                hiB:     { get: () => getJointAxisNorm(human, ankle, 'roll'),  set: (v) => setJointAxisNorm(human, 'hiB',   ankle, 'roll', v) },
                midB:    { get: () => getJointAxisNorm(human, ankle, 'twist'), set: (v) => setJointAxisNorm(human, 'midB',  ankle, 'twist', v) },
                faderA:     { get: () => getJointAxisNorm(human, hip, 'flex'),   set: (v) => setJointAxisNorm(human, 'faderA', hip, 'flex', v) },
                faderB:     { get: () => getJointAxisNorm(human, knee, 'flex'),  set: (v) => setJointAxisNorm(human, 'faderB', knee, 'flex', v) },
                crossfader: { get: () => getJointAxisNorm(human, ankle, 'flex'), set: (v) => setJointAxisNorm(human, 'crossfader', ankle, 'flex', v) },
                pflA: { press: (on) => { if (on) human.selectJoint(hip); } },
                pflB: { press: (on) => { if (on) human.selectJoint(knee); } },
                fx1:  { press: (on) => { if (on) human.selectJoint(ankle); } },
                cue: {
                  press: () => {
                    const neut = globalThis.HumanPresets?.POSE_PRESETS?.neutral?.joints;
                    if (!neut) return;
                    human.history?.pushSnapshot();
                    ['Hip', 'Knee', 'Ankle'].forEach((part) => {
                      if (neut[`${s}${part}`]) human.pose[`${s}${part}`] = { ...neut[`${s}${part}`] };
                    });
                    human.applyPose();
                    anchors.clear();
                    onFeedback?.(`↺ Reset ${s} leg to neutral`);
                  }
                }
              }
            };
          }

          const spineChain = ['pelvis', 'lumbar', 'thorax', 'neck', 'head'];
          return {
            label: `Spine & Head (${activeMeta?.label || grp.joint}${planeTag})`,
            items: [
              { id: 'enc1',       label: `Enc1 → ${grp.joint} Pitch`, color: COL.shoulder },
              { id: 'encLoad',    label: `EncL → ${grp.joint} Yaw`,   color: COL.wrist },
              { id: 'enc2',       label: `Enc2 → ${grp.joint} Roll`,  color: COL.blue },
              { id: 'jog',        label: `Jog → Turntable Body Yaw`,  color: COL.turntable },
              { id: 'gainA',      label: `Pelvis Pitch`,              color: COL.shoulder },
              { id: 'hiA',        label: `Lumbar Flex`,               color: COL.elbow },
              { id: 'midA',       label: `Thorax Flex`,               color: COL.wrist },
              { id: 'lowA',       label: `Head Nod`,                  color: COL.fingers },
              { id: 'gainB',      label: `Pelvis Yaw`,                color: COL.shoulder },
              { id: 'hiB',        label: `Thorax Twist`,              color: COL.wrist },
              { id: 'midB',       label: `Neck Turn`,                 color: COL.thumb },
              { id: 'lowB',       label: `Head Turn`,                 color: COL.fingers },
              { id: 'faderA',     label: `${grp.joint} Pitch`,        color: COL.shoulder },
              { id: 'faderB',     label: `${grp.joint} Roll`,         color: COL.elbow },
              { id: 'crossfader', label: `${grp.joint} Yaw`,          color: COL.wrist },
              { id: 'pflA',       label: `Cycle Spine Joint`,         color: COL.fingers },
              { id: 'cue',        label: `Zero Spine`,                color: '#ef4444' },
            ],
            bindings: {
              enc1:    { delta: (d, spd) => stepJointAxis(human, grp.joint, 'x', d, spd, 28) },
              encLoad: { delta: (d, spd) => stepJointAxis(human, grp.joint, 'y', d, spd, 28) },
              enc2:    { delta: (d, spd) => stepJointAxis(human, grp.joint, 'z', d, spd, 28) },
              jog:     { delta: (d, spd) => rotateHumanTurntable(human, d, spd) },
              gainA:   { get: () => getJointAxisNorm(human, 'pelvis', 'x'), set: (v) => setJointAxisNorm(human, 'gainA', 'pelvis', 'x', v) },
              hiA:     { get: () => getJointAxisNorm(human, 'lumbar', 'x'), set: (v) => setJointAxisNorm(human, 'hiA',   'lumbar', 'x', v) },
              midA:    { get: () => getJointAxisNorm(human, 'thorax', 'x'), set: (v) => setJointAxisNorm(human, 'midA',  'thorax', 'x', v) },
              lowA:    { get: () => getJointAxisNorm(human, 'head', 'x'),   set: (v) => setJointAxisNorm(human, 'lowA',  'head', 'x', v) },
              gainB:   { get: () => getJointAxisNorm(human, 'pelvis', 'y'), set: (v) => setJointAxisNorm(human, 'gainB', 'pelvis', 'y', v) },
              hiB:     { get: () => getJointAxisNorm(human, 'thorax', 'y'), set: (v) => setJointAxisNorm(human, 'hiB',   'thorax', 'y', v) },
              midB:    { get: () => getJointAxisNorm(human, 'neck', 'y'),   set: (v) => setJointAxisNorm(human, 'midB',  'neck', 'y', v) },
              lowB:    { get: () => getJointAxisNorm(human, 'head', 'y'),   set: (v) => setJointAxisNorm(human, 'lowB',  'head', 'y', v) },
              faderA:     { get: () => getJointAxisNorm(human, grp.joint, 'x'), set: (v) => setJointAxisNorm(human, 'faderA', grp.joint, 'x', v) },
              faderB:     { get: () => getJointAxisNorm(human, grp.joint, 'z'), set: (v) => setJointAxisNorm(human, 'faderB', grp.joint, 'z', v) },
              crossfader: { get: () => getJointAxisNorm(human, grp.joint, 'y'), set: (v) => setJointAxisNorm(human, 'crossfader', grp.joint, 'y', v) },
              pflA: {
                press: (on) => {
                  if (!on) return;
                  const idx = spineChain.indexOf(grp.joint);
                  human.selectJoint(spineChain[(idx + 1) % spineChain.length]);
                }
              },
              cue: {
                press: () => {
                  const neut = globalThis.HumanPresets?.POSE_PRESETS?.neutral?.joints;
                  if (!neut) return;
                  human.history?.pushSnapshot();
                  spineChain.forEach((j) => {
                    if (neut[j]) human.pose[j] = { ...neut[j] };
                  });
                  human.applyPose();
                  anchors.clear();
                  onFeedback?.('↺ Reset spine & head to neutral');
                }
              }
            }
          };
        }
      };
    }
}

globalThis.SceneControlRouter = SceneControlRouter;
if (typeof window !== 'undefined') window.SceneControlRouter = SceneControlRouter;
if (typeof module !== 'undefined' && module.exports) module.exports = SceneControlRouter;