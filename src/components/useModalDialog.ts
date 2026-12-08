import { useEffect, useRef } from 'react'

/**
 * A <dialog class="mg-dialog"> owned by React (docs/install.md, "Dialogs controlled by a framework"):
 * the component is rendered only while the dialog is open, opens it modally on mount and hears every
 * close (Escape, backdrop, Magik.dialog.close) through the native `close` event.
 *
 * Mark the element that should get focus with `data-autofocus`. React's `autoFocus` runs before the
 * dialog is open (so it does nothing) and never writes the attribute showModal() looks for; without
 * one, Chromium focuses the scrolling `.mg-dialog__body` itself.
 */
export function useModalDialog(onClosed: (returnValue: string) => void) {
  const ref = useRef<HTMLDialogElement>(null)
  const onClosedRef = useRef(onClosed)
  onClosedRef.current = onClosed

  useEffect(() => {
    const d = ref.current!
    if (!d.open) {
      if (window.Magik) window.Magik.dialog.open(d)
      else d.showModal()
      d.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    }
    const done = () => onClosedRef.current(d.returnValue)
    d.addEventListener('close', done)
    return () => d.removeEventListener('close', done)
  }, [])

  /** Close with the library's fade; the `close` event then reports `value`. */
  function close(value: string) {
    const d = ref.current
    if (!d) return
    if (window.Magik) window.Magik.dialog.close(d, value)
    else d.close(value)
  }

  return { ref, close }
}
