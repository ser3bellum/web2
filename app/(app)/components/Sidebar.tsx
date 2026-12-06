"use client";

import { CustomizeDashboardModal } from "app/(app)/components/CustomizeDashboardModal";
import { DASHBOARD_CARDS } from "app/(app)/components/DashboardCards";
import { LogoutButton } from "app/(app)/components/LogoutButton";
import { cn } from "app/(app)/lib/cn";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Home, Menu, X } from "lucide-react";
import { ConnectorLogo } from "./ConnectorLogo";
import type { Dictionary } from "@/lib/i18n/getDictionary";
import {
  DASHBOARD_KPI_DEFINITIONS,
} from "app/(app)/dashboard/DashboardKpiDefinitions";

import {
  INTEGRATION_DEFINITIONS,
  type IntegrationKey,
} from "app/(app)/lib/integrations";

type NavItem = { label: string; href: string; icon: ReactNode };
type AppId = IntegrationKey;

type ConnectorStatus = "active" | "awaiting-data" | "failed" | "disconnected";

type ConnectorItem = {
	id: AppId;
	label: string;
	status: ConnectorStatus;
	connected: boolean;
};

/**
 * Glass system
 * - Hover is more obvious
 * - Active uses brand blue as accent (not full fill)
 */
const glassBase =
	"w-full rounded-xl px-3 py-2.5 flex items-center gap-3 " +
	"bg-[linear-gradient(180deg,#ffffff2b_0%,#fafafa63_20%)] " +
	"border border-slate-900/[0.08] " +
	"shadow-[inset_0_1px_0_rgba(255,255,255,1),inset_0_0_10px_rgba(255,255,255,0.9),0_1px_2px_rgba(15,23,42,0.04),0_6px_16px_-8px_rgba(15,23,42,0.12)] " +
	"transition-[background-color,border-color,box-shadow] duration-150";

const glassHover = "hover:bg-white/22 hover:border-white/45 hover:shadow-md";
const glassActive = "bg-white/18 border-blue-400/35 ring-1 ring-blue-500/20";

type SidebarProps = {
	companyName: string;
	companySwitcher?: {
		activeCompanyId: string;
		companies: readonly { id: string; name: string; href: string }[];
	};
	userEmail: string;
	userName?: string;
	avatarUrl?: string | null;
	endUserId: string;
	dictionary: Dictionary;
};

type ConnectionState = Partial<
  Record<IntegrationKey, { status: ConnectorStatus; connected: boolean }>
>;

type ConnectionStatusResult = {
  providerConfigKey: string;
  connected?: boolean;
  status?: ConnectorStatus;
};

function normalizeConnection(result?: ConnectionStatusResult) {
  const validStatus =
    result?.status === "active" ||
    result?.status === "awaiting-data" ||
    result?.status === "failed" ||
    result?.status === "disconnected"
      ? result.status
      : undefined;

  const connected =
    typeof result?.connected === "boolean"
      ? result.connected
      : validStatus === "active" || validStatus === "awaiting-data";

  // OAuth alone confirms the connection, not that metrics have synced.
  const status: ConnectorStatus =
    result?.connected === false
      ? validStatus === "failed" ? "failed" : "disconnected"
      : validStatus ?? (connected ? "awaiting-data" : "disconnected");

  return { status, connected };
}

