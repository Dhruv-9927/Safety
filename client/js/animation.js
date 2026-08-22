(function () {
  window.SafeRoute = window.SafeRoute || {};

  function wait(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  /**
   * Progressively draw a polyline onto the map (ease-out).
   */
  function animateLine(map, sourceId, coordinates, duration) {
    return new Promise((resolve) => {
      if (!coordinates || coordinates.length < 2) {
        if (map.getSource(sourceId)) {
          map.getSource(sourceId).setData({
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: coordinates || [] },
          });
        }
        return resolve();
      }

      let t0 = null;
      const N = coordinates.length;

      function tick(now) {
        if (!t0) t0 = now;
        const p = Math.min((now - t0) / duration, 1);
        const ease = 1 - Math.pow(1 - p, 2);
        const idx = Math.floor(ease * (N - 1));

        if (map.getSource(sourceId)) {
          map.getSource(sourceId).setData({
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: coordinates.slice(0, idx + 1),
            },
          });
        }

        if (p < 1) {
          requestAnimationFrame(tick);
        } else {
          if (map.getSource(sourceId)) {
            map.getSource(sourceId).setData({
              type: 'Feature',
              properties: {},
              geometry: { type: 'LineString', coordinates },
            });
          }
          resolve();
        }
      }
      requestAnimationFrame(tick);
    });
  }

  // ══════════════════════════════════════════════════════════════════
  //  PRIM'S ALGORITHM VISUALIZATION
  // ══════════════════════════════════════════════════════════════════

  async function animatePrim(map, graph, primResult) {
    const { nodes, edges } = graph;
    const { mstEdges, steps } = primResult;

    const hud = document.getElementById('algo-hud');
    const hudTitle = document.getElementById('algo-title');
    const hudBar = document.getElementById('algo-bar');
    const hudStats = document.getElementById('algo-stats');

    if (hud) hud.classList.remove('hidden');
    if (hudTitle) hudTitle.textContent = "Prim's Algorithm: Constructing Spatial Graph Mesh...";
    if (hudBar) hudBar.style.width = '10%';
    if (hudStats) hudStats.textContent = `Graph: ${nodes.length} Vertices, ${edges.length} Candidate Edges`;

    // 1. Add static background mesh (all edges)
    const allEdgesGeoJSON = {
      type: 'FeatureCollection',
      features: edges.map((e) => {
        const a = nodes.find((n) => n.id === e.from);
        const b = nodes.find((n) => n.id === e.to);
        return {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: e.coords || [
              [a.lng, a.lat],
              [b.lng, b.lat],
            ],
          },
        };
      }),
    };

    if (!map.getSource('prim-all-edges')) {
      map.addSource('prim-all-edges', { type: 'geojson', data: allEdgesGeoJSON });
      map.addLayer({
        id: 'prim-all-edges-layer',
        type: 'line',
        source: 'prim-all-edges',
        paint: {
          'line-color': 'rgba(124, 77, 255, 0.25)',
          'line-width': 1.2,
          'line-dasharray': [2, 2],
        },
      });
    }

    // 2. Add MST Edges source (grows as Prim's accepts edges)
    const mstFeatures = [];
    const mstGeoJSON = { type: 'FeatureCollection', features: mstFeatures };
    if (!map.getSource('prim-mst-edges')) {
      map.addSource('prim-mst-edges', { type: 'geojson', data: mstGeoJSON });
      map.addLayer({
        id: 'prim-mst-edges-glow',
        type: 'line',
        source: 'prim-mst-edges',
        paint: {
          'line-color': '#00E676',
          'line-width': 8,
          'line-opacity': 0.25,
        },
      });
      map.addLayer({
        id: 'prim-mst-edges-layer',
        type: 'line',
        source: 'prim-mst-edges',
        paint: {
          'line-color': '#00E676',
          'line-width': 3,
          'line-opacity': 0.95,
        },
      });
    }

    // 3. Add Active Scanning Edge source (amber/yellow scanning laser)
    const activeGeoJSON = { type: 'FeatureCollection', features: [] };
    if (!map.getSource('prim-active-edge')) {
      map.addSource('prim-active-edge', { type: 'geojson', data: activeGeoJSON });
      map.addLayer({
        id: 'prim-active-edge-layer',
        type: 'line',
        source: 'prim-active-edge',
        paint: {
          'line-color': '#FFD740',
          'line-width': 4,
          'line-opacity': 1.0,
        },
      });
    }

    // 4. Add Nodes layer (rendered on top)
    const nodesGeoJSON = {
      type: 'FeatureCollection',
      features: nodes.map((n) => ({
        type: 'Feature',
        properties: {
          id: n.id,
          type: n.isOrigin ? 'origin' : n.isDest ? 'dest' : 'vertex',
        },
        geometry: { type: 'Point', coordinates: [n.lng, n.lat] },
      })),
    };

    if (!map.getSource('prim-nodes')) {
      map.addSource('prim-nodes', { type: 'geojson', data: nodesGeoJSON });
      map.addLayer({
        id: 'prim-nodes-layer',
        type: 'circle',
        source: 'prim-nodes',
        paint: {
          'circle-radius': ['match', ['get', 'type'], 'origin', 8, 'dest', 8, 4],
          'circle-color': [
            'match',
            ['get', 'type'],
            'origin',
            '#00E676',
            'dest',
            '#FF5252',
            '#7C4DFF',
          ],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
        },
      });
    }

    await wait(500);

    // 5. Execute & Animate Prim's Step-by-Step
    let addedCount = 0;
    const totalSteps = steps.length;

    for (let i = 0; i < totalSteps; i++) {
      const step = steps[i];
      const a = nodes.find((n) => n.id === step.from);
      const b = nodes.find((n) => n.id === step.to);
      if (!a || !b) continue;

      // Update active scanning laser
      if (map.getSource('prim-active-edge')) {
        map.getSource('prim-active-edge').setData({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'LineString',
                coordinates: step.coords || [
                  [a.lng, a.lat],
                  [b.lng, b.lat],
                ],
              },
            },
          ],
        });
      }

      if (step.type === 'add') {
        addedCount++;
        mstFeatures.push({
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: step.coords || [
              [a.lng, a.lat],
              [b.lng, b.lat],
            ],
          },
        });

        if (map.getSource('prim-mst-edges')) {
          map.getSource('prim-mst-edges').setData({
            type: 'FeatureCollection',
            features: [...mstFeatures],
          });
        }

        const pct = Math.round((addedCount / Math.max(1, nodes.length - 1)) * 100);
        if (hudBar) hudBar.style.width = `${Math.min(100, 10 + pct * 0.9)}%`;
        if (hudTitle) hudTitle.textContent = `Prim's MST: Connecting Minimum-Weight Edge (${addedCount}/${nodes.length - 1})`;
        if (hudStats) hudStats.textContent = `Edge (${a.id} ↔ ${b.id}) weight=${Math.round(step.weight || 0)}m | Tree Nodes: ${addedCount + 1}`;

        await wait(50);
      } else {
        // Fast scan delay for evaluation
        if (i % 3 === 0) await wait(20);
      }
    }

    // Clear active edge
    if (map.getSource('prim-active-edge')) {
      map.getSource('prim-active-edge').setData({
        type: 'FeatureCollection',
        features: [],
      });
    }

    if (hudTitle) hudTitle.textContent = "✅ Minimum Spanning Tree Complete — Synthesizing Multi-Route Paths";
    if (hudBar) hudBar.style.width = '100%';
    if (hudStats) hudStats.textContent = `MST built with ${mstEdges.length} optimal edges. Extracting candidate routes...`;

    await wait(900);
  }

  function clearPrim(map) {
    if (!map) return;
    try {
      const style = map.getStyle();
      if (!style) return;

      const layerIds = [
        'prim-active-edge-layer',
        'prim-nodes-layer',
        'prim-mst-edges-layer',
        'prim-mst-edges-glow',
        'prim-all-edges-layer',
      ];
      layerIds.forEach((id) => {
        if (map.getLayer(id)) map.removeLayer(id);
      });

      const sourceIds = [
        'prim-active-edge',
        'prim-nodes',
        'prim-mst-edges',
        'prim-all-edges',
      ];
      sourceIds.forEach((id) => {
        if (map.getSource(id)) map.removeSource(id);
      });

      const hud = document.getElementById('algo-hud');
      if (hud) hud.classList.add('hidden');
    } catch (e) {
      console.warn('clearPrim:', e);
    }
  }

  // ══════════════════════════════════════════════════════════════════
  //  MAIN EXPORTED ANIMATION API
  // ══════════════════════════════════════════════════════════════════

  window.SafeRoute.Animation = {
    animateRoutes: async function (map, routes, safestIndex, scores, primData) {
      this.clearRoutes(map);

      if (!map || !routes || routes.length === 0) return;

      if (!map.isStyleLoaded()) {
        await wait(200);
      }

      // ── PHASE 0: PRIM'S ALGORITHM VISUALIZATION ──
      if (primData && primData.graph && primData.primResult) {
        await animatePrim(map, primData.graph, primData.primResult);
        clearPrim(map);
      }

      const hud = document.getElementById('algo-hud');
      if (hud) hud.classList.add('hidden');

      // ── PHASE 1: DRAW CANDIDATE ROUTES IN CRIMSON/RED ──
      const drawPromises = [];
      for (let i = 0; i < routes.length; i++) {
        const coords = routes[i].geometry.coordinates;
        const srcId = `route-source-${i}`;
        const lyrId = `route-layer-${i}`;

        map.addSource(srcId, {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: [] },
          },
        });

        map.addLayer({
          id: lyrId,
          type: 'line',
          source: srcId,
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#FF3366', // vivid crimson/red
            'line-width': 5,
            'line-opacity': 0.9,
          },
        });

        drawPromises.push(
          wait(i * 250).then(() => animateLine(map, srcId, coords, 1000))
        );
      }
      await Promise.all(drawPromises);

      // ── PHASE 2: SCORING OVERLAY ──
      const overlay = document.getElementById('scoring-overlay');
      if (overlay) {
        overlay.classList.remove('hidden');
        await wait(1200);
        overlay.classList.add('hidden');
      } else {
        await wait(1000);
      }

      // ── PHASE 3: WINNER TO GREEN & ALTERNATIVES TO GRAY ──
      const txPromises = [];
      for (let i = 0; i < routes.length; i++) {
        const coords = routes[i].geometry.coordinates;
        if (i === safestIndex) {
          // Glow layer (Emerald Green Glow)
          map.addLayer(
            {
              id: `route-glow-${i}`,
              type: 'line',
              source: `route-source-${i}`,
              layout: { 'line-join': 'round', 'line-cap': 'round' },
              paint: {
                'line-color': '#00FF9D',
                'line-width': 16,
                'line-opacity': 0.35,
                'line-blur': 6,
              },
            },
            `route-layer-${i}`
          );

          // Green overlay line (Emerald SafePath #00FF9D)
          const gSrc = `route-green-source-${i}`;
          map.addSource(gSrc, {
            type: 'geojson',
            data: {
              type: 'Feature',
              properties: {},
              geometry: { type: 'LineString', coordinates: [] },
            },
          });
          map.addLayer({
            id: `route-green-layer-${i}`,
            type: 'line',
            source: gSrc,
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: {
              'line-color': '#00FF9D',
              'line-width': 6,
              'line-opacity': 1,
            },
          });
          txPromises.push(animateLine(map, gSrc, coords, 800));
        } else {
          // Fade rejected routes to crimson #5C141E
          const lyr = `route-layer-${i}`;
          txPromises.push(
            new Promise((resolve) => {
              let t0 = null;
              function fade(now) {
                if (!t0) t0 = now;
                const p = Math.min((now - t0) / 600, 1);
                if (map.getLayer(lyr)) {
                  map.setPaintProperty(lyr, 'line-opacity', 0.9 - p * 0.35);
                  map.setPaintProperty(
                    lyr,
                    'line-color',
                    `rgb(${Math.round(255 - p * 163)},${Math.round(51 - p * 31)},${Math.round(102 - p * 72)})`
                  );
                }
                if (p < 1) {
                  requestAnimationFrame(fade);
                } else {
                  if (map.getLayer(lyr)) {
                    map.setPaintProperty(lyr, 'line-color', '#5C141E');
                    map.setPaintProperty(lyr, 'line-opacity', 0.55);
                    map.setPaintProperty(lyr, 'line-width', 3);
                  }
                  resolve();
                }
              }
              requestAnimationFrame(fade);
            })
          );
        }
      }
      await Promise.all(txPromises);

      // ── PHASE 4: DISPATCH COMPLETION ──
      document.dispatchEvent(
        new CustomEvent('animation-complete', {
          detail: { safestIndex, scores },
        })
      );
    },

    clearRoutes: function (map) {
      if (!map) return;
      try {
        clearPrim(map);
        const style = map.getStyle();
        if (!style) return;

        const lyrs = (style.layers || [])
          .filter((l) => l.id.startsWith('route-'))
          .map((l) => l.id);
        for (const id of lyrs) {
          if (map.getLayer(id)) map.removeLayer(id);
        }

        const srcs = Object.keys(style.sources || {}).filter((s) =>
          s.startsWith('route-')
        );
        for (const id of srcs) {
          if (map.getSource(id)) map.removeSource(id);
        }
      } catch (e) {
        console.warn('clearRoutes:', e);
      }
    },

    /**
     * Instantly render routes with proper colors without running the full MST search animation.
     */
    renderStaticRoutes: function (map, routes, safestIndex) {
      if (!map || !routes || routes.length === 0) return;
      this.clearRoutes(map);

      for (let i = 0; i < routes.length; i++) {
        const coords = routes[i].geometry.coordinates;
        const isSafest = i === safestIndex;

        const srcId = `route-source-${i}`;
        if (!map.getSource(srcId)) {
          map.addSource(srcId, {
            type: 'geojson',
            data: {
              type: 'Feature',
              properties: {},
              geometry: { type: 'LineString', coordinates: coords },
            },
          });
        }

        if (isSafest) {
          if (!map.getLayer(`route-glow-${i}`)) {
            map.addLayer({
              id: `route-glow-${i}`,
              type: 'line',
              source: srcId,
              layout: { 'line-join': 'round', 'line-cap': 'round' },
              paint: {
                'line-color': '#00FF9D',
                'line-width': 16,
                'line-opacity': 0.35,
                'line-blur': 6,
              },
            });
          }

          if (!map.getLayer(`route-green-layer-${i}`)) {
            map.addLayer({
              id: `route-green-layer-${i}`,
              type: 'line',
              source: srcId,
              layout: { 'line-join': 'round', 'line-cap': 'round' },
              paint: {
                'line-color': '#00FF9D',
                'line-width': 6,
                'line-opacity': 1,
              },
            });
          }
        } else {
          if (!map.getLayer(`route-layer-${i}`)) {
            map.addLayer({
              id: `route-layer-${i}`,
              type: 'line',
              source: srcId,
              layout: { 'line-join': 'round', 'line-cap': 'round' },
              paint: {
                'line-color': '#5C141E',
                'line-opacity': 0.55,
                'line-width': 3,
              },
            });
          }
        }
      }
    },

    resetAnimation: function () {
      const map = window.SafeRoute.Map ? window.SafeRoute.Map.getMap() : null;
      if (map) this.clearRoutes(map);
    },
  };
})();
