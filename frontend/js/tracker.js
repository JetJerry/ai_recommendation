(() => {
  const start = async () => {
    await BR.ready;
    const session = BR.session();
    if (!session?.user || session.user.role !== 'user' || !session.user.personalization_enabled) return;

    const userNamespace = session.user.id;
    const storageKey = `behavioural_recommendation.unsent-events.v2.${userNamespace}`;
    const sessionKey = `behavioural_recommendation.session-id.v2.${userNamespace}`;
    const sessionId = localStorage.getItem(sessionKey) || crypto.randomUUID();
    localStorage.setItem(sessionKey, sessionId);
    let queue = [];
    try { queue = JSON.parse(localStorage.getItem(storageKey) || '[]'); } catch { queue = []; }

    const event = (eventType, data = {}) => ({
      event_id: crypto.randomUUID(),
      event_type: eventType,
      session_id: sessionId,
      occurred_at: new Date().toISOString(),
      page_path: location.pathname + location.search,
      product_id: data.productId || null,
      category: data.category || null,
      search_query: data.searchQuery || null,
      duration_ms: data.durationMs || null,
      recommendation_id: data.recommendationId || null,
      properties: data.properties || {},
    });

    const enqueue = (eventType, data = {}) => {
      queue.push(event(eventType, data));
      localStorage.setItem(storageKey, JSON.stringify(queue));
      if (queue.length >= 10) flush();
    };

    const flush = async () => {
      if (!queue.length) return null;
      const batch = queue.splice(0, 100);
      localStorage.setItem(storageKey, JSON.stringify(queue));
      try {
        const headers = {};
        if (document.querySelector('[data-product-page]')) headers['X-Behavioural-Recommendation-Context'] = 'course-visit';
        const result = await BR.api('/api/events/batch', {method: 'POST', body: {events: batch}, headers});
        window.dispatchEvent(new CustomEvent('behavioural_recommendation:events-synced', {detail: result}));
        return result;
      } catch {
        queue = batch.concat(queue).slice(-500);
        localStorage.setItem(storageKey, JSON.stringify(queue));
        return null;
      }
    };

    window.BehaviouralRecommendation = {track: enqueue, flush};
    window.SmartReco = window.BehaviouralRecommendation;

    enqueue('page_viewed');

    document.addEventListener('click', async (clickEvent) => {
      const element = clickEvent.target.closest('[data-track]');
      if (!element) return;
      enqueue(element.dataset.track, {
        productId: element.dataset.productId,
        category: element.dataset.category,
        recommendationId: element.dataset.recommendationId,
      });
      if (element.dataset.track === 'added_to_cart' && element.tagName === 'BUTTON') {
        element.textContent = 'Added to cart';
        element.disabled = true;
        BR.setCartCount(BR.currentCartCount() + 1);
        document.querySelector('[data-show-cart]')?.removeAttribute('hidden');
        await flush();
      }
      if (element.dataset.track === 'removed_from_cart') {
        const item = element.closest('[data-cart-item]');
        element.disabled = true;
        element.textContent = 'Removing…';
        await flush();
        item?.remove();
        BR.setCartCount(BR.currentCartCount() - 1);
        const total = document.querySelector('[data-cart-total]');
        if (total) total.textContent = String(document.querySelectorAll('[data-cart-item]').length);
        if (!document.querySelector('[data-cart-item]')) setTimeout(() => location.reload(), 250);
      }
      if (element.dataset.track === 'recommendation_dismissed') {
        element.closest('[data-recommendation-card]')?.remove();
        await flush();
      }
    });

    document.querySelector('[data-search-form]')?.addEventListener('submit', (submitEvent) => {
      const query = new FormData(submitEvent.currentTarget).get('q');
      if (query) enqueue('search_submitted', {searchQuery: String(query)});
    });

    const recommendationImpressions = new Set();
    const trackRecommendationImpression = (recommendationId) => {
      if (!recommendationId || recommendationImpressions.has(recommendationId)) return;
      recommendationImpressions.add(recommendationId);
      enqueue('recommendation_impression', {recommendationId});
    };
    window.addEventListener('behavioural_recommendation:recommendation-rendered', (event) => {
      trackRecommendationImpression(event.detail?.recommendationId);
    });
    trackRecommendationImpression(window.BehaviouralRecommendationPendingImpression);

    const observeCards = () => {
      document.querySelectorAll('.course-card[data-product-id]').forEach((card) => {
        if (card.dataset.observed) return;
        card.dataset.observed = 'true';
        const observer = new IntersectionObserver((entries) => {
          if (entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= .5)) {
            enqueue('product_impression', {productId: card.dataset.productId});
            observer.disconnect();
          }
        }, {threshold: .5});
        observer.observe(card);
      });
    };
    observeCards();
    window.addEventListener('behavioural_recommendation:catalog-rendered', observeCards);

    let productTrackingStarted = false;
    const setupProductPage = () => {
      if (productTrackingStarted) return true;
      const productPage = document.querySelector('[data-product-page]');
      if (!productPage?.dataset.productId) return false;
      productTrackingStarted = true;
      enqueue('product_viewed', {
        productId: productPage.dataset.productId,
        category: productPage.dataset.category,
        properties: {page_visit_id: productPage.dataset.visitId || null},
      });
      flush().then(() => window.dispatchEvent(new CustomEvent('behavioural_recommendation:product-view-synced')));

      let activeMs = 0;
      let last = Date.now();
      let lastReportedMs = 0;
      const reportDwell = () => {
        if (activeMs < 15000 || activeMs - lastReportedMs < 1000) return;
        lastReportedMs = activeMs;
        enqueue('active_dwell', {
          productId: productPage.dataset.productId,
          category: productPage.dataset.category,
          durationMs: activeMs,
          properties: {checkpoint: true},
        });
        flush();
      };
      const timer = setInterval(() => {
        const now = Date.now();
        if (!document.hidden) activeMs += now - last;
        last = now;
        if (activeMs >= 15000 && activeMs - lastReportedMs >= 15000) reportDwell();
      }, 1000);
      addEventListener('pagehide', () => { clearInterval(timer); reportDwell(); flush(); }, {once: true});
      return true;
    };
    if (!setupProductPage()) {
      window.addEventListener('behavioural_recommendation:product-loaded', setupProductPage, {once: true});
    }

    if (document.querySelector('[data-cart-page]')) {
      document.querySelectorAll('[data-cart-item]').forEach((item) => {
        enqueue('cart_viewed', {productId: item.dataset.productId, category: item.dataset.category});
      });
      flush();
    }

    setInterval(flush, 1500);
    addEventListener('online', flush);
  };

  start();
})();
