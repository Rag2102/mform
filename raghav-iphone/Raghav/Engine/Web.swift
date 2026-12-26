import Foundation

struct WebTrouble: Error, CustomStringConvertible { var code = 0, retry = 0.0, description = "" }

/// Reads public web pages. Nothing personal is ever sent: no cookies, no account, only the address or the search words.
enum Web {
    /// Tests swap this for recorded answers.
    static var load: (URLRequest) async throws -> (Data, HTTPURLResponse) = { r in
        let (d, a) = try await session.data(for: r); guard let h = a as? HTTPURLResponse else { throw WebTrouble(description: "no answer") }; return (d, h)
    }
    private static let session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 20; c.timeoutIntervalForResource = 60; c.httpShouldSetCookies = false; c.httpCookieAcceptPolicy = .never
        c.requestCachePolicy = .reloadIgnoringLocalCacheData; c.urlCache = nil; c.httpMaximumConnectionsPerHost = 8
        return URLSession(configuration: c)
    }()
    static let browser = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/140 Safari/537.36"

    static func get(_ address: String, as agent: String = browser, body: [String: Any]? = nil) async throws -> Data {
        guard let u = URL(string: address), u.scheme == "https" else { throw WebTrouble(description: "bad address") }
        var r = URLRequest(url: u); r.setValue(agent, forHTTPHeaderField: "User-Agent"); r.setValue("*/*", forHTTPHeaderField: "Accept")
        if let body { r.httpMethod = "POST"; r.httpBody = JSONText.data(body); r.setValue("application/json", forHTTPHeaderField: "Content-Type") }
        let (d, h) = try await load(r)
        guard (200..<300).contains(h.statusCode) else { throw WebTrouble(code: h.statusCode, retry: Double(h.value(forHTTPHeaderField: "Retry-After") ?? "") ?? 0, description: "HTTP Error \(h.statusCode)") }
        return d
    }
    static func json(_ address: String, body: [String: Any]? = nil) async throws -> J { try J(data: await get(address, body: body)) }
}
