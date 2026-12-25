import Stripe from "stripe";

// Lazily-created Stripe client (mirrors the lazy MongoDB connection in
// `./db.js`). The secret key is never hardcoded — it comes from
// `STRIPE_SECRET_KEY` (use a test-mode `sk_test_...` key locally).
// Callers check `isStripeConfigured()` first so a missing key returns
// a clear "payments not configured" error instead of a stack trace.
let stripeClient;

export function isStripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

export function getStripe() {
  if (!stripeClient) {
    // The placeholder keeps webhook signature verification (pure
    // HMAC, no API key needed) working before keys are configured;
    // real API calls are guarded by `isStripeConfigured()` checks.
    stripeClient = new Stripe(
      process.env.STRIPE_SECRET_KEY || "sk_test_not_configured"
    );
  }
  return stripeClient;
}
