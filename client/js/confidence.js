(function() {
  window.SafeRoute = window.SafeRoute || {};

  window.SafeRoute.Confidence = {
    /**
     * Get confidence level info from signal count.
     */
    getLevel: function(signalCount) {
      if (signalCount > 15) {
        return { level: 'high', color: '#00E676', percentage: 90, label: 'High Confidence' };
      } else if (signalCount >= 5) {
        return { level: 'medium', color: '#FFD740', percentage: 55, label: 'Moderate Confidence' };
      } else {
        return { level: 'low', color: '#FF5252', percentage: 20, label: 'Low Confidence' };
      }
    },

    /**
     * Render a confidence badge into a container element.
     */
    renderBadge: function(container, signalCount) {
      if (!container) return;
      const info = this.getLevel(signalCount);
      
      const badge = container.querySelector('.confidence-badge') || document.getElementById('confidence-badge');
      if (badge) {
        badge.textContent = info.label;
        badge.className = 'confidence-badge conf-' + info.level;
      }

      const bar = container.querySelector('.progress-bar .fill') || document.getElementById('confidence-bar');
      if (bar) {
        bar.style.width = info.percentage + '%';
        bar.style.backgroundColor = info.color;
      }
    },

    /**
     * Show a low-confidence warning.
     */
    renderWarning: function(container, signalCount) {
      if (!container || signalCount >= 5) return;
      
      const existing = container.querySelector('.confidence-warning');
      if (existing) existing.remove();

      const warning = document.createElement('div');
      warning.className = 'confidence-warning';
      warning.style.cssText = 'color: #FF5252; font-size: 0.8rem; margin-top: 6px; padding: 6px 10px; background: rgba(255,82,82,0.1); border-radius: 8px; border: 1px solid rgba(255,82,82,0.2);';
      warning.textContent = '⚠️ Limited safety data available for this area. Scores may be less reliable.';
      container.appendChild(warning);
    }
  };
})();
