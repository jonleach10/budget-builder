import { revalidatePath } from "next/cache";

/**
 * Refreshes every screen that counts or lists stored rows, after an edit of one. A
 * refused save asks for it too, because it can still have stored part of the edit.
 */
export function refreshRowScreens(): void {
  for (const path of ["/transactions", "/review", "/budget", "/", "/accounts", "/rules", "/trips"]) {
    revalidatePath(path);
  }
  revalidatePath("/trips/[id]", "page");
}
