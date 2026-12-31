// ============================================================================
// WorkshopRoomLayout - Declarative Room Asset Placement Manifest
// Places canonical +Z-front AssetCatalog assets into the Workshop shell
// using small, focused layout tables and single-purpose helpers.
// ============================================================================
class WorkshopRoomLayout {

  static getFurnitureLayout() {
      return [
        { id: 'main_workbench', assetId: 'main_workbench', group: 'furniture', pos: [-0.30, 0, -2.07], rotY: 0, label: 'Main Workbench & Monitors' },
        { id: 'primitive_chair', assetId: 'primitive_desk_chair', group: 'furniture', pos: [-0.35, 0, -1.18], rotY: Math.PI, ref: '_primitiveChairGroup' },
        { id: 'left_shelf_0', assetId: 'storage_rack', group: 'furniture', pos: [-3.48, 0, -1.85], rotY: Math.PI * 0.5, label: 'Storage Rack 1' },
        { id: 'left_shelf_1', assetId: 'storage_rack', group: 'furniture', pos: [-3.48, 0, -0.80], rotY: Math.PI * 0.5, label: 'Storage Rack 2' },
        { id: 'gas_tank_0', assetId: 'gas_cylinder', group: 'furniture', pos: [-3.48, 0, -2.76], rotY: 0.4, opts: { colorKey: 'crateTeal' }, label: 'Gas Cylinder 1' },
        { id: 'gas_tank_1', assetId: 'gas_cylinder', group: 'furniture', pos: [-3.16, 0, -2.80], rotY: -0.2, opts: { colorKey: 'crateRed' }, label: 'Gas Cylinder 2' },
        { id: 'server_rack', assetId: 'server_rack', group: 'furniture', pos: [-3.46, 0, 0.50], rotY: Math.PI * 0.5, label: 'Server Rack' },
        { id: 'breaker_box', assetId: 'breaker_box', group: 'furniture', pos: [-3.84, 1.52, 1.55], rotY: Math.PI * 0.5, label: 'Breaker Box' },
        { id: 'east_bench', assetId: 'east_bench', group: 'furniture', pos: [3.48, 0, -1.62], rotY: -Math.PI * 0.5, label: 'East Side Bench & Printer' },
        { id: 'tool_pegboard', assetId: 'tool_pegboard', group: 'furniture', pos: [3.83, 1.24, 0.05], rotY: -Math.PI * 0.5, label: 'Wall Tool Pegboard' },
        { id: 'wall_monitor', assetId: 'wall_monitor', group: 'furniture', pos: [3.83, 2.66, 0.05], rotY: -Math.PI * 0.5, label: 'Wall Monitor' },
        { id: 'oscilloscope_cart', assetId: 'oscilloscope_cart', group: 'furniture', pos: [3.18, 0, 1.04], rotY: -0.35 - Math.PI * 0.5, label: 'Oscilloscope Cart' },
        { id: 'center_stage_marker', assetId: 'center_stage_marker', group: 'floor', pos: [0.05, 0, 1.15], rotY: 0 },
        { id: 'GearsExhibitMountPlinth', assetId: 'gears_plinth', group: 'furniture', pos: [1.18, 0, 0.06], rotY: -0.62, label: 'Hypoid Gears Table & Rig', ref: '_gearsPlinthGroup' }
      ];
    }
  static getPropsLayout() {
    return [
      { id: 'wall_clock', assetId: 'wall_clock', group: 'backWall', pos: [-2.96, 3.12, -3.02], rotY: 0, label: 'Workshop Clock' },
      { id: 'nixie_wall_shelf', assetId: 'nixie_wall_shelf', group: 'backWall', pos: [2.95, 2.02, -3.03], rotY: 0, label: 'Nixie Wall Shelf' },
      { id: 'neon_cat_sign', assetId: 'neon_cat_sign', group: 'backWall', pos: [0.55, 3.10, -3.38], rotY: 0, label: 'Neon Cat Sign' },
      { id: 'wall_gyro_art', assetId: 'wall_gyro_art', group: 'backWall', pos: [-2.55, 3.74, -3.03], rotY: 0, label: 'Kinetic Gyro Art' },
      { id: 'exhaust_fan', assetId: 'exhaust_fan', group: 'backWall', pos: [2.55, 2.95, -3.03], rotY: 0, label: 'Exhaust Fan' },
      { id: 'blueprint_poster', assetId: 'blueprint_poster', group: 'backWall', pos: [1.95, 2.15, -3.03], rotY: 0, label: 'Blueprint Poster' },
      { id: 'terrarium_dome', assetId: 'bio_terrarium', group: 'backWall', pos: [-0.68, 0.965, -3.02], rotY: 0, label: 'Bio-Mushroom Terrarium' },
      { id: 'herb_planter', assetId: 'uv_herb_planter', group: 'backWall', pos: [2.15, 1.17, -2.92], rotY: 0, label: 'UV Herb Planter' },
      { id: 'nixie_dock', assetId: 'nixie_dock', group: 'quirkyProps', pos: [0.74, 0.895, -2.26], rotY: 0, label: 'Nixie Clock Dock' },
      { id: 'floor_toolbox', assetId: 'floor_toolbox', group: 'furniture', pos: [0.35, 0, -1.55], rotY: -0.25, label: 'Amber Toolbox' },
      { id: 'tesla_coil', assetId: 'tesla_coil_cart', group: 'quirkyProps', pos: [2.35, 0, -2.42], rotY: 0, label: 'Tesla Coil Cart' },
      { id: 'fire_extinguisher', assetId: 'fire_extinguisher', group: 'rightWall', pos: [3.74, 0.81, 1.18], rotY: -Math.PI * 0.5, label: 'Fire Extinguisher' },
      { id: 'wall_dimmer', assetId: 'wall_dimmer', group: 'rightWall', pos: [3.83, 1.66, 1.18], rotY: -Math.PI * 0.5, label: 'Wall Dimmer Box' },
      { id: 'wire_spools', assetId: 'wire_spools', group: 'rightWall', pos: [3.83, 1.90, -2.05], rotY: -Math.PI * 0.5, label: 'Wire Spools Rack' },
      { id: 'ceiling_monitor', assetId: 'ceiling_monitor', group: 'ceiling', pos: [-0.95, 4.10, -0.65], rotY: 0.35, label: 'Ceiling Scope Monitor' },
      { id: 'left_gauge_cluster', assetId: 'wall_pressure_gauges', group: 'leftWall', pos: [-3.82, 2.52, 0.25], rotY: Math.PI * 0.5, label: 'Wall Pressure Gauges' },
      { id: 'steam_valve_0', assetId: 'steam_valve', group: 'leftWall', pos: [-3.82, 3.82, -1.95], rotY: Math.PI * 0.5, label: 'Steam Valve 1' },
      { id: 'steam_valve_1', assetId: 'steam_valve', group: 'leftWall', pos: [-3.82, 3.82, 0.05], rotY: Math.PI * 0.5, label: 'Steam Valve 2' },
      { id: 'steam_valve_2', assetId: 'steam_valve', group: 'leftWall', pos: [-3.82, 3.82, 1.55], rotY: Math.PI * 0.5, label: 'Steam Valve 3' },
      { id: 'floor_rug', assetId: 'floor_rug', group: 'quirkyProps', pos: [-0.35, 0.018, -1.20], rotY: 0.03, label: 'Studio Rug' },
      { id: 'wall_chalkboard', assetId: 'wall_chalkboard', group: 'frontWall', pos: [2.25, 1.75, 3.03], rotY: Math.PI, label: 'Wall Chalkboard' },
      { id: 'hologram_pedestal', assetId: 'hologram_pedestal', group: 'quirkyProps', pos: [2.16, 0, 2.34], rotY: Math.PI, label: 'Hologram Pedestal' },
      { id: 'desk_test_block', assetId: 'calibration_block', group: 'quirkyProps', pos: [0.22, 0.895, -1.80], rotY: 0, label: 'Desk Calibration Block', ref: '_deskTestBlock' }
    ];
  }

