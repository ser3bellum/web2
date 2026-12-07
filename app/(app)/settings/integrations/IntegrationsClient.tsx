"use client";

import Nango from "@nangohq/frontend";
import { Copy } from "lucide-react";
import { ConnectorLogo } from "app/(app)/components/ConnectorLogo";
import { ConnectIntegrationModal } from "app/(app)/components/ConnectIntegrationModal";
import PageShell from "app/(app)/components/PageShell";
import type React from "react";
import { useEffect, useMemo, useState } from "react";
import type { Dictionary } from "@/lib/i18n/getDictionary";
import { INTEGRATION_DEFINITIONS, NANGO_INTEGRATION_ID,
  type IntegrationKey,
} from "app/(app)/lib/integrations";

  type HydratedSource = {
  label: string;
  variant?: "default" | "success" | "warning" | "danger";
};

type Integration = {
  key: IntegrationKey;
  name: string;
  subtitle: string;
  primaryLabel: string;
  secondaryLabel?: string;
  secondaryValue?: string | null;
  lastUpdate: string | null;
  createdOn: string | null;
  connected: boolean;
  connectionId: string | null;
};

const providerKeyByIntegration = new Map(
  INTEGRATION_DEFINITIONS.map(({ key, providerConfigKey }) => [key, providerConfigKey]),
);

function getProviderConfigKey(key: IntegrationKey) {
  return providerKeyByIntegration.get(key) ?? NANGO_INTEGRATION_ID[key];
}

type Props = {
  dictionary: Dictionary;
};

function BadgePill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full border border-white/40 bg-white/40 px-3 py-1 text-xs font-medium text-zinc-700 backdrop-blur">
      {children}
    </span>
  );
}

function Toggle({
  checked,
  connectedLabel,
  disconnectedLabel,
  actionLabel,
  onClick,
}: {
  checked: boolean;
  connectedLabel: string;
  disconnectedLabel: string;
  actionLabel: string;
  onClick: () => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        aria-label={actionLabel}
        aria-haspopup="dialog"
        className={[
          "relative inline-flex h-7 w-14 items-center rounded-full border transition",
          "hover:brightness-95 active:brightness-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600",
          checked
            ? "border-indigo-300/50 bg-gradient-to-r from-sky-200 to-[#7b5be4c9] shadow"
            : "border-zinc-300 bg-zinc-100",
        ].join(" ")}
        onClick={onClick}
      >
        <span
          className={[
            "inline-block h-6 w-6 transform rounded-full bg-white shadow transition",
            checked ? "translate-x-7" : "translate-x-1",
          ].join(" ")}
        />
      </button>
      <span className="text-[11px] font-medium leading-tight text-zinc-600">
        {checked ? connectedLabel : disconnectedLabel}
      </span>
    </div>
  );
}

function LogoMark({ integration }: { integration: Integration }) {
  return (
    <div
      className={`grid h-12 w-12 place-items-center rounded-xl border border-zinc-200 bg-white shadow-sm ${integration.connected ? "[&>svg]:text-[#4f46e5]" : ""}`}
    >
      <ConnectorLogo connectorId={integration.key} label={integration.name} decorative size={24} />
    </div>
  );
}

function IntegrationIdentifier({
  label,
  value,
  expanded = false,
}: {
  label: string;
  value: string;
  expanded?: boolean;
}) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const displayValue = expanded || value.length <= 5 ? value : `…${value.slice(-5)}`;

  async function copyIdentifier() {
    try {
      await navigator.clipboard.writeText(value);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  }

  return (
    <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1 text-sm text-zinc-500">
      <span className="font-medium">{label}</span>
      <span aria-hidden="true">·</span>
      <button
        type="button"
        onClick={copyIdentifier}
        title={value}
        aria-label={`Copy ${label}: ${value}`}
        className="inline-flex min-w-0 items-center gap-1.5 rounded text-zinc-700 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
      >
        <code className="min-w-0 break-all text-left font-mono text-sm">{displayValue}</code>
        <Copy size={14} className="shrink-0" aria-hidden="true" />
      </button>
      <span aria-live="polite" className="text-xs">
        {copyStatus === "copied" ? "Copied" : copyStatus === "failed" ? "Couldn’t copy" : ""}
      </span>
    </div>
  );
}

