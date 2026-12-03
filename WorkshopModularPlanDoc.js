/**
 * WorkshopModularPlanDoc
 * Living Chapter 5 inside WorkshopDocs: captures the overarching 3D interaction
 * vision, current implementation status (pending browser test), SmartPlane UX
 * roadmap, Hierarchy Tree picking, Horizontal Support Surfaces & Soft Gravity,
 * GLB material editing, Basic3D-forked standalone apps, and step-by-step plan.
 */
class WorkshopModularPlanDoc {
  static getMeta() {
    return {
      kicker: 'Master Roadmap • Living Handoff Specification',
      title: '5. Modularization Plan, SmartPlane UX & Next-Gen 3D Vision',
      subtitle: 'Bringing AccuDraw & SmartLine precision into live 3D environments—with composable Basic3D-forked apps, object-relative SmartPlane widgets, hierarchy tree picking, horizontal support surfaces with soft gravity, and GLB material controls.'
    };
  }

  static manifest() {
    return [
      {
        section: 'vision-and-mission',
        partLabel: 'Part V — Vision & Architecture',
        title: '1. Reinventing How People Work in 3D + Lean Workshop Shell',
        blocks: [
          { id: 'ws_plan_vision', type: 'paragraph' },
          { id: 'ws_app_inventory', type: 'sidebar', kicker: 'App Topology', title: 'External Apps vs. Upcoming Basic3D Forks' }
        ]
      },
      {
        section: 'smartplane-widget-ux',
        partLabel: 'Part VI — SmartPlane Widget Evolution',
        title: '2. Object-Relative Modes, In-Scene Micro-Controls & Draggable Labels',
        blocks: [
          { id: 'ws_plan_smartplane_ux', type: 'paragraph' }
        ]
      },
      {
        section: 'tree-surfaces-materials',
        partLabel: 'Part VII — Assemblies, Support Surfaces & GLBs',
        title: '3. Hierarchy Tree Picking, Horizontal Surfaces (Soft Gravity) & GLB Materials',
        blocks: [
          { id: 'ws_plan_hierarchy_tree', type: 'paragraph' },
          { id: 'ws_plan_surfaces_gravity', type: 'sidebar', kicker: 'Real-World Intuition', title: 'Horizontal Support Surfaces & Soft Gravity Spec' },
          { id: 'ws_plan_glb_materials', type: 'paragraph' }
        ]
      },
      {
        section: 'consistent-contracts',
        partLabel: 'Part VIII — Shared Library & Wall Cutout',
        title: '4. Consistent Library Contracts & Fireplace Wall Opening',
        blocks: [
          { id: 'ws_plan_library_contract', type: 'paragraph' },
          { id: 'ws_plan_fireplace_cutout', type: 'sidebar', kicker: 'Architectural Cutout', title: 'Fireplace Wall Opening & Insertion Spec' }
        ]
      },
      {
        section: 'progress-tracker',
        partLabel: 'Part IX — Current State & Step-by-Step Queue',
        title: '5. Current Implementation Status & Phased Execution Log',
        blocks: [
          { id: 'ws_plan_progress_log', type: 'paragraph' },
          { id: 'ws_plan_next_step', type: 'sidebar', kicker: 'Clean Thread Handoff', title: 'Immediate Next Steps & Browser Test Checklist' }
        ]
      }
    ];
  }

  static ws_plan_vision() {
      return [
        '**Core Mission — Reinventing 3D Interaction**: Rob Brown invented **AccuDraw** and **SmartLine** (used for 30+ years at Bentley Systems in MicroStation). The goal here is to bring that fluid, CAD-grade spatial power directly into *any* live 3D environment—so users do not have to leave an environment and enter a heavy traditional CAD program just to work with precision.',
        '**Design Philosophy — Casual by Default, Explicit Extra Steps for Precision**: Most of the time, moving a coffee cup on a table should just move it smoothly (while quietly respecting natural constraints like **soft surface gravity**). The system must **never** behave like an over-eager autocomplete—hunting in the background, grabbing unrelated vertices on completely different planes, or popping up unsolicited snap suggestions while casually dragging. When exact precision *is* wanted, the user takes deliberate extra steps—invoking **Tentative Point (`LMB + RMB`)** strictly on the frontmost hit element, **Two-Point Place Mode (`📍 PLACE`)**, or **AccuDraw**.',
        '**Trimming Workshop into a Lean Shell**: `Workshop` should become as small as possible—mostly documentation plus the lightweight glue that discovers and strings independent 3D apps together dynamically.'
      ];
    }
  static ws_app_inventory() {
    return [
      '• **Already External Apps (Verified on Disk)**: `ChristmasTree` (`src/HoloChristmasTree.js`), `Gears` (`HypoidGearGenerator.js`), `human` (`src/Human.js`), `PleasureAndPain`, `teacup` (`src/Teacup.js`), `DjController`, `Fireplace` (`src/HoloFireplace.js`), `FireplaceClaude` (`src/FireplaceFire.js`), `CyberSteamPunk` (`EspressoMachine.js` — Steampunk Coffee Maker), `ElfHouse`.',
      '• **Building App (`WorkshopBuilding`, fork of `Basic3D`)**: Architectural shell only (floor, cable trench, back/left/right/front brick & stone walls, arched window, mezzanine & spiral stairs, roof trusses, skyline, lighting, and the **framed Fireplace wall cutout**).',
      '• **Furniture & Props App (`WorkshopAssets`, fork of `Basic3D`)**: Selectable catalog of arbitrary standalone items (workbenches, desks, tables, shelves, server rack, chalkboard, synth desk, arcade, oscilloscope cart, Tesla coil, calibration block, etc.) that can be included selectively or as a preset layout.',
      '• **Articulated Lamp App (`WorkshopLamp`, fork of `Basic3D`)**: Standalone articulated red Luxo lamp with 2-bone IK + `AccuDrawManipulator` support.',
      '• **Shared Library (`Library/`)**: Holds common 3D interaction & asset infrastructure (`AccuDrawManipulator.js`, `ScenePropKit.js`, `ViewDepth3D.js`, `PlaneDrag3D.js`, `DropInAsset.js`, `GeometryInspector.js`, plus planned `SupportSurface3D.js`).'
    ];
  }

