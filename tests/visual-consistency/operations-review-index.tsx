import { reviewPages } from "./operations-review-pages.mjs";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ReviewChanges } from "./operations-review-changes";

export function ReviewPageIndex() {
    const query = useSearchParams();
    const onWorkingDesign = document.querySelector("#design-review strong")?.textContent === "Working design";
    const alternate = document.querySelector<HTMLAnchorElement>("#design-review [data-review-switch]");
    const changeIndex = "/__review?view=changes";
    if (query.get("view") === "changes" && onWorkingDesign) return <ReviewChanges />;
    return <main style={{ margin: "2rem auto", maxWidth: "65rem", padding: "0 1rem" }}>
        <h1 className="text-3xl font-semibold">Sample pages</h1>
        <p className="my-3">Choose a page to review. Both versions start with the same local sample records.</p>
        {onWorkingDesign
            ? <Link className="inline-flex min-h-11 items-center font-semibold underline" href={changeIndex}>Review the 20 design changes</Link>
            : alternate && <a className="inline-flex min-h-11 items-center font-semibold underline" href={new URL(changeIndex, alternate.href).href}>Review the 20 changes in the working design</a>}
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(reviewPages).map(([group, pages]) => <section key={group}>
                <h2 className="my-3 text-xl font-semibold">{group}</h2>
                <ul>{pages.map(([name, href]) => <li key={href}><Link className="inline-block py-1 underline" href={href}>{name}</Link></li>)}</ul>
            </section>)}
        </div>
    </main>;
}
