"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, LoaderCircle, MonitorPause, QrCode } from "lucide-react";
import { AppPanel, AppButton } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { appActionClassName } from "@/components/ui/AppButton";
import { useTranslation } from "@/components/settings/LocalizedText";
import { memberAttendanceFetch } from "@/lib/api/memberAttendance";
import { AttendanceRequestError } from "@/lib/api/attendance";
import { memberAttendancePath, type AttendanceInviteStatus, type DeskAttendanceInput } from "@/lib/memberAttendance";

type Code = { token: string; expiresAt: string };
const subscribeLocation = () => () => {};
const localDisplay = () => ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);

function ScannableCode({ code, purpose }: { code: Code; purpose: "desk" | "invite" }) {
    const t = useTranslation();
    const ref = useRef<HTMLCanvasElement>(null);
    const [state, setState] = useState<"drawing" | "ready" | "error">("drawing");
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let active = true;
        import("qrcode").then(async qr => {
            if (!active || !ref.current) return;
            await qr.toCanvas(ref.current, window.location.origin + memberAttendancePath + "#" + purpose + "=" + code.token,
                { width: purpose === "desk" ? 420 : 240, margin: 4, errorCorrectionLevel: "M" });
            if (active) setState("ready");
        }).catch(() => { if (active) setState("error"); });
        return () => { active = false; };
    }, [code.token, purpose, attempt]);
    return <div className="grid w-full min-w-0 grid-cols-1 place-items-center">
        {state === "drawing" && <p role="status" className="flex items-center gap-2 py-8"><LoaderCircle className="animate-spin motion-reduce:animate-none" size={20} aria-hidden />{t.owned("Preparing QR…")}</p>}
        {state === "error" && <div role="alert" className="space-y-2 text-center"><p>{t.owned("The QR could not be drawn.")}</p>
            <AppButton density="compact" variant="secondary" onClick={() => { setState("drawing"); setAttempt(value => value + 1); }}>{t("Retry")}</AppButton></div>}
        <canvas role="img" ref={ref} aria-label={t.owned(purpose === "desk" ? "Reception QR" : "Account invitation QR")}
            className={state === "ready" ? "block !h-auto max-w-full rounded-lg bg-white" : "hidden"} />
    </div>;
}

export function ReceptionDisplay({ branchId, branchName }: { branchId: string; branchName: string }) {
    const t = useTranslation();
    const isLocal = useSyncExternalStore(subscribeLocation, localDisplay, () => false);
    const [open, setOpen] = useState(true);
    const [attempt, setAttempt] = useState(0);
    const [code, setCode] = useState<Code | null>(null);
    const [error, setError] = useState("");
    useEffect(() => {
        if (!open) return;
        let active = true;
        let timer: ReturnType<typeof setTimeout>;
        let expiry: ReturnType<typeof setTimeout>;
        async function rotate() {
            try {
                const next = await memberAttendanceFetch<Code>("/api/branches/" + encodeURIComponent(branchId) + "/attendance/reception", { kind: "DISPLAY" });
                if (!active) return;
                const lifetime = Date.parse(next.expiresAt) - Date.now();
                if (!(lifetime > 0)) throw new AttendanceRequestError("Attendance unavailable", true);
                setCode(next);
                setError("");
                clearTimeout(expiry);
                expiry = setTimeout(() => { if (active) setCode(null); }, lifetime);
                timer = setTimeout(rotate, Math.max(1000, Math.min(75_000, lifetime - 15_000)));
            } catch (err) {
                if (!active) return;
                setCode(null);
                setError(err instanceof Error ? err.message : "Attendance unavailable");
                if (err instanceof AttendanceRequestError && err.uncertain) timer = setTimeout(rotate, 10_000);
            }
        }
        timer = setTimeout(() => void rotate(), 0);
        return () => { active = false; clearTimeout(timer); clearTimeout(expiry); };
    }, [open, branchId, attempt]);
    return <main data-app-design-pilot="workspace" className="ui-attendance-reception min-h-dvh bg-[color:var(--bg-app)] px-4 py-5 text-[color:var(--text-primary)] sm:px-8 sm:py-9">
        <div className="mx-auto max-w-4xl space-y-5">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <p className="flex items-center gap-2 font-semibold"><QrCode size={20} aria-hidden />{branchName}</p>
                <a className={appActionClassName("secondary")} href={"/branch/" + encodeURIComponent(branchId) + "/attendance"}><ArrowLeft size={16} aria-hidden />{t.owned("Back to attendance")}</a>
            </header>
            <AppPanel density="compact" contentClassName="grid grid-cols-1 items-center gap-5 sm:p-8 md:grid-cols-2 md:gap-x-8">
                <div className="space-y-2 md:self-end">
                    <p className="text-sm font-medium text-[color:var(--text-secondary)]">{t.owned("Reception QR")}</p>
                    <h1 className="text-2xl font-semibold leading-tight sm:text-4xl">{t.owned(!open ? "Reception QR paused" : error ? "Attendance unavailable" : "Scan to check in or out")}</h1>
                </div>
                <div className="flex min-w-0 flex-col items-center gap-3 md:col-start-2 md:row-span-2 md:row-start-1">
                    <div className="ui-reception-code grid w-full max-w-[24rem] grid-cols-1 place-items-center rounded-xl border border-[color:var(--ui-panel-compact-border)] bg-white p-2 text-center text-slate-800">
                        {!open ? <MonitorPause className="my-12" size={36} aria-hidden /> :
                            error ? <div role="alert" className="space-y-3 px-3"><p>{t.owned(error)}</p><AppButton density="compact" variant="secondary" onClick={() => { setError(""); setAttempt(v => v + 1); }}>{t("Retry")}</AppButton></div> :
                            code ? <ScannableCode key={code.token} code={code} purpose="desk" /> :
                            <p role="status" className="flex items-center gap-2"><LoaderCircle size={20} className="animate-spin motion-reduce:animate-none" aria-hidden />{t.owned("Preparing QR…")}</p>}
                    </div>
                    {open && code && <p className="text-center text-sm text-[color:var(--text-secondary)]">{t.owned("Live QR · refreshes automatically")}</p>}
                </div>
                <div className="space-y-4 md:self-start">
                    {open && !error && <ol className="list-decimal space-y-2 pl-5 text-base leading-7 marker:font-semibold">
                        <li>{t.owned("Scan with your phone camera and open the link.")}</li>
                        <li>{t.owned("Check your name and confirm your arrival or departure.")}</li>
                    </ol>}
                    <p className="text-sm text-[color:var(--text-secondary)]">{t.owned(open && !error
                        ? "First visit? Ask the desk to link your account." : "Ask the desk to record your visit.")}</p>
                </div>
            </AppPanel>
            <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-[color:var(--text-secondary)]">{t.owned("Keep one reception display open per branch.")}</p>
                <AppButton variant="secondary" density="compact" onClick={() => { setCode(null); setError(""); setOpen(!open); }}>
                    {t.owned(open ? "Close reception QR" : "Show reception QR")}</AppButton></div>
            {isLocal && <p className="text-sm leading-6 text-[color:var(--text-secondary)]">{t.owned("This preview runs on this computer. To scan on a phone, open the display at a library address the phone can reach.")}</p>}
        </div>
    </main>;
}

