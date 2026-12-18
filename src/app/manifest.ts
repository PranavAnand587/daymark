import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Daymark",
    short_name: "Daymark",
    description: "A calm place to plan your work.",
    start_url: "/calendar",
    display: "standalone",
    background_color: "#FAFAF8",
    theme_color: "#FAFAF8",
    icons: [
      { src: "/icons/daymark-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/daymark-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/daymark-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
