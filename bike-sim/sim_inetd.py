#!/usr/bin/env python3
"""
Minimal inetd-compatible TCP-to-stdin/stdout launcher for real /etc/zt/web.sh (:8080)
and PTY-backed Telnet shell (:2323 with real command echo, matching bike telnetd).
"""
import os
import pty
import select
import socket
import subprocess
import threading


def serve_web(port=8080):
    srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind(("0.0.0.0", port))
    srv.listen(32)
    print(f"[INETD:{port}] Serving real /bin/sh /etc/zt/web.sh", flush=True)

    def handle(conn):
        try:
            p = subprocess.Popen(
                ["/bin/sh", "/etc/zt/web.sh"],
                stdin=conn.fileno(),
                stdout=conn.fileno(),
                stderr=subprocess.DEVNULL,
                close_fds=True,
            )
            p.wait(timeout=15)
        except Exception:
            pass
        finally:
            conn.close()

    while True:
        c, _ = srv.accept()
        threading.Thread(target=handle, args=(c,), daemon=True).start()


def serve_telnet(port=2323):
    srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind(("0.0.0.0", port))
    srv.listen(16)
    print(f"[TELNETD:{port}] Serving PTY /bin/sh (real echo + login prompt)", flush=True)

    def handle(conn):
        master, slave = pty.openpty()
        try:
            conn.sendall(b"\r\nkunos login: ")
            buf = b""
            while b"\n" not in buf and len(buf) < 64:
                d = conn.recv(64)
                if not d:
                    return
                buf += d
            p = subprocess.Popen(
                ["/bin/sh", "-i"],
                stdin=slave,
                stdout=slave,
                stderr=slave,
                env={**os.environ, "PS1": "# ", "TERM": "vt100"},
                preexec_fn=os.setsid,
                close_fds=True,
            )
            os.close(slave)
            slave = -1
            while p.poll() is None:
                r, _, _ = select.select([conn, master], [], [], 0.2)
                if conn in r:
                    d = conn.recv(4096)
                    if not d:
                        break
                    os.write(master, d)
                if master in r:
                    try:
                        d = os.read(master, 4096)
                    except OSError:
                        break
                    if not d:
                        break
                    conn.sendall(d)
            p.terminate()
        except Exception:
            pass
        finally:
            if slave >= 0:
                os.close(slave)
            os.close(master)
            conn.close()

    while True:
        c, _ = srv.accept()
        threading.Thread(target=handle, args=(c,), daemon=True).start()


if __name__ == "__main__":
    threading.Thread(target=serve_web, args=(8080,), daemon=True).start()
    serve_telnet(2323)
