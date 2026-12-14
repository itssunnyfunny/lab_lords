import { cn } from "@/lib/utils";

const inks = [
    "var(--ui-tone-info-text)",
    "var(--ui-tone-neutral-text)",
    "var(--ui-tone-success-text)",
    "var(--ui-tone-warning-text)",
    "var(--ui-tone-insight-text)",
] as const;

/** A decorative reader. Its ink follows the displayed name, never fee or enrolment status. */
export function StudentMark({ name, className }: { name: string; className?: string }) {
    let hash = 0;
    for (const letter of name.trim().normalize().toLowerCase()) {
        hash = (hash * 31 + letter.codePointAt(0)!) >>> 0;
    }
    const ink = inks[hash % inks.length];

    return (
        <svg aria-hidden="true" focusable="false" className={cn("ui-student-mark", className)}
            width="32" height="32" viewBox="0 0 32 32" fill={ink}>
            <rect width="32" height="32" rx="10" opacity=".11" />
            <circle cx="16" cy="10" r="3.6" />
            <path d="M15.2 16.8c-2-1.6-4.8-2.5-8.1-2.7a.9.9 0 0 0-1 .9v7.1c0 .5.4.9.9.9 3.5.2 6.1 1.1 8.2 2.6z" />
            <path d="M16.8 16.8c2-1.6 4.8-2.5 8.1-2.7a.9.9 0 0 1 1 .9v7.1c0 .5-.4.9-.9.9-3.5.2-6.1 1.1-8.2 2.6z" opacity=".7" />
        </svg>
    );
}
