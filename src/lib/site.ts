import { documentationPath } from "../data/documentation.ts";

export const site = {
  origin: "https://example.com",
  name: "Website",
  shortName: "Website",
  description: "A starter website built with Astro.",
  language: "en",
  locale: "en_US",
  themeColor: "#344054",
  backgroundColor: "#ffffff",
  menuLabel: "Menu",
  skipLinkLabel: "Skip to content",
  navigation: [
    { label: "Home", path: "/" },
    { label: "Features", path: "/features/" },
    ...(documentationPath
      ? [{ label: "Documentation", path: documentationPath }]
      : []),
  ],
  navigationGroups: [
    {
      id: "explore",
      label: "Explore",
      items: [
        { label: "Resources", path: "/features/#resources" },
        { label: "Questions", path: "/features/#faq" },
      ],
    },
  ],
} as const;

export function fullPageTitle(title?: string) {
  return title ? `${title} | ${site.name}` : site.name;
}
