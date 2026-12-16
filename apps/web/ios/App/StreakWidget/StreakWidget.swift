import SwiftUI
import WidgetKit

// The Home Screen widget: streak, today's result, and this week (Sunday to Saturday).
// The app writes the data (apps/web/src/widget.ts) into the shared app group;
// the widget rolls it over by itself at midnight.

let appGroup = "group.com.fiveasidelink.app"
let widgetKey = "widget"

struct WidgetDay: Codable, Hashable {
    let date: String
    /// Stars for a win (1-3), 0 for a loss, nil if not played.
    let stars: Int?
}

struct SavedData: Codable {
    let date: String
    let streak: Int
    let best: Int
    let today: Int?
    /// Today's result as in the share text, e.g. "⭐⭐⭐ 🎯" (missing in older saves).
    let line: String?
    let days: [WidgetDay]
}

struct StreakEntry: TimelineEntry {
    let date: Date
    let streak: Int
    let best: Int
    let today: Int?
    let line: String?
    let days: [WidgetDay]
}

private let dayFormat: DateFormatter = {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.timeZone = .current
    f.dateFormat = "yyyy-MM-dd"
    return f
}()

func loadSaved() -> SavedData? {
    guard let json = UserDefaults(suiteName: appGroup)?.string(forKey: widgetKey),
          let data = json.data(using: .utf8) else { return nil }
    return try? JSONDecoder().decode(SavedData.self, from: data)
}

/// The week (Sunday to Saturday) that holds `today`, filled from what was saved.
func week(holding today: Date, from saved: [WidgetDay]) -> [WidgetDay] {
    var cal = Calendar(identifier: .gregorian)
    cal.timeZone = .current
    var byDate: [String: Int?] = [:]
    for d in saved { byDate[d.date] = d.stars }
    let back = cal.component(.weekday, from: today) - 1 // Sunday = 1
    let sunday = cal.date(byAdding: .day, value: -back, to: today) ?? today
    return (0..<7).map { i in
        let day = cal.date(byAdding: .day, value: i, to: sunday) ?? sunday
        let key = dayFormat.string(from: day)
        return WidgetDay(date: key, stars: byDate[key] ?? nil)
    }
}

/// What to show at `now`. A day after the save, the streak only holds if
/// that day was won; later than that, it is over.
func makeEntry(at now: Date, saved: SavedData?) -> StreakEntry {
    let cal = Calendar.current
    let today = cal.startOfDay(for: now)
    guard let saved, let savedDay = dayFormat.date(from: saved.date) else {
        return StreakEntry(date: now, streak: 0, best: 0, today: nil, line: nil, days: week(holding: today, from: []))
    }
    let gap = cal.dateComponents([.day], from: cal.startOfDay(for: savedDay), to: today).day ?? 0
    if gap <= 0 {
        return StreakEntry(date: now, streak: saved.streak, best: saved.best, today: saved.today,
                           line: saved.line, days: week(holding: today, from: saved.days))
    }
    let holds = gap == 1 && (saved.today ?? 0) > 0
    return StreakEntry(date: now, streak: holds ? saved.streak : 0, best: saved.best, today: nil,
                       line: nil, days: week(holding: today, from: saved.days))
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> StreakEntry {
        let today = Calendar.current.startOfDay(for: Date())
        let todayKey = dayFormat.string(from: today)
        let days = week(holding: today, from: []).map { d in
            WidgetDay(date: d.date, stars: d.date < todayKey ? 3 : nil)
        }
        return StreakEntry(date: Date(), streak: 12, best: 21, today: nil, line: nil, days: days)
    }

    func getSnapshot(in context: Context, completion: @escaping (StreakEntry) -> Void) {
        let saved = loadSaved()
        completion(saved == nil && context.isPreview ? placeholder(in: context) : makeEntry(at: Date(), saved: saved))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<StreakEntry>) -> Void) {
        let now = Date()
        let saved = loadSaved()
        let cal = Calendar.current
        let midnight = cal.date(byAdding: .day, value: 1, to: cal.startOfDay(for: now)) ?? now
        let next = cal.date(byAdding: .day, value: 1, to: midnight) ?? midnight
        let entries = [makeEntry(at: now, saved: saved), makeEntry(at: midnight, saved: saved), makeEntry(at: next, saved: saved)]
        completion(Timeline(entries: entries, policy: .after(next)))
    }
}

