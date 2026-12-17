import { cache } from "react";
import { serverClient } from "@/features/auth/requireSession";
import { readCountries } from "./countries";

/** One settings read per request, shared by the layout, pages and loaders. */
export const currentCountries = cache(async () =>
  readCountries(await serverClient()),
);
