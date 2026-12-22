"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"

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

/** The page's notice, if it's marked as holding an unseen error. Clears the mark. */
function takeUnseenError(): HTMLElement | null {
  const unseen = document.querySelector<HTMLElement>("[data-slot=notice][data-unseen]")
  unseen?.removeAttribute("data-unseen")
  return unseen
}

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
        onOpenAutoFocus={() => {
          opener.current = document.activeElement as HTMLElement | null
          // Seen by now, if it came in behind the phone's menu, which leaves the mark.
          takeUnseenError()
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          // An error that came in behind the dialog comes first, so it's in view.
          const next = takeUnseenError() ?? opener.current
          next?.focus()
        }}
        className={cn(
          "data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[440px] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-2xl bg-popover p-6 text-popover-foreground shadow-modal outline-none",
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
      className={cn("text-body-sm text-foreground", className)}
      {...props} />
  );
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn("mt-2 flex justify-end gap-2", className)}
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
}
