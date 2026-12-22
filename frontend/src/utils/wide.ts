/** Whether there is room beside the 3D world. The same rule as `wide` in `styles.css`. */
export const isWide = () => matchMedia('(min-width: 40rem) and (min-aspect-ratio: 1/1)').matches

/** Whether the race menu fits next to the name. The same rule as `sm` in Tailwind. */
export const isRoomy = () => matchMedia('(min-width: 40rem)').matches
