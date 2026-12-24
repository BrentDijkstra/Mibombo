import type { MemberRole, NotificationPrefs, PageId, SiteConfig } from '../types';

export const ASSETS = {
  logoEmblem: '/assets/aistudio/mibombo_connect_logo_preview_7019e02d.png',
  albumHangout: '/src/assets/images/album_cover_hangout_1798048537073.jpg',
  albumTrip: '/src/assets/images/album_cover_trip_1798048538721.jpg',
} as const;

export const ALLOWED_MEMBERS: Array<{
  memberKey: string;
  name: string;
  role: MemberRole;
  isAdmin: boolean;
}> = [
  { memberKey: 'brent', name: 'Brent', role: 'admin', isAdmin: true },
  { memberKey: 'luc', name: 'Luc', role: 'admin', isAdmin: true },
  { memberKey: 'sven', name: 'Sven', role: 'member', isAdmin: false },
  { memberKey: 'niels', name: 'Niels', role: 'member', isAdmin: false },
  { memberKey: 'juley', name: 'Juley', role: 'member', isAdmin: false },
  { memberKey: 'ties', name: 'Ties', role: 'member', isAdmin: false },
  { memberKey: 'erik', name: 'Erik', role: 'member', isAdmin: false },
  { memberKey: 'jasper', name: 'Jasper', role: 'member', isAdmin: false },
  { memberKey: 'roy', name: 'Roy', role: 'member', isAdmin: false },
];

export const BOOTSTRAP_ADMIN_EMAIL = 'brent.dijkstra23@gmail.com';

export const DEFAULT_NAV_ORDER: PageId[] = [
  'hub',
  'meetups',
  'chat',
  'activities',
  'photos',
  'calendar',
  'birthdays',
  'pot',
];

export const DEFAULT_NAV_LABELS: Record<string, string> = {
  hub: 'Hub',
  meetups: 'Afspreekplanner',
  chat: 'Groepschat',
  activities: 'Activiteitenplanner',
  photos: 'Fotoboek',
  birthdays: 'Verjaardagen',
  calendar: 'Groepskalender',
  pot: 'De Mibombo Pot',
};

export const DEFAULT_PAGE_TITLES: Record<string, string> = {
  hub: 'Groepshub',
  meetups: 'Afspreekplanner',
  chat: 'Groepschat',
  activities: 'Activiteitenplanner',
  photos: 'Fotoboek',
  birthdays: 'Verjaardagen',
  calendar: 'Groepskalender',
  pot: 'De Mibombo Pot',
  mybombo: 'Mybombo',
  admin: 'Beheer',
};

export const DEFAULT_PAGE_DESCRIPTIONS: Record<string, string> = {
  hub: 'Overzicht van afspraken, berichten en plannen van de groep.',
  meetups: 'Spreek snel iets af met datum, tijd, locatie en reacties.',
  chat: 'Het centrale groepsgesprek voor de hele vriendengroep.',
  activities: 'Stel uitjes voor, stem mee en bespreek ze direct hieronder.',
  photos: 'Onze gezamenlijke albums, herinneringen en reacties.',
  birthdays: 'Verjaardagen en berichten voor de jarige.',
  calendar: 'Beschikbaarheid en geplande momenten per dag.',
  pot: 'Gezamenlijke kosten en betaalverzoeken helder bijgehouden.',
  mybombo: 'Je profiel, verjaardag, beschikbaarheid en voorkeuren.',
  admin: 'Beheer leden, uitnodigingen, teksten en prullenbak.',
};

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  appName: 'Mibombo Connect',
  slogan: 'Eén groep. Duizend herinneringen.',
  tagline: 'Eén plek waar onze vriendengroep afspreekt, praat en herinneringen deelt.',
  logoUrl: ASSETS.logoEmblem,
  announcement: '',
  navLabels: DEFAULT_NAV_LABELS,
  navOrder: DEFAULT_NAV_ORDER,
  pageTitles: DEFAULT_PAGE_TITLES,
  pageDescriptions: DEFAULT_PAGE_DESCRIPTIONS,
};

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  meetups: true,
  activities: true,
  chat: true,
  photos: true,
  pot: true,
  announcements: true,
};

export const DUTCH_MONTHS = [
  'januari',
  'februari',
  'maart',
  'april',
  'mei',
  'juni',
  'juli',
  'augustus',
  'september',
  'oktober',
  'november',
  'december',
];

export const DUTCH_WEEKDAYS = [
  { key: '1', short: 'Ma', full: 'Maandag' },
  { key: '2', short: 'Di', full: 'Dinsdag' },
  { key: '3', short: 'Wo', full: 'Woensdag' },
  { key: '4', short: 'Do', full: 'Donderdag' },
  { key: '5', short: 'Vr', full: 'Vrijdag' },
  { key: '6', short: 'Za', full: 'Zaterdag' },
  { key: '0', short: 'Zo', full: 'Zondag' },
];

export const RESPONSE_LABELS: Record<string, string> = {
  going: 'Erbij',
  maybe: 'Misschien',
  no: 'Kan niet',
};

export const PARTICIPATION_LABELS: Record<string, string> = {
  going: 'Ik ga mee',
  maybe: 'Misschien',
  no: 'Ik kan niet',
};

export const AVAILABILITY_LABELS: Record<string, string> = {
  available: 'Beschikbaar',
  unavailable: 'Niet beschikbaar',
  unset: 'Niet ingevuld',
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  open: 'Openstaand',
  reported: 'Betaling gemeld',
  paid: 'Betaald',
};
