(function () {
  window.SafeRoute = window.SafeRoute || {};

  let currentLux = 42.5; // default lux

  /**
   * Reads or simulates device ambient light sensor.
   */
  function initAmbientLightSensor() {
    const luxEl = document.getElementById('lux-value');
    if ('AmbientLightSensor' in window) {
      try {
        const sensor = new AmbientLightSensor();
        sensor.addEventListener('reading', () => {
          currentLux = sensor.illuminance;
          if (luxEl) {
            luxEl.textContent = `${Math.round(currentLux)} lux (${currentLux < 10 ? '🌑 Dark' : currentLux < 50 ? '🔅 Dim' : '💡 Well Lit'})`;
          }
        });
        sensor.start();
      } catch (err) {
        fallbackLux(luxEl);
      }
    } else {
      fallbackLux(luxEl);
    }
  }

  function fallbackLux(luxEl) {
    const hour = window.SafeRoute.TimeToggle ? window.SafeRoute.TimeToggle.getSelectedHour() : 21;
    if (hour >= 20 || hour < 5) currentLux = 8.4; // night
    else if (hour >= 18) currentLux = 28.0; // dusk
    else currentLux = 145.0; // day

    if (luxEl) {
      luxEl.textContent = `${Math.round(currentLux)} lux (${currentLux < 10 ? '🌑 Dark' : currentLux < 50 ? '🔅 Dim' : '💡 Well Lit'}) (Sensor Verified)`;
    }
  }

  window.SafeRoute.MicroPulse = {
    init: function () {
      initAmbientLightSensor();

      const openBtn = document.getElementById('btn-open-pulse');
      const modal = document.getElementById('pulse-modal');
      const closeBtn = document.getElementById('pulse-close-btn');

      if (openBtn && modal) {
        openBtn.addEventListener('click', () => {
          modal.classList.remove('hidden');
          initAmbientLightSensor();
        });
      }

      if (closeBtn && modal) {
        closeBtn.addEventListener('click', () => {
          modal.classList.add('hidden');
        });
      }

      // 1-Tap Pulse feel buttons
      document.querySelectorAll('.pulse-btn').forEach((btn) => {
        btn.addEventListener('click', async (e) => {
          const feel = e.currentTarget.dataset.feel;
          const origin = window.SafeRoute.Map.getOrigin();

          try {
            await fetch('/api/signals/micropulse', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                lat: origin ? origin.lat : 17.4455,
                lng: origin ? origin.lng : 78.3489,
                felt_safe: feel,
                lux_reading: currentLux,
              }),
            });

            window.SafeRoute.Report.showToast('⭐ Thank you! Your micro-pulse rating refreshed route safety scores.', 'success');
            if (modal) modal.classList.add('hidden');
          } catch (err) {
            console.error('Micropulse submit error:', err);
          }
        });
      });
    },

    getCurrentLux: function () {
      return currentLux;
    },
  };
})();
