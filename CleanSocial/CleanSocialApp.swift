import SwiftUI

@main
struct CleanSocialApp: App {
    var body: some Scene {
        WindowGroup { RootView() }
    }
}

struct RootView: View {
    @AppStorage("site") private var current = Site.facebook
    @State private var visited: Set<Site> = []
    @State private var picking = false

    var body: some View {
        ZStack(alignment: .bottomTrailing) {
            // A site loads the first time you open it, then stays alive.
            ForEach(Site.allCases) { site in
                if site == current || visited.contains(site) {
                    SiteView(site: site, active: site == current)
                        .opacity(site == current ? 1 : 0)
                        .allowsHitTesting(site == current)
                        .accessibilityHidden(site != current)
                }
            }

            if picking {
                // Tap anywhere else to close the picker.
                Color.black.opacity(0.15)
                    .ignoresSafeArea()
                    .onTapGesture { picking = false }
            }
            picker
                .padding(.trailing, 12)
                .padding(.bottom, 64) // clear of the sites' own bottom bars
        }
    }

    private var picker: some View {
        VStack(alignment: .trailing, spacing: 8) {
            if picking {
                ForEach(Site.allCases) { site in
                    Button {
                        visited.insert(current)
                        current = site
                        picking = false
                    } label: {
                        Label(site.title, systemImage: site.icon)
                            .padding(.horizontal, 16)
                            .padding(.vertical, 12)
                            .background(.regularMaterial, in: Capsule())
                    }
                }
            }
            Button {
                picking.toggle()
            } label: {
                Image(systemName: picking ? "xmark" : current.icon)
                    .frame(width: 44, height: 44)
                    .background(.regularMaterial, in: Circle())
                    .opacity(picking ? 1 : 0.6)
            }
            .accessibilityLabel("Switch site")
        }
    }
}
