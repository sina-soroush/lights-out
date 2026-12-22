import type { ComponentProps } from 'react'

type Props = ComponentProps<'button'> & { quiet?: boolean }

export default function Button({ quiet = false, className = '', ...props }: Props) {
  const colours = quiet
    ? 'bg-mist text-ink dark:bg-deep dark:text-white'
    : 'bg-ink text-white dark:bg-white dark:text-ink disabled:bg-mist disabled:text-soft dark:disabled:bg-deep dark:disabled:text-pale'
  return (
    <button
      type="button"
      className={`h-13 px-3 font-paint text-[0.9375rem] transition-transform duration-150 ease-out enabled:active:scale-[0.97] ${colours} ${className}`}
      {...props}
    />
  )
}
