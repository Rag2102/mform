import AVFoundation
import Speech

/// Listens through the microphone and passes on each sentence as soon as it's finished.
/// Speech is turned into text on the device whenever it can do that for Indian English. The iPhone app and the Mac app share this.
@MainActor final class Listener {
    /// Called with "part" or "final" and the words, "start" and the microphone's name, "level" and how loud it is from 0 to 1, "error" or "end".
    var tell: (String, String) -> Void = { _, _ in }
    private let engine = AVAudioEngine(), maker = SFSpeechRecognizer(locale: Locale(identifier: "en-IN"))
    private let feed = Feed()
    private var task: SFSpeechRecognitionTask?, phrases = Phrases(), clock: Timer?, round = 0, session = 0, on = false, ending = false, quick = 0, began = Date()
    private var watchers = [NSObjectProtocol](), names = [String]()
    private static let hints = ["hackathon", "Devfolio", "Unstop", "class test", "rupees", "chai", "metro", "auto", "assignment", "IPL", "BBL", "WPL", "SA20", "India match", "push ups", "planks", "bucket list", "habit"]

    /// The sound goes to whichever request is current. The microphone runs on its own thread, so this is guarded.
    private final class Feed: @unchecked Sendable {
        private let lock = NSLock(); private var request: SFSpeechAudioBufferRecognitionRequest?
        func set(_ r: SFSpeechAudioBufferRecognitionRequest?) { lock.withLock { request?.endAudio(); request = r } }
        private var said = Date.distantPast, loud: Float = 0
        /// Passes the sound on, and says how loud it was about ten times a second.
        func add(_ b: AVAudioPCMBuffer, _ tell: (Float) -> Void) {
            let v = Listener.loudness(b), due: Float? = lock.withLock {
                request?.append(b); loud = max(loud, v); let t = Date(); guard t.timeIntervalSince(said) > 0.09 else { return nil }
                said = t; defer { loud = 0 }; return loud
            }
            if let due { tell(due) }
        }
    }
    /// 0 for no sound at all, 0.01 for a quiet room, and up to 1 for a loud voice.
    nonisolated static func loudness(_ b: AVAudioPCMBuffer) -> Float {
        guard let all = b.floatChannelData, b.frameLength > 0 else { return 0 }; var most: Float = 0
        for c in 0..<Int(b.format.channelCount) { var sum: Float = 0; let step = b.stride; for i in 0..<Int(b.frameLength) { let x = all[c][i * step]; sum += x * x }; most = max(most, (sum / Float(b.frameLength)).squareRoot()) }
        return most < 0.00002 ? 0 : min(1, max(0.01, (20 * log10(most) + 52) / 36))
    }
    /// What the microphone in use is called.
    private static var micName: String {
        #if os(iOS)
        AVAudioSession.sharedInstance().currentRoute.inputs.first?.portName ?? ""
        #else
        AVCaptureDevice.default(for: .audio)?.localizedName ?? ""
        #endif
    }

    func start(_ names: [String] = []) async {
        drop(); self.names = names; session += 1; let mine = session
        guard await withCheckedContinuation({ c in SFSpeechRecognizer.requestAuthorization { c.resume(returning: $0 == .authorized) } }), await Self.mayRecord() else { if mine == session { tell("error", "not-allowed") }; return }
        guard mine == session else { return }
        guard let maker else { return tell("error", "language-not-supported") }
        guard maker.isAvailable else { return tell("error", "network") }
        do {
            #if os(iOS)
            let s = AVAudioSession.sharedInstance()
            try s.setCategory(.playAndRecord, mode: .default, options: [.duckOthers, .defaultToSpeaker, .allowBluetoothHFP]); try s.setActive(true, options: .notifyOthersOnDeactivation)
            #endif
            let mic = engine.inputNode, format = mic.outputFormat(forBus: 0); guard format.sampleRate > 0, format.channelCount > 0 else { throw CancellationError() }
            connect(mic, format)
            on = true; ending = false; quick = 0; next(maker); engine.prepare(); try engine.start()
        } catch { drop(); return tell("error", "audio-capture") }
        clock = Timer.scheduledTimer(withTimeInterval: 0.2, repeats: true) { [weak self] _ in Task { @MainActor in self?.check() } }
        // A phone call, Siri, or headphones coming and going ends this turn cleanly. The screen starts another if you're still talking.
        #if os(iOS)
        let breaks = [AVAudioSession.interruptionNotification, Notification.Name.AVAudioEngineConfigurationChange]
        #else
        let breaks = [Notification.Name.AVAudioEngineConfigurationChange]
        #endif
        for n in breaks { watchers.append(NotificationCenter.default.addObserver(forName: n, object: nil, queue: .main) { [weak self] _ in Task { @MainActor in self?.changed() } }) }
        tell("start", Self.micName)
    }
    private static func mayRecord() async -> Bool { await withCheckedContinuation { c in AVAudioApplication.requestRecordPermission { c.resume(returning: $0) } } }
    /// Outside the main actor on purpose: the microphone calls this on its own thread.
    private nonisolated static func connect(_ mic: AVAudioInputNode, _ format: AVAudioFormat, _ feed: Feed, _ loud: @escaping @Sendable (Float) -> Void) { mic.removeTap(onBus: 0); mic.installTap(onBus: 0, bufferSize: 2048, format: format) { b, _ in feed.add(b, loud) } }
    private func connect(_ mic: AVAudioInputNode, _ format: AVAudioFormat) { Self.connect(mic, format, feed) { [weak self] v in Task { @MainActor in if let self, self.on, !self.ending { self.tell("level", String(format: "%.2f", v)) } } } }