export function Sidebar({
	companyName,
	companySwitcher,
	endUserId,
	dictionary,
}: SidebarProps) {
	const t = dictionary.navigation;
	const pathname = usePathname();
	const router = useRouter();
	const searchParams = useSearchParams();
	const dashboardParams = new URLSearchParams();
	for (const key of ["company", "from", "to"]) {
		const value = searchParams.get(key);
		if (value) dashboardParams.set(key, value);
	}
	const dashboardQuery = dashboardParams.toString();
	const dashboardHref = dashboardQuery ? `/dashboard?${dashboardQuery}` : "/dashboard";
	const [mobileOpen, setMobileOpen] = useState(false);
	const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);
	const [appsOpen, setAppsOpen] = useState(false);
	const appsListRef = useRef<HTMLDivElement>(null);
	const appsRowsRef = useRef<HTMLDivElement>(null);
	const [hasMoreAppsBelow, setHasMoreAppsBelow] = useState(false);

	useEffect(() => {
		const list = appsListRef.current;
		const rows = appsRowsRef.current;
		if (!appsOpen || !list || !rows) return;

		const updateScrollCue = () => {
			setHasMoreAppsBelow(list.scrollHeight - list.clientHeight - list.scrollTop > 1);
		};
		const observer = new ResizeObserver(updateScrollCue);

		updateScrollCue();
		observer.observe(list);
		observer.observe(rows);
		list.addEventListener("scroll", updateScrollCue, { passive: true });

		return () => {
			observer.disconnect();
			list.removeEventListener("scroll", updateScrollCue);
		};
	}, [appsOpen]);
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [companyOpen, setCompanyOpen] = useState(false);
  const [connections, setConnections] = useState<ConnectionState>({});
  const [connectionRevision, setConnectionRevision] = useState(0);

  useEffect(() => {
    if (!endUserId) {
      setConnections({});
      return;
    }

    let cancelled = false;
    let latestRequest = 0;
    const controller = new AbortController();
    setConnections({});

    async function loadConnections() {
      const requestId = ++latestRequest;
      try {
        const res = await fetch("/api/nango/connection-status", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            endUserId,
            providerConfigKeys: [
              ...new Set(
                INTEGRATION_DEFINITIONS.map((item) => item.providerConfigKey),
              ),
            ],
          }),
        });

        if (!res.ok) {
          throw new Error(`Connection status request failed (${res.status})`);
        }

        const data = await res.json();
        if (!Array.isArray(data?.results)) {
          throw new Error("Invalid connection status response");
        }
        if (cancelled || requestId !== latestRequest) return;

        const results = new Map<string, ConnectionStatusResult>();
        for (const result of data.results) {
          if (result && typeof result.providerConfigKey === "string") {
            results.set(result.providerConfigKey, result);
          }
        }

        const next: ConnectionState = {};
        for (const integration of INTEGRATION_DEFINITIONS) {
          next[integration.key] = normalizeConnection(
            results.get(integration.providerConfigKey),
          );
        }
        setConnections(next);
      } catch (error) {
        if (!cancelled && requestId === latestRequest) {
          console.error("SIDEBAR_CONNECTION_STATUS_FAILED", error);
        }
      }
    }

    void loadConnections();
    const onFocus = () => { void loadConnections(); };
    window.addEventListener("focus", onFocus);

    return () => {
      cancelled = true;
      controller.abort();
      window.removeEventListener("focus", onFocus);
    };
  }, [endUserId, pathname, appsOpen, connectionRevision]);

  const [activeApp, setActiveApp] = useState<AppId | null>(null);

  const connectors = useMemo<ConnectorItem[]>(
    () => INTEGRATION_DEFINITIONS.map((integration) => ({
      id: integration.key,
      label: integration.label,
      status: connections[integration.key]?.status ?? "disconnected",
      connected: connections[integration.key]?.connected ?? false,
    })),
    [connections],
  );

  const connectedAppsCount = connectors.filter(
    (connector) => connector.connected,
  ).length;


	const primaryLinks: NavItem[] = useMemo(
	() => [
		{
			label: t.history,
			href: "/history",
			icon: <HistoryIcon />,
		},
	],
	[t],
);

const appLinks: NavItem[] = useMemo(
	() => [
		{
			label: t.siteHealth,
			href: "/site-health",
			icon: <ShieldIcon />,
		},
	],
	[t],
);

	const settingsLinks: NavItem[] = useMemo(
		() => [
			{
				label: t.integrations,
				href: "/settings/integrations",
				icon: <KeyIcon />,
			},
		],
		[t],
	);

	const toggleCompany = () => {
		setCompanyOpen((v) => {
			const next = !v;
			if (next) {
				setAppsOpen(false);
				setSettingsOpen(false);
			}
			return next;
		});
	};

		const [isRefreshing, setIsRefreshing] = useState(false);

