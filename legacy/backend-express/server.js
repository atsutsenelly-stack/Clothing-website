
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const axios = require("axios");
const products = require("./products");

dotenv.config();

const app = express();

app.use(cors()); // Development only
app.use(express.json());

app.get("/", (req, res) => {
    res.send("NellyShop backend is running!");
});

// Initialize Paystack payment using trusted product prices
app.post("/api/payments/initialize", async (req, res) => {
    try {
        const { email, items } = req.body;

        // Validate email
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({
                message: "Please provide a valid email address."
            });
        }

        // Validate cart items
        if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
            return res.status(400).json({
                message: "Your cart is empty or invalid."
            });
        }

        if (!process.env.PAYSTACK_SECRET_KEY) {
            return res.status(500).json({
                message: "Paystack is not configured."
            });
        }

        let totalAmount = 0;
        const orderItems = [];

        for (const item of items) {
            const { productId, quantity, size } = item;

            if (
                typeof productId !== "string" ||
                !Number.isInteger(quantity) ||
                quantity < 1 ||
                quantity > 20
            ) {
                return res.status(400).json({
                    message: "One or more cart items are invalid."
                });
            }

            // Find the product in the trusted backend catalogue
            const product = products.find(
                p => p.id === productId
            );

            if (!product) {
                return res.status(400).json({
                    message: `Product not found: ${productId}`
                });
            }

            const price = Number(product.priceGHS);

            if (!Number.isFinite(price) || price <= 0) {
                return res.status(500).json({
                    message: "A product has an invalid catalogue price."
                });
            }

            totalAmount += price * quantity;

            orderItems.push({
                productId: product.id,
                name: product.name,
                priceGHS: price,
                quantity,
                size: size || null
            });
        }

        // Convert Ghana cedis to pesewas
        const amountInPesewas = Math.round(totalAmount * 100);

        const response = await axios.post(
            "https://api.paystack.co/transaction/initialize",
            {
                email,
                amount: amountInPesewas,
                currency: "GHS",
                metadata: {
                    items: orderItems
                }
            },
            {
                headers: {
                    Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
                    "Content-Type": "application/json"
                }
            }
        );

        res.json({
            authorization_url: response.data.data.authorization_url,
            reference: response.data.data.reference,
            amount: totalAmount
        });

    } catch (error) {
        console.error(
            "Payment initialization failed:",
            error.response?.data || error.message
        );

        res.status(500).json({
            message: "Unable to initialize payment. Please try again."
        });
    }
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`NellyShop server running on port ${PORT}`);
});
