(() => {
  const apiBaseUrl = String(window.BR_CONFIG?.apiBaseUrl || '').replace(/\/$/, '');
  let currentSession = null;

  const errorMessage = (data, fallback) => {
    if (!data) return fallback;
    if (typeof data.detail === 'string') return data.detail;
    if (Array.isArray(data.detail) && data.detail[0]?.msg) return data.detail[0].msg;
    return fallback;
  };

  const request = async (path, options = {}) => {
    const headers = {'Accept': 'application/json', ...(options.headers || {})};
    const fetchOptions = {
      method: options.method || 'GET',
      credentials: 'include',
      cache: options.cache || 'no-store',
      headers,
    };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      fetchOptions.body = JSON.stringify(options.body);
    }
    if (options.formData) fetchOptions.body = options.formData;
    if (!['GET', 'HEAD', 'OPTIONS'].includes(fetchOptions.method.toUpperCase()) && currentSession?.csrf_token) {
      headers['X-CSRF-Token'] = currentSession.csrf_token;
    }
    const response = await fetch(`${apiBaseUrl}${path}`, fetchOptions);
    let data = null;
    try { data = await response.json(); } catch { data = null; }
    if (!response.ok) {
      const error = new Error(errorMessage(data, `Request failed with status ${response.status}`));
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  };

  const refreshSession = async () => {
    try {
      const data = await request('/api/auth/me');
      currentSession = data.authenticated ? data : null;
    } catch {
      currentSession = null;
    }
    return currentSession;
  };

  const setSession = (data) => {
    currentSession = data?.authenticated ? data : null;
    renderLayout();
    return currentSession;
  };

  const productUrl = (slug) => `/product.html?slug=${encodeURIComponent(slug)}`;

  const headerLink = (href, label, className = '') => `<a class="${className}" href="${href}">${label}</a>`;

  const renderHeader = () => {
    const mount = document.querySelector('[data-app-header]');
    if (!mount) return;
    const user = currentSession?.user;
    const adminNav = user?.role === 'admin'
      ? `${headerLink('/admin/index.html', 'Overview')}${headerLink('/admin/activity.html', 'Activity')}${headerLink('/admin/products.html', 'Catalog')}${headerLink('/admin/runs.html', 'Agent runs')}${headerLink('/admin/observability.html', 'Observability')}${headerLink('/admin/deliveries.html', 'Delivery')}${headerLink('/admin/model-lab.html', 'Model lab')}`
      : '';
    const userActions = user
      ? `${user.role === 'user' ? `<a class="cart-link" href="/cart.html">My cart <span data-cart-count>0</span></a>` : ''}
        ${headerLink('/profile.html', 'Profile', 'text-link')}
        ${headerLink('/account.html', 'Preferences', 'text-link')}
        <span class="user-avatar" title="${escapeHtml(user.display_name)}">${escapeHtml((user.display_name || '?').slice(0, 1).toUpperCase())}</span>
        <button class="button button-quiet button-small" type="button" data-logout>Sign out</button>`
      : `${headerLink('/login.html', 'Sign in', 'text-link')}${headerLink('/register.html', 'Get started', 'button button-small')}`;
    mount.innerHTML = `
      <header class="site-header">
        <a class="brand" href="/index.html" aria-label="Behavioural Recommendation home">
          <span class="brand-symbol">B</span>
          <span class="brand-copy"><strong>Behavioural Recommendation</strong><small><span class="live-pulse"></span>Live Engine</small></span>
        </a>
        <nav class="main-nav" aria-label="Primary navigation">
          ${headerLink('/index.html', user?.role === 'admin' ? 'User view' : 'Explore courses')}
          ${adminNav}
        </nav>
        <div class="header-actions">${userActions}</div>
      </header>`;
    mount.querySelector('[data-logout]')?.addEventListener('click', logout);
  };

  const renderFooter = () => {
    const mount = document.querySelector('[data-app-footer]');
    if (!mount) return;
    mount.innerHTML = `
      <footer class="site-footer">
        <div class="shell footer-inner">
          <div><strong>Behavioural Recommendation</strong><p>Personalized learning recommendations designed around your interests and goals.</p></div>
          <div class="footer-proof"><span>Powered by Mesh API</span><span>Privacy controls</span><span>Curated courses</span></div>
        </div>
      </footer>`;
  };

  function renderLayout() {
    renderHeader();
    renderFooter();
    document.body.dataset.userId = currentSession?.user?.id || '';
  }

  const logout = async () => {
    try { await request('/api/auth/logout', {method: 'POST'}); } catch { /* Already signed out or offline. */ }
    currentSession = null;
    location.href = '/index.html';
  };

  const requireUser = async (admin = false) => {
    await ready;
    if (!currentSession?.user) {
      location.href = `/login.html?next=${encodeURIComponent(location.pathname + location.search)}`;
      return null;
    }
    if (admin && currentSession.user.role !== 'admin') {
      location.href = '/index.html';
      return null;
    }
    return currentSession;
  };

  const escapeHtml = (value) => String(value ?? '').replace(/[&<>'"]/g, (char) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'}[char]));

  const money = (value, currency = 'USD') => new Intl.NumberFormat('en-US', {style: 'currency', currency, maximumFractionDigits: 0}).format(Number(value || 0));

  const formatUtc = (value, options = {dateStyle: 'medium', timeStyle: 'short'}) => {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return `${new Intl.DateTimeFormat('en-IN', {timeZone: 'UTC', ...options}).format(date)} UTC`;
  };

  const setCartCount = (count) => {
    document.querySelectorAll('[data-cart-count]').forEach((node) => { node.textContent = String(Math.max(0, count)); });
  };

  const currentCartCount = () => Number(document.querySelector('[data-cart-count]')?.textContent || 0);

  const refreshCartCount = async () => {
    await ready;
    if (!currentSession?.user || currentSession.user.role !== 'user') return 0;
    try {
      const cart = await request('/api/cart');
      setCartCount(cart.count || 0);
      return cart.count || 0;
    } catch {
      return 0;
    }
  };

  const ready = refreshSession();
  ready.then(() => {
    renderLayout();
    refreshCartCount();
  });

  window.BR = {
    api: request,
    ready,
    session: () => currentSession,
    setSession,
    refreshSession,
    requireUser,
    logout,
    productUrl,
    escapeHtml,
    money,
    formatUtc,
    refreshCartCount,
    setCartCount,
    currentCartCount,
    csrfToken: () => currentSession?.csrf_token || '',
    renderLayout,
  };
})();