const handleRefresh = async () => {
	if (isRefreshing) return;

	try {
		setIsRefreshing(true);

		const from =
			searchParams.get("from") ??
			new Date().toISOString().slice(0, 10);

		const to =
			searchParams.get("to") ??
			new Date().toISOString().slice(0, 10);

		const res = await fetch("/api/dashboard/refresh", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				from,
				to,
				endUserId,
			}),
		});

		const text = await res.text();
		const data = text ? JSON.parse(text) : null;

		if (!res.ok) {
			throw new Error(data?.error || "Refresh failed");
		}

		setConnectionRevision((value) => value + 1);
		router.refresh();
	} catch (error) {
		console.error("Refresh failed:", error);
	} finally {
		setIsRefreshing(false);
	}
};

	useEffect(() => {
		setMobileOpen(false);
	}, [pathname]);

	useEffect(() => {
		if (!mobileOpen) return;

		const previousOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";

		return () => {
			document.body.style.overflow = previousOverflow;
		};
	}, [mobileOpen]);

	return (
		<>
			<button
				type="button"
				onClick={() => setMobileOpen(true)}
				aria-label="Open navigation"
				aria-controls="app-sidebar"
				aria-expanded={mobileOpen}
				className="fixed left-3 top-3 z-[90] inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/50 bg-white/90 text-slate-700/70 shadow-sm backdrop-blur transition hover:bg-white md:hidden"
			>
				<Menu size={20} />
			</button>

			{mobileOpen && (
				<button
					type="button"
					aria-label="Close navigation"
					onClick={() => setMobileOpen(false)}
					className="fixed inset-0 z-[95] bg-slate-950/30 backdrop-blur-[2px] md:hidden"
				/>
			)}

			<aside
  id="app-sidebar"
  className={cn(
    "fixed inset-y-0 left-0 z-[100] h-dvh w-[min(18rem,calc(100vw-3rem))] border-r border-white/40",
    "bg-[linear-gradient(180deg,rgba(255,255,255,0.78)_0%,rgba(255,255,255,0.48)_40%,rgba(237,233,254,0.25)_100%)]",
    "backdrop-blur-xl shadow-[0_2px_12px_rgba(0,0,0,0.12)] transition-transform duration-200 ease-out",
    "md:sticky md:top-[73px] md:z-30 md:h-[calc(100dvh_-_73px)] md:w-72 md:shrink-0 md:self-start md:translate-x-0 md:shadow-[0_2px_4px_rgba(0,0,0,0.08)]",
    mobileOpen ? "translate-x-0" : "-translate-x-full",
  )}
>
			<div className="relative flex h-dvh flex-col px-6 pb-3 pt-14 md:h-full md:pb-6 md:pt-5 md:overflow-y-auto">
				<button
					type="button"
					onClick={() => setMobileOpen(false)}
					aria-label="Close navigation"
					className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 md:hidden"
				>
					<X size={20} />
				</button>
				{companySwitcher && companySwitcher.companies.length > 1 ? (
					<>
						<button
							type="button"
							onClick={toggleCompany}
							aria-expanded={companyOpen}
							aria-controls="sidebar-company-list"
							className={cn(
								"mb-2 mt-4 flex w-full items-center justify-between rounded-lg px-3 py-2.5",
								"bg-gradient-to-br from-violet-50 via-indigo-50 to-blue-100",
								"border border-indigo-300/40",
								"transition-all duration-200",
								"hover:border-indigo-400/50",
								"hover:shadow-md hover:shadow-indigo-200/40",
							)}
						>
							<span className="inline-flex items-center gap-3">
								<span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white shadow-[inset_0_0_0_1px_rgba(99,102,241,0.25)]">
									<GridIcon />
								</span>
								<span className="text-sm font-semibold text-slate-700">
									{companyName}
								</span>
							</span>

							<span className="ml-auto text-slate-700 opacity-70">
								<ChevronIcon
									className={cn(
										"opacity-80 transition-transform duration-200",
										companyOpen && "rotate-180",
									)}
								/>
							</span>
						</button>

						<div
							id="sidebar-company-list"
							inert={!companyOpen}
							className={cn(
								"mb-3 grid transition-[grid-template-rows,opacity] duration-200 ease-out",
								companyOpen
									? "grid-rows-[1fr] opacity-100"
									: "grid-rows-[0fr] opacity-0 pointer-events-none",
							)}
						>
							<div className="overflow-hidden">
								<div className="mt-2 flex flex-col gap-1">
									{companySwitcher.companies
										.filter((company) => company.id !== companySwitcher.activeCompanyId)
										.map((company) => (
											<Link
												key={company.id}
												href={company.href}
												onClick={() => {
													setCompanyOpen(false);
													setMobileOpen(false);
												}}
												className={cn(
													"relative w-full rounded-lg px-3 py-2 text-sm transition-colors",
													"text-slate-700/70 hover:bg-slate-100/60",
												)}
											>
												<span className="pl-3">{company.name}</span>
											</Link>
										))}
								</div>
							</div>
						</div>
					</>
				) : (
					<Link
						href={dashboardHref}
						onClick={() => setMobileOpen(false)}
						aria-current={pathname === "/dashboard" ? "page" : undefined}
						className="flex min-w-0 items-center gap-2.5 rounded-lg px-2 py-2 text-lg font-semibold tracking-tight text-slate-900 transition hover:bg-white/60 hover:text-blue-600"
					>
						<Home size={20} className="shrink-0 text-slate-500" aria-hidden="true" />
						<span className="truncate">{companyName.trim() || "Ser3bellum"}</span>
					</Link>
				)}


				<div className="mt-3 flex min-h-0 flex-1 flex-col gap-1 px-1">
					<DropdownHeader
						controls="sidebar-apps-list"
						label={t.apps}
						open={appsOpen}
						badge={`${connectedAppsCount}/${connectors.length}`}
						onToggle={() => {
							setAppsOpen((v) => {
								const next = !v;
								if (next) setSettingsOpen(false);
								if (next) setCompanyOpen(false);
								return next;
							});
						}}
						icon={<AppsIcon />}
					/>

					<div
						className={cn(
							"grid transition-[grid-template-rows,opacity] duration-200 ease-out",
							appsOpen
								? "grid-rows-[1fr] opacity-100"
								: "grid-rows-[0fr] opacity-0 pointer-events-none",
						)}
					>
						<div className="overflow-hidden">
							<div id="sidebar-apps-list" ref={appsListRef} inert={!appsOpen} className="mt-2 max-h-48 overflow-y-auto overscroll-contain pr-1">
	<div ref={appsRowsRef} className="flex flex-col gap-1">
		{connectors.map((connector) => (
			<button
				type="button"
				key={connector.id}
				onClick={() => setActiveApp(connector.id)}
				className={cn(
					"relative flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors",
					"text-slate-500 hover:bg-slate-100/60",
					activeApp === connector.id && "text-slate-700",
				)}
			>
				{activeApp === connector.id && (
					<span className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-blue-500" />
				)}

				<ConnectorDot status={connector.status} />

				<ConnectorLogo connectorId={connector.id} label={connector.label} decorative />
				<span className="truncate">{connector.label}</span>
			</button>
		))}
	</div>
</div>
							<div aria-hidden="true" className="flex h-5 items-center justify-center text-slate-500">
								{appsOpen && hasMoreAppsBelow && <ChevronIcon />}
							</div>
					</div>
</div>
					{/* History */}
<nav className="mt-2 flex flex-col gap-2">
    {primaryLinks.map((item) => (
        <NavRow
            key={item.href}
            item={item}
            active={pathname === item.href}
        />
    ))}
</nav>

<div className="pt-2">
	<ActionRow
		label={isRefreshing ? "Actualisation..." : t.refreshData}
		icon={
			<RefreshIcon
				className={isRefreshing ? "animate-spin" : ""}
			/>
		}
		onClick={handleRefresh}
		disabled={isRefreshing}
	/>
</div>
{/* Site Health */}
<nav className="mt-2 flex flex-col gap-2">
    {appLinks.map((item) => (
        <NavRow
            key={item.href}
            item={item}
            active={pathname === item.href}
        />
    ))}
</nav>

<div className="pt-2">
	<DropdownHeader
		label={t.settings}
		open={settingsOpen}
		onToggle={() => {
			setSettingsOpen((v) => {
				const next = !v;
				if (next) setAppsOpen(false);
				if (next) setCompanyOpen(false);
				return next;
			});
		}}
		icon={<SettingsIcon />}
	/>

						<div
							className={cn(
								"grid transition-[grid-template-rows,opacity] duration-200 ease-out",
								settingsOpen
									? "grid-rows-[1fr] opacity-100"
									: "grid-rows-[0fr] opacity-0 pointer-events-none",
							)}
						>
							<div className="overflow-hidden">
								<div className="mt-3">
									<nav className="flex flex-col gap-1">
										{settingsLinks.map((item) => (
											<NavRow
												key={item.href}
												item={item}
												active={pathname === item.href}
											/>
										))}
									</nav>
								</div>
							</div>
						</div>
					</div>
				</div>

				<div className="mt-auto pt-4">
					<button
						type="button"
						onClick={() => setIsCustomizeOpen(true)}
						className={cn(
							"flex h-14 w-full items-center justify-center gap-2 rounded-xl px-3",
							"bg-gradient-to-br from-blue-600/80 via-blue-600/90 to-indigo-600/70 backdrop-blur-xl",
							"border border-white/20 text-white",
							"transition-all duration-200",
							"hover:bg-blue-600/90 hover:shadow-md hover:shadow-blue-700/20",
							"active:translate-y-[1px]",
							"focus:outline-none focus:ring-2 focus:ring-blue-400/30",
						)}
					>
						<GridIcon />
						<span className="text-sm">{t.customizeDashboard}</span>
					</button>

					<div className="mt-2 md:hidden">
						<LogoutButton
							label={dictionary.navigation.logout}
							loadingLabel={dictionary.navigation.loggingOut}
						/>
					</div>
				</div>

				<CustomizeDashboardModal
  					open={isCustomizeOpen}
  					onClose={() => setIsCustomizeOpen(false)}
  					cards={DASHBOARD_CARDS}
  					kpis={DASHBOARD_KPI_DEFINITIONS}
					/>
			</div>
			</aside>
		</>
	);
}

	function DropdownHeader({
	label,
	open,
	onToggle,
	icon,
	badge,
	controls,
	}: {
	label: string;
	open: boolean;
	onToggle: () => void;
	icon: ReactNode;
	badge?: string;
	controls?: string;
	}) {
	return (
		<button
			type="button"
			onClick={onToggle}
			aria-expanded={open}
			aria-controls={controls}
			className={cn(glassBase, glassHover, open && glassActive)}
		>
			<span className="inline-flex items-center gap-2 text-sm text-slate-700/70">
				<span
					className={cn(
						"inline-flex h-8 w-8 items-center justify-center rounded-lg",
						"bg-white/10 border border-white/20",
						open && "border-blue-400/40 text-blue-700",
					)}
				>
					{icon}
				</span>
				{label}
			</span>
				{badge ? (
		<span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">
		{badge}
	</span>
	) : null}

	<ChevronIcon
	className={cn(
		"opacity-80 transition-transform duration-200",
		open && "rotate-180",
	)}
	/>	

		</button>
	);
}

