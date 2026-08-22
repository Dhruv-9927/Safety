(function () {
  window.SafeRoute = window.SafeRoute || {};

  const BASE_DARK_STYLE = 'mapbox://styles/mapbox/dark-v11';
  let currentActiveStyle = BASE_DARK_STYLE;

  /**
   * Applies the unified dark eye-comfort theme with subtle day/night tone differentiation.
   */
  function applyTimeTheme(map, timeBucket, onComplete) {
    if (!map) return;

    // Maintain consistent dark glassmorphism body state
    document.body.classList.remove('theme-day');

    // 1. If map style matches base dark style, dynamically update paint properties instantly
    if (window.SafeRoute.Map && typeof window.SafeRoute.Map.applyTerrainColors === 'function') {
      window.SafeRoute.Map.applyTerrainColors(timeBucket);
    }

    if (typeof onComplete === 'function') {
      onComplete();
    }
  }

  window.SafeRoute.ThemeHandler = {
    applyTimeTheme,
    getCurrentStyle: function () {
      return currentActiveStyle;
    },
  };
})();
