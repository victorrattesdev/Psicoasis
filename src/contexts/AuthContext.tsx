"use client";

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface User {
  id: string;
  name: string;
  email: string;
  type: 'paciente' | 'profissional';
  role?: 'USER' | 'ADMIN';
  photoUrl?: string;
  // Patient specific fields
  telefone?: string;
  dataNascimento?: string;
  genero?: string;
  endereco?: string;
  cidade?: string;
  estado?: string;
  cep?: string;
  // Professional specific fields
  crp?: string;
  abordagens?: string[];
  especialidades?: string[];
  formacao?: string;
  experiencia?: string;
  bio?: string;
  valorConsulta?: string;
  aceitaOnline?: boolean;
  aceitaPresencial?: boolean;
  horariosDisponibilidade?: string;
}

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string, userType: 'paciente' | 'profissional') => Promise<boolean>;
  loginAdmin: (email: string, password: string) => Promise<boolean>;
  register: (userData: Omit<User, 'id'>, password: string) => Promise<boolean>;
  logout: () => void;
  isLoading: boolean;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Lê o cookie legível "psicoasis_user" (dados não sensíveis, só para a UI). A
// autorização real é o cookie httpOnly do token, validado no servidor.
const readUserCookie = (): User | null => {
  if (typeof document === "undefined") return null;
  const match = document.cookie
    .split("; ")
    .find((c) => c.startsWith("psicoasis_user="));
  if (!match) return null;
  try {
    const value = decodeURIComponent(match.split("=").slice(1).join("="));
    const parsed = JSON.parse(value);
    if (!parsed?.id) return null;
    return parsed as User;
  } catch {
    return null;
  }
};

export function AuthProvider({ children }: { children: ReactNode }) {
  // Começa nulo como no servidor (evita erro de hidratação); o efeito lê o cookie.
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setUser(readUserCookie());
    // Remove o token que versões antigas guardavam ao alcance de scripts.
    localStorage.removeItem('psicoasis_token');
    localStorage.removeItem('psicoasis_user');
    setIsLoading(false);
  }, []);

  const login = async (email: string, password: string, userType: 'paciente' | 'profissional'): Promise<boolean> => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, type: userType })
      });
      if (!res.ok) {
        setIsLoading(false);
        return false;
      }
      const data = await res.json();
      setUser(data.user);
      setIsLoading(false);
      return true;
    } catch (e) {
      setIsLoading(false);
      // Signal error so UI can show the generic error msg (handled by pages)
      return false;
    }
  };

  const loginAdmin = async (email: string, password: string): Promise<boolean> => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      if (!res.ok) {
        setIsLoading(false);
        return false;
      }

      const data = await res.json();
      setUser(data.user);
      setIsLoading(false);
      return true;
    } catch {
      setIsLoading(false);
      return false;
    }
  };

  const register = async (userData: Omit<User, 'id'>, password: string): Promise<boolean> => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: userData.email,
          password,
          name: userData.name,
          type: userData.type,
          profile: {
            telefone: userData.telefone,
            dataNascimento: (userData as any).dataNascimento,
            genero: (userData as any).genero,
            endereco: (userData as any).endereco,
            cidade: (userData as any).cidade,
            estado: (userData as any).estado,
            cep: (userData as any).cep,
            crp: (userData as any).crp,
            abordagens: (userData as any).abordagens,
            especialidades: (userData as any).especialidades,
            formacao: (userData as any).formacao,
            experiencia: (userData as any).experiencia,
            bio: (userData as any).bio,
            valorConsulta: (userData as any).valorConsulta,
            photoUrl: (userData as any).photoUrl,
            aceitaOnline: (userData as any).aceitaOnline,
            aceitaPresencial: (userData as any).aceitaPresencial
          }
        })
      });
      
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({ error: 'Erro desconhecido' }));
        console.error('Registration error:', errorData);
        setIsLoading(false);
        // Return false for email conflicts (409), throw for other errors
        if (res.status === 409) {
          return false;
        }
        throw new Error(errorData.error || 'Erro ao criar conta');
      }
      
      const created = await res.json();
      const normalized: User = {
        id: created.id,
        email: created.email,
        name: created.name,
        type: created.type,
        role: created.role ?? 'USER'
      };
      setUser(normalized);
      setIsLoading(false);
      return true;
    } catch (e: any) {
      console.error('Registration exception:', e);
      setIsLoading(false);
      // Re-throw to allow UI to show error message
      throw e;
    }
  };

  const logout = () => {
    setUser(null);
    // O servidor revoga o token e limpa os cookies.
    fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
  };

  const value = {
    user,
    login,
    loginAdmin,
    register,
    logout,
    isLoading,
    isAuthenticated: !!user
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
