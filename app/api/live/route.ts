import { storage } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Ends a little before Vercel would cut it; the browser connects again by itself. */
const OPEN_MS = 280_000;
const PING_MS = 20_000;

/**
 * Real time: a stream (server-sent events) of the names of what changed, such as "project:3" or "screen".
 * It never carries the data itself; each screen loads what it may see through its own route.
 */
export async function GET(req: Request) {
  const text = new TextEncoder();
  let stop = () => {};
  const stream = new ReadableStream<Uint8Array>({
    async start(c) {
      let open = true;
      let leave = () => {};
      const send = (s: string) => {
        if (open) c.enqueue(text.encode(s));
      };
      stop = () => {
        if (!open) return;
        open = false;
        clearInterval(ping);
        clearTimeout(end);
        leave();
        try {
          c.close();
        } catch {} // the browser already left
      };
      const ping = setInterval(() => send(": ping\n\n"), PING_MS);
      const end = setTimeout(stop, OPEN_MS);
      req.signal.addEventListener("abort", stop);
      try {
        const off = await storage.subscribe((topic) => send(`data: ${topic}\n\n`));
        if (!open) return off();
        leave = off;
        // Only now nothing can be missed: the screen loads once more when it gets this.
        send("retry: 1000\nevent: ready\ndata: 1\n\n");
      } catch (e) {
        console.error("[live] could not listen for changes:", e instanceof Error ? e.message : e);
        stop();
      }
    },
    cancel: () => stop(),
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store, no-transform", "x-accel-buffering": "no" },
  });
}
