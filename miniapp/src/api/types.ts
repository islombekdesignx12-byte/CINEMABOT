export type Lang = 'uz' | 'ru' | 'en';
export const LANGS: Lang[] = ['uz', 'ru', 'en'];

export interface Movie {
  code: number;
  title: string;
  genre: string | null;
  country: string | null;
  year: number | null;
  rating: number | null;
  description: string | null;
  created_at: number | null;
  is_trending: boolean;
  likes_count: number;
  is_favorite: boolean;
  poster_url: string | null;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  has_more: boolean;
}

export interface Channel {
  chat_id: number | string;
  title: string;
  url: string | null;
}

export interface SubscriptionState {
  ok: boolean;
  missing: Channel[];
}

export interface Me {
  user_id: number;
  first_name: string | null;
  last_name: string | null;
  full_name: string | null;
  username: string | null;
  photo_url: string | null;
  language: Lang;
  is_admin: boolean;
  role: 'super' | 'limited' | null;
  member_since: number | null;
  stats: { favorites: number; requests: number };
  subscription: SubscriptionState;
}

export interface Labels {
  uz?: string;
  ru?: string;
  en?: string;
}

export interface GenreItem {
  key: string;
  labels: Labels;
  count: number;
}

export interface CountryItem {
  key: string;
  labels: Labels;
  count: number;
}

export interface HomeData {
  featured: Movie[];
  trending: Movie[];
  latest: Movie[];
  popular: Movie[];
  genres: GenreItem[];
}

export type SortKey = 'new' | 'rating' | 'year' | 'popular' | 'title';

export interface MovieQuery {
  page?: number;
  page_size?: number;
  genre?: string;
  country?: string;
  year?: number;
  sort?: SortKey;
  trending?: boolean;
}

export type StreamInfo =
  | { streamable: true; url: string; expires_in: number; size?: number; mime?: string }
  | { streamable: false; reason: 'too_big' | 'unavailable' };

export interface FavResult {
  is_favorite: boolean;
  likes_count: number;
}
