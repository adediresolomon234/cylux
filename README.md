# Cyluxe Boutique

A responsive store for hair products and wig tools, with a local demo storefront, inventory and order workspace, and a Cloudflare Worker + D1 foundation.

## Local demo

```sh
npm install
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`). In development, the Admin button opens a demo workspace; enter `demo` if prompted. Demo inventory, orders and checkout are saved in this browser only. They do not charge a payment method or create live orders.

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
- **Interswitch:** set `INTERSWITCH_MERCHANT_CODE` and `INTERSWITCH_PAY_ITEM_ID`; `INTERSWITCH_MODE` defaults to `TEST`. Checkout redirects to Interswitch, then the Worker re-queries the transaction and checks the confirmed amount before marking the order paid. Browser redirect data alone is never trusted.
- **OPay:** intentionally disabled. OPay's published onboarding requires a business account and provider-selected endpoints/credentials; those integration details are not included here. Do not accept OPay orders until OPay supplies the merchant-specific API details and the adapter is completed.

Keep credentials out of source control. Configure production values in Cloudflare Worker secrets/variables, not the browser bundle. Test provider transactions in their sandbox before switching to live mode.