import Foundation

enum Site: String, CaseIterable, Identifiable {
    case facebook, instagram, youtube

    var id: String { rawValue }
    var title: String { self == .youtube ? "YouTube" : rawValue.capitalized }

    var icon: String {
        switch self {
        case .facebook: "person.2"
        case .instagram: "camera"
        case .youtube: "play.rectangle"
        }
    }

    var home: URL {
        switch self {
        case .facebook: URL(string: "https://m.facebook.com/")!
        case .instagram: URL(string: "https://www.instagram.com/")!
        case .youtube: URL(string: "https://m.youtube.com/")!
        }
    }

    /// Hosts that stay inside the app (the site itself plus its sign-in pages).
    private var hosts: [String] {
        switch self {
        case .facebook: ["facebook.com"]
        case .instagram: ["instagram.com", "facebook.com"]
        case .youtube: ["youtube.com", "google.com", "youtu.be"]
        }
    }

    func isInternal(_ url: URL) -> Bool {
        guard let host = url.host()?.lowercased() else { return true }
        // l.facebook.com / l.instagram.com are outbound-link redirectors.
        if host == "l.facebook.com" || host == "l.instagram.com" { return false }
        return hosts.contains { host == $0 || host.hasSuffix("." + $0) }
    }
}
