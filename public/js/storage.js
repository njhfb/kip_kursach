const StorageKeys = {
  USER_ID: 'gift_currentUserId',
  SESSION: 'gift_session',
};

function getCurrentUserId() {
  const v = localStorage.getItem(StorageKeys.USER_ID);
  return v ? Number(v) : null;
}

function setCurrentUserId(id) {
  if (id == null) {
    localStorage.removeItem(StorageKeys.USER_ID);
  } else {
    localStorage.setItem(StorageKeys.USER_ID, String(id));
  }
}

function getSession() {
  try {
    const raw = localStorage.getItem(StorageKeys.SESSION);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setSession(user) {
  if (!user?.id) return;
  setCurrentUserId(user.id);
  localStorage.setItem(StorageKeys.SESSION, JSON.stringify(user));
}

function clearSession() {
  setCurrentUserId(null);
  localStorage.removeItem(StorageKeys.SESSION);
}
