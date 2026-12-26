#![allow(dead_code)]
#[path = "../../../../reference/rhwp/src/parser/byte_reader.rs"]
mod byte_reader;
use byte_reader::ByteReader;
use serde_json::{json, Value};
use std::io::{self, BufRead};

fn measure(op: &str, data: &[u8]) -> Value {
    let mut r = ByteReader::new(data);
    match op {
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
