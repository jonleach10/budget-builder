"use client"

import * as React from "react"
import { CircleAlert, CircleCheck } from "lucide-react"

import { OutlineButton } from "@/components/ui/action-buttons"
import { asksToLogIn } from "@/lib/loggedOut"
import { asksForReload } from "@/lib/outOfStep"
import { cn } from "@/lib/utils"

/** Goes with a message that asks for a reload, wherever it shows. */
function ReloadButton({ className }: { className?: string }) {
  return (
    <OutlineButton className={className} onClick={() => window.location.reload()}>
      Reload
    </OutlineButton>
  );
}

/** Goes with a message that says the owner is logged out. A new tab, so what was typed stays here. */
function LogInButton({ className }: { className?: string }) {
  return (
    <OutlineButton asChild type={undefined} className={className}>
      <a href="/login" target="_blank" rel="noreferrer">
        Log In
      </a>
    </OutlineButton>
  );
}

export type NoticeMessage = {
  tone: "error" | "done"
  text: string
  /** Bank text to show first, in mono, as the screen shows it elsewhere. */
  lead?: string
}

/** A field that takes typing. A list or a checkbox has no half-typed text to lose. */
const isField = (target: EventTarget | null) =>
  target instanceof Element &&
  target.matches("input:not([type=checkbox], [type=radio]), textarea")

/**
 * Whether the owner has gone on to a field since the last button or Enter, so what
 * they type belongs there. Enter clicks its form's button, so its field is done with
 * until it's clicked or typed in again.
 */
function useIsInField(): () => boolean {
  const wentOn = React.useRef(false)

  React.useEffect(() => {
    const follow = ({ target }: Event) => {
      wentOn.current = isField(target)
    }
    const events = ["focusin", "input", "click", "submit"] as const
    for (const name of events) document.addEventListener(name, follow, true)
    return () => {
      for (const name of events) document.removeEventListener(name, follow, true)
    }
  }, [])

  return React.useCallback(() => wentOn.current && isField(document.activeElement), [])
}

/**
 * A message for the whole screen. Always rendered, so a screen reader announces
 * it, and focused when it appears, because the button that caused it can be a
 * long way down the page. A dialog open by then keeps focus, and so does a field
 * the owner has gone on to, unless the message is a failure, which has to be seen.
 * `actions` sit beside the text, or under it on a phone. A screen whose message
 * changes gets it, and `region`, from `useNotice`.
 */
function Notice({
  message,
  actions,
  region: given,
}: {
  message: NoticeMessage | null
  actions?: React.ReactNode
  region?: React.RefObject<HTMLDivElement | null>
}) {
  const own = React.useRef<HTMLDivElement>(null)
  const region = given ?? own
  const isInField = useIsInField()
  const reloads = message !== null && asksForReload(message.text)
  const logsIn = message !== null && asksToLogIn(message.text)

  React.useEffect(() => {
    // An open dialog, or a phone's menu, hides the page behind it from screen readers.
    const behindDialog = region.current?.closest("[aria-hidden=true]") != null
    // What hid it focuses an unseen error as it closes, with `takeUnseenError`.
    region.current?.toggleAttribute("data-unseen", behindDialog && message?.tone === "error")
    if (message === null || behindDialog) return
    if (message.tone === "error" || !isInField()) region.current?.focus()
  }, [message, region, isInField])

  return (
    <div
      ref={region}
      data-slot="notice"
      role="status"
      tabIndex={-1}
      className="order-first rounded-xl outline-none empty:absolute focus-visible:ring-2 focus-visible:ring-ring">
      {message && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-xl bg-frost-wash px-4 py-3 text-body-sm shadow-hairline">
          <p
            className={cn(
              "flex min-w-0 flex-[1_1_100%] items-start gap-2.5 md:flex-[1_1_360px]",
              message.tone === "error" ? "text-ember-glow" : "text-moon-mist"
            )}>
            {message.tone === "error" ? (
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            ) : (
              <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            )}
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {message.lead !== undefined && (
                <span className="font-eyebrow text-foreground">{`${message.lead} `}</span>
              )}
              {message.text}
            </span>
          </p>
          {(actions || reloads || logsIn) && (
            <div className="flex w-full gap-2 md:w-auto [&>*]:flex-1 md:[&>*]:flex-none">
              {reloads && <ReloadButton />}
              {logsIn && <LogInButton />}
              {actions}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * The message a screen shows in its `Notice`, and `show` to change it. A failure
 * that came in behind a dialog stays until the owner has seen it, so a success
 * doesn't replace it, such as the one from the dialog that hides it.
 */
function useNotice<Message extends NoticeMessage = NoticeMessage>() {
  const [message, setMessage] = React.useState<Message | null>(null)
  const region = React.useRef<HTMLDivElement>(null)

  function show(next: Message | null) {
    const unseen = region.current?.hasAttribute("data-unseen") ?? false
    if (unseen && next?.tone === "done") return
    setMessage(next)
  }

  return { message, show, region }
}

/**
 * The notice holding an error that came in while the page was hidden, for
 * whatever hid it to focus as it closes. The owner can see the page from then
 * on, so no notice stays marked, and a later result can replace the error.
 */
function takeUnseenError(): HTMLElement | null {
  const unseen = document.querySelectorAll<HTMLElement>("[data-slot=notice][data-unseen]")
  for (const notice of unseen) notice.removeAttribute("data-unseen")
  return unseen[0] ?? null
}

/** A message beside the field or dialog it's about. */
function FieldError({ id, message }: { id?: string; message: string | null }) {
  const place = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    // A long dialog scrolls behind its buttons, so what's said just above them may be out of view.
    const next = place.current?.nextElementSibling
    if (message !== null && next?.matches("[data-slot=dialog-footer]")) {
      place.current?.scrollIntoView({ block: "nearest" })
    }
  }, [message])

  // Always rendered, so a screen reader announces a message when it appears.
  return (
    <div ref={place} role="alert" id={id}>
      {message && (
        <p className="flex items-start gap-1.5 text-caption text-ember-glow">
          <CircleAlert className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{message}</span>
        </p>
      )}
      {message !== null && asksForReload(message) && <ReloadButton className="mt-2" />}
      {message !== null && asksToLogIn(message) && <LogInButton className="mt-2" />}
    </div>
  );
}

export { FieldError, Notice, takeUnseenError, useNotice }
