// API Client for GeoLog Java Backend

const BASE = "http://localhost:8080/api/v1";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("geolog_token");
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, { ...options, headers });

  if (res.status === 401) {
    localStorage.removeItem("geolog_token");
    if (typeof window !== "undefined") window.location.href = "/login";
    throw new Error("Unauthorized");
  }

  const json = await res.json();
  if (json.code !== 200) {
    throw new Error(json.message || "API Error");
  }
  return json.data as T;
}

// ---- Auth ----
export async function loginApi(username: string, password: string) {
  const res = await fetch(`${BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const json = await res.json();
  if (json.code !== 200) throw new Error(json.message);
  return json.data as { token: string; user: { username: string; role: string; isDemo: boolean } };
}

export async function quickLoginApi(role: "admin" | "user") {
  const res = await fetch(`${BASE}/auth/quick-login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role }),
  });
  const json = await res.json();
  if (json.code !== 200) throw new Error(json.message);
  return json.data as { token: string; user: { username: string; role: string; isDemo: boolean } };
}

export async function registerApi(data: { username: string; realName: string; email: string; password: string }) {
  const res = await fetch(`${BASE}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const json = await res.json();
  if (json.code !== 200) throw new Error(json.message);
  return json.data;
}

// ---- Documents ----
export async function getDocuments(params?: { category?: string; status?: string; keyword?: string; page?: number }) {
  const qs = new URLSearchParams();
  if (params?.category) qs.set("category", params.category);
  if (params?.status) qs.set("status", params.status);
  if (params?.keyword) qs.set("keyword", params.keyword);
  if (params?.page) qs.set("page", String(params.page));
  return request<{ list: any[]; total: number; page: number }>(`/kb/documents?${qs}`);
}

export async function deleteDocument(id: number) {
  return request(`/kb/documents/${id}`, { method: "DELETE" });
}

export async function reprocessDocument(id: number) {
  return request(`/kb/documents/${id}/reprocess`, { method: "PUT" });
}

export async function getDocumentStatus(docId: string) {
  return request<{ stage: string; chunkCount: number }>(`/kb/documents/${docId}/status`);
}

// ---- Categories ----
export async function getCategories() {
  return request<any[]>(`/kb/categories`);
}

export async function createCategory(data: { name: string; parentId?: number | null; sortOrder?: number }) {
  return request<any>(`/kb/categories`, { method: "POST", body: JSON.stringify(data) });
}

export async function updateCategory(id: number, data: { name: string; parentId?: number | null; sortOrder?: number }) {
  return request<any>(`/kb/categories/${id}`, { method: "PUT", body: JSON.stringify(data) });
}

export async function deleteCategory(id: number) {
  return request(`/kb/categories/${id}`, { method: "DELETE" });
}

// ---- Document Upload ----
export async function uploadDocument(file: File, title?: string, categoryId?: number) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  if (title) formData.append("title", title);
  if (categoryId) formData.append("categoryId", String(categoryId));

  const res = await fetch(`${BASE}/kb/documents/upload`, {
    method: "POST",
    headers: { "Authorization": `Bearer ${token}` },
    body: formData,
  });
  const json = await res.json();
  if (json.code !== 200) throw new Error(json.message || "Upload failed");
  return json.data;
}

// ---- Terms ----
export async function getTerms(params?: { keyword?: string; category?: string; page?: number }) {
  const qs = new URLSearchParams();
  if (params?.keyword) qs.set("keyword", params.keyword);
  if (params?.category && params.category !== "全部") qs.set("category", params.category);
  if (params?.page) qs.set("page", String(params.page));
  return request<{ list: any[]; total: number; page: number }>(`/terms?${qs}`);
}

// ---- QA ----
export function createSSEConnection(
  question: string,
  onEvent: (event: string, data: any) => void,
  onError: (err: string) => void,
  onDone: () => void
) {
  const PYTHON_AI = "http://localhost:8001";
  const controller = new AbortController();
  (async () => {
    try {
      const res = await fetch(`${PYTHON_AI}/ai/v1/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, history: [] }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const reader = res.body?.getReader();
      if (!reader) throw new Error("No response stream");

      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) { onDone(); break; }
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        let eventType = "";
        for (const line of lines) {
          if (line.startsWith("event:")) {
            eventType = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            try { onEvent(eventType, JSON.parse(line.slice(5).trim())); } catch {}
          }
        }
      }
    } catch (err: any) {
      if (err.name === "AbortError") return;
      onError(err.message || "Connection failed");
    }
  })();
  return { abort: () => controller.abort() };
}

