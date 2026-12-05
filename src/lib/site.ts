export const siteTitle = "Website";

export function fullPageTitle(title?: string) {
  return title ? `${title} | ${siteTitle}` : siteTitle;
}
