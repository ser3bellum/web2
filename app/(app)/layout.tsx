export const dynamic = "force-dynamic";
export const revalidate = 0;

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import DailyReportModalController from "@/app/(app)/components/DailyReportModalController";
import { Sidebar } from "@/app/(app)/components/Sidebar";
import { TopBar } from "@/app/(app)/components/TopBar";
import { getUserCompanyContext } from "@/lib/data/getUserCompanyContext";
import { adminAuth } from "@/lib/firebase/admin";
import { getShopifyBillingAccount } from "@/lib/firestore/shopifyBilling";
import { getShopifySubscription, hasShopifyInstallationCookie, SHOPIFY_INSTALLATION_COOKIE } from "@/lib/integrations/shopify/appPricing";
import { findNangoConnectionId } from "@/lib/nango/findConnectionId";
import { getDictionary } from "@/lib/i18n/getDictionary";
import { TrialBanner } from "@/app/(app)/components/billing/trialBanner";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const session = cookieStore.get("__Host-sb_auth")?.value;

  if (!session) redirect("/login");

  try {
    await adminAuth.verifySessionCookie(session, true);
  } catch (e) {
    console.error("APP_LAYOUT_SESSION_REJECTED:", e);
    redirect("/login");
  }

  const { user, company } = await getUserCompanyContext(session);

  if (!user?.id) redirect("/login");

  if (hasShopifyInstallationCookie(cookieStore.get(SHOPIFY_INSTALLATION_COOKIE)?.value)) {
    redirect("/shopify/complete");
  }

  const shopifyBilling = await getShopifyBillingAccount(company?.id);
  const billedByShopify = shopifyBilling?.provider === "shopify";
  if (billedByShopify) {
    const subscription = await getShopifySubscription(shopifyBilling.shopId).catch((error) => {
      console.error("SHOPIFY_BILLING_STATUS_FAILED", error);
      return null;
    });
    if (!subscription) redirect("/shopify/billing");
  }

  const endUserId = user.id;
  const dictionary = getDictionary(user.initialLanguage);

  let slackConnected = false;
  let googleAnalyticsConnected = false;

  try {
    await findNangoConnectionId({
      providerConfigKey:
        process.env.NANGO_SLACK_PROVIDER_CONFIG_KEY || "slack",
      endUserId,
    });
    slackConnected = true;
  } catch {
    slackConnected = false;
  }

  try {
    await findNangoConnectionId({
      providerConfigKey:
        process.env.NANGO_GOOGLE_ANALYTICS_PROVIDER_CONFIG_KEY ||
        "google-analytics",
      endUserId,
    });
    googleAnalyticsConnected = true;
  } catch {
    googleAnalyticsConnected = false;
  }

  function serializeDate(value: unknown): string | null {
    if (!value) return null;
    if (typeof value === "string") return value;
    if (value instanceof Date) return value.toISOString();

    if (
      typeof value === "object" &&
      "toDate" in value &&
      typeof value.toDate === "function"
    ) {
      return value.toDate().toISOString();
    }

    return null;
  }

  const trialEnd = serializeDate(user.trialEnd ?? user.accessUntil);

  return (
    <div className="relative flex h-dvh min-w-0 flex-col overflow-hidden [--app-header-height:65px] md:[--app-header-height:73px] [&>.sb-topbar]:absolute [&>.sb-topbar]:inset-x-0">
      <TopBar
        companyName={company?.name ?? user?.companyName ?? "Ser3bellum"}
        workspaceId={company?.id ?? null}
        userName={user?.name ?? ""}
        userEmail={user?.email ?? ""}
        avatarUrl={user?.avatarUrl ?? null}
        dictionary={dictionary}
      />

      <div className="flex min-h-0 min-w-0 flex-1">
        <div
          className="shrink-0 md:w-72 md:px-3 md:pb-6 md:pt-[calc(var(--app-header-height)_+_1.5rem)] md:[&>aside]:h-full md:[&>aside]:w-full md:[&>aside]:rounded-2xl md:[&>aside]:border"
        >
          <Sidebar
            companyName={company?.name ?? user?.companyName ?? "Company"}
            userEmail={user?.email ?? ""}
            userName={user?.name ?? ""}
            avatarUrl={user?.avatarUrl ?? null}
            endUserId={endUserId}
            dictionary={dictionary}
          />
        </div>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden app-gradient">
          <DailyReportModalController workspaceId={company?.id ?? user.id} />

          <main className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto bg-transparent pt-[var(--app-header-height)]">
            <div className="px-4 pt-6 lg:px-8">
              {!billedByShopify && (
                <TrialBanner
                  billingStatus={
                    user.billingStatus ?? user.subscriptionStatus ?? ""
                  }
                  trialEnd={trialEnd}
                  cancelAtPeriodEnd={user.cancelAtPeriodEnd ?? false}
                />
              )}
            </div>

            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
