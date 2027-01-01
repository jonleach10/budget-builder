import { revalidatePath } from "next/cache";

/**
 * Refreshes every screen that counts or lists stored rows, after an edit of one. A
 * refused save asks for it too, because it can still have stored part of the edit.
 */
export function refreshRowScreens(): void {
  const paths = [
    "/transactions",
    "/review",
    "/budget",
    "/",
    "/accounts",
    "/recurring",
    "/rules",
    "/trips",
  ];
  for (const path of paths) revalidatePath(path);
  // Next marks a page with a pattern in it by its file, so its folder's group is in the name.
  revalidatePath("/(app)/trips/[id]", "page");
}
