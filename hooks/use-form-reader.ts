import { createContext, useContext } from "react";
import { readForForm } from "@/lib/readForForm";

/**
 * Reads one of the app's own addresses, for a form that reads as it opens. The app asks
 * its server. The demo has none, so it gives a reader that answers by itself.
 */
export type FormReader = typeof readForForm;

const Reader = createContext<FormReader>(readForForm);

export const FormReaderProvider = Reader.Provider;

export const useFormReader = (): FormReader => useContext(Reader);
