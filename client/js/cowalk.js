(function () {
  window.SafeRoute = window.SafeRoute || {};

  let activePairedWalker = null;
  let meetingMarker = null;

  function getSessionId() {
    let sid = localStorage.getItem('saferoute_session_id');
    if (!sid) {
      sid = 'session_' + Math.random().toString(36).substring(2, 10) + '_' + Date.now();
      localStorage.setItem('saferoute_session_id', sid);
    }
    return sid;
  }

  async function findMatches() {
    const orig = window.SafeRoute.Map ? window.SafeRoute.Map.getOrigin() : null;
    const dest = window.SafeRoute.Map ? window.SafeRoute.Map.getDestination() : null;

    const modal = document.getElementById('cowalk-modal');
    const container = document.getElementById('cowalk-matches-container');
    const loadingEl = document.getElementById('cowalk-loading');
    const emptyEl = document.getElementById('cowalk-empty');

    if (!orig || !dest) {
      if (window.SafeRoute.Report) {
        window.SafeRoute.Report.showToast('Please select Start & Destination on the map first 📍', 'warning');
      }
      return;
    }

    if (modal) modal.classList.remove('hidden');
    if (loadingEl) loadingEl.classList.remove('hidden');
    if (container) container.innerHTML = '';
    if (emptyEl) emptyEl.classList.add('hidden');

    try {
      const url = `/api/cowalk/matches?origin_lat=${orig.lat}&origin_lng=${orig.lng}&dest_lat=${dest.lat}&dest_lng=${dest.lng}`;
      const res = await fetch(url);
      const data = await res.json();

      if (loadingEl) loadingEl.classList.add('hidden');

      if (!data.matches || data.matches.length === 0) {
        if (emptyEl) emptyEl.classList.remove('hidden');
        return;
      }

      container.innerHTML = '';
      data.matches.forEach((walker) => {
        const card = document.createElement('div');
        card.className = 'cowalk-card';
        card.innerHTML = `
          <div class="cowalk-header">
            <div class="cowalk-avatar">${walker.avatar}</div>
            <div class="cowalk-info">
              <div class="cowalk-name-row">
                <span class="cowalk-name">${walker.name}</span>
                <span class="cowalk-badge">${walker.verifiedBadge}</span>
              </div>
              <div class="cowalk-stats">
                ⭐ ${walker.rating} • ${walker.walksCount} verified walks • 🕒 ${walker.departureTime}
              </div>
            </div>
            <div class="cowalk-overlap-badge">
              ${walker.overlapPercentage}% overlap
            </div>
          </div>

          <div class="cowalk-corridor">
            <div class="corridor-row">
              <span class="c-dot start"></span>
              <span class="c-text">Start: ${walker.originName} (~${walker.originDistanceMeters}m away)</span>
            </div>
            <div class="corridor-row">
              <span class="c-dot end"></span>
              <span class="c-text">Heading to: ${walker.destName}</span>
            </div>
          </div>

          <div class="meeting-haven-box">
            <span class="m-icon">🛡️</span>
            <div class="m-details">
              <strong>Public Safe Rendezvous Point:</strong>
              <div class="m-name">${walker.suggestedMeetingHaven.name}</div>
            </div>
          </div>

          <button class="btn-primary cowalk-pair-btn" data-id="${walker.id}">
            👭 Pair & Meet at Safe Haven
          </button>
        `;

        const pairBtn = card.querySelector('.cowalk-pair-btn');
        pairBtn.addEventListener('click', () => {
          pairWithWalker(walker);
        });

        container.appendChild(card);
      });
    } catch (err) {
      console.error('Co-walker match error:', err);
      if (loadingEl) loadingEl.classList.add('hidden');
      if (emptyEl) emptyEl.classList.remove('hidden');
    }
  }

  async function pairWithWalker(walker) {
    try {
      const res = await fetch('/api/cowalk/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          walker_id: walker.id,
          meeting_haven_id: walker.suggestedMeetingHaven?.id,
        }),
      });
      const result = await res.json();

      activePairedWalker = walker;

      // Close modal
      const modal = document.getElementById('cowalk-modal');
      if (modal) modal.classList.add('hidden');

      // Add meeting pin on map
      const map = window.SafeRoute.Map ? window.SafeRoute.Map.getMap() : null;
      if (map && walker.suggestedMeetingHaven) {
        if (meetingMarker) meetingMarker.remove();

        const el = document.createElement('div');
        el.className = 'meeting-point-pin pulse-glow';
        el.innerHTML = '🤝';
        el.title = `Meeting Point: ${walker.suggestedMeetingHaven.name}`;

        meetingMarker = new mapboxgl.Marker({ element: el, anchor: 'bottom' })
          .setLngLat([walker.suggestedMeetingHaven.lng, walker.suggestedMeetingHaven.lat])
          .setPopup(
            new mapboxgl.Popup({ offset: 25 }).setHTML(`
              <div style="color: #111; font-size: 0.82rem; padding: 4px;">
                <strong>👭 Safe Haven Rendezvous</strong><br>
                Meet ${walker.name} at <strong>${walker.suggestedMeetingHaven.name}</strong>
              </div>
            `)
          )
          .addTo(map);

        meetingMarker.togglePopup();
      }

      // Show Active Co-Walking HUD Banner
      const hud = document.getElementById('cowalk-active-hud');
      const partnerName = document.getElementById('cowalk-partner-name');
      const meetingText = document.getElementById('cowalk-meeting-text');

      if (hud) hud.classList.remove('hidden');
      if (partnerName) partnerName.textContent = `${walker.name} (${walker.verifiedBadge})`;
      if (meetingText) meetingText.textContent = `Meet at: ${walker.suggestedMeetingHaven.name}`;

      if (window.SafeRoute.Report) {
        window.SafeRoute.Report.showToast(`🎉 Paired with ${walker.name}! Head to ${walker.suggestedMeetingHaven.name}`, 'success');
      }
    } catch (e) {
      console.error('Pairing error:', e);
      if (window.SafeRoute.Report) {
        window.SafeRoute.Report.showToast('Could not finalize pairing. Please try again.', 'error');
      }
    }
  }

  function unpair() {
    activePairedWalker = null;
    if (meetingMarker) {
      meetingMarker.remove();
      meetingMarker = null;
    }
    const hud = document.getElementById('cowalk-active-hud');
    if (hud) hud.classList.add('hidden');
    if (window.SafeRoute.Report) {
      window.SafeRoute.Report.showToast('Co-walking session ended.', 'info');
    }
  }

  window.SafeRoute.CoWalk = {
    init: function () {
      const openBtn = document.getElementById('btn-find-cowalker');
      if (openBtn) {
        openBtn.addEventListener('click', () => {
          findMatches();
        });
      }

      const openBtn2 = document.getElementById('btn-find-cowalker-escort');
      if (openBtn2) {
        openBtn2.addEventListener('click', () => {
          findMatches();
        });
      }

      const closeBtn = document.getElementById('cowalk-modal-close');
      if (closeBtn) {
        closeBtn.addEventListener('click', () => {
          const modal = document.getElementById('cowalk-modal');
          if (modal) modal.classList.add('hidden');
        });
      }

      const unpairBtn = document.getElementById('btn-cowalk-unpair');
      if (unpairBtn) {
        unpairBtn.addEventListener('click', unpair);
      }
    },

    findMatches,
    unpair,
    getActivePartner: function () {
      return activePairedWalker;
    },
  };
})();