  static getEdisonSpecs() {
    return [
      { pos: [-0.35, 2.78, -1.85], col: 0xffaa22, hasLight: true, lightIntensity: 1.05 },
      { pos: [0.25, 2.58, 0.55], col: 0x00f0ff, hasLight: true, lightIntensity: 0.95 },
      { pos: [-2.10, 2.88, -0.80], col: 0xff22aa, hasLight: true, lightIntensity: 0.95 },
      { pos: [-1.45, 2.55, 0.45], col: 0x22ff88, hasLight: true, lightIntensity: 0.95 },
      { pos: [-1.15, 3.05, -2.25], col: 0x4488ff, hasLight: false },
      { pos: [1.35, 2.92, -1.35], col: 0xaa55ff, hasLight: false },
      { pos: [-2.65, 2.75, 0.85], col: 0xffdd44, hasLight: false },
      { pos: [1.65, 2.85, 0.85], col: 0xff5533, hasLight: false },
      { pos: [-0.45, 3.15, 1.45], col: 0x33ffcc, hasLight: false }
    ];
  }

  static getPlantSpecs() {
    return [
      { x: -0.96, y: 2.68, z: -2.76, roofY: 4.95, seed: 11, potted: false },
      { x: -0.44, y: 2.94, z: -2.68, roofY: 5.15, seed: 23, potted: false },
      { x:  0.08, y: 2.54, z: -2.82, roofY: 5.30, seed: 37, potted: false },
      { x:  0.58, y: 2.84, z: -2.68, roofY: 5.12, seed: 53, potted: false },
      { x:  1.02, y: 2.44, z: -2.84, roofY: 4.92, seed: 71, potted: false },
      { x:  1.18, y: 0.965, z: -2.96, roofY: null, seed: 89, potted: true },
      { x: -1.10, y: 0.965, z: -2.96, roofY: null, seed: 103, potted: true },
      { x: -2.75, y: 3.12, z: -0.70, roofY: 4.28, seed: 127, potted: false },
      { x:  2.35, y: 3.18, z: -0.70, roofY: 4.42, seed: 149, potted: false }
    ];
  }

