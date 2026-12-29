import Foundation
#if canImport(AppIntents)
import AppIntents

/// Siri Shortcuts / App Intents for Initial SMART 368G.
@available(iOS 16.0, *)
struct OpenInitialSmartIntent: AppIntent {
    static var title: LocalizedStringResource = "Open Initial SMART 368G"
    static var description = IntentDescription("Launch the Initial SMART 368G dashboard companion app.")
    static var openAppWhenRun: Bool = true

    func perform() async throws -> some IntentResult {
        return .result()
    }
}

@available(iOS 16.0, *)
struct InitialSmartShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: OpenInitialSmartIntent(),
            phrases: [
                "Open \(.applicationName)",
                "Check bike with \(.applicationName)"
            ],
            shortTitle: "Initial SMART 368G",
            systemImageName: "gauge.with.dots.needle.67percent"
        )
    }
}
#endif
