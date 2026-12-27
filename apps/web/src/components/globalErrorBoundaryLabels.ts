export type GlobalErrorLabels = {
  unknownError: string;
  title: string;
  applicationError: string;
  translateExtensionTitle: string;
  translateExtensionBody: (code: string) => string;
  refreshBrowser: string;
  recommendationsTitle: string;
  refreshPage: string;
  signOutAndBackIn: string;
  clearBrowserStorage: string;
  disableExtensions: string;
  contactSupport: string;
  returnToDashboard: string;
  reloadDashboard: string;
  errorDetailsDev: string;
};

/** English copy when I18nProvider is not mounted (outer bootstrap boundary). */
export const ERROR_BOUNDARY_LABELS_EN: GlobalErrorLabels = {
  unknownError: "An unknown error occurred",
  title: "Sorry! An unexpected error occurred.",
  applicationError:
    "Application error: a client-side exception has occurred (see browser console for more information)",
  translateExtensionTitle:
    "This error might be caused by Google translate or third-party browser extensions",
  translateExtensionBody: (code) =>
    `Try to avoid using Google translate or disable certain browser extensions to avoid running into the ${code} error.`,
  refreshBrowser: "Refresh the browser",
  recommendationsTitle: "We recommend trying the following:",
  refreshPage: "Refresh the page",
  signOutAndBackIn: "Sign out and sign back in",
  clearBrowserStorage: "Clear your browser storage",
  disableExtensions:
    "Disable browser extensions that might modify page content",
  contactSupport:
    "If the problem persists, please contact support for assistance",
  returnToDashboard: "Return to dashboard",
  reloadDashboard: "Reload dashboard",
  errorDetailsDev: "Error Details (Development)",
};
