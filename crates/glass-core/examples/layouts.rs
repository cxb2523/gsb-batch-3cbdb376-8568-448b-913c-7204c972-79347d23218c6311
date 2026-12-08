use std::path::Path;
fn main() -> std::io::Result<()> {
 let root=Path::new(env!("CARGO_MANIFEST_DIR"));
 for (path,text) in [(root.join("../../www/goo/layouts.js"),goo_core::layout::web(goo_core::layout::ALL)),(root.join("bindings/swift/layouts.swift"),goo_core::layout::swift(goo_core::layout::ALL))] {
  std::fs::create_dir_all(path.parent().unwrap())?;
  if std::fs::read_to_string(&path).ok().as_deref()!=Some(&text){
   assert!(!std::env::args().any(|arg|arg=="--check"),"stale layout: {}",path.display());
   std::fs::write(path,text)?;
  }
 }
 Ok(())
}
