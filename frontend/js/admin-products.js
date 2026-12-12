(() => {
  let products = [];
  const form = () => document.querySelector('#product-form');

  const showMessage = (kind, message) => {
    const error = document.querySelector('[data-products-error]');
    const success = document.querySelector('[data-products-success]');
    error.hidden = true;
    success.hidden = true;
    const target = kind === 'error' ? error : success;
    target.textContent = message;
    target.hidden = false;
  };

  const render = () => {
    const body = document.querySelector('[data-products-body]');
    if (!products.length) {
      body.innerHTML = '<tr><td colspan="6">No products yet.</td></tr>';
      return;
    }
    body.innerHTML = products.map((product) => {
      const state = product.vector_state?.status || 'pending';
      const stateClass = state === 'synced' ? 'good' : state === 'failed' ? 'bad' : 'warn';
      return `<tr>
        <td><strong>${BR.escapeHtml(product.title)}</strong><small>${BR.escapeHtml(product.status)}</small></td>
        <td>${BR.escapeHtml(product.category)}</td>
        <td>${BR.money(product.price, product.currency)}</td>
        <td>v${product.version}</td>
        <td><span class="status ${stateClass}">${BR.escapeHtml(state)}</span></td>
        <td><div class="row-actions"><button type="button" class="button button-quiet button-small" data-edit-product="${BR.escapeHtml(product.id)}">Edit</button>${product.status !== 'archived' ? `<button type="button" class="button button-quiet button-small link-danger" data-archive-product="${BR.escapeHtml(product.id)}">Archive</button>` : ''}</div></td>
      </tr>`;
    }).join('');
  };

  const load = async () => {
    const data = await BR.api('/api/admin/products');
    products = data.items;
    render();
  };

  const resetForm = () => {
    const productForm = form();
    productForm.reset();
    productForm.elements.product_id.value = '';
    productForm.hidden = true;
  };

  const fillForm = (product) => {
    const productForm = form();
    productForm.hidden = false;
    productForm.elements.product_id.value = product.id;
    productForm.elements.title.value = product.title;
    productForm.elements.slug.value = product.slug;
    productForm.elements.description.value = product.description;
    productForm.elements.category.value = product.category;
    productForm.elements.level.value = product.level;
    productForm.elements.price.value = product.price;
    productForm.elements.currency.value = product.currency;
    productForm.elements.duration_minutes.value = product.duration_minutes;
    productForm.elements.rating.value = product.rating;
    productForm.elements.popularity.value = product.popularity;
    productForm.elements.status.value = product.status;
    productForm.elements.skills.value = product.skills.join(', ');
    productForm.elements.outcomes.value = product.outcomes.join(', ');
    document.querySelector('[data-product-form-title]').textContent = `Edit ${product.title}`;
    productForm.scrollIntoView({behavior: 'smooth', block: 'start'});
  };

  const init = async () => {
    const session = await BR.requireUser(true);
    if (!session) return;
    try { await load(); } catch (error) { showMessage('error', error.message); }

    document.querySelector('[data-new-product]').addEventListener('click', () => {
      resetForm();
      form().hidden = false;
      document.querySelector('[data-product-form-title]').textContent = 'Add product';
    });
    document.querySelector('[data-cancel-product]').addEventListener('click', resetForm);
    document.querySelector('[data-products-body]').addEventListener('click', async (event) => {
      const editButton = event.target.closest('[data-edit-product]');
      const archiveButton = event.target.closest('[data-archive-product]');
      try {
        if (editButton) {
          const data = await BR.api(`/api/admin/products/${encodeURIComponent(editButton.dataset.editProduct)}`);
          fillForm(data.product);
        } else if (archiveButton && confirm('Archive this product?')) {
          await BR.api(`/api/admin/products/${encodeURIComponent(archiveButton.dataset.archiveProduct)}/archive`, {method: 'POST'});
          showMessage('success', 'Product archived.');
          await load();
        }
      } catch (error) { showMessage('error', error.message); }
    });

    form().addEventListener('submit', async (event) => {
      event.preventDefault();
      const productForm = event.currentTarget;
      const list = (name) => productForm.elements[name].value.split(',').map((value) => value.trim()).filter(Boolean).slice(0, 30);
      const payload = {
        title: productForm.elements.title.value.trim(),
        slug: productForm.elements.slug.value.trim(),
        description: productForm.elements.description.value.trim(),
        category: productForm.elements.category.value.trim(),
        level: productForm.elements.level.value.trim() || 'All levels',
        skills: list('skills'),
        outcomes: list('outcomes'),
        price: Number(productForm.elements.price.value),
        currency: productForm.elements.currency.value.trim().toUpperCase(),
        duration_minutes: Number(productForm.elements.duration_minutes.value),
        rating: Number(productForm.elements.rating.value),
        popularity: Number(productForm.elements.popularity.value),
        status: productForm.elements.status.value,
      };
      try {
        const id = productForm.elements.product_id.value;
        await BR.api(id ? `/api/admin/products/${encodeURIComponent(id)}` : '/api/admin/products', {method: id ? 'PUT' : 'POST', body: payload});
        showMessage('success', `Product ${id ? 'updated' : 'created'}. Vector synchronization has been queued.`);
        resetForm();
        await load();
      } catch (error) { showMessage('error', error.message); }
    });
  };

  init();
})();
