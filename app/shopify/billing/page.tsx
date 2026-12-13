import { redirect } from "next/navigation";
import {
	billingMarker,
	billingMode,
	getShopifySubscription,
	plan,
	startApproval,
} from "@/lib/integrations/shopify/appPricing";
import { ReconnectRequired } from "@/lib/integrations/shopify/billingToken";
import { billingContext } from "./context";

async function subscribe(marker: string) {
	"use server";
	const { account, owner } = await billingContext();
	if (
		!owner ||
		account?.provider !== "shopify" ||
		billingMarker(account) !== marker
	)
		redirect("/shopify/billing");
	let destination: string;
	try {
		destination = await startApproval(account);
	} catch {
		redirect("/shopify/billing?approval=failed");
	}
	redirect(destination);
}

export default async function ShopifyBillingPage({
	searchParams,
}: {
	searchParams: Promise<{
		setup?: string;
		approval?: string;
		charge_id?: string;
		context?: string;
	}>;
}) {
	const { account, owner } = await billingContext();
	const { setup, approval, charge_id, context } = await searchParams;
	const wrongWorkspace =
		(approval === "returned" || context !== undefined) &&
		(account?.provider !== "shopify" || context !== billingMarker(account));
	if (!wrongWorkspace && account?.provider === "stripe" && !setup)
		redirect("/dashboard");
	let message: string;
	const mode = account?.provider === "shopify" ? billingMode(account) : null;
	let offer = false;
	let active = false;
	if (wrongWorkspace) {
		message =
			"Switch to the workspace that started this approval, then check its subscription.";
	} else if (setup === "conflict") {
		message =
			"This store or workspace is already linked. Sign in to the linked workspace or contact support.";
	} else if (account?.provider !== "shopify") {
		message =
			"Open Ser3bellum from Shopify Admin to finish linking your store.";
	} else {
		try {
			active = Boolean(await getShopifySubscription(account));
			offer = !active && owner && mode !== null;
			if (active) message = "Shopify confirmed your Ser3bellum subscription.";
			else if (!owner)
				message = "Ask your workspace owner to approve the plan in Shopify.";
			else if (!offer)
				message = "Billing is unavailable for this store in this environment.";
			else if (approval === "failed")
				message = "We couldn’t start Shopify approval. Please try again.";
			else if (approval || charge_id)
				message =
					"No active subscription yet. If you declined, try again. If you approved, check the status again shortly.";
			else
				message =
					mode === "test"
						? "Approve this test subscription in Shopify to open your workspace. You won’t be charged."
						: `Approve in Shopify to start your free trial. After the trial, Shopify bills $${plan.amount} ${plan.currencyCode} every 30 days until you cancel.`;
		} catch (error) {
			message =
				error instanceof ReconnectRequired
					? "Reopen Ser3bellum from Shopify Admin to reconnect your store."
					: "We couldn’t verify your subscription with Shopify. Check again or contact support.";
		}
	}
	return (
		<main className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
			<div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
				<h1 className="text-2xl font-semibold text-slate-900">
					Shopify billing
				</h1>
				<p className="mt-3 text-slate-600">{message}</p>
				{offer && account && (
					<form
						action={subscribe.bind(null, billingMarker(account))}
						className="mt-6 rounded-2xl border border-indigo-200 p-6"
					>
						<h2 className="text-xl font-semibold">{plan.name}</h2>
						<p className="text-sm text-slate-500">{account?.shopDomain}</p>
						<p className="mt-4">
							<strong className="text-3xl">${plan.amount}</strong>{" "}
							{plan.currencyCode} / month
						</p>
						<p className="mt-2 text-indigo-700">
							{plan.trialDays}-day free trial
						</p>
						<button
							type="submit"
							className="mt-6 w-full rounded-lg bg-indigo-600 px-5 py-3 font-medium text-white hover:bg-indigo-700"
						>
							{approval || charge_id
								? "Retry approval in Shopify"
								: "Continue to Shopify"}
						</button>
					</form>
				)}
				{account?.provider === "shopify" && (
					<a
						className="mt-5 inline-block text-indigo-700 underline"
						href={active ? "/dashboard" : "/shopify/billing"}
					>
						{active ? "Open dashboard" : "Check subscription status"}
					</a>
				)}
			</div>
		</main>
	);
}
