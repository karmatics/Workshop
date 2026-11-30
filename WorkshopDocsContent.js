/**
 * WorkshopDocsContent
 * Structured documentation chapters + HTML templates for the 3D Cyberpunk Workshop,
 * assembled dynamically via DocumentReader so notes, in-situ edits, Aardvark, and
 * Markdown export work seamlessly inside Luno.
 */
class WorkshopOverviewDoc {
  static getMeta() {
    return {
      kicker: 'Workshop Architecture • 3D Sandbox',
      title: 'The Cyberpunk Engineering Workshop',
      subtitle: 'Unifying the Pleasure & Pain Neural Machine, Parametric Human Rig, Hypoid Gears, Sketchfab GLBs, and AccuDraw in one live 3D studio.'
    };
  }

  static manifest() {
    return [
      {
        section: 'purpose',
        partLabel: 'Part I — Studio Purpose',
        title: 'Why the Workshop Exists',
        blocks: [
          { id: 'ws_intro_goal', type: 'paragraph' },
          { id: 'ws_spatial_zones', type: 'sidebar', kicker: 'Room Layout', title: 'Spatial Zones & Sightlines' },
          { id: 'ws_navigation_tips', type: 'paragraph' }
        ]
      }
    ];
  }

  static ws_intro_goal() {
    return [
      'The Workshop is an interactive 3D engineering stage designed to bring disparate 3D systems together in one coherent space: our **Pleasure & Pain neural network machine**, our parametric **Human** character rig, mechanical **Hypoid Gears**, **Teacups**, **Tesla Coil**, **DJ-Tech MIX-101 MIDI** hardware, and external `.glb` props imported from Sketchfab.',
      'Unlike a pure document app, you start directly inside the 3D room. This documentation drawer opens on demand so you can read, annotate, edit in-situ, and export specs without losing your camera or scene state.'
    ];
  }

  static ws_spatial_zones() {
    return [
      '• **Center Floor Stage (`x: 0.25, z: 0.25`)**: The Parametric Human / Mixamo / Robot character standing grounded at `y = 0`.',
      '• **Floor Pedestal Rig (`x: -1.55, z: 0.45`)**: The Pleasure & Pain 3D Neural Machine with cable trench feed.',
      '• **Circular Gears Peninsula (`x: 1.18, y: 0.86, z: 0.06`)**: Live Hypoid Gear assembly on the right wing of the workbench.',
      '• **Main Workbench (`z: -1.80`)**: Triple monitors, articulated Red Luxo Lamp, Office Chair (`officechair.glb`), and Studio Microphone (`microphone.glb`).'
    ];
  }

  static ws_navigation_tips() {
    return [
      'Use **left-drag** to orbit, **right-drag** to pan, and **scroll** to zoom. Auto-cutaway walls automatically fade when the camera passes outside the brick perimeter (`|x| > 3.55`, `z > 2.75`, or `y > 4.05`), while keeping your initial camera inside the open middle of the room with unobstructed sightlines.'
    ];
  }
}

class WorkshopPpmDoc {
  static getMeta() {
    return {
      kicker: 'Centerpiece Exhibit • Neural Dynamics',
      title: 'The Pleasure & Pain Machine',
      subtitle: 'Making reinforcement learning, reward signals, and punishment attenuation visually intuitive and tactile in 3D.'
    };
  }

  static manifest() {
    return [
      {
        section: 'ppm-core',
        partLabel: 'Part II — Neural Showcase',
        title: 'Visualizing Pleasure & Pain in a Neural Network',
        blocks: [
          { id: 'ppm_concept', type: 'paragraph' },
          { id: 'ppm_signals', type: 'quote' },
          { id: 'ppm_interaction', type: 'paragraph' }
        ]
      }
    ];
  }

  static ppm_concept() {
    return [
      'The **Pleasure & Pain Machine** mounted on the workshop floor pedestal demonstrates how artificial neural networks learn from valence signals. Instead of hiding weights inside opaque matrices, signal firing waves travel visibly across lattice nodes, brightening strengthened pathways on **Reward (Pleasure)** and damping or redirecting active routes on **Punishment (Pain)**.'
    ];
  }

  static ppm_signals() {
    return [
      'Reinforcement learning becomes immediately legible when you can watch a signal pulse propagate through a 3D lattice, trigger a reward or pain shock, and reshape future traversals in real time.'
    ];
  }

  static ppm_interaction() {
    return [
      'You can trigger firing sequences, deliver reward or punishment feedback directly from the workshop controls, voice commands (`"fire"`, `"reward"`, `"punish"`), or MIDI controller pads, and inspect the glowing emitter hub in shaded or hidden-line CAD wireframe modes.'
    ];
  }
}

