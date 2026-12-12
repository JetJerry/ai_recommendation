(() => {
  const render = (items) => {
    const mount = document.querySelector('[data-cart-content]');
    if (!items.length) {
      mount.innerHTML = '<div class="empty-cart"><span>0 courses</span><h2>Your cart is ready for a direction.</h2><p>Add a course you are considering and Behavioural Recommendation will use that intent to improve related recommendations.</p><a class="button" href="/index.html">Explore courses</a></div>';
      return;
    }
    mount.innerHTML = `
      <div class="cart-layout">
        <div class="cart-list">
          ${items.map((product, index) => `
            <article class="cart-item" data-cart-item data-product-id="${BR.escapeHtml(product.id)}" data-category="${BR.escapeHtml(product.category)}">
              <div class="cart-item-rank">${String(index + 1).padStart(2, '0')}</div>
              <div><span class="section-index">${BR.escapeHtml(product.category)} · ${BR.escapeHtml(product.level)}</span><h2><a href="${BR.productUrl(product.slug)}">${BR.escapeHtml(product.title)}</a></h2><p>${BR.escapeHtml(product.description)}</p><small>${product.duration_minutes} minutes · ★ ${Number(product.rating).toFixed(1)}</small></div>
              <div class="cart-item-actions"><strong>${BR.money(product.price, product.currency)}</strong><button class="button button-quiet button-small" type="button" data-track="removed_from_cart" data-product-id="${BR.escapeHtml(product.id)}">Remove</button></div>
            </article>`).join('')}
        </div>
        <aside class="cart-summary"><span>Courses selected</span><strong data-cart-total>${items.length}</strong><p>Behavioural Recommendation uses the topics in your cart as strong consideration evidence, but will recommend complementary courses instead of repeating these items.</p><a class="button button-block" href="/index.html">Find related courses</a></aside>
      </div>`;
    if (window.BehaviouralRecommendation) {
      items.forEach((product) => window.BehaviouralRecommendation.track('cart_viewed', {productId: product.id, category: product.category}));
      window.BehaviouralRecommendation.flush();
    }
  };

  const init = async () => {
    const session = await BR.requireUser();
    if (!session) return;
    if (session.user.role === 'admin') {
      location.href = '/admin/index.html';
      return;
    }
    try {
      const cart = await BR.api('/api/cart');
      render(cart.items);
    } catch (error) {
      document.querySelector('[data-cart-content]').innerHTML = `<div class="empty">Cart could not be loaded. ${BR.escapeHtml(error.message)}</div>`;
    }
  };

  init();
})();
