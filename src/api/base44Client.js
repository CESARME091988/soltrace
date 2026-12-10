import { createClient } from "@base44/sdk";
import { getAppParams } from "@/lib/app-params";
import { applySessionPreference, sessionToken } from "@/lib/session-keep";

// A "session only" sign-in keeps its token out of local storage, so the saved
// choice is applied before the client reads its token.
if (typeof window !== "undefined") applySessionPreference();

const { appId, token, functionsVersion, appBaseUrl } = getAppParams();

export const base44 = createClient({ appId, token: token ?? sessionToken() ?? undefined, functionsVersion, serverUrl: "", appBaseUrl });