class WorkshopHumanMidiDoc {
  static getMeta() {
    return {
      kicker: 'Articulated Rigging • Tactile Control',
      title: 'Smart Human Rig & Full-Limb MIDI Control',
      subtitle: 'Click any joint on an arm, leg, or spine to control the entire kinetic chain—including all 5 fingers—using rotary encoders and smart catch-up sliders.'
    };
  }

  static manifest() {
    return [
      {
        section: 'smart-limb',
        partLabel: 'Part III — Smart Limb & MIDI Mapping',
        title: 'Whole-Arm Control & Zero-Jump Catch-Up Sliders',
        blocks: [
          { id: 'hm_whole_arm', type: 'paragraph' },
          { id: 'hm_smart_sliders', type: 'sidebar', kicker: 'Slider Math', title: 'Relative-to-Full-Range Pickup' },
          { id: 'hm_gizmo_zoom', type: 'paragraph' }
        ]
      }
    ];
  }

  static hm_whole_arm() {
    return [
      'When you click any joint on an arm (`Shoulder`, `Elbow`, or `Wrist`), the controller switches into **Full-Arm Context** rather than locking you to one isolated axis. The 3 endless rotary encoders + jog wheel drive the clicked joint\'s `X / Y / Z` (flex, abduct, twist), while Bank A knobs drive **Shoulder Flex/Abduct/Twist + Elbow Flex**, Bank B knobs drive **Wrist Flex/Twist/Deviate + Thumb Opposition**, and the 3 faders drive **4-Finger Curl**, **Finger Spread**, and **Thumb Curl**.'
    ];
  }

  static hm_smart_sliders() {
    return [
      'Physical MIDI sliders and knobs report absolute values (`0..127`) that may not match a joint\'s current angle when you switch limbs. Our **Smart Catch-Up** interpolates from the slider\'s starting hardware position toward the full `[min..max]` joint limit in whichever direction you push—with **zero sudden jump**—and latches 1:1 as soon as you sweep across the value or reach an endpoint.'
    ];
  }

  static hm_gizmo_zoom() {
    return [
      'The 3D `RotationGizmo` scales cleanly with camera distance (`updateForCamera()`) using thin, translucent rings and subtle plane discs so zooming close onto fingers, wrists, or the head never obscures the surface you are posing.'
    ];
  }
}

class WorkshopPropsAccuDrawDoc {
  static getMeta() {
    return {
      kicker: 'Scene Assembly • Free 3D & Precision CAD',
      title: 'Object Grouping, GLB Props & Optional AccuDraw',
      subtitle: 'Move individual props or grouped assemblies freely in 3D, or toggle AccuDraw whenever exact orthogonal/polar placement is needed.'
    };
  }

  static manifest() {
    return [
      {
        section: 'props-accudraw',
        partLabel: 'Part IV — Manipulation & Grouping',
        title: 'Free 3D Placement, Groups, and AccuDraw',
        blocks: [
          { id: 'pa_free_vs_accudraw', type: 'paragraph' },
          { id: 'pa_grouping', type: 'paragraph' },
          { id: 'pa_glb_pipeline', type: 'sidebar', kicker: 'Asset Pipeline', title: 'Sketchfab & Custom GLB Ingestion' }
        ]
      }
    ];
  }

  static pa_free_vs_accudraw() {
    return [
      'Most workshop staging is organic—dragging chairs, lamps, guitars, and characters freely across floor and desk planes using `PlaneDrag3D`. Whenever you want exact engineering alignment (snapping distances, locking orthogonal axes, or aligning along a surface normal), toggle **AccuDraw** on demand.'
    ];
  }

  static pa_grouping() {
    return [
      'Related workshop props (such as a workbench with its monitors and desk mug, or a pedestal with its mounted exhibit) can be selected as a **Group** so they translate and rotate together cleanly without breaking local attachments.'
    ];
  }

  static pa_glb_pipeline() {
    return [
      'Drop any `.glb` or `.gltf` file onto the viewport or `GlbPropInspector` to auto-normalize scale, measure live world bounds (`minY`, `maxY`, `worldSize`), apply studio chrome/material overrides, or inspect articulated sub-meshes like `officechair.glb` swivel + pneumatic lift.'
    ];
  }
}

globalThis.WorkshopOverviewDoc = WorkshopOverviewDoc;
globalThis.WorkshopPpmDoc = WorkshopPpmDoc;
globalThis.WorkshopHumanMidiDoc = WorkshopHumanMidiDoc;
globalThis.WorkshopPropsAccuDrawDoc = WorkshopPropsAccuDrawDoc;
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { WorkshopOverviewDoc, WorkshopPpmDoc, WorkshopHumanMidiDoc, WorkshopPropsAccuDrawDoc };
}