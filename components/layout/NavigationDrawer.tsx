"use client";

import type { MouseEvent } from "react";
import { Drawer, type DrawerProps } from "@/components/ui/Drawer";

export function NavigationDrawer({ children, onClose, ...props }: Omit<DrawerProps, "variant">) {
    function closeOnRevisit(event: MouseEvent<HTMLDivElement>) {
        // Document capture guards get first refusal. Next Link then handles
        // the click, including hash jumps which won't change usePathname().
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
        if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
        if (link.origin === window.location.origin && link.pathname === window.location.pathname) {
            window.setTimeout(onClose, 0);
        }
    }

    return <Drawer {...props} variant="navigation" onClose={onClose}>
        <div className="h-full overflow-hidden" onClickCapture={closeOnRevisit}>{children}</div>
    </Drawer>;
}
