import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import {
	hasShopifyInstallationCookie,
	SHOPIFY_INSTALLATION_COOKIE,
} from "@/lib/integrations/shopify/appPricing";

export const dynamic = "force-dynamic";

export default async function ShopifyInstallPage() {
	const cookieStore = await cookies();

	const installationId = cookieStore.get(SHOPIFY_INSTALLATION_COOKIE)?.value;
	if (!hasShopifyInstallationCookie(installationId)) redirect("/login");

	const session = cookieStore.get("__Host-sb_auth")?.value;
	if (
		session &&
		(await adminAuth.verifySessionCookie(session, true).catch(() => null))
	) {
		redirect("/shopify/complete");
	}

	const snapshot = await adminDb
		.collection("shopify_pending_installations")
		.doc(installationId)
		.get();

	const installation = snapshot.data();

	if (
		!installation ||
		installation.status !== "pending_onboarding" ||
		!installation.expiresAt ||
		installation.expiresAt.toMillis() <= Date.now()
	) {
		redirect("/login");
	}

	return (
		<main className="flex min-h-screen items-center justify-center">
			<div className="max-w-md px-6 text-center">
				<h1 className="text-2xl font-semibold">Welcome to Ser3bellum</h1>

				<p className="mt-3 text-zinc-600">Shopify authorization successful.</p>

				<p className="mt-2 text-sm text-zinc-500">{installation.shopDomain}</p>

				<p className="mt-6 text-zinc-600">
					Sign in or create your Ser3bellum account to continue setting up your
					dashboard.
				</p>

				<Link
					href="/login"
					className="mt-6 inline-block rounded-lg bg-black px-6 py-3 text-white"
				>
					Sign in
				</Link>
				<Link href="/start" className="mt-4 block text-indigo-700 underline">
					Create a Ser3bellum account
				</Link>
			</div>
		</main>
	);
}
