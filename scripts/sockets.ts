/** Stand-in for `cloudflare:sockets` on Node, covering what the FTP driver uses. */
import net from "node:net";
import tls from "node:tls";
import type { Duplex } from "node:stream";

interface Options {
  /** "off", "on" or "starttls". */
  secureTransport?: string;
  allowHalfOpen?: boolean;
}

/**
 * Not `Duplex.toWeb`: its readable side only ends once the writable side has ended as well, but an FTP
 * server tells that a listing is complete by closing its side of the connection.
 */
function webStreams(sock: Duplex, opened: Promise<unknown>) {
  const readable = new ReadableStream<Uint8Array>({
    start(ctrl) {
      let over = false;
      const finish = (how: () => void) => {
        if (!over) how();
        over = true;
      };
      sock.on("data", (chunk: Buffer) => {
        if (over) return;
        ctrl.enqueue(new Uint8Array(chunk));
        if ((ctrl.desiredSize ?? 0) <= 0) sock.pause();
      });
      sock.once("end", () => finish(() => ctrl.close()));
      sock.once("error", (err) => finish(() => ctrl.error(err)));
      sock.once("close", () => finish(() => ctrl.error(new Error("connection closed"))));
    },
    pull: () => void sock.resume(),
    cancel: () => void sock.destroy(),
  });
  const writable = new WritableStream<Uint8Array>({
    write: (chunk) => new Promise<void>((resolve, reject) => void sock.write(chunk, (err) => (err ? reject(err) : resolve()))),
    async close() {
      await opened; // ending it during the TLS handshake would break the handshake (empty files)
      await new Promise<void>((resolve, reject) => {
        sock.once("error", reject);
        sock.end(() => resolve());
      });
    },
    abort: () => void sock.destroy(),
  });
  return { readable, writable };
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
    const web = webStreams(sock, this.opened);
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
