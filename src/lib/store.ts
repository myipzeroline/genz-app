"use client";

import { useSyncExternalStore } from "react";
import type { MemberState } from "@/server/member";
import { rememberMember } from "./member-hint";

/*
 * The signed-in member, as the server says (GET /api/me), shared by every screen. Server actions
 * return the member's fresh state, which replaces this one; `refreshMember()` asks again.
 */

export type Member = MemberState;

/**
 * Why this device is no longer signed in, until the member has been told: the account signed in on
 * another device ("replaced"), staff signed it out ("revoked", "idle"), or the server just no longer
 * knows it ("gone").
 */
export type SessionEnd = "replaced" | "revoked" | "idle" | "gone";

export type AppState = {
  member: Member | null;
  /** false until the first answer from the server */
  loaded: boolean;
  ended: SessionEnd | null;
};

const SERVER_STATE: AppState = { member: null, loaded: false, ended: null };

let state: AppState = SERVER_STATE;
let started = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function set(next: AppState) {
  state = next;
  if (next.loaded) rememberMember(next.member !== null);
  emit();
}

let inFlight: Promise<void> | null = null;

/** Ask the server who is signed in (and their balances) again. */
export function refreshMember(): Promise<void> {
  inFlight ??= fetch("/api/me", { cache: "no-store", credentials: "same-origin" })
    .then((res) => (res.ok ? (res.json() as Promise<{ member: Member | null; ended?: SessionEnd | null }>) : Promise.reject(new Error(String(res.status)))))
    .then((body) => set({ member: body.member, loaded: true, ended: body.member ? null : (body.ended ?? state.ended) }))
    .catch(() => set({ ...state, loaded: true }))
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    void refreshMember();
  }
  // Balances move while the member plays in the app: read them again when they come back.
  const onVisible = () => {
    if (document.visibilityState === "visible" && state.member) void refreshMember();
  };
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    listeners.delete(listener);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

const getSnapshot = () => state;
const getServerSnapshot = () => SERVER_STATE;

export function useAppState() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** Put the member state an action returned in place (null after signing out). */
export function setMember(member: Member | null | undefined) {
  if (member === undefined) return;
  set({ member, loaded: true, ended: null });
}

/** An action was refused because this device is no longer signed in: ask the server why, then tell the member. */
export async function sessionEnded() {
  await refreshMember();
  if (!state.member) set({ ...state, ended: state.ended ?? "gone" });
}

/** The member has been told why they were signed out. */
export function sessionEndTold() {
  if (state.ended) set({ ...state, ended: null });
}

/** Everything the member holds, in satang: the main balance, which the games play with directly (AMB seamless). */
export const totalBalance = (m: Member) => m.siteBalance;
