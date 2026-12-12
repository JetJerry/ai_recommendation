(() => {
  const nodeCopy = {
    queued: 'Preparing the recommendation workflow',
    graph_started: 'Starting the recommendation workflow',
    load_context: 'Reading your behavioral profile and this course',
    retrieve_and_rank: 'RAG is retrieving and behaviorally ranking relevant courses',
    verify_with_mcp: 'MCP is verifying the selected courses against the live catalog',
    generate_copy: 'The Mesh AI model is writing your grounded recommendation',
    generate_copy_fallback: 'Completing safe grounded recommendation copy',
    validate_output: 'Checking that the AI used only verified courses',
    safe_fallback: 'Recovering with verified recommendation copy',
    persist_recommendation: 'Saving your recommendation and course links',
  };

  const renderSignals = (signals) => {
    const list = document.querySelector('[data-signal-list]');
    if (!list) return;
    if (!signals.length) {
      list.innerHTML = '<p class="signal-empty">Explore or save a course and your latest activity will appear here.</p>';
      return;
    }
    list.innerHTML = signals.slice(-10).map((signal) => `
      <article class="signal-feed-row">
        <span>${BR.escapeHtml(signal.label)}</span>
        <div><strong>${BR.escapeHtml(signal.product || signal.topic)}</strong><small>${BR.escapeHtml(signal.reason || 'Recent activity')}</small></div>
        <time>${BR.formatUtc(signal.observed_at, {hour: '2-digit', minute: '2-digit', hour12: false})}</time>
      </article>`).join('');
    list.scrollTop = list.scrollHeight;
  };

  const renderRecommendations = (recommendations) => {
    const grid = document.querySelector('[data-course-recommendations]');
    if (!grid) return;
    if (!recommendations.length) {
      grid.innerHTML = '<p class="recommendation-empty">Keep exploring. Your next recommendations will appear here as your interests become clearer.</p>';
      return;
    }
    grid.innerHTML = recommendations.slice(0, 3).map((item, index) => `
      <a class="next-course-card" href="${BR.productUrl(item.slug)}" data-track="recommendation_clicked" data-product-id="${BR.escapeHtml(item.product_id)}" ${item.recommendation_id ? `data-recommendation-id="${BR.escapeHtml(item.recommendation_id)}"` : ''}>
        <span class="next-rank">${String(index + 1).padStart(2, '0')}</span><small>${BR.escapeHtml(item.category)} · ${BR.escapeHtml(item.level)}</small>
        ${item.confidence_score > 0 ? `<span class="fit-badge">${Math.round(item.confidence_score * 100)}% fit confidence</span>` : ''}
        <h3>${BR.escapeHtml(item.title)}</h3><p>${BR.escapeHtml((item.reason || '').replaceAll('_', ' '))}</p>
        <div><strong>${BR.money(item.price)}</strong><b>View course &rarr;</b></div>
      </a>`).join('');
  };

  const renderLifecycle = (lifecycle) => {
    const root = document.querySelector('[data-contextual-lifecycle]');
    if (!root || !lifecycle) return;
    root.hidden = false;
    const generating = root.querySelector('[data-recommendation-generating]');
    const current = root.querySelector('[data-recommendation-current]');
    const failed = root.querySelector('[data-recommendation-failed]');
    root.dataset.state = lifecycle.state || 'empty';
    generating.hidden = lifecycle.state !== 'generating';
    current.hidden = lifecycle.state !== 'current';
    failed.hidden = lifecycle.state !== 'failed';
    const progress = root.querySelector('[data-recommendation-progress]');
    if (progress) progress.textContent = nodeCopy[lifecycle.current_node] || 'Reading your latest course activity';
    const time = root.querySelector('[data-generated-at]');
    if (time && lifecycle.generated_at) {
      time.dateTime = lifecycle.generated_at;
      time.textContent = BR.formatUtc(lifecycle.generated_at);
    }
    if (lifecycle.headline) document.querySelector('[data-contextual-headline]').textContent = lifecycle.headline;
    if (lifecycle.narrative) document.querySelector('[data-contextual-narrative]').textContent = lifecycle.narrative;
  };

  const refreshPersonalization = async (productId) => {
    try {
      const data = await BR.api(`/api/personalization/current?current_product_id=${encodeURIComponent(productId)}`);
      renderSignals(data.signals || []);
      renderLifecycle(data.lifecycle);
      renderRecommendations(data.recommendations || []);
    } catch { /* The next poll retries automatically. */ }
  };

  const renderProduct = (product, isInCart, session) => {
    document.title = `${product.title} — Behavioural Recommendation`;
    const page = document.querySelector('[data-product-page]');
    page.dataset.productId = product.id;
    page.dataset.category = product.category;
    page.dataset.visitId = crypto.randomUUID();
    document.querySelector('[data-product-poster-category]').textContent = product.category;
    document.querySelector('[data-product-poster-category-strong]').textContent = product.category;
    document.querySelector('[data-product-meta]').textContent = `${product.category} / ${product.level}`;
    document.querySelector('[data-product-title]').textContent = product.title;
    document.querySelector('[data-product-description]').textContent = product.description;
    document.querySelector('[data-product-rating]').textContent = `★ ${Number(product.rating).toFixed(1)}`;
    document.querySelector('[data-product-duration]').textContent = `${product.duration_minutes} min`;
    document.querySelector('[data-product-skill-count]').textContent = `${product.skills.length} areas`;
    document.querySelector('[data-product-price]').textContent = BR.money(product.price, product.currency);
    document.querySelector('[data-product-outcomes]').innerHTML = (product.outcomes.length ? product.outcomes : ['Apply the concepts through a practical learning path.'])
      .map((outcome, index) => `<li><span>${String(index + 1).padStart(2, '0')}</span>${BR.escapeHtml(outcome)}</li>`).join('');

    const action = document.querySelector('[data-cart-action]');
    if (session?.user?.role === 'user') {
      action.innerHTML = isInCart
        ? '<a class="button button-block" href="/cart.html">In your cart · Show cart</a>'
        : `<button class="button button-block" type="button" data-track="added_to_cart" data-product-id="${BR.escapeHtml(product.id)}" aria-live="polite">Add to cart</button><a class="button button-quiet button-block" href="/cart.html" data-show-cart hidden>Show cart</a>`;
      document.querySelector('[data-signal-panel]').hidden = false;
      document.querySelector('[data-personalized-section]').hidden = false;
    }
    window.dispatchEvent(new CustomEvent('behavioural_recommendation:product-loaded'));
  };

  const load = async () => {
    const slug = new URLSearchParams(location.search).get('slug');
    if (!slug) {
      document.querySelector('[data-product-title]').textContent = 'Course not specified';
      return;
    }
    await BR.ready;
    try {
      const data = await BR.api(`/api/catalog/products/${encodeURIComponent(slug)}`);
      const session = BR.session();
      renderProduct(data.product, data.is_in_cart, session);
      if (session?.user?.role === 'user' && session.user.personalization_enabled) {
        BR.api(`/api/recommendations/contextual/${encodeURIComponent(data.product.id)}`, {method: 'POST'}).catch(() => null);
        refreshPersonalization(data.product.id);
        setInterval(() => refreshPersonalization(data.product.id), 1500);
      }
    } catch (error) {
      document.querySelector('[data-product-meta]').textContent = 'Course unavailable';
      document.querySelector('[data-product-title]').textContent = 'Course not found';
      document.querySelector('[data-product-description]').textContent = error.message;
    }
  };

  load();
})();
