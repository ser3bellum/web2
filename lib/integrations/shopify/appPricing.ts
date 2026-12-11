import "server-only";

export const SHOPIFY_INSTALLATION_COOKIE = "sb_shopify_installation";

export function hasShopifyInstallationCookie(value?: string): value is string {
	return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

export type ShopifyBillingShop = {
	shopId: string;
	shopDomain: string;
	storeHandle: string;
};

export function shopifyPricingUrl(storeHandle: string) {
	const appHandle = process.env.SHOPIFY_APP_HANDLE;
	const validHandle = /^[a-z0-9][a-z0-9-]*$/;
	if (
		!appHandle ||
		!validHandle.test(appHandle) ||
		!validHandle.test(storeHandle)
	) {
		throw new Error("Invalid Shopify pricing configuration");
	}
	return `https://admin.shopify.com/store/${storeHandle}/charges/${appHandle}/pricing_plans`;
}

export async function getShopifySubscription(shopId: string) {
	const partnerId = process.env.SHOPIFY_PARTNER_ID;
	const appId = process.env.SHOPIFY_APP_ID;
	const accessToken = process.env.SHOPIFY_PARTNER_ACCESS_TOKEN;

	if (
		!partnerId ||
		!/^\d+$/.test(partnerId) ||
		!appId ||
		!/^gid:\/\/shopify\/App\/\d+$/.test(appId) ||
		!accessToken ||
		!/^gid:\/\/shopify\/Shop\/\d+$/.test(shopId)
	) {
		throw new Error("Invalid Shopify Partner API configuration");
	}

	const response = await fetch(
		`https://partners.shopify.com/${partnerId}/api/2026-10/graphql.json`,
		{
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"X-Shopify-Access-Token": accessToken,
			},
			body: JSON.stringify({
				query: `query Billing($appId: ID!, $shopId: ID!) {
          activeSubscription(appId: $appId, shopId: $shopId) { billingPeriod }
        }`,
				variables: { appId, shopId },
			}),
			cache: "no-store",
			signal: AbortSignal.timeout(8000),
		},
	);
	if (!response.ok)
		throw new Error(`Shopify Partner API returned ${response.status}`);

	const payload = (await response.json()) as {
		data?: { activeSubscription?: { billingPeriod: string | null } | null };
		errors?: unknown[];
	};
	if (
		payload.errors?.length ||
		payload.data?.activeSubscription === undefined
	) {
		throw new Error("Shopify did not return subscription status");
	}

	return payload.data.activeSubscription;
}
