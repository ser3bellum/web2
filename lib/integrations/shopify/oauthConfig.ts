import "server-only";

export const PRODUCTION_ORIGIN = "https://app.ser3bellum.com";
const PRODUCTION_CLIENT_ID = "f30786d62e574ac4ad4747b7841ebc4e";

export function getShopifyOAuthConfig() {
  const clientSecret = process.env.SHOPIFY_CLIENT_SECRET;
  const clientId = process.env.SHOPIFY_CLIENT_ID ?? PRODUCTION_CLIENT_ID;
  const origin = URL.parse(process.env.SHOPIFY_APP_ORIGIN ?? PRODUCTION_ORIGIN);

  if (
    !clientSecret ||
    !clientId ||
    !origin ||
    origin.protocol !== "https:" ||
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash
  ) {
    return null;
  }

  return { clientId, clientSecret, origin: origin.origin };
}
