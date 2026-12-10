import { OwnedLabel, LocalizedError } from "@/components/settings/LocalizedText";
import { CheckCircle2, XCircle } from "lucide-react";
import type { KeyboardEvent, ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import { formControlClass } from "@/components/ui/formSurface";
import { cn } from "@/lib/utils";
import {
    pageInsetSurfaceClass,
    pageMutedTextClass,
    pageSubtleTextClass,
} from "@/components/ui/pageSurface";
import type { ImportWizardTone } from "@/importing/utils/import-wizard-view-model";

export const importFieldClass =
    `${formControlClass} min-h-11 p-2 text-sm`;

export function navigateImportTabs(event: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const tabs = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="tab"]:not(:disabled)')];
    const current = tabs.indexOf(document.activeElement as HTMLButtonElement);
    if (current < 0 || !tabs.length) return;
    event.preventDefault();
    const index = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
        : (current + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    tabs[index].focus();
    tabs[index].click();
}

export function AccessibleTableScroll({
    label,
    children,
    className,
}: {
    label: string;
    children: ReactNode;
    className?: string;
}) {
    return (
        <div
            role="region"
            aria-label={label}
            tabIndex={0}
            className={cn(
                "overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ui-focus-ring)]",
                className
            )}
        >
            {children}
        </div>
    );
}

export function StepNotice({
    tone,
    title,
    message,
}: {
    tone: ImportWizardTone;
    title: string;
    message: string;
}) {
    const Icon = tone === "danger" ? XCircle : CheckCircle2;

    return (
        <div className={cn("flex items-start gap-3 p-3", pageInsetSurfaceClass)}>
            <Icon className={cn(
                "mt-0.5 h-4 w-4 shrink-0",
                tone === "danger" && "text-[color:var(--ui-tone-danger-text)]",
                tone === "warning" && "text-[color:var(--ui-tone-warning-text)]",
                tone === "success" && "text-[color:var(--ui-tone-success-text)]",
                tone === "cyan" && "text-[color:var(--ui-tone-info-text)]",
                tone === "default" && pageSubtleTextClass
            )} />
            <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[color:var(--text-primary)]"><OwnedLabel text={title} /></p>
                    <Badge variant={tone}>{tone}</Badge>
                </div>
                <p className={cn("mt-1 text-xs leading-5", pageMutedTextClass)}>{tone === "danger" ? <LocalizedError error={message} /> : <OwnedLabel text={message} />}</p>
            </div>
        </div>
    );
}
