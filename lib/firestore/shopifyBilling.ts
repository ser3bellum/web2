import "server-only";
import { cache } from "react";
import { adminDb } from "@/lib/firebase/admin";
import type { ShopifyBillingShop } from "@/lib/integrations/shopify/appPricing";

export type ShopifyBillingAccount = ShopifyBillingShop & {
	provider: "shopify" | "stripe";
};

export function shopifyBillingAccountRef(workspaceId: string) {
	return adminDb.collection("shopify_billing_accounts").doc(workspaceId);
}

export const getShopifyBillingAccount = cache(
	async (workspaceId?: string | null) => {
		if (!workspaceId) return null;
		const snapshot = await shopifyBillingAccountRef(workspaceId).get();
		return snapshot.exists
			? { ...(snapshot.data() as ShopifyBillingAccount), workspaceId }
			: null;
	},
);
