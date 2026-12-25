import type { CategoryMeta } from '../types'

/** Display labels stay stable; boards pick 6 of these each game. */
export const CATEGORIES: readonly CategoryMeta[] = [
  {
    id: 'films',
    name: 'Picture Abhi Baaki Hai',
    blurb: 'Films, plots, remakes, and blockbuster lore',
  },
  {
    id: 'songs',
    name: 'Suno Na',
    blurb: 'Chart songs and unforgettable tracks',
  },
  {
    id: 'dialogues',
    name: 'Dialoguesbaazi',
    blurb: 'Iconic lines that still echo at parties',
  },
  {
    id: 'stars',
    name: 'Star Cast',
    blurb: 'Actors, legends, and screen personas',
  },
  {
    id: 'craft',
    name: 'Behind the Screen',
    blurb: 'Directors, writers, and craft credits',
  },
  {
    id: 'decades',
    name: 'Filmy Time Machine',
    blurb: 'Years, eras, and decade markers',
  },
  {
    id: 'dance',
    name: 'Dance Floor',
    blurb: 'Item numbers, choreography, stage energy',
  },
  {
    id: 'awards',
    name: 'Awards Night',
    blurb: 'Trophies, Oscars, and celebrated wins',
  },
  {
    id: 'pairings',
    name: 'Jodi No. 1',
    blurb: 'On-screen pairs and chemistry',
  },
  {
    id: 'places',
    name: 'Location, Location',
    blurb: 'Cities, sets, and filmy geographies',
  },
  {
    id: 'comedy',
    name: 'Hasi Ke Paathe',
    blurb: 'Comedies, cult funny films, comic legends',
  },
  {
    id: 'sports-films',
    name: 'Game On',
    blurb: 'Sports biopics and underdog stories',
  },
  {
    id: 'music-directors',
    name: 'The Music Room',
    blurb: 'Composers and soundtrack maestros',
  },
] as const

export const CATEGORY_MAP = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c]),
) as Record<CategoryMeta['id'], CategoryMeta>
