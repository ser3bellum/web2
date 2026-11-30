import { getNango } from "@/lib/nango/server";

type ShopifyIdentityResponse = {
  errors?: { message: string }[];
  data?: {
    shop?: {
      id: string;
      myshopifyDomain: string;
    };
  };
};

export async function getShopIdentity(connectionId: string) {
  const nango = getNango();

  const result: { data: ShopifyIdentityResponse } =
    await nango.post({
      providerConfigKey: "shopify",
      connectionId,
      endpoint: "/admin/api/2026-10/graphql.json",
      data: {
        query: `
          query ShopifyIdentity {
            shop {
              id
              myshopifyDomain
            }
          }
        `,
      },
    });

  if (result.data?.errors?.length) {
    throw new Error("Shopify identity request failed");
  }

  const shop = result.data?.data?.shop;

  if (!shop?.id || !shop?.myshopifyDomain) {
    throw new Error("Missing Shopify store identity");
  }

  const shopId = shop.id.replace(
    /^gid:\/\/shopify\/Shop\//,
    ""
  );

  const shopDomain = shop.myshopifyDomain.toLowerCase();

  if (
    !/^\d+$/.test(shopId) ||
    !/^[a-z0-9-]+\.myshopify\.com$/.test(shopDomain)
  ) {
    throw new Error("Invalid Shopify store identity");
  }

  return {
    shopId,
    shopDomain,
  };
}