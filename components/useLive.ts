"use client";

import { useEffect, useRef } from "react";
import { ALL_TOPIC } from "@/lib/storage/topics";

/** In case the live connection is down, and for what sends no message (a server that stopped in the middle of a job). */
const SAFETY_MS = 20_000;

/** Calls `load` now, and again at once whenever something this screen shows has changed anywhere. */
export function useLive(load: () => Promise<unknown> | void, shows: (topic: string) => boolean) {
  const latest = useRef({ load, shows });
  useEffect(() => {
    latest.current = { load, shows };
  });

  useEffect(() => {
    let gone = false;
    let running = false;
    let again = false;
    /** One load at a time; changes that arrive meanwhile are fetched together by one more. */
    const refresh = async () => {
      if (gone) return;
      if (running) {
        again = true;
        return;
      }
      running = true;
      try {
        await latest.current.load();
      } catch {
        // the next change or the safety timer tries again
      }
      running = false;
      if (again) {
        again = false;
        refresh();
      }
    };

    let source: EventSource | null = null;
    const connect = () => {
      source?.close();
      source = new EventSource("/api/live");
      source.addEventListener("ready", refresh); // also after a reconnect: something may have changed meanwhile
      source.onmessage = (e) => {
        if (e.data === ALL_TOPIC || latest.current.shows(e.data)) refresh();
      };
    };
    // A phone that wakes up may hold a dead connection.
    const wake = () => {
      if (document.visibilityState !== "visible") return;
      connect();
      refresh();
    };

    refresh();
    connect();
    const timer = setInterval(() => {
      if (source?.readyState === EventSource.CLOSED) connect(); // the browser gives up after an error answer
      refresh();
    }, SAFETY_MS);
    document.addEventListener("visibilitychange", wake);
    return () => {
      gone = true;
      source?.close();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);
}