function RowShell({
	active,
	children,
	className,
}: {
	active?: boolean;
	children: ReactNode;
	className?: string;
}) {
	return (
		<div className={cn("relative", className)}>
			{active && (
				<span className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-blue-600" />
			)}
			{children}
		</div>
	);
}

function ActionRow({
  label,
  icon,
  onClick,
  disabled = false,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        glassBase,
        glassHover,
        "text-left text-sm font-normal text-slate-700/70",
        disabled && "cursor-not-allowed opacity-60"
      )}
    >
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 border border-white/20">
        {icon}
      </span>

      <span>{label}</span>
    </button>
  );
}

function NavRow({ item, active }: { item: NavItem; active: boolean }) {
	return (
		<RowShell active={active}>
			<Link
				href={item.href}
				className={cn(
					glassBase,
					glassHover,
					active && glassActive,
					active ? "text-zinc-900" : "text-zinc-700/90",
				)}
			>
				<span
					className={cn(
						"inline-flex h-8 w-8 items-center justify-center rounded-lg",
						"bg-white/10 border border-white/20",
						active && "border-blue-400/40 text-blue-700",
					)}
				>
					{item.icon}
				</span>

				<span className="text-sm text-slate-700/70">{item.label}</span>
			</Link>
		</RowShell>
	);
}

