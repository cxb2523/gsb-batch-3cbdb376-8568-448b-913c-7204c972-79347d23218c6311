import GoopRust
import SwiftUI

/// The shared lens host. Content is drawn by SwiftUI; goo-core owns the surface and optics.
public struct GoopOrb<Content: View>: View {
    public var size: CGFloat
    public var appearance: ColorScheme?
    public var refraction, dispersion, shadow, highlights: Double
    public var interactive: Bool
    public var shaders: ShaderLibrary
    private let content: Content
    @Environment(\.colorScheme) private var systemAppearance
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var orb = GlassOrb()
    @State private var held = false
    @State private var started = ProcessInfo.processInfo.systemUptime

    public init(size: CGFloat = 480, appearance: ColorScheme? = nil,
                refraction: Double = .nan, dispersion: Double = .nan,
                shadow: Double = .nan, highlights: Double = .nan,
                interactive: Bool = true, shaders: ShaderLibrary = .default,
                @ViewBuilder content: () -> Content) {
        self.size = size; self.appearance = appearance
        self.refraction = refraction; self.dispersion = dispersion
        self.shadow = shadow; self.highlights = highlights
        self.interactive = interactive; self.shaders = shaders
        self.content = content()
    }
    private var now: Double { ProcessInfo.processInfo.systemUptime-started }

    public var body: some View {
        let optics = orbAppearance(dark: (appearance ?? systemAppearance) == .dark,
            refraction: refraction, dispersion: dispersion, shadow: shadow, highlights: highlights)
        let extent = optics.rows(Flat.Slot.self)[3].w
        let padding = (CGFloat(extent)/orbCanvas()-1)*size/2
        TimelineView(.animation(paused: reduced && !held)) { _ in
            let slots = geometry()
            let paint = slots.rows(Flat.Slot.self)[0].w
            let padding = (CGFloat(paint)/orbCanvas()-1)*size/2
            content
                .frame(width: size, height: size)
                .padding(padding)
                .drawingGroup()
                .layerEffect(shaders.orbGlass(.data(slots), .data(optics)), maxSampleOffset: CGSize(width: size, height: size))
        }
        .frame(width: size, height: size)
        .contentShape(Rectangle())
        .simultaneousGesture(DragGesture(minimumDistance: 0)
            .onChanged { value in
                guard interactive else { return }
                if !held {
                    guard orb.hit(now: now, x: value.startLocation.x, y: value.startLocation.y, size: size, reduced: reduced) else { return }
                    orb.grab(now: now); held = true
                }
                orb.pull(x: value.translation.width, y: value.translation.height, size: size)
            }
            .onEnded { value in
                guard held else { return }
                orb.release(now: now, vx: value.velocity.width, vy: value.velocity.height, size: size)
                held = false
            })
        .onDisappear { release() }
        .onChange(of: interactive) { _, enabled in if !enabled { release() } }
        .padding(padding)
        .environment(\.colorScheme, appearance ?? systemAppearance)
    }

    private func geometry() -> Data {
        let rows = orb.frame(now: now, size: size, reduced: reduced).rows(Flat.Slot.self)
        return rows.withUnsafeBytes { Data($0) }
    }
    private func release() { orb.release(now: now, vx: 0, vy: 0, size: size); held = false }
}
