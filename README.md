# Cyluxe Boutique

A responsive store for hair products and wig tools, with a local demo storefront, inventory and order workspace, and a Cloudflare Worker + D1 foundation.

## Local demo

```sh
npm install
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`). When the local API is running with a payment method set up (for example the Paystack test keys), the site uses it: orders and customer accounts are saved in the local database, and `/admin` asks for `ADMIN_PASSWORD` from `.dev.vars`. Otherwise it falls back to a demo whose orders stay in this browser.

## Customer accounts

Customers can create an account at `/account`, or track an order at `/track` with the order number and their email or phone. Unpaid orders are cancelled at once. For paid orders the customer sends a request, which you answer in the admin; refunds are sent from the Paystack dashboard, then marked as refunded. The site sends no emails, so a forgotten password is handled under **Customers > New password link**. Password checks use PBKDF2, which may need more CPU time than the Workers free plan allows, so test sign-in after deploying.

## Cloudflare setup

1. Create a D1 database with `npx wrangler d1 create cyluxe-store` and replace `REPLACE_WITH_D1_DATABASE_ID` in `wrangler.toml` with its ID.
2. Apply the schema and starter products with `npx wrangler d1 migrations apply cyluxe-store --remote`.
3. Configure the admin credentials as Worker secrets: `npx wrangler secret put ADMIN_PASSWORD` and `npx wrangler secret put SESSION_SECRET`. Use a unique admin password and a random session secret of at least 32 bytes.
4. Configure the bank account values (`BANK_NAME`, `BANK_ACCOUNT_NAME`, `BANK_ACCOUNT_NUMBER`) as Worker secrets/variables. These account details are returned to customers after checkout.
5. Deploy with `npm run deploy`.

For local Worker development, copy `.dev.vars.example` to `.dev.vars`, set local values, apply the migration with `npx wrangler d1 migrations apply cyluxe-store --local`, then run `npx wrangler dev --port 8787` alongside `npm run dev`.

The Cloudflare account ID is set in `wrangler.toml`. The D1 database ID and merchant-specific payment configuration still need to be supplied before deployment.

## Payments

- **Bank transfer:** enabled only after all three bank details are configured. Orders remain pending until an admin checks the bank statement and selects **Verify transfer**. Verification is idempotent and decrements inventory once.
- **Paystack:** `PAYSTACK_PUBLIC_KEY` is in `wrangler.toml`. Put `PAYSTACK_SECRET_KEY` in `.dev.vars` locally, and use `npx wrangler secret put PAYSTACK_SECRET_KEY` for the live Worker. Both keys must be test or both live. In the Paystack dashboard, set the webhook URL to `https://YOUR-DOMAIN/api/payments/paystack/webhook`. The Worker asks Paystack to confirm the amount before marking an order paid.
- **Interswitch:** set `INTERSWITCH_MERCHANT_CODE` and `INTERSWITCH_PAY_ITEM_ID`; `INTERSWITCH_MODE` defaults to `TEST`. Checkout redirects to Interswitch, then the Worker re-queries the transaction and checks the confirmed amount before marking the order paid. Browser redirect data alone is never trusted.
- **OPay, card, transfer and USSD:** all go through Paystack. OPay is part of Paystack's Bank channel. Switch on each channel in the Paystack dashboard under Settings > Preferences.

Keep credentials out of source control. Configure production values in Cloudflare Worker secrets/variables, not the browser bundle. Test provider transactions in their sandbox before switching to live mode.