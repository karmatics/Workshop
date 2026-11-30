/**
 * MidiControllerProfiles.js
 * Canonical millimeter hardware geometry shared by both 3D (DjController)
 * and 2D (MidiSurface2D) views.
 */
(function (global) {
  'use strict';

  const registry = new Map();
  const aliases = new Map();

  const MIX101_PROFILE = {
    id: 'djtech_mix101',
    aliases: ['mix101', 'djtech-mix101'],
    name: 'DJ-Tech MIX-101',
    shortName: 'MIX-101',
    dimensions: {
      width: 210,
      depth: 140,
      cornerRadius: 9.0,
      footHeight: 15.5,
      bodyHeight: 37.0,
      topY: 52.5,
      topInset: 3.6
    },
    camera: {
      iso:   { pos: [-13.5, 17.5, 20.5], target: [0, 3.2, 0] },
      top:   { pos: [0, 32.0, 0.01],     target: [0, 4.5, 0] },
      front: { pos: [0, 5.0, 28.0],      target: [0, 3.3, 0] },
      rear:  { pos: [0, 4.5, -28.0],     target: [0, 3.3, 0] }
    },
    feet: [
      [-85, -49], [85, -49],
      [-85,  49], [85,  49]
    ],
    sectionsMm: [
      { x: -100, z: -64, w: 108, h: 128, label: 'MIXER // CH A · CH B' },
      { x: 11,   z: -64, w: 89,  h: 128, label: 'DECK // ENCODERS · JOG · TRANSPORT' }
    ],
    knobs: [
      { id: 'gainA', label: 'GAIN A', shortHw: 'GAIN', x: -84.0, z: -46.2, pointerColor: 0xdc2626, defaultColor: '#38bdf8', bipolar: false },
      { id: 'hiA',   label: 'HI A',   shortHw: 'HI',   x: -84.0, z: -22.4, pointerColor: 0xe2e8f0, defaultColor: '#38bdf8', bipolar: true },
      { id: 'midA',  label: 'MID A',  shortHw: 'MID',  x: -84.0, z:   1.4, pointerColor: 0xe2e8f0, defaultColor: '#38bdf8', bipolar: true },
      { id: 'lowA',  label: 'LOW A',  shortHw: 'LOW',  x: -84.0, z:  25.2, pointerColor: 0xe2e8f0, defaultColor: '#38bdf8', bipolar: true },
      { id: 'gainB', label: 'GAIN B', shortHw: 'GAIN', x:  -4.0, z: -46.2, pointerColor: 0xdc2626, defaultColor: '#a78bfa', bipolar: false },
      { id: 'hiB',   label: 'HI B',   shortHw: 'HI',   x:  -4.0, z: -22.4, pointerColor: 0xe2e8f0, defaultColor: '#a78bfa', bipolar: true },
      { id: 'midB',  label: 'MID B',  shortHw: 'MID',  x:  -4.0, z:   1.4, pointerColor: 0xe2e8f0, defaultColor: '#a78bfa', bipolar: true },
      { id: 'lowB',  label: 'LOW B',  shortHw: 'LOW',  x:  -4.0, z:  25.2, pointerColor: 0xe2e8f0, defaultColor: '#a78bfa', bipolar: true }
    ],
    faders: [
      { id: 'faderA',     label: 'CH A',    x: -57.5, z: -2.0, horizontal: false, travel: 45.0, initial: 0.72, defaultColor: '#00f2fe' },
      { id: 'faderB',     label: 'CH B',    x: -30.5, z: -2.0, horizontal: false, travel: 45.0, initial: 0.72, defaultColor: '#fbbf24' },
      { id: 'crossfader', label: 'X-FADER', x: -44.0, z: 44.5, horizontal: true,  travel: 45.0, initial: 0.50, defaultColor: '#f472b6', bipolar: true }
    ],
    encoders: [
      { id: 'enc1',    label: 'ENC 1', shortHw: '1',    x: 19.0, z: -43.5, defaultColor: '#ef4444' },
      { id: 'encLoad', label: 'LOAD',  shortHw: 'LOAD', x: 47.2, z: -47.6, defaultColor: '#22c55e' },
      { id: 'enc2',    label: 'ENC 2', shortHw: '2',    x: 75.5, z: -43.5, defaultColor: '#3b82f6' }
    ],
    jog: {
      id: 'jog',
      label: 'JOG',
      x: 47.2,
      z: 5.6,
      wellRadius: 31.2,
      outerRadius: 29.8,
      innerRadius: 20.8,
      height: 4.6,
      defaultColor: '#00f2fe'
    },
    buttons: [
      { id: 'pflA',   label: 'PFL A',  shape: 'square', x: -57.5, z: -50.4, size: 10.6, height: 2.6, color: 0x38bdf8, emissive: 0x0ea5e9, illuminated: true,  mode: 'momentary', defaultColor: '#38bdf8' },
      { id: 'pflB',   label: 'PFL B',  shape: 'square', x: -30.5, z: -50.4, size: 10.6, height: 2.6, color: 0x38bdf8, emissive: 0x0ea5e9, illuminated: true,  mode: 'momentary', defaultColor: '#38bdf8' },
      { id: 'fx1',    label: 'FX 1',   shape: 'round',  x:  20.5, z: -22.0, size: 11.4, height: 2.5, color: 0x38bdf8, emissive: 0x0ea5e9, illuminated: true,  mode: 'toggle',    defaultColor: '#f59e0b' },
      { id: 'fx2',    label: 'FX 2',   shape: 'round',  x:  73.5, z: -22.0, size: 11.4, height: 2.5, color: 0x38bdf8, emissive: 0x0ea5e9, illuminated: true,  mode: 'momentary', defaultColor: '#06b6d4' },
      { id: 'ab',     label: 'A / B',  shape: 'round',  x:  23.1, z:  45.0, size: 12.4, height: 2.6, color: 0xfacc15, emissive: 0xca8a04, illuminated: true,  mode: 'toggle',    defaultColor: '#facc15' },
      { id: 'cue',    label: 'CUE',    shape: 'round',  x:  47.2, z:  45.0, size: 12.4, height: 2.6, color: 0xef4444, emissive: 0xb91c1c, illuminated: true,  mode: 'momentary', defaultColor: '#ef4444' },
      { id: 'play',   label: 'PLAY',   shape: 'round',  x:  71.4, z:  45.0, size: 12.4, height: 2.6, color: 0x84cc16, emissive: 0x4d7c0f, illuminated: true,  mode: 'toggle',    defaultColor: '#84cc16' },
      { id: 'select', label: 'SEL',    shape: 'round',  x:  83.6, z:  27.5, size:  4.6, height: 1.8, color: 0x22252a, emissive: 0x000000, illuminated: false, mode: 'momentary', defaultColor: '#84cc16' },
      { id: 'sync',   label: 'SYNC',   shape: 'round',  x:  77.8, z:  35.1, size:  4.6, height: 1.8, color: 0x22252a, emissive: 0x000000, illuminated: false, mode: 'momentary', defaultColor: '#38bdf8' }
    ],
    modeLeds: [
      { id: 'ledSampler',  label: 'SAMPLER',   x: 86.9, z: -9.6 },
      { id: 'ledLoop',     label: 'LOOP',      x: 89.3, z: -0.3 },
      { id: 'ledFx',       label: 'FX',        x: 89.5, z:  9.3 },
      { id: 'ledCueVinyl', label: 'CUE/VINYL', x: 87.6, z: 18.7 }
    ]
  };

  // Second swappable millimeter hardware profile
  const STUDIO_MATRIX_PROFILE = {
    id: 'studio_matrix_16',
    aliases: ['matrix16'],
    name: 'Studio Matrix 16',
    shortName: 'MATRIX-16',
    dimensions: { width: 210, depth: 140, cornerRadius: 9.0, footHeight: 15.5, bodyHeight: 37.0, topY: 52.5, topInset: 3.6 },
    sectionsMm: [
      { x: -100, z: -64, w: 102, h: 128, label: 'ROTARY MATRIX // 4x2 + DIAL' },
      { x: 6,    z: -64, w: 94,  h: 128, label: 'ENCODERS · FADERS · TRANSPORT' }
    ],
    knobs: [
      { id: 'gainA', label: 'K1', x: -85, z: -46, defaultColor: '#38bdf8', bipolar: false },
      { id: 'hiA',   label: 'K2', x: -61, z: -46, defaultColor: '#38bdf8', bipolar: true },
      { id: 'midA',  label: 'K3', x: -37, z: -46, defaultColor: '#38bdf8', bipolar: true },
      { id: 'lowA',  label: 'K4', x: -13, z: -46, defaultColor: '#38bdf8', bipolar: true },
      { id: 'gainB', label: 'K5', x: -85, z: -20, defaultColor: '#a78bfa', bipolar: false },
      { id: 'hiB',   label: 'K6', x: -61, z: -20, defaultColor: '#a78bfa', bipolar: true },
      { id: 'midB',  label: 'K7', x: -37, z: -20, defaultColor: '#a78bfa', bipolar: true },
      { id: 'lowB',  label: 'K8', x: -13, z: -20, defaultColor: '#a78bfa', bipolar: true }
    ],
    faders: [
      { id: 'faderA',     label: 'SLIDER A', x: 24, z: 4,  horizontal: false, travel: 45.0, initial: 0.5, defaultColor: '#00f2fe' },
      { id: 'faderB',     label: 'SLIDER B', x: 48, z: 4,  horizontal: false, travel: 45.0, initial: 0.5, defaultColor: '#fbbf24' },
      { id: 'crossfader', label: 'BLEND',    x: 68, z: 44, horizontal: true,  travel: 45.0, initial: 0.5, defaultColor: '#f472b6', bipolar: true }
    ],
    encoders: [
      { id: 'enc1',    label: 'ENC X', x: 24, z: -45, defaultColor: '#ef4444' },
      { id: 'encLoad', label: 'ENC Y', x: 53, z: -45, defaultColor: '#22c55e' },
      { id: 'enc2',    label: 'ENC Z', x: 82, z: -45, defaultColor: '#3b82f6' }
    ],
    jog: { id: 'jog', label: 'DIAL', x: -49, z: 26, wellRadius: 27, outerRadius: 25.5, innerRadius: 18, height: 4.6, defaultColor: '#00f2fe' },
    buttons: [
      { id: 'pflA',   label: 'PREV', shape: 'square', x: 72, z: -22, size: 10, mode: 'momentary', defaultColor: '#38bdf8' },
      { id: 'pflB',   label: 'NEXT', shape: 'square', x: 88, z: -22, size: 10, mode: 'momentary', defaultColor: '#a78bfa' },
      { id: 'fx1',    label: 'FN1',  shape: 'round',  x: 72, z: -3,  size: 10, mode: 'toggle',    defaultColor: '#f59e0b' },
      { id: 'fx2',    label: 'FN2',  shape: 'round',  x: 88, z: -3,  size: 10, mode: 'momentary', defaultColor: '#06b6d4' },
      { id: 'select', label: 'TGT',  shape: 'round',  x: 72, z: 16,  size: 10, mode: 'momentary', defaultColor: '#84cc16' },
      { id: 'sync',   label: 'VIEW', shape: 'round',  x: 88, z: 16,  size: 10, mode: 'momentary', defaultColor: '#38bdf8' },
      { id: 'ab',     label: 'A/B',  shape: 'round',  x: 16, z: 45,  size: 11, mode: 'toggle',    defaultColor: '#facc15' },
      { id: 'cue',    label: 'CUE',  shape: 'round',  x: 32, z: 45,  size: 11, mode: 'momentary', defaultColor: '#ef4444' },
      { id: 'play',   label: 'RUN',  shape: 'round',  x: 24, z: -24, size: 11, mode: 'toggle',    defaultColor: '#84cc16' }
    ],
    modeLeds: []
  };

  function register(profile) {
    if (!profile || !profile.id) throw new Error('Controller profile requires an id.');
    registry.set(profile.id, profile);
    aliases.set(profile.id, profile.id);
    if (Array.isArray(profile.aliases)) {
      for (const a of profile.aliases) aliases.set(a, profile.id);
    }
    if (typeof global.MidiSurface2D?.registerSchema === 'function') {
      global.MidiSurface2D.registerSchema(profile);
    }
    return profile;
  }

  function get(idOrProfile) {
    if (idOrProfile && (Array.isArray(idOrProfile.controls) || idOrProfile.dimensions)) return idOrProfile;
    const resolved = aliases.get(idOrProfile) || idOrProfile;
    return registry.get(resolved) || registry.get('djtech_mix101');
  }

  function list() {
    return Array.from(registry.values());
  }

  register(MIX101_PROFILE);
  register(STUDIO_MATRIX_PROFILE);

  const MidiControllerProfiles = { register, get, list };
  global.MidiControllerProfiles = MidiControllerProfiles;
  if (typeof module !== 'undefined' && module.exports) module.exports = MidiControllerProfiles;
})(typeof globalThis !== 'undefined' ? globalThis : window);