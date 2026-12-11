import { publicCatalog } from "@/lib/public-i18n/catalog";
import { publicHref, publicRoute } from "@/lib/public-i18n/routes";
import { messagesFor, publicTranslator } from "@/lib/public-i18n/translate";
import { publicUiKeysForPath } from "@/lib/public-i18n/ui-keys";

// The public Next.js pages normally read this locale from request headers.
export function publicStrings() {
    const route = publicRoute(window.location.pathname);
    const locale = route?.locale ?? "en";
    const messages = messagesFor(publicCatalog, locale);
    return {
        locale,
        t: publicTranslator(messages),
        href: (path: string) => publicHref(locale, path),
        uiMessages: Object.fromEntries(publicUiKeysForPath(route?.path ?? "/")
            .filter(key => key in messages).map(key => [key, messages[key]])),
    };
}
