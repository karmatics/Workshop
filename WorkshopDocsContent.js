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
          '• **Under-Balcony Hearth (`x: -2.10, z: 2.84`)**: Framed **Cyberpunk Holo Fireplace** set into the Front Wall under the mezzanine loft, sticking cleanly forward into the room.',
          '• **East Café Bench (`x: 3.42, y: 0.88, z: -1.05`)**: Dedicated **Steampunk Coffee Maker** (`EspressoMachine`) clear of the 3D Printer and wall tools.',
          '• **Main Workbench (`z: -1.80`)**: Triple monitors, smart **Red Luxo Lamp** (2-bone IK + `AccuDrawManipulator`), **Desk Calibration Block**, Office Chair (`officechair.glb`), and Studio Microphone (`microphone.glb`).'
        ];
      }
  static ws_navigation_tips() {
      return [
        '• **View Navigation**: Left-drag on empty space, floor, or walls to orbit; right-drag to pan; scroll to zoom. Auto-cutaway walls automatically hide when the camera moves outside the brick perimeter (`|x| > 3.55`, `z > 2.75`, or `y > 4.05`).',
        '• **Select vs. Zoom**: A **single-click** on any prop selects it and attaches **SmartPlane** (2D planar move on the hinted surface plane—no 1D X/Y/Z rail clutter) *without* unexpectedly zooming the camera. **Double-click** any object whenever you want the camera to fly and zoom in on it.'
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
        'Every Human joint now runs through the **exact same `AccuDrawManipulator` SmartPlane engine** used by room props—rather than custom one-off gizmo code inside `Human`. `Human` simply supplies declarative context hints (`planeProvider` listing all `1..3` possible rotation planes for the selected joint, `allowTranslate: false` on pure rotation joints, or `allowTranslate: true` + `TwoBoneIKSolver3D` on IK wrists and ankles).',
        '• **Pure Rotation Joints (Shoulder, Elbow, Hip, Knee, Spine, Head)**: Shows a clean SmartPlane disc with a ticked outer bezel. **Tap inside the circle** to cycle through all possible joint planes (`Flex`, `Abduct`, `Twist`); **drag the rim, interior, or limb** to rotate within anatomical limits (`Shift` = 15° snap).',
        '• **2-Bone IK Hands & Feet**: Shows interior 2D arrows + ticked outer bezel. **Drag inside** to reach in 2D via 2-bone IK, **tap inside** to flip the IK plane, and **drag the outer rim** to rotate the wrist or ankle directly without switching modes.'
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
          title: 'Free-Form 3D Manipulation, Grouping, and Dual-Speed AccuDraw',
          blocks: [
            { id: 'pa_ux_north_star', type: 'sidebar', kicker: 'Direction & Design Principles', title: 'What We Are Aiming For: Effortless, Interconnected 3D' },
            { id: 'pa_free_vs_accudraw', type: 'paragraph' },
            { id: 'pa_grouping', type: 'paragraph' },
            { id: 'pa_roadmap', type: 'sidebar', kicker: 'Active Engineering Plan', title: 'Library Milestones (Multi-Thread Continuity)' },
            { id: 'pa_glb_pipeline', type: 'sidebar', kicker: 'Asset Pipeline', title: 'Sketchfab & Custom GLB Ingestion' }
          ]
        }
      ];
    }

  static pa_free_vs_accudraw() {
        return [
          'Click **any movable object** or **Human joint** in the Workshop for smooth, casual manipulation—or use **Tentative Point (`LMB + RMB` chord)** anytime (even outside CAD mode) as a precision starting point:',
          '• **1. Tentative Point (`LMB + RMB` or Middle-Click)**: Press Left + Right mouse buttons together on any visible object. `TentativeSnap3D` projects strictly to the frontmost visible element (failing cleanly if nothing is under the cursor) and **always jumps to the closest Vertex** (or circular cap center) on that hit face, displaying the MicroStation Tentative Crosshair (`⌖ VERTEX`).',
          '• **2. Accept (`LMB`) to Grab & Move Without Dragging**: Left-click (`LMB`) to **Accept** the Tentative Point. It immediately grabs the object, anchors **SmartPlane / AccuDraw** right at that exact vertex, sets `ViewDepth3D`, and begins **Click-Move-Click** motion (no dragging needed!). Flip planes (`Space`, `T` Top, `F` Front), toggle World/Local (`W`), or index axes (`Ctrl`).',
          '• **3. Destination Tentative & Place, or Reset (`RMB`)**: While moving, press **`LMB + RMB`** on any target element to snap vertex-to-vertex, then **`LMB`** to place. Press **`RMB` (Reset)** at any time to reject a Tentative Point, cancel an active move, or dismiss SmartPlane.',
          '• **Casual Dragging & Auto-Hiding 3D Chips**: Dragging inside SmartPlane or on the object body moves smoothly with soft gravity (zero unsolicited background vertex jumping). The 3D chips beside SmartPlane automatically hide while moving and can be hidden via `⊟ HIDE` or restored via **`🏷️ Chips`** on the HUD.'
        ];
      }
  static pa_grouping() {
      return [
        'Use `Ctrl/Cmd + Click` (or `➕ Multi` in the Context Bar) to select multiple props, then click **`🔗 Group`** to combine them into a single `CustomGroup` that moves, rotates, and scales together with `AccuDrawManipulator`. Use **`✂️ Dissolve`** to break custom groups apart or **`🔓 Parts`** to drill into and adjust individual sub-meshes inside an assembly.'
      ];
    }
  static pa_glb_pipeline() {
    return [
      'Drop any `.glb` or `.gltf` file onto the viewport or `GlbPropInspector` to auto-normalize scale, measure live world bounds (`minY`, `maxY`, `worldSize`), apply studio chrome/material overrides, or inspect articulated sub-meshes like `officechair.glb` swivel + pneumatic lift.'
    ];
  }

  static pa_ux_north_star() {
        return [
          'The overarching goal of the Workshop is a **cohesive ecosystem of interconnected 3D systems**—props, GLB imports, articulated characters, gears, neural rigs, MIDI hardware, and cameras—that stay quiet during casual use and unlock full CAD precision on demand:',
          '• **Casual by Default, Precision Only on Deliberate Request**: Most of the time you just want to move a coffee cup across a table smoothly—without the UI acting like an over-eager autocomplete searching in the background and suggesting random vertices off other planes. Only natural physical expectations like **soft surface gravity** stay quietly active by default. Whenever you *do* want exact engineering precision, you take a deliberate extra step (**Tentative Point `LMB + RMB`**, **`📍 PLACE`**, or **AccuDraw**).',
          '• **Strict Hit-Element Tentative Points (`LMB + RMB`)**: A Tentative Point inspects only the single frontmost element right under your cursor (never reaching into the background behind it or scanning unrelated planes), snapping to corners/midpoints/centers on that visible hit face within a tight aperture, or the exact surface point.',
          '• **SmartPlane (2D Move + Rim Rotate + Interior Flip)**: Drag **inside** (or the object body) to move smoothly in 2D; **tap inside** to flip planes; and drag the **outer ticked ring** to rotate around the plane normal.',
          '• **Cursor-Targeted View Depth & Smart Wobble (`Library/ViewDepth3D.js`)**: Picking or finishing a move silently sets the view depth plane through SmartPlane without shifting the view; wheel zoom centers on your cursor on that depth plane, and 3D Camera Wobble pivots steadily around the active SmartPlane.'
        ];
      }

  static pa_roadmap() {
      return [
        '• **Milestones 1–6 (Done)**: Whole-group oriented bounding cage + `SelectionOutlineFX`, `ScenePropKit`, `SupportSurface3D`, `HierarchyGroupKit`, `MaterialStudio3D`, `TentativeSnap3D` (`LMB+RMB`), `KeyCommandHandler`, generic `Library/SceneObjectInteractor.js` + `Library/CameraViewTools.js`, and moving furniture/props/FX/GLB/MIDI into `WorkshopAssets`.',
        '• **Next Milestones**: (1) Factor remaining `accuCad` point-input/compass/drafting internals into modular `Library/` files (`AccuDrawCore`, `AccuDrawCompass3D`, lazy `AccuDrawDraftTools`); (2) Extract `WorkshopBuilding` shell from `CyberpunkWorkshop.js` so `Workshop` is purely a lean multi-app stage.'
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