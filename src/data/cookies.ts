export const consentEnabled = import.meta.env.PUBLIC_ENABLE_CONSENT === "true";

// Cookie paths are not isolated when one deployment is nested under another.
export const cookiePath = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/`;
const scope = Array.from(new TextEncoder().encode(cookiePath), (byte) =>
  byte.toString(16).padStart(2, "0"),
).join("");
export const cookiePrefix = `site_${scope}`;
export const consentCookieName = `${cookiePrefix}_consent`;

/** Inventory shared by the consent dialog and project privacy documentation. */
export const cookieTechnologies = [
  {
    category: "necessary",
    service: "This website",
    name: consentCookieName,
    purpose: "Remember consent preferences",
    duration: "12 months",
  },
  {
    category: "analytics",
    service: "Google Analytics 4",
    name: `${cookiePrefix}_ga, ${cookiePrefix}_ga_*`,
    purpose: "Measure site usage when enabled",
    duration: "Up to 2 years",
  },
] as const;
