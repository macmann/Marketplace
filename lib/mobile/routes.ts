import type { bodies, schemas } from "./contracts";
type Route = {
  method: "GET" | "POST" | "DELETE";
  path: string;
  context: "public" | "app" | "session" | "merchant";
  response: keyof typeof schemas | "WebP";
  body?: keyof typeof bodies;
  description: string;
};
export const routes = {
  bootstrap: {
    method: "GET",
    path: "apps/{applicationId}/bootstrap",
    context: "public",
    response: "Bootstrap",
    description:
      "Resolve a production identity, current availability and compatible presentation.",
  },
  configuration: {
    method: "GET",
    path: "apps/{applicationId}/configuration",
    context: "public",
    response: "Bootstrap",
    description:
      "Same resolution as bootstrap. Always revalidate with the same compatibility query.",
  },
  store: {
    method: "GET",
    path: "stores/{storeId}",
    context: "public",
    response: "Store",
    description: "Read the current public projection of an eligible store.",
  },
  logo: {
    method: "GET",
    path: "stores/{storeId}/logo/{revision}",
    context: "public",
    response: "WebP",
    description: "Current public WebP only. Older versions stop resolving.",
  },
  login: {
    method: "POST",
    path: "auth/login",
    context: "app",
    body: "Login",
    response: "Tokens",
    description:
      "Existing email and password. Verified email or phone required.",
  },
  register: {
    method: "POST",
    path: "auth/register",
    context: "app",
    body: "Registration",
    response: "Registered",
    description:
      "Create a platform account. Complete verification on the central website before login.",
  },
  refresh: {
    method: "POST",
    path: "auth/refresh",
    context: "app",
    body: "Refresh",
    response: "Tokens",
    description:
      "Rotate both credentials once. Reuse invalidates this session family.",
  },
  logout: {
    method: "POST",
    path: "auth/logout",
    context: "session",
    response: "Revoked",
    description: "Revoke the current mobile session.",
  },
  me: {
    method: "GET",
    path: "auth/me",
    context: "session",
    response: "Account",
    description: "Current account and app context. No platform role.",
  },
  sessions: {
    method: "GET",
    path: "auth/sessions",
    context: "session",
    response: "Sessions",
    description: "List this account's active sessions in this application.",
  },
  deleteSession: {
    method: "DELETE",
    path: "auth/sessions/{sessionId}",
    context: "session",
    response: "Revoked",
    description: "Revoke one owned session in this application.",
  },
  logoutAll: {
    method: "POST",
    path: "auth/logout-all",
    context: "session",
    response: "Revoked",
    description:
      "Revoke all current user's sessions for this application only.",
  },
  stores: {
    method: "GET",
    path: "merchant/stores",
    context: "merchant",
    response: "Stores",
    description:
      "Active stores with a current active membership. Merchant app only.",
  },
  merchantStore: {
    method: "GET",
    path: "merchant/stores/{storeId}",
    context: "merchant",
    response: "Store",
    description:
      "Current merchant membership required. Public business details only.",
  },
  permissions: {
    method: "GET",
    path: "merchant/stores/{storeId}/permissions",
    context: "merchant",
    response: "Permissions",
    description: "Current effective membership permissions in this store.",
  },
  health: {
    method: "GET",
    path: "health",
    context: "public",
    response: "Health",
    description: "Version and routing availability only.",
  },
} as const satisfies Record<string, Route>;
export type Operation = keyof typeof routes;
export function match(method: string, path: string[]) {
  for (const name of Object.keys(routes) as Operation[]) {
    const route = routes[name],
      keys = route.path.split("/");
    if (
      route.method === method &&
      keys.length === path.length &&
      keys.every((k, n) => k.startsWith("{") || k === path[n])
    )
      return name;
  }
}
