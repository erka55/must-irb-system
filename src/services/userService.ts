import api from './proposalService';
import { User } from '../types/auth';

export type UserRole = 'RESEARCHER' | 'SECRETARY' | 'REVIEWER' | 'CHAIR' | 'ADMIN';

export interface ManagedUser extends User {
  role_display?: string;
  phone_number?: string | null;
  department?: string | null;
  is_active?: boolean;
  date_joined?: string;
}

export interface CreateUserPayload {
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  phone_number?: string;
  department?: string;
  password: string;
}

export interface UpdateUserPayload {
  username?: string;
  email?: string;
  first_name?: string;
  last_name?: string;
  role?: UserRole;
  phone_number?: string;
  department?: string;
  is_active?: boolean;
}

export const getReviewers = async (): Promise<User[]> => {
  const response = await api.get('/proposals/reviewers/');
  return response.data;
};

export const getUsers = async (): Promise<User[]> => {
  const response = await api.get('/users/');
  return response.data;
};

// --- АДМИН ХЭРЭГЛЭГЧИЙН УДИРДЛАГА ---

export const getAdminUsers = async (params?: {
  role?: string;
  include_inactive?: boolean;
}): Promise<ManagedUser[]> => {
  const response = await api.get('/users/', {
    params: {
      include_inactive: params?.include_inactive ?? true,
      ...(params?.role ? { role: params.role } : {}),
    },
  });
  return response.data;
};

export const createUser = async (data: CreateUserPayload): Promise<ManagedUser> => {
  const response = await api.post('/users/', data);
  return response.data;
};

export const updateUser = async (
  id: number,
  data: UpdateUserPayload
): Promise<ManagedUser> => {
  const response = await api.patch(`/users/${id}/`, data);
  return response.data;
};

export const deactivateUser = async (id: number): Promise<void> => {
  await api.delete(`/users/${id}/`);
};

export const deleteUserPermanently = async (id: number): Promise<void> => {
  await api.delete(`/users/${id}/`, {
    params: { permanent: true },
  });
};

export const resetUserPassword = async (
  id: number,
  new_password: string
): Promise<{ detail: string }> => {
  const response = await api.post(`/users/${id}/reset-password/`, { new_password });
  return response.data;
};