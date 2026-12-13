import { type NextRequest, NextResponse } from "next/server";
import { getUserCompanyContext } from "@/lib/data/getUserCompanyContext";
import { adminDb } from "@/lib/firebase/admin";
import {
	type ShopifyBillingAccount,
	shopifyBillingAccountRef,
} from "@/lib/firestore/shopifyBilling";
import {
	hasShopifyInstallationCookie,
	SHOPIFY_INSTALLATION_COOKIE,
} from "@/lib/integrations/shopify/appPricing";

import { getShopifyOAuthConfig } from "@/lib/integrations/shopify/oauthConfig";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
	const config = getShopifyOAuthConfig();
	if (!config)
		return NextResponse.json(
			{ error: "Invalid Shopify configuration" },
			{ status: 500 },
		);
	const session = req.cookies.get("__Host-sb_auth")?.value;
	if (!session) return NextResponse.redirect(new URL("/login", config.origin));

	const installationId = req.cookies.get(SHOPIFY_INSTALLATION_COOKIE)?.value;
	if (!hasShopifyInstallationCookie(installationId)) {
		return NextResponse.redirect(new URL("/dashboard", config.origin));
	}

	const context = await getUserCompanyContext(session).catch(
		(error: unknown) => {
			if (
				error &&
				typeof error === "object" &&
				"code" in error &&
				typeof error.code === "string" &&
				error.code.startsWith("auth/")
			)
				return null;
			throw error;
		},
	);
	if (!context) return NextResponse.redirect(new URL("/login", config.origin));
	const { uid, user, company } = context;
	if (!user || !company || company.ownerUid !== uid) {
		return NextResponse.json(
			{ error: "Sign in as the workspace owner to link Shopify." },
			{ status: 403 },
		);
	}

	const pendingRef = adminDb
		.collection("shopify_pending_installations")
		.doc(installationId);
	const accountRef = shopifyBillingAccountRef(company.id);
	const userRef = adminDb.collection("users").doc(uid);

	const outcome = await adminDb.runTransaction(async (transaction) => {
		const [pendingSnapshot, accountSnapshot, userSnapshot] = await Promise.all([
			transaction.get(pendingRef),
			transaction.get(accountRef),
			transaction.get(userRef),
		]);
		const installation = pendingSnapshot.data();
		const account = accountSnapshot.data() as ShopifyBillingAccount | undefined;
		if (
			!installation ||
			installation.status !== "pending_onboarding" ||
			!installation.expiresAt ||
			installation.expiresAt.toMillis() <= Date.now() ||
			!installation.shopId ||
			!installation.storeHandle
		) {
			return account ? "existing" : "expired";
		}

		const { shopId, shopDomain, storeHandle } = installation;
		const shopRef = adminDb
			.collection("shopify_billing_shops")
			.doc(shopId.split("/").pop());
		const shop = (await transaction.get(shopRef)).data();
		if (
			(shop && shop.workspaceId !== company.id) ||
			(account && account.shopId !== shopId)
		) {
			return "conflict";
		}

		const stripe = userSnapshot.data();
		const provider =
			account?.provider ??
			(stripe?.stripeCustomerId &&
			stripe?.stripeSubscriptionId &&
			stripe?.subscriptionStatus === "active"
				? "stripe"
				: "shopify");
		transaction.set(accountRef, { shopId, shopDomain, storeHandle, provider });
		if (provider === "shopify" && installation.billingToken) {
			transaction.set(
				adminDb.collection("shopify_billing_tokens").doc(shopRef.id),
				{
					token: installation.billingToken,
				},
			);
		}
		transaction.set(shopRef, { workspaceId: company.id });
		transaction.set(
			adminDb
				.collection("workspaces")
				.doc(company.id)
				.collection("shopify_authorizations")
				.doc(shopDomain),
			{
				shopId,
				shopDomain,
				scope: installation.scope ?? "",
				userId: uid,
				workspaceId: company.id,
				status: "authorized",
				authorizedAt: new Date(),
			},
			{ merge: true },
		);
		transaction.delete(pendingRef);
		return provider;
	});

	const destination = {
		shopify: "/shopify/billing",
		stripe: "/settings/integrations",
		existing: "/dashboard",
		conflict: "/shopify/billing?setup=conflict",
		expired: "/shopify/billing?setup=expired",
	}[outcome];
	const response = NextResponse.redirect(new URL(destination, config.origin));
	response.cookies.set(SHOPIFY_INSTALLATION_COOKIE, "", {
		httpOnly: true,
		secure: true,
		sameSite: "lax",
		path: "/",
		maxAge: 0,
	});
	return response;
}
