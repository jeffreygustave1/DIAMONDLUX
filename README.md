# DiamondLux

DiamondLux is a responsive fashion storefront deployed on Cloudflare Pages at https://diamondlux.pages.dev.

## Architecture

- Static storefront in `index.html`.
- Cloudflare Pages Functions under `functions/api/`.
- Cloudflare D1 binding `DB` backed by the `diamondlux-orders` database.
- Shopping bag persisted in the visitor's browser; orders stored in D1.
- Stripe-hosted Checkout for one-time card payments, with cash on delivery retained as an alternative.
- Stripe webhook endpoint: `POST /api/stripe-webhook`.
- Private order dashboard: `/admin.html`.

## Payments

The Stripe integration is configured for the existing **DIAMOND LOUNGE** Stripe merchant account in live mode.

- `POST /api/card-checkout` validates the catalog, stores an idempotent order, and creates a hosted Checkout Session.
- `GET /api/order-confirmation` verifies the Checkout Session with Stripe before showing the customer a paid/pending state.
- `POST /api/stripe-webhook` verifies Stripe signatures and updates order status from the latest Checkout Session state.
- Stripe Checkout Sessions use server-calculated prices; browser-submitted prices are never trusted.
- The D1 schema includes stable request keys, Checkout Session references, payment-intent references, confirmation tokens, and processed webhook event IDs.

### Required Cloudflare secret

Before card payments can run, add this secret to the Cloudflare Pages project `diamondlux` in both Production and Preview environments:

- Name: `STRIPE_SECRET_KEY`
- Type: Secret
- Value: a live restricted secret key from the DIAMOND LOUNGE Stripe account with permission to create and retrieve Checkout Sessions.

The live Stripe webhook endpoint has been registered at:

`https://diamondlux.pages.dev/api/stripe-webhook`

Its signing secret is stored in Cloudflare as `STRIPE_WEBHOOK_SECRET`. Never put either secret in GitHub or browser code.

## Current features

- Responsive storefront with five product cards, collection filters, and representative photography. Clothing sizes are limited to Small, Medium, and Large; footwear uses shoe sizing and eyewear is one size.
- Persistent shopping bag with quantity controls and server-calculated subtotal/shipping.
- Checkout form with customer and delivery details.
- Secure hosted Stripe card checkout (pending the `STRIPE_SECRET_KEY` secret).
- Cash-on-delivery order intake.
- Customer order tracking.
- Private order dashboard at `/admin.html`.

## Launch limitations

- Displayed prices are starter prices and must be approved before taking real orders.
- Product photographs are representative Pexels stock photos, not verified photos of DiamondLux inventory. Final product photography and actual stock must be supplied or approved.
- No inventory synchronization, customer accounts, automated email receipts, or shipping-label integration yet.
- Card payments are configured against a live merchant account. Do not advertise card checkout until the live secret key is installed and a real end-to-end test payment/refund is completed.

## Deployment

Cloudflare Pages project: `diamondlux`, connected to GitHub repository `jeffreygustave1/DIAMONDLUX` on branch `main`. Wrangler configuration is in `wrangler.toml`.
