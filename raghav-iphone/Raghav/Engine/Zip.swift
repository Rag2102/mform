import Compression
import Foundation

struct BadZip: Error {}

/// Just enough of the zip format to write a backup and read one back.
enum Zip {
    private static let table: [UInt32] = (0..<256).map { i in (0..<8).reduce(UInt32(i)) { c, _ in c & 1 == 1 ? 0xEDB8_8320 ^ (c >> 1) : c >> 1 } }
    static func crc(_ d: Data) -> UInt32 {
        table.withUnsafeBufferPointer { t in d.withUnsafeBytes { b in var c = ~UInt32(0); for x in b { c = t[Int((c ^ UInt32(x)) & 255)] ^ (c >> 8) }; return ~c } }
    }
    private static func le(_ v: Int, _ n: Int) -> [UInt8] { (0..<n).map { UInt8(truncatingIfNeeded: v >> (8 * $0)) } }

    /// Writes the files one at a time, so a backup with many photos doesn't need much memory.
    static func write(to url: URL, _ files: [(name: String, load: () throws -> Data)]) throws {
        FileManager.default.createFile(atPath: url.path, contents: nil)
        let out = try FileHandle(forWritingTo: url); defer { try? out.close() }
        let now = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: Date())
        let time = now.hour! << 11 | now.minute! << 5 | now.second! / 2, date = (now.year! - 1980) << 9 | now.month! << 5 | now.day!
        var index = Data(), at = 0
        for f in files {
            try autoreleasepool {
                let body = try f.load(), name = Data(f.name.utf8)
                let about = le(20, 2) + le(0x0800, 2) + le(0, 2) + le(time, 2) + le(date, 2) + le(Int(crc(body)), 4) + le(body.count, 4) + le(body.count, 4) + le(name.count, 2) + le(0, 2)
                try out.write(contentsOf: Data([0x50, 0x4b, 3, 4] + about) + name); try out.write(contentsOf: body)
                index += Data([0x50, 0x4b, 1, 2] + le(20, 2) + about + le(0, 2) + le(0, 2) + le(0, 2) + le(0, 4) + le(at, 4)) + name
                at += 30 + name.count + body.count
            }
            if at > 0xF000_0000 || files.count > 60000 { throw BadZip() }
        }
        try out.write(contentsOf: index + Data([0x50, 0x4b, 5, 6] + le(0, 4) + le(files.count, 2) + le(files.count, 2) + le(index.count, 4) + le(at, 4) + le(0, 2)))
    }

    struct Entry { let name: String, method: Int, crc: UInt32, packed: Int, size: Int, at: Int, locked: Bool }

    static func list(_ raw: Data) throws -> [Entry] {
        let d = raw.startIndex == 0 ? raw : Data(raw), n = d.count
        func num(_ at: Int, _ k: Int) throws -> Int { guard at >= 0, at + k <= n else { throw BadZip() }; return (0..<k).reduce(0) { $0 | Int(d[at + $1]) << (8 * $1) } }
        guard n >= 22, let end = stride(from: n - 22, through: max(0, n - 22 - 65535), by: -1).first(where: { d[$0] == 0x50 && d[$0 + 1] == 0x4b && d[$0 + 2] == 5 && d[$0 + 3] == 6 }) else { throw BadZip() }
        var at = try num(end + 16, 4), out = [Entry]()
        for _ in 0..<(try num(end + 10, 2)) {
            guard try num(at, 4) == 0x0201_4b50 else { throw BadZip() }
            let len = try num(at + 28, 2); guard at + 46 + len <= n else { throw BadZip() }
            out.append(Entry(name: String(decoding: d[(at + 46)..<(at + 46 + len)], as: UTF8.self), method: try num(at + 10, 2), crc: UInt32(try num(at + 16, 4)), packed: try num(at + 20, 4), size: try num(at + 24, 4), at: try num(at + 42, 4), locked: try num(at + 8, 2) & 1 == 1))
            at += 46 + len + (try num(at + 30, 2)) + (try num(at + 32, 2))
        }
        return out
    }
    static func read(_ raw: Data, _ e: Entry) throws -> Data {
        let d = raw.startIndex == 0 ? raw : Data(raw), n = d.count
        guard !e.locked, e.at + 30 <= n, d[e.at] == 0x50, d[e.at + 1] == 0x4b, d[e.at + 2] == 3, d[e.at + 3] == 4 else { throw BadZip() }
        let from = e.at + 30 + Int(d[e.at + 26]) + Int(d[e.at + 27]) << 8 + Int(d[e.at + 28]) + Int(d[e.at + 29]) << 8
        guard from + e.packed <= n else { throw BadZip() }
        let packed = Data(d[from..<(from + e.packed)]); var out: Data
        switch e.method {
        case 0: out = packed
        case 8:
            out = Data(count: e.size + 1)
            let got = out.withUnsafeMutableBytes { o in packed.withUnsafeBytes { p in p.count == 0 ? 0 : compression_decode_buffer(o.bindMemory(to: UInt8.self).baseAddress!, e.size + 1, p.bindMemory(to: UInt8.self).baseAddress!, p.count, nil, COMPRESSION_ZLIB) } }
            out = Data(out.prefix(got))
        default: throw BadZip()
        }
        guard out.count == e.size, crc(out) == e.crc else { throw BadZip() }
        return out
    }
}