  static ws_plan_smartplane_ux() {
    return [
      'Upgrading `Library/AccuDrawManipulator.js` (SmartPlane) into a truly smart, self-contained 3D instrument:',
      '• **World vs. Object-Relative Coordinate Modes**: Add a quick mode switch so SmartPlane can align either to **World coordinates** or **Object-Local coordinates** (rotating its plane axes cleanly with the target object\'s own rotation/tilt, even on scaled/rotated meshes).',
      '• **Camera-Facing In-Scene Micro-Controls Beside the Widget**: Instead of forcing mouse trips across the screen to a separate dialog box, attach a few compact, camera-facing (billboarded) interactive buttons/chips directly beside the 3D SmartPlane ring—sized cleanly next to the widget so they are easy to click with the mouse, feel integrated into the gizmo, and never obscure the geometry underneath.',
      '• **Unobtrusive, Draggable Pop-Up Labels with Offset Memory**: Telemetry and action labels that pop up near the manipulator must stay out of the way of the object\'s geometry, allow the user to **drag them further away** if they ever get in the way, and **remember that custom dragged offset** across selections.'
    ];
  }

  static ws_plan_hierarchy_tree() {
    return [
      '**Hierarchy Tree Picking & Default Intermediate Selection**: Every scene assembly forms a parent-child tree (e.g., `Room → Main Workbench → Desk Lamp → Shade`, or `CustomGroup → Table + Cups`).',
      '• **Smart Intermediate Default**: Clicking a part in a hierarchy should select a sensible intermediate level by default—NOT blindly the deepest mesh leaf and NOT blindly the whole room trunk. For example, clicking the desk lamp selects and moves the *lamp* while leaving the *desk* in place; clicking the desk moves the desk assembly.',
      '• **Inline Tree Stepping UI**: Expose an intuitive hierarchy breadcrumb / up-down control right with the selection (`🔼 Parent / Trunk` and `🔽 Child / Leaf`, plus `🔗 Group` / `✂️ Dissolve`) so the user can effortlessly walk up to move the whole desk+lamp together or drill down to tweak an individual sub-part.'
    ];
  }

  static ws_plan_surfaces_gravity() {
    return [
      '• **Horizontal Support Surfaces (`flatSurface`)**: Floors, tabletops, desk wings, shelves, benches, and pedestals are tagged as horizontal support surfaces (`SurfaceRegistry` / `SupportSurface3D`).',
      '• **Gravity-Aware Grounding**: Props can be marked gravity-aware and associated with a support surface so they naturally stay seated on top of that surface when dragged or resized (and drop cleanly onto the surface below).',
      '• **Top-Up Orientation**: While resting on a horizontal surface, gravity-aware objects stay oriented **top-up**—rotating freely in the horizontal plane (Yaw) without accidentally tipping or rolling through the tabletop.',
      '• **Soft Constraints (No Rigid Physics Lock-In)**: We intentionally avoid full rigid-body collision blocking. Objects may intersect or overlap if desired, and users can freely lift an object into mid-air (floating) or toggle gravity off whenever creative placement calls for it.'
    ];
  }

  static ws_plan_glb_materials() {
    return [
      '**Sketchfab / GLB Asset Pipeline & Material Controls**: External `.glb` / `.gltf` assets (such as Sketchfab furniture and props) already look great out of the box, and `Workshop` / `WorkshopAssets` should let users drop them in seamlessly alongside procedural props.',
      '• **Consistent Material Editing**: Expose lightweight material controls (color tint, roughness, metalness, clearcoat, chrome/clay/wireframe presets, emissive boost) uniformly for imported GLBs and `Basic3D`-forked apps—paired with `ScenePropKit` default transform capture so both materials and transforms stay tidy and resettable.'
    ];
  }

