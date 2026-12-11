import type { ReactNode } from "react";
import Link from "next/link";
import { appActionClassName } from "@/components/ui/AppButton";

export function ReviewNotice({ title, children }: { title: string; children: ReactNode }) {
    return <section className="mx-auto max-w-xl space-y-4 p-6">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p>{children}</p>
        <Link className={appActionClassName("secondary")} href="/branch/pilot">Return to the sample workspace</Link>
    </section>;
}