// ---- Save QA Record ----
export async function saveQaRecord(data: { question: string; answer: string; intent?: string; confidence?: number; sources?: any[]; subQuestions?: string[]; kgPath?: any; latencyMs?: number }) {
  return request<{ id: number }>("/qa/save", { method: "POST", body: JSON.stringify(data) });
}

export async function submitFeedback(recordId: number, rating: "positive" | "negative") {
  return request(`/qa/feedback`, { method: "PUT", body: JSON.stringify({ recordId, rating }) });
}

// ---- User QA History ----
export async function getUserQaHistory(params?: {
  page?: number;
  keyword?: string;
  intentType?: string;
  dateFrom?: string;
  dateTo?: string;
}) {
  const qs = new URLSearchParams();
  if (params?.page != null) qs.set("page", String(params.page - 1)); // backend is 0-based
  if (params?.keyword) qs.set("keyword", params.keyword);
  if (params?.intentType) qs.set("intentType", params.intentType);
  if (params?.dateFrom) qs.set("dateFrom", params.dateFrom);
  if (params?.dateTo) qs.set("dateTo", params.dateTo);
  return request<{ list: any[]; total: number; page: number }>(`/qa/history?${qs}`);
}

export async function deleteUserQaRecord(id: number) {
  return request(`/qa/history/${id}`, { method: "DELETE" });
}

export async function batchDeleteUserQaRecords(ids: number[]) {
  return request<{ deleted: number }>(`/qa/history/batch`, { method: "DELETE", body: JSON.stringify({ ids }) });
}

// ---- Admin ----
export async function getUsers() {
  return request<any[]>(`/admin/users`);
}

export async function toggleUserStatus(id: number, status: string) {
  return request(`/admin/users/${id}/status`, {
    method: "PUT",
    body: JSON.stringify({ status }),
  });
}

export async function getConfig() {
  return request<Record<string, string>>(`/admin/config`);
}

export async function updateConfig(key: string, value: string) {
  return request(`/admin/config`, {
    method: "PUT",
    body: JSON.stringify({ key, value }),
  });
}

// ---- Admin QA Records ----
export async function getAdminQaRecords(params?: {
  page?: number;
  keyword?: string;
  username?: string;
  intentType?: string;
  dateFrom?: string;
  dateTo?: string;
}) {
  const qs = new URLSearchParams();
  if (params?.page != null) qs.set("page", String(params.page));
  if (params?.keyword) qs.set("keyword", params.keyword);
  if (params?.username) qs.set("username", params.username);
  if (params?.intentType) qs.set("intentType", params.intentType);
  if (params?.dateFrom) qs.set("dateFrom", params.dateFrom);
  if (params?.dateTo) qs.set("dateTo", params.dateTo);
  return request<{ list: any[]; total: number; page: number }>(`/admin/qa-records?${qs}`);
}

export async function getAdminQaStats() {
  return request<{
    total: number; todayCount: number; weekCount: number; monthCount: number;
    activeUsers: number; avgConfidence: number;
    intentDistribution: { intentType: string; count: number }[];
    hotQuestions: { question: string; count: number }[];
  }>(`/admin/qa-stats`);
}

export async function deleteAdminQaRecord(id: number) {
  return request(`/admin/qa-records/${id}`, { method: "DELETE" });
}

export async function batchDeleteAdminQaRecords(ids: number[]) {
  return request(`/admin/qa-records/batch`, { method: "DELETE", body: JSON.stringify({ ids }) });
}

// ---- Search Miss ----
export async function recordSearchMiss(term: string) {
  const token = getToken();
  await fetch(`${BASE}/stats/search-miss`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
    body: JSON.stringify({ term }),
  });
}

export async function getSearchMissStats() {
  return request<any[]>(`/stats/search-miss`);
}

// ---- Stats ----
export async function getStatsOverview() {
  return request<any>(`/stats/overview`);
}

export async function getStatsDaily(days: number = 30) {
  return request<any[]>(`/stats/daily?days=${days}`);
}

export async function getIntentDistribution() {
  return request<any[]>(`/stats/intent-distribution`);
}

export async function getHotTerms() {
  return request<any[]>(`/stats/hot-terms`);
}

export async function getTermFrequency(limit = 20) {
  return request<{ term: string; count: number }[]>(`/stats/term-frequency?limit=${limit}`);
}
