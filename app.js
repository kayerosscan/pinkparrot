// ========== PinkParrot - Main Application ==========

(function () {
    'use strict';

    let config = {};
    let products = [];

    // ========== Init ==========
    async function init() {
        await loadConfig();
        await loadProducts();
        setupNav();
        renderFeatured();
        renderFilters();
        renderCollection();
        setupModal();
        setupContactLinks();
    }

    // ========== Load Config ==========
    async function loadConfig() {
        try {
            const res = await fetch('config.json?t=' + Date.now());
            config = await res.json();
        } catch (e) {
            console.warn('Could not load config.json, using defaults');
            config = { shopName: 'PinkParrot', whatsappNumber: '919999999999', phoneNumber: '+91 99999 99999', currency: '₹' };
        }
    }

    // ========== Load Products ==========
    async function loadProducts() {
        try {
            const res = await fetch('products.json?t=' + Date.now());
            products = await res.json();
        } catch (e) {
            console.warn('Could not load products.json');
            products = [];
        }
    }

    // ========== Nav Toggle ==========
    function setupNav() {
        const toggle = document.getElementById('navToggle');
        const links = document.getElementById('navLinks');
        if (toggle && links) {
            toggle.addEventListener('click', () => {
                links.classList.toggle('active');
                toggle.setAttribute('aria-expanded', links.classList.contains('active'));
            });
            links.querySelectorAll('a').forEach(a => {
                a.addEventListener('click', () => links.classList.remove('active'));
            });
        }
    }

    // ========== Carousel Utility ==========
    function createCarousel(trackEl, dotsEl, prevBtn, nextBtn, images) {
        let currentIndex = 0;

        // Populate track
        trackEl.innerHTML = '';
        images.forEach(src => {
            const img = document.createElement('img');
            img.src = src;
            img.alt = 'Product image';
            img.loading = 'lazy';
            trackEl.appendChild(img);
        });

        // Populate dots
        dotsEl.innerHTML = '';
        images.forEach((_, i) => {
            const dot = document.createElement('span');
            dot.className = 'carousel__dot' + (i === 0 ? ' active' : '');
            dot.addEventListener('click', () => goTo(i));
            dotsEl.appendChild(dot);
        });

        function goTo(index) {
            currentIndex = (index + images.length) % images.length;
            trackEl.style.transform = `translateX(-${currentIndex * 100}%)`;
            dotsEl.querySelectorAll('.carousel__dot').forEach((d, i) => {
                d.classList.toggle('active', i === currentIndex);
            });
        }

        prevBtn.addEventListener('click', () => goTo(currentIndex - 1));
        nextBtn.addEventListener('click', () => goTo(currentIndex + 1));

        return { goTo };
    }

    // ========== Render Featured ==========
    function renderFeatured() {
        const featured = products.find(p => p.featured) || products[0];
        if (!featured) return;

        const track = document.getElementById('featuredTrack');
        const dots = document.getElementById('featuredDots');
        const prev = document.getElementById('featuredPrev');
        const next = document.getElementById('featuredNext');
        const info = document.getElementById('featuredInfo');

        createCarousel(track, dots, prev, next, featured.images);

        info.innerHTML = `
            <h2>${featured.name}</h2>
            <p class="price">${config.currency}${featured.price.toLocaleString()}</p>
            <p class="description">${featured.description}</p>
            <div class="meta">
                <span>🧵 ${featured.fabric}</span>
                <span>📦 ${featured.pieces} Pieces</span>
                <span>📂 ${featured.category}</span>
            </div>
            <a href="https://wa.me/${config.whatsappNumber}?text=${encodeURIComponent('Hi! I\'m interested in: ' + featured.name + ' (₹' + featured.price + ')')}" 
               class="btn btn--whatsapp btn--large" target="_blank">
                💬 Order on WhatsApp
            </a>
        `;
    }

    // ========== Render Filters ==========
    function renderFilters() {
        const container = document.querySelector('.collection__filters');
        if (!container) return;

        const categories = [...new Set(products.map(p => p.category))];
        container.innerHTML = '<button class="filter-btn active" data-category="all">All</button>';
        categories.forEach(cat => {
            container.innerHTML += `<button class="filter-btn" data-category="${cat}">${cat}</button>`;
        });

        container.querySelectorAll('.filter-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                container.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                renderCollection(btn.dataset.category);
            });
        });
    }

    // ========== Render Collection Tiles ==========
    function renderCollection(category = 'all') {
        const grid = document.getElementById('collectionGrid');
        const empty = document.getElementById('collectionEmpty');
        if (!grid) return;

        const filtered = category === 'all' ? products : products.filter(p => p.category === category);

        if (filtered.length === 0) {
            grid.innerHTML = '';
            empty.style.display = 'block';
            return;
        }
        empty.style.display = 'none';

        grid.innerHTML = filtered.map(product => `
            <div class="product-tile" data-id="${product.id}">
                <img class="product-tile__image" src="${product.images[0]}" alt="${product.name}" loading="lazy" />
                <div class="product-tile__info">
                    <div class="product-tile__name">${product.name}</div>
                    <div class="product-tile__price">${config.currency}${product.price.toLocaleString()}</div>
                    <div class="product-tile__meta">${product.fabric} · ${product.pieces} Pieces</div>
                </div>
            </div>
        `).join('');

        // Attach click handlers
        grid.querySelectorAll('.product-tile').forEach(tile => {
            tile.addEventListener('click', () => {
                const product = products.find(p => p.id === tile.dataset.id);
                if (product) openModal(product);
            });
        });
    }

    // ========== Modal ==========
    function setupModal() {
        const modal = document.getElementById('productModal');
        const overlay = document.getElementById('modalOverlay');
        const closeBtn = document.getElementById('modalClose');

        function close() { modal.classList.remove('active'); document.body.style.overflow = ''; }
        overlay.addEventListener('click', close);
        closeBtn.addEventListener('click', close);
        document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    }

    function openModal(product) {
        const modal = document.getElementById('productModal');
        const track = document.getElementById('modalTrack');
        const dots = document.getElementById('modalDots');
        const prev = document.getElementById('modalPrev');
        const next = document.getElementById('modalNext');

        createCarousel(track, dots, prev, next, product.images);

        document.getElementById('modalTitle').textContent = product.name;
        document.getElementById('modalPrice').textContent = `${config.currency}${product.price.toLocaleString()}`;
        document.getElementById('modalDescription').textContent = product.description;
        document.getElementById('modalMeta').innerHTML = `
            <span>🧵 ${product.fabric}</span>
            <span>📦 ${product.pieces} Pieces</span>
            <span>📂 ${product.category}</span>
        `;
        document.getElementById('modalWhatsapp').href =
            `https://wa.me/${config.whatsappNumber}?text=${encodeURIComponent('Hi! I\'m interested in: ' + product.name + ' (₹' + product.price + ')')}`;
        document.getElementById('modalWhatsapp').target = '_blank';

        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    // ========== Contact Links ==========
    function setupContactLinks() {
        const waLink = document.getElementById('whatsappLink');
        const phLink = document.getElementById('phoneLink');
        const phDisplay = document.getElementById('phoneDisplay');

        if (waLink) waLink.href = `https://wa.me/${config.whatsappNumber}?text=${encodeURIComponent('Hi! I saw your collection on PinkParrot and I\'m interested.')}`;
        if (phLink) phLink.href = `tel:${config.phoneNumber.replace(/\s/g, '')}`;
        if (phDisplay) phDisplay.textContent = config.phoneNumber;
    }

    // ========== Start ==========
    document.addEventListener('DOMContentLoaded', init);
})();
