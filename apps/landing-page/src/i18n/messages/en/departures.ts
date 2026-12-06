import type { Messages } from '../../messages';

export const departures: Messages['departures'] = {
  badge: 'Trending inspiration',
  title: 'Upcoming departures.',
  subtitle: 'The destinations the community is swiping right now.',
  columns: { flight: 'Flight', destination: 'Destination', time: 'Time', status: 'Status' },
  cities: {
    lisbon: 'LISBON',
    rome: 'ROME',
    barcelona: 'BARCELONA',
    reykjavik: 'REYKJAVIK',
    prague: 'PRAGUE',
  },
  countries: {
    lisbon: 'Portugal',
    rome: 'Italy',
    barcelona: 'Spain',
    reykjavik: 'Iceland',
    prague: 'Czechia',
  },
  statuses: {
    boarding: 'BOARDING',
    onTime: 'ON TIME',
    favourite: 'FAVOURITE',
    trending: 'TRENDING',
  },
};
