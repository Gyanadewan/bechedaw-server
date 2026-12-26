
import { getDB } from "../../config/db.js";

function ordersCollection() {
  return getDB().collection("orders");
}

function paymentsCollection() {
  return getDB().collection("payments");
}

let indexesPromise;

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
    ]).catch((error) => {
      indexesPromise = null;
      throw error;
    });
  }

  return indexesPromise;
}

export function getOrderByStripeSessionId(sessionId) {
  return ordersCollection().findOne({
    stripeCheckoutSessionId: sessionId,
  });
}

export function getPaymentByStripeSessionId(sessionId) {
  return paymentsCollection().findOne({
    stripeCheckoutSessionId: sessionId,
  });
}

export function createOrderInDB(orderData) {
  return ordersCollection().insertOne(orderData);
}

export function createPaymentInDB(paymentData) {
  return paymentsCollection().insertOne(paymentData);
}
