import Link from "next/link";

const branch = "/branch/pilot";
const payments = branch + "/payments?month=2020-01&status=WAIVED";
type Change = { title: string; href: string; instruction: string; simulateReadFailure?: boolean };

const changes: Change[] = [
    { title: "Find your language settings", href: branch, instruction: "Choose Language in the sidebar. On a phone, open navigation first." },
    { title: "See when a language choice is saved", href: "/account/preferences#language", instruction: "Choose a screen or document language. Watch for Saved, then reload to check the selection." },
    { title: "Find Payments in the mobile navigation", href: branch + "/tasks", instruction: "Use a phone-width window. Select Payments in the bottom navigation to open the fee ledger." },
    { title: "Read the browser tab title in your language", href: branch + "/tasks", instruction: "With Hindi or Hinglish selected in Preferences, open Tasks and read the browser tab title." },
    { title: "Read search feedback in your language", href: branch, instruction: "Open branch search with Ctrl+K or the mobile search button. Type zzsample to see the translated no-results message." },
    { title: "Retry loading account settings", href: "/account/preferences?reviewFailure=account", simulateReadFailure: true, instruction: "Open this sample failure, then choose Retry to load Preferences in place." },
    { title: "Clear student filters while results are visible", href: branch + "/students", instruction: "Search for Aarav. Choose Clear filters to see the rest of the student directory." },
    { title: "Recover the student directory", href: branch + "/students?reviewFailure=students", simulateReadFailure: true, instruction: "Open this sample failure, then retry the directory to see the students." },
    { title: "Return to the current payment month", href: payments, instruction: "Choose This month and check that the ledger marks the current month." },
    { title: "Identify an empty fee tab", href: payments, instruction: "Read the empty-state heading for waived fees in January 2020." },
    { title: "Go back one attendance page", href: branch + "/attendance", instruction: "Note the first student, choose Next page, then Previous page to find them again." },
    { title: "Understand an empty attendance view", href: branch + "/attendance", instruction: "Choose Open visits and set the date to January 15, 2020. Search for zzsample, then clear the filters." },
    { title: "See when Analytics was refreshed", href: branch + "/analytics", instruction: "Wait for the charts to load, then read the Last refreshed timestamp." },
    { title: "Search tasks after a pause in typing", href: branch + "/tasks", instruction: "Type review into Search tasks in one go. The list updates when you pause." },
    { title: "Recover from a task search with no matches", href: branch + "/tasks", instruction: "Search for zzsample. Choose Clear filters to bring the tasks back." },
    { title: "Return to the preceding task page", href: branch + "/tasks", instruction: "Note the first task, choose Next page, then Previous page to return to the same records." },
    { title: "Correct a report date range", href: branch + "/reports", instruction: "Set From date after Through date. Read the inline message, then restore a valid range of up to 93 days." },
    { title: "Retry loading active invitations", href: branch + "/staff?reviewFailure=invites", simulateReadFailure: true, instruction: "Choose Invite staff. In Active invite links, choose Retry to recover the sample list." },
    { title: "Review an invitation before revoking it", href: branch + "/staff", instruction: "Choose Invite staff, then Revoke on a sample link. Check the role and expiry and choose Cancel to keep the link." },
    { title: "See older recent imports", href: branch + "/onboarding/import", instruction: "Under Recent imports, choose Show more imports to expand the list from eight records to ten." },
];

export function ReviewChanges() {
    return <main className="mx-auto max-w-3xl px-4 py-8">
        <Link className="inline-flex min-h-11 items-center underline" href="/__review">All sample pages</Link>
        <h1 className="text-3xl font-semibold">20 changes in the working design</h1>
        <p className="my-3">Open a change to try it with sample records. Use your browser’s Back button to return to this list.</p>
        <ol role="list" className="mt-6 list-decimal space-y-4 pl-7">
            {changes.map(({ title, href, instruction, simulateReadFailure }) => <li key={title} className="pl-1">
                {simulateReadFailure
                    ? <a className="inline-flex min-h-11 items-center font-semibold underline" href={href}>{title}</a>
                    : <Link className="inline-flex min-h-11 items-center font-semibold underline" href={href}>{title}</Link>}
                <p className="text-sm">{instruction}</p>
            </li>)}
        </ol>
    </main>;
}
