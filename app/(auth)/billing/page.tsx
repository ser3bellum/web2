import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUserCompanyContext } from "@/lib/data/getUserCompanyContext";
import { adminAuth } from "@/lib/firebase/admin";
import { getShopifyBillingAccount } from "@/lib/firestore/shopifyBilling";
import {
	hasShopifyInstallationCookie,
	SHOPIFY_INSTALLATION_COOKIE,
} from "@/lib/integrations/shopify/appPricing";
import StripePricing from "./StripePricing";

export default async function BillingPage() {
	const cookieStore = await cookies();
	if (
		hasShopifyInstallationCookie(
			cookieStore.get(SHOPIFY_INSTALLATION_COOKIE)?.value,
		)
	) {
		redirect("/shopify/complete");
	}

	const session = cookieStore.get("__Host-sb_auth")?.value;
	if (
		session &&
		(await adminAuth.verifySessionCookie(session, true).catch(() => null))
	) {
		const { company } = await getUserCompanyContext(session);
		if ((await getShopifyBillingAccount(company?.id))?.provider === "shopify") {
			redirect("/shopify/billing");
		}
	}

	return <StripePricing />;
}
