import { useEffect, useRef } from 'react'

/** Magik spinner (▖▘▝▗). magik.js only animates spinners it was told about, so register on mount. */
export function Spinner(props: { className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (ref.current) window.Magik?.init(ref.current)
  }, [])
  return (
    <span ref={ref} className={props.className ? `mg-spinner ${props.className}` : 'mg-spinner'} aria-hidden="true">
      ▖
    </span>
  )
}
