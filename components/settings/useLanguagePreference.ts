"use client";

import { useRef, useState } from "react";
import type { InterfaceLanguage } from "@/lib/i18n/language";
import { notifyUserPreferencesChanged, useUserPreferences } from "./UserPreferencesApplier";

export function useLanguagePreference() {
    const preferences = useUserPreferences();
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState<"Saved" | "Unable to save language. Try again." | null>(null);
    const inFlight = useRef(false);
    async function save(field: "interfaceLanguage" | "documentLanguage", value: InterfaceLanguage) {
        if (inFlight.current) return false;
        inFlight.current = true; setBusy(true); setResult(null);
        try {
            const response = await fetch("/api/users/me", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [field]: value }) });
            if (!response.ok) throw new Error("save");
            // Publish only the requested field. A concurrent profile save cannot change other purposes.
            notifyUserPreferencesChanged({ [field]: value }, preferences.ownerKey);
            setResult("Saved");
            return true;
        } catch {
            setResult("Unable to save language. Try again.");
            return false;
        }
        finally { inFlight.current = false; setBusy(false); }
    }
    return { preferences, save, busy, result };
}
