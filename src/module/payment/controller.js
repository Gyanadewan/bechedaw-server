import { getStripe, isStripeConfigured } from "../../config/stripe.js";
import { getProductByIdFromDB, updateProductInDB } from "../product/model.js";
import {
  createOrderInDB,
  createPaymentInDB,
  ensurePaymentIndexes,
  getOrderByStripeSessionId,
} from "./model.js";

function isValidProductId(id) {
  return typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id);
}

// Creates a Stripe Checkout Session for one listing. Auth (verifyToken)
// and buyer role (verifyBuyer) run before this handler; the price is
// always read from the MongoDB product document — any price fields in
// the request body are ignored.
export async function createCheckoutSession(req, res) {
  try {
    const listingId = req.body?.listingId;

    if (!isValidProductId(listingId)) {
      return res.status(400).json({ message: "Invalid Product ID" });
    }

    const product = await getProductByIdFromDB(listingId);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    if (product.status !== "active") {
      return res
        .status(409)
        .json({ message: "This product is not available for purchase." });
    }

    if (String(product.sellerId) === String(req.buyer.id)) {
      return res
        .status(403)
        .json({ message: "You cannot purchase your own listing." });
    }

    const unitAmount = Math.round(Number(product.price) * 100);
    if (!Number.isFinite(unitAmount) || unitAmount <= 0) {
      return res.status(400).json({ message: "Invalid product price." });
    }

    if (!isStripeConfigured()) {
      return res
        .status(500)
        .json({ message: "Payments are not configured on the server." });
    }

    const clientUrl = (process.env.CLIENT_URL || "http://localhost:3000").replace(
      /\/+$/,
      ""
    );

    const session = await getStripe().checkout.sessions.create(
      {
        mode: "payment",
        // `payment_method_types` was removed from Checkout Sessions in
        // current Stripe API versions; `allowed_payment_method_types`
        // is the supported replacement for restricting to card.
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
                  ? { description: product.description.slice(0, 500) }
                  : {}),
                ...(product.imageUrl ? { images: [product.imageUrl] } : {}),
              },
            },
          },
        ],
        success_url: `${clientUrl}/payments/success?session_id={CHECKOUT_SESSION_ID}&listing_id=${product._id}`,
        cancel_url: `${clientUrl}/payments/cancel?listing_id=${product._id}`,
        // Carried into the webhook (which has no auth context) so the
        // paid order can be recorded against the right listing/buyer.
        metadata: {
          listingId: String(product._id),
          buyerId: String(req.buyer.id),
          sellerId: String(product.sellerId || ""),
        },
      },
      // Double-clicks / retries with the same buyer+listing resolve to
      // the same Stripe session instead of creating duplicates.
      { idempotencyKey: `bechedaw-checkout-${product._id}-${req.buyer.id}` }
    );

    res.status(201).json({
      success: true,
      id: session.id,
      url: session.url,
    });
  } catch (error) {
    console.error("Failed to create Stripe Checkout Session:", error.message);
    res.status(500).json({ message: "Failed to start Stripe Checkout" });
  }
}

// Records a paid Checkout Session as an order + payment record and
// marks the product sold. Idempotent: a redelivered event (same
// Checkout Session id) is acknowledged without writing duplicates.
async function recordCompletedCheckout(event, session) {
  if (session.payment_status !== "paid") {
    return;
  }

  const listingId = session.metadata?.listingId;
  if (!isValidProductId(listingId)) {
    console.error("Webhook session missing valid listingId metadata:", session.id);
    return;
  }

  await ensurePaymentIndexes();

  const existing = await getOrderByStripeSessionId(session.id);
  if (existing) {
    return;
  }

  const product = await getProductByIdFromDB(listingId);
  const now = new Date();
  const total = (Number(session.amount_total) || 0) / 100;

  const orderData = {
    listingId: String(listingId),
    productId: String(listingId),
    title: product?.title || "BecheDaw listing",
    buyerId: session.metadata?.buyerId ? String(session.metadata.buyerId) : "",
    buyerEmail:
      session.customer_details?.email || session.customer_email || "",
    sellerId: product?.sellerId
      ? String(product.sellerId)
      : String(session.metadata?.sellerId || ""),
    sellerEmail: product?.sellerEmail || "",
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

  let orderResult;
  try {
    orderResult = await createOrderInDB(orderData);
  } catch (error) {
    // Unique-index violation: a concurrent delivery already won.
    if (error.code === 11000) {
      return;
    }
    throw error;
  }

  await createPaymentInDB({
    orderId: orderResult.insertedId,
    listingId: String(listingId),
    buyerId: orderData.buyerId,
    sellerId: orderData.sellerId,
    amount: total,
    currency: orderData.currency,
    status: "paid",
    stripeCheckoutSessionId: session.id,
    stripePaymentIntentId: orderData.stripePaymentIntentId,
    stripeEventId: event.id,
    stripeEventType: event.type,
    createdAt: now,
    updatedAt: now,
  });

  if (product) {
    await updateProductInDB(listingId, { status: "sold", updatedAt: now });
  }
}

// Stripe webhook endpoint. The route is mounted with a raw body parser
// (see `src/app.js`) because signature verification needs the exact
// bytes Stripe sent — parsed JSON cannot be re-serialized for this.
export async function handleStripeWebhook(req, res) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return res
      .status(500)
      .json({ message: "Stripe webhook is not configured on the server." });
  }

  let event;
  try {
    event = getStripe().webhooks.constructEvent(
      req.body,
      req.headers["stripe-signature"],
      webhookSecret
    );
  } catch (error) {
    console.error("Stripe webhook signature verification failed:", error.message);
    return res.status(400).json({ message: "Invalid webhook signature" });
  }

  try {
    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      await recordCompletedCheckout(event, event.data.object);
    }
    res.status(200).json({ received: true });
  } catch (error) {
    // 500 makes Stripe retry delivery; recording is idempotent, so a
    // retry after a partial failure cannot create duplicate orders.
    console.error("Failed to process Stripe webhook:", error.message);
    res.status(500).json({ message: "Failed to process webhook" });
  }
}
