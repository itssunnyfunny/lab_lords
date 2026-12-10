import Link from "next/link";
import { LocalizedError, useTranslation } from "@/components/settings/LocalizedText";
import { useUserPreferences } from "@/components/settings/UserPreferencesApplier";
import { AppButton, AppPanel, PageShell } from "@/components/ui";
import { appActionClassName } from "@/components/ui/AppButton";
import { labelImportStatus } from "@/importing/utils/import-wizard-view-model";
import type { RetiredImportDetail } from "./types";

export function RetiredImportNotice({ branchId, detail, canImport, error, onRefresh }: {
    branchId: string; detail: RetiredImportDetail; canImport: boolean; error: string | null; onRefresh: () => void;
}) {
    const t = useTranslation();
    const { formatNumber } = useUserPreferences();
    const summary = detail.retiredSummary;
    const saveRun = detail.latestRun?.kind === "COMMIT" ? detail.latestRun : null;
    const unsettled = saveRun ? ["QUEUED", "RUNNING", "RETRYABLE_FAILURE", "CANCEL_REQUESTED"].includes(saveRun.status)
        : detail.status === "COMMITTING";
    const hasSavedRows = !!summary && summary.completedRows + summary.partiallySavedRows > 0;
    const showResults = !!saveRun || hasSavedRows || ["COMMITTING", "COMMITTED", "PARTIAL"].includes(detail.status);
    const outstanding = summary ? Math.max(0, summary.totalRows - summary.completedRows - summary.partiallySavedRows - summary.leftOutRows) : 0;

    return <PageShell className="ui-record-page">
        <header className="ui-record-header"><div>
            <h1>{t("This import is read-only")}</h1>
            {detail.fileName && <p className="mt-1 break-words text-sm">{detail.fileName}</p>}
        </div></header>
        <AppPanel density="compact" contentClassName="space-y-4">
            <p>{t("This import was created with an older assistant.")}</p>
            <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <div><dt className="inline">{t("Status")} · </dt><dd className="inline">{t.owned(labelImportStatus(detail.status))}</dd></div>
                {saveRun && <div><dt className="inline">{t("Last save")} · </dt><dd className="inline">{t.owned(labelImportStatus(saveRun.status))}</dd></div>}
            </dl>
            {showResults && summary && <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {([
                    ["Rows fully imported", summary.completedRows],
                    ["Rows partly saved", summary.partiallySavedRows],
                    ["Rows left out", summary.leftOutRows],
                    ["Rows without saved work", outstanding],
                ] as const).map(([label, count]) => <div key={label}>
                    <dt className="text-sm text-[color:var(--text-secondary)]">{t(label)}</dt>
                    <dd className="mt-1 text-2xl font-semibold tabular-nums">{formatNumber(count)}</dd>
                </div>)}
            </dl>}
            {unsettled && <p>{t("A save is still pending. Wait for its result before uploading rows from this import.")}</p>}
            {!unsettled && showResults && summary && outstanding > 0 && <p>{t("For a new import, upload only the outstanding rows that have no saved work.")}</p>}
            {!!summary?.partiallySavedRows && <p>{t("Check partly saved rows against the branch records and finish their missing details there.")}</p>}
            {error && <p role="alert"><LocalizedError error={error} /></p>}
            <div className="flex flex-wrap gap-3">
                {unsettled && <AppButton density="compact" onClick={onRefresh}>{t("Refresh progress")}</AppButton>}
                {hasSavedRows && <Link className={appActionClassName("secondary")} href={`/branch/${branchId}/students`}>{t("View saved students")}</Link>}
                <Link className={appActionClassName("secondary")} href={`/branch/${branchId}/onboarding/import`}>
                    {t(canImport && !unsettled ? "Start a new import" : "All imports")}
                </Link>
            </div>
        </AppPanel>
    </PageShell>;
}
