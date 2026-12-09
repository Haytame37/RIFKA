// Error monitoring with Sentry: OFF unless VITE_SENTRY_DSN is set. The SDK is
// downloaded only in that case. No personal data is sent: no IP, no user, no
// positions (URLs keep only their path; breadcrumbs from network calls are dropped).

const DSN = import.meta.env.VITE_SENTRY_DSN;
let sentry = null;

export async function initMonitoring() {
  if (!DSN || sentry) return;
  try {
    const Sentry = await import("@sentry/react");
    Sentry.init({
      dsn: DSN,
      environment: import.meta.env.MODE,
      release: import.meta.env.VITE_APP_VERSION,
      sendDefaultPii: false,
      tracesSampleRate: 0,
      beforeBreadcrumb: (crumb) => (crumb.category === "fetch" || crumb.category === "xhr" ? null : crumb),
      beforeSend(event) {
        delete event.user;
        if (event.request?.url) event.request.url = event.request.url.split("?")[0];
        return event;
      },
    });
    sentry = Sentry;
  } catch (err) {
    console.warn("Monitoring unavailable:", err);
  }
}

export function reportError(error, context) {
  sentry?.captureException(error, context ? { extra: context } : undefined);
}
