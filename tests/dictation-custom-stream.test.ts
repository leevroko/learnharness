import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { customDictationStreamUrl, startDictationSession } from "../components/dictation-engines.ts";
import type { ConfirmedDictationRunConfig } from "../components/dictation-preference.ts";

class Socket extends EventTarget {
	static CONNECTING = 0;
	static OPEN = 1;
	static all: Socket[] = [];
	readyState = Socket.CONNECTING;
	sent: unknown[] = [];
	constructor(readonly url: string) {
		super();
		Socket.all.push(this);
	}
	send(data: unknown) { this.sent.push(data); }
	close() { this.readyState = 3; }
	open() { this.readyState = Socket.OPEN; this.dispatchEvent(new Event("open")); }
	message(value: unknown) {
		this.dispatchEvent(Object.assign(new Event("message"), { data: JSON.stringify(value) }));
	}
	fail() { this.dispatchEvent(new Event("error")); }
	end(code = 1000) {
		this.readyState = 3;
		this.dispatchEvent(Object.assign(new Event("close"), { code }));
	}
}

const config: ConfirmedDictationRunConfig = {
	engine: "custom",
	language: "pl",
	customBaseUrl: "http://localhost:8000/v1",
	customModel: "speech",
	groqModel: "whisper-large-v3-turbo",
};

const globals = globalThis as Record<string, unknown>;
const originalWebSocket = globals.WebSocket;
const originalFetch = globals.fetch;
let restore: (() => void) | undefined;

afterEach(() => {
	restore?.();
	restore = undefined;
	Socket.all = [];
});

function install(options: { fetch?: typeof fetch } = {}) {
	const previous = [
		["WebSocket", originalWebSocket],
		["fetch", originalFetch],
	] as const;
	globals.WebSocket = Socket;
	if (options.fetch) globals.fetch = options.fetch;
	restore = () => {
		for (const [key, value] of previous) {
			if (value === undefined) delete globals[key];
			else globals[key] = value;
		}
	};
}

function sessionEvents() {
	const events = { ready: 0, limit: 0 };
	return {
		events,
		sessionEvents: {
			ready: () => { events.ready++; },
			limit: () => { events.limit++; },
		},
	};
}

test("custom stream URL derives ws endpoint from customBaseUrl", () => {
	assert.equal(customDictationStreamUrl("http://127.0.0.1:18337/v1/", config), "ws://127.0.0.1:18337/v1/audio/transcriptions/stream?language=pl&model=speech");
	assert.equal(customDictationStreamUrl("https://example.test/v1", config), "wss://example.test/v1/audio/transcriptions/stream?language=pl&model=speech");
	assert.equal(customDictationStreamUrl("not a url", config), null);
});

test("custom engine streams PCM over WebSocket and resolves final text after Stop", async () => {
	install();
	const { events, sessionEvents: callbacks } = sessionEvents();
	const session = await startDictationSession(config, callbacks, new AbortController().signal);
	session.connect();
	assert.equal(Socket.all.length, 1);
	const ws = Socket.all[0]!;
	assert.equal(ws.url, "ws://localhost:8000/v1/audio/transcriptions/stream?language=pl&model=speech");
	session.push(new Int16Array([1, 2]));
	assert.equal(events.ready, 0);
	assert.equal(ws.sent.length, 0, "frames are queued until the stream opens");
	ws.open();
	assert.equal(events.ready, 1);
	assert.equal(ws.sent.length, 1);
	assert.deepEqual([...new Int16Array((ws.sent[0] as Int16Array).buffer)], [1, 2]);
	session.push(new Int16Array([3]));
	assert.equal(ws.sent.length, 2);
	session.finish();
	assert.equal(ws.sent.at(-1), JSON.stringify({ type: "end" }));
	ws.message({ type: "text", text: "partial ignored" });
	ws.message({ type: "done", text: "Финальный текст" });
	assert.equal(await session.result, "Финальный текст");
});

test("custom engine falls back to batch when streaming fails", async () => {
	const uploads: { url: string; body: Uint8Array }[] = [];
	install({
		fetch: async (input: string | URL | Request, init?: RequestInit) => {
			const url = String(input);
			assert.equal(url, "/api/stt/transcribe/custom");
			uploads.push({ url, body: new Uint8Array(init?.body as ArrayBuffer) });
			return Response.json({ text: "резервный текст" });
		},
	});
	const { sessionEvents: callbacks } = sessionEvents();
	const session = await startDictationSession(config, callbacks, new AbortController().signal);
	session.connect();
	const ws = Socket.all[0]!;
	session.push(new Int16Array([4, 5]));
	ws.fail();
	session.finish();
	assert.equal(await session.result, "резервный текст");
	assert.equal(uploads.length, 1);
	assert.deepEqual([...new Int16Array(uploads[0]!.body.buffer)], [4, 5]);
});

test("custom engine falls back when the stream closes before done", async () => {
	const uploads: Uint8Array[] = [];
	install({
		fetch: async (_input: string | URL | Request, init?: RequestInit) => {
			uploads.push(new Uint8Array(init?.body as ArrayBuffer));
			return Response.json({ text: "после обрыва" });
		},
	});
	const { events, sessionEvents: callbacks } = sessionEvents();
	const session = await startDictationSession(config, callbacks, new AbortController().signal);
	session.connect();
	const ws = Socket.all[0]!;
	ws.open();
	session.push(new Int16Array([7]));
	ws.end(1006);
	assert.equal(events.ready, 1);
	session.finish();
	assert.equal(await session.result, "после обрыва");
	assert.equal(uploads.length, 1);
	assert.deepEqual([...new Int16Array(uploads[0]!.buffer)], [7]);
});
