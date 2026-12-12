(() => {
  const results = () => document.querySelector('#model-results');
  const message = (text, className = 'muted') => {
    results().innerHTML = `<p class="${className}">${BR.escapeHtml(text)}</p>`;
  };

  const renderResult = (result, index) => {
    if (result.status === 'failed') {
      return `<article class="model-result model-failed"><span class="eyebrow">Candidate ${String.fromCharCode(65 + index)} · failed</span><h2>${BR.escapeHtml(result.model)}</h2><p class="error">${BR.escapeHtml(result.error)}</p></article>`;
    }
    const output = result.output || {};
    return `<article class="model-result"><span class="eyebrow">Candidate ${String.fromCharCode(65 + index)} · succeeded</span><h2>${BR.escapeHtml(result.model)}</h2><h3>${BR.escapeHtml(output.headline || 'Recommendation output')}</h3><p>${BR.escapeHtml(output.narrative || '')}</p><ul>${(output.item_copy || []).map((item) => `<li><code>${BR.escapeHtml(item.product_id.slice(0, 8))}</code> ${BR.escapeHtml(item.reason)}</li>`).join('')}</ul><small>${result.input_tokens + result.output_tokens} tokens · ${result.input_tokens} in / ${result.output_tokens} out</small></article>`;
  };

  const init = async () => {
    const session = await BR.requireUser(true);
    if (!session) return;
    const form = document.querySelector('#model-compare-form');
    try {
      const data = await BR.api('/api/admin/model-lab/options');
      const status = document.querySelector('[data-mesh-status]');
      status.textContent = data.mesh_enabled ? 'Mesh ready' : 'MESH_API_KEY required';
      status.className = `status ${data.mesh_enabled ? 'good' : 'bad'}`;
      form.querySelector('button[type="submit"]').disabled = !data.mesh_enabled;
      form.elements.user_id.innerHTML = data.users.length
        ? data.users.map((user) => `<option value="${BR.escapeHtml(user.id)}">${BR.escapeHtml(user.display_name)} · ${BR.escapeHtml(user.email)}</option>`).join('')
        : '<option value="">No learner profiles available</option>';
      document.querySelector('[data-model-options]').innerHTML = data.model_options.map((option) => `
        <label class="model-choice"><input type="checkbox" name="selected_models" value="${BR.escapeHtml(option.id)}" ${option.default ? 'checked' : ''}><span><strong>${BR.escapeHtml(option.id)}</strong><small>${BR.escapeHtml(option.tier)} tier${option.default ? '' : ' · may require provider balance'}</small></span></label>`).join('');
    } catch (error) {
      message(error.message, 'error');
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = form.querySelector('button[type="submit"]');
      if (!form.querySelector('input[name="selected_models"]:checked')) {
        message('Select at least one model.', 'error');
        return;
      }
      button.disabled = true;
      button.textContent = 'Calling selected models…';
      message('Running grounded generations. This can take up to two minutes…');
      try {
        const body = new FormData(form);
        body.set('csrf_token', BR.csrfToken());
        const data = await BR.api('/api/admin/model-compare', {method: 'POST', body});
        results().innerHTML = data.results.map(renderResult).join('');
      } catch (error) {
        message(error.message, 'error');
      } finally {
        button.disabled = false;
        button.textContent = 'Run selected models';
      }
    });
  };

  init();
})();
