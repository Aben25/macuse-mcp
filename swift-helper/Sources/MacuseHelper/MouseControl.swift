import Foundation
import CoreGraphics
import ArgumentParser

// MARK: - Mouse Click

struct MouseClick: ParsableCommand {
    static let configuration = CommandConfiguration(
        commandName: "mouse-click",
        abstract: "Click the mouse at screen coordinates"
    )

    @Argument(help: "JSON arguments: {x, y, button, clickCount, modifiers}")
    var jsonArgs: String = "{}"

    func run() throws {
        let args = parseJSON(jsonArgs)
        let x = args["x"] as? Double ?? 0
        let y = args["y"] as? Double ?? 0
        let button = args["button"] as? String ?? "left"
        let clickCount = args["clickCount"] as? Int ?? 1
        let modifiers = args["modifiers"] as? [String] ?? []

        let point = CGPoint(x: x, y: y)

        // Compute CGEventFlags from modifiers
        var flags: CGEventFlags = []
        for mod in modifiers {
            switch mod {
            case "command": flags.insert(.maskCommand)
            case "shift": flags.insert(.maskShift)
            case "option": flags.insert(.maskAlternate)
            case "control": flags.insert(.maskControl)
            default: break
            }
        }

        // Determine event types based on button
        let (downType, upType, mouseButton): (CGEventType, CGEventType, CGMouseButton) = {
            switch button {
            case "right": return (.rightMouseDown, .rightMouseUp, .right)
            case "middle": return (.otherMouseDown, .otherMouseUp, .center)
            default: return (.leftMouseDown, .leftMouseUp, .left)
            }
        }()

        // Move to position first
        if let moveEvent = CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: point, mouseButton: .left) {
            moveEvent.post(tap: .cghidEventTap)
            usleep(30_000)
        }

        for i in 0..<clickCount {
            guard let downEvent = CGEvent(mouseEventSource: nil, mouseType: downType, mouseCursorPosition: point, mouseButton: mouseButton) else { continue }
            downEvent.setIntegerValueField(.mouseEventClickState, value: Int64(i + 1))
            if !flags.isEmpty { downEvent.flags = flags }
            downEvent.post(tap: .cghidEventTap)

            usleep(30_000)

            guard let upEvent = CGEvent(mouseEventSource: nil, mouseType: upType, mouseCursorPosition: point, mouseButton: mouseButton) else { continue }
            upEvent.setIntegerValueField(.mouseEventClickState, value: Int64(i + 1))
            if !flags.isEmpty { upEvent.flags = flags }
            upEvent.post(tap: .cghidEventTap)

            if i < clickCount - 1 { usleep(50_000) }
        }

        outputJSON(["clicked": true, "x": x, "y": y, "button": button, "clickCount": clickCount])
    }
}

// MARK: - Mouse Move

struct MouseMove: ParsableCommand {
    static let configuration = CommandConfiguration(
        commandName: "mouse-move",
        abstract: "Move the mouse cursor to coordinates"
    )

    @Argument(help: "JSON arguments: {x, y}")
    var jsonArgs: String = "{}"

    func run() throws {
        let args = parseJSON(jsonArgs)
        let x = args["x"] as? Double ?? 0
        let y = args["y"] as? Double ?? 0
        let point = CGPoint(x: x, y: y)

        if let event = CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: point, mouseButton: .left) {
            event.post(tap: .cghidEventTap)
        }

        outputJSON(["moved": true, "x": x, "y": y])
    }
}

// MARK: - Mouse Drag

struct MouseDrag: ParsableCommand {
    static let configuration = CommandConfiguration(
        commandName: "mouse-drag",
        abstract: "Drag the mouse between two points"
    )

    @Argument(help: "JSON arguments: {startX, startY, endX, endY, button}")
    var jsonArgs: String = "{}"

    func run() throws {
        let args = parseJSON(jsonArgs)
        let startX = args["startX"] as? Double ?? 0
        let startY = args["startY"] as? Double ?? 0
        let endX = args["endX"] as? Double ?? 0
        let endY = args["endY"] as? Double ?? 0
        let button = args["button"] as? String ?? "left"

        let startPoint = CGPoint(x: startX, y: startY)
        let endPoint = CGPoint(x: endX, y: endY)

        let (downType, dragType, upType, mouseButton): (CGEventType, CGEventType, CGEventType, CGMouseButton) = {
            if button == "right" {
                return (.rightMouseDown, .rightMouseDragged, .rightMouseUp, .right)
            }
            return (.leftMouseDown, .leftMouseDragged, .leftMouseUp, .left)
        }()

        // Move to start
        if let moveEvent = CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: startPoint, mouseButton: .left) {
            moveEvent.post(tap: .cghidEventTap)
            usleep(50_000)
        }

        // Mouse down at start
        if let downEvent = CGEvent(mouseEventSource: nil, mouseType: downType, mouseCursorPosition: startPoint, mouseButton: mouseButton) {
            downEvent.post(tap: .cghidEventTap)
            usleep(50_000)
        }

        // Interpolate drag (smooth motion)
        let steps = 20
        for i in 1...steps {
            let t = Double(i) / Double(steps)
            let ix = startX + (endX - startX) * t
            let iy = startY + (endY - startY) * t
            let iPoint = CGPoint(x: ix, y: iy)
            if let dragEvent = CGEvent(mouseEventSource: nil, mouseType: dragType, mouseCursorPosition: iPoint, mouseButton: mouseButton) {
                dragEvent.post(tap: .cghidEventTap)
                usleep(10_000)
            }
        }

        // Mouse up at end
        if let upEvent = CGEvent(mouseEventSource: nil, mouseType: upType, mouseCursorPosition: endPoint, mouseButton: mouseButton) {
            upEvent.post(tap: .cghidEventTap)
        }

        outputJSON(["dragged": true, "from": ["x": startX, "y": startY], "to": ["x": endX, "y": endY]])
    }
}

// MARK: - Mouse Scroll

struct MouseScroll: ParsableCommand {
    static let configuration = CommandConfiguration(
        commandName: "mouse-scroll",
        abstract: "Scroll the mouse wheel"
    )

    @Argument(help: "JSON arguments: {deltaX, deltaY, x, y}")
    var jsonArgs: String = "{}"

    func run() throws {
        let args = parseJSON(jsonArgs)
        let deltaX = Int32(args["deltaX"] as? Double ?? 0)
        let deltaY = Int32(args["deltaY"] as? Double ?? 0)

        // Move to position if specified
        if let x = args["x"] as? Double, let y = args["y"] as? Double {
            let point = CGPoint(x: x, y: y)
            if let moveEvent = CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: point, mouseButton: .left) {
                moveEvent.post(tap: .cghidEventTap)
                usleep(30_000)
            }
        }

        if let scrollEvent = CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 2, wheel1: -deltaY, wheel2: -deltaX, wheel3: 0) {
            scrollEvent.post(tap: .cghidEventTap)
        }

        outputJSON(["scrolled": true, "deltaX": Int(deltaX), "deltaY": Int(deltaY)])
    }
}

// MARK: - Mouse Position

struct MousePosition: ParsableCommand {
    static let configuration = CommandConfiguration(
        commandName: "mouse-position",
        abstract: "Get current mouse cursor position"
    )

    func run() throws {
        let event = CGEvent(source: nil)!
        let point = event.location

        outputJSON(["x": point.x, "y": point.y])
    }
}
