import Foundation
import ArgumentParser

struct MacuseHelper: ParsableCommand {
    static let configuration = CommandConfiguration(
        commandName: "macuse-helper",
        abstract: "Swift helper for macuse-mcp — mouse control, accessibility, screenshots",
        subcommands: [
            MouseClick.self,
            MouseMove.self,
            MouseDrag.self,
            MouseScroll.self,
            MousePosition.self,
            AccessibilityTreeCmd.self,
            ScreenInfoCmd.self,
        ]
    )
}

// MARK: - JSON helpers

func parseJSON(_ string: String) -> [String: Any] {
    guard let data = string.data(using: .utf8),
          let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    else { return [:] }
    return json
}

func outputJSON(_ dict: [String: Any]) {
    if let data = try? JSONSerialization.data(withJSONObject: dict, options: [.sortedKeys]),
       let str = String(data: data, encoding: .utf8) {
        print(str)
    }
}

func outputJSONArray(_ arr: [[String: Any]]) {
    if let data = try? JSONSerialization.data(withJSONObject: arr, options: [.sortedKeys]),
       let str = String(data: data, encoding: .utf8) {
        print(str)
    }
}

MacuseHelper.main()
