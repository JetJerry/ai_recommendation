(() => {
  const esc = () => BR.escapeHtml;
  const tones = ['tone-coral', 'tone-citrus', 'tone-sky', 'tone-mint', 'tone-sand'];

  const productCard = (product, index) => {
    const e = BR.escapeHtml;
    const description = product.description.length > 150 ? `${product.description.slice(0, 150)}…` : product.description;
    return `
      <article class="course-card ${tones[index % tones.length]}${index === 0 ? ' course-featured' : ''}" data-product-id="${e(product.id)}">
        <a href="${BR.productUrl(product.slug)}" data-track="product_clicked" data-product-id="${e(product.id)}">
          <div class="course-poster">
            <span class="poster-number">${String(index + 1).padStart(2, '0')}</span><span class="poster-category">${e(product.category)}</span>
            <div class="poster-glyph"><i></i><i></i><i></i></div>
            <strong>${e(product.category)}</strong>
          </div>
          <div class="course-copy">
            <div class="course-meta"><span>${e(product.level)}</span><span>${product.duration_minutes} min</span></div>
            <h3>${e(product.title)}</h3>
            <p>${e(description)}</p>
            <div class="course-bottom"><span>★ ${Number(product.rating).toFixed(1)}</span><strong>${BR.money(product.price, product.currency)}</strong><b>View course</b></div>
          </div>
        </a>
      </article>`;
  };

  const renderCategories = (categories, selected, q) => {
    const rail = document.querySelector('[data-category-rail]');
    if (!rail) return;
    const query = q ? `&q=${encodeURIComponent(q)}` : '';
    const links = [`<a class="category-tab ${!selected ? 'active' : ''}" href="/index.html${q ? `?q=${encodeURIComponent(q)}` : ''}">All courses</a>`];
    categories.forEach((category) => {
      links.push(`<a class="category-tab ${selected === category ? 'active' : ''}" href="/index.html?category=${encodeURIComponent(category)}${query}" data-track="category_selected" data-category="${BR.escapeHtml(category)}">${BR.escapeHtml(category)}</a>`);
    });
    rail.innerHTML = links.join('');
  };

  const renderRecommendations = async (products) => {
    const session = BR.session();
    const section = document.querySelector('[data-recommendation-section]');
    if (!session?.user || session.user.role !== 'user' || !section) return;
    try {
      const data = await BR.api('/api/recommendations/current');
      if (!data.recommendation || !data.items.length) return;
      const byId = new Map(products.map((product) => [product.id, product]));
      document.querySelector('[data-recommendation-headline]').textContent = data.recommendation.headline;
      document.querySelector('[data-recommendation-narrative]').textContent = data.recommendation.narrative.replaceAll('catalog-grounded', 'carefully selected');
      section.dataset.recommendationId = data.recommendation.id;
      const cards = document.querySelector('[data-route-cards]');
      cards.innerHTML = data.items.map((item) => {
        const product = byId.get(item.product_id) || item;
        return `
          <article class="route-card" data-recommendation-card>
            <a class="route-card-link" href="${BR.productUrl(item.slug)}" data-track="recommendation_clicked" data-product-id="${BR.escapeHtml(item.product_id)}" data-recommendation-id="${BR.escapeHtml(data.recommendation.id)}">
              <span class="route-rank">${String(item.rank).padStart(2, '0')}</span><span class="route-arrow">→</span>
              <small>${BR.escapeHtml(product.category || 'Course')}</small><h3>${BR.escapeHtml(item.title)}</h3><p>${BR.escapeHtml(item.reason.replaceAll('_', ' '))}</p>
            </a>
            <button class="recommendation-feedback" type="button" data-track="recommendation_dismissed" data-product-id="${BR.escapeHtml(item.product_id)}" data-recommendation-id="${BR.escapeHtml(data.recommendation.id)}">Not for me</button>
          </article>`;
      }).join('');
      section.hidden = false;
      window.BehaviouralRecommendationPendingImpression = data.recommendation.id;
      window.dispatchEvent(new CustomEvent('behavioural_recommendation:recommendation-rendered', {detail: {recommendationId: data.recommendation.id}}));
    } catch { /* Personalized recommendations are optional for catalog browsing. */ }
  };

  const load = async () => {
    await BR.ready;
    const session = BR.session();
    if (!session?.user) document.querySelector('[data-guest-strip]').hidden = false;
    if (session?.user?.role === 'user' && !session.user.digest_email) document.querySelector('[data-digest-nudge]').hidden = false;

    const params = new URLSearchParams(location.search);
    const q = params.get('q') || '';
    const category = params.get('category') || '';
    document.querySelector('[data-search-input]').value = q;
    const query = new URLSearchParams();
    if (q) query.set('q', q);
    if (category) query.set('category', category);

    try {
      const data = await BR.api(`/api/catalog/products${query.toString() ? `?${query}` : ''}`);
      document.querySelectorAll('[data-course-count]').forEach((node) => { node.textContent = String(data.count); });
      document.querySelectorAll('[data-course-count-copy]').forEach((node) => { node.textContent = String(data.count); });
      renderCategories(data.categories, category, q);
      const grid = document.querySelector('[data-course-grid]');
      grid.innerHTML = data.products.length
        ? data.products.map(productCard).join('')
        : '<div class="empty">No course sits at this coordinate yet. Try another search.</div>';
      window.dispatchEvent(new CustomEvent('behavioural_recommendation:catalog-rendered'));
      renderRecommendations(data.products);
    } catch (error) {
      document.querySelector('[data-course-grid]').innerHTML = `<div class="empty">Courses could not be loaded. ${BR.escapeHtml(error.message)}</div>`;
    }
  };

  load();
})();
