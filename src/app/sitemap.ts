import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://csv-ai-analyzer.maxgfr.fr";

  // No lastModified: the time of the build is not the date of the content
  return [
    { url: `${baseUrl}/` },
    { url: `${baseUrl}/fr/` },
    { url: `${baseUrl}/legal/` },
  ];
}
