(() => {
  const showMessage = (kind, message) => {
    const error = document.querySelector('[data-delivery-error]');
    const success = document.querySelector('[data-delivery-success]');
    error.hidden = true;
    success.hidden = true;
    const target = kind === 'error' ? error : success;
    target.textContent = message;
    target.hidden = false;
  };

  const render = (data) => {
    document.querySelector('#digest-time-form').elements.digest_time_gmt.value = data.digest_time_gmt;
    document.querySelector('[data-schedule-remaining]').textContent = `${data.schedule_changes_remaining} of ${data.max_daily_digests} changes remaining today (UTC)`;
    document.querySelector('[data-max-daily-digests]').textContent = data.max_daily_digests;
    const body = document.querySelector('[data-deliveries-body]');
    if (!data.items.length) {
      body.innerHTML = '<tr><td colspan="5" class="muted">No deliveries scheduled yet. Users must explicitly opt in, add a daily digest email, and have an active recommendation.</td></tr>';
      return;
    }
    body.innerHTML = data.items.map((delivery) => {
      const latest = delivery.attempts.at(-1);
      const receipt = delivery.provider_receipt || latest?.error_detail || '—';
      return `<tr>
        <td>${BR.escapeHtml(delivery.digest_email || 'Digest email not configured')}<small>${BR.escapeHtml(delivery.channel)} · ${BR.escapeHtml(delivery.user_name)}</small></td>
        <td>${BR.formatUtc(delivery.scheduled_for)}</td>
        <td><span class="status ${delivery.status === 'sent' ? 'good' : ['failed', 'overdue'].includes(delivery.status) ? 'bad' : 'warn'}">${BR.escapeHtml(delivery.status)}</span></td>
        <td>${delivery.attempts.length}${latest ? `<small>#${latest.attempt_number} ${BR.escapeHtml(latest.status)}</small>` : ''}</td>
        <td><code>${BR.escapeHtml(receipt)}</code>${latest?.next_retry_at ? `<small>retry ${BR.formatUtc(latest.next_retry_at)}</small>` : ''}</td>
      </tr>`;
    }).join('');
  };

  const load = async () => render(await BR.api('/api/admin/deliveries'));

  const init = async () => {
    const session = await BR.requireUser(true);
    if (!session) return;
    try { await load(); } catch (error) { showMessage('error', error.message); }

    document.querySelector('#digest-time-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      try {
        const result = await BR.api('/api/admin/deliveries/schedule-time', {method: 'POST', body: {digest_time_gmt: event.currentTarget.elements.digest_time_gmt.value}});
        showMessage('success', result.unchanged ? 'The active GMT time was unchanged.' : `GMT time saved. ${result.deliveries_created} eligible learner delivery slots created.`);
        await load();
      } catch (error) { showMessage('error', error.message); }
    });

    document.querySelector('[data-run-deliveries]').addEventListener('click', async () => {
      try {
        await BR.api('/api/admin/deliveries/run', {method: 'POST'});
        showMessage('success', 'Digest scheduling and dispatch were queued.');
        setTimeout(() => load().catch(() => null), 1500);
      } catch (error) { showMessage('error', error.message); }
    });
  };

  init();
})();