function IntegrationCard({
  integration,
  onToggle,
  t,
}: {
  integration: Integration;
  onToggle: () => void;
  t: Dictionary["integrations"];
}) {
  return (
    <div className="soft-card flex flex-col p-5">
      <div className="flex items-center gap-4">
        <div className="shrink-0">
          <LogoMark integration={integration} />
        </div>
        <div className="min-w-0">
          <div className={`break-words text-lg font-semibold ${integration.connected ? "text-[#6366f1]" : "text-zinc-900"}`}>
            {integration.name}
          </div>
          {integration.connected && (
            <div className="text-sm text-zinc-500">{integration.subtitle}</div>
          )}
        </div>
      </div>

      {integration.lastUpdate && (
        <div className="mt-2 text-right text-[11px] text-zinc-500">
          {t.lastUpdate} {integration.lastUpdate}
        </div>
      )}

      <div className="mt-4">
        <div className="text-base font-semibold text-slate-700">
          {integration.primaryLabel}
        </div>

        {integration.secondaryLabel && integration.secondaryValue && (
          <div className="mt-2">
            <IntegrationIdentifier
              key={integration.secondaryValue}
              label={integration.secondaryLabel}
              value={integration.secondaryValue}
            />
          </div>
        )}
      </div>

      <footer className="mt-auto flex flex-col gap-2 pt-4">
        {integration.connected && (
          <div className="text-left text-xs text-zinc-500">
            {t.createdOn}{" "}
            {integration.createdOn ? (
              <time dateTime={integration.createdOn}>
                {new Intl.DateTimeFormat(undefined, {
                  dateStyle: "medium",
                  timeZone: "UTC",
                }).format(new Date(integration.createdOn))}
              </time>
            ) : "—"}
          </div>
        )}
        <Toggle
          checked={integration.connected}
          connectedLabel={t.connected}
          disconnectedLabel={t.disconnected}
          actionLabel={`${integration.connected ? t.edit : t.connect} ${integration.name}`}
          onClick={onToggle}
        />
      </footer>
    </div>
  );
}
function IntegrationManagementModal({
  integration,
  onClose,
  onDisconnected,
  }: {
  integration: Integration;
  onClose: () => void;
  onDisconnected: () => Promise<void>;
  }) {
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [disconnectError, setDisconnectError] = useState<string | null>(null);

  async function disconnectIntegration() {
    if (!integration.connectionId || isDisconnecting) return;

    setIsDisconnecting(true);
    setDisconnectError(null);

    try {
      const res = await fetch("/api/nango/disconnect", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
        providerConfigKey: getProviderConfigKey(integration.key),
        }),
      });

      const payload: { error?: string } = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(payload.error || "Failed to disconnect integration");
      }

      await onDisconnected();
      onClose();
    } catch (error) {
      console.error("Failed to disconnect integration", error);
      setDisconnectError(
        error instanceof Error
          ? error.message
          : "Failed to disconnect integration"
      );
    } finally {
      setIsDisconnecting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-white/60 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-zinc-900">
              Manage {integration.name}
            </h2>
            <p className="mt-1 text-sm text-zinc-500">
              Control how this integration is connected to Ser3bellum.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-3 py-1 text-sm text-zinc-500 hover:bg-zinc-100"
          >
           X
          </button>
        </div>

        <div className="mt-6 rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
          <div className="text-sm font-medium text-zinc-800">
            Connection status
          </div>
          <div className="mt-1 text-sm text-zinc-500">
            {integration.connected ? "Connected" : "Disconnected"}
          </div>
        </div>

        {integration.secondaryLabel && integration.secondaryValue && (
          <div className="mt-4">
            <IntegrationIdentifier
              label={integration.secondaryLabel}
              value={integration.secondaryValue}
              expanded
            />
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            disabled={
              !integration.connected ||
              !integration.connectionId ||
              isDisconnecting
            }
            onClick={disconnectIntegration}
            className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-left text-sm font-medium text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isDisconnecting ? "Disconnectingâ€¦" : "Disconnect integration"}
          </button>

          {disconnectError ? (
            <p role="alert" className="text-sm text-red-600">
              {disconnectError}
            </p>
          ) : null}

          <button
            type="button"
            onClick={onClose}
            disabled={isDisconnecting}
            className="rounded-2xl border border-zinc-200 px-4 py-3 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
export default function IntegrationsClient({ dictionary }: Props) {
  const t = dictionary.integrations;

  const nango = useMemo(
    () => new Nango({ publicKey: process.env.NEXT_PUBLIC_NANGO_PUBLIC_KEY! }),
    []
  );

  const [authUser, setAuthUser] = useState<{
    endUserId: string;
    email: string | null;
  } | null>(null);

  const initial = useMemo<Integration[]>(
  () => [
    // Analytics
    {
      key: "google",
      name: "Google Analytics",
      subtitle: t.autoTrackOn,
      primaryLabel: t.property,
      secondaryLabel: t.propertyId,
      secondaryValue: null,
      lastUpdate: null,
      createdOn: null,
      connected: false,
      connectionId: null,
    },

    // Sales / commerce
    {
      key: "shopify",
      name: "Shopify",
      subtitle: t.autoTrackOn,
      primaryLabel: t.store,
      lastUpdate: null,
      createdOn: null,
      connected: false,
      connectionId: null,
    },
    {
      key: "woocommerce",
      name: "WooCommerce",
      subtitle: t.autoTrackOn,
      primaryLabel: "Store",
      lastUpdate: null,
      createdOn: null,
      connected: false,
      connectionId: null,
    },

    // Marketing
    {
      key: "googleAds",
      name: "Google Ads",
      subtitle: t.autoTrackOn,
      primaryLabel: "Campaigns",
      secondaryLabel: "Customer ID",
      secondaryValue: null,
      lastUpdate: null,
      createdOn: null,
      connected: false,
      connectionId: null,
    },
    {
      key: "meta",
      name: "Meta Ads",
      subtitle: t.autoTrackOn,
      primaryLabel: t.account,
      secondaryLabel: "Ad Account ID",
      secondaryValue: null,
      lastUpdate: null,
      createdOn: null,
      connected: false,
      connectionId: null,
    },
    {
      key: "brevo",
      name: "Brevo",
      subtitle: t.autoTrackOn,
      primaryLabel: "Marketing account",
      lastUpdate: null,
      createdOn: null,
      connected: false,
      connectionId: null,
    },

    // CRM
    {
      key: "hubspot",
      name: "HubSpot",
      subtitle: t.autoTrackOn,
      primaryLabel: "CRM account",
      lastUpdate: null,
      createdOn: null,
      connected: false,
      connectionId: null,
    },
    {
      key: "salesforce",
      name: "Salesforce",
      subtitle: t.autoTrackOn,
      primaryLabel: "CRM account",
      lastUpdate: null,
      createdOn: null,
      connected: false,
      connectionId: null,
    },

    // Finance
    {
      key: "stripe",
      name: "Stripe",
      subtitle: t.autoTrackOn,
      primaryLabel: "Payments account",
      secondaryLabel: "Revenue source",
      secondaryValue: null,
      lastUpdate: null,
      createdOn: null,
      connected: false,
      connectionId: null,
    },
    {
      key: "quickbooks",
      name: "QuickBooks",
      subtitle: t.autoTrackOn,
      primaryLabel: "Accounting account",
      lastUpdate: null,
      createdOn: null,
      connected: false,
      connectionId: null,
    },

    // Booking / scheduling
    {
      key: "calendly",
      name: "Calendly",
      subtitle: t.autoTrackOn,
      primaryLabel: "Scheduling account",
      lastUpdate: null,
      createdOn: null,
      connected: false,
      connectionId: null,
    },
    {
      key: "googleCalendar",
      name: "Google Calendar",
      subtitle: t.autoTrackOn,
      primaryLabel: "Calendar",
      lastUpdate: null,
      createdOn: null,
      connected: false,
      connectionId: null,
    },

    // Communication / workspace utilities
    {
      key: "slack",
      name: "Slack",
      subtitle: t.autoTrackOn,
      primaryLabel: t.workspace,
      secondaryLabel: t.teamId,
      secondaryValue: null,
      lastUpdate: null,
      createdOn: null,
      connected: false,
      connectionId: null,
    },
    {
      key: "notion",
      name: "Notion",
      subtitle: t.autoTrackOn,
      primaryLabel: t.workspace,
      lastUpdate: null,
      createdOn: null,
      connected: false,
      connectionId: null,
    },


  ],
  [t]
);

  const [integrations, setIntegrations] = useState<Integration[]>(initial);

  const [manageOpen, setManageOpen] = useState<Integration | null>(null);

  type ConnectTarget = IntegrationKey | "picker" | null;
  const [connectOpen, setConnectOpen] = useState<ConnectTarget>(null);

  useEffect(() => {
    setIntegrations(initial);
  }, [initial]);

  useEffect(() => {
    let cancelled = false;

    async function loadMe() {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });

        if (!res.ok) {
          console.error("Failed to load authenticated user");
          return;
        }

        const data = await res.json();

        const endUserId = [data.endUserId, data.user?.id, data.id].find(
          (value): value is string => typeof value === "string" && value.trim().length > 0,
        );
        if (!endUserId) {
          console.error("Authenticated user response is missing an end-user ID");
          return;
        }

        if (!cancelled) {
          setAuthUser({
            endUserId,
            email: data.email ?? data.user?.email ?? null,
          });
        }
      } catch (error) {
        console.error("Failed to load authenticated user", error);
      }
    }

    loadMe();

    return () => {
      cancelled = true;
    };
  }, []);

  const loadStatus = async () => {
    if (!authUser?.endUserId) return;

    const providerConfigKeys = [...new Set(providerKeyByIntegration.values())];

    const res = await fetch("/api/nango/connection-status", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        endUserId: authUser.endUserId,
        providerConfigKeys,
      }),
    });

    if (!res.ok) {
      console.error("Failed to load connection status");
      return;
    }

    const data = await res.json();

    if (!Array.isArray(data?.results)) {
      console.error("Invalid integration connection status response");
      return;
    }

    const statusMap = new Map<
      string,
      {
        connected?: boolean;
        status?: "active" | "awaiting-data" | "failed" | "disconnected";
        connectionId: string | null;
        secondaryValue: string | null;
        lastUpdate: string | null;
        createdOn?: string | null;
        createdAt?: string | null;
        created_at?: string | null;
      }
    >(data.results.map((r: any) => [r.providerConfigKey, r]));

    setIntegrations((prev) =>
      prev.map((i) => {
        const providerConfigKey = getProviderConfigKey(i.key);
        const status = statusMap.get(providerConfigKey);

        if (!status) {
          return {
            ...i,
            connected: false,
            connectionId: null,
            secondaryValue: null,
            lastUpdate: null,
            createdOn: null,
          };
        }

        const createdOn = [status.createdOn, status.createdAt, status.created_at].find(
          (value): value is string =>
            typeof value === "string" && Number.isFinite(Date.parse(value)),
        );

        return {
          ...i,
          connected: status.connected ?? (status.status === "active" || status.status === "awaiting-data"),
          connectionId: status.connectionId,
          secondaryValue: status.secondaryValue,
          lastUpdate: status.lastUpdate,
          createdOn: createdOn ? new Date(createdOn).toISOString() : null,
        };
      })
    );
  };

  useEffect(() => {
    if (!authUser?.endUserId) return;
    loadStatus();
  }, [authUser?.endUserId]);

  async function connect(key: IntegrationKey) {
    if (!authUser?.endUserId) {
      alert(t.noAuthenticatedUser);
      return;
    }

    const integrationId = getProviderConfigKey(key);

    const res = await fetch("/api/nango/connect-session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        allowedIntegrations: [integrationId],
        endUserId: authUser.endUserId,
        endUserEmail: authUser.email ?? undefined,
      }),
    });

    const payload: any = await res.json().catch(() => ({}));

    if (!res.ok) {
      console.error("connect-session failed", payload);
      alert(t.couldNotStartConnection);
      return;
    }

    if (payload?.alreadyConnected) {
      await loadStatus();
      return;
    }

    const sessionToken = payload?.sessionToken;

    if (typeof sessionToken !== "string" || sessionToken.length === 0) {
      console.error("Missing/invalid sessionToken", payload);
      alert(t.missingSessionToken);
      return;
    }

    nango.openConnectUI({
      sessionToken,
      onEvent: async (event: any) => {
        console.log("Nango event", event);

        const type = event?.type ?? event?.event ?? event?.name;

        if (
          type === "connect" ||
          type === "connected" ||
          type === "connection_created" ||
          type === "auth.success"
        ) {
          await loadStatus();
        }

        if (type === "error" || type === "auth.error") {
          console.error("Nango connect error event", event);
        }
      },
    });
  }

  return (
    <PageShell className="p-8" contained>
      <section className="rounded-3xl border border-white/60 bg-white/50 p-7 shadow-[0_10px_30px_rgba(15,23,42,0.08)] backdrop-blur">
        <div className="flex items-start justify-between gap-6">
          <div>
            <h1 className="text-3xl font-semibold text-zinc-900">
              {t.title}
            </h1>
            <p className="mt-2 max-w-3xl text-zinc-600">
              {t.subtitle}
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
             {integrations.map((integration) => (
             <BadgePill key={integration.key}>
             <button
               type="button"
               onClick={() => connect(integration.key)}
                >
              {integration.name}
              </button>
            </BadgePill>
            ))}

            <BadgePill>{t.moreComingSoon}</BadgePill>
          </div>
          </div>

          <button
            type="button"
            onClick={() => setConnectOpen("picker")}
            className="group flex flex-col items-center gap-2 rounded-2xl border border-white/40 bg-white/40 p-6 backdrop-blur transition hover:bg-white/60"
            aria-label={t.connectIntegration}
          >
            <div className="grid h-16 w-16 place-items-center rounded-full border border-white/50 bg-white/70 text-3xl text-indigo-600 shadow">
              +
            </div>
            <span className="text-sm font-medium text-zinc-700 group-hover:text-zinc-900">
              {t.connect}
            </span>
          </button>
        </div>
      </section>

      <section className="mt-7">
        <div className="grid gap-6 lg:auto-rows-fr lg:grid-cols-3">
          {integrations.map((integration) => (
            <IntegrationCard
              key={integration.key}
              integration={integration}
              t={t}
              onToggle={async () => {
                if (integration.connected) {
                  setManageOpen(integration);
                  return;
                }
                await connect(integration.key);
              }}
            />
          ))}
        </div>
      </section>
{connectOpen && (
  <ConnectIntegrationModal
    integration={connectOpen === "picker" ? undefined : connectOpen}
    onClose={() => setConnectOpen(null)}
  />
)}

{manageOpen && (
  <IntegrationManagementModal
  integration={manageOpen}
  onClose={() => setManageOpen(null)}
  onDisconnected={loadStatus}
/>
      )}
    </PageShell>
  );
}