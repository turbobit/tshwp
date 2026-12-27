// Expose private, self-contained rules only in the comparison binary.
use std::{env, fs, path::PathBuf};
fn item<'a>(source: &'a str, signature: &str) -> &'a str {
    let start = source.find(signature).expect("upstream signature changed");
    let tail = &source[start..];
    let end = tail
        .find("\n}")
        .expect("upstream item has no closing brace");
    &tail[..end + 2]
}
fn main() {
    let path = "../../../reference/rhwp/src/renderer/composer/line_breaking.rs";
    println!("cargo:rerun-if-changed={path}");
    let source = fs::read_to_string(path).unwrap().replace("\r\n", "\n");
    let output = PathBuf::from(env::var_os("OUT_DIR").unwrap()).join("line_rules.rs");
    let code = [
        "pub(crate) fn is_line_start_forbidden(",
        "pub(crate) fn is_line_end_forbidden(",
        "fn is_hangul(",
        "impl ResolvedParaStyle {\n    pub(crate) fn automatic_gap(",
        "fn to_hwp(",
    ]
    .map(|signature| item(&source, signature))
    .join("\n");
    let path = "../../../reference/rhwp/src/renderer/layout/text_measurement.rs";
    println!("cargo:rerun-if-changed={path}");
    let source = fs::read_to_string(path).unwrap().replace("\r\n", "\n");
    let unit = source
        .lines()
        .find(|line| line.starts_with("const HANCOM_DEVICE_UNIT_HU:"))
        .unwrap();
    let metrics = [
        "fn hancom_device_advance_px(",
        "fn glyph_letter_spacing(",
        "pub(crate) fn find_next_tab_stop(",
    ]
    .map(|signature| item(&source, signature))
    .join("\n");
    fs::write(output, format!("{code}\n{unit}\n{metrics}")).unwrap();
}
