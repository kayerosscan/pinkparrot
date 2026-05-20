// ========== PinkParrot - Admin Panel ==========

(function () {
    'use strict';

    const BRANCH = 'main';
    let token = '';
    let repo = '';
    let products = [];
    let productsSha = '';

    // ========== Init ==========
    function init() {
        setupLogin();
        setupForm();
        setupEditModal();
        setupLogout();
        setupRefresh();
        setupImagePreview();
    }

    // ========== GitHub API Helper ==========
    async function ghApi(endpoint, options = {}) {
        const url = endpoint.startsWith('http') ? endpoint : `https://api.github.com/repos/${repo}/${endpoint}`;
        const res = await fetch(url, {
            ...options,
            headers: {
                'Authorization': `token ${token}`,
                'Accept': 'application/vnd.github.v3+json',
                'Content-Type': 'application/json',
                ...(options.headers || {})
            }
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.message || `GitHub API error: ${res.status}`);
        }
        return res.json();
    }

    // ========== Login ==========
    function setupLogin() {
        const loginBtn = document.getElementById('loginBtn');
        const tokenInput = document.getElementById('ghToken');
        const repoInput = document.getElementById('ghRepo');
        const error = document.getElementById('loginError');

        // Check saved session
        const saved = sessionStorage.getItem('pp_token');
        const savedRepo = sessionStorage.getItem('pp_repo');
        if (saved && savedRepo) {
            token = saved;
            repo = savedRepo;
            showDashboard();
            return;
        }

        loginBtn.addEventListener('click', async () => {
            token = tokenInput.value.trim();
            repo = repoInput.value.trim();
            error.textContent = '';

            if (!token || !repo) {
                error.textContent = 'Please fill in both fields.';
                return;
            }

            loginBtn.disabled = true;
            loginBtn.textContent = 'Verifying...';

            try {
                await ghApi('contents/products.json');
                sessionStorage.setItem('pp_token', token);
                sessionStorage.setItem('pp_repo', repo);
                showDashboard();
            } catch (e) {
                error.textContent = 'Authentication failed: ' + e.message;
            } finally {
                loginBtn.disabled = false;
                loginBtn.textContent = 'Login';
            }
        });
    }

    function showDashboard() {
        document.getElementById('loginPanel').style.display = 'none';
        document.getElementById('dashboard').style.display = 'block';
        loadProducts();
    }

    // ========== Load Products ==========
    async function loadProducts() {
        try {
            const file = await ghApi('contents/products.json');
            productsSha = file.sha;
            const content = atob(file.content.replace(/\n/g, ''));
            products = JSON.parse(content);
            renderProductsList();
        } catch (e) {
            console.error('Failed to load products:', e);
            products = [];
            productsSha = '';
            renderProductsList();
        }
    }

    // ========== Render Products List ==========
    function renderProductsList() {
        const list = document.getElementById('productsList');
        const count = document.getElementById('productCount');
        count.textContent = products.length;

        if (products.length === 0) {
            list.innerHTML = '<p style="color:#6b7280;">No products yet. Add your first one above!</p>';
            return;
        }

        list.innerHTML = products.map((p, i) => `
            <div class="product-item">
                <img class="product-item__image" src="${p.images[0]}" alt="${p.name}" />
                <div class="product-item__info">
                    <div class="product-item__name">${p.name} ${p.featured ? '⭐' : ''} ${!p.available ? '🚫' : ''}</div>
                    <div class="product-item__meta">₹${p.price} · ${p.category} · ${p.fabric || 'N/A'} · ${p.images.length} image(s)</div>
                </div>
                <div class="product-item__actions">
                    <button class="product-item__edit" onclick="window.adminEditProduct(${i})">✏️ Edit</button>
                    <button class="product-item__featured" onclick="window.adminToggleFeatured(${i})">
                        ${p.featured ? '★ Unfeature' : '☆ Feature'}
                    </button>
                    <button class="product-item__delete" onclick="window.adminDeleteProduct(${i})">🗑 Delete</button>
                </div>
            </div>
        `).join('');
    }

    // ========== Image Preview ==========
    function setupImagePreview() {
        const input = document.getElementById('prodImages');
        const preview = document.getElementById('imagePreview');

        input.addEventListener('change', () => {
            preview.innerHTML = '';
            Array.from(input.files).forEach(file => {
                const reader = new FileReader();
                reader.onload = e => {
                    const img = document.createElement('img');
                    img.src = e.target.result;
                    preview.appendChild(img);
                };
                reader.readAsDataURL(file);
            });
        });
    }

    // ========== Upload Image to GitHub ==========
    async function uploadImage(file, productId, index) {
        const reader = new FileReader();
        return new Promise((resolve, reject) => {
            reader.onload = async () => {
                try {
                    const base64 = reader.result.split(',')[1];
                    const ext = file.name.split('.').pop().toLowerCase();
                    const path = `assets/products/${productId}_${index}.${ext}`;

                    await ghApi(`contents/${path}`, {
                        method: 'PUT',
                        body: JSON.stringify({
                            message: `Add product image: ${path}`,
                            content: base64,
                            branch: BRANCH
                        })
                    });

                    // Return the raw GitHub URL for the image
                    resolve(`https://raw.githubusercontent.com/${repo}/${BRANCH}/${path}`);
                } catch (e) {
                    reject(e);
                }
            };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    // ========== Save Products JSON ==========
    async function saveProducts() {
        const content = btoa(unescape(encodeURIComponent(JSON.stringify(products, null, 2))));
        const result = await ghApi('contents/products.json', {
            method: 'PUT',
            body: JSON.stringify({
                message: 'Update products.json',
                content: content,
                sha: productsSha,
                branch: BRANCH
            })
        });
        productsSha = result.content.sha;
    }

    // ========== Add Product Form ==========
    function setupForm() {
        const form = document.getElementById('addProductForm');
        const status = document.getElementById('formStatus');

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('addProductBtn');
            btn.disabled = true;
            btn.textContent = 'Uploading...';
            setStatus('loading', 'Uploading images and saving product...');

            try {
                const name = document.getElementById('prodName').value.trim();
                const price = parseInt(document.getElementById('prodPrice').value);
                const category = document.getElementById('prodCategory').value.trim();
                const fabric = document.getElementById('prodFabric').value.trim();
                const pieces = parseInt(document.getElementById('prodPieces').value) || 3;
                const featured = document.getElementById('prodFeatured').value === 'true';
                const description = document.getElementById('prodDescription').value.trim();
                const files = document.getElementById('prodImages').files;

                if (!name || !price || !category || files.length === 0) {
                    throw new Error('Please fill all required fields and select at least one image.');
                }

                const productId = 'suit-' + Date.now();

                // Upload images
                const imageUrls = [];
                for (let i = 0; i < files.length; i++) {
                    setStatus('loading', `Uploading image ${i + 1} of ${files.length}...`);
                    const url = await uploadImage(files[i], productId, i);
                    imageUrls.push(url);
                }

                // If featured, unfeature others
                if (featured) {
                    products.forEach(p => p.featured = false);
                }

                // Add product
                const newProduct = {
                    id: productId,
                    name,
                    price,
                    description,
                    category,
                    featured,
                    images: imageUrls,
                    fabric,
                    pieces,
                    available: true
                };
                products.push(newProduct);

                // Save to GitHub
                setStatus('loading', 'Saving product data...');
                await saveProducts();

                setStatus('success', `✅ Product "${name}" added successfully!`);
                form.reset();
                document.getElementById('imagePreview').innerHTML = '';
                renderProductsList();
            } catch (e) {
                setStatus('error', '❌ Error: ' + e.message);
            } finally {
                btn.disabled = false;
                btn.textContent = 'Upload & Add Product';
            }
        });

        function setStatus(type, msg) {
            status.className = 'form-status ' + type;
            status.textContent = msg;
        }
    }

    // ========== Edit Product ==========
    window.adminEditProduct = function (index) {
        const p = products[index];
        document.getElementById('editProdIndex').value = index;
        document.getElementById('editProdName').value = p.name;
        document.getElementById('editProdPrice').value = p.price;
        document.getElementById('editProdCategory').value = p.category;
        document.getElementById('editProdFabric').value = p.fabric || '';
        document.getElementById('editProdPieces').value = p.pieces || 3;
        document.getElementById('editProdFeatured').value = p.featured ? 'true' : 'false';
        document.getElementById('editProdAvailable').value = p.available !== false ? 'true' : 'false';
        document.getElementById('editProdDescription').value = p.description || '';

        // Show current images with remove buttons
        const currentImgs = document.getElementById('editCurrentImages');
        currentImgs.innerHTML = p.images.map((img, imgIdx) => `
            <div class="edit-image-thumb" data-img-index="${imgIdx}">
                <img src="${img}" alt="Image ${imgIdx + 1}" />
                <button type="button" class="edit-image-remove" onclick="window.adminRemoveImage(${index}, ${imgIdx})">×</button>
            </div>
        `).join('');

        document.getElementById('editImagePreview').innerHTML = '';
        document.getElementById('editProdImages').value = '';
        document.getElementById('editFormStatus').className = 'form-status';
        document.getElementById('editFormStatus').textContent = '';

        document.getElementById('editModal').style.display = 'flex';
    };

    // Remove an existing image from product
    window.adminRemoveImage = function (prodIndex, imgIndex) {
        if (products[prodIndex].images.length <= 1) {
            alert('Cannot remove the last image. A product must have at least one image.');
            return;
        }
        products[prodIndex].images.splice(imgIndex, 1);
        // Re-render current images in the edit modal
        window.adminEditProduct(prodIndex);
    };

    function setupEditModal() {
        const modal = document.getElementById('editModal');
        const overlay = document.getElementById('editOverlay');
        const closeBtn = document.getElementById('editClose');
        const form = document.getElementById('editProductForm');
        const status = document.getElementById('editFormStatus');
        const newImagesInput = document.getElementById('editProdImages');
        const newImagesPreview = document.getElementById('editImagePreview');

        function closeModal() { modal.style.display = 'none'; }
        overlay.addEventListener('click', closeModal);
        closeBtn.addEventListener('click', closeModal);

        // Preview new images
        newImagesInput.addEventListener('change', () => {
            newImagesPreview.innerHTML = '';
            Array.from(newImagesInput.files).forEach(file => {
                const reader = new FileReader();
                reader.onload = e => {
                    const img = document.createElement('img');
                    img.src = e.target.result;
                    newImagesPreview.appendChild(img);
                };
                reader.readAsDataURL(file);
            });
        });

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('editProductBtn');
            btn.disabled = true;
            btn.textContent = 'Saving...';
            setStatus('loading', 'Saving changes...');

            try {
                const index = parseInt(document.getElementById('editProdIndex').value);
                const product = products[index];

                product.name = document.getElementById('editProdName').value.trim();
                product.price = parseInt(document.getElementById('editProdPrice').value);
                product.category = document.getElementById('editProdCategory').value.trim();
                product.fabric = document.getElementById('editProdFabric').value.trim();
                product.pieces = parseInt(document.getElementById('editProdPieces').value) || 3;
                product.description = document.getElementById('editProdDescription').value.trim();
                product.available = document.getElementById('editProdAvailable').value === 'true';

                const newFeatured = document.getElementById('editProdFeatured').value === 'true';
                if (newFeatured && !product.featured) {
                    products.forEach(p => p.featured = false);
                }
                product.featured = newFeatured;

                // Upload new images if any
                const files = newImagesInput.files;
                if (files.length > 0) {
                    for (let i = 0; i < files.length; i++) {
                        setStatus('loading', `Uploading new image ${i + 1} of ${files.length}...`);
                        const imgIndex = product.images.length + i;
                        const url = await uploadImage(files[i], product.id, imgIndex);
                        product.images.push(url);
                    }
                }

                if (!product.name || !product.price || !product.category) {
                    throw new Error('Name, price, and category are required.');
                }

                setStatus('loading', 'Saving product data...');
                await saveProducts();

                setStatus('success', `✅ Product "${product.name}" updated!`);
                renderProductsList();
                setTimeout(closeModal, 1500);
            } catch (e) {
                setStatus('error', '❌ Error: ' + e.message);
            } finally {
                btn.disabled = false;
                btn.textContent = 'Save Changes';
            }
        });

        function setStatus(type, msg) {
            status.className = 'form-status ' + type;
            status.textContent = msg;
        }
    }

    // ========== Delete Product ==========
    window.adminDeleteProduct = async function (index) {
        if (!confirm(`Delete "${products[index].name}"? This cannot be undone.`)) return;
        products.splice(index, 1);
        try {
            await saveProducts();
            renderProductsList();
        } catch (e) {
            alert('Failed to save: ' + e.message);
        }
    };

    // ========== Toggle Featured ==========
    window.adminToggleFeatured = async function (index) {
        const wasFeatured = products[index].featured;
        // Unfeature all, then toggle
        products.forEach(p => p.featured = false);
        products[index].featured = !wasFeatured;
        try {
            await saveProducts();
            renderProductsList();
        } catch (e) {
            alert('Failed to save: ' + e.message);
        }
    };

    // ========== Logout ==========
    function setupLogout() {
        document.getElementById('logoutBtn').addEventListener('click', () => {
            sessionStorage.removeItem('pp_token');
            sessionStorage.removeItem('pp_repo');
            location.reload();
        });
    }

    // ========== Refresh ==========
    function setupRefresh() {
        document.getElementById('refreshBtn').addEventListener('click', loadProducts);
    }

    // ========== Start ==========
    document.addEventListener('DOMContentLoaded', init);
})();
