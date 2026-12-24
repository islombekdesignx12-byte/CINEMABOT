export type Role = 'super' | 'limited' | null
export type Lang = 'uz' | 'ru' | 'en'

export interface Me {
  user_id: number
  first_name: string
  last_name: string | null
  full_name: string
  username: string | null
  photo_url: string | null
  language: Lang
  is_admin: boolean
  role: Role
  member_since: number | null
  stats: { favorites: number; requests: number }
  subscription: { ok: boolean; missing: unknown[] }
}

export interface Page<T> {
  items: T[]
  total: number
  page: number
  page_size: number
  has_more: boolean
}

export interface SeriesPoint {
  day: string
  value: number
}

export interface DashboardData {
  users_total: number
  users_today: number
  users_blocked: number
  movies_total: number
  movies_today: number
  likes_total: number
  requests_total: number
  requests_new: number
  active_today: number
  trending_count: number
  trending: { code: string; title: string; year: number | null; rating: number | null; likes_count: number }[]
  top_liked: { code: string; title: string; likes_count: number }[]
  genres: { key: string; count: number }[]
  series: { new_users: SeriesPoint[]; likes: SeriesPoint[]; movies: SeriesPoint[]; active_users: SeriesPoint[] }
}

export interface AdminUser {
  user_id: number
  username: string | null
  full_name: string | null
  language: string | null
  is_blocked: boolean
  created_at: number
}

export type UserStatus = 'all' | 'active' | 'blocked'
export type RequestStatus = 'new' | 'in_progress' | 'done' | 'rejected'
export const REQUEST_STATUSES: RequestStatus[] = ['new', 'in_progress', 'done', 'rejected']

export interface AdminRequest {
  id: number
  user_id: number
  movie_name: string
  created_at: number
  status: RequestStatus
  updated_at: number | null
  handled_by: number | null
  username: string | null
  full_name: string | null
}

export interface RequestsPage extends Page<AdminRequest> {
  counts: Record<RequestStatus, number>
}

export interface ChannelInfo {
  id: number
  chat_id: string
  title: string | null
  is_mandatory: boolean
  created_at: number | null
  url: string | null
  status: 'ok' | 'bot_not_admin' | 'error'
  members: number | null
  bot_is_admin: boolean | null
  username: string | null
  error: string | null
}

export interface TrendsData {
  items: { code: string; title: string; year: number | null; rating: number | null; genre: string | null; created_at: number; likes_count: number }[]
  pending_requests: {
    id: number
    movie_code: string
    requested_by: number
    action: 'add' | 'remove' | string
    created_at: number
    title: string | null
    full_name: string | null
    username: string | null
  }[]
  stats: { trending: number; total_movies: number; pending_add: number; pending_remove: number; likes_in_trending: number }
}

export interface SettingsData {
  server: {
    version: string
    python: string
    uptime_seconds: number
    load_avg: number[] | null
    disk: { total: number; used: number; free: number }
    timezone: string
  }
  database: {
    journal_mode: string
    size_bytes: number
    schema_version: string | null
    tables: Record<string, number | null>
    path_name: string
  }
  languages: Record<string, number>
  backups: { count: number; latest: { name: string; at: number } | null }
  security: {
    https: boolean
    initdata_max_age: number
    stream_token_ttl: number
    rate_limit_ip_per_min: number
    rate_limit_user_per_min: number
    cors_origins: string[]
    enforce_subscription: boolean
    admin_checked_on_server: boolean
    bot_token_exposed_to_frontend: boolean
    docs_enabled: boolean
    bot_reachable: boolean
  }
  bot: { username: string | null; name: string | null } | null
}

export type BroadcastStatus = 'draft' | 'running' | 'done' | 'cancelled' | 'failed' | 'interrupted'

export interface Broadcast {
  id: number
  status: BroadcastStatus
  text: string
  parse_html: boolean
  buttons: { text: string; url: string }[]
  has_photo: boolean
  total: number
  sent: number
  failed: number
  blocked: number
  processed: number
  progress: number
  created_at: number | null
  started_at: number | null
  finished_at: number | null
}

export interface GenreItem {
  key: string
  labels: Record<Lang, string>
  count: number
}
