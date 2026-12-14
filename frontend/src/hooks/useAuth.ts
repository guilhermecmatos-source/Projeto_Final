"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { User } from "@/types";
import { ensureCurrentProfileInList } from "@/lib/profiles";
import { getStoredAuth, setStoredAuth } from "@/lib/auth-storage";

function isStoredUser(value: object): value is User {
  const roles: User["role"][] = [
    "administrador",
    "gestor",
    "solicitante",
    "motorista",
    "admin",
    "attendant",
    "client",
  ];

  if (
    !("id" in value) ||
    !("name" in value) ||
    !("email" in value) ||
    !("role" in value)
  ) {
    return false;
  }

  const record = value as Record<string, unknown>;
  const statusValid =
    record.status === undefined || record.status === "ativo" || record.status === "inativo";

  return (
    typeof record.id === "string" &&
    typeof record.name === "string" &&
    typeof record.email === "string" &&
    roles.some((role) => role === record.role) &&
    statusValid
  );
}

export function useAuth(redirectToLogin = true) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const { token, user: storedUser } = getStoredAuth();

    if (!token && redirectToLogin) {
      router.push("/login");
      return;
    }

    if (storedUser && isStoredUser(storedUser)) {
      const normalized: User = {
        ...storedUser,
        status: storedUser.status ?? "ativo",
      };
      setUser(normalized);
      ensureCurrentProfileInList(normalized);
    }
    setReady(true);
  }, [router, redirectToLogin]);

  const updateUser = useCallback((u: User) => {
    setUser(u);
    setStoredAuth(getStoredAuth().token, u);
  }, []);

  return { user, ready, setUser: updateUser };
}
