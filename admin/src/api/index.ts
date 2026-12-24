import { get, post, request } from './client'
import type {
  AdminUser, Broadcast, ChannelInfo, DashboardData, GenreItem, Me, Page, RequestStatus, AdminRequest,
  RequestsPage, SettingsData, TrendsData, UserStatus,
} from './types'

export * from './types'
export { ApiError, onAuthError } from './client'

export const api = {
  me: (signal?: AbortSignal) => get<Me>('/me', undefined, signal),
  genres: (signal?: AbortSignal) => get<{ items: GenreItem[] }>('/genres', undefined, signal),

  dashboard: (signal?: AbortSignal) => get<DashboardData>('/admin/dashboard', undefined, signal),

  users: (q: { q?: string; status: UserStatus; page: number; page_size: number }, signal?: AbortSignal) =>
    get<Page<AdminUser>>('/admin/users', q, signal),
  blockUser: (id: number) => post<{ user_id: number; is_blocked: boolean }>(`/admin/users/${id}/block`),
  unblockUser: (id: number) => post<{ user_id: number; is_blocked: boolean }>(`/admin/users/${id}/unblock`),

  requests: (q: { status?: RequestStatus; page: number; page_size: number }, signal?: AbortSignal) =>
    get<RequestsPage>('/admin/requests', q, signal),
  request: (id: number, signal?: AbortSignal) => get<AdminRequest>(`/admin/requests/${id}`, undefined, signal),
  setRequestStatus: (id: number, status: RequestStatus) => post<AdminRequest>(`/admin/requests/${id}/status`, { status }),

  channels: (signal?: AbortSignal) => get<{ items: ChannelInfo[] }>('/admin/channels', undefined, signal),
  trends: (signal?: AbortSignal) => get<TrendsData>('/admin/trends', undefined, signal),
  settings: (signal?: AbortSignal) => get<SettingsData>('/admin/settings', undefined, signal),

  broadcasts: (signal?: AbortSignal) => get<{ items: Broadcast[] }>('/admin/broadcast', undefined, signal),
  broadcast: (id: number, signal?: AbortSignal) => get<Broadcast>(`/admin/broadcast/${id}`, undefined, signal),
  createBroadcast: (form: FormData) => request<Broadcast>('POST', '/admin/broadcast', { form }),
  testBroadcast: (id: number) => post<{ sent_to: number }>(`/admin/broadcast/${id}/test`),
  confirmBroadcast: (id: number) => post<Broadcast>(`/admin/broadcast/${id}/confirm`),
  cancelBroadcast: (id: number) => post<Broadcast>(`/admin/broadcast/${id}/cancel`),
}
