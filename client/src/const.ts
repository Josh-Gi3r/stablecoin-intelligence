export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

// Login is handled by the Privy modal (see the Header's sign-in button and
// AdminLayout, which call `usePrivyAuth().login()`). This is only a safe
// fallback target for the few remaining spots that redirect on an unauthorized
// response — it sends the user home, where the Privy login is available. The
// old Manus `/api/oauth/start` flow is being retired.
export const getLoginUrl = () => "/";
