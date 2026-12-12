(() => {
  const render = (runs) => {
    const body = document.querySelector('[data-agent-runs-body]');
    if (!runs.length) {
      body.innerHTML = '<tr><td colspan="9">No recommendation runs yet.</td></tr>';
      return;
    }
    body.innerHTML = runs.map((run) => `<tr>
      <td><time datetime="${BR.escapeHtml(run.created_at)}">${BR.formatUtc(run.created_at)}</time></td>
      <td><strong>${BR.escapeHtml(run.user_name)}</strong><small class="table-sub" title="${BR.escapeHtml(run.user_id)}">(${BR.escapeHtml(run.user_id.slice(0, 8))})</small></td>
      <td><strong>${BR.escapeHtml(run.scope)}</strong>${run.context_product_title ? `<small class="table-sub">${BR.escapeHtml(run.context_product_title)}</small>` : run.context_product_id ? `<small class="table-sub">Course ID: ${BR.escapeHtml(run.context_product_id)}</small>` : ''}</td>
      <td>${BR.escapeHtml(run.trigger_reason)}</td>
      <td><span class="status ${run.status === 'succeeded' ? 'good' : run.status === 'failed' ? 'bad' : 'warn'}">${BR.escapeHtml(run.status)}</span></td>
      <td>${BR.escapeHtml(run.current_node || 'queued')}</td>
      <td>${BR.escapeHtml(run.model || '—')}</td>
      <td>${run.tokens}</td>
      <td>${run.error_code ? `<strong>${BR.escapeHtml(run.error_code)}</strong><small class="table-sub">${BR.escapeHtml(run.error_detail || 'No additional provider detail was returned.')}</small>` : '—'}</td>
    </tr>`).join('');
  };

  const poll = async () => {
    try {
      const data = await BR.api('/api/admin/runs');
      render(data.items);
      document.querySelector('[data-runs-refreshed]').textContent = `Updated ${BR.formatUtc(data.refreshed_at, {hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false})} UTC`;
    } catch { /* Keep the last successful table while polling retries. */ }
    finally { setTimeout(poll, 1000); }
  };

  const init = async () => {
    const session = await BR.requireUser(true);
    if (!session) return;
    poll();
  };

  init();
})();
