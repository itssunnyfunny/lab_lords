import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthPageShell } from "@/components/auth/AuthPageShell";
import { appActionClassName } from "@/components/ui/AppButton";
import { InvitePreviewSurface, InviteStateSurface } from "@/app/invite/[token]/InvitePreviewSurface";
import { getSafeRedirectPath } from "@/lib/safeRedirect";
import { publicDisplayFont } from "@/lib/publicMarketingFonts";
import { setReviewSignedIn, useUser } from "./operations-review-identity";

export function ReviewAuth({ mode }: { mode: "sign-in" | "sign-up" }) {
    const router = useRouter();
    const query = useSearchParams();
    const destination = getSafeRedirectPath(query.get("redirect_url"), "/app");
    const alternate = mode === "sign-in" ? "/sign-up" : "/sign-in";
    return <div className={publicDisplayFont.variable}><AuthPageShell mode={mode} legal={mode === "sign-up" && <p><Link href="/terms">Terms of Service</Link> · <Link href="/privacy">Privacy Policy</Link></p>}>
        <div data-preview-limitation="identity-provider" className="space-y-4 p-5">
            <h2 className="text-xl font-semibold">{mode === "sign-in" ? "Sign in" : "Create account"}</h2>
            <p>Clerk handles account verification in the connected application. Use the sample owner to explore this preview.</p>
            <button type="button" className={appActionClassName("primary")} onClick={() => { setReviewSignedIn(true); router.replace(destination); }}>Continue as sample owner</button>
            <p><Link className="underline" href={alternate + "?redirect_url=" + encodeURIComponent(destination)}>{mode === "sign-in" ? "Create account" : "Sign in"}</Link></p>
        </div>
    </AuthPageShell></div>;
}

type Invite = { branchName: string; organizationName: string; role: string; expiresAt: string; acceptedAt?: string | null };
export function ReviewInvite({ token }: { token: string }) {
    const { user } = useUser();
    const [invite, setInvite] = useState<Invite | "missing" | "unavailable" | "expired" | null>(null);
    useEffect(() => {
        const controller = new AbortController();
        void fetch("/api/invites/" + encodeURIComponent(token), { signal: controller.signal }).then(async response => {
            const data: Invite | "missing" | "unavailable" = response.ok ? await response.json() : response.status === 404 ? "missing" : "unavailable";
            if (controller.signal.aborted) return;
            const expired = typeof data === "object" && !data.acceptedAt && Date.parse(data.expiresAt) <= Date.now();
            setInvite(expired ? "expired" : data);
        }).catch(() => { if (!controller.signal.aborted) setInvite("unavailable"); });
        return () => controller.abort();
    }, [token]);
    if (invite === null) return <p role="status">Loading invitation…</p>;
    if (invite === "missing") return <InviteStateSurface title="Invite not found" message="Open an invitation created in the sample workspace." variant="danger" />;
    if (invite === "unavailable") return <InviteStateSurface title="Invitation unavailable" message="The sample invitation could not be loaded." variant="danger" />;
    if (invite === "expired") return <InviteStateSurface title="Invite expired" message="Create a new invitation in the sample workspace." variant="danger" />;
    if (invite.acceptedAt) return <InviteStateSurface title="Invite already used" message="This invitation has already been accepted." variant="success" />;
    const expiresAt = new Date(invite.expiresAt);
    return <InvitePreviewSurface token={token} branchName={invite.branchName} organizationName={invite.organizationName} role={invite.role} expiresAt={expiresAt} signedInEmail={user?.primaryEmailAddress.emailAddress ?? null} />;
}
