import Foundation
#if canImport(ActivityKit)
import ActivityKit

/// Dynamic Island / Lock Screen Live Activity attributes for Initial SMART 368G.
/// Add this file to both the App target and your Widget Extension target in Xcode.
@available(iOS 16.1, *)
struct RidingActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var speedKmh: Int
        var tripKm: Double
        var connectedToBike: Bool
        var warningCount: Int
    }

    var bikeModel: String
    var riderName: String
}
#endif
