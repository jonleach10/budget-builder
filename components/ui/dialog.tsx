"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"

import { takeUnseenError } from "@/components/ui/notice"
import { cn } from "@/lib/utils"

/** Whether the dialog's form is saving. Null outside a dialog. */
const DialogLock = React.createContext<React.RefObject<boolean> | null>(null)

/** Escape and a click outside do nothing while its form saves. */
function Dialog({
  onOpenChange,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  const lockRef = React.useRef(false)

  return (
    <DialogLock.Provider value={lockRef}>
      <DialogPrimitive.Root
        data-slot="dialog"
        onOpenChange={(open) => {
          if (open || !lockRef.current) onOpenChange?.(open)
        }}
        {...props} />
    </DialogLock.Provider>
  );
}

/**
 * Holds everything in a dialog that saves: its fields, Cancel and the save
 * button. While `saving`, none of it can be used and the dialog can't be closed,
 * so the reply always finds the form that sent it. Outside a dialog it locks
 * nothing, so one form can be used in both places.
 */
function DialogFields({
  saving,
  className,
  ...props
}: Omit<React.ComponentProps<"fieldset">, "disabled"> & { saving: boolean }) {
  const lockRef = React.useContext(DialogLock)
  const fieldsRef = React.useRef<HTMLFieldSetElement>(null)
  const senderRef = React.useRef<HTMLElement | null>(null)

  React.useLayoutEffect(() => {
    if (lockRef === null) return
    lockRef.current = saving

    // A control that becomes unavailable loses focus, and Tab would then reach
    // the page behind. The dialog holds focus until the form can be used again.
    const dialog = fieldsRef.current?.closest<HTMLElement>("[data-slot=dialog-content]")
    if (saving) {
      senderRef.current = document.activeElement as HTMLElement | null
      dialog?.focus()
    } else if (senderRef.current !== null) {
      if (document.activeElement === dialog) senderRef.current.focus()
      senderRef.current = null
    }
    return () => {
      lockRef.current = false
    }
  }, [saving, lockRef])

  return (
    <fieldset
      ref={fieldsRef}
      data-slot="dialog-fields"
      disabled={saving && lockRef !== null}
      aria-busy={saving || undefined}
      className={cn("flex min-w-0 flex-col gap-4", className)}
      {...props} />
  );
}

/** For a dialog with too much in it for a phone's margins: it fills the screen there. */
const fullOnPhone =
  "max-w-[560px] max-md:top-0 max-md:left-0 max-md:h-dvh max-md:max-h-dvh max-md:w-full max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none"

function DialogContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content>) {
  // These dialogs open from code, so Radix has no trigger to return focus to.
  const opener = React.useRef<HTMLElement | null>(null)

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay
        data-slot="dialog-overlay"
        className="data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none fixed inset-0 z-50 bg-background/70"
      />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        onOpenAutoFocus={(event) => {
          opener.current = document.activeElement as HTMLElement | null

          // Focus starts on the control marked `data-first-focus`, or on the first
          // one there is. The dialog still opens at its top.
          const dialog = event.currentTarget as HTMLElement
          const first = dialog.querySelector<HTMLElement>("[data-first-focus]")
          if (first === null) return
          event.preventDefault()
          first.focus({ preventScroll: true })
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          // An error that came in behind the dialog comes first, so it's in view.
          const next = takeUnseenError() ?? opener.current
          next?.focus()
        }}
        onKeyUp={(event) => {
          // Safari brings a focused field only as far as the dialog's edge, where the
          // buttons lie over it. Only for Tab: a press must never move what it's on.
          if (event.key !== "Tab" || !(event.target instanceof HTMLElement)) return
          event.target.scrollIntoView({ block: "nearest" })
        }}
        className={cn(
          "data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[440px] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-2xl bg-popover p-6 md:scroll-pb-24 text-popover-foreground shadow-modal outline-none",
          className
        )}
        {...props}>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-body font-medium text-ice-highlight", className)}
      {...props} />
  );
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-body-sm text-foreground [overflow-wrap:anywhere]", className)}
      {...props} />
  );
}

/** The buttons. On a computer they stay in view while a long dialog scrolls behind them. */
function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "mt-2 flex justify-end gap-2",
        "md:sticky md:-bottom-6 md:z-10 md:-mx-6 md:-mt-1 md:-mb-6 md:overflow-hidden md:rounded-b-2xl md:bg-background md:px-6 md:pt-3 md:pb-6",
        // It covers the dialog's own edge and glow, so it shows the lower end of the same ones.
        "md:before:absolute md:before:inset-x-0 md:before:bottom-0 md:before:-z-10 md:before:h-dvh md:before:rounded-2xl md:before:shadow-modal",
        className,
      )}
      {...props} />
  );
}

export {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFields,
  DialogFooter,
  DialogTitle,
  fullOnPhone,
}
