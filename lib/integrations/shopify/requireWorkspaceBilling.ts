import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getShopifyBillingAccount } from "@/lib/firestore/shopifyBilling";
import { getShopifySubscription } from "./appPricing";

// The dashboard and its layout can render concurrently. Check before loading
// dashboard data and share the result only within this server render.
export const requireWorkspaceBilling = cache(async (workspaceId?: string) => {
	const account = await getShopifyBillingAccount(workspaceId);
	if (account?.provider === "shopify") {
		const subscription = await getShopifySubscription(account).catch(() => {
			console.error("SHOPIFY_BILLING_STATUS_FAILED");
			return null;
		});
		if (!subscription) redirect("/shopify/billing");
	}
	return account;
});
