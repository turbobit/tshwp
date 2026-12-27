use rhwp::parser::{cfb_reader::CfbReader, header::parse_file_header, record::Record};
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
fn main() {
    for path in std::env::args().skip(1) {
        let bytes = std::fs::read(path).unwrap();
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
