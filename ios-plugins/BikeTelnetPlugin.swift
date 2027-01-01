import Network
import CryptoKit

class SmartBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(BikeTelnetPlugin())
    }
}

@objc(BikeTelnetPlugin)
public class BikeTelnetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BikeTelnetPlugin"
    public let jsName = "BikeTelnet"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "probe", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bikeHttp", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setTheme", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "repair8080", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "installSmartSystem", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listDir", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "deletePath", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "uninstallAll", returnType: CAPPluginReturnPromise),
    ]

    private func emitProgress(_ pct: Int, _ msg: String) {
        notifyListeners("telnetProgress", data: ["pct": pct, "msg": msg])
    }

    @objc func probe(_ call: CAPPluginCall) {
        let host = call.getString("host") ?? "192.168.3.1"
        let port = UInt16(call.getInt("port") ?? 23)
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                let conn = try self.connectTelnet(host: host, port: port)
                defer { conn.cancel() }
                let ver = try self.execTelnet(conn, "head -n 1 /etc/zt/www/zt_ver.txt 2>/dev/null | cut -d' ' -f1", timeout: 5)
                let df = try self.execTelnet(conn, "df -k /etc/zt | tail -n 1 | tr -s ' ' | cut -d' ' -f4", timeout: 5)
                call.resolve(["ok": true, "ver": ver.trimmingCharacters(in: .whitespacesAndNewlines), "freeKb": df.trimmingCharacters(in: .whitespacesAndNewlines)])
            } catch {
                call.reject("Telnet probe failed: \(error.localizedDescription)")
            }
        }
    }

    private func rawHttpSync(host: String, port: UInt16, method: String, path: String, body: String?) throws -> (Int, String) {
        let conn = NWConnection(host: NWEndpoint.Host(host), port: NWEndpoint.Port(rawValue: port)!, using: makeWifiTcpParams())
        let readySem = DispatchSemaphore(value: 0)
        var readyErr: Error?
        var isReady = false
        conn.stateUpdateHandler = { st in
            if case .ready = st { isReady = true; readySem.signal() }
            else if case .failed(let e) = st { readyErr = e; readySem.signal() }
        }
        conn.start(queue: DispatchQueue.global(qos: .userInitiated))
        let waited = readySem.wait(timeout: .now() + 4)
        guard isReady else {
            conn.cancel()
            let reason = readyErr?.localizedDescription ?? (waited == .timedOut ? "timeout \(host):\(port)" : "cannot connect")
            throw NSError(domain: "BikeTelnet", code: 10, userInfo: [NSLocalizedDescriptionKey: reason])
        }
        defer { conn.cancel() }

        let bodyData = body != nil ? Data(body!.utf8) : Data()
        var req = "\(method) \(path) HTTP/1.0\r\nHost: \(host):\(port)\r\nConnection: close\r\n"
        if !bodyData.isEmpty {
            req += "Content-Type: text/plain; charset=utf-8\r\nContent-Length: \(bodyData.count)\r\n"
        } else if method == "POST" {
            req += "Content-Length: 0\r\n"
        }
        req += "\r\n"
        var reqData = Data(req.utf8)
        reqData.append(bodyData)
        try sendRaw(conn, reqData)

        let recvSem = DispatchSemaphore(value: 0)
        var rawResp = Data()
        func recvLoop() {
            conn.receive(minimumIncompleteLength: 1, maximumLength: 16384) { d, _, isComp, _ in
                if let d = d, !d.isEmpty { rawResp.append(d) }
                if isComp || d == nil { recvSem.signal() }
                else { recvLoop() }
            }
        }
        recvLoop()
        _ = recvSem.wait(timeout: .now() + 6)

        let respStr = String(data: rawResp, encoding: .utf8) ?? ""
        if let sep = respStr.range(of: "\r\n\r\n") {
            let head = String(respStr[..<sep.lowerBound])
            let bodyOut = String(respStr[sep.upperBound...])
            let firstLine = head.components(separatedBy: "\r\n").first ?? ""
            let parts = firstLine.split(separator: " ")
            let code = parts.count >= 2 ? (Int(parts[1]) ?? 200) : 200
            return (code, bodyOut)
        }
        if let sep = respStr.range(of: "\n\n") {
            let head = String(respStr[..<sep.lowerBound])
            let bodyOut = String(respStr[sep.upperBound...])
            let firstLine = head.components(separatedBy: "\n").first ?? ""
            let parts = firstLine.split(separator: " ")
            let code = parts.count >= 2 ? (Int(parts[1]) ?? 200) : 200
            return (code, bodyOut)
        }
        if respStr.isEmpty {
            throw NSError(domain: "BikeTelnet", code: 11, userInfo: [NSLocalizedDescriptionKey: "Empty HTTP response from \(host):\(port)"])
        }
        return (200, respStr)
    }

    @objc func bikeHttp(_ call: CAPPluginCall) {
        let host = call.getString("host") ?? "192.168.3.1"
        let port = UInt16(call.getInt("port") ?? 8080)
        let method = (call.getString("method") ?? "GET").uppercased()
        let path = call.getString("path") ?? "/state"
        let body = call.getString("body")
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                let (status, text) = try self.rawHttpSync(host: host, port: port, method: method, path: path, body: body)
                call.resolve(["ok": status >= 200 && status < 300, "status": status, "text": text])
            } catch {
                call.reject("HTTP \(method) \(path) failed: \(error.localizedDescription)")
            }
        }
    }

    @objc func setTheme(_ call: CAPPluginCall) {
        let host = call.getString("host") ?? "192.168.3.1"
        let httpPort = UInt16(call.getInt("httpPort") ?? 8080)
        let telnetPort = UInt16(call.getInt("telnetPort") ?? 23)
        let rawTheme = (call.getString("theme") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanTheme = rawTheme.filter { $0.isLetter || $0.isNumber || $0 == "_" }
        guard !cleanTheme.isEmpty else {
            call.reject("Invalid theme name")
            return
        }
        let isFactory = cleanTheme.hasPrefix("factory_")
        DispatchQueue.global(qos: .userInitiated).async {
            // 1) Try Wi-Fi-only HTTP :8080 first
            let ep = isFactory ? "/sys?do=factory" : "/set?theme=\(cleanTheme)"
            if let (status, text) = try? self.rawHttpSync(host: host, port: httpPort, method: "POST", path: ep, body: nil),
               status >= 200 && status < 300 {
                call.resolve(["ok": true, "via": "http8080", "status": status, "text": text.trimmingCharacters(in: .whitespacesAndNewlines)])
                return
            }
            // 2) Automatic fallback via Telnet :23 (writes /etc/zt/theme + /tmp/zt_reload directly!)
            do {
                let conn = try self.connectTelnet(host: host, port: telnetPort)
                defer { conn.cancel() }
                let cmd = isFactory
                    ? ": > /etc/zt/factory; rm -f /etc/zt/factory.once; : > /tmp/zt_reload; sync; echo OK_FACTORY"
                    : "echo '\(cleanTheme)' > /etc/zt/theme; rm -f /etc/zt/factory /etc/zt/factory.once; touch /etc/zt/enable; : > /tmp/zt_reload; sync; echo OK_THEME"
                let out = try self.execTelnet(conn, cmd, timeout: 8)
                call.resolve(["ok": true, "via": "telnet23", "status": 200, "text": out.trimmingCharacters(in: .whitespacesAndNewlines)])
            } catch {
                call.reject("เปลี่ยนธีมไม่สำเร็จทั้ง HTTP :8080 และ Telnet :23 (\(error.localizedDescription))")
            }
        }
    }

    @objc func repair8080(_ call: CAPPluginCall) {
        let host = call.getString("host") ?? "192.168.3.1"
        let port = UInt16(call.getInt("telnetPort") ?? 23)
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                self.emitProgress(20, "กำลังเชื่อมต่อ Telnet \(host):\(port) เพื่อซ่อมพอร์ต 8080...")
                let conn = try self.connectTelnet(host: host, port: port)
                defer { conn.cancel() }
                self.emitProgress(50, "กำลังล้างไฟล์ค้างและรีสตาร์ท inetd :8080...")
                _ = try self.execTelnet(conn, "killall inetd 2>/dev/null; rm -f /tmp/zt_smart.tar* /tmp/zt_pu.tar* /tmp/zt_wu.tar* /tmp/zt_pics.tar* /tmp/ztx.conf /tmp/ztin.sh /tmp/zt_web.conf; chmod 755 /etc/zt/*.sh 2>/dev/null; sh -n /etc/zt/web.sh 2>&1 || echo WEB_SH_ERR", timeout: 10)
                _ = try self.execTelnet(conn, "sh /etc/zt/web_start.sh; sleep 1; pidof inetd >/dev/null && echo PORT8080_OK || echo PORT8080_FAIL", timeout: 10)
                self.emitProgress(90, "กำลังรีบูตจอรถ 1 ครั้ง...")
                _ = try? self.execTelnet(conn, "sync; (sleep 1; reboot) </dev/null >/dev/null 2>&1 &", timeout: 5)
                self.emitProgress(100, "ซ่อมพอร์ต 8080 และสั่งรีบูตจอรถสำเร็จ!")
                call.resolve(["ok": true])
            } catch {
                call.reject("ซ่อมพอร์ต 8080 ไม่สำเร็จ: \(error.localizedDescription)")
            }
        }
    }

    @objc func uninstallAll(_ call: CAPPluginCall) {
        let host = call.getString("host") ?? "192.168.3.1"
        let port = UInt16(call.getInt("telnetPort") ?? 23)
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                self.emitProgress(20, "กำลังเชื่อมต่อ Telnet \(host):\(port) เพื่อถอนการติดตั้ง...")
                let conn = try self.connectTelnet(host: host, port: port)
                defer { conn.cancel() }
                self.emitProgress(55, "กำลังรัน uninstall.sh wipe และคืนค่าโรงงาน...")
                _ = try self.execTelnet(conn, "sync; [ -f /etc/zt/uninstall.sh ] && sh /etc/zt/uninstall.sh wipe; rm -rf /etc/zt_keep /tmp/zt_*; sync", timeout: 30)
                self.emitProgress(90, "กำลังรีบูตจอรถกลับสู่ค่าโรงงาน...")
                _ = try? self.execTelnet(conn, "sync; (sleep 1; reboot) </dev/null >/dev/null 2>&1 &", timeout: 5)
                self.emitProgress(100, "ถอนการติดตั้งถาวรสำเร็จ!")
                call.resolve(["ok": true])
            } catch {
                call.reject("ถอนการติดตั้งไม่สำเร็จ: \(error.localizedDescription)")
            }
        }
    }

    private func sanitizePath(_ raw: String) -> String {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        let clean = trimmed.replacingOccurrences(of: "\"", with: "").replacingOccurrences(of: "`", with: "").replacingOccurrences(of: "$", with: "")
        return clean.isEmpty ? "/etc/zt" : clean
    }

    @objc func listDir(_ call: CAPPluginCall) {
        let host = call.getString("host") ?? "192.168.3.1"
        let port = UInt16(call.getInt("telnetPort") ?? 23)
        let dirPath = sanitizePath(call.getString("path") ?? "/etc/zt")
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                let conn = try self.connectTelnet(host: host, port: port)
                defer { conn.cancel() }
                let raw = try self.execTelnet(conn, "ls -la \"\(dirPath)\" 2>&1", timeout: 10)
                var entries: [[String: Any]] = []
                for line in raw.components(separatedBy: .newlines) {
                    let t = line.trimmingCharacters(in: .whitespaces)
                    if t.isEmpty || t.hasPrefix("ls ") || t.hasPrefix("total ") || t.contains("ZT_DONE_") || t.hasPrefix("#") { continue }
                    let parts = t.split(separator: " ", maxSplits: 8, omittingEmptySubsequences: true)
                    guard parts.count >= 9 else { continue }
                    let perms = String(parts[0])
                    let size = Int(parts[4]) ?? 0
                    let name = String(parts[8]).replacingOccurrences(of: "\r", with: "")
                    if name == "." || name == ".." { continue }
                    let isDir = perms.hasPrefix("d")
                    entries.append(["name": name, "type": isDir ? "dir" : "file", "size": size, "perms": perms])
                }
                entries.sort { a, b in
                    let da = (a["type"] as? String) == "dir"
                    let db = (b["type"] as? String) == "dir"
                    if da != db { return da }
                    return (a["name"] as? String ?? "") < (b["name"] as? String ?? "")
                }
                call.resolve(["ok": true, "path": dirPath, "entries": entries])
            } catch {
                call.reject("อ่านโฟลเดอร์ไม่สำเร็จ: \(error.localizedDescription)")
            }
        }
    }

    @objc func readFile(_ call: CAPPluginCall) {
        let host = call.getString("host") ?? "192.168.3.1"
        let port = UInt16(call.getInt("telnetPort") ?? 23)
        let filePath = sanitizePath(call.getString("path") ?? "/etc/zt/theme")
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                let conn = try self.connectTelnet(host: host, port: port)
                defer { conn.cancel() }
                let raw = try self.execTelnet(conn, "head -c 32768 \"\(filePath)\" 2>&1", timeout: 10)
                let lines = raw.components(separatedBy: .newlines).filter { !$0.contains("ZT_DONE_") && !$0.contains("head -c") }
                call.resolve(["ok": true, "path": filePath, "content": lines.joined(separator: "\n")])
            } catch {
                call.reject("อ่านไฟล์ไม่สำเร็จ: \(error.localizedDescription)")
            }
        }
    }

    @objc func deletePath(_ call: CAPPluginCall) {
        let host = call.getString("host") ?? "192.168.3.1"
        let port = UInt16(call.getInt("telnetPort") ?? 23)
        let target = sanitizePath(call.getString("path") ?? "")
        guard target.hasPrefix("/etc/zt/") || target.hasPrefix("/tmp/") else {
            call.reject("อนุญาตให้ลบเฉพาะไฟล์ใน /etc/zt/ หรือ /tmp/ เท่านั้น")
            return
        }
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                let conn = try self.connectTelnet(host: host, port: port)
                defer { conn.cancel() }
                _ = try self.execTelnet(conn, "rm -rf \"\(target)\" && sync", timeout: 15)
                call.resolve(["ok": true, "deleted": target])
            } catch {
                call.reject("ลบไฟล์ไม่สำเร็จ: \(error.localizedDescription)")
            }
        }
    }

    @objc func installSmartSystem(_ call: CAPPluginCall) {
        let host = call.getString("host") ?? "192.168.3.1"
        let telnetPort = UInt16(call.getInt("telnetPort") ?? 23)
        let httpPort = call.getInt("httpPort") ?? 8080
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                self.emitProgress(5, "กำลังสร้างแพ็กเกจ 80 ธีม + เว็บใหม่...")
                let (tarUrl, md5Hex, fileCount, tarSize) = try self.buildSmartTar()
                defer { try? FileManager.default.removeItem(at: tarUrl) }

                self.emitProgress(15, "กำลังเชื่อมต่อ Telnet \(host):\(telnetPort)...")
                let conn = try self.connectTelnet(host: host, port: telnetPort)
                defer { conn.cancel() }

                _ = try self.execTelnet(conn, "killall inetd 2>/dev/null; sleep 1; rm -rf /tmp/zt_smart.tar* /tmp/zt_pu.tar* /tmp/zt_wu.tar* /tmp/zt_pics.tar* /tmp/zt_pn /tmp/zt_wn /tmp/ztx.conf /tmp/ztin.sh /tmp/zt_web.conf; echo FREE", timeout: 12)
                _ = try self.execTelnet(conn, "echo 'cat > /tmp/zt_smart.tar.tmp' > /tmp/ztin.sh", timeout: 5)
                _ = try self.execTelnet(conn, "echo '9500 stream tcp nowait root /bin/sh sh /tmp/ztin.sh' > /tmp/ztx.conf", timeout: 5)
                _ = try self.execTelnet(conn, "echo '9501 stream tcp nowait root /bin/busybox md5sum /tmp/zt_smart.tar.tmp' >> /tmp/ztx.conf", timeout: 5)
                let inetOut = try self.execTelnet(conn, "/usr/sbin/inetd /tmp/ztx.conf; sleep 1; netstat -ltn 2>/dev/null | grep 9500 || echo NO_9500", timeout: 8)
                self.emitProgress(20, "สถานะพอร์ต 9500: \(inetOut.contains("9500") ? "พร้อมรับไฟล์" : inetOut.trimmingCharacters(in: .whitespacesAndNewlines))")

                let mbStr = String(format: "%.1f", Double(tarSize) / 1048576.0)
                self.emitProgress(25, "กำลังอัปโหลด \(fileCount) ไฟล์ (\(mbStr) MB) ไปยังรถ...")
                try self.streamFile(host: host, port: 9500, fileUrl: tarUrl, totalSize: tarSize)

                self.emitProgress(75, "กำลังตรวจสอบความถูกต้อง MD5 บนรถ...")
                let remoteMd5 = try self.readSmallTcp(host: host, port: 9501)
                if !remoteMd5.hasPrefix(md5Hex) {
                    throw NSError(domain: "BikeTelnet", code: 2, userInfo: [NSLocalizedDescriptionKey: "MD5 ไม่ตรงกัน (\(remoteMd5))"])
                }

                _ = try self.execTelnet(conn, "killall inetd 2>/dev/null; rm -f /tmp/ztx.conf /tmp/ztin.sh", timeout: 5)
                _ = try self.execTelnet(conn, "mv /tmp/zt_smart.tar.tmp /tmp/zt_smart.tar && sync", timeout: 15)

                self.emitProgress(85, "กำลังเคลียร์ไฟล์เก่าซ้ำซ้อนและติดตั้ง 80 ธีม...")
                let extractCmd = "mkdir -p /etc/zt/mine_keep; for n in 1 2 3; do [ -d /etc/zt/th/mine$n ] && rm -rf /etc/zt/mine_keep/mine$n && mv /etc/zt/th/mine$n /etc/zt/mine_keep/; done; find /etc/zt/www -mindepth 1 ! -name zt_set.txt -exec rm -rf {} + 2>/dev/null; rm -rf /etc/zt/th /etc/zt/fonts; tar xf /tmp/zt_smart.tar -C /etc/zt && chmod 755 /etc/zt/*.sh && echo TAR_OK || echo TAR_FAIL; for n in 1 2 3; do [ -d /etc/zt/mine_keep/mine$n ] && mv /etc/zt/mine_keep/mine$n /etc/zt/th/; done; rmdir /etc/zt/mine_keep 2>/dev/null; rm -f /tmp/zt_smart.tar; sync; echo TH_COUNT=$(ls -1 /etc/zt/th 2>/dev/null | wc -l)"
                let extOut = try self.execTelnet(conn, extractCmd, timeout: 120)
                if !extOut.contains("TAR_OK") {
                    throw NSError(domain: "BikeTelnet", code: 7, userInfo: [NSLocalizedDescriptionKey: "แตกไฟล์ธีมไม่สำเร็จบนรถ (TAR_FAIL)"])
                }

                self.emitProgress(95, "กำลังเปิดบริการพอร์ต \(httpPort) และรีบูตจอรถ 1 ครั้ง...")
                _ = try self.execTelnet(conn, "killall inetd 2>/dev/null; sleep 1; rm -f /tmp/zt_web.conf; sh /etc/zt/web_start.sh; sleep 1; pidof inetd >/dev/null && echo PORT8080_OK", timeout: 15)
                _ = try? self.execTelnet(conn, "sync; (sleep 1; reboot) </dev/null >/dev/null 2>&1 &", timeout: 5)

                self.emitProgress(100, "อัปเดตระบบ & 80 ธีมสำเร็จ (กำลังรีบูตจอรถ)!")
                call.resolve(["ok": true, "files": fileCount, "bytes": tarSize, "md5": md5Hex])
            } catch {
                call.reject("อัปเดตลงรถไม่สำเร็จ: \(error.localizedDescription)")
            }
        }
    }

    private func buildSmartTar() throws -> (URL, String, Int, Int) {
        guard let pubUrl = Bundle.main.resourceURL?.appendingPathComponent("public") else {
            throw NSError(domain: "BikeTelnet", code: 1, userInfo: [NSLocalizedDescriptionKey: "ไม่พบโฟลเดอร์ public ในแอป"])
        }
        let fm = FileManager.default
        let tmpTar = fm.temporaryDirectory.appendingPathComponent("zt_smart_\(Int(Date().timeIntervalSince1970)).tar")
        fm.createFile(atPath: tmpTar.path, contents: nil)
        let fh = try FileHandle(forWritingTo: tmpTar)
        defer { try? fh.close() }

        var hasher = Insecure.MD5()
        var count = 0
        var totalBytes = 0

        func writeEntry(relPath: String, data: Data, mode: Int) throws {
            var hdr = Data(count: 512)
            var fileName = relPath
            var prefix = ""
            if fileName.utf8.count > 100, let slash = fileName.lastIndex(of: "/") {
                prefix = String(fileName[..<slash])
                fileName = String(fileName[fileName.index(after: slash)...])
            }
            let nameBytes = Array(fileName.utf8.prefix(100))
            hdr.replaceSubrange(0..<nameBytes.count, with: nameBytes)
            let modeStr = String(format: "%06o\0 ", mode)
            hdr.replaceSubrange(100..<108, with: Array(modeStr.utf8.prefix(8)))
            let zeroOct = Array("000000\0 ".utf8)
            hdr.replaceSubrange(108..<116, with: zeroOct)
            hdr.replaceSubrange(116..<124, with: zeroOct)
            let sizeStr = String(format: "%011o\0", data.count)
            hdr.replaceSubrange(124..<136, with: Array(sizeStr.utf8.prefix(12)))
            let mtimeStr = String(format: "%011o\0", Int(Date().timeIntervalSince1970))
            hdr.replaceSubrange(136..<148, with: Array(mtimeStr.utf8.prefix(12)))
            hdr.replaceSubrange(148..<156, with: Array(repeating: UInt8(0x20), count: 8))
            hdr[156] = 0x30
            hdr.replaceSubrange(257..<263, with: Array("ustar\0".utf8))
            hdr.replaceSubrange(263..<265, with: Array("00".utf8))
            if !prefix.isEmpty {
                let pBytes = Array(prefix.utf8.prefix(155))
                hdr.replaceSubrange(345..<(345 + pBytes.count), with: pBytes)
            }
            var sum = 0
            for b in hdr { sum += Int(b) }
            let sumStr = String(format: "%06o\0 ", sum)
            hdr.replaceSubrange(148..<156, with: Array(sumStr.utf8.prefix(8)))

            try fh.write(contentsOf: hdr)
            hasher.update(data: hdr)
            totalBytes += 512

            if !data.isEmpty {
                try fh.write(contentsOf: data)
                hasher.update(data: data)
                totalBytes += data.count
                let pad = (512 - (data.count % 512)) % 512
                if pad > 0 {
                    let z = Data(count: pad)
                    try fh.write(contentsOf: z)
                    hasher.update(data: z)
                    totalBytes += pad
                }
            }
            count += 1
        }

        let bikeDir = pubUrl.appendingPathComponent("bike")
        for s in ["web.sh", "web_start.sh", "wifi.sh", "zt_start.sh", "camflip.sh", "libsdk_camera_flipH.so"] {
            let u = bikeDir.appendingPathComponent(s)
            if fm.fileExists(atPath: u.path), let d = try? Data(contentsOf: u) {
                try writeEntry(relPath: s, data: d, mode: 0o755)
            }
        }
        let minHtml = "<!doctype html><html lang=\"th\"><head><meta charset=\"utf-8\"><title>Initial Zontes SMART</title></head><body style=\"background:#0b1220;color:#e2e8f0;font-family:sans-serif;text-align:center;padding:40px\"><h2>Initial Zontes SMART API (:8080)</h2><p>กรุณาควบคุมผ่านแอป Initial Zontes SMART บนมือถือ</p></body></html>"
        try writeEntry(relPath: "www/index.html", data: Data(minHtml.utf8), mode: 0o644)
        try writeEntry(relPath: "www/zt_ver.txt", data: Data("full 1.4.9-smart\n".utf8), mode: 0o644)

        func walkDir(_ dir: URL, _ prefix: String, skipFactory: Bool) throws {
            guard let items = try? fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.isDirectoryKey]) else { return }
            for item in items {
                let name = item.lastPathComponent
                if skipFactory && name.hasPrefix("factory_") { continue }
                let isDir = (try? item.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) ?? false
                let rel = "\(prefix)/\(name)"
                if isDir {
                    try walkDir(item, rel, skipFactory: false)
                } else if let d = try? Data(contentsOf: item) {
                    try writeEntry(relPath: rel, data: d, mode: 0o644)
                }
            }
        }
        try walkDir(pubUrl.appendingPathComponent("th"), "th", skipFactory: true)
        try walkDir(pubUrl.appendingPathComponent("fonts"), "fonts", skipFactory: false)

        let eof = Data(count: 1024)
        try fh.write(contentsOf: eof)
        hasher.update(data: eof)
        totalBytes += 1024

        let md5Hex = hasher.finalize().map { String(format: "%02x", $0) }.joined()
        return (tmpTar, md5Hex, count, totalBytes)
    }

    private func makeWifiTcpParams() -> NWParameters {
        let params = NWParameters.tcp
        params.prohibitedInterfaceTypes = [.cellular]
        return params
    }

    private func connectTelnet(host: String, port: UInt16) throws -> NWConnection {
        let conn = NWConnection(host: NWEndpoint.Host(host), port: NWEndpoint.Port(rawValue: port)!, using: makeWifiTcpParams())
        let readySem = DispatchSemaphore(value: 0)
        var readyErr: Error?
        conn.stateUpdateHandler = { st in
            switch st {
            case .ready: readySem.signal()
            case .failed(let e): readyErr = e; readySem.signal()
            default: break
            }
        }
        conn.start(queue: DispatchQueue.global(qos: .userInitiated))
        if readySem.wait(timeout: .now() + 6) == .timedOut {
            conn.cancel()
            throw NSError(domain: "BikeTelnet", code: 3, userInfo: [NSLocalizedDescriptionKey: "หมดเวลาเชื่อมต่อ \(host):\(port)"])
        }
        if let e = readyErr { conn.cancel(); throw e }

        let loginStr = try readUntil(conn, match: "login:", timeout: 6)
        _ = loginStr
        try sendRaw(conn, Data("root\n".utf8))
        _ = try readUntil(conn, match: "# ", timeout: 6)
        return conn
    }

    private func execTelnet(_ conn: NWConnection, _ cmd: String, timeout: TimeInterval) throws -> String {
        let rnd = Int.random(in: 100000...999999)
        let marker = "ZT_DONE_\(rnd)"
        // Split marker with "" so telnetd's command echo ("ZT_D""ONE_...") never falsely triggers readUntil
        try sendRaw(conn, Data("\(cmd); echo ZT_D\"\"ONE_\(rnd)\n".utf8))
        return try readUntil(conn, match: marker, timeout: timeout)
    }

    private func sendRaw(_ conn: NWConnection, _ data: Data) throws {
        let sem = DispatchSemaphore(value: 0)
        var sendErr: Error?
        conn.send(content: data, completion: .contentProcessed { err in
            sendErr = err; sem.signal()
        })
        if sem.wait(timeout: .now() + 10) == .timedOut {
            throw NSError(domain: "BikeTelnet", code: 4, userInfo: [NSLocalizedDescriptionKey: "Send timeout"])
        }
        if let e = sendErr { throw e }
    }

    private func readUntil(_ conn: NWConnection, match: String, timeout: TimeInterval) throws -> String {
        var acc = ""
        let deadline = Date().addingTimeInterval(timeout)
        while Date() < deadline {
            let sem = DispatchSemaphore(value: 0)
            var chunkData: Data?
            var recvErr: Error?
            conn.receive(minimumIncompleteLength: 1, maximumLength: 8192) { data, _, _, err in
                chunkData = data; recvErr = err; sem.signal()
            }
            let rem = max(0.1, deadline.timeIntervalSinceNow)
            if sem.wait(timeout: .now() + rem) == .timedOut { break }
            if let e = recvErr { throw e }
            if let d = chunkData, !d.isEmpty {
                var clean = Data()
                var i = 0
                while i < d.count {
                    if d[i] == 0xff && i + 2 < d.count { i += 3; continue }
                    if d[i] != 0x00 { clean.append(d[i]) }
                    i += 1
                }
                acc += String(data: clean, encoding: .utf8) ?? ""
                if acc.contains(match) { return acc }
            }
        }
        throw NSError(domain: "BikeTelnet", code: 5, userInfo: [NSLocalizedDescriptionKey: "หมดเวลารอ \(match)"])
    }

    private func streamFile(host: String, port: UInt16, fileUrl: URL, totalSize: Int) throws {
        var conn: NWConnection?
        var lastErr: Error?
        for attempt in 1...3 {
            let c = NWConnection(host: NWEndpoint.Host(host), port: NWEndpoint.Port(rawValue: port)!, using: makeWifiTcpParams())
            let readySem = DispatchSemaphore(value: 0)
            var readyErr: Error?
            var isReady = false
            c.stateUpdateHandler = { st in
                if case .ready = st { isReady = true; readySem.signal() }
                else if case .failed(let e) = st { readyErr = e; readySem.signal() }
            }
            c.start(queue: DispatchQueue.global(qos: .userInitiated))
            let waited = readySem.wait(timeout: .now() + 6)
            if isReady {
                conn = c
                break
            }
            lastErr = readyErr ?? (waited == .timedOut ? NSError(domain: "BikeTelnet", code: 6, userInfo: [NSLocalizedDescriptionKey: "timeout connecting \(host):\(port)"]) : nil)
            c.cancel()
            if attempt < 3 { Thread.sleep(forTimeInterval: 0.6) }
        }
        guard let conn = conn else {
            throw NSError(domain: "BikeTelnet", code: 6, userInfo: [NSLocalizedDescriptionKey: "เชื่อมต่อพอร์ต \(port) ไม่ได้ (\(lastErr?.localizedDescription ?? "unknown"))"])
        }

        let fh = try FileHandle(forReadingFrom: fileUrl)
        defer { try? fh.close() }
        var sent = 0
        while true {
            let chunk = fh.readData(ofLength: 65536)
            if chunk.isEmpty { break }
            try sendRaw(conn, chunk)
            sent += chunk.count
            let pct = 25 + Int((Double(sent) / Double(max(1, totalSize))) * 48.0)
            emitProgress(min(73, pct), "กำลังอัปโหลด \(sent / 1048576)/\(max(1, totalSize / 1048576)) MB...")
        }
        let closeSem = DispatchSemaphore(value: 0)
        conn.send(content: nil, contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { _ in closeSem.signal() })
        _ = closeSem.wait(timeout: .now() + 5)
        conn.cancel()
    }

    private func readSmallTcp(host: String, port: UInt16) throws -> String {
        let conn = NWConnection(host: NWEndpoint.Host(host), port: NWEndpoint.Port(rawValue: port)!, using: makeWifiTcpParams())
        let sem = DispatchSemaphore(value: 0)
        var out = Data()
        conn.stateUpdateHandler = { st in
            if case .ready = st {
                func loop() {
                    conn.receive(minimumIncompleteLength: 1, maximumLength: 4096) { d, _, isComp, _ in
                        if let d = d { out.append(d) }
                        if isComp || d == nil { sem.signal() }
                        else { loop() }
                    }
                }
                loop()
            } else if case .failed = st { sem.signal() }
        }
        conn.start(queue: DispatchQueue.global(qos: .userInitiated))
        _ = sem.wait(timeout: .now() + 10)
        conn.cancel()
        return (String(data: out, encoding: .utf8) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    }
}