  static ws_plan_library_contract() {
    return [
      'Every extracted app and prop follows a consistent contract backed by shared `Library/` modules (`AccuDrawManipulator.js`, `ScenePropKit.js`, `ViewDepth3D.js`, `PlaneDrag3D.js`):',
      '• **Unified Entrypoint**: Each app exposes `buildInto(THREE, parent, opts)` / `mountInto(appOrThree, parent, opts)` and returns a root `THREE.Group` registered via `ScenePropKit.registerProp(...)` with `userData.isRoomPropRoot = true` and `userData.accuDrawHints`.',
      '• **Consistent Default Transform Normalization**: On mount, every prop captures its initial/default `{ position, quaternion, scale }` in `userData._origRoomTransform`. Single objects reset via `manip.restoreDefaultTransform()` (`↺ Default`), and the entire workshop normalizes **position, rotation, and scale** via `restoreAllRoomTransforms()` (`↺ Reset All`).',
      '• **Consistent Direct-3D Interaction**: All props attach `AccuDrawManipulator` (`SmartPlane`, `Dial`, `Resize`, and optional `TwoBoneIKSolver3D`) using the exact same interaction rules.'
    ];
  }

  static ws_plan_fireplace_cutout() {
    return [
      '• **Right Wall Cutout (`z: -0.48 .. +0.58`, `y: 0 .. 0.98`)**: Cut through the stone plinth and lower brick masonry between the `-0.70` and `+0.80` pilasters, framed with a stone hearth sill and mantel lintel.',
      '• **Behavior When Absent vs. Mounted**: When `HoloFireplace` is disabled, the wall has a clean open architectural hole (brick/stone never clips across it). When enabled, `HoloFireplace.mountInto` seats flush inside the `1.06m × 0.98m` opening at `[3.92, 0.0, 0.05]`, `rotationY: -Math.PI * 0.5`.'
    ];
  }

  static ws_plan_progress_log() {
          return [
            '• **Note on Documentation**: All planning and handoff records live right here inside `WorkshopDocs` (no separate markdown files).',
            '• **Steps 1–11 (Implemented)**: `ScenePropKit`, `SupportSurface3D`, `HierarchyGroupKit`, World/Local SmartPlane + auto-hiding 3D chips + draggable HUD, `MaterialStudio3D`, `SelectionOutlineFX`, under-balcony `HoloFireplace` + `EspressoMachine`, `TentativeSnap3D` (`LMB + RMB` → `LMB` Accept → Move/Place → `RMB` Reset).',
            '• **Step 12 (Implemented — KeyCommandHandler, Wall Sticking, Compass Sizing & Exhibit Toggles)**: Fixed unwanted static 6-pointed cursor in `AccuDraw.js`; added view-adaptive `syncScaleToView` and `AL`/`AW` local-coordinate support; wired `KeyCommandHandler` + `PopupBox` into both `AccuDrawManipulator` and `Workshop` (`T`/`F`/`S`/`I`, `C→CR/CL/CC/...` lazy CAD drawing tools, `V→...` view, `E→...` exhibits); added vertical wall surfaces to `SupportSurface3D` so wall props stick flush to walls; added dynamic Luxo Lamp IK bounds and `Minimal Room` / Holo Tree toggles.'
          ];
        }

  static ws_plan_next_step() {
        return [
          '**Immediate Testing & Next Architecture Step**:',
          '1. **Test `KeyCommandHandler` in Workshop**: Hover the 3D canvas and try `T`/`F`/`S`/`I`, `V`→`O` (wobble), `E`→`T` (tree), or `C`→`R` / `C`→`L` to lazily summon AccuDraw Rectangle / Path; also test `T`/`F`/`S`/`W`/`P`/`G`/`Space` while SmartPlane is open on a prop.',
          '2. **Test Wall Sticking & Lamp IK**: Drag the Acoustic Guitar, Wall Clock, or Chalkboard along the walls (`🧲 Wall` / `☁️ Float`), and drag the Red Luxo Lamp head in `IK Aim` mode after moving the lamp.',
          '3. **Milestone 6 (Next)**: Fork `Basic3D` into standalone `WorkshopBuilding`, `WorkshopLamp`, and `WorkshopAssets` apps and trim `CyberpunkWorkshop.js` into lean orchestration.'
        ];
      }
}

globalThis.WorkshopModularPlanDoc = WorkshopModularPlanDoc;
if (typeof window !== 'undefined') window.WorkshopModularPlanDoc = WorkshopModularPlanDoc;
if (typeof module !== 'undefined' && module.exports) module.exports = WorkshopModularPlanDoc;