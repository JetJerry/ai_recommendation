(() => {
  let filters = {start_date: '', end_date: ''};
  const metricMeta = [
    ['llm_calls', 'LLM provider attempts'], ['total_tokens', 'Total tokens'], ['estimated_cost', 'Tentative cost'], ['rag_calls', 'RAG retrievals'],
    ['mcp_calls', 'MCP tool calls'], ['graph_runs', 'LangGraph runs'], ['average_latency', 'Average latency'], ['failures', 'Failures'],
  ];

  const metricValue = (key, metrics) => {
    if (key === 'estimated_cost') return `$${Number(metrics[key] || 0).toFixed(6)}`;
    if (key === 'average_latency') return `${metrics[key] || 0} ms`;
    return metrics[key] ?? 0;
  };

  const metricSmall = (key, metrics, reconciliation) => {
    if (key === 'llm_calls') return `${reconciliation.matched_spans} matched spans · ${reconciliation.pending_attempts + reconciliation.delayed_attempts} awaiting`;
    if (key === 'total_tokens') return `${metrics.input_tokens} in · ${metrics.output_tokens} out`;
    if (key === 'estimated_cost') return 'Free model is $0; unknown prices are not guessed';
    if (key === 'rag_calls') return 'Vector + behavioral ranking';
    if (key === 'mcp_calls') return 'Actual server tool executions';
    if (key === 'graph_runs') return 'Checkpointed workflow executions';
    if (key === 'average_latency') return 'Completed service calls';
    return 'Visible, never silently discarded';
  };

  const renderMetrics = (data) => {
    document.querySelector('[data-observability-metrics]').innerHTML = metricMeta.map(([key, label]) => `
      <div class="metric observability-kpi"><span>${label}</span><strong>${metricValue(key, data.metrics)}</strong><small>${metricSmall(key, data.metrics, data.reconciliation)}</small></div>`).join('');
  };

  const chips = (target, counts, upper = false) => {
    const entries = Object.entries(counts || {});
    target.innerHTML = entries.length ? entries.map(([name, count]) => `<span><strong>${count}</strong>${BR.escapeHtml(upper ? name.toUpperCase() : name)}</span>`).join('') : '<p class="muted">No calls recorded yet.</p>';
  };

  const outcomeDetail = (row) => {
    if (row.failure_scope) return `${row.failure_scope.replaceAll('_', ' ')} · ${row.error_code || 'provider failure'} · ${row.try_next_model ? 'trying next model' : 'failover stopped'}`;
    if (row.attempt) return `attempt ${row.attempt} selected${row.provider_receipt || row.request_id ? ` · Mesh receipt ${row.provider_receipt || row.request_id}` : ''}`;
    return 'completed';
  };

  const renderTimeline = (items) => {
    const body = document.querySelector('[data-observability-timeline]');
    if (!items.length) {
      body.innerHTML = '<tr><td colspan="9">No service invocations match this filter yet. Browse as a learner to create evidence.</td></tr>';
      return;
    }
    body.innerHTML = items.map((row) => `<tr>
      <td>${BR.formatUtc(row.started_at)}</td>
      <td>${BR.escapeHtml(row.user_name)}${row.user_id ? `<small class="table-sub">(${BR.escapeHtml(row.user_id.slice(0, 8))})</small>` : ''}</td>
      <td><strong>${BR.escapeHtml(row.service.toUpperCase())}</strong><small class="table-sub">${BR.escapeHtml(row.operation.replaceAll('_', ' '))}</small></td>
      <td>${BR.escapeHtml(row.model || '—')}</td>
      <td>${row.input_tokens + row.output_tokens}<small class="table-sub">${row.input_tokens} in / ${row.output_tokens} out</small></td>
      <td>${row.estimated_cost === null || row.estimated_cost === undefined ? 'Unpriced' : `$${Number(row.estimated_cost).toFixed(6)}`}</td>
      <td>${row.latency_ms === null || row.latency_ms === undefined ? '—' : `${row.latency_ms} ms`}</td>
      <td>${BR.escapeHtml(outcomeDetail(row))}${row.service === 'llm' ? `<small class="table-sub">LangSmith: ${BR.escapeHtml((row.langsmith_export_status || 'unknown').replaceAll('_', ' '))}</small>` : ''}</td>
      <td><span class="status ${row.status === 'succeeded' ? 'good' : row.status === 'failed' ? 'bad' : 'warn'}">${BR.escapeHtml(row.status)}</span></td>
    </tr>`).join('');
  };

  const renderReconciliation = (reconciliation) => {
    const status = document.querySelector('[data-reconciliation-status]');
    status.textContent = reconciliation.status;
    status.className = `status ${reconciliation.status === 'healthy' ? 'good' : ['pending', 'neutral'].includes(reconciliation.status) ? 'warn' : 'bad'}`;
    document.querySelector('[data-reconciliation-message]').textContent = reconciliation.message || '';
    document.querySelector('[data-reconciliation-attempts]').textContent = reconciliation.provider_attempts;
    document.querySelector('[data-reconciliation-matched]').textContent = reconciliation.matched_spans;
    document.querySelector('[data-reconciliation-pending]').textContent = reconciliation.pending_attempts;
    document.querySelector('[data-reconciliation-delayed]').textContent = reconciliation.delayed_attempts;
  };

  const query = () => {
    const params = new URLSearchParams();
    if (filters.start_date) params.set('start_date', filters.start_date);
    if (filters.end_date) params.set('end_date', filters.end_date);
    return params.toString() ? `?${params}` : '';
  };

  const poll = async () => {
    try {
      const data = await BR.api(`/api/admin/observability${query()}`);
      renderMetrics(data);
      chips(document.querySelector('[data-service-counts]'), data.service_counts, true);
      chips(document.querySelector('[data-model-counts]'), data.model_counts);
      renderReconciliation(data.reconciliation);
      renderTimeline(data.items);
      document.querySelector('[data-observability-updated]').textContent = BR.formatUtc(data.refreshed_at, {hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false});
    } catch { /* Keep last successful telemetry while polling retries. */ }
    finally { setTimeout(poll, 1000); }
  };

  const init = async () => {
    const session = await BR.requireUser(true);
    if (!session) return;
    document.querySelector('#observability-filter').addEventListener('submit', (event) => {
      event.preventDefault();
      filters.start_date = event.currentTarget.elements.start_date.value;
      filters.end_date = event.currentTarget.elements.end_date.value;
    });
    document.querySelector('[data-clear-observability-filter]').addEventListener('click', () => {
      filters = {start_date: '', end_date: ''};
      document.querySelector('#observability-filter').reset();
    });
    poll();
  };

  init();
})();
