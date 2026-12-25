"use client";

import type { CSSProperties } from "react";
import { type ErrorPageProps, useCrashReport } from "@/features/monitoring/errorPage";

// Written out here, with system fonts, because this page can't count on the
// app's stylesheet. The values are the ones in globals.css.
const BODY: CSSProperties = {
  margin: 0,
  background: "#05060f",
  color: "#d1e4fa",
  fontFamily: "system-ui, -apple-system, sans-serif",
  lineHeight: 1.5,
};
const FRAME: CSSProperties = {
  boxSizing: "border-box",
  minHeight: "100vh",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "32px 16px",
};
const CARD: CSSProperties = {
  boxSizing: "border-box",
  width: "100%",
  maxWidth: 384,
  padding: 24,
  borderRadius: 16,
  background: "rgba(186, 214, 247, 0.03)",
  boxShadow:
    "inset 0 1px 1px rgba(199, 211, 234, 0.12), inset 0 24px 48px rgba(199, 211, 234, 0.05), 0 24px 32px rgba(6, 6, 14, 0.7)",
};
const HEADING: CSSProperties = {
  margin: "0 0 6px",
  fontSize: 24,
  lineHeight: 1.17,
  fontWeight: 500,
  color: "#d8ecf8",
};
const TEXT: CSSProperties = {
  margin: "0 0 24px",
  fontSize: 14,
  lineHeight: "20px",
  color: "#9da7ba",
};
const BUTTON: CSSProperties = {
  display: "block",
  width: "100%",
  height: 36,
  margin: 0,
  padding: "0 16px",
  border: 0,
  borderRadius: 999,
  background: "#663af3",
  color: "#ffffff",
  fontFamily: "inherit",
  fontSize: 14,
  fontWeight: 500,
  cursor: "pointer",
};

/** Replaces the whole document when the root layout, or app/error.tsx, crashes. */
export default function GlobalError({ error, retry }: ErrorPageProps) {
  useCrashReport(error);

  return (
    <html lang="en" style={{ colorScheme: "dark" }}>
      <body style={BODY}>
        <title>Something Went Wrong · Budget Builder</title>
        {/* The root layout's own goes with it, and a phone would zoom out. */}
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <div role="alert" style={FRAME}>
          <div style={CARD}>
            <h1 style={HEADING}>Something Went Wrong</h1>
            <p style={TEXT}>
              Budget Builder hit an error and can&apos;t open. Try again, or come back in a few minutes.
            </p>
            {/* A form, because Next also builds a copy of this page ahead, for when it
                can't draw any. The security policy blocks that copy's inline
                scripts, so there the button reloads the page. */}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                retry();
              }}>
              <button type="submit" style={BUTTON}>
                Try Again
              </button>
            </form>
          </div>
        </div>
      </body>
    </html>
  );
}
