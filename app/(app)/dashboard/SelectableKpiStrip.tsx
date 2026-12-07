"use client";

import { useEffect, useMemo, useState } from "react";
import type { DashboardHydrationCard, DashboardKpi } from "@/types/dashboard";
import type { DashboardCardId } from "app/(app)/components/DashboardCards";
import { getHydratedSourcesForCard } from "app/(app)/components/DashboardCardView";
import {
  DASHBOARD_KPI_DEFINITIONS,
  type DashboardKpiId,
} from "./DashboardKpiDefinitions";
import { KpiStrip } from "./KpiStrip";
import {
  DASHBOARD_MVP_KEY,
  DASHBOARD_MVP_ORDER_KEY,
  loadJson,
  resolveDashboardKpiOrder,
} from "app/(app)/components/dashboardPreferences";

type Props = {
  kpis: DashboardKpi[];
  labels: Parameters<typeof KpiStrip>[0]["labels"];
  hydrationCards?: DashboardHydrationCard[];
};

function getZeroStateValue(id: DashboardKpiId): string {
  switch (id) {
    case "kpi-sales":
    case "kpi-finance":
      return "0 €";
    case "kpi-downtime":
      return "0 min";
    case "kpi-analytics":
      return "0 users";
    default:
      return "0";
  }
}

export function SelectableKpiStrip({ kpis, labels, hydrationCards }: Props) {
  const [selectedIds, setSelectedIds] = useState<DashboardKpiId[] | null>(null);

  useEffect(() => {
    const syncKpis = () => {
      const availableIds = DASHBOARD_KPI_DEFINITIONS.map(
        (definition) => definition.id,
      );
      const savedSelected = loadJson<DashboardKpiId[]>(DASHBOARD_MVP_KEY);
      const savedOrder = loadJson<DashboardKpiId[]>(DASHBOARD_MVP_ORDER_KEY);
      const fallbackIds = DASHBOARD_KPI_DEFINITIONS
        .filter((definition) => definition.defaultEnabled)
        .map((definition) => definition.id)
        .slice(0, 5);
      const validSelected = (savedSelected?.length ? savedSelected : fallbackIds)
        .filter((id) => availableIds.includes(id));

      setSelectedIds(resolveDashboardKpiOrder(validSelected, savedOrder).slice(0, 5));
    };

    syncKpis();
    window.addEventListener("sb-dashboard-preferences-updated", syncKpis);

    return () => {
      window.removeEventListener("sb-dashboard-preferences-updated", syncKpis);
    };
  }, []);

  const visibleKpis = useMemo(() => {
    if (!selectedIds) return [];

    const dataById = new Map(kpis.map((kpi) => [kpi.id, kpi]));

    return selectedIds.map((id) => {
      const hydrated = dataById.get(id);
      if (hydrated) return hydrated;

      const definition = DASHBOARD_KPI_DEFINITIONS.find((item) => item.id === id);
      return {
        id,
        title: definition?.title ?? id,
        subtitle: definition?.subtitle ?? "",
        value: getZeroStateValue(id),
        isPlaceholder: true,
      } satisfies DashboardKpi;
    });
  }, [kpis, selectedIds]);

  const connectedKpiIds = useMemo(() => new Set<string>(
    DASHBOARD_KPI_DEFINITIONS
      .filter(({ id }) =>
        getHydratedSourcesForCard(id.slice("kpi-".length) as DashboardCardId, hydrationCards)?.length,
      )
      .map(({ id }) => id),
  ), [hydrationCards]);

  if (!selectedIds) return null;

  return <KpiStrip kpis={visibleKpis} labels={labels} connectedKpiIds={connectedKpiIds} />;
}
