(function() {
  window.SafeRoute = window.SafeRoute || {};

  let selectedLight = null;
  let selectedSeverity = null;

  window.SafeRoute.Report = {
    init: function() {
      const fab = document.getElementById('report-fab');
      const modal = document.getElementById('report-modal');
      const cancelBtn = document.getElementById('report-cancel');
      const submitBtn = document.getElementById('report-submit');

      if (fab && modal) {
        fab.addEventListener('click', () => {
          modal.classList.remove('hidden');
          // Auto-fill location from map center
          const locDisplay = document.getElementById('report-location');
          if (locDisplay && window.SafeRoute.Map.getMap()) {
            const center = window.SafeRoute.Map.getMap().getCenter();
            locDisplay.textContent = `${center.lat.toFixed(4)}, ${center.lng.toFixed(4)}`;
          }
        });
      }

      if (cancelBtn && modal) {
        cancelBtn.addEventListener('click', () => {
          modal.classList.add('hidden');
          this.resetForm();
        });
      }

      // Close modal on backdrop click
      if (modal) {
        modal.addEventListener('click', (e) => {
          if (e.target === modal) {
            modal.classList.add('hidden');
            this.resetForm();
          }
        });
      }

      if (submitBtn) {
        submitBtn.addEventListener('click', async () => {
          if (!selectedLight || !selectedSeverity) {
            this.showToast('Please select both light condition and severity', 'error');
            return;
          }

          // Get location from map center
          const center = window.SafeRoute.Map.getMap().getCenter();
          const note = document.getElementById('report-note')?.value || '';

          try {
            const response = await fetch('/api/signals', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                lat: center.lat,
                lng: center.lng,
                light_tag: selectedLight,
                severity: selectedSeverity,
                note: note
              })
            });

            if (!response.ok) throw new Error('Submit failed');

            this.showToast('Report submitted anonymously. Thank you for making routes safer! 🛡️', 'success');
            if (modal) modal.classList.add('hidden');
            this.resetForm();
          } catch (e) {
            console.error('Report submission error:', e);
            this.showToast('Failed to submit report. Please try again.', 'error');
          }
        });
      }

      // Light condition toggle buttons
      document.querySelectorAll('.light-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          document.querySelectorAll('.light-btn').forEach(b => b.classList.remove('active'));
          e.currentTarget.classList.add('active');
          selectedLight = e.currentTarget.dataset.value;
        });
      });

      // Severity toggle buttons
      document.querySelectorAll('.severity-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          document.querySelectorAll('.severity-btn').forEach(b => b.classList.remove('active'));
          e.currentTarget.classList.add('active');
          selectedSeverity = e.currentTarget.dataset.value;
        });
      });
    },

    resetForm: function() {
      selectedLight = null;
      selectedSeverity = null;
      document.querySelectorAll('.light-btn, .severity-btn').forEach(b => b.classList.remove('active'));
      const noteEl = document.getElementById('report-note');
      if (noteEl) noteEl.value = '';
    },

    /**
     * Show a toast notification.
     * @param {string} message - The message text.
     * @param {string} type - 'success' or 'error'.
     */
    showToast: function(message, type) {
      const container = document.getElementById('toast-container');
      if (!container) return;

      const toast = document.createElement('div');
      toast.className = `toast toast-${type || 'success'}`;
      toast.textContent = message;
      container.appendChild(toast);

      setTimeout(() => {
        toast.classList.add('slide-out');
        setTimeout(() => toast.remove(), 400);
      }, 3000);
    },

    /**
     * Open report modal pre-filled for retroactive route reporting (Tier 3).
     */
    showReportForRoute: function() {
      const modal = document.getElementById('report-modal');
      if (modal) {
        modal.classList.remove('hidden');
        const locDisplay = document.getElementById('report-location');
        if (locDisplay && window.SafeRoute.Map.getMap()) {
          const center = window.SafeRoute.Map.getMap().getCenter();
          locDisplay.textContent = `${center.lat.toFixed(4)}, ${center.lng.toFixed(4)} (along route)`;
        }
      }
    }
  };
})();
