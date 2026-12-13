import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUserCompanyContext } from "@/lib/data/getUserCompanyContext";
import { adminAuth } from "@/lib/firebase/admin";
import { getShopifyBillingAccount } from "@/lib/firestore/shopifyBilling";
import {
	hasShopifyInstallationCookie,
	SHOPIFY_INSTALLATION_COOKIE,
} from "@/lib/integrations/shopify/appPricing";

export async function billingContext() {
	const store = await cookies();
	const session = store.get("__Host-sb_auth")?.value;
	if (
		!session ||
		!(await adminAuth.verifySessionCookie(session, true).catch(() => null))
	)
		redirect("/login");
	if (
		hasShopifyInstallationCookie(store.get(SHOPIFY_INSTALLATION_COOKIE)?.value)
	)
		redirect("/shopify/complete");
	const { uid, user, company } = await getUserCompanyContext(session);
	if (!user) redirect("/login");
	return {
		account: await getShopifyBillingAccount(company?.id),
		owner: company?.ownerUid === uid,
	};
}
