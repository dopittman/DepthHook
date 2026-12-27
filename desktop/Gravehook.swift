import AppKit
import Network
import WebKit
import UniformTypeIdentifiers

// Serve the packaged assets on loopback. A fixed origin lets WebKit reopen the
// same IndexedDB after restart or an application update.
final class AssetHost {
    let listener: NWListener
    let root: URL
    let queue = DispatchQueue(label: "gravehook.assets")

    init(root: URL, port: UInt16) throws {
        self.root = root
        let configuration = NWParameters.tcp
        configuration.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: NWEndpoint.Port(rawValue: port)!)
        listener = try NWListener(using: configuration)
    }

    func start(ready: @escaping () -> Void, failure: @escaping (String) -> Void) {
        listener.stateUpdateHandler = { state in
            switch state {
            case .ready: DispatchQueue.main.async(execute: ready)
            case .failed(let error): DispatchQueue.main.async { failure(error.localizedDescription) }
            default: break
            }
        }
        listener.newConnectionHandler = { connection in
            connection.start(queue: self.queue)
            self.receive(connection, Data())
        }
        listener.start(queue: queue)
    }

    func receive(_ connection: NWConnection, _ received: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 8192) { data, _, finished, error in
            let request = received + (data ?? Data())
            guard error == nil, request.count <= 16384 else { connection.cancel(); return }
            guard let headers = String(data: request, encoding: .utf8), headers.contains("\r\n\r\n") else {
                if finished { connection.cancel() } else { self.receive(connection, request) }
                return
            }
            let line = headers.components(separatedBy: "\r\n")[0].split(separator: " ")
            let route = line.count == 3 ? String(line[1]).components(separatedBy: "?")[0] : ""
            let file = route == "/" ? "index.html" : String(route.dropFirst())
            let types = ["html":"text/html", "js":"application/javascript", "css":"text/css", "svg":"image/svg+xml",
                         "rgbe":"application/octet-stream", "webp":"image/webp", "mp3":"audio/mpeg", "txt":"text/plain", "json":"application/json", "png":"image/png"]
            let url = self.root.appendingPathComponent(file)
            let valid = line.first == "GET" && route.hasPrefix("/") && file.range(of: "^[A-Za-z0-9_-]+[.][A-Za-z0-9]+$", options: .regularExpression) != nil
            let mime = types[url.pathExtension]
            let body = valid && mime != nil ? try? Data(contentsOf: url, options: .mappedIfSafe) : nil
            let header = "HTTP/1.1 " + (body == nil ? "404 Not Found" : "200 OK") + "\r\nContent-Type: " + (mime ?? "text/plain") +
                "\r\nContent-Length: " + String(body?.count ?? 0) + "\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n"
            connection.send(content: Data(header.utf8) + (body ?? Data()), completion: .contentProcessed { _ in connection.cancel() })
        }
    }
}

