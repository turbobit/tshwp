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
        "fn is_latin(",
        "fn is_cjk_ideograph(",
        "fn break_before_text_token(",
        "fn symbol_boundary_break(",
        "pub(crate) fn can_break_after_text_token(",
        "impl ResolvedParaStyle {\n    pub(crate) fn automatic_gap(",
        "fn to_hwp(",
        "struct LineBreakResult {",
        "fn leading_gap(",
        "struct FitWidthHwp(",
        "fn fit_test_letter_spacing_trim_hwp(",
        "fn text_token_fits_in_line_with_tolerance_hwp(",
        "enum FillTermination {",
        "struct FilledInterval {",
        "struct FillCursor {",
        "fn space_is_line_leading(",
        "fn condense_space_budget(",
        "pub(crate) fn whole_space_savings_hwp(",
        "fn condensed_line_width_hwp(",
        "pub(crate) fn overflowing_space_cut(",
        "const LINE_BREAK_TOLERANCE_MIN_HWP:",
    ]
    .map(|signature| format!("#[allow(dead_code)]\n{}", item(&source, signature)))
    .join("\n");
    // Isolate the production overflow cursor with already resolved widths.
    // Select the actual no-kerning branch, without the private kerning session.
    let cursor = source
        .split_once("impl FillCursor {")
        .unwrap()
        .1
        .split_once("    fn replay_from_boundary(")
        .unwrap()
        .0;
    let fill = source.split_once("fn fill_one_interval(").unwrap().1;
    let fit = &fill[fill
        .find("let terminal_tracking = at_written_line_end")
        .unwrap()..];
    let fit = fit.split_once("let pair_adjustment_hwp =").unwrap().0;
    let start = fill.find("let mut ci = next_char_idx;").unwrap();
    let body = &fill[start..];
    let before = body
        .split_once("if let Some(session) = kerning.as_deref_mut() {")
        .unwrap()
        .0;
    let rest = body
        .split_once(
            "} else {\n                            candidate_base\n                        };",
        )
        .unwrap()
        .1;
    let after = rest
        .split_once("cursor.fallback_char_idx = None;")
        .unwrap()
        .0;
    assert!(
        before.ends_with("let candidate_width = ")
            && after.contains("cursor.fallback_char_idx = Some(ci + 1)")
    );
    let code = format!(
        r#"{code}
    impl FillCursor {{ {cursor} }}
    fn fit_width(cursor:&FillCursor,w_hwp:i32,effective_width:i32,letter_spacing_px:&[f64],at_written_line_end:bool)->FitWidthHwp{{
      let end_idx=&letter_spacing_px.len();
      {fit}
      w_hwp_fit
    }}
    fn overflow(cursor:&mut FillCursor, text_chars:&[char], start_idx:&usize, base_char_widths:&[f64], base_width:&f64, gaps:&[i32], first:i32, normal:i32)->Option<FilledInterval>{{
      let end_idx=&text_chars.len();
      let next_char_idx=cursor.fallback_char_idx.unwrap();
      let eff_w=|first_line:bool| if first_line {{first}} else {{normal}};
      {before}candidate_base;{after}
      None
    }}"#
    );
    let path = "../../../reference/rhwp/src/renderer/style_resolver.rs";
    println!("cargo:rerun-if-changed={path}");
    let source = fs::read_to_string(path).unwrap().replace("\r\n", "\n");
    let code = format!(
        "{code}\n{}",
        item(&source, "pub(crate) fn is_latin_slot_symbol(")
    );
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
        "pub(crate) fn is_cjk_char(",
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
