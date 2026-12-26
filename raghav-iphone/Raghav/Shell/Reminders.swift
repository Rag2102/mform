import UserNotifications

/// Reminders the iPhone or Mac keeps by itself, so they arrive even when the app is closed.
@MainActor final class Reminders: NSObject, UNUserNotificationCenterDelegate {
    /// Called with the link and the section when you press a reminder.
    var open: (String, String) -> Void = { _, _ in }
    private let center = UNUserNotificationCenter.current(); private var turn = 0
    override init() { super.init(); center.delegate = self }

    /// "granted", "denied" or "default" (not asked yet), the words the screens use.
    func status() async -> String {
        switch await center.notificationSettings().authorizationStatus { case .authorized, .provisional, .ephemeral: "granted"; case .denied: "denied"; default: "default" }
    }
    func ask() async -> String { _ = try? await center.requestAuthorization(options: [.alert, .sound]); return await status() }

    /// Replaces everything that was planned. They hold 64 at most, so the soonest 60 are kept and the rest follow later.
    func plan(_ list: [J]) async {
        turn += 1; let mine = turn; guard await status() == "granted", mine == turn else { return }
        center.removeAllPendingNotificationRequests()
        for r in list.prefix(60) {
            let p = r["at"].str.split(whereSeparator: { !$0.isNumber }).compactMap { Int($0) }, now = r["now"].yes; guard now || p.count == 5 else { continue }
            let c = UNMutableNotificationContent(); c.title = r["title"].str; c.body = r["body"].str; c.userInfo = ["link": r["link"].str, "tab": r["tab"].str]; c.threadIdentifier = r["tab"].str
            if r["quiet"].yes { c.interruptionLevel = .passive } else { c.sound = .default }
            let when: UNNotificationTrigger = now ? UNTimeIntervalNotificationTrigger(timeInterval: 1, repeats: false) : UNCalendarNotificationTrigger(dateMatching: DateComponents(year: p[0], month: p[1], day: p[2], hour: p[3], minute: p[4]), repeats: false)
            try? await center.add(UNNotificationRequest(identifier: r["id"].str, content: c, trigger: when)); guard mine == turn else { return }
        }
    }
    func planned() async -> [String] { await center.pendingNotificationRequests().map { "\($0.identifier): \($0.content.title)" } }

    nonisolated func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification) async -> UNNotificationPresentationOptions { n.request.content.sound == nil ? [.list] : [.banner, .list, .sound] }
    nonisolated func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse) async {
        let i = r.notification.request.content.userInfo, link = i["link"] as? String ?? "", tab = i["tab"] as? String ?? ""; await MainActor.run { open(link, tab) }
    }
}
