import { Buffer } from 'buffer';
globalThis.Buffer = globalThis.Buffer || Buffer;
globalThis.global = globalThis.global || globalThis;
globalThis.process = globalThis.process || { env: {}, versions: {}, browser: true, nextTick: (f, ...a) => setTimeout(() => f(...a), 0) };
