// ============================================================================
// WorkshopSidebarUI - SidePanel Controls, Quick-Nav HUD & Trainer Dialog
// ============================================================================
class WorkshopSidebarUI {
  constructor(workshop) {
    this.w = workshop;
  }

  _setupUI() {
        const w = this.w;
        if (w.env && w.env.hideUi) return;

        const st = w._workshopSettings;
        const layerChecks = {};
        const feedback = makeElement(
          'div',
          { style: { marginTop: '6px', fontSize: '11px', color: '#888', fontFamily: 'monospace' } },
          'Cyberpunk Workshop ready. (T/F/S Views • C+R Draw • LMB+RMB Snap)'
        );
        w._feedbackEl = feedback;

        const makeGroup = (title, children, open = false, accent = '#7dd3fc') =>
          makeElement('details', { open, style: { marginBottom: '6px', padding: '4px 6px', background: '#11161f', border: '1px solid #263042', borderRadius: '5px' } }, [
            makeElement('summary', { style: { cursor: 'pointer', fontSize: '11px', fontWeight: 'bold', color: accent, userSelect: 'none' } }, title),
            makeElement('div', { style: { paddingTop: '5px' } }, children)
          ]);

        const exportBtn = makeElement('button', {
          style: {
            display: 'block', width: '100%', padding: '6px', marginTop: '6px',
            fontSize: '11px', fontWeight: 'bold', cursor: 'pointer',
            background: '#0f2d38', color: '#00f2fe', border: '1px solid #00f2fe66', borderRadius: '4px'
          },
          onclick: () => {
            if (!w.app?.renderer || !w.app?.scene || !w.app?.camera) return;
            w.app.renderer.render(w.app.scene, w.app.camera);
            const a = document.createElement('a');
            a.href = w.app.renderer.domElement.toDataURL('image/png');
            a.download = `cyberpunk-workshop-${w.workshopScene?._renderMode || 'view'}.png`;
            a.click();
            w._ensureRaycaster?.()?._showToast('📷 Saved PNG snapshot!', { tone: 'success' });
          }
        }, '📷 Save PNG Snapshot');

        const treeChk = makeElement('input', {
          type: 'checkbox', checked: st.christmasTreeEnabled !== false,
          onchange: async (e) => {
            st.christmasTreeEnabled = e.target.checked; w._saveSettings();
            await w.workshopScene?.setChristmasTreeEnabled?.(st.christmasTreeEnabled);
            feedback.textContent = st.christmasTreeEnabled ? '🔮 Hologram Stand mounted.' : '🔮 Hologram Stand removed.';
          }
        });
        const fireChk = makeElement('input', {
          type: 'checkbox', checked: st.fireplaceEnabled !== false,
          onchange: async (e) => {
            st.fireplaceEnabled = e.target.checked; w._saveSettings();
            await w.workshopScene?.setFireplaceEnabled?.(st.fireplaceEnabled);
            feedback.textContent = st.fireplaceEnabled ? '🔥 Fireplace mounted under balcony.' : '🔥 Fireplace removed.';
          }
        });
        const coffeeChk = makeElement('input', {
          type: 'checkbox', checked: st.coffeeMakerEnabled !== false,
          onchange: async (e) => {
            st.coffeeMakerEnabled = e.target.checked; w._saveSettings();
            await w.workshopScene?.setCoffeeMakerEnabled?.(st.coffeeMakerEnabled);
            feedback.textContent = st.coffeeMakerEnabled ? '☕ Steampunk Coffee Maker mounted.' : '☕ Steampunk Coffee Maker unmounted.';
          }
        });
        const pianoChk = makeElement('input', {
          type: 'checkbox', checked: st.pianoEnabled !== false,
          onchange: async (e) => {
            st.pianoEnabled = e.target.checked; w._saveSettings();
            await w.workshopScene?.setPianoEnabled?.(st.pianoEnabled);
            feedback.textContent = st.pianoEnabled ? '🎹 Walnut Piano + GlowTunes Studio mounted.' : '🎹 Walnut Piano unmounted.';
          }
        });

        const ensurePianoMounted = async () => {
          if (!w.workshopScene?.piano) {
            st.pianoEnabled = true; w._saveSettings();
            pianoChk.checked = true;
            await w.workshopScene?.setPianoEnabled?.(true);
          }
          return w.workshopScene?.piano || null;
        };

        const btnMinimal = makeElement('button', {
          style: {
            width: '100%', padding: '4px 6px', marginTop: '2px',
            fontSize: '10px', fontWeight: 'bold', cursor: 'pointer',
            background: '#161b22', color: '#94a3b8', border: '1px solid #30363d', borderRadius: '4px'
          },
          onclick: async () => {
            const anyComplexOn = Boolean(
              st.christmasTreeEnabled !== false || st.fireplaceEnabled !== false || st.coffeeMakerEnabled !== false ||
              st.pianoEnabled !== false || w._gearsExhibit?.isMounted || w._embeddedMachine || w._humans?.floor || w._djController
            );
            const next = !anyComplexOn;
            st.christmasTreeEnabled = next; st.fireplaceEnabled = next; st.coffeeMakerEnabled = next;
            st.pianoEnabled = next; st.gearsEnabled = next; st.machineEnabled = false; st.humanAutoSpawn = next;
            st.midiAutoSummon = next; st.micAutoSpawn = next;
            w._saveSettings();
            treeChk.checked = next; fireChk.checked = next; coffeeChk.checked = next; pianoChk.checked = next;
            await w.workshopScene?.setChristmasTreeEnabled?.(next);
            await w.workshopScene?.setFireplaceEnabled?.(next);
            await w.workshopScene?.setCoffeeMakerEnabled?.(next);
            await w.workshopScene?.setPianoEnabled?.(next);
            await w.toggleGearsExhibit(next, { focusCamera: false });
            if (!next && w._embeddedMachine) w._unmountNeuralMachine();
            await w.spawnHuman('floor', next);
            await w.setMidiAndMicEnabled(next);
            btnMinimal.textContent = next ? '🧹 Minimal Room (Hide Exhibits)' : '✨ Restore All Exhibits';
            feedback.textContent = next ? '✨ Restored full Workshop exhibits.' : '🧹 Minimal Workshop mode (clean shell & desk).';
          }
        }, '🧹 Minimal Room (Toggle All Exhibits)');

        const mkStandExBtn = (lbl, exId, title) => makeElement('button', {
          title,
          style: { padding: '2px 5px', fontSize: '10px', cursor: 'pointer', background: '#1e293b', color: '#e2e8f0', border: '1px solid #475569', borderRadius: '3px' },
          onclick: async () => {
            if (!w.workshopScene?.holoStand) {
              st.christmasTreeEnabled = true; w._saveSettings();
              treeChk.checked = true;
              await w.workshopScene?.setChristmasTreeEnabled?.(true);
            }
            const stand = w.workshopScene?.holoStand || w.workshopScene?.holoTree;
            await stand?.setExhibit?.(exId);
            if (stand && !stand.enabled) stand.setEnabled?.(true);
            feedback.textContent = `🔮 Stand projecting: ${exId.toUpperCase()}`;
          }
        }, lbl);

        const mkSmallBtn = (lbl, title, color, fn) => makeElement('button', {
          title,
          style: { padding: '2px 5px', fontSize: '10px', cursor: 'pointer', background: '#1e293b', color: color || '#e2e8f0', border: '1px solid #475569', borderRadius: '3px' },
          onclick: fn
        }, lbl);

        const externalExhibitsCard = makeElement('div', {
          style: { display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '6px', padding: '5px 6px', background: '#0e1624', border: '1px solid #26384e', borderRadius: '5px' }
        }, [
          makeElement('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '3px' } }, [
            makeElement('label', { style: { display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: '#34d399', fontWeight: 'bold', cursor: 'pointer' } }, [treeChk, '🔮 Holo Stand']),
            makeElement('div', { style: { display: 'flex', gap: '2px' } }, [
              mkStandExBtn('🎄', 'tree', 'Project Christmas Tree'),
              mkStandExBtn('🧬', 'dna', 'Project DNA Double Helix'),
              mkStandExBtn('🎃', 'pumpkin', 'Project Jack-o-Lantern'),
              makeElement('button', { title: 'Open Exhibit Settings', style: { padding: '2px 5px', fontSize: '10px', cursor: 'pointer', background: '#272042', color: '#e9d5ff', border: '1px solid #6366f1', borderRadius: '3px' }, onclick: () => { const s = w.workshopScene?.holoStand || w.workshopScene?.holoTree; s?.openActiveControls?.(w.env); } }, '⚙'),
              makeElement('button', { style: { padding: '2px 5px', fontSize: '10px', cursor: 'pointer', background: '#1e293b', color: '#6ee7b7', border: '1px solid #475569', borderRadius: '3px' }, onclick: () => { if (w.workshopScene?.holoTree?.getObject3D?.()) w.flyToObject(w.workshopScene.holoTree.getObject3D()); } }, '🎯')
            ])
          ]),
          makeElement('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '3px' } }, [
            makeElement('label', { style: { display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: '#38bdf8', fontWeight: 'bold', cursor: 'pointer' } }, [pianoChk, '🎹 Piano & GlowTunes']),
            makeElement('div', { style: { display: 'flex', gap: '2px' } }, [
              mkSmallBtn('📺', 'Open GlowTunes YouTube Play-Along', '#7dd3fc', async () => { (await ensurePianoMounted())?.openGlowTunesDialog?.(w.env); }),
              mkSmallBtn('▶', 'Play Rhodes/Wurlitzer Demo Chords', '#86efac', async () => { (await ensurePianoMounted())?.playDemo?.(); }),
              mkSmallBtn('🌈', 'Toggle GlowTunes Rainbow Keys', '#f472b6', async () => { (await ensurePianoMounted())?.toggleRainbowKeys?.(); }),
              mkSmallBtn('⚙', 'Open Piano Controls', '#e9d5ff', async () => { (await ensurePianoMounted())?.openControlsDialog?.(w.env); }),
              mkSmallBtn('🎯', 'Focus Camera on Piano', '#38bdf8', () => w._applyCameraPreset?.('piano-studio'))
            ])
          ]),
          makeElement('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' } }, [
            makeElement('label', { style: { display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: '#fb923c', fontWeight: 'bold', cursor: 'pointer' } }, [fireChk, '🔥 Holo Fireplace (Wall Cutout)']),
            makeElement('button', { style: { padding: '2px 6px', fontSize: '10px', cursor: 'pointer', background: '#1e293b', color: '#fdba74', border: '1px solid #475569', borderRadius: '3px' }, onclick: () => w._applyCameraPreset?.('fireplace') }, '🎯')
          ]),
          makeElement('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' } }, [
            makeElement('label', { style: { display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: '#facc15', fontWeight: 'bold', cursor: 'pointer' } }, [coffeeChk, '☕ Steampunk Coffee Maker']),
            makeElement('button', { style: { padding: '2px 6px', fontSize: '10px', cursor: 'pointer', background: '#1e293b', color: '#fde047', border: '1px solid #475569', borderRadius: '3px' }, onclick: () => w._applyCameraPreset?.('coffee-maker') }, '🎯')
          ]),
          btnMinimal
        ]);

        const studioRow = makeElement('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', marginBottom: '6px' } }, [
          makeElement('button', { style: { padding: '6px 4px', fontSize: '10.5px', fontWeight: 'bold', cursor: 'pointer', background: '#164e63', color: '#cffafe', border: '1px solid #22d3ee', borderRadius: '4px' }, onclick: async () => { (await w._ensurePropStudio())?.openDialog(); } }, '🧰 Props'),
          makeElement('button', { style: { padding: '6px 4px', fontSize: '10.5px', fontWeight: 'bold', cursor: 'pointer', background: '#0f3d4c', color: '#67e8f9', border: '1px solid #22d3ee', borderRadius: '4px' }, onclick: async () => { (await w._ensureGlbInspector())?.openDialog(w.env); } }, '📏 GLB Specs'),
          makeElement('button', { style: { padding: '6px 4px', fontSize: '10.5px', fontWeight: 'bold', cursor: 'pointer', background: '#0f2942', color: '#93c5fd', border: '1px solid #38bdf8', borderRadius: '4px' }, onclick: async () => { (await w._ensurePluginBus())?.openDialog(); } }, '🧩 Patchbay'),
          makeElement('button', { style: { padding: '6px 4px', fontSize: '10.5px', fontWeight: 'bold', cursor: 'pointer', background: '#072138', color: '#00f2fe', border: '1px solid #00f2fe', borderRadius: '4px' }, title: 'Open Workshop Documentation', onclick: () => w.openDocs() }, '📖 Docs'),
          makeElement('button', { style: { gridColumn: '1 / -1', padding: '6px 4px', fontSize: '10.5px', fontWeight: 'bold', cursor: 'pointer', background: '#312e81', color: '#e0e7ff', border: '1px solid #818cf8', borderRadius: '4px' }, title: 'Copy Full Scene JSON for LLM', onclick: () => w.copyLlmBundleToClipboard() }, '📋 Copy Full Scene LLM JSON')
        ]);

        const opticsSection = this._buildOpticsSection(st, feedback);
        const renderSection = this._buildRenderSection(st, feedback);
        const cameraSection = this._buildCameraSection(st, layerChecks, feedback);
        const layersSection = this._buildLayersSection(st, layerChecks, feedback);

        const content = makeElement('div', {}, [
          makeGroup('💡 Lighting & Render Mode', [opticsSection, renderSection], true, '#fbbf24'),
          makeGroup('🧩 Exhibits & Plug-ins', [
            externalExhibitsCard,
            this._buildMachineSection(st, feedback),
            this._buildGearsUiSection(feedback),
            studioRow
          ], true, '#7dd3fc'),
          makeGroup('🗂️ Scene Assets (On / Off)', [this._buildAssetTogglesSection(feedback)], false, '#34d399'),
          makeGroup('🎛️ MIX-101 MIDI & 🎙️ Mic', [w._buildMidiAndMicSection(feedback)], false, '#84cc16'),
          makeGroup('🧍 Humans & Robotic Body', [this._buildHumanUiSection(feedback)], false, '#a5b4fc'),
          makeGroup('📷 Camera & View Depth', [cameraSection], false, '#93c5fd'),
          makeGroup('🧱 Walls, Layers & Snapshot', [layersSection, exportBtn], false, '#cbd5e1'),
          this._buildAdvancedSection(feedback),
          feedback
        ]);

        if (w.env && (w.env.inlineUi || w.env.uiContainer)) {
          const host = w.env.uiContainer || w.rootElement;
          const panel = makeElement('div', {
            style: {
              position: w.env.uiContainer ? 'relative' : 'absolute',
              top: w.env.uiContainer ? 'auto' : '10px', left: w.env.uiContainer ? 'auto' : '10px',
              width: w.env.uiContainer ? '100%' : '236px',
              maxHeight: w.env.uiContainer ? 'none' : 'calc(100% - 20px)',
              overflowY: 'auto', background: 'rgba(15, 20, 28, 0.94)',
              border: w.env.uiContainer ? 'none' : '1px solid #30363d', borderRadius: '8px',
              padding: '10px', zIndex: 20, color: '#c9d1d9', fontSize: '12px', boxSizing: 'border-box'
            }
          }, [content]);
          host.appendChild(panel);
          w._inlineControlsEl = panel;
        } else {
          w.controlsDialog = UITools.makeDialog({
            env: w.env, title: 'Workshop Controls', contentElement: content,
            size: [268, 'auto'], position: [16, 20], onGeometryChange: () => {}
          });
        }

        w._ensurePropStudio();
        w._ensurePluginBus();
      }
  _buildOpticsSection(st, feedback) {
      const w = this.w;
      const studioChk = makeElement('input', { type: 'checkbox', id: 'wsStudioLights', checked: Boolean(st.studioLightsEnabled) });
      studioChk.onchange = () => {
        w.setStudioLightsEnabled(studioChk.checked);
        feedback.textContent = studioChk.checked ? 'Studio lights ON (slider-scaled)' : 'Studio lights OFF';
      };

      const lightVal = st.lightLevel !== undefined ? Number(st.lightLevel) : 0.45;
      const lightLabel = makeElement('span', { style: { color: '#fbbf24', fontFamily: 'monospace' } }, Math.round(lightVal * 100) + '%');
      const lightSlider = makeElement('input', {
        type: 'range', min: 0.0, max: 1.5, step: 0.05, value: lightVal,
        style: { width: '100%', cursor: 'pointer', marginTop: '2px', accentColor: '#fbbf24' },
        oninput: (e) => {
          const val = parseFloat(e.target.value);
          st.lightLevel = val;
          w._saveSettings();
          lightLabel.textContent = Math.round(val * 100) + '%';
          w.setWorkshopLightLevel(val);
        }
      });

      const fovVal = Number(st.fov) || 50;
      const fovLabel = makeElement('span', { style: { color: '#00f2fe', fontFamily: 'monospace' } }, fovVal + '°');
      const fovSlider = makeElement('input', {
        type: 'range', min: 35, max: 75, value: fovVal,
        style: { width: '100%', cursor: 'pointer', marginTop: '2px' },
        oninput: (e) => {
          const val = Number(e.target.value);
          st.fov = val;
          w._saveSettings();
          fovLabel.textContent = val + '°';
          if (w.app?.camera) {
            w.app.camera.fov = val;
            w.app.camera.updateProjectionMatrix();
          }
        }
      });

      const oscChk = makeElement('input', { type: 'checkbox', id: 'wsOscToggle', checked: Boolean(st.oscillationEnabled) });
      oscChk.onchange = () => {
        st.oscillationEnabled = oscChk.checked;
        w._saveSettings();
        if (st.oscillationEnabled && st.machineEnabled && w._embeddedMachine) {
          w.focusOnMachine(false);
        } else if (!st.oscillationEnabled && w.app?.camera && w.app?.controls) {
          w.app.controls._unwrapWobble?.();
          w.app.camera.lookAt(w.app.controls.target);
        }
      };

      const oscAmpSpan = makeElement('span', { style: { color: '#a5f3fc', fontFamily: 'monospace' } }, Number(st.oscillationRadius ?? 0.10).toFixed(2));
      const oscAmpSlider = makeElement('input', {
        type: 'range', min: 0.02, max: 0.35, step: 0.01, value: st.oscillationRadius ?? 0.10,
        style: { width: '100%', cursor: 'pointer', marginTop: '2px' },
        oninput: (e) => {
          const v = parseFloat(e.target.value);
          st.oscillationRadius = v;
          oscAmpSpan.textContent = v.toFixed(2);
          w._saveSettings();
        }
      });

      const oscSpdSpan = makeElement('span', { style: { color: '#a5f3fc', fontFamily: 'monospace' } }, Number(st.oscillationSpeed ?? 0.32).toFixed(2));
      const oscSpdSlider = makeElement('input', {
        type: 'range', min: 0.1, max: 2.5, step: 0.05, value: st.oscillationSpeed ?? 0.32,
        style: { width: '100%', cursor: 'pointer', marginTop: '2px' },
        oninput: (e) => {
          const v = parseFloat(e.target.value);
          st.oscillationSpeed = v;
          oscSpdSpan.textContent = v.toFixed(2);
          w._saveSettings();
        }
      });

      return makeElement('div', { style: { marginBottom: '7px' } }, [
        makeElement('div', { style: { display: 'flex', alignItems: 'center', marginBottom: '4px', fontSize: '11px', color: '#fde68a' } }, [
          studioChk,
          makeElement('label', { htmlFor: 'wsStudioLights', style: { marginLeft: '5px', cursor: 'pointer' } }, '💡 Studio Lights (Upper Boost)')
        ]),
        makeElement('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', color: '#8b949e' } }, [
          makeElement('span', {}, 'Workshop Lights'), lightLabel
        ]),
        lightSlider,
        makeElement('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', color: '#8b949e', marginTop: '4px' } }, [
          makeElement('span', {}, 'Lens FOV'), fovLabel
        ]),
        fovSlider,
        makeElement('div', { style: { display: 'flex', alignItems: 'center', marginTop: '5px', fontSize: '11px', color: '#a5f3fc', fontWeight: 'bold' } }, [
          oscChk,
          makeElement('label', { htmlFor: 'wsOscToggle', style: { marginLeft: '5px', cursor: 'pointer' } }, '🌀 3D Camera Wobble')
        ]),
        makeElement('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#8b949e', marginTop: '2px' } }, [
          makeElement('span', {}, 'Wobble Circle Size'), oscAmpSpan
        ]),
        oscAmpSlider,
        makeElement('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#8b949e', marginTop: '2px' } }, [
          makeElement('span', {}, 'Wobble Speed'), oscSpdSpan
        ]),
        oscSpdSlider
      ]);
    }

  _buildRenderSection(st, feedback) {
        const w = this.w;
        const renderModeSelect = makeElement('select', {
          style: {
            width: '100%', marginTop: '3px', background: '#0d1117', color: '#00f2fe',
            border: '1px solid #30363d', borderRadius: '4px', padding: '4px 6px',
            fontSize: '11px', fontFamily: 'monospace'
          },
          onchange: (e) => {
            const mode = e.target.value;
            st.renderMode = mode;
            w._saveSettings();
            w.workshopScene?.setRenderMode(mode);
            w._embeddedMachine?.setWorkshopRenderMode(mode);
            w._gearsExhibit?.setRenderMode(mode);
            feedback.textContent = 'View: ' + e.target.options[e.target.selectedIndex].text;
          }
        }, [
          makeElement('option', { value: 'shaded-edges' }, 'Shaded + Crisp Edges'),
          makeElement('option', { value: 'clay-edges' }, 'Clay Maquette + Edges'),
          makeElement('option', { value: 'wireframe-white' }, 'Wireframe (White BG, Hidden-Line)'),
          makeElement('option', { value: 'wireframe-dark' }, 'Wireframe (Dark BG, Hidden-Line)'),
          makeElement('option', { value: 'xray-white' }, 'X-Ray Wireframe (White BG)'),
          makeElement('option', { value: 'xray-dark' }, 'X-Ray Wireframe (Dark BG)'),
          makeElement('option', { value: 'shaded' }, 'Shaded Only (No Edges)')
        ]);
        renderModeSelect.value = st.renderMode || 'shaded-edges';

        const bboxChk = makeElement('input', {
          type: 'checkbox',
          id: 'wsBBoxOnlyChk',
          checked: Boolean(w._boundingBoxOnly),
          onchange: () => {
            w._boundingBoxOnly = bboxChk.checked;
            if (w.workshopScene) w.workshopScene._boundingBoxOnly = w._boundingBoxOnly;
            if (typeof AssetCatalog !== 'undefined' && w.workshopScene?.root && w.app?.THREE) {
              const n = AssetCatalog.setBoundingBoxMode(w.app.THREE, w.workshopScene.root, w._boundingBoxOnly);
              feedback.textContent = w._boundingBoxOnly
                ? `📦 Bounding-Box-Only ON (${n} asset boxes)`
                : '📦 Restored full 3D asset meshes';
            }
          }
        });

        return makeElement('div', { style: { marginBottom: '7px' } }, [
          makeElement('div', { style: { fontSize: '10px', color: '#8b949e', textTransform: 'uppercase', letterSpacing: '0.05em' } }, 'Render / Wireframe Mode'),
          renderModeSelect,
          makeElement('div', { style: { display: 'flex', alignItems: 'center', marginTop: '5px', fontSize: '11px', color: '#7dd3fc' } }, [
            bboxChk,
            makeElement('label', { htmlFor: 'wsBBoxOnlyChk', style: { marginLeft: '5px', cursor: 'pointer' } }, '📦 Bounding Boxes Only (All Assets)')
          ])
        ]);
      }
  _buildCameraSection(st, layerChecks, feedback) {
    const w = this.w;
    const applyPreset = (presetKey, opts = {}) => {
      if (!w.workshopScene || !w.app?.camera || !w.app?.controls) return;
      const p = w.workshopScene.getCameraPresets()[presetKey];
      if (!p) return;

      st.cameraPreset = presetKey;
      if (opts.instant) {
        w.app.camera.position.set(p.pos[0], p.pos[1], p.pos[2]);
        w.app.controls.target.set(p.target[0], p.target[1], p.target[2]);
        w.app.controls.update();
      } else {
        w._flyCameraTo(p.pos, p.target, { durationMs: 700 });
      }

      if (p.layers) {
        Object.entries(p.layers).forEach(([layerName, vis]) => {
          w.workshopScene.setLayerVisibility(layerName, vis);
          st.layers[layerName] = vis;
          if (layerChecks['layer_' + layerName]) layerChecks['layer_' + layerName].checked = vis;
        });
      }
      w._saveSettings();
      feedback.textContent = 'Camera: ' + p.label;
    };
    w._applyCameraPreset = applyPreset;

    const presetGrid = makeElement('div', {
      style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', marginTop: '3px' }
    });
    if (w.workshopScene) {
      Object.entries(w.workshopScene.getCameraPresets()).forEach(([key, p]) => {
        presetGrid.appendChild(makeElement('button', {
          style: {
            padding: '4px 5px', fontSize: '10.5px', cursor: 'pointer',
            background: '#161b22', color: '#e6edf3', border: '1px solid #30363d', borderRadius: '4px'
          },
          onclick: () => applyPreset(key)
        }, p.label));
      });
    }

    const depthBtn = makeElement('button', {
      title: 'Click any 3D object to set rotation depth (or hold Alt+Click anytime)',
      style: {
        display: 'block', width: '100%', marginTop: '5px', padding: '5px 6px',
        fontSize: '10.5px', fontWeight: 'bold', cursor: 'pointer',
        background: '#0f2d38', color: '#7dd3fc', border: '1px solid #38bdf866', borderRadius: '4px'
      },
      onclick: () => w.armSetDepth(null, feedback)
    }, '🎯 Set View Depth (Pivot)');
    w._depthBtnEl = depthBtn;

    return makeElement('div', { style: { marginBottom: '7px' } }, [
      makeElement('div', { style: { fontSize: '10px', color: '#8b949e', textTransform: 'uppercase', letterSpacing: '0.05em' } }, 'Camera Perspectives'),
      presetGrid,
      depthBtn
    ]);
  }

  _buildMachineSection(st, feedback) {
    const w = this.w;
    const machineQuickBtns = makeElement('div', {
      style: { display: st.machineEnabled ? 'flex' : 'none', gap: '4px', marginTop: '5px', flexWrap: 'wrap' }
    }, [
      makeElement('button', {
        style: { flex: '1', padding: '4px', fontSize: '10px', fontWeight: 'bold', background: '#ffdd00', color: '#111', border: 'none', borderRadius: '3px', cursor: 'pointer' },
        onclick: () => w._embeddedMachine?.triggerHighlightSequence()
      }, '⚡ Fire'),
      makeElement('button', {
        style: { flex: '0.7', padding: '4px', fontSize: '10px', fontWeight: 'bold', background: '#2ecc71', color: '#081c10', border: 'none', borderRadius: '3px', cursor: 'pointer' },
        onclick: () => w._embeddedMachine?.rewardPunish(true)
      }, '👍'),
      makeElement('button', {
        style: { flex: '0.7', padding: '4px', fontSize: '10px', fontWeight: 'bold', background: '#e74c3c', color: '#fff', border: 'none', borderRadius: '3px', cursor: 'pointer' },
        onclick: () => w._embeddedMachine?.rewardPunish(false)
      }, '👎'),
      makeElement('button', {
        title: 'Open AutoTrainer, Evolution & Full P&P App launcher',
        style: { flex: '1.3', padding: '4px', fontSize: '10px', fontWeight: 'bold', background: '#312e81', color: '#e0e7ff', border: '1px solid #818cf8', borderRadius: '3px', cursor: 'pointer' },
        onclick: () => this.openPleasureAndPainTrainer()
      }, '🧬 Trainer'),
      makeElement('button', {
        title: 'Rotate machine counter-clockwise',
        style: { flex: '0.6', padding: '4px', fontSize: '10px', fontWeight: 'bold', background: '#1e293b', color: '#7dd3fc', border: '1px solid #334155', borderRadius: '3px', cursor: 'pointer' },
        onclick: () => w.rotateMachine(-Math.PI / 8)
      }, '⟲'),
      makeElement('button', {
        title: 'Rotate machine clockwise',
        style: { flex: '0.6', padding: '4px', fontSize: '10px', fontWeight: 'bold', background: '#1e293b', color: '#7dd3fc', border: '1px solid #334155', borderRadius: '3px', cursor: 'pointer' },
        onclick: () => w.rotateMachine(Math.PI / 8)
      }, '⟳'),
      makeElement('button', {
        style: { flex: '0.9', padding: '4px', fontSize: '10px', fontWeight: 'bold', background: '#1e3a5f', color: '#bae6fd', border: 'none', borderRadius: '3px', cursor: 'pointer' },
        onclick: () => w.focusOnMachine(true)
      }, '🎯')
    ]);
    w._machineQuickBtnsEl = machineQuickBtns;

    const consoleChk = makeElement('input', {
      type: 'checkbox', id: 'wsConsole3dToggle', checked: st.consoleEnabled !== false,
      onchange: () => w.setConsoleIncluded(consoleChk.checked)
    });

    const scaleSpan = makeElement('span', { style: { color: '#00f2fe', fontFamily: 'monospace' } }, Number(st.machineScale || 0.42).toFixed(2));
    const machineScaleSlider = makeElement('input', {
      type: 'range', min: 0.20, max: 0.70, step: 0.01, value: st.machineScale || 0.42,
      style: { width: '100%', cursor: 'pointer', marginTop: '2px' },
      oninput: (e) => {
        const val = parseFloat(e.target.value);
        st.machineScale = val;
        scaleSpan.textContent = val.toFixed(2);
        w._saveSettings();
        if (st.machineEnabled && w._embeddedMachine && w.workshopScene) {
          const placement = w.workshopScene.buildMachineCradle('floor-pedestal', val, w._embeddedMachine._getFrameDims());
          w._embeddedMachine.setMountTransform([placement.x, placement.y, placement.z], placement.scale);
        }
      }
    });

    const machineChk = makeElement('input', { type: 'checkbox', id: 'machineToggle', checked: Boolean(st.machineEnabled) });
    w._machineToggleChk = machineChk;
    const machineLbl = makeElement('label', { htmlFor: 'machineToggle', style: { marginLeft: '5px', fontSize: '11px', fontWeight: 'bold', color: '#58d5ff', cursor: 'pointer' } }, 'Pleasure & Pain Neural Rig');
    machineChk.onchange = async () => {
      st.machineEnabled = machineChk.checked;
      w._saveSettings();
      if (machineChk.checked) {
        try {
          await w._mountNeuralMachine(feedback);
          machineQuickBtns.style.display = 'flex';
        } catch (err) {
          machineChk.checked = false;
          st.machineEnabled = false;
          w._saveSettings();
          machineQuickBtns.style.display = 'none';
          feedback.textContent = 'Machine load error: ' + err.message;
        }
      } else {
        w._unmountNeuralMachine();
        machineQuickBtns.style.display = 'none';
        feedback.textContent = 'Neural Machine unmounted.';
      }
    };

    return makeElement('div', { style: { marginBottom: '7px', padding: '5px 6px', background: '#11161f', border: '1px solid #26384e', borderRadius: '5px' } }, [
      makeElement('div', { style: { display: 'flex', alignItems: 'center' } }, [machineChk, machineLbl]),
      makeElement('div', { style: { display: 'flex', alignItems: 'center', marginTop: '4px', fontSize: '10.5px', color: '#fde68a' } }, [
        consoleChk,
        makeElement('label', { htmlFor: 'wsConsole3dToggle', style: { marginLeft: '5px', cursor: 'pointer' } }, '🎛 Include 3D Control Panel')
      ]),
      makeElement('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#8b949e', marginTop: '4px' } }, [
        makeElement('span', {}, 'Floor Rig Scale'), scaleSpan
      ]),
      machineScaleSlider,
      machineQuickBtns
    ]);
  }

  _buildGearsUiSection(feedback) {
    const w = this.w;
    const btnStyle = {
      padding: '4px 6px', fontSize: '10px', fontWeight: 'bold', cursor: 'pointer',
      background: '#1e293b', color: '#e2e8f0', border: '1px solid #334155', borderRadius: '3px'
    };
    const isGearsOn = w._workshopSettings.gearsEnabled !== false;
    const controlsWrap = makeElement('div', {
      style: { display: isGearsOn ? 'flex' : 'none', flexDirection: 'column', gap: '4px', marginTop: '5px' }
    });

    let lastNonZeroSpeed = 0.42;
    let isRunning = true;
    const speedSpan = makeElement('span', { style: { color: '#fbbf24', fontFamily: 'monospace' } }, '0.42');
    const speedSlider = makeElement('input', {
      type: 'range', min: '0', max: '1.50', step: '0.02', value: '0.42',
      style: { width: '100%', cursor: 'pointer', accentColor: '#fbbf24' },
      oninput: (e) => {
        const v = parseFloat(e.target.value);
        if (v > 0) { lastNonZeroSpeed = v; isRunning = true; }
        else { isRunning = false; }
        btnMotor.textContent = isRunning ? '⏸ Pause' : '▶ Run';
        speedSpan.textContent = v.toFixed(2);
        w._gearsExhibit?.setSpeed(v);
      }
    });

    const btnMotor = makeElement('button', {
      style: { ...btnStyle, flex: '1', background: '#2a2214', color: '#fde68a', borderColor: '#d97706' },
      onclick: () => {
        isRunning = !isRunning;
        const target = isRunning ? lastNonZeroSpeed : 0;
        speedSlider.value = String(target);
        speedSpan.textContent = target.toFixed(2);
        btnMotor.textContent = isRunning ? '⏸ Pause' : '▶ Run';
        w._gearsExhibit?.setSpeed(target);
      }
    }, '⏸ Pause');

    const gearsModes = [
      { id: 'machined', label: 'Machined' },
      { id: 'isomesh', label: 'Iso-Mesh' },
      { id: 'xray', label: 'X-Ray' },
      { id: 'zebra', label: 'Zebra' },
      { id: 'patches', label: 'Patches' }
    ];
    const modeBtns = {};
    const syncGearsModeBtns = (activeMode) => {
      gearsModes.forEach((m) => {
        const on = activeMode === m.id;
        modeBtns[m.id].style.background = on ? '#1d4ed8' : '#161b22';
        modeBtns[m.id].style.borderColor = on ? '#60a5fa' : '#334155';
        modeBtns[m.id].style.color = on ? '#ffffff' : '#94a3b8';
      });
    };
    const modeRow = makeElement('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '3px', marginTop: '2px' } }, gearsModes.map((m) => {
      const b = makeElement('button', {
        style: { ...btnStyle, fontSize: '9.5px', padding: '3px 4px', flex: '1 1 30%' },
        onclick: () => {
          w._workshopSettings.gearsRenderMode = m.id;
          w._saveSettings();
          syncGearsModeBtns(m.id);
          w._gearsExhibit?.gearsInstance?.setRenderMode?.(m.id);
          if (feedback) feedback.textContent = `Gears render: ${m.label}`;
        }
      }, m.label);
      modeBtns[m.id] = b;
      return b;
    }));
    syncGearsModeBtns(w._workshopSettings.gearsRenderMode || 'machined');

    const ringColInput = makeElement('input', {
      type: 'color', value: '#cbd5e1',
      style: { width: '24px', height: '18px', border: 'none', background: 'none', cursor: 'pointer' },
      oninput: (e) => w._gearsExhibit?.gearsInstance?.setMaterialSettings?.({ ringColor: e.target.value })
    });
    const pinColInput = makeElement('input', {
      type: 'color', value: '#d9a85c',
      style: { width: '24px', height: '18px', border: 'none', background: 'none', cursor: 'pointer' },
      oninput: (e) => w._gearsExhibit?.gearsInstance?.setMaterialSettings?.({ pinionColor: e.target.value })
    });

    const presetOptions = [
      ['steel_bronze', 'Mat: Steel & Bronze'],
      ['crimson_steel', 'Mat: Crimson & Steel'],
      ['crimson_gun', 'Mat: Gunmetal & Crimson'],
      ['cobalt_gold', 'Mat: Cobalt & Gold'],
      ['titanium_copper', 'Mat: Titanium & Copper'],
      ['emerald_brass', 'Mat: Emerald & Brass'],
      ['cad_clay', 'Mat: CAD Clay']
    ];
    const presetSel = makeElement('select', {
      style: { width: '100%', background: '#0d1117', color: '#fde68a', border: '1px solid #334155', borderRadius: '4px', padding: '3px 5px', fontSize: '10px', fontFamily: 'monospace' },
      onchange: (e) => {
        const key = e.target.value;
        w._workshopSettings.gearsMaterialPreset = key;
        w._saveSettings();
        const inst = w._gearsExhibit?.gearsInstance;
        if (inst?.setMaterialPreset?.(key)) {
          ringColInput.value = inst.matSettings.ringColor;
          pinColInput.value = inst.matSettings.pinionColor;
          if (feedback) feedback.textContent = `Gears material: ${e.target.options[e.target.selectedIndex].text}`;
        }
      }
    }, presetOptions.map(([val, lbl]) => makeElement('option', { value: val }, lbl)));
    presetSel.value = w._workshopSettings.gearsMaterialPreset || 'steel_bronze';

    const makeGeoRow = (label, key, min, max, step, fmt) => {
      const initVal = w._gearsExhibit?.gearsInstance?.gearParams?.[key] ?? (key === 'pinionTeeth' ? 11 : key === 'ringTeeth' ? 34 : key === 'offset' ? 0.42 : key === 'shaftAngleDeg' ? 90 : 23);
      const valSpan = makeElement('span', { style: { color: '#fbbf24', fontFamily: 'monospace', fontSize: '9.5px' } }, fmt(initVal));
      const inp = makeElement('input', {
        type: 'range', min: String(min), max: String(max), step: String(step), value: String(initVal),
        style: { width: '100%', cursor: 'pointer' },
        oninput: (e) => {
          const v = parseFloat(e.target.value);
          valSpan.textContent = fmt(v);
          const inst = w._gearsExhibit?.gearsInstance;
          if (inst?.updateGearParams) {
            inst.updateGearParams({ [key]: v }, { debounceMs: 45 });
          } else {
            w._gearsExhibit?.updateGearParams?.({ [key]: v });
          }
        }
      });
      return {
        sync: (v) => { inp.value = String(v); valSpan.textContent = fmt(v); },
        el: makeElement('div', { style: { display: 'flex', flexDirection: 'column', gap: '1px' } }, [
          makeElement('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '9.5px', color: '#94a3b8' } }, [
            makeElement('span', {}, label), valSpan
          ]),
          inp
        ])
      };
    };

    const gPin = makeGeoRow('Pinion Teeth', 'pinionTeeth', 7, 16, 1, (v) => `${Math.round(v)}`);
    const gRng = makeGeoRow('Ring Teeth', 'ringTeeth', 20, 44, 1, (v) => `${Math.round(v)}`);
    const gOff = makeGeoRow('Hypoid Offset', 'offset', 0.10, 0.54, 0.02, (v) => v.toFixed(2));
    const gAng = makeGeoRow('Shaft Angle', 'shaftAngleDeg', 70, 110, 1, (v) => `${Math.round(v)}°`);
    const geoDetails = makeElement('details', { style: { background: '#090e17', borderRadius: '4px', border: '1px solid #1e293b', padding: '3px 5px' } }, [
      makeElement('summary', { style: { cursor: 'pointer', fontSize: '10px', color: '#93c5fd', userSelect: 'none' } }, '📐 Gear Teeth, Offset & Angle (Adjusts Jig)'),
      makeElement('div', { style: { display: 'flex', flexDirection: 'column', gap: '3px', paddingTop: '4px' } }, [gPin.el, gRng.el, gOff.el, gAng.el])
    ]);

    const teethChk = makeElement('input', {
      type: 'checkbox', id: 'wsGearsTeethOnly', checked: false,
      onchange: () => w._gearsExhibit?.setTeethOnly(teethChk.checked)
    });

    w._syncGearsUiFromInstance = () => {
      const inst = w._gearsExhibit?.gearsInstance;
      if (!inst) return;
      syncGearsModeBtns(inst.renderMode || 'machined');
      if (inst.matSettings?.ringColor) ringColInput.value = inst.matSettings.ringColor;
      if (inst.matSettings?.pinionColor) pinColInput.value = inst.matSettings.pinionColor;
      if (inst.matSettings?.preset) presetSel.value = inst.matSettings.preset;
      if (inst.gearParams) {
        gPin.sync(inst.gearParams.pinionTeeth);
        gRng.sync(inst.gearParams.ringTeeth);
        gOff.sync(inst.gearParams.offset);
        gAng.sync(inst.gearParams.shaftAngleDeg);
      }
    };

    controlsWrap.append(
      makeElement('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#94a3b8' } }, [
        makeElement('span', {}, 'Motor Speed'), speedSpan
      ]),
      speedSlider,
      makeElement('div', { style: { display: 'flex', gap: '4px' } }, [
        btnMotor,
        makeElement('button', { style: { ...btnStyle, flex: '1' }, onclick: () => w._gearsExhibit?.openSettingsDialog() }, '⚙ Tune'),
        makeElement('button', { style: { ...btnStyle, flex: '1' }, onclick: () => w._gearsExhibit?.zoomToMeshingTeeth() }, '🔍 Mesh'),
        makeElement('button', { style: { ...btnStyle, flex: '1' }, onclick: () => w._gearsExhibit?.focusOnTable() }, '📋 Deck')
      ]),
      modeRow,
      presetSel,
      makeElement('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10px', color: '#94a3b8' } }, [
        makeElement('span', {}, 'Ring'), ringColInput, makeElement('span', {}, 'Pinion'), pinColInput
      ]),
      geoDetails,
      makeElement('div', { style: { display: 'flex', alignItems: 'center', fontSize: '10.5px', color: '#fde68a' } }, [
        teethChk,
        makeElement('label', { htmlFor: 'wsGearsTeethOnly', style: { marginLeft: '5px', cursor: 'pointer' } }, '🦷 Teeth-Only (Hide Jig)')
      ])
    );

    const gearsChk = makeElement('input', {
      type: 'checkbox', id: 'wsGearsToggle', checked: isGearsOn,
      onchange: async () => {
        try {
          const mounted = await w.toggleGearsExhibit(gearsChk.checked);
          w._workshopSettings.gearsEnabled = mounted;
          w._saveSettings();
          controlsWrap.style.display = mounted ? 'flex' : 'none';
          if (!mounted) teethChk.checked = false;
          if (feedback) feedback.textContent = mounted ? 'Hypoid Gears mounted on circular table.' : 'Hypoid Gears unmounted.';
        } catch (err) {
          gearsChk.checked = false;
          w._workshopSettings.gearsEnabled = false;
          w._saveSettings();
          controlsWrap.style.display = 'none';
          if (feedback) feedback.textContent = 'Gears error: ' + err.message;
        }
      }
    });

    return makeElement('div', {
      style: { marginBottom: '7px', padding: '5px 6px', background: '#11161f', border: '1px solid #45351e', borderRadius: '5px' }
    }, [
      makeElement('div', { style: { display: 'flex', alignItems: 'center' } }, [
        gearsChk,
        makeElement('label', { htmlFor: 'wsGearsToggle', style: { marginLeft: '5px', fontSize: '11px', fontWeight: 'bold', color: '#fbbf24', cursor: 'pointer' } }, '⚙ Hypoid Gears on Circular Table')
      ]),
      controlsWrap
    ]);
  }

  _buildHumanUiSection(feedback) {
    const w = this.w;
    const btnStyle = {
      padding: '4px 6px', fontSize: '10px', fontWeight: 'bold', cursor: 'pointer',
      background: '#161b22', color: '#e2e8f0', border: '1px solid #30363d', borderRadius: '4px'
    };

    const figBtns = {};
    const figs = [
      ['sculpted', 'Sculpted'],
      ['maleBot', 'Male Bot'],
      ['femaleBot', 'Female Bot'],
      ['highpolyBot', 'Robot']
    ];
    const figRow = makeElement('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3px' } }, figs.map(([fk, fl]) => {
      const b = makeElement('button', {
        style: { ...btnStyle, fontSize: '10px' },
        onclick: async () => {
          b.textContent = '⏳';
          await w.setHumanFigure(fk);
          b.textContent = fl;
          w._syncHumanUi?.();
        }
      }, fl);
      figBtns[fk] = b;
      return b;
    }));

    const poseSel = makeElement('select', {
      style: { width: '100%', background: '#0d1117', color: '#a5f3fc', border: '1px solid #30363d', borderRadius: '4px', padding: '3px 5px', fontSize: '10.5px', fontFamily: 'monospace' },
      onchange: async (e) => {
        if (!w._activeHuman) await w.spawnHuman('floor', true);
        w._activeHuman?.setPosePreset?.(e.target.value);
        w._updateHumanJointGizmo();
      }
    }, [
      ['contrapposto', 'Pose: Contrapposto'],
      ['neutral', 'Pose: Neutral Stand'],
      ['sit', 'Pose: Sit Relaxed'],
      ['stride', 'Pose: Stride'],
      ['crouch', 'Pose: Crouch'],
      ['apose', 'Pose: A-Pose'],
      ['tpose', 'Pose: T-Pose']
    ].map(([pk, pl]) => makeElement('option', { value: pk }, pl)));

    const btnFloor = makeElement('button', {
      style: { ...btnStyle, flex: '1', background: '#1e1b4b', color: '#c7d2fe', borderColor: '#6366f1' },
      onclick: async () => {
        const h = await w.spawnHuman('floor');
        if (h) await w.autoSummonMidiForTarget('human', 'gears_front_table');
        w._syncHumanUi?.();
      }
    }, '🧍 1.72m');

    const btnMini = makeElement('button', {
      style: { ...btnStyle, flex: '1', background: '#1e1b4b', color: '#c7d2fe', borderColor: '#6366f1' },
      onclick: async () => {
        const h = await w.spawnHuman('mini');
        if (h) await w.autoSummonMidiForTarget('human', 'operator_desk');
        w._syncHumanUi?.();
      }
    }, '🗿 0.28m');

    const btnDance = makeElement('button', {
      style: { ...btnStyle, flex: '1', color: '#f9a8d4' },
      onclick: () => w.toggleHumanDance()
    }, '💃 Dance');

    const btnFullUi = makeElement('button', {
      style: { ...btnStyle, flex: '1', background: '#0f2d38', color: '#fde68a', borderColor: '#f59e0b66' },
      onclick: () => w.openHumanEditor()
    }, '⚙ Studio');

    const btnRobotJson = makeElement('button', {
      style: { ...btnStyle, flex: '1.1', background: '#164e63', color: '#a5f3fc', borderColor: '#22d3ee88' },
      title: 'Copy raw robot.glb node & hand-island JSON to clipboard for finger rigging',
      onclick: async () => {
        let h = w._activeHuman;
        if (!h) h = await w.spawnHuman('floor', true);
        if (!h) return;
        if (!h.fbxExplorer && typeof FBXExplorer !== 'undefined') {
          h.fbxExplorer = new FBXExplorer(h);
        }
        if (!h.fbxExplorer) return;
        btnRobotJson.textContent = '⏳';
        const res = await h.fbxExplorer.copyRawRobotDiagnosticJSON();
        btnRobotJson.textContent = res.copied ? `✓ ${res.sizeKb}KB` : 'Console';
        if (feedback) {
          feedback.textContent = res.copied
            ? `✓ Copied Robot GLB + Hand-Island JSON (${res.sizeKb} KB)! Paste it into chat.`
            : 'Clipboard blocked; see console for Robot JSON.';
        }
        setTimeout(() => { btnRobotJson.textContent = '📋 Robot JSON'; }, 2200);
      }
    }, '📋 Robot JSON');

    const btnZoomHuman = makeElement('button', {
      style: { ...btnStyle, flex: '0.7', color: '#38bdf8' },
      onclick: async () => {
        const h = w._activeHuman || await w.spawnHuman('floor', true);
        if (h?.rootGroup) w.flyToObject(h.rootGroup);
      }
    }, '🔍');

    const jointReadout = makeElement('div', {
      style: { fontSize: '9.5px', fontFamily: 'monospace', color: '#a5f3fc' }
    }, 'Click any limb to drag 3D rings or pose with MIX-101.');

    w._syncHumanUi = () => {
      const hasFloor = Boolean(w._humans?.floor);
      const hasMini = Boolean(w._humans?.mini);
      btnFloor.textContent = hasFloor ? '✓ 1.72m' : '🧍 1.72m';
      btnMini.textContent = hasMini ? '✓ 0.28m' : '🗿 0.28m';
      const actFig = w._activeHuman?.figureModel || 'sculpted';
      Object.entries(figBtns).forEach(([k, b]) => {
        const on = k === actFig;
        b.style.background = on ? '#1d4ed8' : '#161b22';
        b.style.borderColor = on ? '#60a5fa' : '#30363d';
      });
      if (w._activeHuman?.selectedJoint) {
        jointReadout.textContent = `Active: ${w._activeHuman._variantKey === 'mini' ? 'Mini' : '1.72m'} [${w._activeHuman.selectedJoint}]`;
      }
    };
    w._syncHumanUi();

    return makeElement('div', {
      style: { display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '6px', padding: '6px', background: '#111626', border: '1px solid #3730a3', borderRadius: '5px' }
    }, [
      makeElement('div', { style: { display: 'flex', gap: '3px' } }, [btnFloor, btnMini, btnZoomHuman]),
      figRow,
      poseSel,
      makeElement('div', { style: { display: 'flex', gap: '3px' } }, [btnDance, btnFullUi, btnRobotJson]),
      jointReadout
    ]);
  }

  _buildLayersSection(st, layerChecks, feedback) {
    const w = this.w;
    const makeLayerToggle = (id, label, defaultVal, onChange) => {
      const chk = makeElement('input', { type: 'checkbox', id, checked: defaultVal });
      const lbl = makeElement('label', { htmlFor: id, style: { marginLeft: '5px', fontSize: '11px', cursor: 'pointer' } }, label);
      chk.onchange = () => onChange(chk.checked);
      layerChecks[id] = chk;
      return makeElement('div', { style: { display: 'flex', alignItems: 'center', marginTop: '3px' } }, [chk, lbl]);
    };

    const autoCutChk = makeElement('input', { type: 'checkbox', id: 'autoCutToggle', checked: st.autoCutaway !== false });
    autoCutChk.onchange = () => {
      st.autoCutaway = autoCutChk.checked;
      w._saveSettings();
      if (!st.autoCutaway && w.workshopScene) {
        Object.entries(st.layers).forEach(([k, v]) => w.workshopScene.setLayerVisibility(k, v !== false));
      }
    };

    const btnHalfRoom = makeElement('button', {
      style: {
        display: 'block', width: '100%', padding: '4px', marginTop: '5px', marginBottom: '3px',
        fontSize: '10.5px', cursor: 'pointer', background: '#1c2533', color: '#cbd5e1',
        border: '1px solid #334155', borderRadius: '4px'
      },
      onclick: () => {
        const hide = st.layers.frontWall !== false || st.layers.rightWall !== false || st.layers.ceiling !== false;
        const nextVal = !hide;
        ['frontWall', 'rightWall', 'ceiling'].forEach((k) => {
          st.layers[k] = nextVal;
          w.workshopScene?.setLayerVisibility(k, nextVal);
          if (layerChecks['layer_' + k]) layerChecks['layer_' + k].checked = nextVal;
        });
        w._saveSettings();
        feedback.textContent = nextVal ? 'All walls restored.' : 'Half-room cutaway ON.';
      }
    }, 'Toggle Half-Room (Front/Right/Roof)');

    return makeElement('div', { style: { marginBottom: '7px', padding: '5px 6px', background: '#11161f', border: '1px solid #263042', borderRadius: '5px' } }, [
      makeElement('div', { style: { fontSize: '10px', color: '#8b949e', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '2px' } }, 'Walls & Layers'),
      makeElement('div', { style: { display: 'flex', alignItems: 'center', marginBottom: '2px' } }, [
        autoCutChk,
        makeElement('label', { htmlFor: 'autoCutToggle', style: { marginLeft: '5px', fontSize: '11px', color: '#7dd3fc', fontWeight: '600', cursor: 'pointer' } }, 'Auto-Hide Blocking Walls')
      ]),
      btnHalfRoom,
      makeLayerToggle('layer_quirkyProps', 'Quirky Lab Clutter & Props', st.layers.quirkyProps !== false, (v) => { st.layers.quirkyProps = v; w._saveSettings(); w.workshopScene?.setLayerVisibility('quirkyProps', v); }),
      makeLayerToggle('layer_ceiling', 'Ceiling & Wood Beams', st.layers.ceiling !== false, (v) => { st.layers.ceiling = v; w._saveSettings(); w.workshopScene?.setLayerVisibility('ceiling', v); }),
      makeLayerToggle('layer_frontWall', 'Front Wall & Loft (+Z)', st.layers.frontWall !== false, (v) => { st.layers.frontWall = v; w._saveSettings(); w.workshopScene?.setLayerVisibility('frontWall', v); }),
      makeLayerToggle('layer_backWall', 'Back Wall & Window (-Z)', st.layers.backWall !== false, (v) => { st.layers.backWall = v; w._saveSettings(); w.workshopScene?.setLayerVisibility('backWall', v); }),
      makeLayerToggle('layer_leftWall', 'Left Wall & Rack (-X)', st.layers.leftWall !== false, (v) => { st.layers.leftWall = v; w._saveSettings(); w.workshopScene?.setLayerVisibility('leftWall', v); }),
      makeLayerToggle('layer_rightWall', 'Right Wall & Door (+X)', st.layers.rightWall !== false, (v) => { st.layers.rightWall = v; w._saveSettings(); w.workshopScene?.setLayerVisibility('rightWall', v); }),
      makeLayerToggle('layer_skyline', 'Distant Skyline', st.layers.skyline !== false, (v) => { st.layers.skyline = v; w._saveSettings(); w.workshopScene?.setLayerVisibility('skyline', v); }),
      makeLayerToggle('layer_glass', 'Window Glass Panes', st.layers.glass !== false, (v) => { st.layers.glass = v; w._saveSettings(); w.workshopScene?.setLayerVisibility('glass', v); }),
      makeLayerToggle('gridToggle', 'Reference Floor Grid', Boolean(st.showGrid), (v) => { st.showGrid = v; w._saveSettings(); if (w.grid) w.grid.visible = v; })
    ]);
  }

  _buildAdvancedSection(feedback) {
    const w = this.w;
    const getInteractor = () => w._ensureRaycaster()?._interactor || null;
    const getSlice = () => getInteractor()?.accuDrawSlice || null;

    const deltaReadout = makeElement('div', {
      style: {
        marginTop: '4px', padding: '4px 6px', background: '#11161f', border: '1px solid #263042',
        borderRadius: '4px', fontFamily: 'monospace', fontSize: '10px', color: '#00f2fe', textAlign: 'center', display: 'none'
      }
    }, 'DX: 0.00  DY: 0.00');

    const btnStyle = { padding: '2px 5px', fontSize: '10px', cursor: 'pointer', fontFamily: 'monospace' };
    const btnKeys = makeElement('button', {
      style: { ...btnStyle, color: '#10b981' },
      onclick: () => {
        const s = getSlice();
        if (!s) return;
        const next = !s.isKeyboardEnabled();
        s.setKeyboardEnabled(next);
        btnKeys.textContent = next ? '⌨️ Keys:ON' : '⌨️ Keys:OFF';
        btnKeys.style.color = next ? '#10b981' : '#888';
      }
    }, '⌨️ Keys:ON');

    const btnHud = makeElement('button', {
      style: btnStyle,
      onclick: () => {
        const s = getSlice();
        if (!s) return;
        w._accuDrawUiVisible = !w._accuDrawUiVisible;
        s.setUiVisible(w._accuDrawUiVisible);
        btnHud.style.color = w._accuDrawUiVisible ? '#00f2fe' : '';
      }
    }, 'HUD');

    const touchTray = makeElement('div', {
      style: { display: 'none', marginTop: '4px', padding: '6px', background: '#0e131d', border: '1px solid #263042', borderRadius: '5px' }
    });
    const btnPhone = makeElement('button', {
      style: btnStyle,
      onclick: async () => {
        const s = getSlice();
        if (!s) return;
        if (touchTray.style.display !== 'none') { touchTray.style.display = 'none'; return; }
        btnPhone.textContent = '⏳';
        try {
          await s.loadTouchController(touchTray);
          touchTray.style.display = 'block';
        } finally { btnPhone.textContent = '📱'; }
      }
    }, '📱');

    const accuStrip = makeElement('div', { style: { display: 'none', flexDirection: 'column', gap: '4px', marginTop: '5px' } }, [
      makeElement('div', { style: { display: 'flex', justifyContent: 'center', gap: '3px', flexWrap: 'wrap' } }, [
        makeElement('button', { style: btnStyle, onclick: () => getSlice()?.setPlane('top') }, 'T'),
        makeElement('button', { style: btnStyle, onclick: () => getSlice()?.setPlane('front') }, 'F'),
        makeElement('button', { style: btnStyle, onclick: () => getSlice()?.setPlane('side') }, 'S'),
        makeElement('button', { style: btnStyle, onclick: () => getSlice()?.setPlane('view') }, 'V'),
        makeElement('button', { style: btnStyle, onclick: () => getSlice()?.logic?.switchMode() }, 'Space')
      ]),
      makeElement('div', { style: { display: 'flex', justifyContent: 'center', gap: '3px', flexWrap: 'wrap' } }, [
        makeElement('button', { style: btnStyle, onclick: () => getSlice()?.logic?.handleSmartLock() }, 'L'),
        makeElement('button', { style: btnStyle, onclick: () => { const s = getSlice(); const pt = s?.adapter?.getLastWorldPoint(); if (pt) s.setOrigin(pt); } }, 'G'),
        btnHud, btnKeys, btnPhone
      ]),
      deltaReadout, touchTray
    ]);

    const toolsStrip = makeElement('div', {
      style: { display: 'none', flexDirection: 'column', gap: '5px', marginTop: '6px', padding: '6px', background: '#141923', border: '1px solid #2b3545', borderRadius: '5px' }
    });
    const navModeSelect = makeElement('select', {
      style: { width: '100%', background: '#0d1117', color: '#38bdf8', border: '1px solid #30363d', borderRadius: '3px', padding: '3px 4px', fontSize: '10px', fontFamily: 'monospace' },
      onchange: (e) => getSlice()?.setViewMode(e.target.value)
    }, [
      makeElement('option', { value: 'smart-drag', selected: true }, 'Nav: Click=Draw | L-Drag=Orbit'),
      makeElement('option', { value: 'middle-right' }, 'Nav: R-Drag=Orbit | Mid=Pan'),
      makeElement('option', { value: 'modifiers' }, 'Nav: Alt+Drag=Orbit | Shift=Pan')
    ]);

    const ensureAccuDrawLoaded = async () => {
      const interactor = getInteractor();
      if (!interactor) return false;
      btnAccuDraw.textContent = '⏳ Loading...';
      try {
        const slice = await interactor.ensureAccuDrawObjectTools();
        if (!slice) throw new Error('AccuDraw unavailable');
        if (!slice._wsMotionHooked) {
          slice._wsMotionHooked = true;
          const origOnMotion = slice.options?.onMotion;
          if (slice.options) {
            slice.options.onMotion = (delta, logic) => {
              if (origOnMotion) origOnMotion(delta, logic);
              if (!delta) return;
              deltaReadout.textContent = logic.mode === 'polar'
                ? `D:${delta.dist.toFixed(2)} ∠:${delta.angle.toFixed(1)}°`
                : `DX:${delta.x.toFixed(2)} DY:${delta.y.toFixed(2)}`;
            };
          }
        }
        accuStrip.style.display = 'flex';
        deltaReadout.style.display = 'block';
        btnAccuDraw.textContent = '🧭 Hide AccuDraw UI';
        return true;
      } catch (err) {
        btnAccuDraw.textContent = '🧭 Load AccuDraw';
        feedback.textContent = 'AccuDraw unavailable: ' + err.message;
        return false;
      }
    };

    const toolButtonsMap = {};
    const selectTool = async (toolId) => {
      if (toolId !== 'orbit' && !(await ensureAccuDrawLoaded())) return;
      w._activeCadTool = toolId;
      const interactor = getInteractor();
      await interactor?.setCadTool(toolId, { keepUiVisible: w._accuDrawUiVisible });
      Object.entries(toolButtonsMap).forEach(([k, b]) => {
        const active = k === toolId;
        b.style.background = active ? '#00f2fe' : '#1f2937';
        b.style.color = active ? '#050811' : '#e2e8f0';
      });
    };
    if (getInteractor()) {
      getInteractor().selectCadToolFn = selectTool;
    }

    const toolGrid = makeElement('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '3px' } });
    [['orbit', '🖱️ Orbit'], ['rectangle', 'Rect'], ['path', 'Path'], ['curve', 'Curve'], ['circle', 'Circle'], ['arc', 'Arc'], ['capsule', 'Capsule'], ['move', 'Move'], ['rotate', 'Rotate'], ['scale', 'Scale'], ['delete', 'Delete']].forEach(([id, label]) => {
      const b = makeElement('button', {
        style: { padding: '3px 4px', fontSize: '10px', cursor: 'pointer', borderRadius: '3px', border: '1px solid #374151', background: '#1f2937', color: '#e2e8f0', fontFamily: 'monospace' },
        onclick: () => selectTool(id)
      }, label);
      toolButtonsMap[id] = b;
      toolGrid.appendChild(b);
    });
    toolsStrip.append(toolGrid, navModeSelect);
    w._ensureAccuDrawLoaded = ensureAccuDrawLoaded;
    w._selectCadTool = selectTool;

    const btnAccuDraw = makeElement('button', {
      style: { display: 'block', margin: '4px auto 0', width: '100%', padding: '4px 6px', fontSize: '11px', cursor: 'pointer' },
      onclick: async () => {
        if (accuStrip.style.display !== 'none') {
          accuStrip.style.display = 'none';
          deltaReadout.style.display = 'none';
          toolsStrip.style.display = 'none';
          await selectTool('orbit');
          btnAccuDraw.textContent = '🧭 Load AccuDraw';
          btnTools.textContent = '🛠️ CAD Tools';
          return;
        }
        await ensureAccuDrawLoaded();
      }
    }, '🧭 Load AccuDraw');

    const btnTools = makeElement('button', {
      style: { display: 'block', margin: '5px auto 0', width: '100%', padding: '4px 6px', fontSize: '11px', cursor: 'pointer' },
      onclick: async () => {
        if (w._cadToolsLoaded) {
          const showing = toolsStrip.style.display !== 'none';
          toolsStrip.style.display = showing ? 'none' : 'flex';
          await selectTool(showing ? 'orbit' : (w._activeCadTool === 'orbit' ? 'rectangle' : w._activeCadTool));
          btnTools.textContent = showing ? '🛠️ Show CAD Tools' : '🛠️ Hide CAD Tools';
          return;
        }
        w._cadToolsLoaded = true;
        toolsStrip.style.display = 'flex';
        btnTools.textContent = '🛠️ Hide CAD Tools';
        await selectTool('rectangle');
      }
    }, '🛠️ CAD Tools');

    return makeElement('details', { style: { marginTop: '4px', fontSize: '11px', padding: '4px 6px', background: '#11161f', border: '1px solid #263042', borderRadius: '5px' } }, [
      makeElement('summary', { style: { cursor: 'pointer', color: '#8b949e', userSelect: 'none', fontWeight: 'bold' } }, '🛠 CAD Tools & Reset'),
      makeElement('div', { style: { paddingTop: '4px' } }, [
        btnAccuDraw, accuStrip, btnTools, toolsStrip,
        makeElement('button', {
          style: { display: 'block', margin: '6px auto 0', width: '100%', padding: '5px', cursor: 'pointer', fontSize: '10.5px', background: '#132433', color: '#a5f3fc', border: '1px solid #264866', borderRadius: '4px' },
          onclick: () => w._ensureRaycaster?.()?.restoreAllRoomRotations()
        }, '↺ Restore All Normal Rotations'),
        makeElement('button', {
          style: { display: 'block', margin: '5px auto 0', width: '100%', padding: '5px', cursor: 'pointer', fontSize: '10.5px', background: '#0e2938', color: '#67e8f9', border: '1px solid #0891b2', borderRadius: '4px' },
          onclick: () => w._ensureRaycaster?.()?.restoreAllRoomTransforms()
        }, '↺ Reset All Transforms (Pos+Rot+Scale)'),
        makeElement('button', {
          style: { display: 'block', margin: '5px auto 0', width: '100%', padding: '5px', cursor: 'pointer', fontSize: '10.5px', background: '#2b1b1d', color: '#f88', border: '1px solid #553035', borderRadius: '4px' },
          onclick: () => { try { localStorage.removeItem(w._storageKey); } catch (e) {} w._workshopSettings = w._loadSavedSettings(); feedback.textContent = 'Cleared saved Workshop defaults.'; }
        }, 'Reset Saved Workshop Defaults')
      ])
    ]);
  }

  _buildQuickNavHud() {
          const w = this.w;
          if (!w.rootElement || (w.env && w.env.hideUi)) return;
          if (w._quickNavEl && w._quickNavEl.parentElement) {
            w._quickNavEl.parentElement.removeChild(w._quickNavEl);
          }

          const btnCss = {
            padding: '4px 9px',
            fontSize: '10.5px',
            fontFamily: 'monospace',
            fontWeight: 'bold',
            borderRadius: '999px',
            border: '1px solid #334155',
            background: '#161f2e',
            color: '#e2e8f0',
            cursor: 'pointer'
          };

          const accuBtn = makeElement('button', {
            style: { ...btnCss, color: '#00f2fe', borderColor: '#00f2fe66' },
            title: 'Toggle Classic Precision AccuDraw Object Mode (Snap / Lock / Exact Distance)',
            onclick: () => {
              const interactor = w._ensureRaycaster()?._interactor;
              const cur = interactor?.accuDrawActiveTool;
              const next = (cur && cur !== 'orbit') ? 'orbit' : 'moveObj';
              w._activateAccuDrawObjectTool?.(next);
            }
          }, '📐 AccuDraw');

          const svg2dBtn = makeElement('button', {
            style: { ...btnCss, background: '#0c2238', color: '#00f2fe', borderColor: '#00f2fe88' },
            title: 'Toggle 2D SVG / 3D Stand MIX-101 MIDI Controller',
            onclick: () => w.toggleDj2DSurfaceDialog()
          }, '🎛️ 2D MIDI');

          const pivotBtn = makeElement('button', {
            style: { ...btnCss, color: '#7dd3fc', borderColor: '#38bdf866' },
            title: 'Click any 3D surface point to set orbit depth (or Alt+Click anytime)',
            onclick: () => w.armSetDepth(null, w._feedbackEl)
          }, '🎯 Pivot');

          const flyBtn = makeElement('button', {
            style: { ...btnCss, color: '#7dd3fc', borderColor: '#38bdf866' },
            title: 'Click any object to smoothly fly & zoom in (or Double-Click anytime)',
            onclick: () => w.armFlyInspect(null, w._feedbackEl)
          }, '🕊️ Fly');

          const roomBtn = makeElement('button', {
            style: btnCss,
            title: 'Return to wide Workshop view',
            onclick: () => w._applyCameraPreset?.('inside-wide')
          }, '🔭 Room');

          const resetAllBtn = makeElement('button', {
            style: { ...btnCss, background: '#261418', color: '#fda4af', borderColor: '#fb718566' },
            title: 'Reset ALL Workshop objects back to original positions & upright rotations',
            onclick: () => w.restoreAllRoomTransforms()
          }, '↺ Reset');

          const docsBtn = makeElement('button', {
            style: { ...btnCss, background: '#072138', color: '#00f2fe', borderColor: '#00f2fe88' },
            title: 'Open Workshop Documentation & Roadmap',
            onclick: () => w.openDocs()
          }, '📖 Docs');

          const llmBtn = makeElement('button', {
            style: { ...btnCss, background: '#312e81', color: '#e0e7ff', borderColor: '#818cf8' },
            title: 'Copy Mic Dictation + Room Edits + Gears + MIDI + Human + GLB JSON for LLM',
            onclick: async () => {
              await w.copyLlmBundleToClipboard();
              llmBtn.textContent = '✓ Copied!';
              w._ensureRaycaster?.()?._showToast('📋 Copied full Workshop Scene JSON to clipboard!', { tone: 'success' });
              setTimeout(() => { if (llmBtn) llmBtn.textContent = '📋 LLM'; }, 1200);
            }
          }, '📋 LLM');

          const hud = makeElement('div', {
            style: {
              position: 'absolute',
              top: '12px',
              right: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              padding: '5px 8px',
              background: 'rgba(13, 18, 28, 0.88)',
              border: '1px solid #30363d',
              borderRadius: '999px',
              boxShadow: '0 6px 18px rgba(0,0,0,0.45)',
              zIndex: '30',
              backdropFilter: 'blur(8px)',
              flexWrap: 'wrap',
              maxWidth: 'calc(100% - 290px)'
            }
          }, [accuBtn, svg2dBtn, pivotBtn, flyBtn, roomBtn, resetAllBtn, docsBtn, llmBtn]);

          w.rootElement.appendChild(hud);
          w._quickNavEl = hud;
          w._quickNavRefs = { accuBtn, svg2dBtn, pivotBtn, flyBtn, roomBtn, resetAllBtn, docsBtn, llmBtn };
          w._ensureRaycaster?.()?._interactor?.setUiRefs?.({
            quickNavRefs: w._quickNavRefs,
            depthBtnEl: w._depthBtnEl,
            flyBtnEl: w._flyBtnEl
          });
        }
  async openPleasureAndPainTrainer() {
    const w = this.w;
    if (!w._embeddedMachine) {
      w._workshopSettings.machineEnabled = true;
      w._saveSettings();
      await w._mountNeuralMachine(w._feedbackEl);
      if (w._machineToggleChk) w._machineToggleChk.checked = true;
      if (w._machineQuickBtnsEl) w._machineQuickBtnsEl.style.display = 'flex';
    }
    const m = w._embeddedMachine;
    if (!m) return null;

    let openedNative = false;
    try {
      if (typeof m.openTrainerDialog === 'function') { m.openTrainerDialog(); openedNative = true; }
      else if (typeof m.openAutoTrainer === 'function') { m.openAutoTrainer(); openedNative = true; }
      else if (typeof m.autoTrainer?.openDialog === 'function') { m.autoTrainer.openDialog(); openedNative = true; }
      else if (m.controlsDialog?.element) {
        m.controlsDialog.element.style.display = 'flex';
        m.controlsDialog.bringToFront?.();
        openedNative = true;
      }
    } catch (e) {}

    if (w._ppTrainerDialog?.element && document.body.contains(w._ppTrainerDialog.element)) {
      w._ppTrainerDialog.bringToFront?.();
      return w._ppTrainerDialog;
    }

    const wrap = makeElement('div', {
      style: { display: 'flex', flexDirection: 'column', gap: '8px', color: '#cbd5e1', fontSize: '11px', fontFamily: 'monospace' }
    });
    const btnCss = {
      padding: '5px 8px', fontSize: '11px', fontFamily: 'monospace', fontWeight: 'bold',
      borderRadius: '4px', border: '1px solid #334155', background: '#161b22', color: '#e2e8f0', cursor: 'pointer'
    };

    const status = makeElement('div', {
      style: { padding: '6px', background: '#090e17', border: '1px solid #1e293b', borderRadius: '4px', color: '#38bdf8' }
    }, openedNative ? 'Pleasure & Pain Machine + Native Trainer active.' : 'Pleasure & Pain Neural Rig ready.');

    const trainer = m.autoTrainer || null;
    const isAutoRunning = () => Boolean(trainer?.running || trainer?.enabled || trainer?.isRunning || w._workshopAutoTrainTimer);

    const autoBtn = makeElement('button', {
      style: { ...btnCss, background: '#172554', color: '#93c5fd', borderColor: '#38bdf8' },
      onclick: () => {
        if (trainer) {
          if (typeof trainer.toggle === 'function') {
            trainer.toggle();
          } else if (isAutoRunning() && typeof trainer.stop === 'function') {
            trainer.stop();
          } else if (typeof trainer.start === 'function') {
            trainer.start();
          }
        }
        if (!trainer || (typeof trainer.toggle !== 'function' && typeof trainer.start !== 'function')) {
          if (w._workshopAutoTrainTimer) {
            clearInterval(w._workshopAutoTrainTimer);
            w._workshopAutoTrainTimer = null;
          } else {
            w._workshopAutoTrainTimer = setInterval(() => {
              if (!w._embeddedMachine || w.destroyed) {
                clearInterval(w._workshopAutoTrainTimer);
                w._workshopAutoTrainTimer = null;
                return;
              }
              w._embeddedMachine.triggerHighlightSequence?.();
              setTimeout(() => w._embeddedMachine?.rewardPunish?.(Math.random() > 0.35), 220);
            }, 1400);
          }
        }
        const on = isAutoRunning();
        autoBtn.textContent = on ? '⏹ Stop AutoTrainer' : '▶ Run AutoTrainer Loop';
        autoBtn.style.background = on ? '#7f1d1d' : '#172554';
        status.textContent = on ? 'AutoTrainer running (signals + reinforcement)...' : 'AutoTrainer paused.';
      }
    }, isAutoRunning() ? '⏹ Stop AutoTrainer' : '▶ Run AutoTrainer Loop');

    const evoBtn = makeElement('button', {
      style: { ...btnCss, background: '#312e81', color: '#e0e7ff', borderColor: '#818cf8' },
      onclick: () => {
        if (typeof m.evolve === 'function') m.evolve();
        else if (typeof m.runEvolution === 'function') m.runEvolution();
        else if (typeof trainer?.evolve === 'function') trainer.evolve();
        else if (typeof trainer?.stepGeneration === 'function') trainer.stepGeneration();
        else if (typeof m.grid?.evolve === 'function') m.grid.evolve();
        else {
          m.triggerHighlightSequence?.();
          m.rewardPunish?.(true);
        }
        status.textContent = '🧬 Triggered Evolution / Generation step!';
      }
    }, '🧬 Step Evolution');

    const appBtn = makeElement('button', {
      style: { ...btnCss, background: '#0f2d38', color: '#7dd3fc', borderColor: '#38bdf866' },
      onclick: () => {
        const url = w._resolveCrossAppUrl('PleasureAndPain/index.html');
        window.open(url, '_blank');
      }
    }, '↗ Open Full Pleasure & Pain App');

    wrap.append(
      status,
      makeElement('div', { style: { display: 'flex', gap: '4px' } }, [
        makeElement('button', { style: { ...btnCss, flex: '1', background: '#ffdd00', color: '#111' }, onclick: () => { m.triggerHighlightSequence?.(); status.textContent = '⚡ Fired neural signal!'; } }, '⚡ Fire'),
        makeElement('button', { style: { ...btnCss, flex: '1', background: '#2ecc71', color: '#081c10' }, onclick: () => { m.rewardPunish?.(true); status.textContent = '👍 Rewarded network!'; } }, '👍 Reward'),
        makeElement('button', { style: { ...btnCss, flex: '1', background: '#e74c3c', color: '#fff' }, onclick: () => { m.rewardPunish?.(false); status.textContent = '👎 Punished network!'; } }, '👎 Punish')
      ]),
      autoBtn,
      evoBtn,
      makeElement('div', { style: { display: 'flex', gap: '4px' } }, [
        makeElement('button', { style: { ...btnCss, flex: '1' }, onclick: () => w.focusOnMachine(true) }, '🎯 Focus Rig'),
        makeElement('button', { style: { ...btnCss, flex: '1' }, onclick: () => w.autoSummonMidiForTarget('machine', 'console_stand') }, '🎛️ MIDI Rig')
      ]),
      appBtn
    );

    w._ppTrainerDialog = UITools.makeDialog({
      env: w.env,
      title: '🧠 Pleasure & Pain — Trainer & Evolution',
      contentElement: wrap,
      size: [305, 290],
      position: [285, 30],
      transparent: true,
      onClose: () => { w._ppTrainerDialog = null; }
    });
    return w._ppTrainerDialog;
  }

  _buildAssetTogglesSection(feedback) {
      const w = this.w;
      const listEl = makeElement('div', {
        style: { display: 'flex', flexDirection: 'column', gap: '3px', maxHeight: '220px', overflowY: 'auto', marginTop: '4px' }
      });

      const refresh = () => {
        listEl.innerHTML = '';
        const root = w.workshopScene?.root;
        if (!root) return;
        const seen = new Set();
        const items = [];
        root.traverse((obj) => {
          if (obj === root || seen.has(obj)) return;
          const isAsset = Boolean(obj.userData?.assetId || obj.userData?.isRoomPropRoot);
          if (!isAsset) return;
          seen.add(obj);
          items.push(obj);
        });

        items.forEach((obj) => {
          const lblText = obj.userData?.roomPropLabel || obj.userData?.assetId || obj.name || 'Asset';
          const caps = obj.userData?.capabilities || {};
          const chk = makeElement('input', {
            type: 'checkbox',
            checked: obj.visible !== false,
            onchange: () => {
              obj.visible = chk.checked;
              caps.onToggleVisible?.(obj.visible);
              if (feedback) feedback.textContent = `${obj.visible ? '✓ Shown' : '✕ Hidden'}: ${lblText}`;
            }
          });
          const rowChildren = [
            makeElement('label', {
              style: { display: 'flex', alignItems: 'center', gap: '5px', flex: 1, minWidth: 0, cursor: 'pointer', fontSize: '10.5px', color: '#cbd5e1' }
            }, [chk, makeElement('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, lblText)]),
            makeElement('button', {
              style: { padding: '1px 5px', fontSize: '9.5px', cursor: 'pointer', background: '#1e293b', color: '#7dd3fc', border: '1px solid #334155', borderRadius: '3px' },
              title: 'Focus camera on asset',
              onclick: () => w.flyToObject(obj)
            }, '🎯')
          ];
          if (typeof caps.openSettings === 'function') {
            rowChildren.push(makeElement('button', {
              style: { padding: '1px 5px', fontSize: '9.5px', cursor: 'pointer', background: '#1e293b', color: '#fbbf24', border: '1px solid #475569', borderRadius: '3px' },
              title: 'Open asset / exhibit settings',
              onclick: () => caps.openSettings()
            }, '⚙'));
          }
          listEl.appendChild(makeElement('div', { style: { display: 'flex', alignItems: 'center', gap: '4px' } }, rowChildren));
        });
      };

      const refreshBtn = makeElement('button', {
        style: { width: '100%', padding: '3px 6px', fontSize: '10px', cursor: 'pointer', background: '#161b22', color: '#93c5fd', border: '1px solid #30363d', borderRadius: '4px' },
        onclick: refresh
      }, '↻ Refresh Mounted Assets List');

      setTimeout(refresh, 400);
      return makeElement('div', {}, [refreshBtn, listEl]);
    }
}

globalThis.WorkshopSidebarUI = WorkshopSidebarUI;
if (typeof window !== 'undefined') window.WorkshopSidebarUI = WorkshopSidebarUI;
if (typeof module !== 'undefined' && module.exports) module.exports = WorkshopSidebarUI;