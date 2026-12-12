"use client";

import { useState, type ReactNode } from "react";
import { useTranslation } from "@/components/settings/LocalizedText";
import { formControlClass, formLabelClass } from "@/components/ui/formSurface";
import { DeskField } from "./DeskForm";

export function CallbackPlan({ date, today, children }: {date: string; today: string; children: ReactNode}) {
    const t = useTranslation();
    const [closing, setClosing] = useState(false);
    return <>
        <DeskField name="outcome" label="Call outcome" maxLength={240} required placeholder="What did the caller decide?" />
        <label className={formLabelClass + " grid gap-1.5"}>{t.owned("Next step")}
            <select className={formControlClass + " min-h-11 px-3 py-2"} name="action"
                onChange={event => setClosing(event.target.value === "close")}>
                <option value="reschedule">{t.owned("Schedule another call")}</option>
                <option value="close">{t.owned("Close enquiry")}</option>
            </select>
        </label>
        {closing ? <>
            <p className="text-sm">{t.owned("The enquiry moves to Closed. No student or fee will be created.")}</p>
            <input type="hidden" name="nextContact" value={date} />
        </> : <DeskField name="nextContact" label="Callback date" type="date" min={today} defaultValue={date < today ? today : date} required />}
        {children}
    </>;
}
