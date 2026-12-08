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
      '• **External & Composed Apps**: `ChristmasTree` (`HoloChristmasTree`), `Gears` (`HypoidGearGenerator`), `human` (`Human`), `PleasureAndPain`, `teacup` (`Teacup`), `DjController`, `Fireplace` (`HoloFireplace`), `CyberSteamPunk` (`EspressoMachine`), and upcoming **`Piano3D` + GlowTunes YouTube-Sync Keyboard** (electronic/Wurlitzer-cased 88-key 3D asset shared with `AardvarkPlaylist`).',
      '• **`WorkshopAssets` (Modular Asset, Prop & Hardware Project)**: Owns `WorkshopMaterials.js`, `AssetCatalog.js`, `ExternalAssetAdapters.js`, `WorkshopFurniture.js`, `WorkshopPropsAndPlants.js`, `TeslaCoilFX.js`, `Microphone3D.js`, `GlbPropInspector.js`, `MidiControllerProfiles.js`, `MidiSurface2D.js`, `SceneControlRouter.js`, and `WorkshopMidiBridge.js`. Runs both standalone as an interactive asset showcase and dynamically via `Workshop._loadWorkshopAssetsBundle()`.',
      '• **Shared `Library/` Point, Object & View Stack**: `CameraViewTools.js` (fly-to, safe framing, wobble, walk, cursor pivot), `SceneObjectInteractor.js` (TentativeSnap3D `LMB+RMB`, SmartPlane `AccuDrawManipulator`, classic AccuDraw Move/Rotate/Copy, HierarchyGroupKit tree stepping/grouping, multi-select, Context Bar, KeyCommandHandler), `ViewDepth3D.js`, `SupportSurface3D.js`, `MaterialStudio3D.js`, `SelectionOutlineFX.js`, `ScenePropKit.js`.',
      '• **Lean `Workshop` Shell (`7` core files)**: Architectural building shell (`CyberpunkWorkshop.js`), lightweight app/exhibit glue (`Workshop.js`, `WorkshopRaycaster.js`, `WorkshopSidebarUI.js`), and living documentation (`WorkshopDocs*.js`).'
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
      '• **Parametric Multi-Wall Cutout (`front`, `right`, `left`)**: `CyberpunkWorkshop` exposes `getFireplaceCutout()`, `setFireplaceCutout(patch)`, `moveFireplaceCutout(center)`, `resizeFireplaceCutout(width, height)`, and `setFireplaceWall(wall, center)` with clean `_clearGroupMeshes()` disposal.',
      '• **Live Drag Coupling**: Dragging or resizing `holo_fireplace` via `AccuDrawManipulator` in `WorkshopRaycaster` calls `setFireplaceCutout()` in real time—sliding the wall hole, stone hearth, mantel, and flue across the front, right, or left walls while keeping `HoloFireplace` synced.'
    ];
  }

  static ws_plan_progress_log() {
      return [
        '• **Steps 1–3 (Completed)**: Built `WorkshopAssets/AssetCatalog.js` with canonical `+Z`-front, local `(0,0,0)` attachment origins (`floor`, `tabletop`, `wall`, `ceiling`), soft-gravity `seatable` flags, and `SupportSurface3D` surface declarations; migrated all furniture (`WorkshopFurniture.js`) and wall/lighting/plant/prop items (`WorkshopPropsAndPlants.js`) into 1-by-1 inspectable assets.',
        '• **Steps 4–6 (Completed)**: Added `WorkshopAssets/ExternalAssetAdapters.js`, Oriented Bounding-Box mode, declarative `WorkshopRoomLayout.js`, removed all 10 pre-split leftovers + 3 GLBs from `Workshop/` and `WorkshopAssets/src/`, and centralized GLBs/HDRs into `Assets/`.',
        '• **Steps 7–8 (Completed Dec 3, 2026)**: Split `Library/AccuDrawManipulator.js` (5,254L -> 2,755L + 7 submodules in `Library/manipulator/`), synced `Library/cad/` from `accuCad/js/` & deduplicated 39 shared CAD files out of `accuCad`, promoted `ModelLoader`, `Simple3dShapes`, and `JogShuttleWheel` to `Library/` with `Basic3D` upgraded as the Lego starter template, and implemented real-time `front`/`right`/`left` fireplace wall-cutout API + live `WorkshopRaycaster` drag coupling.'
      ];
    }

  static ws_plan_next_step() {
    return [
      '**Active Milestone — 3D Piano & GlowTunes YouTube-Sync in Workshop**:',
      '1. **Standalone Dual-Mode `Piano3D` Asset**: Extract/share the 88-key 3D keyboard (`KeyGeometry.js`, `KeyVisuals.js`, `Piano3DApp.js`) so it runs cleanly standalone (for fast lean LLM iteration) AND mounts into `WorkshopAssets` + `AardvarkPlaylist/GlowTunes` with zero code duplication.',
      '2. **Deeper Keys + Electronic/Wurlitzer Casing (`KeyboardCase3D.js`)**: Give the white keys real physical depth (instead of flat floating slabs) and wrap the keybed in a sleek electronic keyboard / Wurlitzer-style chassis (toggled off in GlowTunes 2D-aligned mode, toggled on in Workshop & standalone).',
      '3. **Workshop Registration + GlowTunes Sync**: Register the 3D Piano in `WorkshopAssets/ExternalAssetAdapters.js` (canonical `+Z` front, `tabletop`/`floor` seating) with MIDI + YouTube-synced GlowTunes playback hooks.',
      '4. **Demand-Paged Lean Contexts**: Use the new partial `visibilitySets` (`workshop-light`, `assets-integration-light`, `piano3d-only`, `glowtunes-piano-light`) and `application/luno-request` pulls so every future thread stays fast and focused.'
    ];
  }
}

globalThis.WorkshopModularPlanDoc = WorkshopModularPlanDoc;
if (typeof window !== 'undefined') window.WorkshopModularPlanDoc = WorkshopModularPlanDoc;
if (typeof module !== 'undefined' && module.exports) module.exports = WorkshopModularPlanDoc;