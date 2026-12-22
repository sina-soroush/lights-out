/** Every text on the website, in one place, so that other languages can be added later. */
const places = ['1st', '2nd', '3rd']

export const text = {
  name: 'Lights Out',
  slogan: 'call the podium',
  places,
  toHome: 'Lights Out, home page',
  toDay: 'Switch to day',
  toNight: 'Switch to night',
  musicOn: 'Turn the music on',
  musicOff: 'Turn the music off',
  play: 'Play the demo',
  retry: 'Try again',
  skipToContent: 'Skip to content',

  home: {
    title: 'Call the podium before the lights go out',
    intro:
      'Pick first, second and third for a Grand Prix, then watch the real result drive home. Every race of 2026 is ready to play.',
    pick: {
      title: 'Pick three drivers',
      body: 'Choose who finishes first, second and third. You see the championship as it stood before the race, and nothing more.',
    },
    lock: {
      title: 'Lock before the lights',
      body: 'Once your picks are locked, nobody can change them. In the league that will happen when qualifying starts.',
    },
    points: {
      title: 'Points for the place, not just the name',
      body: 'The right driver in the right place gives 5 points. On the podium but in another place gives 2. All three right gives 5 more, so a perfect call is worth 20.',
    },
    start: {
      title: 'Take on the 2026 season',
      body: 'The league with friends is still being built. The demo already has every race of 2026, with its real result.',
    },
  },

  demo: {
    title: 'Demo',
    race: 'Race',
    choose: 'Choose a race',
    raceOption: (round: number, name: string) => `${round}. ${name}`,
    details: (circuit: string, date: string) => `${circuit}, ${date}`,
    podium: 'Your podium',
    empty: 'Empty',
    points: (points: number) => (points === 1 ? '1 pt' : `${points} pts`),
    pick: {
      title: 'Who made the podium?',
      help: 'Drivers are in championship order, as it stood before this race.',
      firstRace: 'This was the first race of the season, so everyone starts with nothing.',
      missing: (count: number) => (count === 1 ? 'Pick one more driver' : `Pick ${count} drivers`),
      lock: 'Lock it in',
    },
    racing: {
      title: 'Your picks are locked',
      help: 'The real race decides now. Your three drivers are marked in yellow.',
      wait: 'Waiting for the lights',
      skip: 'Skip to the result',
    },
    result: {
      title: (points: number) =>
        points === 20
          ? 'A perfect podium: 20 points'
          : points === 0
            ? 'No points this time'
            : `You scored ${points} points`,
      rivals: (championship: number, lastPodium: number) =>
        `The top three of the championship would have scored ${championship}. Repeating the last podium would have scored ${lastPodium}.`,
      firstRace: 'With no earlier race to go on, this was the hardest one to call.',
      finished: (position: number | null) =>
        position ? `Finished ${ordinal(position)}` : 'Did not finish',
      out: 'Out',
      next: 'Next race',
      previous: 'Previous race',
      again: 'Change picks',
    },
    problem: {
      picks: 'Your picks were not sent. Check your connection and try again.',
      races: { title: 'The races did not load', body: 'Check your connection and try again.' },
      notFound: {
        title: 'This race can’t be played',
        body: 'It is not part of the 2026 season, or its result is not final yet.',
      },
      lastRace: 'Go to the last race',
      noRaces: {
        title: 'No race has a final result yet',
        body: 'Come back after the first Grand Prix of the season.',
      },
    },
  },

  credit: {
    before: 'Race data from ',
    source: 'Jolpica F1',
    after: ', used under',
    licence: 'CC BY-NC-SA 4.0',
    music: 'Music by Hans Zimmer.',
    unofficial:
      'Lights Out is an unofficial fan project. It is not connected to Formula 1, the FIA or any team.',
  },
}

/** 1st, 2nd, 3rd, 4th, 11th, 21st … */
export function ordinal(n: number): string {
  const ending = n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
  return `${n}${ending}`
}
