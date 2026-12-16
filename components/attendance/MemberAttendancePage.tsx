"use client";

import { SignInButton, useUser } from "@clerk/nextjs";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppButton, AppPanel } from "@/components/ui";
import { CircleCheck, Link2, LogIn, LogOut, QrCode } from "lucide-react";
import { useTranslation } from "@/components/settings/LocalizedText";
import { memberAttendanceFetch } from "@/lib/api/memberAttendance";
import { AttendanceRequestError } from "@/lib/api/attendance";
import { attendanceTime } from "@/lib/attendance";
import { decodeAttendanceFragment, memberAttendancePath, type MemberAttendanceState, type MemberVisitInput } from "@/lib/memberAttendance";

const endpoint = "/api/member-attendance";
const scanStorage = "lab-lords:attendance-scan";
type Scan = NonNullable<ReturnType<typeof decodeAttendanceFragment>>;

export function MemberAttendancePage() {
    const t = useTranslation();
    const { isLoaded, isSignedIn, user } = useUser();
    const [scan, setScan] = useState<Scan | null>(null);
    const [scanVersion, setScanVersion] = useState(0);
    useEffect(() => {
        function capture() {
            const hadFragment = Boolean(location.hash);
            const incoming = decodeAttendanceFragment(location.hash);
            if (location.hash) window.history.replaceState(null, "", location.pathname);
            let captured = incoming;
            try {
                if (incoming) {
                    // Keep the fragment out of Clerk redirect/referrer URLs.
                    sessionStorage.setItem(scanStorage, JSON.stringify({ hash: "#" + incoming.purpose + "=" + incoming.token,
                        until: Date.now() + (incoming.purpose === "invite" ? 600_000 : 90_000) }));
                } else if (hadFragment) {
                    sessionStorage.removeItem(scanStorage);
                } else {
                    const saved = JSON.parse(sessionStorage.getItem(scanStorage) ?? "null");
                    captured = saved?.until > Date.now() ? decodeAttendanceFragment(saved.hash) : null;
                }
            } catch { /* The current tab can still finish the scan without storage. */ }
            setScan(captured);
        }
        capture();
        function captureNewScan() {
            capture();
            setScanVersion(version => version + 1);
        }
        window.addEventListener("hashchange", captureNewScan);
        return () => window.removeEventListener("hashchange", captureNewScan);
    }, []);
    const clearScan = useCallback(() => {
        try { sessionStorage.removeItem(scanStorage); } catch { /* Storage can be unavailable. */ }
        setScan(null);
    }, []);
    return <main data-app-design-pilot="workspace" className="ui-attendance-member min-h-dvh bg-[color:var(--bg-app)] px-4 py-8 text-[color:var(--text-primary)] sm:py-16">
        <div className="mx-auto max-w-md space-y-4">
        <header className="flex items-center gap-3"><QrCode size={24} aria-hidden /><h1 className="text-2xl font-semibold">{t.owned("Student attendance")}</h1></header>
        <AppPanel density="compact" contentClassName="space-y-5 break-words p-5 sm:p-6">
        {!isLoaded ? <p>{t.owned("Loading…")}</p> : !isSignedIn ? <>
            <p>{t.owned(scan?.purpose === "invite" ? "Sign in on your own phone to accept this private invitation." : "Sign in with your own account to use the desk QR.")}</p>
            <SignInButton mode="modal" forceRedirectUrl={memberAttendancePath} signUpForceRedirectUrl={memberAttendancePath}>
                <AppButton variant="primary" className="w-full" size="lg">{t.owned("Sign in")}</AppButton></SignInButton>
        </> : <MemberActions key={user.id} scan={scan} scanVersion={scanVersion} clearScan={clearScan} />}
    </AppPanel></div></main>;
}

