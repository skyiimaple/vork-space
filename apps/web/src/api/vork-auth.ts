import axios from 'axios';

export interface IVorkUser {
  id: number;
  username: string;
  displayName: string;
  role: string;
  email: string | null;
}

export interface ILoginResult {
  token: string;
  expiresAt: string;
  user: IVorkUser;
}

interface IEnvelope<T> {
  data?: T;
}

const authHttp = axios.create({
  baseURL: '/api/v1',
  timeout: 12_000,
});

function unwrap<T>(payload: IEnvelope<T> | T): T {
  if (payload && typeof payload === 'object' && 'data' in payload && payload.data !== undefined) {
    return payload.data;
  }
  return payload as T;
}

export async function loginVork(username: string, password: string): Promise<ILoginResult> {
  const res = await authHttp.post<IEnvelope<ILoginResult>>('/auth/login', {
    username,
    password,
  });
  return unwrap(res.data);
}

export async function fetchCurrentUser(token: string): Promise<IVorkUser> {
  const res = await authHttp.get<IEnvelope<IVorkUser>>('/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return unwrap(res.data);
}
