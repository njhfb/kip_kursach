function showToast(message, isError = false) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.style.background = isError ? '#b3261e' : '#2d2a26';
  el.classList.add('visible');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('visible'), 3000);
}

function afterAuth(user) {
  setSession(user);
  const target = user.role === 'viewer' ? '/gallery.html' : '/';
  window.location.replace(target);
}

document.addEventListener('DOMContentLoaded', async () => {
  const session = getSession();
  if (session?.id) {
    try {
      setCurrentUserId(session.id);
      afterAuth(await Api.me());
    } catch {
      clearSession();
    }
    if (getSession()) return;
  }

  document.querySelectorAll('.auth-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const name = tab.dataset.tab;
      document.querySelectorAll('.auth-tab').forEach((t) => {
        t.classList.toggle('auth-tab--active', t.dataset.tab === name);
      });
      document.querySelectorAll('.auth-panel').forEach((panel) => {
        panel.hidden = panel.dataset.panel !== name;
      });
    });
  });

  document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const user = await Api.login({
        email: document.getElementById('loginEmail').value,
        password: document.getElementById('loginPassword').value,
      });
      afterAuth(user);
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('registerForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const user = await Api.register({
        name: document.getElementById('regName').value,
        email: document.getElementById('regEmail').value,
        password: document.getElementById('regPassword').value,
      });
      showToast('Регистрация успешна');
      afterAuth(user);
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('guestBtn')?.addEventListener('click', async () => {
    try {
      const user = await Api.guest();
      afterAuth(user);
    } catch (err) {
      showToast(err.message, true);
    }
  });
});