function MemberActions({ scan, scanVersion, clearScan }: { scan: Scan | null; scanVersion: number; clearScan: () => void }) {
    const t = useTranslation();
    const [state, setState] = useState<MemberAttendanceState | null>(null);
    const [loading, setLoading] = useState(true);
    const [readError, setReadError] = useState("");
    const readSequence = useRef(0);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState<{ kind: "error" | "linked" | "visit"; text: string } | null>(null);
    const [retry, setRetry] = useState<MemberVisitInput | null>(null);
    const load = useCallback(async () => {
        const sequence = ++readSequence.current;
        setLoading(true);
        setReadError("");
        try {
            const latest = await memberAttendanceFetch<MemberAttendanceState | null>(endpoint);
            if (sequence === readSequence.current) setState(latest);
        } catch {
            if (sequence === readSequence.current) {
                setState(null);
                setReadError("Attendance unavailable");
            }
        } finally {
            if (sequence === readSequence.current) setLoading(false);
        }
    }, []);
    useEffect(() => {
        const sequence = readSequence;
        void load();
        return () => { sequence.current++; };
    }, [load, scanVersion]);
    async function claim() {
        if (!scan || scan.purpose !== "invite" || busy) return;
        setBusy(true); setNotice(null);
        try {
            await memberAttendanceFetch(endpoint, { kind: "CLAIM", token: scan.token });
            clearScan(); setNotice({ kind: "linked", text: "Account linked. Scan the reception QR." });
        } catch (err) { setNotice({ kind: "error", text: err instanceof Error ? err.message : "Attendance unavailable" }); }
        finally { await load(); setBusy(false); }
    }
    async function record() {
        if (busy || !state || (!retry && scan?.purpose !== "desk")) return;
        const action = retry ?? (state.openVisit ? { kind: "CHECK_OUT", key: crypto.randomUUID(), token: scan!.token,
            visitId: state.openVisit.id, version: state.openVisit.version } : { kind: "CHECK_IN", key: crypto.randomUUID(), token: scan!.token });
        setBusy(true); setNotice(null); setRetry(action);
        try {
            const result = await memberAttendanceFetch<{ message: string }>(endpoint, action);
            setRetry(null); clearScan(); setNotice({ kind: "visit", text: result.message });
            await load();
        } catch (err) {
            const uncertain = err instanceof AttendanceRequestError && err.uncertain;
            if (!uncertain) { setRetry(null); clearScan(); await load(); }
            setNotice({ kind: "error", text: err instanceof Error ? err.message : "Attendance unavailable" });
        } finally { setBusy(false); }
    }
    if (loading) return <p role="status">{t.owned("Loading…")}</p>;
    return <>
        {notice?.kind === "error" && <p role="alert" className="font-medium">{t.owned(notice.text)}</p>}
        {readError ? <div className="space-y-3">
            {notice && notice.kind !== "error" && <p role="status">{t.owned(notice.text)}</p>}
            <p role="alert">{t.owned(readError)}</p><AppButton variant="secondary" onClick={() => void load()}>{t("Retry")}</AppButton>
        </div> : state ? <MemberVisitCard state={state} purpose={scan?.purpose} linked={!scan && notice?.kind === "linked"}
            retry={!!retry} busy={busy} onConfirm={record} /> : scan?.purpose === "invite" ? <>
            <div className="space-y-2">
                <h2 className="text-xl font-semibold">{t.owned("Link your account once")}</h2>
                <p>{t.owned("Accept this invitation only if the desk created it for you.")}</p>
                <p className="text-sm text-[color:var(--text-secondary)]">{t.owned("After linking, scan the reception QR to check in.")}</p>
            </div>
            <AppButton size="lg" className="w-full" icon={Link2} variant="primary" isLoading={busy} onClick={() => void claim()}>
                {t.owned("Link this account to my attendance")}</AppButton>
        </> : <p>{t.owned("Ask your library desk for a personal invitation.")}</p>}
    </>;
}

export function MemberVisitCard({ state, purpose, linked, retry, busy, onConfirm }: {
    state: MemberAttendanceState; purpose?: Scan["purpose"]; linked: boolean; retry: boolean; busy: boolean; onConfirm: () => void;
}) {
    const t = useTranslation();
    const { openVisit } = state;
    const canConfirm = retry || (purpose === "desk" && (state.active || !!openVisit));
    const arrival = openVisit && <p className="text-sm tabular-nums text-[color:var(--text-secondary)]">
        {t("In: {time}", { time: attendanceTime(openVisit.checkIn, openVisit.timezone) })}
    </p>;
    return <>
        <div className="space-y-1 border-b border-[color:var(--ui-panel-compact-border)] pb-4">
            <p className="text-sm text-[color:var(--text-secondary)]">{state.branchName}</p>
            <h2 className="text-xl font-semibold">{state.studentName}</h2>
            {arrival}
        </div>
        {canConfirm ? <>
            {!retry && <p>{t.owned("Check your name and branch before confirming.")}</p>}
            <AppButton size="lg" className="w-full" icon={openVisit ? LogOut : LogIn} variant="primary" isLoading={busy} onClick={onConfirm}>
                {t.owned(retry ? "Retry same action" : openVisit ? "Confirm check out" : "Confirm check in")}
            </AppButton>
        </> : !state.active && !openVisit ? <p role="alert">{t.owned("Check-in is unavailable. Ask the desk for help.")}</p>
            : purpose === "invite" ? <p>{t.owned("This account is already linked. Use the reception QR for a visit.")}</p>
            : <div role="status" className="space-y-2">
                <p className="flex items-center gap-2 text-lg font-semibold"><CircleCheck size={21} aria-hidden />
                    {t.owned(linked ? "Account linked." : openVisit ? "You're checked in." : "You are checked out.")}
                </p>
                <p className="text-[color:var(--text-secondary)]">{t.owned(openVisit
                    ? "Scan the reception QR again when you leave."
                    : linked ? "Scan the reception QR now to check in." : "Scan the reception QR on your next visit.")}</p>
            </div>}
    </>;
}
