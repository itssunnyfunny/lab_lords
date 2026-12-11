import { cloneElement, useSyncExternalStore, type ReactElement, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { accountHref } from "@/lib/accountNavigation";
import { getSafeRedirectPath } from "@/lib/safeRedirect";
import { useUser as useSampleOwner, UserProfile as SampleProfile } from "@/tests/application-design-pilot/clerk-nextjs";

export { ClerkProvider } from "@/tests/application-design-pilot/clerk-nextjs";

export function UserProfile() {
    return <div data-preview-limitation="identity-provider"><SampleProfile /></div>;
}

const sessionKey = "operations-review:signed-out";
const sessionEvent = "operations-review:session";
function subscribe(listener: () => void) {
    window.addEventListener(sessionEvent, listener);
    return () => window.removeEventListener(sessionEvent, listener);
}
function signedIn() { return sessionStorage.getItem(sessionKey) !== "1"; }
export function setReviewSignedIn(value: boolean) {
    if (value) sessionStorage.removeItem(sessionKey);
    else sessionStorage.setItem(sessionKey, "1");
    window.dispatchEvent(new Event(sessionEvent));
}
export function useUser() {
    const owner = useSampleOwner();
    const isSignedIn = useSyncExternalStore(subscribe, signedIn, () => true);
    return { ...owner, isSignedIn, user: isSignedIn ? owner.user : null };
}
export function useAuth() {
    const { isLoaded, isSignedIn, user } = useUser();
    return { isLoaded, isSignedIn, userId: user?.id ?? null, getToken: async () => null };
}
export function SignedIn({ children }: { children: ReactNode }) {
    return useUser().isSignedIn ? children : null;
}
export function SignedOut({ children }: { children: ReactNode }) {
    return useUser().isSignedIn ? null : children;
}
export function useClerk() {
    const router = useRouter();
    return {
        openUserProfile: () => router.push("/account/profile"),
        signOut: async ({ redirectUrl = "/" } = {}) => {
            setReviewSignedIn(false);
            router.replace(getSafeRedirectPath(redirectUrl, "/"));
        },
    };
}
export function SignOutButton({ children, redirectUrl }: { children: ReactElement<{ onClick?: () => void }>; redirectUrl?: string }) {
    const { signOut } = useClerk();
    return cloneElement(children, { onClick: () => { void signOut({ redirectUrl }); } });
}
export function UserButton() {
    const { user } = useUser();
    const pathname = usePathname();
    return user ? <Link className="ui-button" aria-label="Open account" href={accountHref(pathname)}>{user.firstName}</Link> : null;
}
