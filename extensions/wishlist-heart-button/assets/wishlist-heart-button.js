(() => {
  if (window.__wishlistHeartButtonInitialized) return;
  window.__wishlistHeartButtonInitialized = true;

  const gridConfig = document.querySelector('[data-wishlist-grid-config]');
  const proxyUrl =
    gridConfig?.dataset.proxyUrl ||
    document.querySelector('[data-wishlist-toggle][data-proxy-url]')?.dataset
      .proxyUrl;
  const savedHandles = new Set();
  let wishlistLoaded = false;
  let statusElement;
  let statusTimeout;

  const setButtonState = (button, saved) => {
    button.setAttribute('aria-pressed', String(saved));
    const label = saved ? button.dataset.labelRemove : button.dataset.labelAdd;
    const productName = button.dataset.productName;
    button.setAttribute(
      'aria-label',
      productName ? `${label}: ${productName}` : label,
    );
  };

  const updateMatchingButtons = (productHandle, saved) => {
    if (saved) {
      savedHandles.add(productHandle);
    } else {
      savedHandles.delete(productHandle);
    }

    document
      .querySelectorAll('[data-wishlist-toggle][data-product-handle]')
      .forEach((button) => {
        if (button.dataset.productHandle === productHandle) {
          setButtonState(button, saved);
        }
      });
  };

  const showStatus = (message) => {
    if (!statusElement) {
      statusElement = document.createElement('div');
      statusElement.className = 'wishlist-status';
      statusElement.setAttribute('role', 'status');
      statusElement.setAttribute('aria-live', 'polite');
      document.body.append(statusElement);
    }

    statusElement.textContent = message;
    window.clearTimeout(statusTimeout);
    statusTimeout = window.setTimeout(() => statusElement.remove(), 4000);
  };

  const getProductHandle = (href) => {
    if (!href) return '';
    const productUrl = new URL(href, window.location.origin);
    return productUrl.pathname.match(/\/products\/([^/]+)/)?.[1] || '';
  };

  const mountGridButtons = () => {
    if (!gridConfig) return;

    document.querySelectorAll('.product-grid .card-wrapper').forEach((card) => {
      const imageContainer = card.querySelector('.card__inner');
      if (
        !imageContainer ||
        imageContainer.querySelector('[data-wishlist-grid-button]')
      ) {
        return;
      }

      const productLink = card.querySelector(
        '.card__heading a, a.full-unstyled-link',
      );
      const productHandle = getProductHandle(productLink?.getAttribute('href'));
      if (!productHandle) return;

      imageContainer.classList.add('wishlist-heart-grid-anchor');

      const wrapper = document.createElement('div');
      wrapper.className = `wishlist-heart-block wishlist-heart-block--${gridConfig.dataset.position} wishlist-heart-grid-container`;
      wrapper.dataset.wishlistGridButton = '';
      wrapper.style.setProperty(
        '--wishlist-button-size',
        `${gridConfig.dataset.buttonSize}px`,
      );
      wrapper.style.setProperty(
        '--wishlist-heart-color',
        gridConfig.dataset.heartColor,
      );

      const button = document.createElement('button');
      button.className = 'wishlist-heart-button';
      button.type = 'button';
      button.setAttribute('aria-pressed', 'false');
      button.dataset.wishlistToggle = '';
      button.dataset.labelAdd = gridConfig.dataset.labelAdd;
      button.dataset.labelRemove = gridConfig.dataset.labelRemove;
      button.dataset.productHandle = productHandle;
      button.dataset.productName = productLink.textContent.trim();
      button.dataset.proxyUrl = gridConfig.dataset.proxyUrl;
      setButtonState(button, wishlistLoaded && savedHandles.has(productHandle));

      const icon = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'svg',
      );
      icon.classList.add('wishlist-heart-button__icon');
      icon.setAttribute('viewBox', '0 0 24 24');
      icon.setAttribute('aria-hidden', 'true');
      icon.setAttribute('focusable', 'false');

      const path = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'path',
      );
      path.setAttribute(
        'd',
        'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78Z',
      );
      icon.append(path);
      button.append(icon);
      wrapper.append(button);
      imageContainer.prepend(wrapper);
    });
  };

  const redirectToLogin = () => {
    const loginUrl = new URL('/account/login', window.location.origin);
    loginUrl.searchParams.set(
      'return_url',
      `${window.location.pathname}${window.location.search}`,
    );
    window.location.assign(loginUrl.toString());
  };

  const saveButtonState = async (button) => {
    const productHandle = button.dataset.productHandle;
    const proxy = button.dataset.proxyUrl || proxyUrl;
    if (!productHandle || !proxy) {
      showStatus('Wishlist is unavailable. Please try again later.');
      return;
    }

    const shouldSave = button.getAttribute('aria-pressed') !== 'true';
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');

    try {
      const response = await fetch(proxy, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          operation: shouldSave ? 'add' : 'remove',
          productHandle,
        }),
      });

      if (response.status === 401) {
        redirectToLogin();
        return;
      }
      if (!response.ok) {
        throw new Error(`Wishlist update failed with status ${response.status}`);
      }

      const result = await response.json();
      if (typeof result.saved !== 'boolean') {
        throw new Error('Wishlist response did not include a saved state');
      }
      updateMatchingButtons(productHandle, result.saved);
    } catch (error) {
      console.error('Could not update wishlist item:', error);
      showStatus('Could not update your wishlist. Please try again.');
    } finally {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  };

  const loadWishlist = async () => {
    if (!proxyUrl) return;

    try {
      const response = await fetch(proxyUrl, {
        headers: { Accept: 'application/json' },
      });
      if (response.status === 401) return;
      if (!response.ok) {
        throw new Error(`Wishlist load failed with status ${response.status}`);
      }

      const result = await response.json();
      if (!Array.isArray(result.productHandles)) {
        throw new Error('Wishlist response did not include product handles');
      }

      result.productHandles.forEach((handle) => savedHandles.add(handle));
      wishlistLoaded = true;
      document
        .querySelectorAll('[data-wishlist-toggle][data-product-handle]')
        .forEach((button) => {
          setButtonState(button, savedHandles.has(button.dataset.productHandle));
        });
    } catch (error) {
      console.error('Could not load wishlist:', error);
      showStatus('Could not load your wishlist. Please refresh and try again.');
    }
  };

  if (gridConfig) {
    const observer = new MutationObserver((mutations) => {
      const gridChanged = mutations.some(({ target, addedNodes }) => {
        const element =
          target instanceof Element ? target : target.parentElement;
        if (element?.closest('.product-grid')) return true;

        return Array.from(addedNodes).some(
          (node) =>
            node instanceof Element &&
            (node.matches('.product-grid') ||
              node.querySelector('.product-grid')),
        );
      });

      if (gridChanged) mountGridButtons();
    });

    mountGridButtons();
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('shopify:section:load', mountGridButtons);
  }

  document.addEventListener(
    'click',
    (event) => {
      const button =
        event.target instanceof Element
          ? event.target.closest('[data-wishlist-toggle]')
          : null;
      if (!button) return;

      event.preventDefault();
      event.stopPropagation();
      void saveButtonState(button);
    },
    true,
  );

  void loadWishlist();
})();
