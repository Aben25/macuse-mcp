import Foundation
import AppKit
import ArgumentParser

struct ScreenInfoCmd: ParsableCommand {
    static let configuration = CommandConfiguration(
        commandName: "screen-info",
        abstract: "Get information about connected displays"
    )

    func run() throws {
        var screens: [[String: Any]] = []

        for (i, screen) in NSScreen.screens.enumerated() {
            let frame = screen.frame
            let visibleFrame = screen.visibleFrame

            var info: [String: Any] = [
                "id": i,
                "width": frame.size.width,
                "height": frame.size.height,
                "scaleFactor": screen.backingScaleFactor,
                "isMain": (screen == NSScreen.main),
                "position": ["x": frame.origin.x, "y": frame.origin.y],
                "visibleFrame": [
                    "x": visibleFrame.origin.x,
                    "y": visibleFrame.origin.y,
                    "width": visibleFrame.size.width,
                    "height": visibleFrame.size.height,
                ],
            ]

            if let name = screen.localizedName as String? {
                info["name"] = name
            }

            screens.append(info)
        }

        outputJSONArray(screens)
    }
}
