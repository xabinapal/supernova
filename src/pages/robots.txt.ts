import type { APIRoute } from "astro";
import { noindexBuild } from "../lib/indexing.ts";

export const GET: APIRoute = ({ site }) => {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const sitemap = new URL(`${base}/sitemap.xml`, site).href;
  return new Response(
    `User-agent: *\nAllow: /\n${noindexBuild ? "" : `\nSitemap: ${sitemap}\n`}`,
    { headers: { "Content-Type": "text/plain; charset=utf-8" } },
  );
};
