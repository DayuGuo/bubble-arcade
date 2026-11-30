import AppKit
import CoreImage
import WebKit

private let gameName = "泡泡大作战"
private let settingsLinks: Set<String> = [
    "https://github.com/DayuGuo/bubble-arcade",
    "https://anotherdayu.com/"
]

private struct HostMessage: Decodable {
    let type: String
    let port: Int
    let origins: [String]
}

private func log(_ message: String) {
    FileHandle.standardError.write(Data(("Bubble Arcade: " + message + "\n").utf8))
}

@MainActor private final class InviteSheet: NSObject {
    private let alert = NSAlert()
    private let picker = NSPopUpButton(frame: .zero, pullsDown: false)
    private let imageView = NSImageView()
    private let addressField = NSTextField(labelWithString: "")
    private let choices: [LANInvite]

    init(choices: [LANInvite], room: String?) {
        self.choices = choices
        super.init()
        alert.messageText = room.map { "邀请好友加入房间 " + $0 } ?? "分享本机大厅"
        alert.informativeText = room == nil
            ? "好友连接同一 Wi-Fi 后，用浏览器打开链接或扫码进入大厅。"
            : "好友连接同一 Wi-Fi 后，用浏览器打开链接或扫码加入这个房间。对战时请保持这台 Mac 唤醒。"
        if choices.contains(where: { $0.isBonjour }) {
            alert.informativeText += "如果数字地址打不开，可以改发「Mac 名称」链接。"
        }
        alert.addButton(withTitle: "复制邀请链接")
        alert.addButton(withTitle: "复制测试链接").toolTip = "请好友打开测试页，检查是否能连到这台 Mac。"
        alert.addButton(withTitle: "完成")

        let stack = NSStackView()
        stack.orientation = .vertical
        stack.alignment = .centerX
        stack.spacing = 8
        if choices.count > 1 {
            picker.addItems(withTitles: choices.map { $0.title })
            picker.target = self
            picker.action = #selector(updateAddress)
            picker.setAccessibilityLabel("局域网地址")
            stack.addArrangedSubview(picker)
        }
        imageView.imageScaling = .scaleProportionallyUpOrDown
        imageView.widthAnchor.constraint(equalToConstant: 200).isActive = true
        imageView.heightAnchor.constraint(equalToConstant: 200).isActive = true
        imageView.setAccessibilityLabel("局域网邀请二维码")
        stack.addArrangedSubview(imageView)
        addressField.isSelectable = true
        stack.addArrangedSubview(addressField)
        updateAddress()
        stack.frame.size = NSSize(width: max(300, stack.fittingSize.width), height: stack.fittingSize.height)
        alert.accessoryView = stack
    }

    private var selected: LANInvite { choices[max(0, picker.indexOfSelectedItem)] }

    @objc private func updateAddress() {
        let address = selected.url.absoluteString
        addressField.stringValue = address
        guard let filter = CIFilter(name: "CIQRCodeGenerator") else { return }
        filter.setValue(Data(address.utf8), forKey: "inputMessage")
        filter.setValue("M", forKey: "inputCorrectionLevel")
        guard let code = filter.outputImage else { return }
        // Four white modules form the scan margin. Render at an integral pixel scale.
        let bounds = code.extent.insetBy(dx: -4, dy: -4)
        let scale = max(1, floor(200 / bounds.width))
        let white = CIImage(color: CIColor.white).cropped(to: bounds)
        let output = code.composited(over: white).transformed(by: CGAffineTransform(scaleX: scale, y: scale))
        if let cg = CIContext().createCGImage(output, from: output.extent) {
            imageView.image = NSImage(cgImage: cg, size: NSSize(width: cg.width, height: cg.height))
            imageView.imageScaling = .scaleNone
        }
    }

    func present(in window: NSWindow) {
        alert.beginSheetModal(for: window) { [self] response in
            let link: URL
            switch response {
            case .alertFirstButtonReturn: link = selected.url
            case .alertSecondButtonReturn: link = selected.checkURL
            default: return
            }
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(link.absoluteString, forType: .string)
        }
    }
}

