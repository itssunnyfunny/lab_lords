"use client";
import { useId } from "react";
import { LANGUAGE_OPTIONS, type InterfaceLanguage } from "@/lib/i18n/language";
import { translate } from "@/lib/i18n";
import { useLanguagePreference } from "./useLanguagePreference";
import { formControlClass } from "@/components/ui/formSurface";

export function LanguageControls({ documentOnly = false, compact = false }: { documentOnly?: boolean; compact?: boolean }) {
    const { preferences, save, busy, result } = useLanguagePreference();
    const controlId = useId();
    const fields = documentOnly ? ["documentLanguage"] as const : compact ? ["interfaceLanguage"] as const : ["interfaceLanguage", "documentLanguage"] as const;
    if (preferences.ownerKey === "signed-out") return null;
    return <div className={compact ? "max-w-32 text-xs" : "space-y-3 p-4 text-sm"}>
        {fields.map(field => <label key={field} htmlFor={`${controlId}-${field}`} className="block space-y-1">
            <span id={`${controlId}-${field}-label`} className={compact ? "sr-only" : "block"}>{translate(preferences.interfaceLanguage, field === "interfaceLanguage" ? "Interface language" : "Document language")}</span>
            <select id={`${controlId}-${field}`} data-workspace-filter aria-labelledby={`${controlId}-${field}-label`} className={`${formControlClass} min-h-11 w-full px-2`} value={preferences[field]} disabled={busy}
                onChange={e => void save(field, e.target.value as InterfaceLanguage)}>
                {LANGUAGE_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
        </label>)}
        {!compact && !documentOnly && <p>{translate(preferences.interfaceLanguage, "Screen language does not change messages, receipts, reports or date settings.")}</p>}
        {result && <p role="status">{translate(preferences.interfaceLanguage, result)}</p>}
    </div>;
}
