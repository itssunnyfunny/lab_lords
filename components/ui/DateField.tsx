"use client";
import { notifyWorkspaceEdit } from "@/lib/workspaceNavigationGuard";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef, type KeyboardEvent } from "react";
import { useTranslation } from "@/components/settings/LocalizedText";
import { formatPreferenceDate, useUserPreferences } from "@/components/settings/UserPreferencesApplier";
import { dashboardToday } from "@/lib/dashboardMath";
import { cn } from "@/lib/utils";
import { Dialog } from "./Dialog";
import { formControlClass, formLabelClass } from "./formSurface";

export type DateFieldProps = Omit<ComponentPropsWithoutRef<"input">,
    "value" | "type" | "min" | "max" | "onChange" | "defaultValue"> & {
    label?: string;
    type?: "date" | "month";
    value: string;
    min?: string;
    max?: string;
    today?: string;
    onValueChange: (value: string) => void;
};

// Values are calendar days, never instants in the device timezone.
function calendarDate(iso: string) {
    return new Date(iso + "T00:00:00Z");
}
function iso(date: Date) {
    if (date.getUTCFullYear() < 1) return "0001-01-01";
    if (date.getUTCFullYear() > 9999) return "9999-12-31";
    return date.toISOString().slice(0, 10);
}
function changeMonth(day: string, delta: number) {
    const date = calendarDate(day);
    const original = date.getUTCDate();
    date.setUTCMonth(date.getUTCMonth() + delta + 1, 0);
    date.setUTCDate(Math.min(original, date.getUTCDate()));
    return iso(date);
}

export function DateField({ id, label, value, type = "date", today, onValueChange, className, min, max, ...input }: DateFieldProps) {
    const uid = useId();
    const controlId = id ?? uid;
    const preferences = useUserPreferences();
    const t = useTranslation();
    const [open, setOpen] = useState(false);
    const field = useRef<HTMLInputElement>(null);
    const calendarEdit = useRef<string | null>(null);
    // Notify input-based draft guards from the owning field after React has
    // committed the selection. Typing already sends its own input event.
    useLayoutEffect(() => {
        const selected = calendarEdit.current;
        calendarEdit.current = null;
        if (selected === value && field.current) notifyWorkspaceEdit(field.current);
    }, [open, value]);
    const disabled = input.disabled || input.readOnly;
    const name = input["aria-label"] || label || t("Date");
    const day = type === "month" ? value + "-01" : value;
    const validDay = /^\d{4}-\d\d-\d\d$/.test(day) && Number.isFinite(calendarDate(day).getTime()) && iso(calendarDate(day)) === day;
    const formatted = validDay ? type === "month"
        ? preferences.formatDate(day, { month: "short", year: "numeric", timeZone: "UTC" })
        : formatPreferenceDate(day, { ...preferences, timezone: "UTC" }) : "";

    return (
        <div className="ui-calendar-field">
            {label && <label className={formLabelClass} htmlFor={controlId}>{label}</label>}
            <div className="ui-calendar-control">
                <input {...input} ref={field} id={controlId} className={cn(formControlClass, className)}
                    type={type} value={value} min={min} max={max}
                    onChange={event => onValueChange(event.currentTarget.value)}
                    onKeyDown={event => {
                        input.onKeyDown?.(event);
                        if (!event.defaultPrevented && event.altKey && event.key === "ArrowDown" && !disabled) {
                            event.preventDefault();
                            setOpen(true);
                        }
                    }} />
                <span className="ui-calendar-value" aria-hidden="true" data-empty={!formatted}>
                    {formatted || input.placeholder || (type === "month" ? t("Choose a month") : t("Choose a date"))}
                </span>
                <button type="button" className="ui-calendar-trigger" aria-label={t("Open calendar for {field}", { field: name })}
                    aria-haspopup="dialog" aria-expanded={open} disabled={disabled}
                    onClick={event => { event.currentTarget.focus(); setOpen(true); }}>
                    <CalendarDays size={18} aria-hidden="true" />
                </button>
            </div>
            {open && !disabled && <Calendar
                title={name} selected={validDay ? value : ""} monthOnly={type === "month"}
                min={min} max={max} today={today || dashboardToday(new Date(), preferences.timezone)}
                onClose={() => setOpen(false)} onSelect={next => {
                    setOpen(false);
                    if (next === value) return;
                    calendarEdit.current = next;
                    onValueChange(next);
                }}
            />}
        </div>
    );
}

