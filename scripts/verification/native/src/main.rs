use rhwp::parser::{cfb_reader::CfbReader, header::parse_file_header, record::Record};
use rhwp::renderer::style_resolver::detect_lang_category;
use serde_json::{json, Value};

fn records(bytes: &[u8]) -> Vec<Value> {
    Record::read_all(bytes)
        .unwrap()
        .into_iter()
        .map(|r| json!([r.tag_id, r.level, r.size, r.data]))
        .collect()
}
fn metadata(data: &[u8]) -> Value {
    let (info, p) = rhwp::parser::doc_info::parse_doc_info(data).unwrap();
    let faces = info
        .font_faces
        .iter()
        .map(|group| {
            group
                .iter()
                .map(|f| {
                    json!([
                        f.name,
                        f.alt_type,
                        f.alt_name,
                        f.type_info,
                        f.default_name,
                        f.subst_font.as_ref().map(|s| s.font_type)
                    ])
                })
                .collect::<Vec<_>>()
        })
        .collect::<Vec<_>>();
    json!([
        [
            p.section_count,
            p.page_start_num,
            p.footnote_start_num,
            p.endnote_start_num,
            p.picture_start_num,
            p.table_start_num,
            p.equation_start_num,
            p.caret_list_id,
            p.caret_para_id,
            p.caret_char_pos
        ],
        info.print_method,
        faces
    ])
}
fn margins(p: &rhwp::model::Padding) -> [i16; 4] {
    [p.left, p.right, p.top, p.bottom]
}
fn project_paragraph(p: &rhwp::model::paragraph::Paragraph) -> Value {
    json!([
        p.text,
        p.char_offsets,
        p.style_id,
        p.para_shape_id,
        p.raw_break_type,
        p.controls
            .iter()
            .filter_map(|c| match c {
                rhwp::model::control::Control::ColumnDef(c) => Some(json!([
                    format!("{:?}", c.column_type),
                    format!("{:?}", c.direction),
                    c.column_count,
                    c.same_width,
                    c.spacing,
                    c.widths,
                    c.gaps,
                    c.proportional_widths,
                    c.separator_type,
                    c.separator_width,
                    c.separator_color
                ])),
                _ => None,
            })
            .collect::<Vec<_>>(),
        (0..p.char_offsets.len())
            .map(|i| p.char_shape_id_at(i).unwrap_or(0))
            .collect::<Vec<_>>(),
        p.char_shapes
            .iter()
            .map(|c| (c.start_pos, c.char_shape_id))
            .collect::<Vec<_>>(),
        p.line_segs
            .iter()
            .map(|l| (
                l.text_start,
                l.vertical_pos,
                l.line_height,
                l.text_height,
                l.baseline_distance,
                l.line_spacing,
                l.column_start,
                l.segment_width,
                l.tag
            ))
            .collect::<Vec<_>>(),
        tables(p)
    ])
}
fn tables(p: &rhwp::model::paragraph::Paragraph) -> Vec<Value> {
    p.controls
        .iter()
        .filter_map(|control| match control {
            rhwp::model::control::Control::Table(t) => Some(json!([
                t.row_count,
                t.col_count,
                t.cell_spacing,
                t.repeat_header,
                margins(&t.padding),
                [
                    t.outer_margin_left,
                    t.outer_margin_right,
                    t.outer_margin_top,
                    t.outer_margin_bottom
                ],
                t.border_fill_id,
                format!("{:?}", t.page_break),
                t.zones
                    .iter()
                    .map(|z| [
                        z.start_row,
                        z.start_col,
                        z.end_row,
                        z.end_col,
                        z.border_fill_id
                    ])
                    .collect::<Vec<_>>(),
                (0..t.row_count)
                    .flat_map(|row| (0..t.col_count).map(move |col| t.cell_index_at(row, col)))
                    .collect::<Vec<_>>(),
                t.cells
                    .iter()
                    .map(|c| json!([
                        c.row,
                        c.col,
                        c.row_span,
                        c.col_span,
                        c.width,
                        c.height,
                        c.border_fill_id,
                        c.is_header,
                        margins(&c.padding),
                        c.apply_inner_margin,
                        margins(&c.effective_padding(&t.padding)),
                        c.paragraphs
                            .iter()
                            .map(project_paragraph)
                            .collect::<Vec<_>>()
                    ]))
                    .collect::<Vec<_>>()
            ])),
            _ => None,
        })
        .collect()
}
fn api(bytes: &[u8]) -> Value {
    let core = rhwp::DocumentCore::from_bytes(bytes).unwrap();
    let doc = core.document();
    let sections = (0..doc.sections.len())
        .map(|i| {
            let count = core.get_paragraph_count_native(i).unwrap();
            let paragraphs = (0..count)
                .map(|j| {
                    let n = core.get_paragraph_length_native(i, j).unwrap();
                    json!([
                        n,
                        core.get_text_range_native(i, j, 0, n).unwrap(),
                        core.get_text_range_native(i, j, n / 2, 5).unwrap(),
                        core.get_text_range_native(i, j, n + 1, 1)
                            .unwrap_err()
                            .to_string()
                    ])
                })
                .collect::<Vec<_>>();
            json!([
                core.get_page_def_native(i).unwrap(),
                count,
                paragraphs,
                core.get_paragraph_length_native(i, count)
                    .unwrap_err()
                    .to_string()
            ])
        })
        .collect::<Vec<_>>();
    let styles=doc.doc_info.styles.iter().enumerate().map(|(id,s)|json!({"id":id,"name":s.local_name,"englishName":s.english_name,"type":s.style_type,"nextStyleId":s.next_style_id,"paraShapeId":s.para_shape_id,"charShapeId":s.char_shape_id})).collect::<Vec<_>>();
    let format = match rhwp::parser::detect_format(bytes) {
        rhwp::parser::FileFormat::Hwpx => "hwpx",
        _ => "hwp",
    };
    json!([
        format,
        core.is_empty_document(),
        doc.sections.len(),
        sections,
        styles,
        core.get_paragraph_count_native(doc.sections.len())
            .unwrap_err()
            .to_string()
    ])
}
fn collect_lines(p: &rhwp::model::paragraph::Paragraph, out: &mut Vec<Value>) {
    let paragraph = rhwp::renderer::composer::compose_paragraph(p);
    out.push(json!([
        p.controls
            .iter()
            .zip(p.control_text_positions())
            .filter_map(|(c, pos)| match c {
                rhwp::model::control::Control::Table(t) =>
                    Some(json!([t.common.treat_as_char, t.common.height, pos])),
                _ => None,
            })
            .collect::<Vec<_>>(),
        p.controls
            .iter()
            .zip(p.control_text_positions())
            .filter_map(|(c, pos)| match c {
                rhwp::model::control::Control::Picture(pic) =>
                    Some(json!([pic.common.treat_as_char, pos])),
                _ => None,
            })
            .collect::<Vec<_>>(),
        p.controls
            .iter()
            .zip(p.control_text_positions())
            .filter_map(|(c, pos)| match c {
                rhwp::model::control::Control::CharOverlap(co) => Some(json!([
                    pos,
                    co.chars.iter().collect::<String>(),
                    co.border_type,
                    co.inner_char_size,
                    co.expansion,
                    co.char_shape_ids,
                    co.hwp_wire_chars,
                    rhwp::renderer::composer::char_overlap_plain_text(co),
                    rhwp::renderer::composer::pua_to_text_surface(
                        &rhwp::renderer::composer::char_overlap_plain_text(co)
                    )
                ])),
                _ => None,
            })
            .collect::<Vec<_>>(),
        p.tab_extended,
        p.hwpx_axis_shift,
        (0..p.line_segs.len())
            .map(|i| p.line_seg_text_start(i))
            .collect::<Vec<_>>(),
        paragraph
            .lines
            .iter()
            .map(|l| json!([
                l.char_start,
                l.runs.iter().map(|r| r.text.as_str()).collect::<String>(),
                l.has_line_break,
                l.line_height,
                l.baseline_distance,
                l.line_spacing,
                l.column_start,
                l.segment_width,
                l.runs
                    .iter()
                    .map(|r| json!([r.text, r.char_style_id, r.lang_index]))
                    .collect::<Vec<_>>()
            ]))
            .collect::<Vec<_>>()
    ]));
    for ctrl in &p.controls {
        if let rhwp::model::control::Control::Table(t) = ctrl {
            for cell in &t.cells {
                for child in &cell.paragraphs {
                    collect_lines(child, out);
                }
            }
        }
    }
}
struct ResolvedParaStyle(rhwp::renderer::style_resolver::ResolvedParaStyle);
impl std::ops::Deref for ResolvedParaStyle {
    type Target = rhwp::renderer::style_resolver::ResolvedParaStyle;
    fn deref(&self) -> &Self::Target {
        &self.0
    }
}
include!(concat!(env!("OUT_DIR"), "/line_rules.rs"));
use rhwp::renderer::{TabLeaderInfo, TabStop, TextStyle};
fn main() {
    if std::env::args().nth(1).as_deref() == Some("--headers") {
        use rhwp::model::table::{Cell, Table};
        let input: Vec<(u16, Vec<(u16, u16, bool)>)> =
            serde_json::from_reader(std::io::stdin()).unwrap();
        for (row_count, spans) in input {
            let table = Table {
                row_count,
                cells: spans
                    .into_iter()
                    .map(|(row, row_span, is_header)| Cell {
                        row,
                        row_span,
                        is_header,
                        ..Default::default()
                    })
                    .collect(),
                ..Default::default()
            };
            println!("{}", json!(table.leading_header_rows()));
        }
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--kerning") {
        let (bytes, strings): (Vec<u8>, Vec<String>) =
            serde_json::from_reader(std::io::stdin()).unwrap();
        let face = rustybuzz::Face::from_slice(&bytes, 0).unwrap();
        for text in strings {
            let advances = |feature: &str| {
                let mut input = rustybuzz::UnicodeBuffer::new();
                input.push_str(&text);
                input.guess_segment_properties();
                let shaped = rustybuzz::shape(&face, &[feature.parse().unwrap()], input);
                shaped.glyph_positions().iter().map(|g| g.x_advance).collect::<Vec<_>>()
            };
            let off = advances("kern=0");
            let on = advances("kern=1");
            assert_eq!(off.len(), on.len());
            let changes: Vec<_> = off.iter().zip(on).map(|(a, b)| b - a).collect();
            println!("{}", json!(changes));
        }
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--roundtrip") {
        let path = std::env::args().nth(2).unwrap();
        let bytes = std::fs::read(&path).unwrap();
        let model = rhwp::parser::parse_document(&bytes).unwrap();
        assert_eq!(model.sections.len(), 1);
        let paragraphs = model.sections[0]
            .paragraphs
            .iter()
            .map(|p| json!([p.text, p.char_offsets, p.char_count, p.tab_extended]))
            .collect::<Vec<_>>();
        let report = rhwp::serializer::hwpx::package_check::check_package(&bytes, &model);
        assert!(report.is_ok(), "{}", report.summary());
        let pages = rhwp::DocumentCore::from_bytes(&bytes).unwrap().page_count();
        let saved = rhwp::serializer::serialize_hwpx(&model).unwrap();
        std::fs::write(format!("{path}.rust.hwpx"), saved).unwrap();
        println!("{}", json!({"paragraphs":paragraphs,"pages":pages}));
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--range") {
        let bytes = std::fs::read(std::env::args().nth(2).unwrap()).unwrap();
        let model = rhwp::parser::parse_document(&bytes).unwrap();
        let source = &model.sections[0].paragraphs[0];
        let cases: Vec<(usize, usize, Vec<String>)> =
            serde_json::from_reader(std::io::stdin()).unwrap();
        for (start, end, input) in cases {
            let mut left = source.clone();
            let mut right = source.clone();
            left.delete_text_at(start, source.text.chars().count() - start);
            right.delete_text_at(0, end);
            left.merge_from(&right);
            let mut parts = vec![];
            if input.len() > 1 {
                let mut tail = left.split_at(start);
                left.insert_text_at(start, &input[0]);
                parts.push(left);
                for text in &input[1..input.len() - 1] {
                    let rest = tail.split_at(0);
                    tail.insert_text_at(0, text);
                    parts.push(tail);
                    tail = rest;
                }
                tail.insert_text_at(0, input.last().unwrap());
                parts.push(tail);
            } else {
                left.insert_text_at(start, &input[0]);
                parts.push(left);
            }
            let out: Vec<_> = parts
                .iter()
                .map(|p| {
                    let v = project_paragraph(p);
                    json!([
                        v[0],
                        v[1],
                        v[2],
                        v[3],
                        v[4],
                        v[7],
                        v[8],
                        p.char_count,
                        p.tab_extended
                    ])
                })
                .collect();
            println!("{}", json!(out));
        }
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--split") {
        let bytes = std::fs::read(std::env::args().nth(2).unwrap()).unwrap();
        let model = rhwp::parser::parse_document(&bytes).unwrap();
        let source = &model.sections[0].paragraphs[0];
        let project = |p: &rhwp::model::paragraph::Paragraph| {
            let v = project_paragraph(p);
            json!([
                v[0],
                v[1],
                v[2],
                v[3],
                v[4],
                v[7],
                v[8],
                p.char_count,
                p.tab_extended
            ])
        };
        for at in 0..=source.text.chars().count() {
            let mut a = source.clone();
            let b = a.split_at(at);
            let first = project(&a);
            let caret = a.merge_from(&b);
            println!("{}", json!([first, project(&b), project(&a), caret]));
        }
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--edits") {
        let bytes = std::fs::read(std::env::args().nth(2).unwrap()).unwrap();
        let model = rhwp::parser::parse_document(&bytes).unwrap();
        let cases: Vec<(usize, usize, String)> =
            serde_json::from_reader(std::io::stdin().lock()).unwrap();
        let mut results = vec![];
        for (at, n, s) in cases {
            let mut p = model.sections[0].paragraphs[0].clone();
            let deleted = p.delete_text_at(at, n);
            let inserted_at = p.insert_text_at(at, &s);
            results.push(json!([
                p.text,
                p.char_offsets,
                p.char_shapes
                    .iter()
                    .map(|s| (s.start_pos, s.char_shape_id))
                    .collect::<Vec<_>>(),
                p.char_count,
                p.line_segs.iter().map(|l| l.text_start).collect::<Vec<_>>(),
                p.tab_extended,
                inserted_at,
                deleted
            ]));
        }
        println!("{}", json!(results));
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--svg") {
        let path = std::env::args().nth(2).unwrap();
        let core = rhwp::DocumentCore::from_bytes(&std::fs::read(path).unwrap()).unwrap();
        let pages = (0..core.page_count())
            .map(|i| core.render_page_svg_native(i).unwrap())
            .collect::<Vec<_>>();
        println!("{}", json!(pages));
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--font") {
        use std::io::{Read, Write};
        let mut data = Vec::new();
        std::io::stdin().read_to_end(&mut data).unwrap();
        let face = ttf_parser::Face::parse(&data, 0).unwrap();
        let mut output = std::io::BufWriter::new(std::io::stdout().lock());
        output
            .write_all(&face.units_per_em().to_le_bytes())
            .unwrap();
        for ch in (0..=0x10ffff).filter_map(char::from_u32) {
            if let Some(glyph) = face.glyph_index(ch).filter(|g| g.0 != 0) {
                let em = f64::from(face.glyph_hor_advance(glyph).unwrap())
                    / f64::from(face.units_per_em());
                let width =
                    hancom_device_advance_px(em, 16., 0.9, -0.05, matches!(ch, ' ' | '\u{00a0}'));
                output.write_all(&(ch as u32).to_le_bytes()).unwrap();
                output.write_all(&width.to_le_bytes()).unwrap();
                output.write_all(&glyph.0.to_le_bytes()).unwrap();
                output
                    .write_all(&face.glyph_hor_advance(glyph).unwrap().to_le_bytes())
                    .unwrap();
                output
                    .write_all(&face.glyph_hor_side_bearing(glyph).unwrap().to_le_bytes())
                    .unwrap();
            }
        }
        output.flush().unwrap();
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--measure") {
        use std::io::BufRead;
        for line in std::io::stdin().lock().lines() {
            let input: Value = serde_json::from_str(&line.unwrap()).unwrap();
            let num = |index: usize| input[index].as_f64().unwrap();
            let result = match input[0].as_str().unwrap() {
                "params" => {
                    use rhwp::renderer::script_metrics::ScriptMetricsContract::*;
                    let s = &input[1];
                    let style = TextStyle {
                        script_metrics: match s["contract"].as_str().unwrap() {
                            "legacy" => Legacy,
                            "hangul2024" => Hangul2024,
                            "noteReference" => NoteReference,
                            _ => panic!(),
                        },
                        font_size: s["fontSize"].as_f64().unwrap(),
                        ratio: s["ratio"].as_f64().unwrap(),
                        default_tab_width: s["defaultTabWidth"].as_f64().unwrap(),
                        superscript: s["superscript"].as_bool().unwrap(),
                        subscript: s["subscript"].as_bool().unwrap(),
                        font_space_em: s["fontSpaceEm"].as_f64(),
                        layout_half_space_em: s["layoutHalfSpaceEm"].as_f64(),
                        print_ink_font_size: s["printInkFontSize"].as_f64(),
                        inherited_half_space_em: s["inheritedHalfSpaceEm"].as_bool().unwrap(),
                        resolved_font_size: s["resolvedFontSize"].as_bool().unwrap(),
                        ..Default::default()
                    };
                    let (size, ratio, tab) = style_params(&style);
                    let space = space_metric_font_size(&style, size, input[2].as_bool().unwrap());
                    json!({"fontSize":size,"spaceFontSize":space,"ratio":ratio,"tabWidth":tab})
                }
                "advance" => json!(hancom_device_advance_px(
                    num(1),
                    num(2),
                    num(3),
                    num(4),
                    input[5].as_bool().unwrap()
                )),
                "spacing" => json!(glyph_letter_spacing(num(1), num(2), num(3))),
                "leaders" | "positions" | "clusters" => {
                    let s = &input[3];
                    let style = TextStyle {
                        auto_left_tab_position: s["autoLeftTabPosition"].as_f64(),
                        right_tab_block_width_override: s["rightTabBlockWidthOverride"].as_f64(),
                        font_size: s["fontSize"].as_f64().unwrap(),
                        line_x_offset: s["lineXOffset"].as_f64().unwrap(),
                        text_start_offset: s["textStartOffset"].as_f64().unwrap(),
                        available_width: s["availableWidth"].as_f64().unwrap(),
                        default_tab_width: s["defaultTabWidth"].as_f64().unwrap(),
                        auto_tab_right: s["autoTabRight"].as_bool().unwrap(),
                        inline_tabs: serde_json::from_value(s["inlineTabs"].clone()).unwrap(),
                        tab_stops: s["tabStops"]
                            .as_array()
                            .unwrap()
                            .iter()
                            .map(|t| TabStop {
                                position: t["position"].as_f64().unwrap(),
                                tab_type: t["tabType"].as_u64().unwrap() as u8,
                                fill_type: t["fillType"].as_u64().unwrap() as u8,
                            })
                            .collect(),
                        ..Default::default()
                    };
                    if input[0] == "clusters" {
                        use rhwp::renderer::layout::{EmbeddedTextMeasurer, TextMeasurer};
                        let text = input[1].as_str().unwrap();
                        let clusters = borrowed_clusters(text)
                            .filter(|(_, s)| *s != "\t")
                            .map(|(i, s)| {
                                let mark =
                                    s.chars().count() == 1 && is_mark(s.chars().next().unwrap());
                                let positions =
                                    EmbeddedTextMeasurer.compute_char_positions(s, &style);
                                json!([s, i, mark, positions.last().unwrap()])
                            })
                            .collect::<Vec<_>>();
                        json!([
                            clusters,
                            EmbeddedTextMeasurer.compute_char_positions(text, &style)
                        ])
                    } else if input[0] == "positions" {
                        use rhwp::renderer::layout::{EmbeddedTextMeasurer, TextMeasurer};
                        let text = input[1].as_str().unwrap();
                        let widths = text
                            .chars()
                            .map(|c| {
                                if c == '\t' {
                                    0.0
                                } else {
                                    EmbeddedTextMeasurer
                                        .compute_char_positions(&c.to_string(), &style)[1]
                                }
                            })
                            .collect::<Vec<_>>();
                        json!([
                            widths,
                            EmbeddedTextMeasurer.compute_char_positions(text, &style)
                        ])
                    } else {
                        let pos: Vec<f64> = serde_json::from_value(input[2].clone()).unwrap();
                        let ext: Vec<[u16; 7]> = serde_json::from_value(input[4].clone()).unwrap();
                        json!(extract_tab_leaders_with_extended(
                            input[1].as_str().unwrap(),
                            &pos,
                            &style,
                            &ext
                        )
                        .iter()
                        .map(|l| json!([l.start_x, l.end_x, l.fill_type]))
                        .collect::<Vec<_>>())
                    }
                }
                "tab" => {
                    let stops = input[2]
                        .as_array()
                        .unwrap()
                        .iter()
                        .map(|s| TabStop {
                            position: s["position"].as_f64().unwrap(),
                            tab_type: s["tabType"].as_u64().unwrap() as u8,
                            fill_type: s["fillType"].as_u64().unwrap() as u8,
                        })
                        .collect::<Vec<_>>();
                    json!(find_next_tab_stop(
                        num(1),
                        &stops,
                        num(3),
                        input[4].as_bool().unwrap(),
                        num(5),
                        num(6)
                    ))
                }
                _ => panic!("unknown measurement"),
            };
            println!("{result}");
        }
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--scripts") {
        use rhwp::renderer::script_metrics::ScriptMetricsContract::*;
        let mut rows = vec![];
        for (profile, kind) in [
            ("legacy", Legacy),
            ("hangul2024", Hangul2024),
            ("noteReference", NoteReference),
        ] {
            for flags in 0..4 {
                for pos in i8::MIN..=i8::MAX {
                    let sup = flags & 1 != 0;
                    let sub = flags & 2 != 0;
                    rows.push(json!([
                        profile,
                        sup,
                        sub,
                        pos,
                        kind.draw_metrics(13.33, 27.5, sup, sub, Some(pos))
                    ]));
                }
            }
        }
        println!("{}", json!(rows));
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--symbols") {
        let mut buf = [0; 4];
        let mut replacements = std::collections::BTreeMap::new();
        for ch in (0..=0x10ffff).filter_map(char::from_u32) {
            let raw: &str = ch.encode_utf8(&mut buf);
            let shown = rhwp::renderer::composer::pua_to_text_surface(raw);
            if shown != raw {
                replacements.insert(ch as u32, shown.into_owned());
            }
        }
        println!("{}", serde_json::to_string(&replacements).unwrap());
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--boundaries") {
        let cases: Vec<(String, usize, usize, u8)> =
            serde_json::from_reader(std::io::stdin()).unwrap();
        for (text, start, line, unit) in cases {
            let chars: Vec<_> = text.chars().collect();
            let before = break_before_text_token(&chars, start, line, unit)
                || symbol_boundary_break(&chars, start, line, unit);
            let after = can_break_after_text_token(&chars[start..], unit);
            println!("{}", json!([before, after]));
        }
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--token-fit") {
        type Fit = (i32, i32, i32, i32, Option<i32>, f64, i32, bool, bool, bool);
        let cases: Vec<Fit> = serde_json::from_reader(std::io::stdin()).unwrap();
        for (
            used,
            width,
            available,
            savings,
            word,
            tracking,
            adjustment,
            terminal,
            ink,
            tolerance,
        ) in cases
        {
            let mut cursor = FillCursor::new(0, true);
            cursor.lw = used;
            cursor.fit_terminal_ink = ink;
            let fit = fit_width(&cursor, width, available, &[tracking], terminal)
                .with_pair_adjustment(adjustment);
            let limit = if tolerance {
                line_break_tolerance_hwp(available)
            } else {
                0
            };
            let width_hu = fit.0;
            let ok = text_token_fits_in_line_with_tolerance_hwp(
                used, fit, savings, available, word, limit,
            );
            println!("{}", json!([width_hu, ok]));
        }
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--char-wrap") {
        type Case = (
            String,
            usize,
            usize,
            i32,
            f64,
            i32,
            i32,
            bool,
            Vec<f64>,
            f64,
            Vec<i32>,
        );
        let cases: Vec<Case> = serde_json::from_reader(std::io::stdin()).unwrap();
        for (text, start, line, width, size, first, normal, is_first, advances, base, gaps) in cases
        {
            let chars: Vec<_> = text.chars().collect();
            let mut cursor = FillCursor::new(line, is_first);
            cursor.lw = width;
            cursor.line_max_fs = size;
            cursor.fallback_char_idx = Some(start);
            let mut out = Vec::new();
            while let Some(result) = overflow(
                &mut cursor,
                &chars,
                &start,
                &advances,
                &base,
                &gaps,
                first,
                normal,
            ) {
                let row = result.line;
                out.push((
                    row.start_idx,
                    row.end_idx,
                    row.max_font_size,
                    row.has_line_break,
                ));
            }
            println!(
                "{}",
                json!([out, cursor.line_start_idx, cursor.lw, cursor.line_max_fs])
            );
        }
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--spaces") {
        type Case = (String, Vec<f64>, u8, i32, i32, Option<(i32, i32)>);
        let cases: Vec<Case> = serde_json::from_reader(std::io::stdin()).unwrap();
        for (text, widths, percent, width, available, object) in cases {
            let chars: Vec<_> = text.chars().collect();
            let mut budget = 0;
            for (i, &ch) in chars.iter().enumerate() {
                if ch == ' ' && !space_is_line_leading(&chars, 0, i) {
                    budget += condense_space_budget(to_hwp(widths[i]), percent);
                }
            }
            let savings = whole_space_savings_hwp(budget);
            let cut = overflowing_space_cut(0, chars.len() - 1, width, savings, available, object);
            println!(
                "{}",
                json!([savings, cut, line_break_tolerance_hwp(available)])
            );
        }
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--line-rules") {
        use std::io::Write;
        let style = ResolvedParaStyle(rhwp::renderer::style_resolver::ResolvedParaStyle {
            auto_space_kr_en: true,
            auto_space_kr_num: true,
            ..Default::default()
        });
        let mut flags = Vec::new();
        for ch in (0..=0x10ffff).filter_map(char::from_u32) {
            let mut bits =
                u8::from(is_line_start_forbidden(ch)) | u8::from(is_line_end_forbidden(ch)) << 1;
            for (i, (a, b)) in [(ch, 'A'), ('1', ch), ('한', ch), (ch, '글')]
                .into_iter()
                .enumerate()
            {
                let px =
                    style.automatic_gap(a, b, &[0, 1], 1, |left| if left { 13.33 } else { 16.0 });
                if to_hwp(px) > 0 {
                    bits |= 1 << (2 + i);
                }
            }
            flags.push(bits);
        }
        std::io::stdout().write_all(&flags).unwrap();
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--lines") {
        for path in std::env::args().skip(2) {
            let doc = rhwp::parser::parse_document(&std::fs::read(path).unwrap()).unwrap();
            let mut out = vec![];
            for s in &doc.sections {
                for p in &s.paragraphs {
                    collect_lines(p, &mut out);
                }
            }
            let resolved = rhwp::renderer::style_resolver::resolve_styles(&doc.doc_info, 96.);
            let metrics = resolved
                .char_styles
                .iter()
                .map(|s| {
                    json!([
                        s.font_sizes,
                        s.letter_spacings,
                        s.ratios,
                        s.font_positions,
                        s.superscript,
                        s.subscript
                    ])
                })
                .collect::<Vec<_>>();
            println!("{}", json!([out, metrics]));
        }
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--languages") {
        use std::io::Write;
        let categories: Vec<u8> = (0..=0x10ffff)
            .filter_map(char::from_u32)
            .map(|ch| rhwp::renderer::style_resolver::detect_lang_category(ch) as u8)
            .collect();
        std::io::stdout().write_all(&categories).unwrap();
        return;
    }
    let mut args = std::env::args().skip(1).peekable();
    let queries = args.peek().is_some_and(|arg| arg == "--queries");
    if queries {
        args.next();
    }
    let text = args.peek().is_some_and(|arg| arg == "--text");
    if text {
        args.next();
    }
    for path in args {
        let bytes = std::fs::read(path).unwrap();
        if queries {
            println!("{}", api(&bytes));
            continue;
        }
        if text {
            let doc = rhwp::parser::parse_document(&bytes).unwrap();
            let result = doc
                .sections
                .iter()
                .map(|s| {
                    s.paragraphs
                        .iter()
                        .map(project_paragraph)
                        .collect::<Vec<_>>()
                })
                .collect::<Vec<_>>();
            let styles = doc
                .doc_info
                .styles
                .iter()
                .map(|s| {
                    json!([
                        s.local_name,
                        s.english_name,
                        s.style_type,
                        s.next_style_id,
                        s.lang_id,
                        s.para_shape_id,
                        s.char_shape_id,
                        s.lock_form
                    ])
                })
                .collect::<Vec<_>>();
            let char_shapes = doc
                .doc_info
                .char_shapes
                .iter()
                .map(|c| {
                    json!([
                        c.font_ids,
                        c.ratios,
                        c.spacings,
                        c.relative_sizes,
                        c.char_offsets,
                        c.base_size,
                        c.italic,
                        c.bold,
                        c.superscript,
                        c.subscript,
                        c.emboss,
                        c.engrave,
                        c.kerning,
                        c.use_font_space,
                        c.emphasis_dot,
                        c.border_fill_id,
                        c.text_color,
                        c.shade_color,
                        c.underline_color,
                        format!("{:?}", c.underline_type),
                        c.underline_shape,
                        c.strikethrough,
                        c.strike_shape,
                        c.strike_color,
                        c.outline_type,
                        c.shadow_type,
                        c.shadow_color,
                        c.shadow_offset_x,
                        c.shadow_offset_y
                    ])
                })
                .collect::<Vec<_>>();
            let para_shapes = doc
                .doc_info
                .para_shapes
                .iter()
                .map(|c| {
                    json!([
                        c.margin_left,
                        c.margin_right,
                        c.indent,
                        c.spacing_before,
                        c.spacing_after,
                        c.line_spacing,
                        format!("{:?}", c.line_spacing_type),
                        format!("{:?}", c.alignment),
                        c.tab_def_id,
                        c.numbering_id,
                        c.border_fill_id,
                        c.border_spacing,
                        format!("{:?}", c.head_type),
                        c.para_level,
                        ((c.attr1 >> 9) & 127).min(75),
                        c.attr2 & 16 != 0,
                        c.attr2 & 32 != 0,
                        (c.attr1 >> 5) & 3,
                        (c.attr1 >> 7) & 1
                    ])
                })
                .collect::<Vec<_>>();
            let pages = doc
                .sections
                .iter()
                .map(|section| {
                    let p = &section.section_def.page_def;
                    let mut layouts = vec![];
                    for dpi in [72., 96., 144.] {
                        for n in [1, 2] {
                            let l =
                                rhwp::renderer::page_layout::PageLayoutInfo::from_page_def_for_page(
                                    p,
                                    &Default::default(),
                                    dpi,
                                    n,
                                );
                            let mut values = vec![l.page_width, l.page_height];
                            for a in [l.header_area, l.body_area, l.footer_area] {
                                values.extend([a.x, a.y, a.width, a.height]);
                            }
                            layouts.push(values);
                        }
                    }
                    json!([
                        [
                            p.width,
                            p.height,
                            p.margin_left,
                            p.margin_right,
                            p.margin_top,
                            p.margin_bottom,
                            p.margin_header,
                            p.margin_footer,
                            p.margin_gutter,
                            p.attr,
                            p.landscape,
                            format!("{:?}", p.binding)
                        ],
                        layouts
                    ])
                })
                .collect::<Vec<_>>();
            let faces = doc
                .doc_info
                .font_faces
                .iter()
                .map(|group| {
                    group
                        .iter()
                        .map(|f| {
                            json!([
                                f.name,
                                f.alt_type,
                                f.alt_name,
                                f.type_info,
                                f.default_name,
                                f.subst_font.as_ref().map(|s| (&s.face, s.font_type))
                            ])
                        })
                        .collect::<Vec<_>>()
                })
                .collect::<Vec<_>>();
            let columns=doc.sections.iter().map(|section|{
let mut areas=vec![];
for p in &section.paragraphs{
for ctrl in &p.controls{
if let rhwp::model::control::Control::ColumnDef(c)=ctrl{
for n in [1,2]{
let l=rhwp::renderer::page_layout::PageLayoutInfo::from_page_def_for_page(&section.section_def.page_def,c,96.,n);
areas.push(l.column_areas.iter().map(|a|[a.x,a.y,a.width,a.height]).collect::<Vec<_>>());
}
}
}
}
areas
}).collect::<Vec<_>>();
            println!(
                "{}",
                json!([
                    result,
                    styles,
                    char_shapes,
                    para_shapes,
                    pages,
                    columns,
                    faces,
                    doc.doc_info
                        .tab_defs
                        .iter()
                        .map(|td| json!([
                            td.attr,
                            td.auto_tab_left,
                            td.auto_tab_right,
                            td.tabs
                                .iter()
                                .map(|t| json!([
                                    t.position,
                                    t.hwpx_case_position_char,
                                    t.tab_type,
                                    t.fill_type
                                ]))
                                .collect::<Vec<_>>()
                        ]))
                        .collect::<Vec<_>>()
                ])
            );
            continue;
        }
        let mut reader = CfbReader::open(&bytes).unwrap();
        let header = reader.read_file_header().unwrap();
        let h = parse_file_header(&header).unwrap();
        let doc_info = reader.read_stream_raw("/DocInfo").unwrap();
        let section = reader.read_stream_raw("/BodyText/Section0").unwrap();
        let info_records = records(&reader.read_doc_info(h.flags.compressed).unwrap());
        let section_records = records(
            &reader
                .read_body_text_section(0, h.flags.compressed, false)
                .unwrap(),
        );
        println!(
            "{}",
            json!([
                h.version.to_string(),
                header,
                doc_info,
                section,
                info_records,
                section_records,
                metadata(&reader.read_doc_info(h.flags.compressed).unwrap())
            ])
        );
    }
}
