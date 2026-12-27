use rhwp::parser::{cfb_reader::CfbReader, header::parse_file_header, record::Record};
use serde_json::{json, Value};

fn records(bytes: &[u8]) -> Vec<Value> {
    Record::read_all(bytes)
        .unwrap()
        .into_iter()
        .map(|r| json!([r.tag_id, r.level, r.size, r.data]))
        .collect()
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
                section_records
            ])
        );
    }
}
