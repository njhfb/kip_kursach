async function apiFetch(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  const userId = getCurrentUserId();
  const skipUserHeader =
    path === '/api/auth/login' ||
    path === '/api/auth/register' ||
    path === '/api/auth/guest';
  if (userId && !skipUserHeader) {
    headers['X-User-Id'] = String(userId);
  }

  const res = await fetch(path, { ...options, headers });
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const msg = data?.error || res.statusText || 'Ошибка запроса';
    throw new Error(msg);
  }
  return data;
}

const Api = {
  register: (body) =>
    apiFetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  login: (body) =>
    apiFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  guest: () => apiFetch('/api/auth/guest', { method: 'POST' }),
  me: () => apiFetch('/api/auth/me'),
  getPostcards: () => apiFetch('/api/postcards'),
  getMyPostcards: () => apiFetch('/api/postcards?mine=1'),
  getPostcard: (id) => apiFetch(`/api/postcards/${id}`),
  createPostcard: (body) =>
    apiFetch('/api/postcards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  updatePostcard: (id, body) =>
    apiFetch(`/api/postcards/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  deletePostcard: (id) => apiFetch(`/api/postcards/${id}`, { method: 'DELETE' }),
  getImages: () => apiFetch('/api/images'),
  uploadImage: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return apiFetch('/api/images', { method: 'POST', body: fd });
  },
};
