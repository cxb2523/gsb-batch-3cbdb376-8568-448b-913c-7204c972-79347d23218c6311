//! The fixed runs of numbers a host and the core hand each other every frame. Each is declared
//! once, with `layout!`, in the module that owns it: a `#[repr(C)]` struct of plain numbers
//! that crosses as its bytes, so nothing is copied beyond the one copy the boundary makes. The
//! hosts read and write the same structs by name: Swift's (`Flat.<Name>`) and the web's
//! (`www/goo/layouts.js`) are written from `ALL` by `cargo run -p goo-core --example layouts`
//! (`scripts/gen-goo-bindings.sh`), with the goo shader's own (`record::SHADER`, Metal's structs
//! and the web's GLSL offsets), and a test fails while any is stale. A field added,
//! renamed or moved here breaks the hosts' builds until they follow.

mod shader;
mod swift;
mod web;


pub use bytemuck::{Pod, Zeroable};
pub use shader::{glsl, msl};
pub use swift::swift;
pub use web::web;

/// A number a layout is made of.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Unit {
    F64,
    F32,
}

/// What one of a layout's fields is: a number, or another layout laid inline.
#[derive(Clone, Copy, Debug)]
pub enum Kind {
    Number(Unit),
    Of { name: &'static str, fields: &'static [Field] },
}

#[derive(Clone, Copy, Debug)]
pub struct Field {
    pub name: &'static str,
    pub doc: &'static str,
    pub kind: Kind,
}

/// A layout as the hosts are written from it.
#[derive(Clone, Copy, Debug)]
pub struct Schema {
    pub name: &'static str,
    pub doc: &'static str,
    pub fields: &'static [Field],
    /// Its size in bytes.
    pub size: usize,
}

/// A struct `layout!` declared.
pub trait Layout: Pod {
    const SCHEMA: Schema;
}

/// What can be a layout's field.
pub trait Part {
    const KIND: Kind;
}

impl Part for f64 {
    const KIND: Kind = Kind::Number(Unit::F64);
}

impl Part for f32 {
    const KIND: Kind = Kind::Number(Unit::F32);
}

impl<T: Layout> Part for T {
    const KIND: Kind = Kind::Of { name: T::SCHEMA.name, fields: T::SCHEMA.fields };
}

impl Kind {
    /// The numbers in it.
    pub fn count(&self) -> usize {
        match self {
            Self::Number(_) => 1,
            Self::Of { fields, .. } => fields.iter().map(|f| f.kind.count()).sum(),
        }
    }

    /// The number it's made of; every layout is all one.
    pub fn unit(&self) -> Unit {
        match self {
            Self::Number(unit) => *unit,
            Self::Of { fields, .. } => fields.first().map_or(Unit::F64, |f| f.kind.unit()),
        }
    }
}

impl Schema {
    pub fn unit(&self) -> Unit {
        self.fields.first().map_or(Unit::F64, |f| f.kind.unit())
    }
}

/// Declares a layout: a `#[repr(C)]` struct of `f64`s, `f32`s or other layouts, all of
/// one unit, that a host can read as its bytes. Docs on it and its fields carry to the hosts;
/// `@derive(...)` after its docs derives more.
#[macro_export]
macro_rules! layout {
    ($(#[doc = $doc:literal])* $(@derive($($extra:path),*))? pub struct $name:ident {
        $($(#[doc = $fdoc:literal])* pub $field:ident: $ty:ty),* $(,)?
    }) => {
        $(#[doc = $doc])*
        #[repr(C)]
        #[derive(Clone, Copy, Debug, Default, PartialEq, bytemuck::Pod, bytemuck::Zeroable)]
        $(#[derive($($extra),*)])?
        pub struct $name {
            $($(#[doc = $fdoc])* pub $field: $ty),*
        }

        impl $crate::layout::Layout for $name {
            const SCHEMA: $crate::layout::Schema = $crate::layout::Schema {
                name: stringify!($name),
                doc: concat!($($doc, "\n"),*),
                fields: &[$($crate::layout::Field {
                    name: stringify!($field),
                    doc: concat!($($fdoc, "\n"),*),
                    kind: <$ty as $crate::layout::Part>::KIND,
                }),*],
                size: std::mem::size_of::<$name>(),
            };
        }
    };
}

/// The rows laid in `bytes`, from wherever they lie; a part row left over is dropped.
pub fn rows<T: Pod>(bytes: &[u8]) -> Vec<T> {
    bytes.chunks_exact(size_of::<T>()).map(bytemuck::pod_read_unaligned).collect()
}

/// The one laid at the start of `bytes`: what runs short reads as nought.
pub fn row<T: Pod>(bytes: &[u8]) -> T {
    let mut out = T::zeroed();
    let n = bytes.len().min(size_of::<T>());
    bytemuck::bytes_of_mut(&mut out)[..n].copy_from_slice(&bytes[..n]);
    out
}

/// A head laid first, then rows of another layout: the two read off `bytes`.
pub fn split<H: Pod, T: Pod>(bytes: &[u8]) -> (H, Vec<T>) {
    (row(bytes), rows(bytes.get(size_of::<H>()..).unwrap_or_default()))
}

/// Rows over a host's list of their numbers, as they lie (a web host's `Float64Array`); a part
/// row left over is dropped.
pub fn over<T: Pod, U: Pod>(numbers: &[U]) -> &[T] {
    let per = size_of::<T>() / size_of::<U>();
    bytemuck::cast_slice(&numbers[..numbers.len() - numbers.len() % per.max(1)])
}

/// The first `n` rows laid in `numbers`, or as many as there are, and what's left after them.
pub fn take<T: Pod>(numbers: &[f64], n: usize) -> (&[T], &[f64]) {
    let per = (size_of::<T>() / size_of::<f64>()).max(1);
    let (rows, rest) = numbers.split_at(n.min(numbers.len() / per) * per);
    (bytemuck::cast_slice(rows), rest)
}

/// Rows as the numbers they're made of, for a web host: the same allocation when the two line
/// up, as every layout of `f64`s does with `f64`.
pub fn numbers<T: Pod, U: Pod>(rows: Vec<T>) -> Vec<U> {
    bytemuck::allocation::try_cast_vec(rows)
        .unwrap_or_else(|(_, rows)| bytemuck::allocation::pod_collect_to_vec(&rows))
}

pub const ALL: &[Schema] = &[crate::orb::nested::NestedOrbRow::SCHEMA, crate::solid::Slot::SCHEMA];
