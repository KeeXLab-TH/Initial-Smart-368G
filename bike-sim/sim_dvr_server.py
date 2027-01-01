#!/usr/bin/env python3
"""
Simulated Zontes 368G Factory /tmp/DVR_Server Unix Domain Socket.
Implements the exact 4-byte framing protocol decoded from /usr/bin/DVR:
  55 AA 11 <cam> -> open display (0=front, 1=rear, 2=all)
  55 AA D1 <cam> -> select camera (0=front, 1=rear, 2=all)
  55 AA D0 00    -> close display
"""
import os
import socket
import threading
import time

SOCK_PATH = "/tmp/DVR_Server"
STATE_PATH = "/tmp/sim_dvr_state"
LOG_PATH = "/tmp/sim_dvr.log"

state = {"open": 0, "cam": 1, "last_hex": "", "ts": 0}
lock = threading.Lock()


def write_state():
    with open(STATE_PATH + ".tmp", "w") as f:
        for k, v in state.items():
            f.write(f"{k}={v}\n")
    os.replace(STATE_PATH + ".tmp", STATE_PATH)


def log(msg):
    ts = time.strftime("%H:%M:%S")
    line = f"[{ts}] {msg}\n"
    with open(LOG_PATH, "a") as f:
        f.write(line)
    print(f"[DVR_Server] {msg}", flush=True)


def handle_client(conn):
    try:
        while True:
            data = conn.recv(4)
            if not data:
                break
            hx = " ".join(f"{b:02X}" for b in data)
            if len(data) == 4 and data[0] == 0x55 and data[1] == 0xAA:
                cmd, val = data[2], data[3]
                with lock:
                    state["last_hex"] = hx
                    state["ts"] = int(time.time())
                    if cmd == 0x11:
                        state["open"] = 1
                        state["cam"] = val
                        log(f"OPEN display (cam={val}) pkt=[{hx}]")
                    elif cmd == 0xD1:
                        state["cam"] = val
                        log(f"SET camera (cam={val}) pkt=[{hx}]")
                    elif cmd == 0xD0:
                        state["open"] = 0
                        log(f"CLOSE display pkt=[{hx}]")
                    else:
                        log(f"CMD 0x{cmd:02X} val=0x{val:02X} pkt=[{hx}]")
                    write_state()
            else:
                log(f"RAW ({len(data)}B): {hx}")
    finally:
        conn.close()


def main():
    if os.path.exists(SOCK_PATH):
        os.unlink(SOCK_PATH)
    write_state()
    srv = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    srv.bind(SOCK_PATH)
    os.chmod(SOCK_PATH, 0o777)
    srv.listen(8)
    log(f"Listening on {SOCK_PATH}")
    while True:
        conn, _ = srv.accept()
        threading.Thread(target=handle_client, args=(conn,), daemon=True).start()


if __name__ == "__main__":
    main()
