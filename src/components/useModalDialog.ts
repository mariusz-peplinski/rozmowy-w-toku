import { useCallback, useEffect, useRef } from 'react'

/**
 * A <dialog class="mg-dialog"> or <dialog class="mg-drawer"> owned by React (magik-design-system
 * docs/install.md, "Dialogs controlled by a framework"): the component is rendered only while it is open,
 * opens it modally on mount and hears every close (Escape, backdrop, data-mg-close, Magik.dialog.close)
 * through the native `close` event.
 *
 * magik.js focuses `[data-mg-autofocus]` when it opens the dialog (React's `autoFocus` writes no attribute)
 * and keeps a dialog with `data-mg-busy` open against the user's closes.
 */
export function useModalDialog(onClosed: (returnValue: string) => void) {
  const ref = useRef<HTMLDialogElement>(null)
  const onClosedRef = useRef(onClosed)
  onClosedRef.current = onClosed

  useEffect(() => {
    const d = ref.current!
    if (!d.open) {
      if (window.Magik) window.Magik.dialog.open(d)
      else {
        d.showModal()
        d.querySelector<HTMLElement>('[data-mg-autofocus]')?.focus()
      }
    }
    const done = () => onClosedRef.current(d.returnValue)
    d.addEventListener('close', done)
    return () => d.removeEventListener('close', done)
  }, [])

  /** Close with the library's exit animation; the `close` event then reports `value`. */
  const close = useCallback((value: string) => {
    const d = ref.current
    if (!d) return
    if (window.Magik) window.Magik.dialog.close(d, value)
    else d.close(value)
  }, [])

  return { ref, close }
}
