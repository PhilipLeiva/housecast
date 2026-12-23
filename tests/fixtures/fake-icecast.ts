// Stands in for the streaming server in the tests of the live stream.
import type { Server } from 'node:http';
import { createServer, type AddressInfo, type Server as TcpServer, type Socket } from 'node:net';

export const port = (s: Server | TcpServer) => (s.address() as AddressInfo).port;
export const listen = (s: Server | TcpServer) => new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));

/**
 * Just enough Icecast: takes the source's PUT and passes the bytes on to whoever GETs the mount. Plain sockets,
 * because ffmpeg sends the audio with neither a length nor chunking, which Node's HTTP server does not accept.
 */
export const fakeIcecast = ({ fromStart = false } = {}) => {
  /** With `fromStart`: all that a mount was sent, so that whoever comes gets the whole show. */
  const sent = new Map<string, Buffer[]>();
  const listeners = new Map<Socket, string>();
  const open = new Set<Socket>();
  const seen = { auth: '', titles: [] as string[], mounts: new Set<string>(), titled: new Map<string, string>() };
  const server = createServer((socket) => {
    open.add(socket);
    socket.on('error', () => undefined);
    socket.on('close', () => listeners.delete(socket));
    let head = '';
    let source = '';
    socket.on('data', (d: Buffer) => {
      if (source) {
        if (fromStart) sent.set(source, [...(sent.get(source) ?? []), d]);
        return listeners.forEach((mount, l) => mount === source && l.write(d));
      }
      head += d.toString('latin1');
      if (!head.includes('\r\n\r\n')) return;
      const [method, target] = head.split(' ');
      if (method === 'PUT') {
        source = target;
        seen.mounts.add(target);
        seen.auth = /authorization: (.*)\r\n/i.exec(head)?.[1] ?? '';
        socket.write('HTTP/1.1 100 Continue\r\n\r\n');
      } else if (target.startsWith('/admin/metadata')) {
        const told = new URL(target, 'http://x').searchParams;
        const [mount, song] = [told.get('mount')!, told.get('song')!];
        // Every title asked for, once: one that was refused is asked for again.
        if (mount === '/live.mp3' && seen.titles.at(-1) !== song) seen.titles.push(song);
        // As the real one does for a stream it does not have.
        if (!seen.mounts.has(mount)) return socket.end('HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\n\r\n');
        seen.titled.set(mount, song);
        socket.end('HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n');
      } else {
        if (!seen.mounts.has(target)) return socket.end('HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n');
        socket.write('HTTP/1.1 200 OK\r\nContent-Type: audio/mpeg\r\n\r\n');
        for (const d of sent.get(target) ?? []) socket.write(d);
        listeners.set(socket, target);
      }
    });
  });
  /** Icecast restarts: everybody is cut off. */
  const drop = () => open.forEach((o) => o.destroy());
  const close = () => {
    drop();
    server.close();
  };
  return { server, seen, drop, close };
};

export const until = async (test: () => boolean | Promise<boolean>) => {
  for (let i = 0; i < 100; i++) {
    if (await test()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('timed out');
};
