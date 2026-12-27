// Compiled only in the verification copy of rhwp.
pub fn tshwp_flow(
    text: &str,
    en: u8,
    ko: u8,
    width: f64,
    percent: u8,
    advances: Option<Vec<f64>>,
    observe: bool,
    gaps: Vec<i32>,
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
    // Observe transitions between complete intervals, without modifying the
    // upstream fill algorithm or accepting partial output as a successful row.
    let rows = if observe || !gaps.is_empty() {
        let mut cursor = FillCursor::new(0, true);
        cursor.allow_metric_tolerance = true;
        let mut seen = std::collections::HashSet::new();
        let mut rows = Vec::new();
        loop {
            let state = (
                (
                    cursor.token_index,
                    cursor.fallback_char_idx,
                    cursor.line_start_idx,
                    cursor.lw,
                    cursor.line_condense_budget,
                    cursor.line_max_fs.to_bits(),
                    cursor.is_first_line,
                ),
                (
                    cursor.last_break_token_idx,
                    cursor.last_break_char_idx,
                    cursor.width_at_last_break,
                    cursor.condense_budget_at_last_break,
                    cursor.fs_at_last_break.to_bits(),
                    cursor.word_gap_natural_hwp,
                    cursor.finished,
                    cursor.emitted_any,
                ),
            );
            if !seen.insert(state) {
                return json!([parts, null, "repeated interval state"]);
            }
            let Some(interval) = fill_one_interval(
                &tokens,
                &chars,
                width,
                0.0,
                TabFill::default_only(64.0),
                ko,
                percent,
                &[],
                &gaps,
                &mut cursor,
                None,
            ) else {
                break;
            };
            rows.push(interval.line);
        }
        rows
    } else {
        fill_lines(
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
        )
    };
    let lines: Vec<_> = rows
        .iter()
        .map(|l| (l.start_idx, l.end_idx, l.max_font_size, l.has_line_break))
        .collect();
    json!([parts, lines])
}

pub fn tshwp_vertical(size: f64, kind: u8, value: f64) -> (i32, i32, i32) {
    let mode = match kind {
        0 => LineSpacingType::Percent,
        1 => LineSpacingType::Fixed,
        2 => LineSpacingType::SpaceOnly,
        3 => LineSpacingType::Minimum,
        _ => panic!("invalid spacing"),
    };
    let height = font_size_to_line_height(size, 96.);
    (
        height,
        baseline_distance_hwp(height),
        compute_line_spacing_hwp(mode, value, height, 96.),
    )
}

pub fn tshwp_table(
    rows: u16,
    cols: u16,
    spacing: u16,
    cells: Vec<(u16, u16, u16, u16, i32, i32)>,
    mut heights: Vec<f64>,
) -> serde_json::Value {
    use crate::model::table::{Cell, Table};
    use crate::renderer::height_measurer::{
        compute_row_blocks_with_storage, solve_rowspan_row_heights,
    };
    assert_eq!(heights.len(), rows as usize);
    let table = Table {
        row_count: rows,
        col_count: cols,
        cell_spacing: spacing as _,
        cells: cells
            .into_iter()
            .map(|(row, col, row_span, col_span, width, height)| Cell {
                row,
                col,
                row_span,
                col_span,
                width: width as _,
                height: height as _,
                ..Default::default()
            })
            .collect(),
        ..Default::default()
    };
    let constraints: Vec<_> = table
        .cells
        .iter()
        .map(|c| (c.row as usize, c.row_span as usize, c.height as f64))
        .collect();
    let satisfied = solve_rowspan_row_heights(&constraints, &mut heights);
    let (start, end) =
        compute_row_blocks_with_storage(&table, rows as usize, &crate::storage::Unbounded).unwrap();
    let widths = crate::renderer::layout::LayoutEngine::new(96.)
        .resolve_column_widths(&table, cols as usize);
    serde_json::json!([heights, satisfied, start, end, widths])
}
