#!/usr/bin/env python3
"""
Lightweight RFB (VNC) -> MJPEG/JPEG + Input Bridge (:8089)
Connects to REAL Zontes 368G /usr/bin/Launcher (QT_QPA_PLATFORM=vnc:size=1280x720:port=5900)
and streams its live 1280x720 framebuffer to the browser + forwards keyboard/joystick/mouse input.
"""
import io
import socket
import struct
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse
from PIL import Image

VNC_HOST = "127.0.0.1"
VNC_PORT = 5900

fb_lock = threading.Lock()
fb_img = Image.new("RGB", (1280, 720), (0, 0, 0))
latest_jpg = b""
vnc_sock = None
vnc_write_lock = threading.Lock()
vnc_connected = False


def recvall(s, n):
    buf = bytearray()
    while len(buf) < n:
        chunk = s.recv(n - len(buf))
        if not chunk:
            raise EOFError("VNC closed")
        buf.extend(chunk)
    return bytes(buf)


def send_vnc(data):
    global vnc_sock
    with vnc_write_lock:
        if vnc_sock:
            try:
                vnc_sock.sendall(data)
                return True
            except Exception:
                return False
    return False


def send_key(keysym):
    # RFB KeyEvent: type=4, down=1/0, pad=2B, keysym=4B
    pkt_down = struct.pack("!BBHI", 4, 1, 0, keysym)
    pkt_up = struct.pack("!BBHI", 4, 0, 0, keysym)
    send_vnc(pkt_down)
    time.sleep(0.06)
    send_vnc(pkt_up)


def send_click(x, y):
    # RFB PointerEvent: type=5, mask, x, y
    send_vnc(struct.pack("!BBHH", 5, 1, x, y))
    time.sleep(0.05)
    send_vnc(struct.pack("!BBHH", 5, 0, x, y))


def update_jpg():
    global latest_jpg
    buf = io.BytesIO()
    with fb_lock:
        fb_img.save(buf, format="JPEG", quality=84)
    latest_jpg = buf.getvalue()


def vnc_loop():
    global vnc_sock, fb_img, vnc_connected
    while True:
        try:
            s = socket.create_connection((VNC_HOST, VNC_PORT), timeout=5)
            s.settimeout(10)
            ver = recvall(s, 12)
            if b"003.003" in ver:
                s.sendall(b"RFB 003.003\n")
                sec = struct.unpack("!I", recvall(s, 4))[0]
            else:
                s.sendall(b"RFB 003.008\n")
                nsec = recvall(s, 1)[0]
                sec_types = recvall(s, nsec)
                s.sendall(b"\x01")  # None auth
                sec_res = struct.unpack("!I", recvall(s, 4))[0]
            # ClientInit (shared=1)
            s.sendall(b"\x01")
            init_hdr = recvall(s, 24)
            w, h = struct.unpack("!HH", init_hdr[:4])
            name_len = struct.unpack("!I", init_hdr[20:24])[0]
            _ = recvall(s, name_len)

            # SetPixelFormat: 32bpp RGBX (R=shift16, G=shift8, B=shift0 -> BGRX little-endian)
            pf = struct.pack("!BBBBHHHBBBxxx", 32, 24, 0, 1, 255, 255, 255, 16, 8, 0)
            s.sendall(struct.pack("!Bxxx", 0) + pf)
            # SetEncodings: Raw (0) only
            s.sendall(struct.pack("!BxHi", 2, 1, 0))

            with fb_lock:
                fb_img = Image.new("RGB", (w, h), (0, 0, 0))
            vnc_sock = s
            vnc_connected = True
            print(f"[VNC] Connected to REAL Launcher {w}x{h} on :{VNC_PORT}", flush=True)

            # Request full frame first
            send_vnc(struct.pack("!BBHHHH", 3, 0, 0, 0, w, h))

            while True:
                msg_type = recvall(s, 1)[0]
                if msg_type == 0:  # FramebufferUpdate
                    _pad, nrects = struct.unpack("!BH", recvall(s, 3))
                    for _ in range(nrects):
                        rx, ry, rw, rh, enc = struct.unpack("!HHHHi", recvall(s, 12))
                        if enc == 0:  # Raw
                            raw = recvall(s, rw * rh * 4)
                            if not getattr(vnc_loop, "_logged", False):
                                nz = sum(1 for b in raw[:8192] if b)
                                print(f"[VNC] First rect {rx},{ry} {rw}x{rh} enc={enc} nz={nz}", flush=True)
                                vnc_loop._logged = True
                            tile = Image.frombytes("RGB", (rw, rh), raw, "raw", "BGRX")
                            with fb_lock:
                                fb_img.paste(tile, (rx, ry))
                    update_jpg()
                    time.sleep(0.04)
                    send_vnc(struct.pack("!BBHHHH", 3, 1, 0, 0, w, h))
                elif msg_type == 1:  # SetColourMapEntries
                    _pad, _first, ncolors = struct.unpack("!BHH", recvall(s, 5))
                    recvall(s, ncolors * 6)
                elif msg_type == 2:  # Bell
                    pass
                elif msg_type == 3:  # ServerCutText
                    _pad = recvall(s, 3)
                    tlen = struct.unpack("!I", recvall(s, 4))[0]
                    recvall(s, tlen)
        except Exception as e:
            print(f"[VNC] reconnecting ({e})", flush=True)
            vnc_connected = False
            if vnc_sock:
                try:
                    vnc_sock.close()
                except Exception:
                    pass
                vnc_sock = None
            time.sleep(1.0)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def do_GET(self):
        u = urlparse(self.path)
        if u.path == "/status":
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(f'{{"connected": {"true" if vnc_connected else "false"}}}'.encode())
            return
        if u.path == "/frame.jpg":
            if not latest_jpg:
                update_jpg()
            self.send_response(200)
            self.send_header("Content-Type", "image/jpeg")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(latest_jpg)
            return
        if u.path == "/stream.mjpg":
            self.send_response(200)
            self.send_header("Content-Type", "multipart/x-mixed-replace; boundary=frame")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            try:
                while True:
                    if latest_jpg:
                        self.wfile.write(b"--frame\r\nContent-Type: image/jpeg\r\n\r\n" + latest_jpg + b"\r\n")
                    time.sleep(0.08)
            except Exception:
                pass
            return
        self.send_response(404)
        self.end_headers()

    def do_POST(self):
        u = urlparse(self.path)
        q = parse_qs(u.query)
        if u.path == "/key" and "sym" in q:
            sym = int(q["sym"][0], 0)
            send_key(sym)
            self.send_response(200)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(b"OK")
            return
        if u.path == "/click" and "x" in q and "y" in q:
            send_click(int(q["x"][0]), int(q["y"][0]))
            self.send_response(200)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(b"OK")
            return
        self.send_response(404)
        self.end_headers()


if __name__ == "__main__":
    update_jpg()
    threading.Thread(target=vnc_loop, daemon=True).start()
    print("[VNC BRIDGE] http://127.0.0.1:8089/stream.mjpg", flush=True)
    ThreadingHTTPServer(("0.0.0.0", 8089), Handler).serve_forever()