export function MemberInvite({ branchId, studentId, studentName, active }: {
    branchId: string; studentId: string; studentName: string; active: boolean;
}) {
    const t = useTranslation();
    const endpoint = `/api/branches/${encodeURIComponent(branchId)}/attendance/reception`;
    const [status, setStatus] = useState<AttendanceInviteStatus | null>(null);
    const [readError, setReadError] = useState(false), [revision, setRevision] = useState(0);
    const [code, setCode] = useState<Code | null>(null);
    const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(false);
    const [confirm, setConfirm] = useState(false);
    const [removeError, setRemoveError] = useState("");
    const statusHeading = useRef<HTMLParagraphElement>(null);
    const focusResult = useRef(false);
    const removeAction = status === "pending" ? "Cancel account invitation" : "Remove member access";
    useEffect(() => {
        if (!focusResult.current || busy || confirm || (!status && !readError)) return;
        focusResult.current = false;
        // Wait for the nested dialog to release the inert parent and restore its trigger.
        queueMicrotask(() => statusHeading.current?.focus());
    }, [busy, confirm, status, readError, code]);
    useEffect(() => {
        let current = true;
        memberAttendanceFetch<{ status: AttendanceInviteStatus }>(endpoint + "?studentId=" + encodeURIComponent(studentId))
            .then(result => { if (current) setStatus(result.status); })
            .catch(() => { if (current) setReadError(true); });
        return () => { current = false; };
    }, [endpoint, studentId, revision]);
    function refresh() {
        setCode(null); setStatus(null); setReadError(false); setConfirm(false); setRevision(v => v + 1);
    }
    useEffect(() => {
        if (status !== "pending" || busy) return;
        let activeRequest = true;
        let poll: ReturnType<typeof setTimeout>;
        const expiry = code ? setTimeout(refresh, Math.max(0, Date.parse(code.expiresAt) - Date.now())) : undefined;
        async function checkClaim() {
            try {
                const response = await memberAttendanceFetch<{ status: AttendanceInviteStatus }>(endpoint + "?studentId=" + encodeURIComponent(studentId));
                if (!activeRequest) return;
                if (response.status !== "pending") { setStatus(response.status); setCode(null); setConfirm(false); return; }
            } catch { /* The manual refresh and the ten-minute expiry remain available. */ }
            if (activeRequest) poll = setTimeout(checkClaim, 5000);
        }
        poll = setTimeout(checkClaim, 5000);
        return () => { activeRequest = false; clearTimeout(poll); clearTimeout(expiry); };
    }, [code, endpoint, studentId, status, busy]);
    async function act(command: Exclude<DeskAttendanceInput, { kind: "DISPLAY" }>) {
        if (busy) return;
        setBusy(true); setMessage(""); setRemoveError(""); setCode(null);
        try {
            const result = await memberAttendanceFetch<Code | { revoked: true }>(endpoint, command);
            focusResult.current = true;
            if ("token" in result) { setCode(result); setStatus("pending"); }
            else {
                setConfirm(false); setStatus("none");
                setMessage(command.kind === "REVOKE" && command.expectedStatus === "pending"
                    ? "Account invitation cancelled." : "Member attendance access removed.");
            }
        } catch (err) {
            const error = err instanceof Error ? err.message : "Attendance unavailable";
            if (command.kind === "REVOKE") {
                // A pending invitation may have been accepted while the request was in flight.
                // Only offer the same removal again if the desk still sees the same state.
                const latest = await memberAttendanceFetch<{ status: AttendanceInviteStatus }>(
                    endpoint + "?studentId=" + encodeURIComponent(studentId)
                ).catch(() => null);
                if (latest?.status === command.expectedStatus) { setRemoveError(error); return; }
                if (latest) {
                    focusResult.current = true;
                    setMessage(error); setConfirm(false); setStatus(latest.status);
                    return;
                }
            }
            focusResult.current = true;
            setMessage(error);
            refresh();
        } finally { setBusy(false); }
    }
    return <AppPanel density="compact" className="ui-attendance-invite" contentClassName="space-y-3">
        {readError ? <p role="alert" ref={statusHeading} tabIndex={-1}>{t.owned("Could not load invitation status.")}</p> : <p ref={statusHeading} tabIndex={-1} role="status" className="text-sm font-semibold">{t.owned(
            status === "linked" ? "Student account linked." : status === "pending" ? "Account invitation pending." : status === "none" ? "No account linked." : "Loading…")}</p>}
        {!active && <p>{t.owned("Only active students can receive an invitation.")}</p>}
        {active && status === "none" && <p className="text-sm leading-5">{t.owned("Check the student’s identity at the desk. Show the invitation only to that student. It expires in ten minutes.")}</p>}
        {active && status === "pending" && !code && !busy && <p className="text-sm leading-5">{t.owned("Waiting for the student to accept. If they missed the QR, replace the invitation to show a new one.")}</p>}
        {code && <div className="space-y-2 text-center">
            <p className="text-sm leading-5">{t.owned("Show this private QR only to this student. It expires in ten minutes.")}</p>
            <ScannableCode key={code.token} code={code} purpose="invite" />
            <p className="text-sm leading-5">{t.owned("Have the student scan this invitation, sign in on their phone, and confirm the account link.")}</p>
        </div>}
        {active && status === "linked" && <div className="space-y-3"><p className="text-sm leading-5">{t.owned("This student can now scan the reception QR when arriving and leaving.")}</p>
            <a className={appActionClassName("primary")} href={"/student-attendance/reception/" + encodeURIComponent(branchId)} target="_blank" rel="noopener noreferrer">{t.owned("Show reception QR")}<span className="sr-only">{t.owned("Opens in a new tab")}</span></a></div>}
        {active && !code && (status === "none" || status === "pending") && <AppButton density="compact" variant="primary" disabled={busy} onClick={() => void act({ kind: "INVITE", studentId })}>
            {t.owned(status === "pending" ? "Replace account invitation" : "Create account invitation")}</AppButton>}
        {readError && <AppButton density="compact" variant="secondary" disabled={busy} onClick={refresh}>{t("Retry")}</AppButton>}
        {(status === "linked" || status === "pending") && <details key={status} className="ui-context-help text-sm">
            <summary className="min-h-11">{t.owned(status === "linked" ? "Manage account access" : "Manage invitation")}</summary>
            <div className="flex flex-wrap gap-2 pt-2">
                <AppButton density="compact" variant="secondary" disabled={busy} onClick={() => { setRemoveError(""); setConfirm(true); }}>
                    {t.owned(removeAction)}</AppButton>
                {!code && <AppButton density="compact" variant="secondary" disabled={busy} onClick={() => { setMessage(""); refresh(); }}>{t("Refresh")}</AppButton>}
            </div>
        </details>}
        {confirm && (status === "linked" || status === "pending") && <ConfirmDialog
            isOpen title={removeAction} confirmText={removeAction} variant="danger" loading={busy}
            className="ui-attendance-removal" onClose={() => setConfirm(false)} onConfirm={() => act({ kind: "REVOKE", studentId, expectedStatus: status })}
            description={<>
                <strong className="block">{studentName}</strong>
                {t.owned(status === "pending" ? "The student will need a new invitation to link their account." : "This student will lose self check-in access.")}
                {removeError && <span role="alert" className="mt-2 block text-[color:var(--ui-form-error-text)]">{t.owned(removeError)}</span>}
            </>}
        />}
        {message && <p role={message === "Member attendance access removed." || message === "Account invitation cancelled." ? "status" : "alert"}>{t.owned(message)}</p>}
    </AppPanel>;
}
