// NellyShop: product search and filtering
(function () {
    function initialiseSearchAndFilters() {
        const searchInput = document.getElementById('productSearch');
        const categorySelect = document.getElementById('categoryFilter');
        const minPriceInput = document.getElementById('minPrice');
        const maxPriceInput = document.getElementById('maxPrice');
        const clearButton = document.getElementById('clearFilters');
        const resultsText = document.getElementById('filterResults');
        const noProductsMessage = document.getElementById('noProductsMessage');

        // Do nothing on pages that do not contain the search controls.
        if (!searchInput || !categorySelect) return;

        const cards = Array.from(document.querySelectorAll('.product-card'));
        const categorySections = new Set();

        const products = cards.map(card => {
            const nameElement = card.querySelector('.name');
            const priceElement = card.querySelector('.price');
            const section = card.closest('section');
            const heading = section ? section.querySelector('h2') : null;
            const category = heading ? heading.textContent.trim() : 'Other';
            const priceText = priceElement ? priceElement.textContent : '';
            const price = Number(priceText.replace(/[^0-9.]/g, ''));

            if (section) categorySections.add(section);

            return {
                card,
                name: nameElement ? nameElement.textContent.trim().toLowerCase() : '',
                category,
                price: Number.isFinite(price) ? price : 0
            };
        });

        // Create category choices from the headings on the current page.
        const categories = [...new Set(products.map(product => product.category))];
        categories.forEach(category => {
            const option = document.createElement('option');
            option.value = category.toLowerCase();
            option.textContent = category;
            categorySelect.appendChild(option);
        });

        function filterProducts() {
            const searchTerm = searchInput.value.trim().toLowerCase();
            const selectedCategory = categorySelect.value;
            const minText = minPriceInput.value.trim();
            const maxText = maxPriceInput.value.trim();
            const minimum = minText === '' ? null : Number(minText);
            const maximum = maxText === '' ? null : Number(maxText);
            let visibleCount = 0;

            products.forEach(product => {
                const matchesSearch = product.name.includes(searchTerm) ||
                    product.category.toLowerCase().includes(searchTerm);
                const matchesCategory = selectedCategory === 'all' ||
                    product.category.toLowerCase() === selectedCategory;
                const matchesMinimum = minimum === null || product.price >= minimum;
                const matchesMaximum = maximum === null || product.price <= maximum;
                const showProduct = matchesSearch && matchesCategory &&
                    matchesMinimum && matchesMaximum;

                product.card.hidden = !showProduct;
                if (showProduct) visibleCount++;
            });

            // Hide a category heading/section when none of its products match.
            categorySections.forEach(section => {
                const sectionCards = Array.from(section.querySelectorAll('.product-card'));
                section.hidden = !sectionCards.some(card => !card.hidden);
            });

            if (resultsText) {
                resultsText.textContent = `Showing ${visibleCount} of ${products.length} products`;
            }
            if (noProductsMessage) {
                noProductsMessage.hidden = visibleCount !== 0;
            }
        }

        searchInput.addEventListener('input', filterProducts);
        categorySelect.addEventListener('change', filterProducts);
        minPriceInput.addEventListener('input', filterProducts);
        maxPriceInput.addEventListener('input', filterProducts);

        clearButton.addEventListener('click', () => {
            searchInput.value = '';
            categorySelect.value = 'all';
            minPriceInput.value = '';
            maxPriceInput.value = '';
            filterProducts();
        });

        filterProducts();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initialiseSearchAndFilters);
    } else {
        initialiseSearchAndFilters();
    }
})();
