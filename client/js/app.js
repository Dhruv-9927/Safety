window.SafeRoute = window.SafeRoute || {};
window.GARUDA = window.GARUDA || window.SafeRoute;
window.MAPBOX_TOKEN = window.MAPBOX_TOKEN || '';

document.addEventListener('DOMContentLoaded', async () => {
  console.log('🦅 GARUDA Autonomous Urban Defense & Safe Routing System v5.0 initializing...');

  // Fetch token from server config if not pre-set
  try {
    const configRes = await fetch('/api/config');
    const configData = await configRes.json();
    if (configData.mapboxToken) {
      window.MAPBOX_TOKEN = configData.mapboxToken;
    }
  } catch (err) {
    console.warn('Could not fetch server config, using fallback token:', err);
  }

  // Initialize DigiLocker Auth & Map
  try { if (window.GARUDA.Auth?.init) window.GARUDA.Auth.init(); } catch (e) { console.warn('Auth init err:', e); }
  try { if (window.SafeRoute.Map?.init) window.SafeRoute.Map.init(); } catch (e) { console.warn('Map init err:', e); }
  try {
    if (window.SafeRoute.TimeToggle?.init) {
      window.SafeRoute.TimeToggle.init((selectedBucket, selectedHour) => {
        console.log(`Evaluating routes for ${selectedBucket} (${selectedHour}:00)`);
        const map = window.SafeRoute.Map ? window.SafeRoute.Map.getMap() : null;

        // 1. Switch Mapbox Theme seamlessly (Day / Evening / Night)
        if (window.SafeRoute.ThemeHandler && map) {
          window.SafeRoute.ThemeHandler.applyTimeTheme(map, selectedBucket, () => {
            if (window.SafeRoute.Routing && window.SafeRoute.Routing.getLastRoutes()) {
              window.SafeRoute.Routing.rerunForTime(selectedHour);
            }
          });
        } else {
          if (window.SafeRoute.Routing && window.SafeRoute.Routing.getLastRoutes()) {
            window.SafeRoute.Routing.rerunForTime(selectedHour);
          }
        }
      });
    }
  } catch (e) { console.warn('TimeToggle init err:', e); }

  try { if (window.SafeRoute.Report?.init) window.SafeRoute.Report.init(); } catch (e) { console.warn('Report init err:', e); }
  try { if (window.SafeRoute.Escort?.init) window.SafeRoute.Escort.init(); } catch (e) { console.warn('Escort init err:', e); }
  try { if (window.SafeRoute.CoWalk?.init) window.SafeRoute.CoWalk.init(); } catch (e) { console.warn('CoWalk init err:', e); }
  try { if (window.SafeRoute.MicroPulse?.init) window.SafeRoute.MicroPulse.init(); } catch (e) { console.warn('MicroPulse init err:', e); }
  try { if (window.SafeRoute.Simulation?.init) window.SafeRoute.Simulation.init(); } catch (e) { console.warn('Simulation init err:', e); }
  try { if (window.SafeRoute.Routing?.init) window.SafeRoute.Routing.init(); } catch (e) { console.warn('Routing init err:', e); }

  document.addEventListener('route-points-ready', () => {
    if (window.SafeRoute.Routing) window.SafeRoute.Routing.findRoutes();
  });

  const findBtn = document.getElementById('find-routes-btn');
  if (findBtn) {
    findBtn.addEventListener('click', () => {
      if (window.SafeRoute.Routing) window.SafeRoute.Routing.findRoutes();
    });
  }

  const clearBtn = document.getElementById('clear-btn');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      if (window.SafeRoute.Map) window.SafeRoute.Map.clearMarkers();
      if (window.SafeRoute.Animation) window.SafeRoute.Animation.resetAnimation();
      if (window.SafeRoute.Explainability) window.SafeRoute.Explainability.hide();
      if (window.SafeRoute.Escort) window.SafeRoute.Escort.hide();
      if (window.SafeRoute.Routing) window.SafeRoute.Routing.clearAll();
    });
  }

  window.MAPBOX_TOKEN = window.MAPBOX_TOKEN || (typeof mapboxgl !== 'undefined' ? mapboxgl.accessToken : '');

  // ── Google Maps-Style Autocomplete Geocoding System ──
  function setupAutocomplete(inputId, setPointFn, getOtherPointFn) {
    const input = document.getElementById(inputId);
    if (!input) return;

    const inputGroup = input.closest('.input-group');
    let debounceTimer = null;
    let selectedIndex = -1;
    let currentFeatures = [];

    // Wrap input-group in autocomplete wrapper for absolute positioning and stacking
    const wrapper = document.createElement('div');
    wrapper.className = 'autocomplete-wrapper';
    inputGroup.parentNode.insertBefore(wrapper, inputGroup);
    wrapper.appendChild(inputGroup);

    // Create suggestions dropdown
    const dropdown = document.createElement('div');
    dropdown.className = 'autocomplete-dropdown hidden';
    wrapper.appendChild(dropdown);

    function closeDropdown() {
      dropdown.classList.add('hidden');
      wrapper.classList.remove('is-open');
      selectedIndex = -1;
    }

    function selectLocation(feature) {
      if (!feature) return;
      const coords = feature.center;
      const placeName = feature.place_name || feature.text;
      input.value = placeName;
      closeDropdown();

      setPointFn({ lng: coords[0], lat: coords[1] }, placeName);

      const map = window.SafeRoute.Map ? window.SafeRoute.Map.getMap() : null;
      if (getOtherPointFn()) {
        document.dispatchEvent(new CustomEvent('route-points-ready'));
      } else if (map) {
        map.flyTo({ center: coords, zoom: 15, duration: 1500, essential: true });
      }
    }

    function updateHighlight() {
      const items = dropdown.querySelectorAll('.autocomplete-item');
      items.forEach((it, idx) => {
        if (idx === selectedIndex) {
          it.classList.add('selected');
          it.scrollIntoView({ block: 'nearest' });
        } else {
          it.classList.remove('selected');
        }
      });
    }

    input.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      const query = input.value.trim();

      if (query.length < 2) {
        closeDropdown();
        return;
      }

      // Show instant loading state
      dropdown.innerHTML = '<div class="autocomplete-loading"><span class="pulse-dot"></span> Searching locations...</div>';
      dropdown.classList.remove('hidden');
      wrapper.classList.add('is-open');

      debounceTimer = setTimeout(async () => {
        const encoded = encodeURIComponent(query);
        const token = window.MAPBOX_TOKEN || (typeof mapboxgl !== 'undefined' ? mapboxgl.accessToken : '');
        
        // Use proximity to user's map view like Google Maps
        let proximityParam = '';
        try {
          const map = window.SafeRoute.Map ? window.SafeRoute.Map.getMap() : null;
          if (map) {
            const center = map.getCenter();
            proximityParam = `&proximity=${center.lng},${center.lat}`;
          }
        } catch (e) { /* ignore */ }

        const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encoded}.json?access_token=${token}&autocomplete=true&limit=6${proximityParam}`;

        try {
          const res = await fetch(url);
          const data = await res.json();
          currentFeatures = data.features || [];

          if (currentFeatures.length === 0) {
            dropdown.innerHTML = '<div class="autocomplete-no-results">No places found</div>';
            return;
          }

          dropdown.innerHTML = currentFeatures
            .map((feat, idx) => {
              const placeName = feat.place_name || feat.text;
              const mainText = feat.text || placeName.split(',')[0];
              const subText = feat.place_name ? feat.place_name.replace(mainText + ',', '').trim() : '';

              return `
                <div class="autocomplete-item" data-index="${idx}">
                  <span class="item-icon">📍</span>
                  <div class="item-text">
                    <span class="main-text">${mainText}</span>
                    ${subText ? `<span class="sub-text">${subText}</span>` : ''}
                  </div>
                </div>
              `;
            })
            .join('');

          dropdown.querySelectorAll('.autocomplete-item').forEach((item) => {
            item.addEventListener('click', (e) => {
              e.stopPropagation();
              const idx = parseInt(item.dataset.index, 10);
              selectLocation(currentFeatures[idx]);
            });
          });
        } catch (err) {
          console.error('Geocoding error:', err);
          closeDropdown();
        }
      }, 150);
    });

    // Keyboard navigation (Arrow Down, Arrow Up, Enter, Escape)
    input.addEventListener('keydown', async (e) => {
      if (dropdown.classList.contains('hidden')) {
        if (e.key === 'Enter') {
          e.preventDefault();
          const query = encodeURIComponent(input.value.trim());
          if (!query) return;
          const token = window.MAPBOX_TOKEN || (typeof mapboxgl !== 'undefined' ? mapboxgl.accessToken : '');
          try {
            const res = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${query}.json?access_token=${token}&limit=1`);
            const data = await res.json();
            if (data.features && data.features.length > 0) {
              selectLocation(data.features[0]);
            }
          } catch (err) {
            console.error(err);
          }
        }
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (currentFeatures.length > 0) {
          selectedIndex = (selectedIndex + 1) % currentFeatures.length;
          updateHighlight();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (currentFeatures.length > 0) {
          selectedIndex = (selectedIndex - 1 + currentFeatures.length) % currentFeatures.length;
          updateHighlight();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (selectedIndex >= 0 && selectedIndex < currentFeatures.length) {
          selectLocation(currentFeatures[selectedIndex]);
        } else if (currentFeatures.length > 0) {
          selectLocation(currentFeatures[0]);
        } else {
          closeDropdown();
        }
      } else if (e.key === 'Escape') {
        closeDropdown();
      }
    });

    // Close dropdown on outside click
    document.addEventListener('click', (e) => {
      if (!wrapper.contains(e.target)) {
        closeDropdown();
      }
    });
  }

  setupAutocomplete(
    'origin-input',
    (coords, name) => window.SafeRoute.Map.setOrigin(coords, name),
    () => window.SafeRoute.Map.getDestination()
  );

  setupAutocomplete(
    'dest-input',
    (coords, name) => window.SafeRoute.Map.setDestination(coords, name),
    () => window.SafeRoute.Map.getOrigin()
  );
});
