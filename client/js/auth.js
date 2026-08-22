(function () {
  window.SafeRoute = window.SafeRoute || {};
  window.GARUDA = window.GARUDA || window.SafeRoute;

  const STORAGE_KEY = 'garuda_auth_user';
  let currentUser = {
    name: 'Priya Sharma',
    aadhaar: '9876 5432 1098',
    role: 'Student',
    digiLockerId: 'DL-IN-849201',
    isDigiLockerVerified: true,
  };

  let activeCityCoords = [78.3720, 17.4450]; // Default Hyderabad

  function loadUserFromStorage() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) currentUser = JSON.parse(stored);
    } catch (e) { /* use default */ }
  }

  function saveUser(user) {
    currentUser = user;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    } catch (e) { /* ignore */ }
    updateUIForAuth();
  }

  function updateUIForAuth() {
    const userBadgeEl = document.getElementById('header-user-badge');
    if (!userBadgeEl) return;

    userBadgeEl.innerHTML = `
      <div class="verified-user-pill" title="DigiLocker Verified Citizen • ${currentUser.role || 'Citizen'}">
        <span class="dl-icon">🇮🇳</span>
        <span class="user-name">${currentUser.name}</span>
        <span class="check-badge">✓ DigiLocker Verified</span>
      </div>
      <button class="btn-switch-user" id="btn-switch-user" title="Switch Demo Profile">🔄 Switch</button>
    `;

    const switchBtn = document.getElementById('btn-switch-user');
    if (switchBtn) {
      switchBtn.onclick = () => {
        if (currentUser.name === 'Priya Sharma') {
          saveUser({
            name: 'Dr. Sneha Reddy',
            aadhaar: '8765 4321 0987',
            role: 'Doctor (Medical Escort)',
            digiLockerId: 'DL-IN-928174',
            isDigiLockerVerified: true,
          });
        } else if (currentUser.name === 'Dr. Sneha Reddy') {
          saveUser({
            name: 'Ananya Iyer',
            aadhaar: '7654 3210 9876',
            role: 'Tech Professional',
            digiLockerId: 'DL-IN-615243',
            isDigiLockerVerified: true,
          });
        } else {
          saveUser({
            name: 'Priya Sharma',
            aadhaar: '9876 5432 1098',
            role: 'Student',
            digiLockerId: 'DL-IN-849201',
            isDigiLockerVerified: true,
          });
        }
        if (window.SafeRoute.Report) {
          window.SafeRoute.Report.showToast(`Switched profile to ${currentUser.name}`, 'info');
        }
      };
    }
  }

  /**
   * Silky Smooth Transition into the Interactive Map
   */
  function launchNavigationAndDismissLanding() {
    const portal = document.getElementById('garuda-split-portal');

    // 1. Smoothly fade and scale down the glass card
    if (portal) {
      portal.classList.add('portal-dismissed');
    }

    // 2. Cinematic Camera Glide into selected city
    if (window.SafeRoute.Map) {
      window.SafeRoute.Map.stopIntroGlide();
      const map = window.SafeRoute.Map.getMap();
      if (map) {
        map.flyTo({
          center: activeCityCoords,
          zoom: 14.5,
          pitch: 35,
          bearing: -10,
          duration: 2200,
          essential: true,
        });
      }
    }

    // 3. Remove overlay from DOM flow so map interaction is 100% unrestricted
    setTimeout(() => {
      if (portal) {
        portal.style.display = 'none';
      }
      if (window.SafeRoute.Report) {
        window.SafeRoute.Report.showToast(`✨ GARUDA Safety Mesh Active • Welcome ${currentUser.name}`, 'success');
      }
    }, 700);
  }

  /**
   * Reopen the Minimalist Landing Hero
   */
  function reopenLandingHero() {
    const portal = document.getElementById('garuda-split-portal');
    if (portal) {
      portal.style.display = 'flex';
      requestAnimationFrame(() => {
        portal.classList.remove('portal-dismissed');
      });
    }
  }

  function initLinearLanding() {
    loadUserFromStorage();
    updateUIForAuth();

    // Profile Card Selection
    const profileCards = document.querySelectorAll('.linear-profile-card');
    profileCards.forEach((card) => {
      card.addEventListener('click', () => {
        profileCards.forEach((c) => c.classList.remove('active'));
        card.classList.add('active');

        const name = card.dataset.name || 'Priya Sharma';
        const aadhaar = card.dataset.aadhaar || '9876 5432 1098';
        const role = card.dataset.role || 'Student';

        currentUser = {
          name,
          aadhaar,
          role,
          digiLockerId: 'DL-IN-' + Math.floor(100000 + Math.random() * 900000),
          isDigiLockerVerified: true,
        };
        saveUser(currentUser);
      });
    });

    // City Teleport Buttons
    const cityBtns = document.querySelectorAll('.linear-city-btn');
    cityBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        cityBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');

        const lng = parseFloat(btn.dataset.lng);
        const lat = parseFloat(btn.dataset.lat);
        if (!isNaN(lng) && !isNaN(lat)) {
          activeCityCoords = [lng, lat];
          const map = window.SafeRoute.Map ? window.SafeRoute.Map.getMap() : null;
          if (map) {
            map.flyTo({
              center: activeCityCoords,
              zoom: 13.5,
              pitch: 45,
              bearing: -10,
              duration: 1800,
            });
          }
        }
      });
    });

    // Launch Navigation Button
    const btnLaunch = document.getElementById('btn-portal-dive');
    if (btnLaunch) {
      btnLaunch.addEventListener('click', launchNavigationAndDismissLanding);
    }

    // Direct Map Bypass Button
    const btnBypass = document.getElementById('btn-portal-bypass');
    if (btnBypass) {
      btnBypass.addEventListener('click', launchNavigationAndDismissLanding);
    }

    // Replay Portal Button in Header
    const btnReplay = document.getElementById('btn-replay-portal');
    if (btnReplay) {
      btnReplay.addEventListener('click', reopenLandingHero);
    }
  }

  document.addEventListener('DOMContentLoaded', initLinearLanding);

  window.GARUDA.Auth = {
    init: initLinearLanding,
    getUser: () => currentUser,
    setUser: saveUser,
    openPortal: reopenLandingHero,
    closePortal: launchNavigationAndDismissLanding,
  };
  window.SafeRoute.Auth = window.GARUDA.Auth;
})();

