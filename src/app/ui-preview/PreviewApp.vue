<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, provide, reactive, ref, watch } from 'vue';
import type { RandomTicketReplay } from '../components/random-ticket';
import { useSessionStore } from '../stores/session';
import LanguageSwitcher from '../features/shell/LanguageSwitcher.vue';
import SidebarNavigation from '../features/shell/SidebarNavigation.vue';
import ShellHeader from '../features/shell/ShellHeader.vue';
import HomeSpotlight from '../features/home/HomeSpotlight.vue';
import type { SpotlightMovie } from '../features/home/render-home-spotlight';
import MovieCard from '../features/movies/MovieCard.vue';
import MovieDetail from '../features/movies/MovieDetail.vue';
import type { LegacyI18nBridge, MovieCardAction, MovieDetailAction, MovieDetailModel, MovieMetadataLoader, MovieSummary, MovieUserStatus } from '../features/movies/movie.contract';
import PersonalMovieListPage from '../features/personal-lists/PersonalMovieListPage.vue';
import { PERSONAL_MOVIE_LISTS_DATA_SOURCE, type PersonalMovieListActionHandler } from '../features/personal-lists/personal-lists.contract';
import { SHELL_DATA_SOURCE, type AppPage } from '../features/shell/shell.contract';
import CineClubFeature from '../features/cineclub/CineClubFeature.vue';
import StatisticsPage from '../features/statistics/StatisticsPage.vue';
import { STATISTICS_DATA_SOURCE } from '../features/statistics/statistics.contract';
import FriendsPage from '../features/friends/FriendsPage.vue';
import { FRIENDS_DATA_SOURCE, type FriendsDataSource } from '../features/friends/friends.contract';
import { NOTIFICATIONS_DATA_SOURCE, type AppNotification, type NotificationsDataSource } from '../features/notifications/notifications.contract';
import { CINECLUB_DATA_SOURCE, CINECLUB_MOVIE_LOADER, CINECLUB_MOVIE_LOCALIZER, type CineClubActionContext, type CineClubDataSource, type CineClubDirectoryDataSource, type CineClubSection } from '../features/cineclub/cineclub.contract';
import type { CineClubCalendarDataSource, CineClubScreening } from '../data/repositories/cineclub-calendar-types';
import { randomMovieFeatureMethods } from '../../js/features/random-movie.js';
import { cineClubMovieSelectionMethods } from '../../js/features/cineclub-movie-selection.js';
import { activateModalAccessibility, deactivateModalAccessibility } from '../../js/utils/modal-accessibility.js';
import rendererHtml from '../../index.html?raw';
import type { CineClubMovieStatus, CineClubProposal, CineClubSummary } from '../data/repositories/cineclub-repository';
import it from '../../js/translations/it.js';
import en from '../../js/translations/en.js';

type PreviewPage = AppPage | 'club';
const page = ref<PreviewPage>('home');
const notice = ref('Anteprima locale: dati dimostrativi, nessun account collegato.');
const language = ref('it');
const homeTabs = ['recent', 'trending', 'upcoming', 'topDirectors'] as const;
const activeTab = ref<(typeof homeTabs)[number]>('recent');
const sidebar = ref<{ setActive(page: AppPage | 'cineclub'): void }>();
const bar = ref<{ setActive(page: AppPage | 'cineclub'): void }>();
const toggleMenu = () => document.querySelector('details.user-dropdown')?.toggleAttribute('open');
const club = ref<{
  open(): Promise<void>; initialize(): Promise<void>; readonly clubs: CineClubSummary[]; readonly hasClubs: boolean;
  readonly activeClub: CineClubSummary | null;
  openActivity?(clubId: string, section: CineClubSection, screeningId?: string): Promise<void>;
  chooseProposalClub(movie: { tmdbId: number; title: string }): Promise<CineClubActionContext | null>;
  contextForClub(id: string): CineClubActionContext | null;
}>();
const stats = ref<{ load(): Promise<void> }>();
const listPage = ref<{ load(): Promise<void> }>();
const friendsPage = ref<{ openRequests(): void; openFriends?(): void }>();
const detail = ref<{ show(movie: MovieDetailModel, status?: MovieUserStatus | null): Promise<void>; updateActionButtons(status: MovieUserStatus | null, movieId?: number | string, userRating?: number | null): void }>();
const listeners = new Set<(language: string) => void>();
const dictionaries: Record<string, Record<string, unknown>> = { it, en };
const bridge: LegacyI18nBridge = {
  t(key, params = {}) {
    let value: unknown = dictionaries[language.value];
    for (const segment of key.split('.')) value = value && typeof value === 'object' ? (value as Record<string, unknown>)[segment] : undefined;
    return typeof value === 'string' ? value.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params[name] ?? `{{${name}}}`)) : key;
  },
  getCurrentLanguage: () => language.value,
  setLanguage(value) { language.value = value; listeners.forEach(listener => listener(value)); },
  addListener: listener => { listeners.add(listener); },
  removeListener: listener => { listeners.delete(listener); }
};
Object.defineProperty(window, 'i18n', { configurable: true, value: bridge });
Object.defineProperty(window, 'cineclubMembership', { configurable: true, value: {
  get isMember() { return !!club.value?.activeClub; }, get hasClubs() { return club.value?.hasClubs ?? false; },
  get clubs() { return club.value?.clubs ?? []; }, get activeClub() { return club.value?.activeClub ?? null; },
  contextForClub: (id: string) => club.value?.contextForClub(id) ?? null, proposedTmdbIds: new Set()
} });
useSessionStore().setSession(true, 'local-preview');

