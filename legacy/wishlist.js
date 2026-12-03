
document.addEventListener("DOMContentLoaded", () => {

    // Get saved wishlist
    function getWishlist() {
        return JSON.parse(localStorage.getItem("wishlist")) || [];
    }

    // Save wishlist
    function saveWishlist(wishlist) {
        localStorage.setItem("wishlist", JSON.stringify(wishlist));
        updateWishlistCount();
    }

    // Update wishlist count in navbar
    function updateWishlistCount() {
        const count = document.getElementById("wishlist-count");

        if (count) {
            count.textContent = getWishlist().length;
        }
    }

    // Add heart buttons to product cards
    const productCards = document.querySelectorAll(".product-card");

    productCards.forEach(card => {

        const nameElement = card.querySelector(".name");
        const priceElement = card.querySelector(".price");
        const imageElement = card.querySelector("img");

        if (!nameElement || !priceElement || !imageElement) return;

        const name = nameElement.textContent.trim();
        const price = priceElement.textContent.trim();
        const image = imageElement.src;

        // Create product information
        const product = { name, price, image };

        // Create heart button
        const heartButton = document.createElement("button");

        heartButton.className = "wishlist-btn";
        heartButton.type = "button";
        heartButton.textContent = "♡";
        heartButton.setAttribute("aria-label", "Add to wishlist");

        // Position button inside product card
        card.appendChild(heartButton);

        // Check if product is already saved
        function updateHeart() {
            const wishlist = getWishlist();

            const exists = wishlist.some(item =>
                item.name === product.name &&
                item.image === product.image
            );

            heartButton.textContent = exists ? "♥" : "♡";
            heartButton.classList.toggle("active", exists);
            heartButton.setAttribute(
                "aria-label",
                exists ? "Remove from wishlist" : "Add to wishlist"
            );
        }

        updateHeart();

        // Add or remove product
        heartButton.addEventListener("click", event => {

            event.preventDefault();
            event.stopPropagation();

            let wishlist = getWishlist();

            const exists = wishlist.some(item =>
                item.name === product.name &&
                item.image === product.image
            );

            if (exists) {
                wishlist = wishlist.filter(item =>
                    !(
                        item.name === product.name &&
                        item.image === product.image
                    )
                );
            } else {
                wishlist.push(product);
            }

            saveWishlist(wishlist);
            updateHeart();

        });

    });

    // Display wishlist products on wishlist page
    const wishlistContainer =
        document.getElementById("wishlistContainer");

    if (wishlistContainer) {

        function displayWishlist() {

            const wishlist = getWishlist();

            wishlistContainer.innerHTML = "";

            const emptyMessage =
                document.getElementById("emptyWishlist");

            if (wishlist.length === 0) {
                emptyMessage.style.display = "block";
                return;
            }

            emptyMessage.style.display = "none";

            wishlist.forEach((product, index) => {

                const card = document.createElement("div");
                card.className = "wishlist-item";

                const image = document.createElement("img");
                image.src = product.image;
                image.alt = product.name;

                const details = document.createElement("div");
                details.className = "wishlist-details";

                const title = document.createElement("h3");
                title.textContent = product.name;

                const price = document.createElement("p");
                price.textContent = product.price;

                const removeButton = document.createElement("button");
                removeButton.textContent = "Remove";
                removeButton.className = "remove-wishlist";

                removeButton.addEventListener("click", () => {

                    const updatedWishlist = getWishlist();
                    updatedWishlist.splice(index, 1);

                    saveWishlist(updatedWishlist);
                    displayWishlist();

                });

                details.append(title, price, removeButton);
                card.append(image, details);

                wishlistContainer.appendChild(card);

            });

        }

        displayWishlist();
    }

    updateWishlistCount();

});
