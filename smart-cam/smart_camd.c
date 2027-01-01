/*
 * smart_camd - Standalone Turn-Signal Rear Camera Daemon for Zontes 368G (ARM64 Linux)
 * Part of Initial Zontes SMART (Original independent implementation).
 *
 * Talks directly to the bike's factory DVR Unix socket (/tmp/DVR_Server)
 * using its 4-byte framing protocol:
 *   - Open display:   55 AA 11 <cam>   (0=front, 1=rear, 2=all)
 *   - Select camera:  55 AA D1 <cam>
 *   - Close display:  55 AA D0 00
 *
 * Detects left/right turn-signal activity from /tmp/zt_live (lamps=)
 * with configurable hold delay so camera stays steady across blink cycles.
 *
 * Optional framebuffer alpha-punch (/dev/fb0) for frame/full modes when
 * the GUI framebuffer sits above the hardware video overlay.
 */

#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <linux/fb.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/mman.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/un.h>
#include <time.h>
#include <unistd.h>

#define DVR_SOCK_PATH   "/tmp/DVR_Server"
#define LIVE_PATH       "/tmp/zt_live"
#define CONF_PATH       "/etc/zt/smart_cam.conf"
#define LOG_PATH        "/tmp/smart_camd.log"

typedef struct {
    int enable;
    int cam;            /* 0=front, 1=rear, 2=all */
    int hold_ms;        /* keep open after last blink */
    int fb_punch;       /* 0=none, 1=frame, 2=full */
    char left_lamp[48];
    char right_lamp[48];
} smart_cfg_t;

static volatile sig_atomic_t g_stop = 0;

static void on_sig(int s) {
    (void)s;
    g_stop = 1;
}

static uint64_t now_ms(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (uint64_t)ts.tv_sec * 1000ULL + (uint64_t)(ts.tv_nsec / 1000000ULL);
}

static void log_msg(const char *msg) {
    FILE *f = fopen(LOG_PATH, "a");
    if (!f) return;
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    fprintf(f, "[%ld.%03ld] %s\n", (long)ts.tv_sec, (long)(ts.tv_nsec / 1000000L), msg);
    fclose(f);
}

static void load_cfg(smart_cfg_t *c) {
    c->enable = 1;
    c->cam = 1;
    c->hold_ms = 1600;
    c->fb_punch = 0;
    snprintf(c->left_lamp, sizeof(c->left_lamp), "0011_014_79x55");
    snprintf(c->right_lamp, sizeof(c->right_lamp), "1189_014_79x55");

    FILE *f = fopen(CONF_PATH, "r");
    if (!f) return;
    char line[256];
    while (fgets(line, sizeof(line), f)) {
        char *nl = strpbrk(line, "\r\n");
        if (nl) *nl = '\0';
        if (line[0] == '#' || line[0] == '\0') continue;
        char *eq = strchr(line, '=');
        if (!eq) continue;
        *eq = '\0';
        const char *k = line;
        const char *v = eq + 1;
        if (strcmp(k, "enable") == 0) c->enable = atoi(v) ? 1 : 0;
        else if (strcmp(k, "cam") == 0) c->cam = atoi(v);
        else if (strcmp(k, "hold_ms") == 0) {
            int h = atoi(v);
            if (h >= 300 && h <= 15000) c->hold_ms = h;
        } else if (strcmp(k, "fb_punch") == 0) {
            if (strcmp(v, "frame") == 0 || strcmp(v, "1") == 0) c->fb_punch = 1;
            else if (strcmp(v, "full") == 0 || strcmp(v, "2") == 0) c->fb_punch = 2;
            else c->fb_punch = 0;
        } else if (strcmp(k, "left_lamp") == 0 && v[0]) {
            snprintf(c->left_lamp, sizeof(c->left_lamp), "%s", v);
        } else if (strcmp(k, "right_lamp") == 0 && v[0]) {
            snprintf(c->right_lamp, sizeof(c->right_lamp), "%s", v);
        }
    }
    fclose(f);
}

static int dvr_connect(void) {
    int fd = socket(AF_UNIX, SOCK_STREAM, 0);
    if (fd < 0) return -1;
    struct timeval tv = { .tv_sec = 2, .tv_usec = 0 };
    setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
    setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof(tv));
    struct sockaddr_un addr;
    memset(&addr, 0, sizeof(addr));
    addr.sun_family = AF_UNIX;
    snprintf(addr.sun_path, sizeof(addr.sun_path), "%s", DVR_SOCK_PATH);
    if (connect(fd, (struct sockaddr *)&addr, sizeof(addr)) < 0) {
        close(fd);
        return -1;
    }
    return fd;
}

static int dvr_send4(int fd, uint8_t b0, uint8_t b1, uint8_t b2, uint8_t b3) {
    uint8_t pkt[4] = { b0, b1, b2, b3 };
    ssize_t n = send(fd, pkt, 4, MSG_NOSIGNAL);
    return (n == 4) ? 0 : -1;
}

static int dvr_open_cam(int *pfd, int cam_id) {
    if (*pfd < 0) {
        *pfd = dvr_connect();
        if (*pfd < 0) return -1;
    }
    uint8_t cam = (uint8_t)(cam_id & 0xff);
    if (dvr_send4(*pfd, 0x55, 0xAA, 0x11, cam) < 0) {
        close(*pfd);
        *pfd = dvr_connect();
        if (*pfd < 0 || dvr_send4(*pfd, 0x55, 0xAA, 0x11, cam) < 0) {
            if (*pfd >= 0) { close(*pfd); *pfd = -1; }
            return -1;
        }
    }
    usleep(50000);
    dvr_send4(*pfd, 0x55, 0xAA, 0xD1, cam);
    return 0;
}

