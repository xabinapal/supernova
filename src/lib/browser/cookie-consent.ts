import { acceptedCategory, run, showPreferences } from "vanilla-cookieconsent";
import {
  consentCookieName,
  cookiePath,
  cookiePrefix,
  cookieTechnologies,
} from "../../data/cookies";
import { createAnalytics } from "./analytics";

const host = document.querySelector<HTMLElement>("[data-cookie-consent]");
const analytics = createAnalytics(host?.dataset.analyticsId ?? "");
const consentUpdates =
  typeof BroadcastChannel === "undefined"
    ? null
    : new BroadcastChannel(consentCookieName);
consentUpdates?.addEventListener("message", () => location.reload());
let preferencesScrollY = 0;

function cookieTable(
  category: (typeof cookieTechnologies)[number]["category"],
) {
  return {
    headers: {
      service: "Service",
      name: "Cookie",
      purpose: "Purpose",
      duration: "Duration",
    },
    body: cookieTechnologies
      .filter((item) => item.category === category)
      .map(({ service, name, purpose, duration }) => ({
        service,
        name,
        purpose,
        duration,
      })),
  };
}

function syncConsent() {
  return analytics.update(acceptedCategory("analytics"));
}

await run({
  root: host,
  mode: "opt-in",
  revision: 1,
  manageScriptTags: false,
  cookie: {
    name: consentCookieName,
    path: cookiePath,
    expiresAfterDays: 365,
    sameSite: "Lax",
  },
  guiOptions: {
    consentModal: {
      layout: "box wide",
      position: "bottom center",
      equalWeightButtons: true,
    },
    preferencesModal: { layout: "box", equalWeightButtons: true },
  },
  onFirstConsent: () => consentUpdates?.postMessage(null),
  onConsent: syncConsent,
  onChange: () => {
    consentUpdates?.postMessage(null);
    if (syncConsent()) location.reload();
  },
  onModalShow: ({ modalName }) => {
    if (modalName !== "preferencesModal") return;
    preferencesScrollY = window.scrollY;
    document.body.style.top = `-${preferencesScrollY}px`;
    document.body.classList.add("preferences-open");
  },
  onModalHide: ({ modalName }) => {
    if (modalName !== "preferencesModal") return;
    document.body.classList.remove("preferences-open");
    document.body.style.removeProperty("top");
    window.scrollTo({ top: preferencesScrollY, behavior: "instant" });
  },
  categories: {
    necessary: { enabled: true, readOnly: true },
    analytics: {
      enabled: false,
      autoClear: {
        cookies: [
          { name: new RegExp(`^${cookiePrefix}_ga(?:_|$)`), path: cookiePath },
        ],
      },
    },
  },
  language: {
    default: "en",
    translations: {
      en: {
        consentModal: {
          title: "Cookie preferences",
          description:
            "Choose whether to allow optional analytics. You can change your choice at any time.",
          acceptAllBtn: "Accept all",
          acceptNecessaryBtn: "Reject optional",
          showPreferencesBtn: "Manage preferences",
        },
        preferencesModal: {
          title: "Cookie preferences",
          acceptAllBtn: "Accept all",
          acceptNecessaryBtn: "Reject optional",
          savePreferencesBtn: "Save preferences",
          closeIconLabel: "Close",
          sections: [
            {
              title: "Your choice",
              description:
                "You can change your preferences using the link in the footer.",
            },
            {
              title: "Necessary",
              description: "These remember your consent choice.",
              linkedCategory: "necessary",
              cookieTable: {
                caption: "Necessary cookies",
                ...cookieTable("necessary"),
              },
            },
            {
              title: "Analytics",
              description: "Allow optional analytics to understand site usage.",
              linkedCategory: "analytics",
              cookieTable: {
                caption: "Analytics cookies",
                ...cookieTable("analytics"),
              },
            },
          ],
        },
      },
    },
  },
});
for (const button of document.querySelectorAll<HTMLButtonElement>(
  "[data-cookie-preferences]",
)) {
  button.hidden = false;
  button.addEventListener("click", () => showPreferences());
}
window.addEventListener("pageshow", (event) => {
  if (event.persisted) location.reload();
});
