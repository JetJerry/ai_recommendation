(() => {
  const safeNext = () => {
    const next = new URLSearchParams(location.search).get('next') || '';
    return next.startsWith('/') && !next.startsWith('//') ? next : '';
  };

  const destinationFor = (session) => {
    const next = safeNext();
    if (next) return next;
    return session?.user?.role === 'admin' ? '/admin/index.html' : '/index.html';
  };

  const showError = (form, message) => {
    const node = form.querySelector('[data-form-error]');
    if (!node) return;
    node.textContent = message;
    node.hidden = !message;
  };

  const wireLogin = () => {
    const form = document.querySelector('#login-form');
    if (!form) return;
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      showError(form, '');
      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      button.textContent = 'Signing in…';
      try {
        const data = Object.fromEntries(new FormData(form).entries());
        const session = await BR.api('/api/auth/login', {method: 'POST', body: data});
        BR.setSession(session);
        location.href = destinationFor(session);
      } catch (error) {
        showError(form, error.message || 'Sign in failed.');
      } finally {
        button.disabled = false;
        button.textContent = 'Sign in';
      }
    });
  };

  const wireRegister = async () => {
    const form = document.querySelector('#register-form');
    if (!form) return;
    try {
      const config = await BR.api('/api/public/config');
      const domain = form.querySelector('[data-email-domain]');
      if (domain) domain.textContent = `@${config.registration_email_domain}`;
    } catch { /* The backend still validates the fixed domain. */ }
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      showError(form, '');
      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      button.textContent = 'Creating account…';
      try {
        const data = Object.fromEntries(new FormData(form).entries());
        const session = await BR.api('/api/auth/register', {method: 'POST', body: data});
        BR.setSession(session);
        location.href = '/index.html';
      } catch (error) {
        showError(form, error.message || 'Registration failed.');
      } finally {
        button.disabled = false;
        button.textContent = 'Create account';
      }
    });
  };

  BR.ready.then(() => {
    const session = BR.session();
    if (session?.user && (document.querySelector('#login-form') || document.querySelector('#register-form'))) {
      location.href = destinationFor(session);
      return;
    }
    wireLogin();
    wireRegister();
  });
})();