const movies: SpotlightMovie[] = [
  { id:693134, title:'Dune: Parte due', year:2024, releaseDate:'2024-02-28', runtime:167, rating:8.2, posterPath:'/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg', backdropPath:'/xOMo8BRK7PfcJvLJjcNx7s5hj0A.jpg', overview:'Paul Atreides si unisce ai Fremen e affronta una scelta tra il proprio destino e ciò che ama.' },
  { id:27205, title:'Inception', year:2010, releaseDate:'2010-07-16', runtime:148, rating:8.4, posterPath:'/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg', overview:'Un gruppo di specialisti entra nei sogni per tentare di impiantare un’idea.' },
  { id:496243, title:'Parasite', year:2019, releaseDate:'2019-05-30', runtime:132, rating:8.5, posterPath:'/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg', overview:'Due famiglie si incontrano in una casa dove ogni stanza nasconde un diverso equilibrio di potere.' },
  { id:414906, title:'The Batman', year:2022, releaseDate:'2022-03-03', runtime:176, rating:7.7, posterPath:'/74xTEgt7R36Fpooo50r9T25onhq.jpg', overview:'Batman indaga su una serie di delitti che mettono in discussione il passato di Gotham.' },
  { id:329865, title:'Arrival', year:2016, releaseDate:'2016-11-10', runtime:116, rating:7.9, posterPath:'/x2FJsf1ElAgr63Y3PNPtJrcmpoe.jpg', overview:'Una linguista prova a comprendere il linguaggio di visitatori arrivati sulla Terra.' },
  { id:157336, title:'Interstellar', year:2014, releaseDate:'2014-11-06', runtime:169, rating:8.6, posterPath:'/gEU2QniE6E77NI6lCU6MxlNBvIx2.jpg', overview:'Un gruppo di astronauti attraversa lo spazio alla ricerca di una nuova possibilità per l’umanità.' }
];
const longLists = new URLSearchParams(window.location.search).has('long-lists');
function listFixtures(items: SpotlightMovie[]): SpotlightMovie[] {
  return longLists ? Array.from({ length: 75 }, (_, index) => ({
    ...items[index % items.length], id: Number(items[index % items.length].id) + index * 10_000_000,
    title: `${items[index % items.length].title}${index ? ` — ${index + 1}` : ''}`
  })) : items;
}
const watchlistMovies = reactive(listFixtures(movies.slice(0, 2)));
const watchedMovies = reactive<Array<SpotlightMovie & { watchDate: string; userRating: number | null }>>(
  listFixtures(movies.slice(3, 5)).map((movie, index) => ({ ...movie, watchDate: '2026-09-20', userRating: index % 2 ? 9 : 7 }))
);
const englishSummaries: Record<number, { title: string; overview: string }> = {
  238: { title:'The Godfather', overview:'The head of a powerful family prepares to hand over his empire.' },
  693134: { title:'Dune: Part Two', overview:'Paul Atreides joins the Fremen and faces a choice between his destiny and the people he loves.' },
  27205: { title:'Inception', overview:'A team of specialists enters dreams in an attempt to plant an idea.' },
  496243: { title:'Parasite', overview:'Two families meet in a house where every room hides a different balance of power.' },
  414906: { title:'The Batman', overview:'Batman investigates a series of murders that challenge the history of Gotham.' },
  329865: { title:'Arrival', overview:'A linguist tries to understand the language of visitors who have arrived on Earth.' },
  157336: { title:'Interstellar', overview:'A group of astronauts travels through space in search of a new future for humanity.' }
};
const previewRatings = new Map<number, number>(watchedMovies.flatMap<[number, number]>(movie =>
  movie.userRating === null ? [] : [[Number(movie.id), movie.userRating]]
));
function setPreviewStatus(movie: MovieSummary, status: MovieUserStatus, userRating?: number): void {
  const original = movies.find(item => item.id === movie.id);
  if (!original) return;
  for (const collection of [watchlistMovies, watchedMovies]) {
    const index = collection.findIndex(item => item.id === movie.id);
    if (index >= 0) collection.splice(index, 1);
  }
  if (status === 'watchlist') watchlistMovies.push(original);
  else watchedMovies.push({ ...original, watchDate: new Date().toISOString().slice(0, 10), userRating: userRating ?? null });
  if (userRating !== undefined) previewRatings.set(Number(movie.id), userRating);
  detail.value?.updateActionButtons(status, movie.id, userRating ?? null);
}
function previewStatus(movie: MovieSummary): MovieUserStatus | null {
  if (watchlistMovies.some(item => item.id === movie.id)) return 'watchlist';
  return watchedMovies.some(item => item.id === movie.id) ? 'watched' : null;
}
const localizePreviewMovies: MovieMetadataLoader = async (items, locale) => items.map(movie => {
    const id = Number(movie.id) % 10_000_000;
    const original = movies.find(item => Number(item.id) === id) ?? movie;
    const suffix = Math.floor(Number(movie.id) / 10_000_000);
    const translated = locale === 'en' ? englishSummaries[id] : original;
    return { id: movie.id, title: `${translated?.title ?? original.title}${suffix ? ` — ${suffix + 1}` : ''}`,
      overview: translated?.overview ?? original.overview, posterPath: original.posterPath, backdropPath: original.backdropPath, year: original.year };
  });
