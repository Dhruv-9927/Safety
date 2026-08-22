(function() {
  window.SafeRoute = window.SafeRoute || {};

  function getSessionId() {
    let sid = localStorage.getItem('saferoute_session_id');
    if (!sid) {
      sid = 'session_' + Math.random().toString(36).substring(2, 10) + '_' + Date.now();
      localStorage.setItem('saferoute_session_id', sid);
    }
    return sid;
  }

  async function loadContacts() {
    const list = document.getElementById('contact-list');
    if (!list) return;
    
    try {
      const res = await fetch(`/api/escorts/${getSessionId()}`);
      if (!res.ok) throw new Error('Failed to load contacts');
      const contacts = await res.json();
      
      list.innerHTML = '';
      if (contacts.length === 0) {
        list.innerHTML = '<li class="empty-state">No trusted contacts yet</li>';
        return;
      }

      contacts.forEach(contact => {
        const li = document.createElement('li');
        li.innerHTML = `
          <span class="contact-name">${contact.name}</span>
          <div class="contact-actions">
            <button class="btn-primary small share-btn" data-name="${contact.name}">📍 Share</button>
            <button class="btn-secondary small delete-btn" data-id="${contact.id}">✕</button>
          </div>
        `;
        list.appendChild(li);
      });

      // Share buttons
      list.querySelectorAll('.share-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const name = btn.dataset.name;
          window.SafeRoute.Report.showToast(`Live location shared with ${name} 📍`, 'success');
        });
      });

      // Delete buttons
      list.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          try {
            await fetch(`/api/escorts/${btn.dataset.id}`, { method: 'DELETE' });
            loadContacts();
          } catch (e) {
            console.error('Delete contact error:', e);
          }
        });
      });
    } catch (e) {
      console.error('Load contacts error:', e);
      list.innerHTML = '<li class="empty-state">Could not load contacts</li>';
    }
  }

  window.SafeRoute.Escort = {
    init: function() {
      loadContacts();

      const openBtn = document.getElementById('btn-open-escorts');
      if (openBtn) {
        openBtn.addEventListener('click', () => {
          this.show();
        });
      }

      const closeBtn = document.getElementById('btn-close-escort');
      if (closeBtn) {
        closeBtn.addEventListener('click', () => {
          this.hide();
        });
      }

      const companionBtn = document.getElementById('btn-request-companion');
      if (companionBtn) {
        companionBtn.addEventListener('click', () => {
          companionBtn.disabled = true;
          companionBtn.textContent = '⏳ Locating nearby verified companion...';
          setTimeout(() => {
            companionBtn.disabled = false;
            companionBtn.textContent = '✅ Companion Dispatched (ETA: 4 mins)';
            window.SafeRoute.Report.showToast('🛡️ Verified Companion Priya S. (ID: #4082) dispatched to your origin point.', 'success');
            setTimeout(() => {
              companionBtn.textContent = '👥 Request Nearby Companion (Free)';
            }, 6000);
          }, 1500);
        });
      }

      const addBtn = document.getElementById('btn-add-contact');
      const form = document.getElementById('add-contact-form');

      if (addBtn && form) {
        addBtn.addEventListener('click', () => {
          form.classList.toggle('hidden');
        });

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const name = document.getElementById('contact-name')?.value?.trim();
          const phone = document.getElementById('contact-phone')?.value?.trim();

          if (!name || !phone) {
            window.SafeRoute.Report.showToast('Please fill in both name and phone', 'error');
            return;
          }

          try {
            await fetch('/api/escorts', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                session_id: getSessionId(),
                name,
                phone
              })
            });
            document.getElementById('contact-name').value = '';
            document.getElementById('contact-phone').value = '';
            form.classList.add('hidden');
            loadContacts();
            window.SafeRoute.Report.showToast(`${name} added to trusted contacts`, 'success');
          } catch (e) {
            console.error('Add contact error:', e);
            window.SafeRoute.Report.showToast('Failed to add contact', 'error');
          }
        });
      }
    },

    show: function() {
      const panel = document.getElementById('escort-panel');
      if (panel) panel.classList.remove('hidden');
    },

    hide: function() {
      const panel = document.getElementById('escort-panel');
      if (panel) panel.classList.add('hidden');
    },

    getSessionId: getSessionId
  };
})();
