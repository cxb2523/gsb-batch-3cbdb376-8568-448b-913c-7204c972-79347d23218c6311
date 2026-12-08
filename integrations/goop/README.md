# Goop native integration

The existing `GoopOrb` SwiftUI view, Metal host and UniFFI bridge sources are preserved here.
`Orb.metal` includes Glass Shader's shared shader. The view still imports `GoopRust` and uses its
`GlassOrb`, optical exports, generated `Flat.Slot` and byte-row helpers. These files are an
integration source, not an independently buildable Swift package.

`orb.rs` and `orb_nested.rs` show the existing native bridge. `content.rs` is Goop's mascot adapter
and deliberately stays outside Glass Shader's portable core: its creature/face machinery belongs to Goop.
Native callers can use the extracted Rust `Orb` and `NestedOrbScene` directly; packaging a separate
Swift bridge is not part of this extraction. Native rendering of a whole nested tree is not implemented.
