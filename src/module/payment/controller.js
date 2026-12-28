
import { createHash } from "node:crypto";
import { getStripe, isStripeConfigured } from "../../config/stripe.js";
import {
  getProductByIdFromDB,
  updateProductInDB,
} from "../product/model.js";
import {
  createOrderInDB,
  createPaymentInDB,
  ensurePaymentIndexes,
  getOrderByStripeSessionId,
  getPaymentByStripeSessionId,
} from "./model.js";

function isValidProductId(id) {
  return typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id);
}

// Create Stripe Checkout Session
export async function createCheckoutSession(req, res) {
  try {
    const listingId = req.body?.listingId;

    if (!isValidProductId(listingId)) {
      return res.status(400).json({
        message: "Invalid Product ID",
      });
    }

    const product = await getProductByIdFromDB(listingId);

    if (!product) {
      return res.status(404).json({
        message: "Product not found",
      });
    }

    // API-created products are stamped "active"; pre-existing
    // catalogue products use "available". Both mean purchasable
    // (e.g. "sold" does not).
    if (product.status !== "active" && product.status !== "available") {
      return res.status(409).json({
        message: "This product is not available for purchase.",
      });
    }

    if (String(product.sellerId) === String(req.buyer.id)) {
      return res.status(403).json({
        message: "You cannot purchase your own listing.",
      });
    }

    const unitAmount = Math.round(Number(product.price) * 100);

    if (!Number.isFinite(unitAmount) || unitAmount <= 0) {
      return res.status(400).json({
        message: "Invalid product price.",
      });
    }

    if (!isStripeConfigured()) {
      return res.status(500).json({
        message: "Payments are not configured on the server.",
      });
    }

    const clientUrl = (
      process.env.CLIENT_URL || "http://localhost:3000"
    ).replace(/\/+$/, "");

    // Idempotency key scoped to this exact purchase intent: identical
    // retries (double-clicks) reuse the same Stripe session, but if
    // the product/URLs change, the key changes too. A buyer+product
    // only key would make Stripe reject the request with
    // StripeIdempotencyError ("keys can only be used with the same
    // parameters") for 24h after any such change.
    const intentSignature = createHash("sha256")
      .update(
        [
          product.title || "",
          (product.description || "").slice(0, 500),
          product.imageUrl || "",
          unitAmount,
          clientUrl,
          String(product._id),
        ].join("|")
      )
      .digest("hex")
      .slice(0, 16);

    const session = await getStripe().checkout.sessions.create(
      {
        mode: "payment",
        allowed_payment_method_types: ["card"],

        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: unitAmount,
              product_data: {
                name: product.title,
                ...(product.description
                  ? {
                      description: product.description.slice(0, 500),
                    }
                  : {}),
                ...(product.imageUrl
                  ? { images: [product.imageUrl] }
                  : {}),
              },
            },
          },
        ],

        success_url:
          `${clientUrl}/payments/success` +
          `?session_id={CHECKOUT_SESSION_ID}&listing_id=${product._id}`,

        cancel_url:
          `${clientUrl}/payments/cancel?listing_id=${product._id}`,

        metadata: {
          listingId: String(product._id),
          buyerId: String(req.buyer.id),
          sellerId: String(product.sellerId || ""),
        },
      },
      {
        idempotencyKey: `bechedaw-checkout-${product._id}-${req.buyer.id}-${intentSignature}`,
      }
    );

    return res.status(201).json({
      success: true,
      id: session.id,
      url: session.url,
    });
  } catch (error) {
    console.error("Failed to create Stripe Checkout Session:", error);

    return res.status(500).json({
      message: "Failed to start Stripe Checkout",
    });
  }
}

