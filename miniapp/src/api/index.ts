import { api, qs } from './client';
import type {
  CountryItem, FavResult, GenreItem, HomeData, Lang, Me, Movie, MovieQuery, Page, StreamInfo, SubscriptionState,
} from './types';

export * from './types';
export { ApiError, onGate, onFatal, isAbort } from './client';

export const getMe = (signal?: AbortSignal) => api<Me>('/me', { signal });
export const setLanguage = (language: Lang) => api<unknown>('/me/language', { method: 'POST', body: { language } });
export const checkSubscription = () => api<SubscriptionState>('/subscription/check', { method: 'POST' });
export const getHome = (signal?: AbortSignal) => api<HomeData>('/home', { signal });
export const getMovies = (q: MovieQuery, signal?: AbortSignal) =>
  api<Page<Movie>>(`/movies${qs({ ...q })}`, { signal });
export const searchMovies = (query: string, page: number, signal?: AbortSignal) =>
  api<Page<Movie>>(`/search${qs({ q: query, page, page_size: 20 })}`, { signal });
export const getMovie = (code: number, signal?: AbortSignal) => api<Movie>(`/movies/${code}`, { signal });
export const getGenres = () => api<{ items: GenreItem[] }>('/genres');
export const getCountries = () => api<{ items: CountryItem[]; years?: number[] }>('/countries');
export const getFavorites = (page: number, signal?: AbortSignal) =>
  api<Page<Movie>>(`/favorites${qs({ page, page_size: 24 })}`, { signal });
export const addFavorite = (code: number) => api<FavResult>(`/favorites/${code}`, { method: 'POST' });
export const removeFavorite = (code: number) => api<FavResult>(`/favorites/${code}`, { method: 'DELETE' });
export const getStreamInfo = (code: number, signal?: AbortSignal) =>
  api<StreamInfo>(`/movies/${code}/stream-info`, { signal });
export const sendToTelegram = (code: number) => api<unknown>(`/movies/${code}/telegram`, { method: 'POST' });