extension Color {
    static let navy = Color(red: 15 / 255, green: 20 / 255, blue: 32 / 255)
    static let surface = Color(red: 34 / 255, green: 43 / 255, blue: 61 / 255)
    static let brand = Color(red: 77 / 255, green: 163 / 255, blue: 255 / 255)
    static let muted = Color(red: 154 / 255, green: 166 / 255, blue: 189 / 255)
    static let ink = Color(red: 243 / 255, green: 245 / 255, blue: 249 / 255)
}

extension View {
    @ViewBuilder func widgetBackground() -> some View {
        if #available(iOS 17.0, *) {
            containerBackground(Color.navy, for: .widget)
        } else {
            padding().background(Color.navy)
        }
    }
}

struct StreakNumber: View {
    let entry: StreakEntry
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("STREAK").font(.system(size: 13, weight: .bold)).fontWidth(.condensed).foregroundColor(.muted)
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text("\(entry.streak)")
                    .font(.system(size: 50, weight: .bold)).fontWidth(.condensed)
                    .foregroundColor(.brand).minimumScaleFactor(0.6).lineLimit(1)
                Text("🔥").font(.system(size: 24))
            }
        }
    }
}

struct TodayLine: View {
    let today: Int?
    let line: String?
    var body: some View {
        if let t = today {
            Text("Today: " + (line ?? (t > 0 ? String(repeating: "⭐", count: t) : "🟨🟥")))
                .font(.system(size: 13)).foregroundColor(.ink)
                .lineLimit(1).minimumScaleFactor(0.7)
        } else {
            Text("Puzzle ready ⚽").font(.system(size: 13, weight: .semibold)).foregroundColor(.brand)
        }
    }
}

struct DayDot: View {
    let day: WidgetDay
    let index: Int // 0 = Sunday
    let isToday: Bool
    let isFuture: Bool
    private var letter: String { ["S", "M", "T", "W", "T", "F", "S"][index] }
    var body: some View {
        VStack(spacing: 3) {
            ZStack {
                if let s = day.stars, s > 0 {
                    Circle().fill(Color.brand)
                    Image(systemName: "checkmark").font(.system(size: 10, weight: .bold)).foregroundColor(.navy)
                } else if day.stars == 0 {
                    Circle().fill(Color.surface)
                    Image(systemName: "xmark").font(.system(size: 9, weight: .bold)).foregroundColor(.muted)
                } else if isToday {
                    Circle().strokeBorder(Color.brand, style: StrokeStyle(lineWidth: 2, dash: [3, 2]))
                } else if isFuture {
                    Circle().strokeBorder(Color.surface, style: StrokeStyle(lineWidth: 1.5, dash: [3, 2]))
                } else {
                    Circle().fill(Color.surface)
                }
            }
            .frame(width: 20, height: 20)
            Text(letter)
                .font(.system(size: 10, weight: isToday ? .bold : .regular))
                .foregroundColor(isToday ? .ink : .muted)
                .fixedSize()
                .frame(width: 20)
        }
    }
}

struct StreakView: View {
    @Environment(\.widgetFamily) var family
    let entry: StreakEntry
    private var todayKey: String { dayFormat.string(from: entry.date) }

    var body: some View {
        Group {
            if family == .systemMedium {
                HStack(alignment: .top, spacing: 12) {
                    VStack(alignment: .leading) {
                        StreakNumber(entry: entry)
                        Spacer()
                        Text("Best \(entry.best)").font(.system(size: 13)).foregroundColor(.muted)
                    }
                    VStack(alignment: .leading, spacing: 8) {
                        Text("THIS WEEK").font(.system(size: 13, weight: .bold)).fontWidth(.condensed).foregroundColor(.muted)
                        HStack(spacing: 4) {
                            ForEach(Array(entry.days.enumerated()), id: \.offset) { i, d in
                                DayDot(day: d, index: i, isToday: d.date == todayKey, isFuture: d.date > todayKey)
                            }
                        }
                        .fixedSize()
                        Spacer()
                        TodayLine(today: entry.today, line: entry.line)
                    }
                    .layoutPriority(1)
                }
            } else {
                VStack(alignment: .leading) {
                    StreakNumber(entry: entry)
                    Spacer()
                    TodayLine(today: entry.today, line: entry.line)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .widgetBackground()
    }
}

struct StreakWidget: Widget {
    let kind = "StreakWidget"
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: Provider()) { entry in
            StreakView(entry: entry)
        }
        .configurationDisplayName("Streak")
        .description("Your Five-a-Side Link streak and this week.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

@main
struct FslWidgets: WidgetBundle {
    var body: some Widget {
        StreakWidget()
    }
}
