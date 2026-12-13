import "server-only";
import { createHash } from "node:crypto";
import { adminDb } from "@/lib/firebase/admin";
import { billingToken, ReconnectRequired } from "./billingToken";
import { getShopifyOAuthConfig, PRODUCTION_ORIGIN } from "./oauthConfig";

export const SHOPIFY_INSTALLATION_COOKIE = "sb_shopify_installation";

export function hasShopifyInstallationCookie(value?: string): value is string {
	return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

export type ShopifyBillingShop = {
	shopId: string;
	shopDomain: string;
	storeHandle: string;
};

type LinkedShop = ShopifyBillingShop & { workspaceId: string };

// Correlate returns with the original workspace without putting IDs in the URL.
// This marker never authorizes access.
export function billingMarker(shop: LinkedShop) {
	return createHash("sha256")
		.update(JSON.stringify([shop.workspaceId, shop.shopId, shop.shopDomain]))
		.digest("base64url");
}

export const plan = {
	name: "Ser3bellum",
	amount: 15,
	currencyCode: "USD",
	interval: "EVERY_30_DAYS",
	trialDays: 60,
};

export function billingMode(shop: LinkedShop) {
	const origin = getShopifyOAuthConfig()?.origin;
	const mode = process.env.SHOPIFY_BILLING_MODE ?? "test";
	const testShop = shop.shopDomain === "ser3bellum-billing-test.myshopify.com";
	if (!origin || !process.env.SHOPIFY_APP_ORIGIN) return null;
	if (mode === "live" && origin === PRODUCTION_ORIGIN && !testShop)
		return "live";
	if (mode === "test" && origin !== PRODUCTION_ORIGIN && testShop)
		return "test";
	return null;
}

async function adminRequest<T>(
	shop: LinkedShop,
	query: string,
	variables?: object,
) {
	const token = await billingToken(shop);
	const response = await fetch(
		`https://${shop.shopDomain}/admin/api/2026-10/graphql.json`,
		{
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"X-Shopify-Access-Token": token,
			},
			body: JSON.stringify({ query, variables }),
			cache: "no-store",
			redirect: "error",
			signal: AbortSignal.timeout(8000),
		},
	);
	if (response.status === 401) throw new ReconnectRequired();
	if (!response.ok) throw new Error("Shopify billing request failed");
	const payload = (await response.json()) as { data?: T; errors?: unknown[] };
	if (!payload.data || payload.errors?.length)
		throw new Error("Invalid Shopify billing response");
	return payload.data;
}

type Subscription = {
	status: string;
	test: boolean;
	lineItems: {
		plan: {
			pricingDetails: {
				__typename: string;
				interval?: string;
				price?: { amount: string; currencyCode: string };
			};
		};
	}[];
};

export async function getShopifySubscription(shop: LinkedShop) {
	const id = /^gid:\/\/shopify\/Shop\/(\d+)$/.exec(shop.shopId)?.[1];
	if (!id || !shop.workspaceId)
		throw new Error("Missing Shopify billing identity");
	const link = await adminDb.collection("shopify_billing_shops").doc(id).get();
	if (link.get("workspaceId") !== shop.workspaceId)
		throw new Error("Shopify workspace mismatch");
	const data = await adminRequest<{
		shop: { id: string; myshopifyDomain: string };
		currentAppInstallation: { activeSubscriptions: Subscription[] };
	}>(
		shop,
		`query Billing {
			shop { id myshopifyDomain }
			currentAppInstallation {
				activeSubscriptions {
					status
					test
					lineItems {
						plan {
							pricingDetails {
								__typename
								... on AppRecurringPricing { interval price { amount currencyCode } }
							}
						}
					}
				}
			}
		}`,
	);
	const subscriptions = data.currentAppInstallation?.activeSubscriptions;
	if (
		data.shop?.id !== shop.shopId ||
		data.shop.myshopifyDomain !== shop.shopDomain ||
		!Array.isArray(subscriptions)
	)
		throw new Error("Unverified Shopify installation");
	if (
		subscriptions.every((sub) =>
			["DECLINED", "EXPIRED", "CANCELLED"].includes(sub.status),
		)
	)
		return null;
	const mode = billingMode(shop);
	if (!mode) throw new Error("Shopify billing unavailable");
	const match = subscriptions.find((sub) => {
		const pricing = sub.lineItems[0]?.plan.pricingDetails;
		return (
			sub.status === "ACTIVE" &&
			sub.test === (mode === "test") &&
			sub.lineItems.length === 1 &&
			pricing?.__typename === "AppRecurringPricing" &&
			pricing.interval === plan.interval &&
			pricing.price?.currencyCode === plan.currencyCode &&
			Number(pricing.price.amount) === plan.amount
		);
	});
	if (!match) throw new Error("Unexpected active Shopify plan");
	return match;
}

export async function startApproval(shop: LinkedShop) {
	const config = getShopifyOAuthConfig();
	const mode = billingMode(shop);
	if (!config || !mode) throw new Error("Shopify billing unavailable");
	if (await getShopifySubscription(shop)) return "/dashboard";
	const { name, amount, currencyCode, interval, trialDays } = plan;
	const { appSubscriptionCreate: result } = await adminRequest<{
		appSubscriptionCreate: {
			confirmationUrl: string | null;
			userErrors: unknown[];
		};
	}>(
		shop,
		`mutation Subscribe($name: String!, $returnUrl: URL!, $trialDays: Int!, $test: Boolean!, $items: [AppSubscriptionLineItemInput!]!) {
			appSubscriptionCreate(
				name: $name, returnUrl: $returnUrl, trialDays: $trialDays, test: $test, lineItems: $items
			) {
				confirmationUrl
				userErrors { field message }
			}
		}`,
		{
			name,
			trialDays,
			test: mode === "test",
			returnUrl: new URL(
				`/shopify/billing?approval=returned&context=${billingMarker(shop)}`,
				config.origin,
			).href,
			items: [
				{
					plan: {
						appRecurringPricingDetails: {
							price: { amount, currencyCode },
							interval,
						},
					},
				},
			],
		},
	);
	const url = result.confirmationUrl && URL.parse(result.confirmationUrl);
	if (
		result.userErrors.length ||
		!url ||
		url.protocol !== "https:" ||
		!["admin.shopify.com", shop.shopDomain].includes(url.host) ||
		url.username ||
		url.password
	)
		throw new Error("Shopify approval unavailable");
	return url.href;
}
