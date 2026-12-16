import { test as base } from "@playwright/test";
import { publicRoute } from "../../../lib/public-i18n/routes";

// Only the anonymous public UI is simulated. There is no identity, token,
// sign-in widget or provider session in the offline build.
const signedOutClient = `{
  const resources = { user: null, session: null, organization: null, client: { sessions: [] } };
  window.Clerk = {
    ...resources, loaded: true, status: "ready", isSignedIn: false,
    __internal_lastEmittedResources: resources,
    addListener(listener, options) {
      if (!options?.skipInitialEmit) listener(resources);
      return () => {};
    },
    on(event, listener) { if (event === "status") listener({ status: "ready" }); },
    off() {},
  };
}`;

export const test = base.extend({
  context: async ({ context, baseURL }, runWithContext, info) => {
    if (info.project.metadata.offlinePublic) {
      if (baseURL !== "http://localhost:4473") throw new Error("Expected the isolated public server");
      await context.route("**/*", async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.hostname === "offline-build.invalid" && request.resourceType() === "script") {
          return route.fulfill({ contentType: "application/javascript", body: signedOutClient });
        }
        if (url.origin !== baseURL) return route.abort();
        if (request.isNavigationRequest() && request.method() === "GET" && publicRoute(url.pathname)) {
          // Ask Next for the actual anonymous page as a fetch. Document requests
          // would start Clerk's development browser handshake on the invalid host.
          const response = await route.fetch({
            headers: { ...request.headers(), "sec-fetch-dest": "empty" },
            maxRedirects: 0,
          });
          return route.fulfill({ response });
        }
        return route.continue();
      });
    }
    await runWithContext(context);
  },
});
