(() => {
  const render = (user, digestTime) => {
    document.querySelector('[data-profile-initial]').textContent = (user.display_name || '?').slice(0, 1).toUpperCase();
    document.querySelector('[data-profile-name]').textContent = user.display_name;
    document.querySelector('[data-profile-name-readonly]').textContent = user.display_name;
    document.querySelector('[data-profile-active]').textContent = user.is_active ? 'Active' : 'Inactive';
    document.querySelector('[data-profile-role]').textContent = user.role.slice(0, 1).toUpperCase() + user.role.slice(1);
    document.querySelector('[data-profile-created]').textContent = BR.formatUtc(user.created_at, {day: '2-digit', month: 'short', year: 'numeric'});
    document.querySelector('[data-profile-id]').textContent = user.id.slice(0, 8);
    document.querySelector('[data-profile-personalization]').textContent = user.personalization_enabled ? 'Enabled' : 'Off';
    document.querySelector('[data-profile-digest]').textContent = user.digest_enabled ? 'Opted in' : 'Not subscribed';
    document.querySelector('[data-profile-digest-note]').textContent = user.digest_email ? 'Delivery address ready' : 'Digest address required';
    document.querySelector('[data-profile-digest-time]').textContent = `${digestTime} GMT`;
    const form = document.querySelector('#profile-form');
    form.elements.email_local.value = user.email_local;
    form.elements.digest_email.value = user.digest_email || '';
    document.querySelector('[data-profile-email-domain]').textContent = `@${user.email_domain}`;
  };

  const init = async () => {
    const session = await BR.requireUser();
    if (!session) return;
    try {
      const data = await BR.api('/api/account/profile');
      render(data.user, data.digest_time_gmt);
    } catch (error) {
      document.querySelector('[data-profile-error]').textContent = error.message;
      document.querySelector('[data-profile-error]').hidden = false;
    }

    document.querySelector('#profile-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const error = document.querySelector('[data-profile-error]');
      const success = document.querySelector('[data-profile-success]');
      error.hidden = true;
      success.hidden = true;
      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      try {
        const result = await BR.api('/api/account/profile', {
          method: 'PUT',
          body: {
            email_local: form.elements.email_local.value,
            digest_email: form.elements.digest_email.value,
            current_password: form.elements.current_password.value,
          },
        });
        const current = BR.session();
        if (current) current.user = result.user;
        render(result.user, document.querySelector('[data-profile-digest-time]').textContent.replace(' GMT', ''));
        form.elements.current_password.value = '';
        success.hidden = false;
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
      } finally {
        button.disabled = false;
      }
    });
  };

  init();
})();
