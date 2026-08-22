(function () {
  window.SafeRoute = window.SafeRoute || {};

  let debounceTimer = null;
  let currentHour = new Date().getHours();

  /**
   * Maps hour (0-23) to designated time bucket.
   */
  function getBucketFromHour(hour) {
    if (hour >= 6 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 17) return 'afternoon';
    if (hour >= 17 && hour < 21) return 'evening';
    return 'late_night';
  }

  /**
   * Formats 24h integer to 12h display string.
   */
  function formatHour(hour) {
    const period = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 === 0 ? 12 : hour % 12;
    return `${displayHour}:00 ${period}`;
  }

  function updateUI(hour) {
    const timeDisplay = document.getElementById('current-time-display');
    const bucketName = document.getElementById('time-bucket-name');

    if (timeDisplay) timeDisplay.textContent = formatHour(hour);
    const bucket = getBucketFromHour(hour);

    if (bucketName) {
      bucketName.textContent = bucket.replace('_', ' ');
      bucketName.style.color =
        bucket === 'morning' || bucket === 'afternoon' ? '#F59E0B' : bucket === 'evening' ? '#F97316' : '#22D3EE';
    }

    // Highlight active label
    ['morning', 'afternoon', 'evening', 'night'].forEach((b) => {
      const el = document.getElementById(`label-${b}`);
      if (el) {
        if ((b === 'night' && bucket === 'late_night') || b === bucket) {
          el.className = 'bucket-label active';
        } else {
          el.className = 'bucket-label';
        }
      }
    });
  }

  function initTimeController(onTimeBucketChange) {
    const slider = document.getElementById('time-range-slider');
    const autoBadge = document.getElementById('auto-time-badge');

    if (!slider) return;

    // 1. Detect System / Hardware Time on Startup
    const currentHardwareHour = new Date().getHours();
    slider.value = currentHardwareHour;
    currentHour = currentHardwareHour;

    updateUI(currentHardwareHour);

    // Initial trigger for system startup
    const initialBucket = getBucketFromHour(currentHardwareHour);
    if (typeof onTimeBucketChange === 'function') {
      onTimeBucketChange(initialBucket, currentHardwareHour);
    }

    // 2. Drag & Input Event Listeners (Smooth Dragging)
    slider.addEventListener('input', (e) => {
      const selectedHour = parseInt(e.target.value, 10);
      currentHour = selectedHour;

      // Switch badge from Auto to Manual Override
      if (autoBadge) {
        autoBadge.textContent = 'Manual Override';
        autoBadge.className = 'badge-manual-override';
      }

      updateUI(selectedHour);

      document.dispatchEvent(
        new CustomEvent('time-changed', {
          detail: { hour: selectedHour, timeBucket: getBucketFromHour(selectedHour) },
        })
      );

      // Debounce recalculation so dragging does not spam the Directions / Scoring API
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        const bucket = getBucketFromHour(selectedHour);
        if (typeof onTimeBucketChange === 'function') {
          onTimeBucketChange(bucket, selectedHour);
        }
      }, 150);
    });

    // Discrete label clicks
    ['morning', 'afternoon', 'evening', 'night'].forEach((b) => {
      const el = document.getElementById(`label-${b}`);
      if (el) {
        el.style.cursor = 'pointer';
        el.addEventListener('click', () => {
          let targetHour = 21;
          if (b === 'morning') targetHour = 8;
          else if (b === 'afternoon') targetHour = 13;
          else if (b === 'evening') targetHour = 18;
          else if (b === 'night') targetHour = 22;

          slider.value = targetHour;
          slider.dispatchEvent(new Event('input'));
        });
      }
    });
  }

  window.SafeRoute.TimeToggle = {
    init: function (onTimeBucketChange) {
      initTimeController(onTimeBucketChange);
    },
    initTimeController,
    getBucketFromHour,
    formatHour,
    getSelectedHour: function () {
      return currentHour;
    },
    getSelectedBucket: function () {
      return getBucketFromHour(currentHour);
    },
    getCurrentBucket: function () {
      return getBucketFromHour(currentHour);
    },
    setHour: function (hour) {
      const slider = document.getElementById('time-range-slider');
      if (slider) {
        slider.value = hour;
        slider.dispatchEvent(new Event('input'));
      }
    },
  };
})();
