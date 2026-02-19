import Foundation
import ApplicationServices
import AppKit
import ArgumentParser

struct AccessibilityTreeCmd: ParsableCommand {
    static let configuration = CommandConfiguration(
        commandName: "accessibility-tree",
        abstract: "Dump the accessibility tree for an application window"
    )

    @Argument(help: "JSON arguments: {app, maxDepth, windowIndex}")
    var jsonArgs: String = "{}"

    func run() throws {
        let args = parseJSON(jsonArgs)
        let appName = args["app"] as? String ?? ""
        let maxDepth = args["maxDepth"] as? Int ?? 3
        let windowIndex = args["windowIndex"] as? Int ?? 0

        guard let runningApp = NSWorkspace.shared.runningApplications.first(where: { $0.localizedName == appName }) else {
            outputJSON(["error": "Application '\(appName)' not found"])
            return
        }

        let pid = runningApp.processIdentifier
        let appElement = AXUIElementCreateApplication(pid)

        // Get windows
        var windowsRef: CFTypeRef?
        let windowResult = AXUIElementCopyAttributeValue(appElement, kAXWindowsAttribute as CFString, &windowsRef)
        guard windowResult == .success,
              let windows = windowsRef as? [AXUIElement],
              windowIndex < windows.count
        else {
            outputJSON(["error": "Could not get window at index \(windowIndex)"])
            return
        }

        let window = windows[windowIndex]
        let tree = dumpElement(window, depth: maxDepth)

        if let data = try? JSONSerialization.data(withJSONObject: tree, options: [.sortedKeys]),
           let str = String(data: data, encoding: .utf8) {
            print(str)
        }
    }

    func dumpElement(_ element: AXUIElement, depth: Int) -> [String: Any] {
        var result: [String: Any] = [:]

        result["role"] = getStringAttribute(element, kAXRoleAttribute) ?? "unknown"
        result["title"] = getStringAttribute(element, kAXTitleAttribute) ?? ""
        result["description"] = getStringAttribute(element, kAXDescriptionAttribute) ?? ""

        // Value
        var valueRef: CFTypeRef?
        if AXUIElementCopyAttributeValue(element, kAXValueAttribute as CFString, &valueRef) == .success {
            if let strVal = valueRef as? String {
                result["value"] = strVal
            } else if let numVal = valueRef as? NSNumber {
                result["value"] = numVal
            } else {
                result["value"] = NSNull()
            }
        } else {
            result["value"] = NSNull()
        }

        // Position
        var posRef: CFTypeRef?
        if AXUIElementCopyAttributeValue(element, kAXPositionAttribute as CFString, &posRef) == .success {
            var point = CGPoint.zero
            if AXValueGetValue(posRef as! AXValue, .cgPoint, &point) {
                result["position"] = ["x": point.x, "y": point.y]
            }
        }

        // Size
        var sizeRef: CFTypeRef?
        if AXUIElementCopyAttributeValue(element, kAXSizeAttribute as CFString, &sizeRef) == .success {
            var size = CGSize.zero
            if AXValueGetValue(sizeRef as! AXValue, .cgSize, &size) {
                result["size"] = ["width": size.width, "height": size.height]
            }
        }

        // Enabled
        var enabledRef: CFTypeRef?
        if AXUIElementCopyAttributeValue(element, kAXEnabledAttribute as CFString, &enabledRef) == .success {
            result["enabled"] = (enabledRef as? Bool) ?? true
        } else {
            result["enabled"] = true
        }

        // Actions
        var actionsRef: CFArray?
        if AXUIElementCopyActionNames(element, &actionsRef) == .success, let actions = actionsRef as? [String] {
            result["actions"] = actions
        }

        // Children (if depth allows)
        if depth > 1 {
            var childrenRef: CFTypeRef?
            if AXUIElementCopyAttributeValue(element, kAXChildrenAttribute as CFString, &childrenRef) == .success,
               let children = childrenRef as? [AXUIElement] {
                var childArray: [[String: Any]] = []
                for (_, child) in children.prefix(50).enumerated() {
                    let childDict = dumpElement(child, depth: depth - 1)
                    childArray.append(childDict)
                }
                if !childArray.isEmpty {
                    result["children"] = childArray
                }
            }
        }

        return result
    }

    func getStringAttribute(_ element: AXUIElement, _ attribute: String) -> String? {
        var ref: CFTypeRef?
        guard AXUIElementCopyAttributeValue(element, attribute as CFString, &ref) == .success else { return nil }
        return ref as? String
    }
}
