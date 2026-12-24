/** Stand-in for `cloudflare:sockets` on Node, covering what the FTP driver uses. */
import net from "node:net";
import tls from "node:tls";
import { Duplex } from "node:stream";

interface Options {
  /** "off", "on" or "starttls". */
  secureTransport?: string;
  allowHalfOpen?: boolean;
}

class NodeSocket {
  readonly readable: ReadableStream<Uint8Array>;
  readonly writable: WritableStream<Uint8Array>;
  readonly opened: Promise<unknown>;
  readonly closed: Promise<void>;

  constructor(
    private sock: Duplex,
    /** Event that tells when the connection is up; undefined if it already is. */
    ready?: "connect" | "secureConnect",
  ) {
    this.opened = new Promise((resolve, reject) => {
      if (!ready) return resolve({});
      sock.once(ready, () => resolve({}));
      sock.once("error", reject);
      sock.once("close", () => reject(new Error("connection closed")));
    });
    this.opened.catch(() => {});
    this.closed = new Promise((resolve) => sock.once("close", () => resolve()));
    sock.on("error", () => {}); // reported through the streams and `opened`
    const web = Duplex.toWeb(sock) as unknown as { readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array> };
    this.readable = web.readable;
    this.writable = web.writable;
  }

  startTls(o?: { expectedServerHostname?: string }): NodeSocket {
    // The web streams above hold listeners on the plain socket; hand it over to TLS untouched.
    for (const ev of ["data", "readable", "end", "pause", "resume"]) this.sock.removeAllListeners(ev);
    const servername = o?.expectedServerHostname;
    return new NodeSocket(tls.connect({ socket: this.sock as net.Socket, servername: servername && !net.isIP(servername) ? servername : undefined }), "secureConnect");
  }

  async close() {
    this.sock.destroy();
  }
}

/** The same over a stream that is already connected to `hostname`, e.g. through a proxy. */
export function overStream(stream: Duplex, hostname: string, o: Options = {}) {
  return o.secureTransport === "on"
    ? new NodeSocket(tls.connect({ socket: stream as net.Socket, servername: net.isIP(hostname) ? undefined : hostname }), "secureConnect")
    : new NodeSocket(stream);
}

export function connect(addr: { hostname: string; port: number }, o: Options = {}) {
  const base = { host: addr.hostname, port: addr.port, allowHalfOpen: o.allowHalfOpen };
  return o.secureTransport === "on"
    ? new NodeSocket(tls.connect({ ...base, servername: net.isIP(addr.hostname) ? undefined : addr.hostname }), "secureConnect")
    : new NodeSocket(net.connect(base), "connect");
}