static void dvr_close_cam(int *pfd) {
    if (*pfd < 0) {
        *pfd = dvr_connect();
        if (*pfd < 0) return;
    }
    if (dvr_send4(*pfd, 0x55, 0xAA, 0xD0, 0x00) < 0) {
        close(*pfd);
        *pfd = -1;
    }
}

/* Optional: punch transparent alpha (ARGB8888 = 0x00000000) into /dev/fb0 */
static void fb_punch_rect(int mode) {
    if (mode <= 0) return;
    int fd = open("/dev/fb0", O_RDWR);
    if (fd < 0) return;
    struct fb_var_screeninfo vinfo;
    struct fb_fix_screeninfo finfo;
    if (ioctl(fd, FBIOGET_VSCREENINFO, &vinfo) < 0 || ioctl(fd, FBIOGET_FSCREENINFO, &finfo) < 0) {
        close(fd);
        return;
    }
    if (vinfo.bits_per_pixel != 32) {
        close(fd);
        return;
    }
    size_t map_len = finfo.smem_len;
    uint8_t *fb = mmap(NULL, map_len, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
    if (fb == MAP_FAILED) {
        close(fd);
        return;
    }
    int w = (int)vinfo.xres;
    int h = (int)vinfo.yres;
    int x0 = (mode == 2) ? 0 : (w * 12) / 100;
    int y0 = (mode == 2) ? 0 : (h * 12) / 100;
    int x1 = (mode == 2) ? w : w - x0;
    int y1 = (mode == 2) ? h : h - y0;
    for (int y = y0; y < y1; y++) {
        uint32_t *row = (uint32_t *)(fb + (size_t)y * finfo.line_length);
        memset(row + x0, 0, (size_t)(x1 - x0) * sizeof(uint32_t));
    }
    munmap(fb, map_len);
    close(fd);
}

static int check_turn_signal(const smart_cfg_t *c) {
    int fd = open(LIVE_PATH, O_RDONLY);
    if (fd < 0) return 0;
    char buf[1024];
    ssize_t n = read(fd, buf, sizeof(buf) - 1);
    close(fd);
    if (n <= 0) return 0;
    buf[n] = '\0';

    char *lp = strstr(buf, "lamps=");
    if (!lp) return 0;
    char *eol = strchr(lp, '\n');
    if (eol) *eol = '\0';

    if (c->left_lamp[0] && strstr(lp, c->left_lamp)) return 1;
    if (c->right_lamp[0] && strstr(lp, c->right_lamp)) return 2;
    return 0;
}

int main(int argc, char **argv) {
    signal(SIGTERM, on_sig);
    signal(SIGINT, on_sig);
    signal(SIGPIPE, SIG_IGN);

    smart_cfg_t cfg;
    load_cfg(&cfg);

    if (argc >= 2 && strcmp(argv[1], "--test-open") == 0) {
        int sec = (argc >= 3) ? atoi(argv[2]) : 4;
        if (sec < 1 || sec > 15) sec = 4;
        int punch = (argc >= 4) ? atoi(argv[3]) : 0;
        int fd = -1;
        printf("[smart_camd] Testing DVR_Server open (cam=%d, sec=%d, punch=%d)...\n", cfg.cam, sec, punch);
        if (dvr_open_cam(&fd, cfg.cam) < 0) {
            fprintf(stderr, "[smart_camd] ERROR: cannot connect/send to %s: %s\n", DVR_SOCK_PATH, strerror(errno));
            return 1;
        }
        printf("[smart_camd] Sent OPEN (55 AA 11 %02X + 55 AA D1 %02X)\n", cfg.cam, cfg.cam);
        uint64_t end = now_ms() + (uint64_t)sec * 1000ULL;
        while (now_ms() < end && !g_stop) {
            if (punch > 0) fb_punch_rect(punch);
            usleep(40000);
        }
        dvr_close_cam(&fd);
        printf("[smart_camd] Sent CLOSE (55 AA D0 00)\n");
        if (fd >= 0) close(fd);
        return 0;
    }

    log_msg("smart_camd started");
    int dvr_fd = -1;
    int cam_open = 0;
    uint64_t last_turn_ms = 0;
    uint64_t last_cfg_ms = 0;

    while (!g_stop) {
        uint64_t t = now_ms();
        if (t - last_cfg_ms >= 2000) {
            load_cfg(&cfg);
            last_cfg_ms = t;
            if (!cfg.enable && cam_open) {
                dvr_close_cam(&dvr_fd);
                cam_open = 0;
                log_msg("cam closed (disabled)");
            }
        }

        if (cfg.enable) {
            int sig = check_turn_signal(&cfg);
            if (sig > 0) {
                last_turn_ms = t;
                if (!cam_open) {
                    if (dvr_open_cam(&dvr_fd, cfg.cam) == 0) {
                        cam_open = 1;
                        log_msg(sig == 1 ? "cam opened (LEFT turn)" : "cam opened (RIGHT turn)");
                    }
                }
            }
            if (cam_open) {
                if (cfg.fb_punch > 0) fb_punch_rect(cfg.fb_punch);
                if (t - last_turn_ms >= (uint64_t)cfg.hold_ms) {
                    dvr_close_cam(&dvr_fd);
                    cam_open = 0;
                    log_msg("cam closed (turn signal off)");
                }
            }
        }
        usleep(cam_open && cfg.fb_punch > 0 ? 33000 : 100000);
    }

    if (cam_open) dvr_close_cam(&dvr_fd);
    if (dvr_fd >= 0) close(dvr_fd);
    log_msg("smart_camd stopped");
    return 0;
}
