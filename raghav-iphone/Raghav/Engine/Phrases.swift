import Foundation

/// Cuts what the phone hears into sentences, so each one can be acted on while you carry on talking.
struct Phrases {
    static let pause = 1.3
    private(set) var text = ""
    private var changed = Date.distantPast

    /// Takes the latest guess at what is being said. Gives back the previous sentence if the recogniser has started a new one by itself.
    mutating func hear(_ guess: String, at now: Date = Date()) -> String? {
        let new = guess.trimmingCharacters(in: .whitespacesAndNewlines); guard !new.isEmpty, new != text else { return nil }
        let a = Self.words(text), b = Self.words(new), old = text
        text = new; changed = now
        return a.count >= 2 && b.count * 2 <= a.count && a.first != b.first && !a.suffix(b.count).elementsEqual(b) ? old : nil
    }
    /// The sentence, once there has been a pause after it.
    mutating func finished(at now: Date = Date()) -> String? { !text.isEmpty && now.timeIntervalSince(changed) >= Self.pause ? take() : nil }
    mutating func take() -> String? { defer { text = "" }; return text.isEmpty ? nil : text }
    private static func words(_ s: String) -> [String] { s.lowercased().split(whereSeparator: { !$0.isLetter && !$0.isNumber }).map(String.init) }
}
