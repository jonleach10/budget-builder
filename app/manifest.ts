import type { MetadataRoute } from "next";
import { HOME_PATH, INTRO_PATH } from "@/features/auth/routeFor";

/** The page's background, written out because a manifest can't read the app's styles. */
const BACKGROUND = "#05060f";

/**
 * What a browser needs to put the app in the Dock or on a Home Screen, in a
 * window of its own. Anyone can read it, so it only ever holds fixed values.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Budget Builder",
    short_name: "Budget Builder",
    // Also what the browser knows the installed app by, so it stays as it is.
    id: HOME_PATH,
    start_url: HOME_PATH,
    scope: INTRO_PATH,
    display: "standalone",
    background_color: BACKGROUND,
    theme_color: BACKGROUND,
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
