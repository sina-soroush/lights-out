/** Whether there is room beside the 3D world. The same rule as `wide` in `styles.css`. */
export const isWide = () => matchMedia('(min-width: 40rem) and (min-aspect-ratio: 1/1)').matches