function Calendar({ title, selected, monthOnly, min, max, today, onSelect, onClose }: {
    title: string; selected: string; monthOnly: boolean; min?: string; max?: string; today: string;
    onSelect: (value: string) => void; onClose: () => void;
}) {
    const preferences = useUserPreferences();
    const locale = preferences.interfaceLanguage === "hi" ? "hi-IN" : preferences.locale;
    const t = useTranslation();
    const grid = useRef<HTMLDivElement>(null);
    const bounds = (key: string) => (!min || key >= min) && (!max || key <= max);
    const keyOf = (day: string) => monthOnly ? day.slice(0, 7) : day;
    const toDay = (key: string) => monthOnly ? key + "-01" : key;
    const clamp = (day: string) => min && keyOf(day) < min ? toDay(min) : max && keyOf(day) > max ? toDay(max) : day;
    const [cursor, setCursor] = useState(() => clamp(selected ? toDay(selected) : today));
    const date = calendarDate(cursor);
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    const first = calendarDate(cursor.slice(0, 7) + "-01");
    const last = calendarDate(cursor);
    last.setUTCMonth(month + 1, 0);
    const fieldFormat = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...options });
    const monthName = fieldFormat({ month: "long" });
    const dayName = fieldFormat({ weekday: "short" });
    const cellName = fieldFormat({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const months = Array.from({ length: 12 }, (_, i) => {
        const start = calendarDate(iso(first));
        start.setUTCMonth(i);
        const end = calendarDate(iso(start));
        end.setUTCMonth(i + 1, 0);
        return { name: monthName.format(start), key: iso(start).slice(0, 7),
            disabled: (!!min && keyOf(iso(end)) < min) || (!!max && keyOf(iso(start)) > max) };
    });
    const step = monthOnly ? 12 : 1;
    const move = (delta: number) => clamp(changeMonth(cursor, delta));
    const previous = move(-step);
    const next = move(step);
    const period = (day: string) => day.slice(0, monthOnly ? 4 : 7);
    const cells = monthOnly ? months : Array.from({ length: last.getUTCDate() }, (_, i) => {
        const key = cursor.slice(0, 8) + String(i + 1).padStart(2, "0");
        return { key, name: String(i + 1), disabled: !bounds(key) };
    });
    const firstYear = Math.max(1, year - 75, min ? Number(min.slice(0, 4)) : 1);
    const lastYear = Math.min(9999, year + 25, max ? Number(max.slice(0, 4)) : 9999);

    function navigate(event: KeyboardEvent<HTMLDivElement>) {
        const delta = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: monthOnly ? -3 : -7, ArrowDown: monthOnly ? 3 : 7 };
        let target = cursor;
        if (event.key === "PageUp" || event.key === "PageDown") {
            target = event.key === "PageUp" ? previous : next;
        } else if (event.key in delta) {
            const amount = delta[event.key as keyof typeof delta];
            if (monthOnly) target = move(amount);
            else {
                const day = calendarDate(cursor);
                day.setUTCDate(day.getUTCDate() + amount);
                target = clamp(iso(day));
            }
        } else return;
        event.preventDefault();
        setCursor(target);
        requestAnimationFrame(() => grid.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus());
    }

    return <Dialog open title={title} onClose={onClose} density="compact" className="ui-calendar-dialog" overlayClassName="app-design-pilot-overlay"
        footer={<>
            <button type="button" disabled={!bounds(keyOf(today))} onClick={() => onSelect(keyOf(today))}>
                {monthOnly ? t("This month") : t("Today")}
            </button>
            <button type="button" disabled={!selected} onClick={() => onSelect("")}>{t("Clear")}</button>
        </>}>
        {/* Browsing years or months in this portal does not edit the underlying form. */}
        <div className="ui-calendar-nav" onInput={event => event.stopPropagation()}>
            <button type="button" disabled={period(previous) === period(cursor)}
                aria-label={monthOnly ? t("Previous year") : t("Previous month")} onClick={() => setCursor(previous)}>
                <ChevronLeft size={18} aria-hidden="true" />
            </button>
            {!monthOnly && <select value={month} aria-label={t("Calendar month")}
                onChange={event => setCursor(move(Number(event.target.value) - month))}>
                {months.map((item, index) => <option key={item.key} value={index} disabled={item.disabled}>{item.name}</option>)}
            </select>}
            <select value={year} aria-label={t("Calendar year")}
                onChange={event => setCursor(move(12 * (Number(event.target.value) - year)))}>
                {Array.from({ length: Math.max(0, lastYear - firstYear + 1) }, (_, i) =>
                    <option key={i} value={i + firstYear}>{i + firstYear}</option>)}
            </select>
            <button type="button" disabled={period(next) === period(cursor)}
                aria-label={monthOnly ? t("Next year") : t("Next month")} onClick={() => setCursor(next)}>
                <ChevronRight size={18} aria-hidden="true" />
            </button>
        </div>
        <div ref={grid} role="group" aria-label={monthOnly ? String(year) : monthName.format(date) + " " + year}
            className={cn("ui-calendar-grid", monthOnly && "ui-calendar-months")} onKeyDown={navigate}>
            {!monthOnly && Array.from({ length: 7 }, (_, i) =>
                <span key={i} aria-hidden="true">{dayName.format(new Date(Date.UTC(2024, 0, i + 1)))}</span>)}
            {cells.map((item, index) => {
                const active = item.key === keyOf(cursor);
                return <button type="button" key={item.key} disabled={item.disabled}
                    aria-label={monthOnly ? item.name + " " + year : cellName.format(calendarDate(item.key))}
                    aria-pressed={item.key === selected} aria-current={item.key === keyOf(today) ? "date" : undefined}
                    data-dialog-initial-focus={active || undefined} tabIndex={active ? 0 : -1}
                    style={!monthOnly && index === 0 ? { gridColumnStart: ((first.getUTCDay() + 6) % 7) + 1 } : undefined}
                    onClick={() => onSelect(item.key)}>{item.name}</button>;
            })}
        </div>
    </Dialog>;
}
