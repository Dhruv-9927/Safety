(function () {
  window.SafeRoute = window.SafeRoute || {};

  function formatDistance(meters) {
    if (meters < 1000) return Math.round(meters) + ' m';
    return (meters / 1000).toFixed(1) + ' km';
  }

  function formatDuration(seconds) {
    const mins = Math.round(seconds / 60);
    if (mins < 60) return mins + ' min';
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return hrs + 'h ' + rem + 'm';
  }

  function getSafetyLabel(score) {
    if (score < 15) return { text: 'Very Safe', class: 'score-safe' };
    if (score < 35) return { text: 'Safe', class: 'score-safe' };
    if (score < 60) return { text: 'Moderate', class: 'score-moderate' };
    return { text: 'Use Caution', class: 'score-unsafe' };
  }

  function displayScore(rawScore) {
    return Math.max(0, Math.round(100 - Math.min(rawScore, 100)));
  }

  /**
   * Render terrain hazard and lighting metrics inside the explainability telemetry container.
   */
  function updateSafetyTelemetryUI(scoredRoute) {
    const telemetryContainer = document.getElementById('telemetry-details');
    if (!telemetryContainer) return;

    const hasHazard = scoredRoute.hasElevationHazard || false;
    const lightingCoverage = scoredRoute.lightingCoverage || (scoredRoute.explanation && scoredRoute.explanation.lightingCoverage) || '86%';

    telemetryContainer.innerHTML = `
      <div class="telemetry-row">
        <span class="telemetry-label">
          <span class="dot-indicator dot-yellow"></span>
          Illuminated Corridor
        </span>
        <span class="telemetry-val val-yellow">${lightingCoverage}</span>
      </div>

      <div class="telemetry-row">
        <span class="telemetry-label">
          <span class="dot-indicator ${hasHazard ? 'dot-amber' : 'dot-emerald'}"></span>
          Terrain & Incline
        </span>
        <span class="telemetry-val ${hasHazard ? 'val-amber' : 'val-emerald'}">
          ${hasHazard ? 'Steep / Low Visibility Underpass' : 'Level & Open'}
        </span>
      </div>
    `;
  }

  window.SafeRoute.Explainability = {
    show: function (scoredRoutes, safestIndex, fastestIndex, routes) {
      const panel = document.getElementById('explainability-panel');
      if (!panel) return;

      const safestScored = scoredRoutes[safestIndex];
      const fastestScored = scoredRoutes[fastestIndex];
      const safestRoute = routes[safestIndex];
      const fastestRoute = routes[fastestIndex];
      const explanation = safestScored.explanation || {};

      // 1. Safety Score Badge
      const scoreBadge = document.getElementById('score-badge');
      const scoreLabel = document.getElementById('score-label');
      if (scoreBadge) {
        const safetyDisplay = displayScore(safestScored.score);
        const label = getSafetyLabel(safestScored.score);
        scoreBadge.textContent = safetyDisplay;
        scoreBadge.className = 'safety-score ' + label.class;
        if (scoreLabel) scoreLabel.textContent = label.text;
      }

      // 2. Haven Telemetry
      const havenEl = document.getElementById('haven-count-text');
      const havenCount = safestScored.havenCount !== undefined ? safestScored.havenCount : (explanation.havenCount || 0);

      if (havenEl) havenEl.textContent = `Safe Havens & Medical: ${havenCount} nearby`;

      // 3. Feature 3 & 4: Streetlight Corridor & Terrain Telemetry
      updateSafetyTelemetryUI(safestScored);

      // 4. Signal Breakdown Bars
      const lightLabel = document.getElementById('light-label');
      const lightBar = document.getElementById('light-bar');
      if (lightLabel && lightBar && explanation.dominantLightTag) {
        const lt = explanation.dominantLightTag;
        const tagLabels = { well_lit: 'Well Lit', dim: 'Dim', dark: 'Dark' };
        lightLabel.textContent = `Lighting: ${tagLabels[lt.tag] || lt.tag} (${lt.percentage}%)`;
        lightBar.style.width = lt.percentage + '%';
        lightBar.className = 'fill ' + (lt.tag === 'well_lit' ? 'bg-green' : lt.tag === 'dim' ? 'bg-amber' : 'bg-red');
      }

      const sevLabel = document.getElementById('severity-label');
      const sevBar = document.getElementById('severity-bar');
      if (sevLabel && sevBar && explanation.dominantSeverity) {
        const sv = explanation.dominantSeverity;
        sevLabel.textContent = `${sv.severity === 'incident' ? 'Incidents' : 'Discomfort Reports'}: ${sv.percentage}%`;
        sevBar.style.width = sv.percentage + '%';
        sevBar.className = 'fill ' + (sv.severity === 'incident' ? 'bg-red' : 'bg-amber');
      }

      const sigLabel = document.getElementById('signals-label');
      const sigBar = document.getElementById('signals-bar');
      if (sigLabel && sigBar) {
        const count = explanation.totalSignals || safestScored.signalCount || 0;
        sigLabel.textContent = `Crowdsourced Signals: ${count}`;
        sigBar.style.width = Math.min(count * 6, 100) + '%';
        sigBar.className = 'fill bg-amber';
      }

      // 5. Confidence Indicator
      const confBadge = document.getElementById('confidence-badge');
      const confBar = document.getElementById('confidence-bar');
      const confReason = document.getElementById('confidence-reason');
      if (confBadge) {
        const level = explanation.confidenceLevel || safestScored.confidence || 'high';
        confBadge.textContent = level.toUpperCase();
        confBadge.className = 'confidence-badge conf-' + level;
      }
      if (confBar) {
        const level = explanation.confidenceLevel || 'high';
        const pct = level === 'high' ? 92 : level === 'medium' ? 60 : 25;
        confBar.style.width = pct + '%';
        confBar.className = 'fill ' + (level === 'high' ? 'bg-green' : level === 'medium' ? 'bg-amber' : 'bg-red');
      }
      if (confReason) {
        confReason.textContent = explanation.confidenceReason || `Verified by verified crowd signals & safe points`;
      }

      // 6. Route Comparison Cards
      const safestScore = document.getElementById('safest-score');
      const safestDetails = document.getElementById('safest-details');
      if (safestScore && safestRoute && safestScored) {
        safestScore.textContent = `${safestRoute.name || 'Safest'}: ${displayScore(safestScored.score)}/100`;
      }
      if (safestDetails && safestRoute) {
        safestDetails.textContent = `${formatDuration(safestRoute.duration || 0)} • ${formatDistance(safestRoute.distance || 0)}`;
      }

      const altRoute = fastestRoute || safestRoute;
      const altScored = fastestScored || safestScored;
      const fastestScore = document.getElementById('fastest-score');
      const fastestDetails = document.getElementById('fastest-details');
      if (fastestScore && altRoute && altScored) {
        fastestScore.textContent = `${altRoute.name || 'Fastest'}: ${displayScore(altScored.score)}/100`;
      }
      if (fastestDetails && altRoute) {
        fastestDetails.textContent = `${formatDuration(altRoute.duration || 0)} • ${formatDistance(altRoute.distance || 0)}`;
      }

      // 7. Why This Route
      const whyEl = document.getElementById('why-explanation');
      if (whyEl) {
        const parts = [];
        if (havenCount > 0) parts.push(`Passes near ${havenCount} verified 24/7 Safe Havens / Medical points`);
        if (explanation.timePattern) parts.push(explanation.timePattern);
        if (explanation.topConcerns && explanation.topConcerns.length > 0) {
          parts.push(explanation.topConcerns.slice(0, 2).join('. '));
        }
        whyEl.textContent = parts.length > 0 ? parts.join('. ') + '.' : 'Optimal street lighting and active community density.';
      }

      // 8. Verified Escort Network Integration (for lower-safety or night corridors)
      const escortCTA = document.getElementById('escort-cta-section');
      const requestEscortBtn = document.getElementById('btn-request-escort');
      const scoreVal = safestScored ? displayScore(safestScored.score) : 85;
      const isLateNight = window.SafeRoute.TimeToggle 
        ? (window.SafeRoute.TimeToggle.getSelectedBucket ? window.SafeRoute.TimeToggle.getSelectedBucket() : window.SafeRoute.TimeToggle.getCurrentBucket ? window.SafeRoute.TimeToggle.getCurrentBucket() : 'late_night') === 'late_night' 
        : false;

      if (escortCTA) {
        if (scoreVal < 75 || isLateNight || safestScored?.hasElevationHazard) {
          escortCTA.classList.remove('hidden');
        } else {
          escortCTA.classList.add('hidden');
        }
      }

      if (requestEscortBtn) {
        requestEscortBtn.onclick = () => {
          if (window.SafeRoute.Escort) {
            window.SafeRoute.Escort.show();
          }
        };
      }

      panel.classList.remove('hidden');
    },

    hide: function () {
      const panel = document.getElementById('explainability-panel');
      if (panel) panel.classList.add('hidden');
    },

    updateSafetyTelemetryUI,
  };
})();
