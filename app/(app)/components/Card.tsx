// app/components/Card.tsx
import type * as React from "react";
import { ConnectorLogo, hasConnectorLogo } from "./ConnectorLogo";

type SourceBadge = {
  label: string;
  connected?: boolean;
  variant?: "default" | "success" | "warning" | "danger";
};

type CardProps = React.HTMLAttributes<HTMLDivElement> & {
  title?: string;
  subtitle?: string;
  subtitleVariant?: "default" | "muted" | "inverse" | "kpi";
  rightSlot?: React.ReactNode;
  sources?: SourceBadge[];
  updatedLabel?: string;
  hasConnectedSource?: boolean;
};

export function Card({
  title,
  subtitle,
  subtitleVariant = "default",
  rightSlot,
  sources,
  updatedLabel,
  hasConnectedSource = sources?.some((source) => source.connected),
  className = "",
  children,
  ...props
}: CardProps) {
  const subtitleClass =
    subtitleVariant === "inverse"
      ? "text-white/70"
      : subtitleVariant === "muted"
        ? "text-slate-300"
        : subtitleVariant === "kpi"
          ? "text-[14px] font-medium leading-4 text-slate-400"
          : "text-[#8A96AB]";

  return (
    <section className={["soft-card p-5", className].join(" ")} {...props}>
      {(title || subtitle || rightSlot || updatedLabel || sources?.length) && (
        <header className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {title && (
              <h3
                className={`text-lg leading-6 ${hasConnectedSource ? "text-[#4f46e5]" : "text-slate-900"}`}
              >
                {title}
              </h3>
            )}

            {sources && sources.length > 0 && (
              <div className="mt-3 mb-2 flex flex-wrap items-center gap-2">
                <span className="sr-only">Source</span>

                {sources.map(({ label, connected }) =>
                  hasConnectorLogo(label) ? (
                    <span
                      key={label}
                      className={connected ? "inline-flex shrink-0 [&>svg]:text-[#4f46e5]" : "inline-flex shrink-0"}
                    >
                      <ConnectorLogo label={label} />
                    </span>
                  ) : (
                    <span key={label} className="text-xs font-medium text-slate-700">
                      {label}
                    </span>
                  ),
                )}
              </div>
            )}

            {subtitle && (
              <p className={`mt-1 max-w-[260px] whitespace-nowrap text-[10px] leading-3 ${subtitleClass}`}>
                {subtitle}
              </p>
            )}
          </div>

          {(updatedLabel || rightSlot) ? (
            <div className="flex shrink-0 items-start gap-3">
              {updatedLabel ? (
                <span className="mr-8 whitespace-nowrap pt-1 text-right text-[10px] font-normal text-slate-500">
                  {updatedLabel}
                </span>
              ) : null}
              {rightSlot ? <div>{rightSlot}</div> : null}
            </div>
          ) : null}
        </header>
      )}

      {children}
    </section>
  );
}
