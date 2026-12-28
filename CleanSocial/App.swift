import SwiftUI

// Shared by CleanFB, CleanIG and CleanYT; each sets `appSite` in Apps/<name>/AppSite.swift.
@main
struct CleanApp: App {
    var body: some Scene {
        WindowGroup { SiteView(site: appSite) }
    }
}
