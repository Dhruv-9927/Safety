(function () {
  window.SafeRoute = window.SafeRoute || {};

  let simMarker = null;
  let isSimulating = false;

  window.SafeRoute.Simulation = {
    init: function () {
      const simBtn = document.getElementById('btn-simulate-walk');
      const checkinModal = document.getElementById('checkin-modal');
      const safeBtn = document.getElementById('btn-checkin-safe');
      const alertBtn = document.getElementById('btn-checkin-alert');

      if (simBtn) {
        simBtn.addEventListener('click', () => {
          this.startSimulation();
        });
      }

      if (safeBtn && checkinModal) {
        safeBtn.addEventListener('click', () => {
          checkinModal.classList.add('hidden');
          window.SafeRoute.Report.showToast('✅ Check-in confirmed: Status set to Safe.', 'success');
        });
      }

      if (alertBtn && checkinModal) {
        alertBtn.addEventListener('click', () => {
          checkinModal.classList.add('hidden');
          window.SafeRoute.Report.showToast('🚨 Alert sent! Live tracking link shared with Trusted Contacts.', 'error');
        });
      }
    },

    /**
     * Runs animated breadcrumb walk along the winning safest route.
     */
    startSimulation: async function () {
      const routes = window.SafeRoute.Routing.getLastRoutes();
      const map = window.SafeRoute.Map.getMap();

      if (!routes || routes.length === 0 || !map) {
        window.SafeRoute.Report.showToast('Please find safe routes on map first', 'error');
        return;
      }

      if (isSimulating) return;
      isSimulating = true;

      const safestIdx = window.SafeRoute.Routing.getLastSafestIndex ? window.SafeRoute.Routing.getLastSafestIndex() : 0;
      const targetRoute = routes[safestIdx] || routes[0]; // winning safest route
      const coords = targetRoute.geometry.coordinates;

      window.SafeRoute.Report.showToast('🚶 Breadcrumb Walk Simulation Started...', 'success');

      // Create moving walker marker
      const el = document.createElement('div');
      el.innerHTML = '🚶‍♀️';
      el.style.fontSize = '24px';
      el.style.filter = 'drop-shadow(0 0 10px #00E676)';

      if (!simMarker) {
        simMarker = new mapboxgl.Marker(el).setLngLat(coords[0]).addTo(map);
      } else {
        simMarker.setLngLat(coords[0]);
      }

      const totalFrames = Math.min(60, coords.length);
      const step = Math.max(1, Math.floor(coords.length / totalFrames));

      for (let i = 0; i < coords.length; i += step) {
        simMarker.setLngLat(coords[i]);

        // Halfway point simulated breadcrumb check-in
        if (i > coords.length * 0.45 && i < coords.length * 0.55) {
          const checkinModal = document.getElementById('checkin-modal');
          if (checkinModal) {
            checkinModal.classList.remove('hidden');
          }
          await new Promise((r) => setTimeout(r, 1200));
        }

        await new Promise((r) => setTimeout(r, 60));
      }

      // Arrived at destination
      simMarker.setLngLat(coords[coords.length - 1]);
      isSimulating = false;

      window.SafeRoute.Report.showToast('🏁 You have reached your destination safely!', 'success');

      // Automatically open 1-Tap Post-Walk Micro-Pulse
      const pulseModal = document.getElementById('pulse-modal');
      if (pulseModal) {
        setTimeout(() => pulseModal.classList.remove('hidden'), 500);
      }
    },
  };
})();
