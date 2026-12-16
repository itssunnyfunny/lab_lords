"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { AppButton, Dialog } from "@/components/ui";
import { formControlClass, formLabelClass } from "@/components/ui/formSurface";
import { useTranslation } from "@/components/settings/LocalizedText";
import { attendance } from "@/lib/api/attendance";
import type { AttendancePage, AttendanceRow } from "@/lib/attendance";
import { MemberInvite } from "./ReceptionTools";

export function StudentLinkDialog({ branchId, initialSearch = "", onClose, onHistory }: {
    branchId: string; initialSearch?: string; onClose: () => void; onHistory: (student: AttendanceRow) => void;
}) {
    const t = useTranslation();
    const [search, setSearch] = useState(initialSearch);
    const [cursors, setCursors] = useState<string[]>([]);
    const cursor = cursors.at(-1);
    const firstMatch = useRef<HTMLButtonElement>(null);
    const focusPage = useRef(false);
    const [revision, setRevision] = useState(0);
    const [result, setResult] = useState<AttendancePage | null>(null);
    const [failed, setFailed] = useState(false);
    const [student, setStudent] = useState<AttendanceRow | null>(null);
    const studentHeading = useRef<HTMLHeadingElement>(null);
    const searchField = useRef<HTMLInputElement>(null);
    const query = search.trim();
    useEffect(() => {
        if (!query || student) return;
        let latest = true;
        const timer = setTimeout(() => {
            attendance.list(branchId, { search: query, limit: "10", ...(cursor ? { cursor } : {}) })
                .then(page => { if (latest) setResult(page); })
                .catch(() => { if (latest) setFailed(true); });
        }, 220);
        return () => { latest = false; clearTimeout(timer); };
    }, [branchId, query, cursor, revision, student]);
    useEffect(() => {
        if (student) studentHeading.current?.focus();
        else searchField.current?.focus();
    }, [student]);
    function goToPage(next: string[]) {
        focusPage.current = true;
        setResult(null);
        setFailed(false);
        setCursors(next);
    }
    useEffect(() => {
        if (!focusPage.current || (!result && !failed)) return;
        focusPage.current = false;
        (firstMatch.current ?? searchField.current)?.focus();
    }, [result, failed]);
    return <Dialog open className="ui-attendance-link" density="compact" languagePlacement="header" title={t.owned("Link a student")} onClose={onClose}>
        {student ? <div className="space-y-3">
            <AppButton density="compact" variant="quiet" icon={ArrowLeft} onClick={() => setStudent(null)}>{t.owned("Choose another student")}</AppButton>
            <div>
                <h3 ref={studentHeading} tabIndex={-1} className="text-lg font-semibold">{student.name}</h3>
                <p className="text-sm text-[color:var(--text-secondary)]">{student.phone || t.owned("No mobile number")}</p>
            </div>
            <MemberInvite key={student.id} branchId={branchId} studentId={student.id} studentName={student.name} active={student.status === "ACTIVE"} />
            <AppButton density="compact" variant="quiet" onClick={() => onHistory(student)}>{t.owned("View attendance history")}</AppButton>
        </div> : <div className="space-y-3">
            <p className="text-sm leading-6 text-[color:var(--text-secondary)]">{t.owned("Choose the student at the desk. Check their name and phone before sharing the invitation.")}</p>
            <label className={formLabelClass}>{t("Search name or phone")}
                <input type="search" ref={searchField} data-workspace-filter data-dialog-initial-focus maxLength={100} value={search}
                    className={formControlClass + " mt-1 min-h-11 w-full p-2"} onChange={e => {
                        const next = e.target.value;
                        if (next.trim() !== query) { focusPage.current = false; setResult(null); setFailed(false); setCursors([]); }
                        setSearch(next);
                    }} />
            </label>
            {query && (failed ? <div role="alert"><p>{t.owned("Attendance unavailable")}</p><AppButton density="compact" variant="secondary"
                onClick={() => { setFailed(false); setRevision(v => v + 1); }}>{t("Retry")}</AppButton></div> : !result ? <p role="status">{t.owned("Loading…")}</p> :
                <><ul className="divide-y divide-[color:var(--ui-panel-compact-border)]">
                    {result.items.map((row, index) => <li key={row.id}><AppButton ref={index === 0 ? firstMatch : undefined} density="compact" variant="quiet" className="w-full !justify-between gap-2 !text-left"
                        rightIcon={ChevronRight} onClick={() => setStudent(row)}><span className="min-w-0"><strong>{row.name}</strong>
                        <span className="block text-xs font-normal tabular-nums">{row.phone || t.owned("No mobile number")} · {t.owned(row.status.toLowerCase())}</span></span></AppButton></li>)}
                </ul>
                    {!result.items.length && <p role="status">{t.owned("No students match this search.")}</p>}
                    {(cursor || result.nextCursor) && <div className="flex flex-wrap gap-2">
                        {cursor && <AppButton density="compact" variant="secondary" onClick={() => goToPage(cursors.slice(0, -1))}>{t("Previous page")}</AppButton>}
                        {result.nextCursor && <AppButton density="compact" variant="secondary" onClick={() => goToPage([...cursors, result.nextCursor!])}>{t("Next page")}</AppButton>}
                    </div>}
                </>)}
        </div>}
    </Dialog>;
}
