import { useEffect } from 'react'
import { text } from '../text'

/** The name of the page in the browser tab. */
export function useTitle(page?: string) {
  useEffect(() => {
    document.title = page ? `${page} | ${text.name}` : `${text.name}: ${text.slogan}`
  }, [page])
}
