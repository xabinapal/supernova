import source from "../assets/og-image.png";
import { site } from "./site";

export const socialImage = {
  src: source.src,
  width: source.width,
  height: source.height,
  type: "image/png",
  alt: `${site.name} logo`,
} as const;

// System fonts need no downloads. Sites can select critical WOFF2 URLs per page.
export function fontPreloads(
  _path: string,
  _structuredData: object[],
): readonly string[] {
  return [];
}
