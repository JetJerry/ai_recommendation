(() => {
  const stream = document.querySelector('#activity-stream');
  let after = 0;

  const eventDetail = (event) => {
    if (event.detail) return event.detail;
    if (event.product_title) return event.product_title;
    if (event.search_query) return `Search: ${event.search_query}`;
    if (event.category) return `Category interest: ${event.category}`;
    if (event.duration_ms) return `${Math.round(event.duration_ms / 1000)} seconds of active attention`;
    return event.page_path || 'Behavior evidence accepted';
  };

  const eventRow = (event) => {
    const time = event.time || event.received_at;
    const label = event.event_label || event.event_type.replaceAll('_', ' ');
    return `<article class="stream-row new"><time>${BR.formatUtc(time, {hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false})}</time><div><strong>${BR.escapeHtml(label)}</strong><small>${BR.escapeHtml(event.user_name)} (${BR.escapeHtml(event.user_id.slice(0, 8))})</small></div><span>${BR.escapeHtml(eventDetail(event))}</span></article>`;
  };

  const appendEvents = (events) => {
    if (!events.length) return;
    stream.querySelector('.muted')?.remove();
    stream.insertAdjacentHTML('beforeend', events.map(eventRow).join(''));
    while (stream.children.length > 100) stream.firstElementChild?.remove();
    stream.scrollTop = stream.scrollHeight;
  };

  const renderSignals = (signals) => {
    const target = document.querySelector('[data-signals-list]');
    if (!signals.length) return;
    target.innerHTML = signals.map((signal) => `
      <article class="signal-card"><div><span class="status ${signal.strength < 0 ? 'bad' : 'good'}">${BR.escapeHtml(signal.signal_type.replaceAll('_', ' '))}</span><strong>${BR.escapeHtml(signal.topic.replaceAll('_', ' '))}</strong></div><small>${BR.escapeHtml(signal.user_name)} (${BR.escapeHtml(signal.user_id.slice(0, 8))}) · strength ${Number(signal.strength).toFixed(2)} · confidence ${Number(signal.confidence).toFixed(2)}</small><p>${BR.escapeHtml(signal.reason)}</p></article>`).join('');
  };

  const renderProfiles = (profiles) => {
    const target = document.querySelector('[data-profiles-list]');
    if (!profiles.length) return;
    target.innerHTML = profiles.map((profile) => `
      <article class="profile-card"><span>${BR.escapeHtml(profile.user_name)} <code>(${BR.escapeHtml(profile.user_id.slice(0, 8))})</code></span><h3>${BR.escapeHtml((profile.primary_intent || 'insufficient evidence').replaceAll('_', ' '))}</h3><p>${BR.escapeHtml(profile.journey_stage.replaceAll('_', ' '))} · ${Math.round(profile.confidence * 100)}% confidence</p><small>Profile v${profile.profile_version} · agent trigger score ${Number(profile.trigger_score).toFixed(1)}</small><p class="profile-summary">The system currently interprets this learner's strongest direction as ${BR.escapeHtml((profile.primary_intent || 'not yet known').replaceAll('_', ' '))} based only on their own accumulated signals.</p></article>`).join('');
  };

  const poll = async () => {
    try {
      const data = await BR.api(`/api/admin/activity?after_id=${after}`);
      appendEvents(data.items);
      after = data.next_after_id;
    } catch { /* The next sub-second poll retries automatically. */ }
    finally { setTimeout(poll, 600); }
  };

  const init = async () => {
    const session = await BR.requireUser(true);
    if (!session) return;
    try {
      const data = await BR.api('/api/admin/activity/snapshot');
      appendEvents([...data.events].reverse());
      renderSignals(data.signals);
      renderProfiles(data.profiles);
      after = data.latest_event_id;
    } catch { /* Live polling still starts and shows newer activity. */ }
    poll();
  };

  init();
})();
