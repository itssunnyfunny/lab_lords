"use client";

import { useState, type ReactNode } from "react";
import { useTranslation } from "@/components/settings/LocalizedText";
import { DeskField, DeskSelect } from "./DeskForm";

export function CallbackPlan({ date, today, children }: {date: string; today: string; children: ReactNode}) {
    const t = useTranslation();
    const [closing, setClosing] = useState(false);
    return <>
        <DeskField name="outcome" label="Call outcome" maxLength={240} required placeholder="What did the caller decide?" />
        <DeskSelect label="Next step" name="action" value={closing ? "close" : "reschedule"}
            onValueChange={value => setClosing(value === "close")}>
            <option value="reschedule">{t.owned("Schedule another call")}</option>
            <option value="close">{t.owned("Close enquiry")}</option>
        </DeskSelect>
        <fieldset hidden={closing} disabled={closing} className="min-w-0">
            <DeskField name="nextContact" label="Callback date" type="date" today={today} min={today} defaultValue={date < today ? today : date} required />
        </fieldset>
        {closing && <>
            <p className="text-sm">{t.owned("The enquiry moves to Closed. No student or fee will be created.")}</p>
            <input type="hidden" name="nextContact" value={date} />
        </>}
        {children}
    </>;
}
