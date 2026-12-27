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
        "fn space_is_line_leading(",
        "fn condense_space_budget(",
        "pub(crate) fn whole_space_savings_hwp(",
        "fn condensed_line_width_hwp(",
        "pub(crate) fn overflowing_space_cut(",
        "const LINE_BREAK_TOLERANCE_MIN_HWP:",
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
    let gap = source
        .lines()
        .find(|line| line.starts_with("pub const TAB_LEADER_HEAD_GAP_EM:"))
        .unwrap();
    let metrics = [
        "pub(crate) fn borrowed_clusters(",
        "fn tab_suffix_is_ascii_page_number(",
        "fn right_leader_tab_fill(",
        "pub fn extract_tab_leaders_with_extended(",
        "fn hancom_device_advance_px(",
        "fn glyph_letter_spacing(",
        "fn style_params(",
        "fn reflow_space_font_size(",
        "fn space_metric_font_size(",
        "pub(crate) fn find_next_tab_stop(",
    ]
    .map(|signature| item(&source, signature))
    .join("\n");
    let metrics = metrics.replace(
        "super::super::script_metrics::",
        "rhwp::renderer::script_metrics::",
    );
    let path = "../../../reference/rhwp/src/renderer/mod.rs";
    println!("cargo:rerun-if-changed={path}");
    let source = fs::read_to_string(path).unwrap().replace("\r\n", "\n");
    let start = source.find("pub(crate) fn effective_font_size(").unwrap();
    let method = &source[start..];
    let method = method[..method.find("\n    }").unwrap() + 6].replace("pub(crate) ", "");
    let metrics=format!("{metrics}\ntrait EffectiveSize {{ fn effective_font_size(&self) -> f64; }}\nimpl EffectiveSize for TextStyle {{ {method} }}");
    let path = "../../../reference/rhwp/src/renderer/conjoining_jamo.rs";
    println!("cargo:rerun-if-changed={path}");
    let source = fs::read_to_string(path).unwrap().replace("\r\n", "\n");
    let jamo = [
        "pub(crate) fn is_hangul_choseong(",
        "pub(crate) fn is_hangul_jungseong(",
        "pub(crate) fn is_hangul_jongseong(",
        "pub(crate) fn is_mark(",
    ]
    .map(|signature| item(&source, signature))
    .join("\n");
    fs::write(output, format!("{code}\n{unit}\n{gap}\n{metrics}\n{jamo}")).unwrap();
}
