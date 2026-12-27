# Feen storefront

This Next.js app renders Feen stores. Muse is registered in `storefront/templates/index.ts`. Each template receives the published store catalog and shares the storefront analytics provider and cart client.

Use the launcher in the sibling `feen-web` workspace to start the manager, API and storefront together. The default API is `http://127.0.0.1:4100`. For independent development, set `FEEN_API_URL` if the API uses a different address, then run `npm run dev -- --hostname 127.0.0.1 --port 3001`.

- `http://muse-beauty.localhost:3001` loads Muse Beauty.
- `http://petal-studio.localhost:3001` loads Petal Studio.
- Loopback hosts without a tenant label load the Muse Beauty local preview.
- `FEEN_ROOT_DOMAIN` defaults to `getfeen.com`. Other hostnames are resolved through the API's verified custom domain table.

The API must be running and seeded for the storefront to render. Optional visitor tracking is controlled from the storefront footer. Cart data is persisted by the API and scoped to the current store.
# feen-storefront
# feen-storefront
