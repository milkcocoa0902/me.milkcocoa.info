import type { ReactNode } from "react";

type PanelProps = {
    interactive?: boolean;
    className?: string;
    bodyClassName?: string;
    children: ReactNode;
};

export function Panel({
    interactive,
    className = "",
    bodyClassName = "p-5 sm:p-6",
    children,
}: PanelProps) {
    const hover = interactive ? "group transition-colors hover:border-slate-600" : "";

    return (
        <div className={`rounded-2xl border border-slate-800 bg-slate-900 ${hover} ${className}`}>
            <div className={bodyClassName}>{children}</div>
        </div>
    );
}

export function Tag({children}: {children: ReactNode}) {
    return (
        <span className="max-w-full rounded-md bg-slate-800 px-2.5 py-1 font-mono text-xs text-slate-200 wrap-anywhere">
            {children}
        </span>
    );
}
