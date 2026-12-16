"use client";
import { useTranslation } from "@/components/settings/LocalizedText";
import { useEffect, useRef, useState } from "react";
import { AppButton, AppPanel } from "@/components/ui";
export function AttendanceQr({ code, name }: { code: string; name: string }) {
    const t = useTranslation();
    const canvas = useRef<HTMLCanvasElement>(null), [error, setError] = useState(""), [ready, setReady] = useState(false);
    useEffect(() => {
        let cancelled = false;
        import("qrcode").then(async QRCode => {
            if (cancelled || !canvas.current) return;
            await QRCode.toCanvas(canvas.current, code, { width: 256, margin: 4, errorCorrectionLevel: "M" });
            if (!cancelled) setReady(true);
        }).catch(() => { if (!cancelled) setError("Unable to generate QR. Reopen this student to retry."); });
        return () => { cancelled = true; };
    }, [code]);
    function download() {
        const a = document.createElement("a"); a.href = canvas.current!.toDataURL("image/png"); a.download = "attendance-qr.png"; a.click();
    }
    function print() {
        const popup = window.open("", "_blank", "width=450,height=600");
        if (!popup) { setError("Allow the print window, or download the QR to print it."); return; }
        popup.opener = null;
        const heading = popup.document.createElement("h1"); heading.textContent = name;
        const img = popup.document.createElement("img"); img.alt = t("Student attendance QR"); img.src = canvas.current!.toDataURL("image/png");
        const caption = popup.document.createElement("p"); caption.textContent = `Lab Lords · ${t("Supervised attendance")}`;
        popup.document.body.append(heading, img, caption); img.onload = () => { popup.focus(); popup.print(); };
    }
    return <AppPanel density="compact" title={t.owned("Student card for staff scanning")} aria-label={t("Student attendance QR")} contentClassName="space-y-3">
        <canvas ref={canvas} aria-label={t("Attendance QR for {name}", { name })} className="mx-auto block !h-auto max-w-full rounded-[var(--ui-radius-control)]" />
        {error && <p role="alert" className="text-sm text-[color:var(--ui-form-error-text)]">{t.error(error)}</p>}
        <div className="flex flex-wrap gap-2"><AppButton density="compact" variant="secondary" disabled={!ready} onClick={download}>{t("Download QR")}</AppButton><AppButton density="compact" variant="secondary" disabled={!ready} onClick={print}>{t("Print QR")}</AppButton></div>
        <p className="text-xs leading-5 text-[color:var(--text-muted)]">{t("This code contains an opaque attendance identifier. It grants no account access and is for supervised front-desk use.")}</p>
    </AppPanel>;
}