final class Game: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    var window: NSWindow!
    var web: WKWebView!
    var host: AssetHost?
    let checking = CommandLine.arguments.contains("--host-check")
    let port: UInt16 = 42816
    var result: Int32 = 0
    var checkReport: String?
    var checkDownload: URL?
    var downloadChecked = false
    func finishCheckIfReady() {
        if let report = checkReport, downloadChecked {
            print(report + "; native JSON download verified")
            NSApp.terminate(nil)
        }
    }
    @objc func goBack(_ sender: Any?) { if web.canGoBack { web.goBack() } }
    func installMenus() {
        let bar = NSMenu()
        func menu(_ title: String) -> NSMenu {
            let item = NSMenuItem()
            item.title = title
            bar.addItem(item)
            let submenu = NSMenu(title: title)
            item.submenu = submenu
            return submenu
        }
        let appMenu = menu("Gravehook")
        appMenu.addItem(withTitle: "Quit Gravehook", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = menu("Edit")
        for (title, action, key) in [("Cut","cut:","x"),("Copy","copy:","c"),("Paste","paste:","v"),("Select All","selectAll:","a")] {
            edit.addItem(withTitle: title, action: Selector(action), keyEquivalent: key)
        }
        let navigate = menu("Navigate")
        let back = navigate.addItem(withTitle: "Back to Previous Page", action: #selector(goBack(_:)), keyEquivalent: "[")
        back.target = self
        NSApp.mainMenu = bar
    }
    func applicationDidFinishLaunching(_ notification: Notification) {
        if !checking { installMenus() }
        let config = WKWebViewConfiguration()
        if checking { config.websiteDataStore = WKWebsiteDataStore(forIdentifier: UUID(uuidString: "A0E444FF-B5AD-4805-9CD0-A18D34874F9B")!) }
        web = WKWebView(frame: .zero, configuration: config)
        web.uiDelegate = self
        web.navigationDelegate = self
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1024, height: 768),
                          styleMask: [.titled, .resizable, .closable, .miniaturizable], backing: .buffered, defer: false)
        window.title = "Gravehook"
        window.contentView = web
        window.center()
        if !checking { window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true) }
        do {
            let root = Bundle.main.resourceURL!.appendingPathComponent("site")
            let server = try AssetHost(root: root, port: port)
            host = server
            server.start(ready: { self.web.load(URLRequest(url: URL(string: "http://127.0.0.1:\(self.port)/")!)) },
                         failure: { self.fail("The local game server could not start. " + $0) })
            if checking { DispatchQueue.main.asyncAfter(deadline: .now() + 45) { self.fail("Desktop verification timed out") } }
        } catch { fail(error.localizedDescription) }
    }
    func fail(_ message: String) {
        FileHandle.standardError.write(Data((message + "\n").utf8))
        if !checking {
            let alert = NSAlert()
            alert.messageText = "Gravehook could not open"
            alert.informativeText = message
            alert.runModal()
        }
        result = 1
        NSApp.terminate(nil)
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        if action.shouldPerformDownload, url?.absoluteString.hasPrefix("blob:http://127.0.0.1:\(port)/") == true {
            decisionHandler(.download)
            return
        }
        decisionHandler(url?.host == "127.0.0.1" && url?.port == Int(port) ? .allow : .cancel)
    }
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        if checking {
            let file = FileManager.default.temporaryDirectory.appendingPathComponent("gravehook-check-" + UUID().uuidString + ".json")
            checkDownload = file
            completionHandler(file)
            return
        }
        let panel = NSSavePanel()
        panel.nameFieldStringValue = "gravehook-save.json"
        panel.allowedContentTypes = [.json]
        panel.beginSheetModal(for: window) { result in completionHandler(result == .OK ? panel.url : nil) }
    }
    func downloadDidFinish(_ download: WKDownload) {
        guard checking, let file = checkDownload else { return }
        do {
            let data = try Data(contentsOf: file)
            let record = try JSONSerialization.jsonObject(with: data) as? [String: Any]
            guard record?["schemaVersion"] as? Int == 3 else { fail("Native export omitted the profile"); return }
            try FileManager.default.removeItem(at: file)
            downloadChecked = true
            finishCheckIfReady()
        } catch { fail(error.localizedDescription) }
    }
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.json]
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = false
        panel.beginSheetModal(for: window) { result in completionHandler(result == .OK ? panel.urls : nil) }
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard checking else { return }
        web.callAsyncJavaScript("""
            for (let i=0; i<300 && !window.gravehookDive; i++) await new Promise(r=>setTimeout(r,100));
            if (!window.gravehookDive) throw Error(document.querySelector('#dive-hint').textContent);
            const canvas=document.querySelector('#dive-stage canvas');
            for(let i=0;i<100 && !canvas?.dataset.lightingReady;i++) await new Promise(r=>setTimeout(r,50));
            if(!canvas?.dataset.lightingReady || canvas.dataset.lightingError || canvas.dataset.lightingAssetError)
                throw Error('Offline lighting failed '+JSON.stringify(canvas?.dataset));
            const probe=await fetch('./cavern-env.rgbe');
            if(!probe.ok || (await probe.arrayBuffer()).byteLength!==174764) throw Error('Missing offline radiance probe');
            const store=(await import('./profile-store.js')).createProfileStore();
            const {profile}=await store.load();
            const saved=await store.save(profile,{...profile,settings:{...profile.settings,toggle:!profile.settings.toggle}});
            if ((await store.peek()).revision!==saved.revision) throw Error('Desktop checkpoint did not survive reopen');
            const check=await fetch('./breach.mp3'); if(!check.ok) throw Error('Missing packaged audio');
            const exportButton=document.querySelector('#save-files [data-export]');
            if (!exportButton) throw Error('Save export control unavailable');
            for(let i=0;i<100 && exportButton.disabled;i++) await new Promise(r=>setTimeout(r,50));
            exportButton.click();
            return 'Phaser loaded offline ('+canvas.dataset.lighting+'); IndexedDB revision '+profile.revision+' -> '+saved.revision;
            """, arguments: [:], in: nil, in: .page) { response in
                switch response {
                case .success(let report): self.checkReport = String(describing: report); self.finishCheckIfReady()
                case .failure(let error): self.fail(error.localizedDescription)
                }
            }
    }
    func applicationWillTerminate(_ notification: Notification) { host?.listener.cancel() }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

let app = NSApplication.shared
let game = Game()
app.setActivationPolicy(game.checking ? .accessory : .regular)
app.delegate = game
app.run()
exit(game.result)
