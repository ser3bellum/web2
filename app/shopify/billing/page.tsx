import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUserCompanyContext } from "@/lib/data/getUserCompanyContext";
import { adminAuth } from "@/lib/firebase/admin";
import { getShopifyBillingAccount } from "@/lib/firestore/shopifyBilling";
import {
	getShopifySubscription,
	hasShopifyInstallationCookie,
	SHOPIFY_INSTALLATION_COOKIE,
	shopifyPricingUrl,
} from "@/lib/integrations/shopify/appPricing";

export default async function ShopifyBillingPage({
	searchParams,
}: {
	searchParams: Promise<{ setup?: string }>;
}) {
	const cookieStore = await cookies();
	const session = cookieStore.get("__Host-sb_auth")?.value;
	if (
		!session ||
		!(await adminAuth.verifySessionCookie(session, true).catch(() => null))
	) {
		redirect("/login");
	}
	if (
		hasShopifyInstallationCookie(
			cookieStore.get(SHOPIFY_INSTALLATION_COOKIE)?.value,
		)
	) {
		redirect("/shopify/complete");
	}

	const { setup } = await searchParams;
	const { company } = await getUserCompanyContext(session);
	const account = await getShopifyBillingAccount(company?.id);
	if (account?.provider === "stripe" && !setup) redirect("/dashboard");

	let pricingUrl: string | null = null;
	let subscribed = false;
	let message: string;
	if (setup === "conflict") {
		message =
			"This store or workspace is already linked. Sign in to the linked workspace or contact support.";
	} else if (account?.provider !== "shopify") {
		message =
			"Open Ser3bellum from Shopify Admin to finish linking your store.";
	} else {
		try {
			pricingUrl = shopifyPricingUrl(account.storeHandle);
			subscribed = Boolean(await getShopifySubscription(account.shopId));
			message = subscribed
				? "Shopify confirmed your Ser3bellum subscription."
				: "Choose and approve a plan in Shopify to activate your workspace.";
		} catch (error) {
			console.error("SHOPIFY_BILLING_STATUS_FAILED", error);
			message =
				"We couldn’t verify your subscription with Shopify. Please try again.";
		}
	}

	return (
		<main className="flex min-h-screen items-center justify-center px-6">
			<div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
				<h1 className="text-2xl font-semibold text-slate-900">
					Shopify billing
				</h1>
				<p className="mt-3 text-slate-600">{message}</p>
				{pricingUrl && (
					<a
						className="mt-6 inline-block rounded-lg bg-indigo-600 px-5 py-3 text-white"
						href={pricingUrl}
					>
						{subscribed ? "Manage plan in Shopify" : "View plans in Shopify"}
					</a>
				)}
				<div className="mt-4">
					{subscribed ? (
						<Link className="text-indigo-700 underline" href="/dashboard">
							Open dashboard
						</Link>
					) : (
						account?.provider === "shopify" && (
							<a className="text-indigo-700 underline" href="/shopify/billing">
								Check subscription status
							</a>
						)
					)}
				</div>
			</div>
		</main>
	);
}
