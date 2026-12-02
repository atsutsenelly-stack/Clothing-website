
'use strict';

document.addEventListener("DOMContentLoaded", () => {

    // =====================================
    // 1. CART STORAGE
    // =====================================

    function getCart() {
        try {
            return JSON.parse(localStorage.getItem("cart")) || [];
        } catch (error) {
            return [];
        }
    }

    let cart = getCart();

    // Update cart count wherever the count element exists
    function updateCartCount() {
        cart = getCart();

        const countElements = document.querySelectorAll("#count");

        countElements.forEach(element => {
            element.textContent = cart.length;
        });
    }

    updateCartCount();


    // =====================================
    // 2. ADD PRODUCT TO CART
    // =====================================

    function addToCart(item) {

        if (!item || !item.name || !item.price || !item.image) {
            alert("Unable to add this product. Product information is missing.");
            return;
        }

        cart = getCart();

        cart.push(item);

        localStorage.setItem("cart", JSON.stringify(cart));

        updateCartCount();

        alert(item.name + " has been added to your cart!");
    }


    // =====================================
    // 3. SIZE SELECTORS
    // =====================================

    // Add a size selector to every product card so customers can
    // choose a size without opening the product details page.
    const sizeStyle = document.createElement("style");
    sizeStyle.textContent = `
        .product-size, .detail-product-size {
            display: block;
            width: 100%;
            max-width: 180px;
            box-sizing: border-box;
            margin: 10px 0;
            padding: 9px 10px;
            border: 1px solid #c9c9c9;
            border-radius: 6px;
            background: #fff;
            color: #222;
            font: inherit;
            cursor: pointer;
        }
        .product-size:focus, .detail-product-size:focus {
            outline: 2px solid #333;
            outline-offset: 2px;
        }
    `;
    document.head.appendChild(sizeStyle);

    function createSizeSelector(className) {
        const selector = document.createElement("select");
        selector.className = className;
        selector.setAttribute("aria-label", "Choose clothing size");

        const placeholder = document.createElement("option");
        placeholder.value = "";
        placeholder.textContent = "Select size";
        placeholder.selected = true;
        placeholder.disabled = true;
        selector.appendChild(placeholder);

        ["S", "M", "L", "XL", "XXL"].forEach(size => {
            const option = document.createElement("option");
            option.value = size;
            option.textContent = size;
            selector.appendChild(option);
        });

        return selector;
    }

    // Category/shop pages: insert the selector into each product card.
    document.querySelectorAll(".product-card").forEach(card => {
        if (!card.querySelector(".product-size")) {
            const selector = createSizeSelector("product-size");
            const priceAndButton = card.querySelector(".dollar");
            if (priceAndButton) {
                card.insertBefore(selector, priceAndButton);
            } else {
                card.appendChild(selector);
            }
        }
    });

    // Product details page: also require a size when adding from there.
    const detailsContainerForSize = document.querySelector(".clothes-container");
    if (detailsContainerForSize && !detailsContainerForSize.querySelector(".detail-product-size")) {
        const selector = createSizeSelector("detail-product-size");
        const detailAddButton = detailsContainerForSize.querySelector(".add-to-cart");
        if (detailAddButton) {
            detailAddButton.parentNode.insertBefore(selector, detailAddButton);
        } else {
            detailsContainerForSize.querySelector(".clothe-details")?.appendChild(selector);
        }
    }


    // =====================================
    // 4. ADD TO CART BUTTONS
    // =====================================

    const addButtons = document.querySelectorAll(".add-to-cart");

    addButtons.forEach(button => {

        button.addEventListener("click", event => {

            event.preventDefault();
            event.stopPropagation();

            // Product detail page
            const detailsContainer = button.closest(".clothes-container");

            if (detailsContainer) {

                const sizeSelector = detailsContainer.querySelector(".detail-product-size");
                const selectedSize = sizeSelector ? sizeSelector.value : "";

                if (!selectedSize) {
                    alert("Please select a size before adding this product to your cart.");
                    sizeSelector?.focus();
                    return;
                }

                const item = {
                    name: detailsContainer.querySelector(".clothe-title")?.textContent.trim(),
                    price: detailsContainer.querySelector(".price")?.textContent.trim(),
                    image: detailsContainer.querySelector(".clothes-img")?.src,
                    size: selectedSize
                };

                addToCart(item);
                return;
            }

            // Product category pages
            const card = button.closest(".product-card");

            if (!card) {
                return;
            }

            const sizeSelector = card.querySelector(".product-size");
            const selectedSize = sizeSelector ? sizeSelector.value : "";

            if (!selectedSize) {
                alert("Please select a size before adding this product to your cart.");
                sizeSelector?.focus();
                return;
            }

           const item = {
    productId: card.dataset.productId,
    name: card.querySelector(".name")?.textContent.trim(),
    price: card.querySelector(".price")?.textContent.trim(),
    image: card.querySelector("img")?.src,
    size: selectedSize
};

            addToCart(item);

        });

    });


    // =====================================
    // 4. CLICK PRODUCT TO VIEW DETAILS
    // =====================================

    const productCards = document.querySelectorAll(".product-card");

    productCards.forEach(card => {

        card.addEventListener("click", event => {

            if (event.target.closest(".add-to-cart") || event.target.closest(".product-size")) {
                return;
            }

            const name = card.querySelector(".name")?.textContent.trim();
            const price = card.querySelector(".price")?.textContent.trim();
            const image = card.querySelector("img")?.src;

            if (!name || !price || !image) {
                return;
            }

            const selectedItem = {
                name: name,
                price: price,
                image: image
            };

            localStorage.setItem(
                "selectedItem",
                JSON.stringify(selectedItem)
            );

            window.location.href = "items.html";

        });

    });


    // =====================================
    // 5. DISPLAY SELECTED PRODUCT
    // =====================================

    const title = document.querySelector(".clothe-title");
    const productPrice = document.querySelector(".clothe-details .price");
    const productImage = document.querySelector(".clothes-img");

    if (title && productPrice && productImage) {

        const selectedItem = JSON.parse(
            localStorage.getItem("selectedItem")
        );

        if (selectedItem) {

            title.textContent = selectedItem.name;
            productPrice.textContent = selectedItem.price;
            productImage.src = selectedItem.image;

        } else {
            title.textContent = "No product selected";
        }

    }


  // Sticky Navbar
const navbar = document.querySelector('.navbar');
const header = document.querySelector('.header');

const navHeight = navbar.getBoundingClientRect().height;

const stickyNav = function(entries) {
    const [entry] = entries;
    if (!entry.isIntersecting) navbar.classList.add('sticky');
    else navbar.classList.remove('sticky');
};

const headerObserver = new IntersectionObserver(stickyNav, {
    root: null,
    threshold: 0,
    rootMargin: `-${navHeight}px`,
});

headerObserver.observe(header);

});
