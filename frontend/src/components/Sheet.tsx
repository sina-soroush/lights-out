import type { ReactNode, Ref } from 'react'
import { isRoomy, isWide } from '../utils/wide'
import type { Insets } from '../world/shots'

type Props = {
  children: ReactNode
  /** Stays at the bottom of the screen, whatever happens to the rest. */
  footer?: ReactNode
  /** On a phone, moves out of the way so that there is more to see of the race. */
  lowered?: boolean
  ref?: Ref<HTMLElement>
}

/** A panel on the right, or a sheet at the bottom of a phone. */
export default function Sheet({ children, footer, lowered = false, ref }: Props) {
  const place =
    'fixed inset-x-0 bottom-0 wide:left-auto wide:w-[min(28.5rem,54vw)] bg-white dark:bg-ink'
  return (
    <>
      <section
        ref={ref}
        className={`${place} top-[44svh] z-10 overflow-y-auto overscroll-contain px-4 pb-22 [scrollbar-width:thin] motion-safe:scroll-smooth transition-transform duration-500 ease-in-out wide:top-0 wide:translate-y-0 wide:px-8 wide:pb-24 short:wide:px-4 ${lowered ? 'translate-y-[22svh]' : ''}`}
      >
        {children}
      </section>
      {footer && (
        <div
          className={`${place} z-10 px-4 py-3 wide:px-8 wide:pb-6 short:wide:px-4 short:wide:pb-3`}
        >
          {footer}
        </div>
      )}
    </>
  )
}

/** The part of the screen that a sheet covers. The camera keeps its subject out of there. */
export function covered(sheet: HTMLElement, lowered = false): Insets {
  const { offsetLeft: left, offsetTop: top } = sheet
  if (isWide()) return { top: 0, right: innerWidth - left, bottom: 90, left: 0 }
  return {
    // The race menu, and on a phone the name above it.
    top: isRoomy() ? 90 : 130,
    right: 0,
    bottom: innerHeight - top - (lowered ? 0.22 * innerHeight : 0),
    left: 0,
  }
}