  static createContext(ws) {
    if (typeof AssetCatalog === 'undefined') return null;
    return AssetCatalog.createBuildContext(ws.THREE, {
      materials: ws._materials,
      edgeMaterials: ws._edgeMaterials,
      meshes: ws.meshes,
      edgeLines: ws.edgeLines
    });
  }

  static placeAsset(ws, spec, ctx) {
      if (typeof AssetCatalog === 'undefined' || !ws.THREE) return null;
      const parent = ws.groups[spec.group] || ws.root;
      const obj = AssetCatalog.buildAsset(ws.THREE, spec.assetId, {
        ctx, parent, instanceId: spec.id, label: spec.label, surfaceOwner: 'workshop', ...(spec.opts || {})
      });
      if (!obj) return null;

      obj.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      obj.rotation.y = spec.rotY || 0;
      obj.updateMatrixWorld(true);

      // Capture the REAL placed room transform so "Reset All" restores home positions instead of (0,0,0)
      if (typeof globalThis.ScenePropKit !== 'undefined') {
        globalThis.ScenePropKit.registerProp(obj, {
          id: spec.id || obj.userData?.roomPropId,
          label: spec.label || obj.userData?.roomPropLabel,
          forceDefault: true
        });
      } else {
        obj.userData._origRoomTransform = {
          position: obj.position.clone(),
          quaternion: obj.quaternion.clone(),
          scale: obj.scale.clone()
        };
      }

      obj.traverse((n) => {
        if (n.isMesh && !n.userData.architectural) {
          n.userData.architectural = true;
          n.userData.preserveMaterial = true;
        }
        if (n.name === 'workshopCenterMonitorScreen') ws.droneCamScreenMesh = n;
        if (spec.assetId === 'tesla_coil_cart' && n.isMesh) n.userData.workshopAction = 'teslaCoil';
        else if (spec.assetId === 'hologram_pedestal' && n.isMesh) n.userData.workshopAction = 'hologram';
      });

      if (spec.ref) ws[spec.ref] = obj;
      if (obj.userData.dimmerKnobMesh) ws._dimmerKnobMesh = obj.userData.dimmerKnobMesh;
      if (typeof obj.userData.updateFn === 'function') {
        ws._animatedAssetUpdates = ws._animatedAssetUpdates || [];
        ws._animatedAssetUpdates.push(obj.userData.updateFn);
      }
      return obj;
    }
  static populateRoom(ws) {
        const ctx = this.createContext(ws);
        if (!ctx) return false;
        ws._animatedAssetUpdates = [];

        for (const spec of this.getArchitectureLayout()) {
          const obj = this.placeAsset(ws, spec, ctx);
          if (obj && spec.cutoutId && typeof globalThis.ScenePropKit !== 'undefined') {
            const wallDef = ws.getWallCutout?.(spec.cutoutId) || ws._wallCutouts?.get(spec.cutoutId);
            const wallPlane = (wallDef?.wall === 'left' || wallDef?.wall === 'right') ? 'side' : 'front';
            globalThis.ScenePropKit.setCapabilities(obj, {
              cutoutId: spec.cutoutId,
              manipulatorHints: {
                defaultPlane: wallPlane,
                allowedPlanes: [wallPlane],
                allowRotate: false,
                allowScale: false,
                gravityAware: false
              },
              onTransformChanged: (curObj, fullSave) => {
                const c = ws.getWallCutout?.(spec.cutoutId) || ws._wallCutouts?.get(spec.cutoutId);
                if (!c) return;
                const centerU = (c.wall === 'front' || c.wall === 'back') ? curObj.position.x : curObj.position.z;
                const patch = { centerU, enabled: curObj.visible };
                if (c.kind === 'circle') patch.centerY = curObj.position.y;
                else if (c.kind === 'rect') patch.bottomY = curObj.position.y - (c.height || 0.65) * 0.5;
                else patch.bottomY = curObj.position.y;
                if (fullSave) ws.setWallCutout?.(spec.cutoutId, patch);
              },
              onToggleVisible: (vis) => ws.setWallCutout?.(spec.cutoutId, { enabled: vis })
            });
          } else if (obj && spec.assetId === 'mezzanine_balcony_stairs' && typeof globalThis.ScenePropKit !== 'undefined') {
            globalThis.ScenePropKit.setCapabilities(obj, {
              manipulatorHints: {
                defaultPlane: 'top',
                allowRotate: false,
                allowScale: false
              }
            });
          }
        }
        const noRotIds = new Set([
          'center_stage_marker', 'floor_rug', 'wall_monitor', 'breaker_box',
          'tool_pegboard', 'nixie_wall_shelf', 'wall_chalkboard', 'wall_dimmer',
          'exhaust_fan', 'wall_pressure_gauges', 'blueprint_poster'
        ]);
        for (const spec of this.getFurnitureLayout()) {
          const obj = this.placeAsset(ws, spec, ctx);
          if (obj && noRotIds.has(spec.assetId)) {
            obj.userData.accuDrawHints = { ...(obj.userData.accuDrawHints || {}), allowRotate: false };
            if (spec.assetId === 'center_stage_marker') obj.userData.accuDrawHints.allowScale = false;
          }
        }
        for (const spec of this.getPropsLayout()) {
          const obj = this.placeAsset(ws, spec, ctx);
          if (obj && noRotIds.has(spec.assetId)) {
            obj.userData.accuDrawHints = { ...(obj.userData.accuDrawHints || {}), allowRotate: false };
          }
        }
        ws._rollingIslandGroup = ws._gearsPlinthGroup || null;
        ws._buildLuxoLamp?.(ws.groups.furniture, -1.60, 0.895, -2.06, 1.15);
        this.populatePlants(ws, ws._plantLushness || 1.25);
        this.populateEdisonLights(ws);
        return true;
      }
  static populateEdisonLights(ws) {
    const THREE = ws.THREE;
    const g = ws.groups.ceiling;
    const ctx = this.createContext(ws);
    if (!g || !ctx || !THREE) return;

    ws._hangingGlowItems = [];
    for (const spec of this.getEdisonSpecs()) {
      const [bx, by, bz] = spec.pos;
      const roofY = 5.42 - Math.abs(bx) * (1.25 / 4.0);
      const cordLen = Math.max(0.25, roofY - by);
      const lamp = AssetCatalog.buildAsset(THREE, 'edison_pendant_lamp', {
        ctx,
        parent: g,
        color: spec.col,
        cordLength: cordLen
      });
      if (lamp) {
        lamp.position.set(bx, roofY, bz);
        lamp.updateMatrixWorld(true);
      }
      if (spec.hasLight && ws.scene) {
        const pt = new THREE.PointLight(spec.col, spec.lightIntensity || 0.95, 6.2, 1.35);
        pt.position.set(bx, by - 0.18, bz);
        pt.userData.baseIntensity = pt.intensity;
        pt.userData.isHangingLight = true;
        ws.scene.add(pt);
        ws.lights.push(pt);
      }
    }
  }

