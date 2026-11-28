import type { MetadataRoute } from "next";
import { site } from "@/content/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "۵۰۰ مایل — برنامه‌ریز سفر گیلان",
    short_name: "۵۰۰ مایل",
    description: site.description,
    start_url: "/",
    display: "standalone",
    background_color: "#f4eee1",
    theme_color: "#143a2b",
    lang: "fa",
    dir: "rtl",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
