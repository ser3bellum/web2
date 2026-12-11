import { NextResponse } from "next/server";
import Stripe from "stripe";
import { cookies } from "next/headers";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import admin from "@/lib/firebase/admin";
import { getUserCompanyContext } from "@/lib/data/getUserCompanyContext";
import { getShopifyBillingAccount } from "@/lib/firestore/shopifyBilling";
import { hasShopifyInstallationCookie, SHOPIFY_INSTALLATION_COOKIE } from "@/lib/integrations/shopify/appPricing";

export const runtime = "nodejs";

export async function POST() {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("__Host-sb_auth")?.value;

    if (!sessionCookie) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const app = admin.app();
    const auth = getAuth(app);
    const db = getFirestore(app, "ser3bellum");

    const decoded = await auth.verifySessionCookie(sessionCookie, true);
    const { company } = await getUserCompanyContext(sessionCookie);
    if (hasShopifyInstallationCookie(cookieStore.get(SHOPIFY_INSTALLATION_COOKIE)?.value) ||
        (await getShopifyBillingAccount(company?.id))?.provider === "shopify") {
      return NextResponse.json({ error: "Manage your subscription through Shopify." }, { status: 403 });
    }


    const userRef = db.collection("users").doc(decoded.uid);
    const userSnap = await userRef.get();
    const userData = userSnap.data();

    const stripeCustomerId = userData?.stripeCustomerId;

    if (!stripeCustomerId) {
      return NextResponse.json(
        { error: "No Stripe customer found" },
        
        { status: 404 },
      );
    }

    const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeSecretKey) {
      return NextResponse.json({ error: "Stripe billing is not configured" }, { status: 503 });
    }

    const stripe = new Stripe(stripeSecretKey);
    const subscriptions = await stripe.subscriptions.list({
      customer: stripeCustomerId,
      status: "all",
      limit: 10,
    });

    const subscription = subscriptions.data.find((sub) =>
      ["trialing", "active", "past_due"].includes(sub.status),
    );

    if (!subscription) {
      return NextResponse.json(
        { error: "No active subscription found" },
        { status: 404 },
      );
    }

    const updatedSubscription = await stripe.subscriptions.update(
      subscription.id,
      {
        cancel_at_period_end: true,
      },
    );
const subscriptionWithPeriod = updatedSubscription as Stripe.Subscription & {
  current_period_end?: number | null;
  cancel_at_period_end?: boolean | null;
};

const currentPeriodEnd = subscriptionWithPeriod.current_period_end;
const cancelAtPeriodEnd = subscriptionWithPeriod.cancel_at_period_end;

const accessUntil = currentPeriodEnd
  ? new Date(currentPeriodEnd * 1000)
  : null;

await userRef.update({
  billingStatus: "cancelled_pending_end",
  subscriptionStatus: updatedSubscription.status,
  stripeSubscriptionId: updatedSubscription.id,
  cancelAtPeriodEnd: Boolean(cancelAtPeriodEnd),
  currentPeriodEnd: accessUntil,
  accessUntil,
  updatedAt: FieldValue.serverTimestamp(),
});

return NextResponse.json({
  ok: true,
  billingStatus: "cancelled_pending_end",
  subscriptionStatus: updatedSubscription.status,
  subscriptionId: updatedSubscription.id,
  cancelAtPeriodEnd: Boolean(cancelAtPeriodEnd),
  accessUntil,
});
return NextResponse.json({
  ok: true,
  billingStatus: "cancelled_pending_end",
  subscriptionStatus: updatedSubscription.status,
  subscriptionId: updatedSubscription.id,
  cancelAtPeriodEnd: Boolean(cancelAtPeriodEnd),
  accessUntil,
});
  } catch (error) {
    console.error("[stripe/cancel-subscription]", error);

    return NextResponse.json(
      { error: "Unable to cancel subscription" },
      { status: 500 },
    );
  }
}