provide(PERSONAL_MOVIE_LISTS_DATA_SOURCE, {
  list: async type => (type === 'watchlist' ? watchlistMovies : watchedMovies).map(movie => ({ ...movie })),
  localize: localizePreviewMovies
});
provide(SHELL_DATA_SOURCE, { search: async query => movies.filter(movie => movie.title.toLocaleLowerCase().includes(query.toLocaleLowerCase())) });
const previewFriends = reactive<import('../data/repositories/friendship-repository').FriendshipOverview>({
  friends: [
    { friendshipId: 101, userId: 'friend-giulia', displayName: 'Giulia Conti', email: 'giulia@example.test', avatarData: null, publicLists: true, watchlistCount: 12, watchedCount: 48, since: '2026-08-10' },
    { friendshipId: 102, userId: 'friend-marco', displayName: 'Marco Riva', email: 'marco@example.test', avatarData: null, publicLists: true, watchlistCount: 7, watchedCount: 31, since: '2026-09-04' }
  ],
  received: [
    { friendshipId: 201, userId: 'friend-ada', displayName: 'Ada Lovelace', email: 'ada@example.test', avatarData: null, direction: 'received', createdAt: '2026-10-25T15:40:00.000Z' },
    { friendshipId: 202, userId: 'friend-linus', displayName: 'Linus Torvalds', email: 'linus@example.test', avatarData: null, direction: 'received', createdAt: '2026-10-24T11:15:00.000Z' }
  ],
  sent: [{ friendshipId: 301, userId: 'friend-grace', displayName: 'Grace Hopper', email: 'grace@example.test', avatarData: null, direction: 'sent', createdAt: '2026-10-23T09:20:00.000Z' }]
});
const friendsSource: FriendsDataSource = {
  getOverview: async () => ({
    friends: previewFriends.friends.map(item => ({ ...item })),
    received: previewFriends.received.map(item => ({ ...item })),
    sent: previewFriends.sent.map(item => ({ ...item }))
  }),
  send: async identifier => {
    const nextId = Math.max(300, ...previewFriends.sent.map(request => request.friendshipId)) + 1;
    const email = identifier.includes('@') ? identifier : '';
    previewFriends.sent.push({ friendshipId: nextId, userId: `preview-${nextId}`, displayName: email ? email.split('@')[0] || email : identifier, email, avatarData: null, direction: 'sent', createdAt: new Date().toISOString() });
  },
  respond: async (id, action) => {
    const request = previewFriends.received.find(item => item.friendshipId === Number(id));
    if (request) {
      previewFriends.received = previewFriends.received.filter(item => item.friendshipId !== request.friendshipId);
      if (action === 'accept') previewFriends.friends.push({ friendshipId: request.friendshipId, userId: request.userId, displayName: request.displayName, email: request.email, avatarData: request.avatarData, publicLists: true, watchlistCount: 0, watchedCount: 0, since: new Date().toISOString() });
    }
  },
  cancel: async id => { previewFriends.sent = previewFriends.sent.filter(item => item.friendshipId !== Number(id)); },
  remove: async id => { previewFriends.friends = previewFriends.friends.filter(item => item.friendshipId !== Number(id)); }
};
provide(FRIENDS_DATA_SOURCE, friendsSource);
const previewNotifications = reactive<AppNotification[]>([
  { id: 6, kind: 'club_review', actorId: 'friend-marco', actorName: 'Marco Riva', clubId: 'preview-club', clubName: 'Il cinema del venerdì', movieId: 329865, movieTitle: 'Arrival', friendshipId: null, createdAt: '2026-10-26T08:25:00.000Z', readAt: null },
  { id: 5, kind: 'club_watched', actorId: 'friend-giulia', actorName: 'Giulia Conti', clubId: 'preview-club', clubName: 'Il cinema del venerdì', movieId: 414906, movieTitle: 'The Batman', friendshipId: null, createdAt: '2026-10-25T19:10:00.000Z', readAt: null },
  { id: 4, kind: 'club_proposal', actorId: 'friend-marco', actorName: 'Marco Riva', clubId: 'preview-club', clubName: 'Il cinema del venerdì', movieId: 496243, movieTitle: 'Parasite', friendshipId: null, createdAt: '2026-10-25T17:00:00.000Z', readAt: '2026-10-25T17:30:00.000Z' },
  { id: 3, kind: 'club_member_joined', actorId: 'friend-giulia', actorName: 'Giulia Conti', clubId: 'preview-weekend', clubName: 'La sala del sabato', movieId: null, movieTitle: null, friendshipId: null, createdAt: '2026-10-25T12:10:00.000Z', readAt: null },
  { id: 2, kind: 'friend_accepted', actorId: 'friend-marco', actorName: 'Marco Riva', clubId: null, clubName: null, movieId: null, movieTitle: null, friendshipId: 102, createdAt: '2026-10-24T15:40:00.000Z', readAt: '2026-10-24T16:00:00.000Z' },
  { id: 1, kind: 'friend_request', actorId: 'friend-ada', actorName: 'Ada Lovelace', clubId: null, clubName: null, movieId: null, movieTitle: null, friendshipId: 201, createdAt: '2026-10-24T11:15:00.000Z', readAt: null }
]);
const notificationsSource: NotificationsDataSource = {
  list: async ({ beforeId, unreadOnly = false, limit = 30 } = {}) => {
    const filtered = previewNotifications.filter(item => (beforeId === undefined || item.id < beforeId) && (!unreadOnly || !item.readAt));
    const items = filtered.slice(0, limit).map(item => ({ ...item }));
    return { items, unreadCount: previewNotifications.filter(item => !item.readAt).length, nextBeforeId: filtered.length > limit ? items.at(-1)?.id ?? null : null };
  },
  markRead: async id => {
    const item = previewNotifications.find(notification => notification.id === id);
    if (item && !item.readAt) item.readAt = new Date().toISOString();
  },
  markAllRead: async () => { previewNotifications.forEach(item => { item.readAt ??= new Date().toISOString(); }); }
};
provide(NOTIFICATIONS_DATA_SOURCE, notificationsSource);
const members = [{ userId:'g',displayName:'Giulia',sessionCount:8,role:'admin' as const },{ userId:'m',displayName:'Marco',sessionCount:6,role:'member' as const },{ userId:'local-preview',displayName:'Tu',sessionCount:4,role:'member' as const }];
const proposals: CineClubProposal[] = movies.slice(0,3).map(movie => ({ id:String(movie.id),tmdbId:Number(movie.id),title:movie.title,posterPath:movie.posterPath ?? null,proposedBy:'g',proposedAt:null,votes:{ like:2,neutral:0,dislike:0 },voters:{ like:['Giulia','Marco'],neutral:[],dislike:[] },myVote:null }));
const watched = movies.slice(3,5).map(movie => ({ id:String(movie.id),tmdbId:Number(movie.id),title:movie.title,posterPath:movie.posterPath ?? null,watchDate:'2026-09-20',avgRating:8,ratingCount:2 }));
const screeningDate = new Date(); screeningDate.setDate(screeningDate.getDate() + 1); screeningDate.setHours(21, 0, 0, 0);
const screeningNow = new Date().toISOString();
const previewScreenings = reactive<CineClubScreening[]>([{
  id:'preview-screening',clubId:'preview-club',tmdbId:proposals[0].tmdbId,title:proposals[0].title,posterPath:proposals[0].posterPath,
  createdBy:'g',creatorName:'Giulia',startsAt:screeningDate.toISOString(),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,
  location:'Da Giulia',inviteAll:true,status:'scheduled',revision:1,createdAt:screeningNow,updatedAt:screeningNow,
  myResponse:'pending',myRespondedAt:null,canManage:false,
  participants:members.map(member => ({ userId:member.userId,displayName:member.displayName,response:member.userId === 'g' ? 'accepted' : 'pending',respondedAt:member.userId === 'g' ? screeningNow : null }))
}]);
previewNotifications.unshift({ id:7,kind:'club_screening_invite',actorId:'g',actorName:'Giulia',clubId:'preview-club',clubName:'Il cinema del venerdì',movieId:proposals[0].tmdbId,movieTitle:proposals[0].title,friendshipId:null,screeningId:'preview-screening',createdAt:screeningNow,readAt:null });
const previewCalendars = new Map<string, CineClubCalendarDataSource>();
function calendarForClub(clubId: string): CineClubCalendarDataSource {
  const existing = previewCalendars.get(clubId);
  if (existing) return existing;
  const visible = (event: CineClubScreening) => event.clubId === clubId && event.participants.some(person => person.userId === 'local-preview');
  const eventById = (id: string) => {
    const event = previewScreenings.find(event => event.id === id && visible(event));
    if (!event) throw new Error('Questa proiezione non è disponibile.');
    return event;
  };
  const copy = (event: CineClubScreening) => JSON.parse(JSON.stringify(event)) as CineClubScreening;
  const source: CineClubCalendarDataSource = {
    getUpcomingScreenings: async tmdbIds => previewScreenings.filter(event => visible(event) && event.status === 'scheduled' && Date.parse(event.startsAt) > Date.now()
      && (tmdbIds === undefined || tmdbIds.includes(event.tmdbId)))
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.id.localeCompare(b.id)).slice(0, tmdbIds === undefined ? 6 : undefined).map(copy),
    getScreenings: async range => previewScreenings.filter(event => visible(event) && Date.parse(event.startsAt) >= Date.parse(range.from) && Date.parse(event.startsAt) < Date.parse(range.to)).map(copy),
    getScreening: async id => copy(eventById(id)),
    saveScreening: async input => {
      const existing = input.id ? eventById(input.id) : null;
      if (existing && !existing.canManage) throw new Error('Puoi modificare soltanto le tue proiezioni.');
      const film = existing ?? (clubId === 'preview-club' ? proposals.find(film => film.tmdbId === input.tmdbId) : null);
      if (!film) throw new Error('Film non proposto in questo club.');
      const now = new Date().toISOString();
      const ids = new Set(['local-preview', ...(input.inviteAll ? (clubId === 'preview-club' ? members.map(member => member.userId) : []) : input.participantIds)]);
      const reset = !!existing && (existing.startsAt !== input.startsAt || existing.location !== input.location || existing.timeZone !== input.timeZone);
      const participants = [...ids].map(userId => {
        const previous = existing?.participants.find(person => person.userId === userId);
        return previous && (!reset || userId === 'local-preview') ? { ...previous } : {
          userId,displayName:members.find(member => member.userId === userId)?.displayName ?? 'Tu',
          response:userId === 'local-preview' ? 'accepted' as const : 'pending' as const,respondedAt:userId === 'local-preview' ? now : null
        };
      });
      const me = participants.find(person => person.userId === 'local-preview')!;
      const event: CineClubScreening = {
        id:existing?.id ?? crypto.randomUUID(),clubId,tmdbId:film.tmdbId,title:film.title,posterPath:film.posterPath,
        createdBy:'local-preview',creatorName:'Tu',startsAt:input.startsAt,timeZone:input.timeZone,location:input.location,
        inviteAll:input.inviteAll,status:'scheduled',revision:(existing?.revision ?? 0)+1,createdAt:existing?.createdAt ?? now,updatedAt:now,
        myResponse:me.response,myRespondedAt:me.respondedAt,canManage:true,participants
      };
      if (existing) previewScreenings.splice(previewScreenings.indexOf(existing),1,event); else previewScreenings.push(event);
      return event.id;
    },
    respondToScreening: async (id,response) => {
      const event = eventById(id);
      if (event.status === 'cancelled' || Date.parse(event.startsAt) <= Date.now()) throw new Error('Risposta non consentita.');
      const me = event.participants.find(person => person.userId === 'local-preview')!;
      me.response=response; me.respondedAt=new Date().toISOString(); event.myResponse=response; event.myRespondedAt=me.respondedAt;
    },
    cancelScreening: async id => {
      const event=eventById(id);
      if (!event.canManage) throw new Error('Puoi annullare soltanto le tue proiezioni.');
      event.status='cancelled';event.canManage=false;
    }
  };
  previewCalendars.set(clubId,source);
  return source;
}
const clubSource: CineClubDataSource = {
  calendar:calendarForClub('preview-club'),
  getDashboard: async () => ({ members,topFilms:watched.map(movie => ({ ...movie, ratingCount:2, avgRating:8 })),daVedereCount:proposals.filter(film => film.votes.like > 0).length,vistiCount:watched.length }),
  getProposals: async () => structuredClone(proposals.filter(film => film.votes.like > 0)),
  getWatchedFilms: async () => watched,
  getUsers: async () => members.map(member => ({ ...member,films:watched })),
  getWatchedFilmRatings: async tmdbId => {
    const film = watched.find(movie => movie.tmdbId === tmdbId);
    return film ? { ...film, ratings:[{ userId:'g',displayName:'Giulia',rating:8,review:'Una visione da condividere e discutere insieme.' },{ userId:'m',displayName:'Marco',rating:8,review:null }] } : null;
  },
  vote: async ({ proposal_id, vote_type }) => {
    const proposal = proposals.find(film => film.id === proposal_id);
    if (proposal) { if (proposal.myVote) proposal.votes[proposal.myVote] -= 1; proposal.myVote = vote_type; proposal.votes[vote_type] += 1; }
    notice.value = 'Voto dimostrativo salvato soltanto in questa anteprima.';
  },
  removeVote: async proposalId => {
    const proposal = proposals.find(film => film.id === proposalId);
    if (proposal?.myVote) { proposal.votes[proposal.myVote] -= 1; proposal.myVote = null; }
  },
  createProposal: async () => ({ data:{},status:200 }), deleteProposal: async () => {},
  getMyProposals: async () => ({ tmdbIds:[] }), markWatched: async () => ({ data:{},status:200 }),
  updateWatchedDate: async () => {}, removeWatchedFilm: async () => {},
  getMyFilmRating: async tmdbId => watched.some(film => film.tmdbId === Number(tmdbId))
    ? { found:true,rating:previewRatings.get(Number(tmdbId)) ?? 8 } : { found:false },
  rateFilm: async () => {}, removeUserFilm: async () => {}
};
const previewClubs: CineClubSummary[] = [
  { id:'preview-club',name:'Il cinema del venerdì',inviteCode:'AB1234CD5678EF901234',createdBy:'g',role:'member',joinedAt:'2026-10-23' },
  { id:'preview-weekend',name:'La sala del sabato',inviteCode:'EF901234AB1234CD5678',createdBy:'local-preview',role:'admin',joinedAt:'2026-10-24' }
];
const clubDirectory: CineClubDirectoryDataSource = {
  listClubs: async () => [...previewClubs],
  createClub: async name => {
    const club: CineClubSummary = { id:crypto.randomUUID(),name,inviteCode:crypto.randomUUID().replaceAll('-','').slice(0,20).toUpperCase(),createdBy:'local-preview',role:'admin',joinedAt:new Date().toISOString() };
    previewClubs.push(club);
    return club;
  },
  join: async code => {
    const club = previewClubs.find(item => item.inviteCode.toLowerCase() === code.trim().toLowerCase());
    if (!club) throw new Error('Codice non valido');
    return club;
  },
  forClub: id => id === 'preview-club' ? clubSource : {
    ...clubSource,
    calendar:calendarForClub(id),
    getDashboard: async () => ({ members:[{ userId:'local-preview',displayName:'Tu',role:'admin',sessionCount:0 }],topFilms:[],daVedereCount:0,vistiCount:0 }),
    getUsers: async () => [{ userId:'local-preview',displayName:'Tu',role:'admin',films:[] }],
    getProposals: async () => [], getWatchedFilms: async () => [], getWatchedFilmRatings: async () => null,
    getMyFilmRating: async () => ({ found:false })
  }
};
provide(CINECLUB_DATA_SOURCE, clubDirectory);
provide(CINECLUB_MOVIE_LOCALIZER, localizePreviewMovies);
provide(CINECLUB_MOVIE_LOADER, async movieId => {
  const movie = movies.find(item => Number(item.id) === movieId);
  if (!movie) throw new Error('Film non disponibile nella preview');
  const [localized] = await localizePreviewMovies([movie], window.i18n?.getCurrentLanguage?.() ?? 'it');
  return { ...movie, ...localized };
});
async function loadPreviewCineClubStatuses(movieId: number | string): Promise<CineClubMovieStatus[]> {
  const statuses = await Promise.all(previewClubs.map(async club => {
    const source = clubDirectory.forClub(club.id);
    const [films, rating] = await Promise.all([source.getProposals(), source.getMyFilmRating(movieId)]);
    return { clubId:club.id,clubName:club.name,proposed:films.some(film => film.tmdbId === Number(movieId)),watched:rating.found === true };
  }));
  return statuses.filter(status => status.proposed || status.watched);
}
const classicRanking = { tmdbId:238,title:'Il padrino',year:'1972',rating:7,posterPath:null };
provide(STATISTICS_DATA_SOURCE, { localize:localizePreviewMovies, getDashboard: async () => ({
  overview:{ totalWatched:4,totalRuntimeMinutes:593,undatedWatched:0 },
  directors:[{ director:'Denis Villeneuve',watchedCount:1,filmographyCount:11,directorId:137427,profilePath:null }],
  watching:[{ month:'2026-09',moviesWatched:4,totalRuntimeMinutes:593 }],
  releaseYears:[{ releaseYear:2016,moviesWatched:1 },{ releaseYear:2019,moviesWatched:1 },{ releaseYear:2022,moviesWatched:1 },{ releaseYear:2014,moviesWatched:1 }],
  currentYearReleaseYears:[],topYear:[classicRanking],
  topAll:[classicRanking,...movies.slice(3).map(movie => ({ tmdbId:Number(movie.id),title:movie.title,year:String(movie.year),rating:8,posterPath:movie.posterPath ?? null }))]
}) });
const previewWatched = { ...cineClubMovieSelectionMethods, isValidCineClubAction: (context: CineClubActionContext | null) => context?.isValid() === true };
let watchedModal: HTMLElement | null = null;
let previewWatchedMovie: MovieSummary | null = null;
let randomModal: HTMLElement | null = null;
const previewRandom = { ...randomMovieFeatureMethods, showMovieDetail: openMovie };
function translateRandomPreview(): void {
  for (const element of randomModal?.querySelectorAll<HTMLElement>('[data-i18n]') ?? []) element.textContent = bridge.t(element.dataset.i18n ?? '');
}
async function showPreviewRandom(input?: MovieSummary | number, source: 'watchlist' | 'club' = 'watchlist', excludedId?: number, origin?: DOMRectReadOnly, replay?: RandomTicketReplay): Promise<void> {
  const choices = source === 'club' ? movies.slice(0, 3) : watchlistMovies;
  const candidates = choices.length > 1 ? choices.filter(movie => Number(movie.id) !== excludedId) : choices;
  const movie = typeof input === 'number' ? movies.find(item => Number(item.id) === input) : input ?? candidates[Math.floor(Math.random() * candidates.length)];
  const request = previewRandom.showRandomLoadingOverlay({
    sourceLabel: source === 'club' ? club.value?.activeClub?.name ?? 'CineClub' : bridge.t('randomMovie.watchlistSource'),
    origin,
    replay,
    localizeMovies: localizePreviewMovies,
    onReroll: source === 'watchlist' ? nextOrigin => showPreviewRandom(undefined, source, Number(movie?.id), nextOrigin, replay) : undefined
  });
  if (movie) await previewRandom.revealRandomMovie(movie, request);
  else previewRandom.showRandomFeedback('empty', request);
}
function translateWatchedPreview(): void {
  for (const element of watchedModal?.querySelectorAll<HTMLElement>('[data-i18n]') ?? []) {
    const text = bridge.t(element.dataset.i18n ?? '');
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) element.placeholder = text;
    else element.textContent = text;
  }
  for (const element of watchedModal?.querySelectorAll<HTMLInputElement>('[data-i18n-placeholder]') ?? []) element.placeholder = bridge.t(element.dataset.i18nPlaceholder ?? '');
}
function closePreviewWatched(): void {
  previewWatched.clearWatchedCineClubSelection();
  watchedModal?.classList.remove('show');
  deactivateModalAccessibility(watchedModal);
  previewWatchedMovie = null;
}
function showPreviewWatched(movie: MovieSummary): void {
  if (!watchedModal) return;
  previewWatchedMovie = movie;
  const title = watchedModal.querySelector('#watched-form-title');
  if (title) title.textContent = movie.title;
  const poster = watchedModal.querySelector<HTMLImageElement>('#watched-form-poster');
  if (poster) { poster.src = 'https://image.tmdb.org/t/p/w342' + movie.posterPath; poster.alt = movie.title; }
  watchedModal.classList.add('show');
  activateModalAccessibility(watchedModal, '#movie-rating');
  previewWatched.setupWatchedCineClubSelection(movie);
}
async function previewMovieAction({ action, movie }: { action: MovieDetailAction; movie: MovieSummary }): Promise<void> {
  if (action === 'proponi-club') {
    const chosen = await club.value?.chooseProposalClub({ tmdbId:Number(movie.id),title:movie.title });
    if (chosen) notice.value = `Anteprima: “${movie.title}” proposto a ${chosen.clubName}. Nessun dato reale modificato.`;
  } else if (action === 'watched') showPreviewWatched(movie);
  else if (action === 'watchlist') setPreviewStatus(movie, 'watchlist');
  else info();
}
const demoAction: PersonalMovieListActionHandler = async ({ action, movie }) => {
  if (action === 'move-to-watched') showPreviewWatched(movie);
  else if (action === 'proponi-club' || action === 'watched') await previewMovieAction({ action, movie });
  else info();
  return false;
};
function previewHomeCardAction(action: MovieCardAction, movie: MovieSummary): void {
  if (action === 'watchlist' || action === 'watched' || action === 'proponi-club') void previewMovieAction({ action, movie });
  else info();
}
function navigate(next: AppPage | 'club'): void {
  document.dispatchEvent(new Event('movieDetailNavigation'));
  page.value = next;
}
function info(): void { notice.value = 'Questa è un’anteprima locale. Le funzioni complete restano disponibili nell’app.'; }
async function openNotification(notification: AppNotification): Promise<void> {
  document.dispatchEvent(new Event('movieDetailNavigation'));
  if (notification.kind === 'friend_request' || notification.kind === 'friend_accepted') {
    page.value = 'friendlist';
    await nextTick();
    if (notification.kind === 'friend_request') friendsPage.value?.openRequests();
    else friendsPage.value?.openFriends?.();
    return;
  }
  page.value = 'club';
  await nextTick();
  const section = notification.kind.startsWith('club_screening_') ? 'calendario' : notification.kind === 'club_member_joined' ? 'utenti'
    : notification.kind === 'club_proposal' ? 'da-vedere'
      : notification.kind === 'club_watched' || notification.kind === 'club_review' ? 'visti' : 'dashboard';
  await club.value?.openActivity?.(notification.clubId ?? 'preview-club', section, notification.screeningId ?? undefined);
}
async function openMovie(input: MovieSummary | number): Promise<void> {
  const movie = typeof input === 'number' ? movies.find(item => Number(item.id) === input) : input;
  if (movie) await detail.value?.show({ ...movie, userRating:previewRatings.get(Number(movie.id)) ?? null, ...(Number(movie.id) === 693134 ? { genres:['Fantascienza','Avventura'],director:'Denis Villeneuve',cast:[{ name:'Timothée Chalamet' },{ name:'Zendaya' }],productionCountries:[{ name:'Stati Uniti' }] } : {}), backdropPath: (movie as SpotlightMovie).backdropPath }, previewStatus(movie));
}
watch(page, async next => {
  document.body.classList.toggle('cineclub-active', next === 'club');
  for (const nav of [sidebar.value, bar.value]) nav?.setActive(next === 'club' ? 'cineclub' : next);
  await nextTick();
  await listPage.value?.load();
  if (next === 'club') await club.value?.open();
  if (next === 'stats') await stats.value?.load();
});
onMounted(async () => {
  randomModal = new DOMParser().parseFromString(rendererHtml, 'text/html').getElementById('random-movie-overlay');
  if (randomModal) {
    document.body.append(randomModal);
    translateRandomPreview();
    listeners.add(translateRandomPreview);
  }
  await club.value?.initialize();
  // Riutilizza il modulo reale in un'anteprima che scrive esclusivamente nelle fixture locali.
  watchedModal = new DOMParser().parseFromString(rendererHtml, 'text/html').getElementById('watched-form-modal');
  if (!watchedModal) return;
  document.body.append(watchedModal);
  translateWatchedPreview();
  listeners.add(translateWatchedPreview);
  for (const button of watchedModal.querySelectorAll<HTMLElement>('.modal-close, #watched-form-cancel, .modal-backdrop')) button.onclick = closePreviewWatched;
  const save = watchedModal.querySelector<HTMLButtonElement>('#watched-form-save');
  if (save) save.onclick = () => {
    const selection = previewWatched.getWatchedCineClubSelection();
    if (!selection.valid) return;
    const rating = Number(watchedModal?.querySelector<HTMLInputElement>('#movie-rating')?.value);
    if (previewWatchedMovie) setPreviewStatus(previewWatchedMovie, 'watched', rating);
    notice.value = `Anteprima: film visto${selection.context ? ' con ' + selection.context.clubName : ''}. Nessun dato reale modificato.`;
    closePreviewWatched();
  };
});
onBeforeUnmount(() => { previewRandom.hideRandomOverlay(); randomModal?.remove(); listeners.delete(translateRandomPreview); closePreviewWatched(); watchedModal?.remove(); listeners.delete(translateWatchedPreview); });
</script>

