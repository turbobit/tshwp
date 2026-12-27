// Compiled only in the verification copy of rhwp.
pub fn tshwp_flow(
    text: &str,
    en: u8,
    ko: u8,
    width: f64,
    percent: u8,
    advances: Option<Vec<f64>>,
) -> serde_json::Value {
    use serde_json::json;
    let chars: Vec<_> = text.chars().collect();
    let styles = ResolvedStyleSet::default();
    let mut at = 0;
    let offsets: Vec<_> = chars
        .iter()
        .map(|c| {
            let pos = at;
            at += if *c == '\t' { 8 } else { c.len_utf16() as u32 };
            pos
        })
        .collect();
    let mut tokens = tokenize_paragraph(&chars, &offsets, &[], &styles, en, ko);
    // Optional independent single-face widths from the native --font probe.
    // Leave the original default-style path untouched for token/line comparisons.
    if let Some(values) = advances {
        assert_eq!(values.len(), chars.len());
        assert_eq!(percent, 0);
        for token in &mut tokens {
            match token {
                BreakToken::Text {
                    start_idx,
                    end_idx,
                    base_width,
                    width,
                    base_char_widths,
                    char_widths,
                    max_font_size,
                } => {
                    let slice = &values[*start_idx..*end_idx];
                    *base_width = slice.iter().sum();
                    *width = *base_width;
                    *max_font_size = 16.;
                    *base_char_widths = slice.to_vec();
                    *char_widths = slice.to_vec();
                }
                BreakToken::Space {
                    idx,
                    width,
                    max_font_size,
                    ..
                } => {
                    *width = values[*idx];
                    *max_font_size = 16.;
                }
                _ => panic!("expected plain text"),
            }
        }
    }
    let parts: Vec<_> = tokens
        .iter()
        .map(|t| match t {
            BreakToken::Text {
                start_idx,
                end_idx,
                base_width,
                base_char_widths,
                max_font_size,
                ..
            } => json!([
                "text",
                start_idx,
                end_idx,
                base_width,
                base_char_widths,
                max_font_size
            ]),
            BreakToken::Space {
                idx,
                width,
                condense_base,
                max_font_size,
                ..
            } => json!(["space", idx, idx + 1, width, condense_base, max_font_size]),
            BreakToken::LineBreak { idx } => json!(["break", idx, idx + 1]),
            BreakToken::Tab {
                idx, max_font_size, ..
            } => json!(["tab", idx, idx + 1, null, null, max_font_size]),
            BreakToken::DiscretionaryHyphen { idx, .. } => json!(["hyphen", idx, idx + 1]),
        })
        .collect();
    let rows = fill_lines(
        &tokens,
        &chars,
        width,
        0.0,
        TabFill::default_only(64.0),
        ko,
        percent,
        &[],
        0,
        true,
        true,
        None,
    );
    let lines: Vec<_> = rows
        .iter()
        .map(|l| (l.start_idx, l.end_idx, l.max_font_size, l.has_line_break))
        .collect();
    json!([parts, lines])
}