private final class GameApp: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    private var window: NSWindow!
    private var web: WKWebView!
    private var status: NSTextField!
    private var shareButton: NSButton!
    private var process: Process?
    private var input: Pipe?
    private var output: Pipe?
    private var local: URL?
    private var origins: [URL] = []
    private var inviteTimeout: DispatchWorkItem?
    private var quitting = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "退出" + gameName, action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = NSMenu(title: "编辑")
        for (title, action, key) in [("剪切","cut:","x"), ("复制","copy:","c"), ("粘贴","paste:","v"), ("全选","selectAll:","a")] {
            edit.addItem(withTitle: title, action: Selector((action)), keyEquivalent: key)
        }
        let room = NSMenu(title: "联机")
        room.addItem(withTitle: "邀请好友…", action: #selector(invite), keyEquivalent: "i").target = self
        let menus = NSMenu()
        for menu in [appMenu, edit, room] {
            let item = NSMenuItem()
            menus.addItem(item)
            item.submenu = menu
        }
        NSApp.mainMenu = menus

        let config = WKWebViewConfiguration()
        config.applicationNameForUserAgent = "BubbleArcadeHost"
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1120, height: 780),
                          styleMask: [.titled, .closable, .resizable, .miniaturizable],
                          backing: .buffered, defer: false)
        window.title = gameName
        window.isReleasedWhenClosed = false
        window.minSize = NSSize(width: 560, height: 420)
        window.contentView = web
        status = NSTextField(labelWithString: "正在启动本机游戏服务器…")
        status.translatesAutoresizingMaskIntoConstraints = false
        web.addSubview(status)
        NSLayoutConstraint.activate([status.centerXAnchor.constraint(equalTo: web.centerXAnchor),
                                     status.centerYAnchor.constraint(equalTo: web.centerYAnchor)])
        shareButton = NSButton(title: "邀请好友", target: self, action: #selector(invite))
        shareButton.bezelStyle = .rounded
        shareButton.isEnabled = false
        let accessory = NSTitlebarAccessoryViewController()
        accessory.layoutAttribute = .right
        accessory.view = NSView(frame: NSRect(x: 0, y: 0, width: 90, height: 28))
        shareButton.frame = NSRect(x: 0, y: 0, width: 82, height: 28)
        accessory.view.addSubview(shareButton)
        window.addTitlebarAccessoryViewController(accessory)
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        start()
    }

    private func start() {
        let bundle = Bundle.main.bundleURL
        let child = Process(), output = Pipe(), input = Pipe()
        child.executableURL = bundle.appendingPathComponent("Contents/Helpers/node")
        let script = bundle.appendingPathComponent("Contents/Resources/game/host.cjs")
        child.arguments = [script.path]
        child.currentDirectoryURL = script.deletingLastPathComponent()
        child.environment = ["HOME": NSHomeDirectory(), "TMPDIR": NSTemporaryDirectory(), "PATH": "/usr/bin:/bin",
                             "BUBBLE_WIFI_INTERFACES": wifiInterfaceNames().joined(separator: ","),
                             "BUBBLE_PRIMARY_IPV4": primaryIPv4Address() ?? ""]
        child.standardInput = input
        child.standardOutput = output
        child.standardError = FileHandle.standardError
        self.input = input
        self.output = output
        self.process = child
        child.terminationHandler = { [weak self] child in
            DispatchQueue.main.async {
                guard let self = self, self.process === child, !self.quitting else { return }
                self.failed("本机服务器已停止（\(child.terminationStatus)）。可以重新启动游戏服务器。")
            }
        }
        do { try child.run() } catch { failed("无法启动内置游戏服务器。\n" + error.localizedDescription); return }
        DispatchQueue.global(qos: .utility).async { [weak self] in
            var buffer = Data()
            while true {
                let chunk = output.fileHandleForReading.availableData
                if chunk.isEmpty { return }
                buffer.append(chunk)
                if buffer.count > 65536 { return }
                while let end = buffer.firstIndex(of: 10) {
                    let line = buffer.prefix(upTo: end)
                    if let ready = try? JSONDecoder().decode(HostMessage.self, from: line), ready.type == "listening" {
                        DispatchQueue.main.async {
                            guard let self = self, self.process === child, !self.quitting else { return }
                            self.ready(ready)
                        }
                    }
                    buffer.removeSubrange(...end)
                }
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 20) { [weak self] in
            guard let self = self, self.process === child, self.local == nil, !self.quitting else { return }
            self.failed("本机服务器启动超时。请重试。")
        }
    }

    private func ready(_ message: HostMessage) {
        guard (1...65535).contains(message.port) else { return }
        origins = message.origins.compactMap(URL.init(string:)).filter {
            $0.scheme == "http" && $0.port == message.port && $0.host != nil && $0.user == nil &&
            $0.password == nil && $0.host != "127.0.0.1" && $0.host != "localhost"
        }
        if let timeout = inviteTimeout {
            timeout.cancel()
            inviteTimeout = nil
            showInvite()
        }
        guard local == nil else { return }
        let url = URL(string: "http://127.0.0.1:\(message.port)/")!
        local = url
        log("local server ready on port \(message.port)")
        web.load(URLRequest(url: url))
    }

    private func stop() {
        let child = process
        process = nil
        inviteTimeout?.cancel()
        inviteTimeout = nil
        local = nil
        origins = []
        try? input?.fileHandleForWriting.close()
        input = nil
        if child?.isRunning == true { child?.terminate() }
        output = nil
    }

    private func failed(_ message: String) {
        guard !quitting else { return }
        stop()
        shareButton.isEnabled = false
        status.stringValue = "游戏服务器未连接"
        status.isHidden = false
        if let old = window.attachedSheet { window.endSheet(old, returnCode: .cancel) }
        let alert = NSAlert()
        alert.messageText = "无法打开游戏"
        alert.informativeText = message
        alert.addButton(withTitle: "重试")
        alert.addButton(withTitle: "退出")
        alert.beginSheetModal(for: window) { [weak self] answer in
            guard let self = self else { return }
            if answer == .alertFirstButtonReturn {
                self.status.stringValue = "正在启动本机游戏服务器…"
                self.start()
            } else { NSApp.terminate(nil) }
        }
    }

    private func isGameURL(_ url: URL?) -> Bool {
        guard let url = url, let local = local else { return false }
        return url.scheme == local.scheme && url.host == local.host && url.port == local.port && url.user == nil && url.password == nil
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.navigationType == .linkActivated, action.targetFrame == nil,
           action.sourceFrame.isMainFrame, isGameURL(webView.url),
           let url = action.request.url, settingsLinks.contains(url.absoluteString) {
            decisionHandler(.cancel)
            NSWorkspace.shared.open(url)
            return
        }
        decisionHandler(isGameURL(action.request.url) && action.targetFrame?.isMainFrame == true ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard isGameURL(webView.url) else { return }
        let checkLobby = """
        const loading = document.getElementById('loading-art');
        if (!loading || !document.getElementById('board') || !window.BubbleNet || !window.BubbleArt) return false;
        // The game hides its loading screen after decoding its atlases and wiring its controls.
        for (let i = 0; i < 160 && !loading.hidden; i++) {
          if (!document.getElementById('retry-art').hidden) return false;
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        return loading.hidden;
        """
        Task { @MainActor [weak self] in
            let ready = try? await webView.callAsyncJavaScript(checkLobby, arguments: [:], in: nil, contentWorld: .page)
            guard let self = self, self.isGameURL(self.web.url) else { return }
            if ready as? Bool == true {
                self.status.isHidden = true
                self.shareButton.isEnabled = true
                self.window.makeFirstResponder(self.web)
                log("game window loaded")
            } else { self.failed("游戏资源未能载入。请重新打开游戏。") }
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let e = error as NSError
        if local != nil && e.domain == NSURLErrorDomain && e.code != NSURLErrorCancelled { failed(e.localizedDescription) }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if local != nil { webView.reload() }
    }

    @objc private func invite() {
        guard isGameURL(web.url), window.attachedSheet == nil, shareButton.isEnabled,
              inviteTimeout == nil, let input = input else { return }
        // A cached IP may belong to a different Wi-Fi network after wake.
        // Only display links after the helper has refreshed the interfaces.
        let timeout = DispatchWorkItem { [weak self] in
            guard let self = self else { return }
            self.inviteTimeout = nil
            let alert = NSAlert()
            alert.messageText = "暂时无法获取当前局域网地址"
            alert.informativeText = "请稍后再点一次「邀请好友」。"
            alert.addButton(withTitle: "好")
            alert.beginSheetModal(for: self.window)
        }
        inviteTimeout = timeout
        do {
            let wifi = wifiInterfaceNames().joined(separator: ",")
            let refresh = "origins\t\(wifi)\t\(primaryIPv4Address() ?? "")\n"
            try input.fileHandleForWriting.write(contentsOf: Data(refresh.utf8))
            DispatchQueue.main.asyncAfter(deadline: .now() + 3, execute: timeout)
        } catch {
            timeout.perform()
        }
    }

    private func showInvite() {
        guard isGameURL(web.url), window.attachedSheet == nil else { return }
        if origins.isEmpty {
            let alert = NSAlert()
            alert.messageText = "连接局域网后即可邀请好友"
            alert.informativeText = "将这台 Mac 和好友的设备连到同一 Wi-Fi 或有线局域网，然后再次点「邀请好友」。你也可以先在本机玩。"
            alert.addButton(withTitle: "好")
            alert.beginSheetModal(for: window)
            return
        }
        web.evaluateJavaScript("window.BubbleNet?.session?.code ?? null") { [weak self] value, _ in
            guard let self = self, self.isGameURL(self.web.url), self.window.attachedSheet == nil, !self.origins.isEmpty else { return }
            let room = (value as? String).flatMap {
                $0.range(of: "^[A-Z2-9]{6}$", options: .regularExpression) == nil ? nil : $0
            }
            // The helper re-enumerated addresses for this invite. A link stored
            // when the room was created may belong to an earlier network.
            let choices = LANInvite.choices(origins: self.origins, room: room)
            guard !choices.isEmpty else { return }
            InviteSheet(choices: choices, room: room).present(in: self.window)
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) { quitting = true; stop() }
}

let application = NSApplication.shared
private let delegate = GameApp()
application.setActivationPolicy(.regular)
application.delegate = delegate
application.run()
