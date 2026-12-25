import { getDB } from "../../config/db.js";

// Orders/payments are written only from the verified Stripe webhook
// (never from Checkout Session creation), so the dashboards that read
// `orders` directly from MongoDB show the same records created here.

function ordersCollection() {
  return getDB().collection("orders");
}

function paymentsCollection() {
  return getDB().collection("payments");
}

let indexesPromise;

// Stripe may deliver the same event more than once (retries, or
// `checkout.session.completed` plus the async-payment follow-up).
// Unique indexes on the Checkout Session id make duplicate order /
// payment records impossible even under concurrent deliveries.
export function ensurePaymentIndexes() {
  if (!indexesPromise) {
    indexesPromise = Promise.all([
      ordersCollection().createIndex(
        { stripeCheckoutSessionId: 1 },
        { unique: true, sparse: true }
      ),
      paymentsCollection().createIndex(
        { stripeCheckoutSessionId: 1 },
        { unique: true, sparse: true }
      ),
    ]);
  }
  return indexesPromise;
}

export function getOrderByStripeSessionId(sessionId) {
  return ordersCollection().findOne({ stripeCheckoutSessionId: sessionId });
}

export function createOrderInDB(orderData) {
  return ordersCollection().insertOne(orderData);
}

export function createPaymentInDB(paymentData) {
  return paymentsCollection().insertOne(paymentData);
}