<template>
  <div id="app">
    <header class="header">
      <ShellHeader :on-go-home="() => navigate('home')" :on-open-movie="openMovie" :on-open-person="info" :on-open-notification="openNotification">
        <template #navigation><SidebarNavigation ref="bar" variant="bar" :on-navigate="navigate" :on-open-cine-club="() => navigate('club')" :on-open-more="toggleMenu" /></template>
        <template #profile>
          <details class="user-dropdown">
            <summary class="user-menu-btn"><span class="user-name">Utente</span><i class="fas fa-chevron-down" aria-hidden="true"></i></summary>
            <div class="user-menu-content active" @click="($event.currentTarget as HTMLElement).closest('details')?.removeAttribute('open')">
              <SidebarNavigation ref="sidebar" :on-navigate="navigate" :on-open-cine-club="() => navigate('club')" />
              <button class="user-menu-item" type="button" @click="navigate('profile')"><i class="fas fa-user" aria-hidden="true"></i>Profilo</button>
              <div class="user-menu-divider"></div>
              <LanguageSwitcher />
              <div class="user-menu-divider"></div>
              <button id="bug-report-btn" class="user-menu-item" type="button" @click="info"><i class="fas fa-bug" aria-hidden="true"></i><span>{{ (language === 'en' ? en : it).buttons.reportIssue }}</span></button>
            </div>
          </details>
        </template>
      </ShellHeader>
    </header>
    <main class="main-content">

      <div class="page-content">
        <p class="preview-notice" role="status">{{ notice }}</p>
        <div v-if="page === 'home'" class="page active" id="home-page">
          <HomeSpotlight :movies="watchlistMovies" :localize-movies="localizePreviewMovies" :on-open-movie="openMovie" />
          <div class="home-tabs"><button v-for="tab in homeTabs" :key="tab" class="home-tab" type="button" :class="{ active:activeTab === tab }" @click="activeTab = tab">{{ bridge.t(`home.tabs.${tab}`) }}</button></div>
          <div class="section-header"><h2>{{ bridge.t(`home.sections.${activeTab}.title`) }}</h2></div>
          <div class="movie-grid"><MovieCard v-for="(movie,index) in movies" :key="movie.id" :movie="{ ...movie, userRating: previewRatings.get(Number(movie.id)) ?? null }" :index="index" :current-list-type="previewStatus(movie)" :interactive="true" :show-rating="activeTab !== 'trending'" :show-cine-club-proposal-button="true" @open="openMovie" @action="previewHomeCardAction" /></div>
        </div>
        <div v-else-if="page === 'watchlist' || page === 'watched'" :key="page" class="page active">
          <PersonalMovieListPage ref="listPage" :list-type="page" :on-open-movie="openMovie" :on-action="demoAction" :on-random-movie="(movie, origin, replay) => showPreviewRandom(movie, 'watchlist', undefined, origin, replay)" />
        </div>
        <div v-else-if="page === 'club'" class="page active"></div>
        <div v-else-if="page === 'stats'" class="page active" id="stats-page"><StatisticsPage ref="stats" @open-movie="openMovie" @open-director="info" @open-undated-watched="page = 'watched'" /></div>
        <div v-else-if="page === 'friendlist'" class="page active"><FriendsPage ref="friendsPage" /></div>
        <div v-else class="page active"><h1>{{ page === 'friendlist' ? bridge.t('navigation.friends') : 'Profilo' }}</h1><p class="preview-notice">Questa anteprima mostra il nuovo layout delle raccolte e della scoperta. Apri Film o Da Vedere per esplorarlo.</p></div>
        <div v-show="page === 'club'" class="page active"><CineClubFeature ref="club" @exit="page = 'home'" @open-movie="openMovie" @random-movie="(movie, origin) => showPreviewRandom(movie, 'club', undefined, origin)" /></div>
      </div>
    </main>
  </div>
  <div id="movie-modal" class="modal" aria-hidden="true"><div class="modal-backdrop"></div><div class="modal-content" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div id="movie-detail-vue-root"><MovieDetail ref="detail" :load-videos="async () => []" :load-cine-club-statuses="loadPreviewCineClubStatuses" @movie-action="previewMovieAction" /></div></div></div>
</template>

<style>
.preview-notice { margin: 14px 0 0; color: var(--text-2); font: 13px var(--font-body); }
</style>
