"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import type {
  DashboardCardDef,
  DashboardCardId,
} from "app/(app)/components/DashboardCards";

import {
  DASHBOARD_ENABLED_KEY,
  DASHBOARD_MVP_KEY,
  loadJson,
  saveJson,
} from "app/(app)/components/dashboardPreferences";

import { BaseModal } from "app/(app)/components/ui/Modal";
import { cn } from "app/(app)/lib/cn";

import type {
  DashboardKpiDefinition,
  DashboardKpiId,
} from "app/(app)/dashboard/DashboardKpiDefinitions";

type Props = {
  open: boolean;
  onClose: () => void;
  cards: DashboardCardDef[];
  kpis: DashboardKpiDefinition[];
  onSaved?: (value: {
    mvp: DashboardKpiId[];
    enabled: DashboardCardId[];
  }) => void;
};

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2";

export function CustomizeDashboardModal({
  open,
  onClose,
  cards,
  kpis,
  onSaved,
}: Props) {
  const allCardIds = useMemo(
    () => cards.map((card) => card.id),
    [cards],
  );

  const allKpiIds = useMemo(
    () => kpis.map((kpi) => kpi.id),
    [kpis],
  );

  const defaultEnabledCards = useMemo(
    () =>
      cards
        .filter((card) => card.defaultEnabled)
        .map((card) => card.id),
    [cards],
  );

  const defaultMvp = useMemo(
    () =>
      kpis
        .filter((kpi) => kpi.defaultEnabled)
        .map((kpi) => kpi.id)
        .slice(0, 5),
    [kpis],
  );

  const defaultEnabled9 = useMemo(
    () =>
      (
        defaultEnabledCards.length
          ? defaultEnabledCards
          : allCardIds
      ).slice(0, 9),
    [defaultEnabledCards, allCardIds],
  );

  const [section, setSection] = useState<"kpis" | "cards">("kpis");

  const [mvp, setMvp] =
    useState<DashboardKpiId[]>(defaultMvp);

  const [enabled, setEnabled] =
    useState<DashboardCardId[]>(defaultEnabled9);

  useEffect(() => {
    if (!open) return;

    setSection("kpis");
    const savedMvp =
      loadJson<DashboardKpiId[]>(DASHBOARD_MVP_KEY);

    const savedEnabled =
      loadJson<DashboardCardId[]>(DASHBOARD_ENABLED_KEY);

    const cleanMvp = (savedMvp ?? []).filter((id) =>
      allKpiIds.includes(id),
    );

    const cleanEnabled = (savedEnabled ?? []).filter((id) =>
      allCardIds.includes(id),
    );

    setMvp(
      cleanMvp.length
        ? cleanMvp.slice(0, 5)
        : defaultMvp,
    );

    setEnabled(
      cleanEnabled.length
        ? cleanEnabled.slice(0, 9)
        : defaultEnabled9,
    );
  }, [
    open,
    allKpiIds,
    allCardIds,
    defaultMvp,
    defaultEnabled9,
  ]);

  const toggleMvp = (id: DashboardKpiId) => {
    setMvp((previous) => {
      const selected = previous.includes(id);

      if (selected) {
        return previous.filter((item) => item !== id);
      }

      if (previous.length >= 5) {
        return previous;
      }

      return [...previous, id];
    });
  };

  const toggleEnabled = (id: DashboardCardId) => {
    setEnabled((previous) => {
      const selected = previous.includes(id);

      if (selected) {
        return previous.filter((item) => item !== id);
      }

      if (previous.length >= 9) {
        return previous;
      }

      return [...previous, id];
    });
  };

  const reset = () => {
    setMvp(defaultMvp);
    setEnabled(defaultEnabled9);
  };

  const done = () => {
    const finalMvp =
      mvp.length === 5 ? mvp : defaultMvp;

    const finalEnabled =
      enabled.length > 0 ? enabled : defaultEnabled9;

    saveJson(DASHBOARD_MVP_KEY, finalMvp);
    saveJson(DASHBOARD_ENABLED_KEY, finalEnabled);

    window.dispatchEvent(
      new Event("sb-dashboard-preferences-updated"),
    );

    onSaved?.({
      mvp: finalMvp,
      enabled: finalEnabled,
    });

    onClose();
  };

  if (!open || typeof document === "undefined") return null;

  const pickingKpis = section === "kpis";
  const selectedCount = pickingKpis ? mvp.length : enabled.length;
  const selectionLimit = pickingKpis ? 5 : 9;

  return createPortal(
    <BaseModal
      onClose={onClose}
      title="Customize Dashboard"
      subtitle="Choose what appears on your dashboard."
      size="lg"
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={reset}
            className={cn(
              "rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50",
              FOCUS_RING,
            )}
          >
            Reset
          </button>
          <button
            type="button"
            onClick={done}
            className={cn(
              "rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:brightness-95",
              FOCUS_RING,
            )}
          >
            Done
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1" role="group" aria-label="Dashboard sections">
          {(["kpis", "cards"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={section === value}
              onClick={() => setSection(value)}
              className={cn(
                "rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                FOCUS_RING,
                section === value
                  ? "border-indigo-200 bg-white text-indigo-700"
                  : "border-transparent text-slate-600 hover:bg-white/70",
              )}
            >
              {value === "kpis" ? "Pinned KPIs" : "Dashboard cards"}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm text-slate-600">
          <p>{pickingKpis ? "Choose 5 KPIs to pin at the top." : "Choose the cards to show below your KPIs."}</p>
          <span aria-live="polite" className="shrink-0 tabular-nums">
            {selectedCount}/{selectionLimit} selected
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
          {pickingKpis
            ? kpis.map((kpi) => {
                const selected = mvp.includes(kpi.id);
                return (
                  <PickerOption
                    key={kpi.id}
                    title={kpi.title}
                    description={kpi.subtitle}
                    icon={<KpiIcon id={kpi.id} />}
                    selected={selected}
                    disabled={!selected && mvp.length >= 5}
                    onClick={() => toggleMvp(kpi.id)}
                  />
                );
              })
            : cards.map((card) => {
                const selected = enabled.includes(card.id);
                return (
                  <PickerOption
                    key={card.id}
                    title={card.title}
                    selected={selected}
                    disabled={!selected && enabled.length >= 9}
                    onClick={() => toggleEnabled(card.id)}
                  />
                );
              })}
        </div>
      </div>
    </BaseModal>,
    document.body,
  );
}

function PickerOption({
  title,
  description,
  icon,
  selected,
  disabled,
  onClick,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  selected: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex min-h-12 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors",
        FOCUS_RING,
        selected
          ? "border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100/70"
          : "border-slate-200 bg-white text-slate-800 enabled:hover:bg-slate-50",
        disabled && "cursor-not-allowed text-slate-500",
      )}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        {description && <span className="block text-xs leading-4 text-slate-500">{description}</span>}
      </span>
      <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center">
        {selected && <span className="grid size-5 place-items-center rounded-full bg-indigo-600"><CheckIcon /></span>}
      </span>
    </button>
  );
}

function CheckIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="text-white"
      aria-hidden
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

/**
 * Icônes déduites de l'id du KPI (sans dépendance externe).
 * Si l'id ne correspond à rien, on affiche une icône générique.
 */
function KpiIcon({ id }: { id: string }) {
  const key = id.toLowerCase();

  const common = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  if (key.includes("analytic") || key.includes("traffic")) {
    return (
      <svg {...common}>
        <path d="M3 17l6-6 4 4 8-8" />
        <path d="M15 7h6v6" />
      </svg>
    );
  }

  if (key.includes("sale")) {
    return (
      <svg {...common}>
        <path d="M6 8h12l1 12H5L6 8z" />
        <path d="M9 8a3 3 0 0 1 6 0" />
      </svg>
    );
  }

  if (key.includes("market")) {
    return (
      <svg {...common}>
        <path d="M3 11v2a1 1 0 0 0 1 1h3l7 4V6L7 10H4a1 1 0 0 0-1 1z" />
        <path d="M18 9a4 4 0 0 1 0 6" />
      </svg>
    );
  }

  if (key.includes("down") || key.includes("uptime")) {
    return (
      <svg {...common}>
        <path d="M3 12h4l3-8 4 16 3-8h4" />
      </svg>
    );
  }

  if (key.includes("crm") || key.includes("pipeline")) {
    return (
      <svg {...common}>
        <path d="M3 4h18l-7 8v7l-4 2v-9L3 4z" />
      </svg>
    );
  }

  if (key.includes("financ") || key.includes("payment")) {
    return (
      <svg {...common}>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 10h18" />
      </svg>
    );
  }

  if (key.includes("social")) {
    return (
      <svg {...common}>
        <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
      </svg>
    );
  }

  if (key.includes("book") || key.includes("reserv")) {
    return (
      <svg {...common}>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M3 10h18M8 3v4M16 3v4" />
      </svg>
    );
  }

  return (
    <svg {...common}>
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </svg>
  );
}
