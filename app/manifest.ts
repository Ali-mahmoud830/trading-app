import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "XSPY Trader",
    short_name: "XSPY Trader",
    description:
      "Professional binary options trading platform, cloud mining packages, and secure wallet management.",
    start_url: "/auth/login",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#050b18",
    theme_color: "#050b18",
    categories: ["finance", "business"],
    icons: [
      {
        src: "/icons/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Trading",
        short_name: "Trade",
        url: "/dashboard/trading",
        icons: [{ src: "/icons/icon-192x192.png", sizes: "192x192" }],
      },
      {
        name: "Deposit",
        short_name: "Deposit",
        url: "/dashboard/instant-deposit",
        icons: [{ src: "/icons/icon-192x192.png", sizes: "192x192" }],
      },
      {
        name: "Withdraw",
        short_name: "Withdraw",
        url: "/dashboard/withdraw",
        icons: [{ src: "/icons/icon-192x192.png", sizes: "192x192" }],
      },
    ],
  };
}