// Save verified payment and order. Only the confirmation API calls
// this (no-webhook flow): the success page confirms the Stripe
// session server-side right after the buyer returns from Checkout.
async function recordCompletedCheckout(event, session) {
  if (session.payment_status !== "paid") {
    throw new Error("Stripe payment is not completed.");
  }

  const listingId = session.metadata?.listingId;
  const buyerId = session.metadata?.buyerId;

  if (!isValidProductId(listingId) || !buyerId) {
    throw new Error("Invalid payment metadata.");
  }

  await ensurePaymentIndexes();

  const product = await getProductByIdFromDB(listingId);

  if (!product) {
    throw new Error("Purchased product no longer exists.");
  }

  // The product document is the source of truth for the seller (and
  // is what the order records); only reject when the session metadata
  // names a different seller, so a legacy session without sellerId
  // metadata cannot lose a paid order entirely.
  if (
    session.metadata?.sellerId &&
    String(product.sellerId) !== String(session.metadata.sellerId)
  ) {
    throw new Error("Product seller does not match payment metadata.");
  }

  // Fall back to the session metadata (then "") so a legacy product
  // without sellerId never records the literal string "undefined".
  const sellerId = String(
    product.sellerId || session.metadata?.sellerId || ""
  );

  const now = new Date();
  const total = (Number(session.amount_total) || 0) / 100;

  if (total <= 0) {
    throw new Error("Invalid Stripe payment amount.");
  }

  let order = await getOrderByStripeSessionId(session.id);

  if (!order) {
    const orderData = {
      listingId: String(listingId),
      productId: String(listingId),

      title: product.title || "BecheDaw listing",
      imageUrl: product.imageUrl || "",

      buyerId: String(buyerId),
      buyerEmail:
        session.customer_details?.email ||
        session.customer_email ||
        "",

      sellerId,
      sellerEmail: product.sellerEmail || "",

      price: total,
      quantity: 1,
      total,
      totalAmount: total,

      currency: session.currency || "usd",

      status: "completed",
      paymentStatus: "paid",
      paid: true,

      stripeCheckoutSessionId: session.id,

      stripePaymentIntentId:
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : session.payment_intent?.id || null,

      stripeCustomerId:
        typeof session.customer === "string"
          ? session.customer
          : session.customer?.id || null,

      paymentMethodTypes: session.payment_method_types || [],

      createdAt: now,
      updatedAt: now,
    };

    try {
      const result = await createOrderInDB(orderData);

      order = {
        ...orderData,
        _id: result.insertedId,
      };
    } catch (error) {
      if (error.code !== 11000) {
        throw error;
      }

      order = await getOrderByStripeSessionId(session.id);

      if (!order) {
        throw error;
      }
    }
  }

  // Create payment record if it does not exist.
  const existingPayment = await getPaymentByStripeSessionId(session.id);

  if (!existingPayment) {
    try {
      await createPaymentInDB({
        orderId: order._id,

        listingId: String(listingId),
        buyerId: String(buyerId),
        sellerId,

        amount: total,
        currency: session.currency || "usd",

        status: "paid",

        stripeCheckoutSessionId: session.id,

        stripePaymentIntentId:
          typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.payment_intent?.id || null,

        stripeEventId: event.id,
        stripeEventType: event.type,

        createdAt: now,
        updatedAt: now,
      });
    } catch (error) {
      if (error.code !== 11000) {
        throw error;
      }
    }
  }

  // Mark the product sold after the order/payment records are saved.
  if (product.status !== "sold") {
    await updateProductInDB(listingId, {
      status: "sold",
      updatedAt: now,
    });
  }

  return order;
}

// Confirm payment without requiring a webhook.
export async function confirmCheckoutSession(req, res) {
  try {
    const sessionId = req.body?.sessionId;

    if (
      typeof sessionId !== "string" ||
      !sessionId.startsWith("cs_")
    ) {
      return res.status(400).json({
        message: "Invalid Checkout Session ID.",
      });
    }

    if (!isStripeConfigured()) {
      return res.status(500).json({
        message: "Payments are not configured on the server.",
      });
    }

    // Retrieve session directly from Stripe.
    const session = await getStripe().checkout.sessions.retrieve(
      sessionId
    );

    if (session.mode !== "payment") {
      return res.status(400).json({
        message: "Invalid payment session.",
      });
    }

    // Check that this session belongs to the logged-in buyer.
    if (
      String(session.metadata?.buyerId) !== String(req.buyer.id)
    ) {
      return res.status(403).json({
        message: "This payment does not belong to you.",
      });
    }

    if (session.payment_status !== "paid") {
      return res.status(409).json({
        message: "Payment has not been completed.",
      });
    }

    const order = await recordCompletedCheckout(
      {
        id: `success-page-${session.id}`,
        type: "checkout.session.confirmed",
      },
      session
    );

    return res.status(200).json({
      success: true,
      message: "Payment confirmed successfully.",
      data: {
        orderId: String(order._id),
      },
    });
  } catch (error) {
    console.error("Checkout confirmation failed:", error);

    return res.status(500).json({
      message: "Could not confirm payment.",
    });
  }
}

