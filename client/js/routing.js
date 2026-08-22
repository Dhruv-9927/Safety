(function () {
  window.SafeRoute = window.SafeRoute || {};

  let lastRoutes = null;
  let lastPrimData = null;
  let lastSafestIndex = 0;
  let currentPreference = 'balanced';
  let includeSafeHavens = false;
  let includeMedicalCentre = false;
  let activeMedicalHaven = null;

  /**
   * Normalizes input to [lng, lat] format regardless of entry format or lat/lng inversion.
   */
  function normalizeToLngLat(point) {
    if (!point) return [0, 0];

    if (typeof point === 'string') {
      const parts = point.split(',').map((p) => parseFloat(p.trim())).filter((n) => !isNaN(n));
      if (parts.length === 2) {
        point = parts;
      }
    }

    if (Array.isArray(point)) {
      const p0 = Number(point[0]);
      const p1 = Number(point[1]);
      // If p0 is Latitude (e.g. 17.41) and p1 is Longitude (e.g. 78.45)
      if (Math.abs(p0) <= 90 && Math.abs(p1) <= 180) {
        if (Math.abs(p1) > 90 || (p0 < 60 && p1 > 60)) {
          return [p1, p0];
        }
      }
      return [p0, p1];
    }

    if (point && typeof point === 'object') {
      const lng = point.lng !== undefined ? point.lng : point.longitude !== undefined ? point.longitude : point.lon;
      const lat = point.lat !== undefined ? point.lat : point.latitude;

      if (lng !== undefined && lat !== undefined) {
        return [Number(lng), Number(lat)];
      }
    }

    return [0, 0];
  }

  /**
   * Ensures required Mapbox layers and sources exist before rendering.
   */
  function setupRouteLayers(map) {
    if (!map) return;

    // 1. Risky/Alternative Path Source & Layer
    if (!map.getSource('riskyPath')) {
      map.addSource('riskyPath', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
    }
    if (!map.getLayer('riskyPath-line')) {
      map.addLayer({
        id: 'riskyPath-line',
        type: 'line',
        source: 'riskyPath',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#EF4444',
          'line-width': 3,
          'line-opacity': 0.6,
          'line-dasharray': [2, 2],
        },
      });
    }

    // 2. Safest Route Source & Layers (Outer Glow + Core)
    if (!map.getSource('safePath')) {
      map.addSource('safePath', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
    }
    if (!map.getLayer('safePath-glow')) {
      map.addLayer({
        id: 'safePath-glow',
        type: 'line',
        source: 'safePath',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#00FF9D',
          'line-width': 12,
          'line-opacity': 0.35,
          'line-blur': 6,
        },
      });
    }
    if (!map.getLayer('safePath-core')) {
      map.addLayer({
        id: 'safePath-core',
        type: 'line',
        source: 'safePath',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#00FF9D',
          'line-width': 5,
          'line-opacity': 1.0,
        },
      });
    }
  }

  /**
   * Filter out candidate routes referencing high-speed vehicular Flyovers / Elevated Bridges.
   */
  function filterFlyoverRoutes(rawRoutes) {
    if (!rawRoutes || rawRoutes.length === 0) return [];

    const validRoutes = rawRoutes.filter((route) => {
      const steps = route.legs ? route.legs.flatMap((leg) => leg.steps || []) : [];
      const hasFlyover = steps.some((step) => {
        const name = (step.name || '').toLowerCase();
        const instruction = (step.maneuver?.instruction || '').toLowerCase();
        return (
          name.includes('flyover') ||
          name.includes('elevated') ||
          instruction.includes('flyover') ||
          (name.includes('bridge') && !name.includes('footbridge') && !name.includes('pedestrian'))
        );
      });
      return !hasFlyover;
    });

    return validRoutes.length > 0 ? validRoutes : rawRoutes;
  }

  /**
   * Fetches walking routes from Mapbox and renders them with coordinate normalization.
   */
  async function calculateAndRenderSafeRoute(map, startPoint, endPoint) {
    if (!map || !startPoint || !endPoint) {
      console.error('Missing map instance or coordinates.');
      return;
    }

    setupRouteLayers(map);

    const startLngLat = normalizeToLngLat(startPoint);
    const endLngLat = normalizeToLngLat(endPoint);

    // Mapbox strictly requires: lng,lat;lng,lat
    const coordString = `${startLngLat[0]},${startLngLat[1]};${endLngLat[0]},${endLngLat[1]}`;
    const token = window.MAPBOX_TOKEN || (mapboxgl ? mapboxgl.accessToken : '');
    const url = `https://api.mapbox.com/directions/v5/mapbox/walking/${coordString}?alternatives=true&geometries=geojson&steps=true&access_token=${token}`;

    try {
      const response = await fetch(url);
      const data = await response.json();

      if (!data.routes || data.routes.length === 0) {
        window.SafeRoute.Report.showToast('No walkable street route found between these points.', 'error');
        return;
      }

      // Assign main route and alternative route (if available)
      const primaryRoute = data.routes[0];
      const alternativeRoute = data.routes[1] || null;

      // 1. Update Mapbox Sources
      map.getSource('safePath').setData({
        type: 'Feature',
        properties: {},
        geometry: primaryRoute.geometry,
      });

      if (alternativeRoute) {
        map.getSource('riskyPath').setData({
          type: 'Feature',
          properties: {},
          geometry: alternativeRoute.geometry,
        });
      } else {
        map.getSource('riskyPath').setData({
          type: 'FeatureCollection',
          features: [],
        });
      }

      // 2. Smoothly fit camera bounds around the route
      const coordinates = primaryRoute.geometry.coordinates;
      const bounds = coordinates.reduce(
        (b, coord) => b.extend(coord),
        new mapboxgl.LngLatBounds(coordinates[0], coordinates[0])
      );

      map.fitBounds(bounds, {
        padding: { top: 80, bottom: 100, left: 360, right: 80 },
        duration: 1000,
        essential: true,
      });

      return { primaryRoute, alternativeRoute };
    } catch (error) {
      console.error('Routing calculation error:', error);
      window.SafeRoute.Report.showToast('Routing calculation error', 'error');
    }
  }

  /**
   * Fetch pedestrian walking routes from Mapbox Directions API with strict [lng, lat] formatting.
   */
  async function fetchRealStreetRoutes(origin, dest) {
    const token = window.MAPBOX_TOKEN || (mapboxgl ? mapboxgl.accessToken : '');
    const originLngLat = normalizeToLngLat(origin);
    const destLngLat = normalizeToLngLat(dest);

    const coordsStr = `${originLngLat[0]},${originLngLat[1]};${destLngLat[0]},${destLngLat[1]}`;
    const walkUrl = `https://api.mapbox.com/directions/v5/mapbox/walking/${coordsStr}?alternatives=true&geometries=geojson&overview=full&steps=true&access_token=${token}`;

    const walkRes = await fetch(walkUrl).then((r) => r.json()).catch(() => ({ routes: [] }));

    const collected = [];
    const routeNames = ['Direct Pedestrian Walkway', 'Alternative Pedestrian Lane', 'Secondary Pedestrian Route'];

    if (walkRes.routes && walkRes.routes.length > 0) {
      const filteredRoutes = filterFlyoverRoutes(walkRes.routes);

      filteredRoutes.slice(0, 3).forEach((r, idx) => {
        collected.push({
          id: idx,
          name: routeNames[idx] || `Pedestrian Route ${idx + 1}`,
          type: 'walking',
          geometry: r.geometry,
          duration: Math.round(r.duration),
          distance: Math.round(r.distance),
          legs: r.legs || [],
        });
      });
    }

    // Generate alternative routes via offset waypoints when Mapbox returned fewer than 2
    if (collected.length < 2) {
      const dLng = destLngLat[0] - originLngLat[0];
      const dLat = destLngLat[1] - originLngLat[1];
      const len = Math.sqrt(dLng * dLng + dLat * dLat);

      if (len > 0) {
        const perpLng = -dLat / len;
        const perpLat = dLng / len;
        const midLng = (originLngLat[0] + destLngLat[0]) / 2;
        const midLat = (originLngLat[1] + destLngLat[1]) / 2;
        const offsets = [0.004, -0.004];

        for (let k = 0; k < offsets.length && collected.length < 3; k++) {
          const wpLng = midLng + perpLng * offsets[k];
          const wpLat = midLat + perpLat * offsets[k];
          const wpStr = `${originLngLat[0]},${originLngLat[1]};${wpLng},${wpLat};${destLngLat[0]},${destLngLat[1]}`;
          const altUrl = `https://api.mapbox.com/directions/v5/mapbox/walking/${wpStr}?geometries=geojson&overview=full&steps=true&access_token=${token}`;

          try {
            const altRes = await fetch(altUrl).then((r) => r.json());
            if (altRes.routes && altRes.routes.length > 0) {
              const filteredAlt = filterFlyoverRoutes(altRes.routes);
              const r = filteredAlt[0];
              collected.push({
                id: collected.length,
                name: routeNames[collected.length] || `Alternative Route ${collected.length}`,
                type: 'walking',
                geometry: r.geometry,
                duration: Math.round(r.duration),
                distance: Math.round(r.distance),
                legs: r.legs || [],
              });
            }
          } catch (e) {
            /* skip failed alternative fetch */
          }
        }
      }
    }

    if (collected.length === 1) {
      collected[0].name = 'Direct Street Route';
    }

    return collected;
  }

  /**
   * Fetch a walking route through an intermediate waypoint with strict [lng, lat] coordinate formatting.
   */
  async function fetchRouteViaWaypoint(origin, dest, waypoint, namePrefix = 'Via') {
    const token = window.MAPBOX_TOKEN || (mapboxgl ? mapboxgl.accessToken : '');
    const originLngLat = normalizeToLngLat(origin);
    const wpLngLat = normalizeToLngLat(waypoint);
    const destLngLat = normalizeToLngLat(dest);

    const coordsStr = `${originLngLat[0]},${originLngLat[1]};${wpLngLat[0]},${wpLngLat[1]};${destLngLat[0]},${destLngLat[1]}`;
    const url = `https://api.mapbox.com/directions/v5/mapbox/walking/${coordsStr}?alternatives=true&geometries=geojson&overview=full&steps=true&access_token=${token}`;
    const res = await fetch(url).then((r) => r.json()).catch(() => ({ routes: [] }));

    const routes = [];
    if (res.routes && res.routes.length > 0) {
      const filteredRoutes = filterFlyoverRoutes(res.routes);

      filteredRoutes.slice(0, 3).forEach((r, idx) => {
        routes.push({
          id: idx,
          name: `${namePrefix} ${waypoint.name}${idx > 0 ? ` (Alt ${idx})` : ''}`,
          type: 'walking',
          geometry: r.geometry,
          duration: Math.round(r.duration),
          distance: Math.round(r.distance),
          legs: r.legs || [],
          waypoint: waypoint,
        });
      });
    }
    return routes;
  }

  /**
   * Find the safe haven with the minimum detour cost from the corridor havens.
   */
  function findBestHavenWaypoint(origin, dest, havens) {
    if (!havens || havens.length === 0) return null;

    const originLngLat = normalizeToLngLat(origin);
    const destLngLat = normalizeToLngLat(dest);

    const originPt = turf.point(originLngLat);
    const destPt = turf.point(destLngLat);
    const directDist = turf.distance(originPt, destPt, { units: 'meters' });

    let bestHaven = null;
    let bestDetour = Infinity;

    havens.forEach((h) => {
      const havenPt = turf.point(normalizeToLngLat(h));
      const distAH = turf.distance(originPt, havenPt, { units: 'meters' });
      const distHB = turf.distance(havenPt, destPt, { units: 'meters' });
      const detour = distAH + distHB - directDist;

      if (detour < bestDetour) {
        bestDetour = detour;
        bestHaven = h;
      }
    });

    return bestHaven;
  }

  window.SafeRoute.Routing = {
    init: function () {
      // Preference Pills (Speed / Balanced / Safety)
      document.querySelectorAll('.pref-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          document.querySelectorAll('.pref-btn').forEach((b) => b.classList.remove('active'));
          e.currentTarget.classList.add('active');
          currentPreference = e.currentTarget.dataset.pref;

          const hour = window.SafeRoute.TimeToggle ? window.SafeRoute.TimeToggle.getSelectedHour() : 21;
          this.rerunForTime(hour);
        });
      });

      // Optional Safe Havens Toggle
      const havenCheckbox = document.getElementById('toggle-safe-havens');
      const havenSubtypes = document.getElementById('haven-subtypes');
      if (havenCheckbox) {
        havenCheckbox.addEventListener('change', (e) => {
          includeSafeHavens = e.target.checked;
          if (havenSubtypes) {
            if (includeSafeHavens) havenSubtypes.classList.remove('hidden');
            else havenSubtypes.classList.add('hidden');
          }

          if (window.SafeRoute.Map.getOrigin() && window.SafeRoute.Map.getDestination()) {
            this.findRoutes();
          }
        });
      }

      // Dedicated Nearest Medical Centre Toggle
      const medicalCheckbox = document.getElementById('toggle-medical-centre');
      if (medicalCheckbox) {
        medicalCheckbox.addEventListener('change', async (e) => {
          includeMedicalCentre = e.target.checked;
          const origin = window.SafeRoute.Map.getOrigin();
          const dest = window.SafeRoute.Map.getDestination();

          if (includeMedicalCentre) {
            const nearestMed = await window.SafeRoute.Map.showMedicalCentres(origin);
            activeMedicalHaven = nearestMed;

            if (origin && dest && nearestMed) {
              await this.routeViaMedicalCentre(nearestMed);
            }
          } else {
            window.SafeRoute.Map.clearMedicalCentres();
            activeMedicalHaven = null;
            if (origin && dest) {
              await this.findRoutes();
            }
          }
        });
      }
    },

    /**
     * Compute and render a pedestrian walking route explicitly routed via a selected Medical Centre.
     */
    routeViaMedicalCentre: async function (medHaven) {
      const map = window.SafeRoute.Map ? window.SafeRoute.Map.getMap() : null;
      const origin = window.SafeRoute.Map.getOrigin() || window.startMarkerCoords;
      const dest = window.SafeRoute.Map.getDestination() || window.destMarkerCoords;

      if (!origin || !dest || !map) {
        window.SafeRoute.Report.showToast('Please select origin and destination points on map first', 'warning');
        return;
      }

      setupRouteLayers(map);
      activeMedicalHaven = medHaven;
      window.SafeRoute.Animation.clearRoutes(map);
      window.SafeRoute.Map.clearLightingHalo();
      window.SafeRoute.Explainability.hide();
      window.SafeRoute.Escort.hide();

      const findBtn = document.getElementById('find-routes-btn');
      if (findBtn) {
        findBtn.textContent = `Routing via ${medHaven.name}...`;
        findBtn.disabled = true;
      }

      try {
        const routes = await fetchRouteViaWaypoint(origin, dest, medHaven, '🚑 Via');

        if (!routes || routes.length === 0) {
          window.SafeRoute.Report.showToast('Could not route via selected medical centre', 'error');
          return;
        }

        lastRoutes = routes;

        const roadGraph = window.SafeRoute.Graph.buildRoadGraphFromRoutes(routes, origin, dest);
        const primResult = window.SafeRoute.Graph.runPrimMST(roadGraph.nodes, roadGraph.edges, 0);
        lastPrimData = { graph: roadGraph, primResult };

        const timeBucket = window.SafeRoute.TimeToggle ? window.SafeRoute.TimeToggle.getSelectedBucket() : 'late_night';
        const scoringResult = await window.SafeRoute.Scoring.scoreRoutes(
          routes,
          timeBucket,
          currentPreference,
          true
        );

        const { scoredRoutes, safestIndex, fastestIndex } = scoringResult;
        lastSafestIndex = safestIndex;
        const scores = scoredRoutes.map((sr) => sr.score);

        // Camera fitting
        const safestRoute = routes[safestIndex];
        const coordinates = safestRoute.geometry.coordinates;
        const bounds = coordinates.reduce(
          (b, coord) => b.extend(coord),
          new mapboxgl.LngLatBounds(coordinates[0], coordinates[0])
        );
        map.fitBounds(bounds, {
          padding: { top: 80, bottom: 100, left: 360, right: 80 },
          duration: 1000,
          essential: true,
        });

        await window.SafeRoute.Animation.animateRoutes(
          map,
          routes,
          safestIndex,
          scores,
          lastPrimData
        );

        // Update safePath and riskyPath GeoJSON
        const altRoute = routes.find((_, idx) => idx !== safestIndex);

        if (map.getSource('safePath')) {
          map.getSource('safePath').setData({
            type: 'Feature',
            properties: {},
            geometry: safestRoute.geometry,
          });
        }

        if (map.getSource('riskyPath')) {
          if (altRoute) {
            map.getSource('riskyPath').setData({
              type: 'Feature',
              properties: {},
              geometry: altRoute.geometry,
            });
          } else {
            map.getSource('riskyPath').setData({
              type: 'FeatureCollection',
              features: [],
            });
          }
        }

        if (scoredRoutes[safestIndex]?.litSegmentsGeoJSON) {
          window.SafeRoute.Map.renderLightingHalo(scoredRoutes[safestIndex].litSegmentsGeoJSON);
        }

        window.SafeRoute.Explainability.show(scoredRoutes, safestIndex, fastestIndex, routes);
        window.SafeRoute.Report.showToast(`🚑 Green SafePath rerouted through ${medHaven.name}`, 'success');

        if (scoredRoutes[safestIndex].score > 35) {
          window.SafeRoute.Escort.show();
        }
      } catch (e) {
        console.error('Medical routing error:', e);
        window.SafeRoute.Report.showToast('Error calculating medical route', 'error');
      } finally {
        if (findBtn) {
          findBtn.textContent = 'Find Safe Routes';
          findBtn.disabled = false;
        }
      }
    },

    findRoutes: async function () {
      const map = window.SafeRoute.Map ? window.SafeRoute.Map.getMap() : null;
      let origin = window.SafeRoute.Map.getOrigin() || window.startMarkerCoords;
      let dest = window.SafeRoute.Map.getDestination() || window.destMarkerCoords;

      if (!origin) {
        const origVal = document.getElementById('origin-input')?.value;
        if (origVal) origin = normalizeToLngLat(origVal);
      }
      if (!dest) {
        const destVal = document.getElementById('dest-input')?.value;
        if (destVal) dest = normalizeToLngLat(destVal);
      }

      if (!origin || !dest || !map) {
        window.SafeRoute.Report.showToast('Please select both start (📍) and destination (🏁) points on the map', 'error');
        return;
      }

      if (includeMedicalCentre && activeMedicalHaven) {
        return this.routeViaMedicalCentre(activeMedicalHaven);
      }

      // Step a: Ensure Layers Exist
      setupRouteLayers(map);

      window.SafeRoute.Animation.clearRoutes(map);
      window.SafeRoute.Map.clearCorridorHavens();
      window.SafeRoute.Map.clearLightingHalo();
      window.SafeRoute.Explainability.hide();
      window.SafeRoute.Escort.hide();

      const findBtn = document.getElementById('find-routes-btn');
      if (findBtn) {
        findBtn.textContent = 'Mapping pedestrian routes...';
        findBtn.disabled = true;
      }

      try {
        // Step b: Fetch candidate walking routes with strictly normalized [lng, lat]
        let routes = await fetchRealStreetRoutes(origin, dest);

        if (!routes || routes.length === 0) {
          window.SafeRoute.Report.showToast('No walkable street route found between these points.', 'error');
          return;
        }

        // Safe Haven Waypoint Routing
        if (includeSafeHavens && routes.length > 0) {
          if (findBtn) findBtn.textContent = 'Finding safe havens along corridor...';

          const corridorHavens = await window.SafeRoute.Map.showCorridorHavens(routes[0].geometry.coordinates);

          if (corridorHavens && corridorHavens.length > 0) {
            const bestHaven = findBestHavenWaypoint(origin, dest, corridorHavens);

            if (bestHaven) {
              const havenRoutes = await fetchRouteViaWaypoint(origin, dest, bestHaven, 'Via');
              if (havenRoutes && havenRoutes.length > 0) {
                if (routes.length >= 3) {
                  routes[2] = havenRoutes[0];
                } else {
                  routes.push(havenRoutes[0]);
                }
                window.SafeRoute.Report.showToast(`🏪 Route via ${bestHaven.name} added`, 'success');
              }
            }
          }
        }

        lastRoutes = routes;

        // Step c: Build Graph & Execute Prim's Algorithm
        const roadGraph = window.SafeRoute.Graph.buildRoadGraphFromRoutes(routes, origin, dest);
        const primResult = window.SafeRoute.Graph.runPrimMST(roadGraph.nodes, roadGraph.edges, 0);
        lastPrimData = { graph: roadGraph, primResult };

        if (findBtn) findBtn.textContent = "Executing Prim's Algorithm...";

        // Step d: Safety Scoring
        const timeBucket = window.SafeRoute.TimeToggle ? window.SafeRoute.TimeToggle.getSelectedBucket() : 'late_night';
        const scoringResult = await window.SafeRoute.Scoring.scoreRoutes(
          routes,
          timeBucket,
          currentPreference,
          includeSafeHavens
        );
        const { scoredRoutes, safestIndex, fastestIndex } = scoringResult;
        lastSafestIndex = safestIndex;
        const scores = scoredRoutes.map((sr) => sr.score);

        // Step e: Smoothly fit camera bounds around candidate routes
        const primaryRoute = routes[safestIndex];
        const coordinates = primaryRoute.geometry.coordinates;
        const bounds = coordinates.reduce(
          (b, coord) => b.extend(coord),
          new mapboxgl.LngLatBounds(coordinates[0], coordinates[0])
        );

        map.fitBounds(bounds, {
          padding: { top: 80, bottom: 100, left: 360, right: 80 },
          duration: 1000,
          essential: true,
        });

        // Step f: Run Full Prim's MST Algorithm & Multi-Candidate Route Animation
        await window.SafeRoute.Animation.animateRoutes(
          map,
          routes,
          safestIndex,
          scores,
          lastPrimData
        );

        // Step g: Persist safePath and riskyPath sources
        const alternativeRoute = routes.find((_, idx) => idx !== safestIndex) || null;
        if (map.getSource('safePath')) {
          map.getSource('safePath').setData({
            type: 'Feature',
            properties: {},
            geometry: primaryRoute.geometry,
          });
        }

        if (map.getSource('riskyPath')) {
          if (alternativeRoute) {
            map.getSource('riskyPath').setData({
              type: 'Feature',
              properties: {},
              geometry: alternativeRoute.geometry,
            });
          } else {
            map.getSource('riskyPath').setData({
              type: 'FeatureCollection',
              features: [],
            });
          }
        }

        // Render Streetlight Glow Halo
        try {
          if (scoredRoutes[safestIndex]?.litSegmentsGeoJSON && window.SafeRoute.Map.renderLightingHalo) {
            window.SafeRoute.Map.renderLightingHalo(scoredRoutes[safestIndex].litSegmentsGeoJSON);
          }
        } catch (haloErr) {
          console.warn('Lighting halo warning:', haloErr);
        }

        // Open Explainability Telemetry Card
        try {
          if (window.SafeRoute.Explainability) {
            window.SafeRoute.Explainability.show(scoredRoutes, safestIndex, fastestIndex, routes);
          }
        } catch (expErr) {
          console.warn('Explainability display warning:', expErr);
        }

        try {
          if (scoredRoutes[safestIndex]?.score > 35 && window.SafeRoute.Escort) {
            window.SafeRoute.Escort.show();
          }
        } catch (escortErr) {
          console.warn('Escort warning:', escortErr);
        }
      } catch (e) {
        console.error('Routing error:', e);
        window.SafeRoute.Report.showToast('Error calculating routes. Please try again.', 'error');
      } finally {
        if (findBtn) {
          findBtn.textContent = 'Find Safe Routes';
          findBtn.disabled = false;
        }
      }
    },

    rerunForTime: async function (hour) {
      if (!lastRoutes) return;
      const map = window.SafeRoute.Map ? window.SafeRoute.Map.getMap() : null;
      if (!map) return;

      setupRouteLayers(map);

      const timeBucket = window.SafeRoute.Scoring.getTimeBucket(hour);
      const scoringResult = await window.SafeRoute.Scoring.scoreRoutes(
        lastRoutes,
        timeBucket,
        currentPreference,
        includeSafeHavens || includeMedicalCentre
      );
      const { scoredRoutes, safestIndex, fastestIndex } = scoringResult;
      lastSafestIndex = safestIndex;
      const scores = scoredRoutes.map((sr) => sr.score);

      // Populate safePath & riskyPath sources
      const primaryRoute = lastRoutes[safestIndex];
      const alternativeRoute = lastRoutes.find((_, idx) => idx !== safestIndex) || null;

      map.getSource('safePath').setData({
        type: 'Feature',
        properties: {},
        geometry: primaryRoute.geometry,
      });

      if (alternativeRoute) {
        map.getSource('riskyPath').setData({
          type: 'Feature',
          properties: {},
          geometry: alternativeRoute.geometry,
        });
      } else {
        map.getSource('riskyPath').setData({
          type: 'FeatureCollection',
          features: [],
        });
      }

      await window.SafeRoute.Animation.animateRoutes(
        map,
        lastRoutes,
        safestIndex,
        scores,
        null
      );

      if (scoredRoutes[safestIndex]?.litSegmentsGeoJSON) {
        window.SafeRoute.Map.renderLightingHalo(scoredRoutes[safestIndex].litSegmentsGeoJSON);
      }

      window.SafeRoute.Explainability.show(scoredRoutes, safestIndex, fastestIndex, lastRoutes);

      if (scoredRoutes[safestIndex].score > 35) {
        window.SafeRoute.Escort.show();
      } else {
        window.SafeRoute.Escort.hide();
      }
    },

    clearAll: function () {
      lastRoutes = null;
      lastPrimData = null;
      const map = window.SafeRoute.Map ? window.SafeRoute.Map.getMap() : null;
      if (map) {
        const safeSource = map.getSource('safePath');
        if (safeSource) safeSource.setData({ type: 'FeatureCollection', features: [] });
        const altSource = map.getSource('riskyPath');
        if (altSource) altSource.setData({ type: 'FeatureCollection', features: [] });
      }
      if (window.SafeRoute.Map) window.SafeRoute.Map.clearLightingHalo();
    },

    getLastRoutes: function () {
      return lastRoutes;
    },

    getLastSafestIndex: function () {
      return lastSafestIndex;
    },

    setupRouteLayers: setupRouteLayers,
    ensureRouteLayers: setupRouteLayers,
    normalizeToLngLat: normalizeToLngLat,
    calculateAndRenderSafeRoute: calculateAndRenderSafeRoute,
  };
})();
