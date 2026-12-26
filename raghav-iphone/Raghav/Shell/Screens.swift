import WebKit

/// Gives the screens to the web view straight from inside the app. Nothing outside the app can reach them or your data.
final class Screens: NSObject, WKURLSchemeHandler {
    static let scheme = "raghav", home = URL(string: "raghav://app/")!
    /// Only the app's own files may run, and the only pictures allowed in are the wallpapers' and bucket list's from Wikimedia.
    static let rules = "default-src 'none'; script-src raghav:; style-src raghav: 'unsafe-inline'; connect-src raghav:; font-src raghav:; img-src raghav: data: blob: https://thumb.wikimedia.org https://upload.wikimedia.org; form-action 'none'; base-uri 'none'; frame-ancestors 'none'"
    private let engine: Engine
    private var waiting = Set<ObjectIdentifier>()
    init(_ engine: Engine) { self.engine = engine }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let id = ObjectIdentifier(task), r = task.request; waiting.insert(id)
        Task { @MainActor in
            let url = r.url!, app = r.value(forHTTPHeaderField: "X-App") == "raghav"
            let body = r.value(forHTTPHeaderField: "X-Parts").flatMap(engine.store.takeParts) ?? r.httpBody ?? r.httpBodyStream.map(Self.read) ?? Data()
            let a = url.host == "app" ? await engine.answer(r.httpMethod ?? "GET", url.path.isEmpty ? "/" : url.path, app: app, body: body) : Engine.Reply(code: 404)
            guard waiting.remove(id) != nil else { return }  // the screen stopped waiting for it
            let head = ["Content-Type": a.type, "Content-Length": String(a.body.count), "Cache-Control": a.keep ? "private, max-age=31536000, immutable" : "no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": Self.rules, "Referrer-Policy": "no-referrer"]
            task.didReceive(HTTPURLResponse(url: url, statusCode: a.code, httpVersion: "HTTP/1.1", headerFields: head)!); task.didReceive(a.body); task.didFinish()
        }
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) { waiting.remove(ObjectIdentifier(task)) }

    private static func read(_ s: InputStream) -> Data {
        s.open(); defer { s.close() }
        var out = Data(), buf = [UInt8](repeating: 0, count: 1 << 16)
        while case let n = s.read(&buf, maxLength: buf.count), n > 0 { out.append(buf, count: n) }
        return out
    }
}