  static populatePlants(ws, lushness = 1.25) {
    const pg = ws.groups.plants;
    const ctx = this.createContext(ws);
    if (!pg || !ctx || !ws.THREE) return;

    ws._plantLushness = Math.max(0.25, Math.min(2.0, Number(lushness) || 1.0));
    while (pg.children.length > 0) {
      const ch = pg.children[0];
      pg.remove(ch);
      ch.traverse((n) => { if (n.geometry) try { n.geometry.dispose(); } catch (e) {} });
    }

    for (const sp of this.getPlantSpecs()) {
      const cordLen = sp.potted ? 0 : Math.max(0.18, (sp.roofY || 4.8) - sp.y - 0.18);
      const obj = AssetCatalog.buildAsset(ws.THREE, sp.potted ? 'potted_plant' : 'hanging_plant', {
        ctx,
        parent: pg,
        seed: sp.seed,
        cordLength: cordLen
      });
      if (obj) {
        obj.position.set(sp.x, sp.potted ? sp.y : (sp.roofY || 4.8), sp.z);
        obj.updateMatrixWorld(true);
      }
    }
  }

  static updateAnimatedProps(ws, dtSec) {
    if (!Array.isArray(ws._animatedAssetUpdates)) return;
    for (const fn of ws._animatedAssetUpdates) {
      try { fn(dtSec); } catch (e) {}
    }
  }