function ChevronIcon({ className }: { className?: string }) {
	return (
		<svg
			width="18"
			height="18"
			viewBox="0 0 24 24"
			fill="none"
			className={className}
			aria-hidden="true"
		>
			<path
				d="M6 9l6 6 6-6"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
			/>
		</svg>
	);
}

function GridIcon() {
	return (
		<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
			<path
				d="M4 4h6v6H4V4zm10 0h6v6h-6V4zM4 14h6v6H4v-6zm10 0h6v6h-6v-6z"
				stroke="currentColor"
				strokeWidth="2"
			/>
		</svg>
	);
}

function AppsIcon() {
	return (
		<svg width="18" height="18" viewBox="0 0 24 24" fill="none">
			<path
				d="M7 3v2M17 3v2M4 8h16M6 6h12a2 2 0 012 2v12a2 2 0 01-2 2H6a2 2 0 01-2-2V8a2 2 0 012-2z"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
			/>
		</svg>
	);
}



export function SettingsIcon({ className = "" }: { className?: string }) {
	return (
		<svg
			viewBox="0 0 24 24"
			width="18"
			height="18"
			fill="none"
			className={className}
			aria-hidden="true"
		>
			<path
				d="M4 21v-7"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
			/>
			<path
				d="M4 10V3"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
			/>
			<path
				d="M12 21v-9"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
			/>
			<path
				d="M12 8V3"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
			/>
			<path
				d="M20 21v-5"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
			/>
			<path
				d="M20 12V3"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
			/>
			<path
				d="M2 14h4"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
			/>
			<path
				d="M10 12h4"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
			/>
			<path
				d="M18 16h4"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
			/>
		</svg>
	);
}
function HistoryIcon() {
    return (
        <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
        >
            <path
                d="M3 12a9 9 0 1 0 3-6.7L3 8"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
            />

            <path
                d="M3 3v5h5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
            />

            <path
                d="M12 7v5l3 2"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}
function RefreshIcon({ className = "" }: { className?: string }) {
	return (
		<svg
			className={className}
			width="18"
			height="18"
			viewBox="0 0 24 24"
			fill="none"
			aria-hidden="true"
		>
			<path
				d="M21 12a9 9 0 1 1-2.64-6.36"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
			<path
				d="M21 3v6h-6"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

function AnalyticsIcon() {
	return (
		<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
			<path
				d="M5 12v7M12 5v14M19 9v10"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
			/>
		</svg>
	);
}

function ShieldIcon() {
	return (
		<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
			<path
				d="M12 2l8 4v6c0 5-3.4 9.4-8 10-4.6-.6-8-5-8-10V6l8-4z"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

function _LinkIcon() {
	return (
		<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
			<path
				d="M10 13a5 5 0 007 0l2-2a5 5 0 00-7-7l-1 1"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
			/>
			<path
				d="M14 11a5 5 0 01-7 0l-2 2a5 5 0 007 7l1-1"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
			/>
		</svg>
	);
}

function KeyIcon() {
	return (
		<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
			<path
				d="M21 10l-6 6h-3v3H9v3H6v-3.5l7.2-7.2A5 5 0 1121 10z"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinejoin="round"
				strokeLinecap="round"
			/>
			<path
				d="M16.5 8.5h.01"
				stroke="currentColor"
				strokeWidth="3"
				strokeLinecap="round"
			/>
		</svg>
	);
}
function ConnectorDot({ status }: { status: ConnectorStatus }) {
	if (status === "active") {
		return (
			<span className="h-2.5 w-2.5 rounded-full bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.12)]" />
		);
	}

	if (status === "awaiting-data") {
		return (
			<span className="h-2.5 w-2.5 rounded-full border-2 border-emerald-500 bg-transparent" />
		);
	}

	if (status === "failed") {
		return (
			<span className="h-2.5 w-2.5 rounded-full bg-orange-400 shadow-[0_0_0_3px_rgba(251,146,60,0.14)]" />
		);
	}

	return <span className="h-2.5 w-2.5 rounded-full border border-slate-300 bg-white" />;
}
