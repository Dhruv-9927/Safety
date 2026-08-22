(function () {
  window.SafeRoute = window.SafeRoute || {};

  let map;
  let originMarker = null;
  let destinationMarker = null;
  let corridorHavenMarkers = [];
  let medicalMarkers = [];
  let selectedMedicalHaven = null;
  let lastLightingHaloGeoJSON = null;

  function createMarkerElement(emoji, className) {
    const el = document.createElement('div');
    el.className = `custom-marker ${className || ''}`;
    el.innerHTML = emoji;
    el.style.fontSize = '28px';
    el.style.lineHeight = '1';
    el.style.cursor = 'pointer';
    el.style.userSelect = 'none';
    el.style.filter = 'drop-shadow(0 2px 6px rgba(0,0,0,0.7))';
    return el;
  }

  /**
   * Apply unified dark base styling with subtle, low-glare Day vs. Night contrast.
   */
  function applyTerrainColors(timeBucket) {
    if (!map) return;
    const bucket = timeBucket || (window.SafeRoute.TimeToggle ? window.SafeRoute.TimeToggle.getSelectedBucket() : 'late_night');
    const isDay = bucket === 'morning' || bucket === 'afternoon';

    // Atmosphere Fog
    try {
      map.setFog({
        color: isDay ? '#0E1624' : '#080B10',
        'high-color': isDay ? '#1E293B' : '#111827',
        'horizon-blend': 0.1,
        'space-color': '#020408',
        'star-intensity': isDay ? 0.3 : 0.6,
      });
    } catch (e) {}

    // Global Oceans & Water Bodies
    if (map.getLayer('water')) {
      map.setPaintProperty('water', 'fill-color', isDay ? '#0A1E30' : '#061626');
    }

    // Micro Level Settings (Roads, Buildings, Parks)
    if (bucket === 'morning' || bucket === 'afternoon') {
      // ── DAY MODE (6:00 AM – 5:00 PM) ──
      if (map.getLayer('background')) {
        map.setPaintProperty('background', 'background-color', '#1E2530');
      }
      if (map.getLayer('landuse')) {
        map.setPaintProperty('landuse', 'fill-color', [
          'match', ['get', 'class'],
          ['park', 'grass', 'wood', 'national_park'], '#1C3829',
          'cemetery', '#222B38',
          'hospital', '#252F3D',
          'school', '#232D3B',
          '#1E2530'
        ]);
        map.setPaintProperty('landuse', 'fill-opacity', 0.85);
      }
      if (map.getLayer('national-park')) {
        map.setPaintProperty('national-park', 'fill-color', '#1C3829');
        map.setPaintProperty('national-park', 'fill-opacity', 0.85);
      }
      if (map.getLayer('leisure')) {
        map.setPaintProperty('leisure', 'fill-color', '#1C3829');
        map.setPaintProperty('leisure', 'fill-opacity', 0.85);
      }
      if (map.getLayer('building')) {
        map.setPaintProperty('building', 'fill-color', '#283344');
        map.setPaintProperty('building', 'fill-outline-color', '#384556');
        map.setPaintProperty('building', 'fill-opacity', 0.8);
      }
      ['road-primary', 'road-secondary', 'road-trunk', 'road-motorway'].forEach((id) => {
        if (map.getLayer(id)) {
          map.setPaintProperty(id, 'line-color', '#475569');
          map.setPaintProperty(id, 'line-opacity', 0.9);
        }
      });
      if (map.getLayer('road-street')) {
        map.setPaintProperty('road-street', 'line-color', '#384556');
        map.setPaintProperty('road-street', 'line-opacity', 0.9);
      }
    } else if (bucket === 'evening') {
      // ── EVENING DUSK MODE (5:00 PM – 9:00 PM) ──
      if (map.getLayer('background')) {
        map.setPaintProperty('background', 'background-color', '#131924');
      }
      if (map.getLayer('landuse')) {
        map.setPaintProperty('landuse', 'fill-color', [
          'match', ['get', 'class'],
          ['park', 'grass', 'wood', 'national_park'], '#143020',
          'cemetery', '#1A212E',
          'hospital', '#1B2433',
          'school', '#192230',
          '#131924'
        ]);
        map.setPaintProperty('landuse', 'fill-opacity', 0.85);
      }
      if (map.getLayer('national-park')) {
        map.setPaintProperty('national-park', 'fill-color', '#143020');
        map.setPaintProperty('national-park', 'fill-opacity', 0.85);
      }
      if (map.getLayer('leisure')) {
        map.setPaintProperty('leisure', 'fill-color', '#143020');
        map.setPaintProperty('leisure', 'fill-opacity', 0.85);
      }
      if (map.getLayer('building')) {
        map.setPaintProperty('building', 'fill-color', '#1A2230');
        map.setPaintProperty('building', 'fill-outline-color', '#273548');
        map.setPaintProperty('building', 'fill-opacity', 0.8);
      }
      ['road-primary', 'road-secondary', 'road-trunk', 'road-motorway'].forEach((id) => {
        if (map.getLayer(id)) {
          map.setPaintProperty(id, 'line-color', '#334155');
          map.setPaintProperty(id, 'line-opacity', 0.85);
        }
      });
      if (map.getLayer('road-street')) {
        map.setPaintProperty('road-street', 'line-color', '#253346');
        map.setPaintProperty('road-street', 'line-opacity', 0.85);
      }
    } else {
      // ── NIGHT MODE (9:00 PM – 6:00 AM) ──
      if (map.getLayer('background')) {
        map.setPaintProperty('background', 'background-color', '#080B10');
      }
      if (map.getLayer('landuse')) {
        map.setPaintProperty('landuse', 'fill-color', [
          'match', ['get', 'class'],
          ['park', 'grass', 'wood', 'national_park'], '#0D2818',
          'cemetery', '#141A24',
          'hospital', '#161C26',
          'school', '#131922',
          '#080B10'
        ]);
        map.setPaintProperty('landuse', 'fill-opacity', 0.85);
      }
      if (map.getLayer('national-park')) {
        map.setPaintProperty('national-park', 'fill-color', '#0D2818');
        map.setPaintProperty('national-park', 'fill-opacity', 0.85);
      }
      if (map.getLayer('leisure')) {
        map.setPaintProperty('leisure', 'fill-color', '#0D2818');
        map.setPaintProperty('leisure', 'fill-opacity', 0.85);
      }
      if (map.getLayer('building')) {
        map.setPaintProperty('building', 'fill-color', '#0F172A');
        map.setPaintProperty('building', 'fill-outline-color', '#1E293B');
        map.setPaintProperty('building', 'fill-opacity', 0.8);
      }
      ['road-primary', 'road-secondary', 'road-trunk', 'road-motorway'].forEach((id) => {
        if (map.getLayer(id)) {
          map.setPaintProperty(id, 'line-color', '#1E293B');
          map.setPaintProperty(id, 'line-opacity', 0.85);
        }
      });
      if (map.getLayer('road-street')) {
        map.setPaintProperty('road-street', 'line-color', '#1A2332');
        map.setPaintProperty('road-street', 'line-opacity', 0.8);
      }
    }
  }

  let introOrbitAnim = null;
  let isIntroActive = false;
  let cyberDashOffset = 0;

  function setupCyberGridLines(mapInstance) {
    if (!mapInstance) return;

    // Tactical network coordinates connecting key urban corridors
    const cyberGeoJSON = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { color: '#00E5FF' },
          geometry: {
            type: 'LineString',
            coordinates: [
              [78.3495, 17.4420],
              [78.3620, 17.4450],
              [78.3720, 17.4490],
              [78.3850, 17.4400],
              [78.4050, 17.4300],
              [78.4400, 17.4200],
              [78.4772, 17.4065],
              [78.4900, 17.3850],
            ],
          },
        },
        {
          type: 'Feature',
          properties: { color: '#00E676' },
          geometry: {
            type: 'LineString',
            coordinates: [
              [78.3510, 17.4410],
              [78.3780, 17.4435],
              [78.4100, 17.4350],
              [78.4500, 17.4150],
              [78.4772, 17.4065],
            ],
          },
        },
        {
          type: 'Feature',
          properties: { color: '#EC4899' },
          geometry: {
            type: 'LineString',
            coordinates: [
              [78.3560, 17.4465],
              [78.3745, 17.4505],
              [78.4200, 17.4400],
              [78.4600, 17.4250],
              [78.4772, 17.4065],
            ],
          },
        },
        // Delhi Network
        {
          type: 'Feature',
          properties: { color: '#00E5FF' },
          geometry: {
            type: 'LineString',
            coordinates: [
              [77.2070, 28.6250],
              [77.2180, 28.6315],
              [77.2215, 28.6425],
              [77.2350, 28.6500],
            ],
          },
        },
      ],
    };

    if (!mapInstance.getSource('garuda-cyber-grid')) {
      mapInstance.addSource('garuda-cyber-grid', {
        type: 'geojson',
        data: cyberGeoJSON,
      });

      // Background glow line
      mapInstance.addLayer({
        id: 'garuda-cyber-glow',
        type: 'line',
        source: 'garuda-cyber-grid',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 8,
          'line-opacity': 0.35,
          'line-blur': 4,
        },
      });

      // Animated Core Laser line
      mapInstance.addLayer({
        id: 'garuda-cyber-core',
        type: 'line',
        source: 'garuda-cyber-grid',
        paint: {
          'line-color': '#FFFFFF',
          'line-width': 2.5,
          'line-opacity': 0.9,
          'line-dasharray': [2, 3],
        },
      });
    }

    // Animation Loop for streaming cyber dasharray
    let step = 0;
    function animateCyberLines() {
      step = (step + 0.05) % 10;
      if (mapInstance.getLayer('garuda-cyber-core') && isIntroActive) {
        mapInstance.setPaintProperty('garuda-cyber-glow', 'line-opacity', 0.25 + Math.sin(step) * 0.15);
      }
      if (isIntroActive) {
        requestAnimationFrame(animateCyberLines);
      }
    }
    animateCyberLines();
  }

  function startCameraOrbit() {
    if (!map || !isIntroActive) return;
    function orbitStep() {
      if (!isIntroActive || !map) return;
      map.setBearing(map.getBearing() + 0.08);
      introOrbitAnim = requestAnimationFrame(orbitStep);
    }
    orbitStep();
  }

  function stopCameraOrbit() {
    isIntroActive = false;
    if (introOrbitAnim) {
      cancelAnimationFrame(introOrbitAnim);
      introOrbitAnim = null;
    }
    if (map) {
      if (map.getLayer('garuda-cyber-glow')) {
        map.setPaintProperty('garuda-cyber-glow', 'line-opacity', 0);
        map.setPaintProperty('garuda-cyber-core', 'line-opacity', 0);
      }
      // Ensure all interactions are fully enabled
      if (map.dragPan) map.dragPan.enable();
      if (map.scrollZoom) map.scrollZoom.enable();
      if (map.boxZoom) map.boxZoom.enable();
      if (map.dragRotate) map.dragRotate.enable();
      if (map.keyboard) map.keyboard.enable();
      if (map.doubleClickZoom) map.doubleClickZoom.enable();
      if (map.touchZoomRotate) map.touchZoomRotate.enable();
    }
  }

  window.SafeRoute.Map = {
    init: function () {
      mapboxgl.accessToken = window.MAPBOX_TOKEN;
      map = new mapboxgl.Map({
        container: 'map',
        style: 'mapbox://styles/mapbox/dark-v11',
        center: [78.3720, 17.4450], // Initial cinematic 3D starting angle
        zoom: 13.5,
        pitch: 45,
        bearing: -15,
        minZoom: 1.5,
        maxZoom: 20,
        renderWorldCopies: false,
        attributionControl: false,
        dragPan: true,
        scrollZoom: true,
        dragRotate: true,
      });

      // Stop orbit on ANY user interaction
      map.on('dragstart', stopCameraOrbit);
      map.on('movestart', (e) => {
        if (e.originalEvent) stopCameraOrbit();
      });
      map.on('wheel', stopCameraOrbit);
      map.on('touchstart', stopCameraOrbit);
      map.on('mousedown', () => {
        if (isIntroActive) stopCameraOrbit();
      });

      map.on('style.load', () => {
        applyTerrainColors();
        setupCyberGridLines(map);

        // Add 3D Building Extrusions for cinematic skyline
        const layers = map.getStyle().layers;
        const labelLayerId = layers.find(
          (layer) => layer.type === 'symbol' && layer.layout && layer.layout['text-field']
        )?.id;

        if (!map.getLayer('3d-buildings')) {
          map.addLayer(
            {
              id: '3d-buildings',
              source: 'composite',
              'source-layer': 'building',
              filter: ['==', 'extrude', 'true'],
              type: 'fill-extrusion',
              minzoom: 13,
              paint: {
                'fill-extrusion-color': [
                  'interpolate',
                  ['linear'],
                  ['get', 'height'],
                  0, '#0f172a',
                  30, '#1e1b4b',
                  80, '#2e1065',
                  140, '#4c0519',
                  200, '#831843'
                ],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-base': ['get', 'min_height'],
                'fill-extrusion-opacity': 0.85,
              },
            },
            labelLayerId
          );
        }
      });

      map.on('click', (e) => {
        // If both markers already exist, reset to pick a new start point
        if (originMarker && destinationMarker) {
          this.clearMarkers();
          if (window.SafeRoute.Animation) window.SafeRoute.Animation.clearRoutes(map);
          if (window.SafeRoute.Explainability) window.SafeRoute.Explainability.hide();
          this.setOrigin(e.lngLat);
          return;
        }

        if (!originMarker) {
          this.setOrigin(e.lngLat);
        } else if (!destinationMarker) {
          this.setDestination(e.lngLat);
          document.dispatchEvent(new CustomEvent('route-points-ready'));
        }
      });
    },

    stopIntroGlide: stopCameraOrbit,
    startIntroGlide: function () {
      isIntroActive = true;
      if (map) {
        map.flyTo({
          center: [78.3720, 17.4450],
          zoom: 12.8,
          pitch: 52,
          bearing: -20,
          duration: 1800,
        });
        if (map.getLayer('garuda-cyber-glow')) {
          map.setPaintProperty('garuda-cyber-glow', 'line-opacity', 0.35);
          map.setPaintProperty('garuda-cyber-core', 'line-opacity', 0.9);
        }
        startCameraOrbit();
      }
    },

    getMap: function () {
      return map;
    },

    reverseGeocode: async function (lng, lat) {
      const token = window.MAPBOX_TOKEN || (typeof mapboxgl !== 'undefined' ? mapboxgl.accessToken : '');
      try {
        const res = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?access_token=${token}&types=poi,address,neighborhood,locality,place&limit=1`);
        const data = await res.json();
        if (data.features && data.features.length > 0) {
          return data.features[0].place_name || data.features[0].text;
        }
      } catch (e) { /* ignore */ }
      return 'Selected Location';
    },

    setOrigin: async function (lngLat, label) {
      if (originMarker) {
        originMarker.setLngLat(lngLat);
      } else {
        const el = createMarkerElement('📍', 'origin-marker');
        originMarker = new mapboxgl.Marker({ element: el, anchor: 'bottom' })
          .setLngLat(lngLat)
          .addTo(map);
      }
      const orig = originMarker.getLngLat();
      window.startMarkerCoords = [orig.lng, orig.lat];
      const origInput = document.getElementById('origin-input');
      if (origInput) {
        if (label) {
          origInput.value = label;
        } else {
          origInput.value = 'Locating...';
          const placeName = await this.reverseGeocode(orig.lng, orig.lat);
          origInput.value = placeName;
        }
      }
    },

    setDestination: async function (lngLat, label) {
      if (destinationMarker) {
        destinationMarker.setLngLat(lngLat);
      } else {
        const el = createMarkerElement('🏁', 'dest-marker');
        destinationMarker = new mapboxgl.Marker({ element: el, anchor: 'bottom' })
          .setLngLat(lngLat)
          .addTo(map);
      }
      const dest = destinationMarker.getLngLat();
      window.destMarkerCoords = [dest.lng, dest.lat];
      const destInput = document.getElementById('dest-input');
      if (destInput) {
        if (label) {
          destInput.value = label;
        } else {
          destInput.value = 'Locating...';
          const placeName = await this.reverseGeocode(dest.lng, dest.lat);
          destInput.value = placeName;
        }
      }

      // Auto-fit bounds between the two selected points with HUD padding
      if (originMarker && destinationMarker) {
        this.updateMapCamera(originMarker.getLngLat(), destinationMarker.getLngLat());
      }
    },

    getOrigin: function () {
      return originMarker ? originMarker.getLngLat() : null;
    },

    getDestination: function () {
      return destinationMarker ? destinationMarker.getLngLat() : null;
    },

    clearMarkers: function () {
      if (originMarker) {
        originMarker.remove();
        originMarker = null;
      }
      if (destinationMarker) {
        destinationMarker.remove();
        destinationMarker = null;
      }
      window.startMarkerCoords = null;
      window.destMarkerCoords = null;
      this.clearCorridorHavens();
      this.clearMedicalCentres();
      this.clearLightingHalo();
      const origInput = document.getElementById('origin-input');
      const destInput = document.getElementById('dest-input');
      if (origInput) origInput.value = '';
      if (destInput) destInput.value = '';
    },

    /**
     * Feature 3: Streetlight Glow Halo Layer
     * Renders a warm ambient amber/yellow halo along verified illuminated segments.
     */
    renderLightingHalo: function (litRouteSegmentsGeoJSON) {
      if (!map) return;
      this.clearLightingHalo();

      if (!litRouteSegmentsGeoJSON) return;
      lastLightingHaloGeoJSON = litRouteSegmentsGeoJSON;

      map.addSource('lit-segments-source', {
        type: 'geojson',
        data: litRouteSegmentsGeoJSON,
      });

      // Ambient Wide Halo (Soft Outer Glow)
      map.addLayer({
        id: 'streetlight-glow-outer',
        type: 'line',
        source: 'lit-segments-source',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#FDE047', // Warm Amber/Yellow
          'line-width': 20,
          'line-opacity': 0.28,
          'line-blur': 10,
        },
      });

      // Focused Core Glow
      map.addLayer({
        id: 'streetlight-glow-inner',
        type: 'line',
        source: 'lit-segments-source',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#FEF08A',
          'line-width': 6,
          'line-opacity': 0.65,
          'line-blur': 2,
        },
      });
    },

    clearLightingHalo: function () {
      if (!map) return;
      if (map.getLayer('streetlight-glow-inner')) map.removeLayer('streetlight-glow-inner');
      if (map.getLayer('streetlight-glow-outer')) map.removeLayer('streetlight-glow-outer');
      if (map.getSource('lit-segments-source')) map.removeSource('lit-segments-source');
    },

    getLastLightingHalo: function () {
      return lastLightingHaloGeoJSON;
    },

    applyTerrainColors: function (timeBucket) {
      applyTerrainColors(timeBucket);
    },

    /**
     * Show only havens within 150m corridor of the given route coordinates.
     */
    showCorridorHavens: async function (routeCoords) {
      this.clearCorridorHavens();

      try {
        const havensRes = await fetch('/api/signals/havens').then((r) => r.json()).catch(() => []);
        if (!havensRes || havensRes.length === 0) return [];

        const routeLine = turf.lineString(routeCoords);

        // Filter havens within 150m buffer corridor of the route
        const corridorHavens = havensRes.filter((h) => {
          const pt = turf.point([h.lng, h.lat]);
          const dist = turf.pointToLineDistance(pt, routeLine, { units: 'meters' });
          return dist <= 150;
        });

        corridorHavens.slice(0, 3).forEach((h) => {
          const el = document.createElement('div');
          el.className = 'haven-map-marker';
          el.innerHTML = h.type === 'police_booth' ? '👮' : h.type === 'pharmacy' ? '💊' : h.type === 'medical' ? '🏥' : h.type === 'metro_station' ? '🚇' : '🏪';
          el.title = `Safe Haven: ${h.name} (24/7 Verified)`;

          const popup = new mapboxgl.Popup({ offset: 15 }).setHTML(`
            <div style="color: #000; padding: 4px;">
              <strong>🏪 Safe Haven (24/7)</strong><br>
              ${h.name}<br>
              <span style="color: #00897B; font-size: 11px;">✓ Verified Community Safe Point</span>
            </div>
          `);

          const marker = new mapboxgl.Marker(el)
            .setLngLat([h.lng, h.lat])
            .setPopup(popup)
            .addTo(map);
          corridorHavenMarkers.push(marker);
        });

        return corridorHavens;
      } catch (err) {
        console.warn('Corridor haven query error:', err);
        return [];
      }
    },

    clearCorridorHavens: function () {
      corridorHavenMarkers.forEach((m) => m.remove());
      corridorHavenMarkers = [];
    },

    /**
     * Display isolated Medical Centre layer and highlight the nearest one to origin / route.
     */
    showMedicalCentres: async function (referencePointOrCoords) {
      this.clearMedicalCentres();

      try {
        const havensRes = await fetch('/api/signals/havens').then((r) => r.json()).catch(() => []);
        const medicalHavens = havensRes.filter((h) => h.type === 'medical' || h.type === 'pharmacy');

        if (!medicalHavens || medicalHavens.length === 0) {
          window.SafeRoute.Report.showToast('No 24/7 Medical Centres found in this area', 'warning');
          return null;
        }

        let refPoint = null;
        if (referencePointOrCoords) {
          if (Array.isArray(referencePointOrCoords)) {
            refPoint = turf.point(referencePointOrCoords[0] || [78.3489, 17.4455]);
          } else if (referencePointOrCoords.lng && referencePointOrCoords.lat) {
            refPoint = turf.point([referencePointOrCoords.lng, referencePointOrCoords.lat]);
          }
        }
        if (!refPoint) {
          const origin = this.getOrigin();
          refPoint = origin ? turf.point([origin.lng, origin.lat]) : turf.point([78.3489, 17.4455]);
        }

        let nearestHaven = null;
        let minDistance = Infinity;

        medicalHavens.forEach((h) => {
          const hPt = turf.point([h.lng, h.lat]);
          const dist = turf.distance(refPoint, hPt, { units: 'meters' });
          h._distance = dist;
          if (dist < minDistance) {
            minDistance = dist;
            nearestHaven = h;
          }
        });

        selectedMedicalHaven = nearestHaven;

        medicalHavens.forEach((h) => {
          const isNearest = nearestHaven && h.id === nearestHaven.id;
          const el = document.createElement('div');
          el.className = `medical-map-marker ${isNearest ? 'nearest' : ''}`;
          el.innerHTML = h.type === 'medical' ? '🏥' : '💊';
          el.title = `${h.name} (${Math.round(h._distance)}m away)`;

          const popupContent = document.createElement('div');
          popupContent.style.color = '#000';
          popupContent.style.padding = '4px';
          popupContent.innerHTML = `
            <strong>${h.type === 'medical' ? '🏥 Hospital & ER' : '💊 24/7 Pharmacy'}</strong><br>
            <span style="font-size: 13px; font-weight: 600;">${h.name}</span><br>
            <span style="color: #00897B; font-size: 11px;">✓ 24/7 Verified Medical Point • ${Math.round(h._distance)}m away</span><br>
            <div style="margin-top: 8px;">
              <button class="btn-primary small" id="btn-route-medical-${h.id}" style="width: 100%; font-size: 11px; padding: 5px 8px;">
                🚑 Route via This Medical Centre
              </button>
            </div>
          `;

          const popup = new mapboxgl.Popup({ offset: 15 }).setDOMContent(popupContent);

          popup.on('open', () => {
            const btn = document.getElementById(`btn-route-medical-${h.id}`);
            if (btn) {
              btn.onclick = () => {
                window.SafeRoute.Routing.routeViaMedicalCentre(h);
              };
            }
          });

          const marker = new mapboxgl.Marker(el)
            .setLngLat([h.lng, h.lat])
            .setPopup(popup)
            .addTo(map);

          medicalMarkers.push(marker);

          if (isNearest) {
            setTimeout(() => marker.togglePopup(), 300);
          }
        });

        if (nearestHaven) {
          window.SafeRoute.Report.showToast(`🏥 Nearest: ${nearestHaven.name} (${Math.round(minDistance)}m)`, 'success');
        }

        return nearestHaven;
      } catch (err) {
        console.warn('Show medical centres error:', err);
        return null;
      }
    },

    clearMedicalCentres: function () {
      medicalMarkers.forEach((m) => m.remove());
      medicalMarkers = [];
      selectedMedicalHaven = null;
    },

    getSelectedMedicalHaven: function () {
      return selectedMedicalHaven;
    },

    /**
     * Smoothly fit map bounds to candidate route polylines with HUD padding.
     */
    fitToRoutes: function (routes) {
      if (!routes || routes.length === 0) return;
      const bounds = new mapboxgl.LngLatBounds();
      routes.forEach((route) => {
        const coords = route.geometry?.coordinates || route.coordinates || [];
        coords.forEach((coord) => {
          bounds.extend(coord);
        });
      });
      map.fitBounds(bounds, {
        padding: { top: 80, bottom: 100, left: 360, right: 80 },
        maxZoom: 16,
        duration: 1000,
        essential: true,
      });
    },

    /**
     * Smoothly flies and fits camera between two coordinates anywhere in the world.
     */
    updateMapCamera: function (originCoord, destCoord) {
      if (!map || !originCoord || !destCoord) return;
      const bounds = new mapboxgl.LngLatBounds();
      bounds.extend([originCoord.lng !== undefined ? originCoord.lng : originCoord[0], originCoord.lat !== undefined ? originCoord.lat : originCoord[1]]);
      bounds.extend([destCoord.lng !== undefined ? destCoord.lng : destCoord[0], destCoord.lat !== undefined ? destCoord.lat : destCoord[1]]);
      map.fitBounds(bounds, {
        padding: { top: 80, bottom: 100, left: 360, right: 80 },
        maxZoom: 16,
        duration: 1000,
        essential: true,
      });
    },
  };
})();