  static getArchitectureLayout() {
      return [
        {
          id: 'mezzanine_balcony_stairs', assetId: 'mezzanine_balcony_stairs', group: 'frontWall',
          pos: [-1.78, 0, 2.23], rotY: Math.PI, label: 'Mezzanine Balcony & Spiral Stairs',
          opts: { balconyWidth: 4.12, balconyDepth: 1.62, balconyHeight: 2.62, stairRadius: 0.86, stairSteps: 13 }
        },
        { id: 'workshop_arched_window', assetId: 'workshop_arched_window', group: 'backWall', pos: [0, 0.88, -3.20], rotY: 0, label: 'Back Arched Window', cutoutId: 'back_arched_window' },
        { id: 'workshop_arched_door', assetId: 'workshop_arched_door', group: 'rightWall', pos: [4.00, 0, 2.00], rotY: -Math.PI * 0.5, label: 'East Arched Door', cutoutId: 'right_arched_door' },
        { id: 'workshop_oculus_window', assetId: 'workshop_oculus_window', group: 'frontWall', pos: [0, 4.05, 3.20], rotY: Math.PI, label: 'Loft Oculus Window', cutoutId: 'front_oculus_window' },
        { id: 'workshop_wall_vent', assetId: 'workshop_wall_vent', group: 'leftWall', pos: [-4.00, 3.25, 1.55], rotY: Math.PI * 0.5, label: 'Left Wall Louver Vent', cutoutId: 'left_wall_vent' },
        { id: 'skyline_tower_left', assetId: 'skyline_tower', group: 'skyline', pos: [-3.4, -2.0, -8.5], rotY: 0, label: 'Skyline Tower West', opts: { width: 3.2, height: 11.0, depth: 2.5, matKey: 'stoneDark', signColor: 'screenCyan' } },
        { id: 'skyline_tower_center', assetId: 'skyline_tower', group: 'skyline', pos: [0.6, -2.2, -10.2], rotY: 0, label: 'Skyline Spire Center', opts: { width: 2.8, height: 14.0, depth: 2.8, matKey: 'concrete', hasAntenna: true, signColor: 'accentMagenta' } },
        { id: 'skyline_tower_right', assetId: 'skyline_tower', group: 'skyline', pos: [4.2, -2.0, -8.8], rotY: 0, label: 'Skyline Tower East', opts: { width: 3.6, height: 9.5, depth: 2.4, matKey: 'stoneDark' } }
      ];
    }
}

globalThis.WorkshopRoomLayout = WorkshopRoomLayout;
if (typeof window !== 'undefined') window.WorkshopRoomLayout = WorkshopRoomLayout;
if (typeof module !== 'undefined' && module.exports) module.exports = WorkshopRoomLayout;