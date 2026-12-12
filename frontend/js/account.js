(() => {
  const init = async () => {
    const session = await BR.requireUser();
    if (!session) return;
    const form = document.querySelector('#preferences-form');
    form.elements.personalization_enabled.checked = session.user.personalization_enabled;
    form.elements.digest_enabled.checked = session.user.digest_enabled;

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const error = document.querySelector('[data-preferences-error]');
      const success = document.querySelector('[data-preferences-success]');
      error.hidden = true;
      success.hidden = true;
      try {
        const result = await BR.api('/api/account/preferences', {
          method: 'PUT',
          body: {
            personalization_enabled: form.elements.personalization_enabled.checked,
            digest_enabled: form.elements.digest_enabled.checked,
          },
        });
        const current = BR.session();
        if (current) current.user = result.user;
        success.hidden = false;
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
      }
    });

    document.querySelector('#delete-history-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const deleteForm = event.currentTarget;
      const error = document.querySelector('[data-delete-error]');
      const success = document.querySelector('[data-delete-success]');
      error.hidden = true;
      success.hidden = true;
      try {
        await BR.api('/api/account/personalization-history/delete', {
          method: 'POST',
          body: {confirmation: deleteForm.elements.confirmation.value},
        });
        success.hidden = false;
        deleteForm.reset();
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
      }
    });
  };

  init();
})();