    /// Starts a fresh sentence. The microphone stays on, so nothing said in between is lost.
    private func next(_ maker: SFSpeechRecognizer) {
        round += 1; let mine = round, r = SFSpeechAudioBufferRecognitionRequest(); r.shouldReportPartialResults = true; r.taskHint = .dictation; r.addsPunctuation = false; r.contextualStrings = Self.hints + names
        r.requiresOnDeviceRecognition = maker.supportsOnDeviceRecognition
        task?.cancel(); feed.set(r); began = Date()
        task = maker.recognitionTask(with: r) { [weak self] result, error in
            let words = result?.bestTranscription.formattedString, done = result?.isFinal ?? false, code = (error as NSError?)?.code
            Task { @MainActor in self?.got(mine, words, done, code) }
        }
    }
    private func got(_ from: Int, _ words: String?, _ done: Bool, _ code: Int?) {
        guard on, from == round else { return }
        if let words { if let before = phrases.hear(words) { tell("final", before) }; if !phrases.text.isEmpty { tell("part", phrases.text) } }
        guard done || code != nil else { return }
        if let t = phrases.take() { tell("final", t) }
        if ending { return close() }
        if code == 201 { drop(); return tell("error", "service-not-allowed") }  // Siri and Dictation are switched off
        quick = Date().timeIntervalSince(began) < 0.4 ? quick + 1 : 0; if quick > 4 { drop(); return tell("error", "network") }
        if let maker { next(maker) }
    }
    private func check() { if on, !ending, let maker, let t = phrases.finished() { tell("final", t); next(maker) } }

    /// Lets the last words arrive, then ends.
    func stop() {
        guard on, !ending else { if !on { session += 1; tell("end", "") }; return }
        ending = true; engine.stop(); feed.set(nil); let mine = round
        DispatchQueue.main.asyncAfter(deadline: .now() + (phrases.text.isEmpty ? 0.6 : 1.5)) { [weak self] in if let self, on, round == mine { close() } }
    }
    /// Bluetooth headphones change over just after a Mac starts listening, so there it carries on with the new microphone.
    private func changed() {
        #if os(macOS)
        let mic = engine.inputNode, format = mic.outputFormat(forBus: 0)
        if on, !ending, format.sampleRate > 0, format.channelCount > 0 { engine.stop(); connect(mic, format); engine.prepare(); if (try? engine.start()) != nil { return } }
        #endif
        close()
    }
    private func close() { guard on else { return }; if let t = phrases.take() { tell("final", t) }; drop(); tell("end", "") }
    /// Stops at once and forgets what was half said.
    func drop() {
        session += 1; round += 1; clock?.invalidate(); clock = nil; watchers.forEach(NotificationCenter.default.removeObserver); watchers = []; _ = phrases.take()
        guard on else { return }
        on = false; ending = false; engine.stop(); engine.inputNode.removeTap(onBus: 0); feed.set(nil); task?.cancel(); task = nil
        Self.release()
    }
}

extension Listener {
    /// Lets other apps' sound come back to full. A Mac doesn't lower it in the first place.
    static func release() {
        #if os(iOS)
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        #endif
    }
}

/// Says answers and workout cues out loud, in an Indian English voice.
@MainActor final class Speaker: NSObject, AVSpeechSynthesizerDelegate {
    var done: (Int) -> Void = { _ in }
    private let voice = AVSpeechSynthesizer(); private var ids = [ObjectIdentifier: Int]()
    override init() { super.init(); voice.delegate = self }

    func say(_ text: String, _ id: Int) {
        #if os(iOS)
        let s = AVAudioSession.sharedInstance(); try? s.setCategory(.playback, mode: .spokenAudio, options: .duckOthers); try? s.setActive(true)
        #endif
        let u = AVSpeechUtterance(string: text), all = AVSpeechSynthesisVoice.speechVoices().filter { $0.language == "en-IN" }
        u.voice = all.max { $0.quality.rawValue < $1.quality.rawValue } ?? AVSpeechSynthesisVoice(language: "en-IN"); ids[ObjectIdentifier(u)] = id; voice.speak(u)
    }
    func quiet() { voice.stopSpeaking(at: .immediate) }
    private func ended(_ u: ObjectIdentifier) {
        guard let id = ids.removeValue(forKey: u) else { return }
        if ids.isEmpty { Listener.release() }
        done(id)
    }
    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) { let k = ObjectIdentifier(u); Task { @MainActor in ended(k) } }
    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didCancel u: AVSpeechUtterance) { let k = ObjectIdentifier(u); Task { @MainActor in ended(k) } }
}
