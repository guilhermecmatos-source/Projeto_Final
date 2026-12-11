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
    !("role" in value) ||
    !("status" in value)
  ) {
    return false;
  }

  return (
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.email === "string" &&
    roles.some((role) => role === value.role) &&
    (value.status === "ativo" || value.status === "inativo")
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
      setUser(storedUser);
      ensureCurrentProfileInList(storedUser);
    }
    setReady(true);
  }, [router, redirectToLogin]);

  const updateUser = useCallback((u: User) => {
    setUser(u);
    setStoredAuth(getStoredAuth().token, u);
  }, []);

  return { user, ready, setUser: updateUser };
}
