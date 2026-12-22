import { music } from '../sound/music'
import { text } from '../text'

/** Where the race data and the music come from. The licence of the data asks for it. */
export default function Credit({ className = '' }: { className?: string }) {
  const { credit } = text
  return (
    <footer className={`max-w-[46rem] text-sm ${className}`}>
      <p>
        {credit.before}
        <a className="underline underline-offset-3" href="https://github.com/jolpica/jolpica-f1">
          {credit.source}
        </a>
        {credit.after}{' '}
        <a
          className="underline underline-offset-3"
          href="https://creativecommons.org/licenses/by-nc-sa/4.0/"
        >
          {credit.licence}
        </a>
        .
      </p>
      {music.available && <p className="mt-1">{credit.music}</p>}
      <p className="mt-1">{credit.unofficial}</p>
    </footer>
  )
}
