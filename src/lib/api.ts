export interface User { id: string; email: string; name: string }

export interface Pet {
  id: string;
  name: string;
  species: string;
  breed?: string | null;
  birth_date?: string | null;
  weight?: number | null;
  notes?: string | null;
  sex?: 'f' | 'm' | null;
  neutered?: number | null;
  microchip?: string | null;
  allergies?: string | null;
  conditions?: string | null;
  vet_name?: string | null;
  vet_phone?: string | null;
  tag_color?: string | null;
  coat?: string | null;
  personality?: string | null;
  room_slot?: number;
}

export interface CareEvent {
  id: string;
  pet_id: string;
  type: string;
  title: string;
  description?: string | null;
  event_date: string;
  recurring_days?: number | null;
  next_due_date?: string | null;
  completed: number;
  completed_at?: string | null;
  pet_name?: string;
}

export interface Medication {
  id: string;
  pet_id: string;
  name: string;
  dosage?: string | null;
  frequency_hours?: number | null;
  start_date?: string | null;
  end_date?: string | null;
  notes?: string | null;
  active: number;
  last_given?: string | null;
}

export interface Weight { id: string; kg: number; measured_on: string; note?: string | null }

export interface Feeding {
  id: string;
  food_type?: string | null;
  brand?: string | null;
  amount?: string | null;
  frequency_per_day?: number | null;
  time_of_day?: string | null;
  notes?: string | null;
}

export interface Task { id: string; label: string; kind: string; time_hint?: string | null; position: number }

export interface Overview {
  pet: Pet;
  events: CareEvent[];
  medications: Medication[];
  weights: Weight[];
  feeding: Feeding[];
  routine: { tasks: Task[]; checks: { task_id: string; day: string }[] };
}

export interface Doc {
  id: string;
  title: string;
  category: string;
  doc_date?: string | null;
  notes?: string | null;
  filename: string;
  mime: string;
  size: number;
  created_at: string;
}

export interface ChatMessage { role: 'user' | 'assistant'; content: string }

const SESSION_KEY = 'fenix_session_id';

export const session = {
  get: () => { try { return localStorage.getItem(SESSION_KEY); } catch { return null; } },
  set: (id: string) => { try { localStorage.setItem(SESSION_KEY, id); } catch {} },
  clear: () => { try { localStorage.removeItem(SESSION_KEY); } catch {} },
};

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

async function request<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  const sid = session.get();
  if (sid) headers['x-session-id'] = sid;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError('Sin conexión. Revisa tu internet e inténtalo de nuevo.', 0);
  }
  let json: any = null;
  try { json = await res.json(); } catch {}
  if (!res.ok || json?.error) throw new ApiError(json?.error || 'El servidor no respondió bien', res.status);
  return json.data as T;
}

export const api = {
  captcha: () => request<{ id: string; question: string }>('GET', '/auth/captcha'),
  register: (b: { email: string; password: string; name: string; captchaId: string; captchaAnswer: string }) =>
    request<{ user: User; sessionId: string }>('POST', '/auth/register', b),
  login: (email: string, password: string) => request<{ user: User; sessionId: string }>('POST', '/auth/login', { email, password }),
  me: () => request<{ user: User }>('GET', '/auth/session'),
  logout: () => request('POST', '/auth/logout'),

  pets: () => request<Pet[]>('GET', '/api/pets'),
  createPet: (d: Partial<Pet>) => request<Pet>('POST', '/api/pets', d),
  updatePet: (id: string, d: Partial<Pet>) => request<Pet>('PUT', `/api/pets/${id}`, d),
  deletePet: (id: string) => request('DELETE', `/api/pets/${id}`),
  overview: (id: string, from: string) => request<Overview>('GET', `/api/pets/${id}/overview?from=${from}`),

  addEvent: (petId: string, d: Partial<CareEvent> & { completed?: number }) => request<CareEvent>('POST', `/api/pets/${petId}/events`, d),
  updateEvent: (id: string, d: Partial<CareEvent>) => request<CareEvent>('PUT', `/api/events/${id}`, d),
  completeEvent: (id: string, day: string) => request<CareEvent>('POST', `/api/events/${id}/complete`, { day }),
  deleteEvent: (id: string) => request('DELETE', `/api/events/${id}`),

  addMed: (petId: string, d: Partial<Medication>) => request<Medication>('POST', `/api/pets/${petId}/medications`, d),
  updateMed: (id: string, d: Partial<Medication>) => request<Medication>('PUT', `/api/medications/${id}`, d),
  deleteMed: (id: string) => request('DELETE', `/api/medications/${id}`),
  giveDose: (id: string) => request('POST', `/api/medications/${id}/doses`, { given_at: new Date().toISOString() }),

  addFeeding: (petId: string, d: Partial<Feeding>) => request<Feeding>('POST', `/api/pets/${petId}/feeding`, d),
  deleteFeeding: (id: string) => request('DELETE', `/api/feeding/${id}`),

  addWeight: (petId: string, d: { kg: number; measured_on: string; note?: string }) => request<Weight>('POST', `/api/pets/${petId}/weights`, d),
  deleteWeight: (id: string) => request('DELETE', `/api/weights/${id}`),

  addTask: (petId: string, d: Partial<Task>) => request<Task>('POST', `/api/pets/${petId}/tasks`, d),
  updateTask: (id: string, d: Partial<Task> & { active?: number }) => request<Task>('PUT', `/api/tasks/${id}`, d),
  checkTask: (id: string, day: string, checked: boolean) => request('POST', `/api/tasks/${id}/check`, { day, checked }),

  docs: (petId: string) => request<Doc[]>('GET', `/api/pets/${petId}/documents`),
  uploadDoc: (petId: string, d: Record<string, string | null>) => request<Doc>('POST', `/api/pets/${petId}/documents`, d),
  deleteDoc: (id: string) => request('DELETE', `/api/documents/${id}`),
  docBlob: async (id: string) => {
    const res = await fetch(`/api/documents/${id}/file`, { headers: { 'x-session-id': session.get() || '' } });
    if (!res.ok) throw new ApiError('No se pudo abrir el documento', res.status);
    return res.blob();
  },

  chatHistory: (petId?: string) => request<ChatMessage[]>('GET', `/api/chat-history${petId ? `?pet_id=${petId}` : ''}`),
  clearChat: (petId?: string) => request('DELETE', `/api/chat-history${petId ? `?pet_id=${petId}` : ''}`),
  chat: (messages: ChatMessage[], petId: string | null, petContext: string | null) =>
    request<{ text: string }>('POST', '/api/chat', { messages, pet_id: petId, petContext }),
};
