#![allow(dead_code)]
#[path = "../../../../reference/rhwp/src/parser/byte_reader.rs"]
mod byte_reader;
#[path = "../../../../reference/rhwp/src/parser/header.rs"]
mod header;
#[path = "../../../../reference/rhwp/src/parser/record.rs"]
mod record;
#[path = "../../../../reference/rhwp/src/parser/tags.rs"]
mod tags;
use byte_reader::ByteReader;
use serde_json::{json, Value};
use std::io::{self, BufRead};

fn measure(op: &str, data: &[u8]) -> Value {
    let mut r = ByteReader::new(data);
    match op {
        "repeat" => {
            let bytes = data.repeat(1_000_001);
            let rows = record::Record::read_all(&bytes).unwrap();
            json!([rows.len(), rows.last().unwrap().tag_id])
        }
        "records" => match record::Record::read_all(data) {
            Ok(items) => json!(items
                .into_iter()
                .map(|r| (r.tag_id, r.level, r.size, r.data))
                .collect::<Vec<_>>()),
            Err(record::RecordError::UnexpectedEof {
                tag_id,
                expected,
                available,
            }) => json!([tag_id, expected, available]),
            Err(record::RecordError::IoError(_)) => json!("extended"),
        },
        "header" => match header::parse_file_header(data) {
            Ok(h) => {
                let v = h.version;
                let f = h.flags;
                json!([
                    v.to_string(),
                    v.is_supported(),
                    f.raw,
                    f.compressed,
                    f.encrypted,
                    f.distribution,
                    f.script,
                    f.drm,
                    f.xml_template,
                    f.document_history,
                    f.digital_signature,
                    f.public_key_encrypted,
                    f.modified_certificate,
                    f.prepare_distribution,
                    h.encrypt_version
                ])
            }
            Err(header::HeaderError::TooShort(_)) => json!("short"),
            Err(header::HeaderError::InvalidSignature) => json!("signature"),
            Err(e) => panic!("{e}"),
        },
        "numbers" => json!([
            r.read_u8().ok(),
            r.read_i8().ok(),
            r.read_u16().ok(),
            r.read_i16().ok(),
            r.read_u32().ok(),
            r.read_i32().ok(),
            r.read_i64().ok().map(|x| x.to_string()),
            r.read_color_ref().ok(),
            r.read_remaining().ok(),
            r.position()
        ]),
        "string" => json!([r.read_hwp_string().ok(), r.position(), r.remaining()]),
        "seek" => {
            r.set_position(2);
            json!([
                r.skip(1).is_ok(),
                r.read_bytes(2).ok(),
                r.is_empty(),
                r.position()
            ])
        }
        _ => panic!("unknown operation"),
    }
}

fn main() {
    for line in io::stdin().lock().lines() {
        let (op, data): (String, Vec<u8>) = serde_json::from_str(&line.unwrap()).unwrap();
        println!("{}", measure(&op, &data));
    }
}
