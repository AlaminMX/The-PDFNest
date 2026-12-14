import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { homeMetadata, publicPages, siteOrigin } from "@/lib/publicPageMetadata";

export function PublicPageMetadata() {
  const { pathname } = useLocation();

  useEffect(() => {
    const path = pathname.replace(/\/+$/, "") || "/";
    const metadata = publicPages[path] ?? homeMetadata;
    document.title = metadata.title;
    for (const [selector, content] of [
      ['meta[name="description"]', metadata.description],
      ['meta[property="og:description"]', metadata.description],
      ['meta[name="twitter:description"]', metadata.description],
      ['meta[property="og:title"]', metadata.title],
      ['meta[name="twitter:title"]', metadata.title],
    ]) {
      document.head.querySelector(selector)?.setAttribute("content", content);
    }

    const existing = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (path === "/" || publicPages[path]) {
      const canonical = existing ?? document.createElement("link");
      canonical.rel = "canonical";
      canonical.href = siteOrigin + path;
      if (!existing) document.head.append(canonical);
    } else {
      existing?.remove();
    }
  }, [pathname]);

  return null;
}
