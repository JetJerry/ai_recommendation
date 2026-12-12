(() => {
  const descriptions = {
    users: 'Registered learner and admin accounts.',
    events: 'Durable authenticated behavior events.',
    signals: 'Interpreted interest signals available to recommendations.',
    runs: 'Recommendation workflow executions.',
    failed_runs: 'Workflow executions needing operational attention.',
    pending_sync: 'Catalog changes waiting for vector synchronization.',
    recommendation_ctr: 'Clicks divided by personalized recommendation impressions.',
    purchases: 'Completed purchase or enrollment evidence.',
    delivery_failures: 'Digest deliveries that failed or became overdue.',
  };

  const eventLabel = (event) => {
    if (event.product_title) return event.product_title;
    if (event.search_query) return `Search: ${event.search_query}`;
    if (event.category) return `Category: ${event.category}`;
    return event.page_path || 'Behavior evidence';
  };

  const init = async () => {
    const session = await BR.requireUser(true);
    if (!session) return;
    try {
      const data = await BR.api('/api/admin/dashboard');
      document.querySelector('[data-admin-metrics]').innerHTML = Object.entries(data.metrics).map(([key, value]) => `
        <div class="metric overview-kpi"><span>${BR.escapeHtml(key.replaceAll('_', ' '))}</span><strong>${BR.escapeHtml(value)}</strong><small>${BR.escapeHtml(descriptions[key] || 'Operational evidence.')}</small></div>`).join('');
      document.querySelector('[data-recent-events]').innerHTML = data.recent_events.length ? data.recent_events.map((event) => `
        <article class="stream-row"><time>${BR.formatUtc(event.received_at, {hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false})}</time><strong>${BR.escapeHtml(event.user_name)}</strong><small>${BR.escapeHtml(event.event_type.replaceAll('_', ' '))}</small><span>${BR.escapeHtml(eventLabel(event))}</span></article>`).join('') : '<p class="muted">No activity yet.</p>';
      document.querySelector('[data-recent-runs]').innerHTML = data.recent_runs.length ? data.recent_runs.map((run) => `
        <div><span class="status ${run.status === 'succeeded' ? 'good' : run.status === 'failed' ? 'bad' : 'warn'}">${BR.escapeHtml(run.status)}</span><strong>${BR.escapeHtml(run.current_node || 'queued')}</strong><small>${BR.escapeHtml(run.trigger_reason)} · ${BR.escapeHtml(run.user_name)}</small></div>`).join('') : '<p class="muted">No runs yet.</p>';
    } catch (error) {
      document.querySelector('[data-admin-metrics]').innerHTML = `<div class="empty">Dashboard could not be loaded. ${BR.escapeHtml(error.message)}</div>`;
    }
  };

  init();
})();
