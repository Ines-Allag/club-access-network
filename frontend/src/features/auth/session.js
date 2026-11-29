"use client";

import { useSyncExternalStore } from "react";
import { apiFetch, clearTokens, getAccessToken, invalidateCache } from "@/lib/http";

const CLE_ACCESS = "stronger-access-token";
const LOADING = { status: "loading", user: null };

let snapshot = LOADING;
let requestId = 0;
const listeners = new Set();

function emit(next) {
  const same =
    next.status === snapshot.status &&
    JSON.stringify(next.user) === JSON.stringify(snapshot.user);
  if (same) return;
  snapshot = next;
  listeners.forEach((listener) => listener());
}

async function chargerUtilisateur() {
  if (!getAccessToken()) return null;
  const res = await apiFetch("/api/profil/", { method: "GET" }, { auth: true });
  return res.ok ? res.data : null;
}

export async function refresh() {
  const id = ++requestId;
  const user = await chargerUtilisateur();
  if (id !== requestId) return;
  emit(user ? { status: "in", user } : { status: "out", user: null });
}

export function deconnecter() {
  clearTokens();
  invalidateCache();
  emit({ status: "out", user: null });
}

function onStorage(event) {
  if (event.key === null || event.key === CLE_ACCESS) {
    invalidateCache();
    refresh();
  }
}

function onAuthExpired() {
  invalidateCache();
  emit({ status: "out", user: null });
}

function subscribe(listener) {
  listeners.add(listener);
  if (listeners.size === 1) {
    window.addEventListener("storage", onStorage);
    window.addEventListener("stronger-auth-expired", onAuthExpired);
    refresh();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("stronger-auth-expired", onAuthExpired);
    }
  };
}

const getSnapshot = () => snapshot;
const getServerSnapshot = () => LOADING;

export function useSession() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return { ...state, refresh };
}