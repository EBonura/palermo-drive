// Storage Write API, default stream. Each group commit half-closes one
// AppendRows RPC after a single message. The shared client pools HTTP/2
// connections. Never replay an ambiguous result on this at-least-once stream.
use crate::report::{Row, Val};
use prost::{
    encoding::{encode_key, encode_varint, WireType},
    Message,
};
use prost_types::{
    field_descriptor_proto::{Label, Type},
    DescriptorProto, FieldDescriptorProto,
};
use std::sync::OnceLock;

const URL: &str = "https://bigquerystorage.googleapis.com/google.cloud.bigquery.storage.v1.BigQueryWrite/AppendRows";

// Events table schema. Timestamp is epoch microseconds on the wire.
// Field numbers are positional here, so append new fields only.
const COLUMNS: &[(&str, Type)] = &[
    ("ts", Type::Int64),
    ("event", Type::String),
    ("visit", Type::String),
    ("name", Type::String),
    ("device", Type::String),
    ("lang", Type::String),
    ("version", Type::String),
    ("secs", Type::Int64),
    ("players", Type::Int64),
    ("play_s", Type::Int64),
    ("fps", Type::Int64),
    ("fps_slow_ms", Type::Int64),
    ("auto_lvl", Type::Int64),
    ("fps_mode", Type::Int64),
    ("shadow", Type::Int64),
    ("res_pct", Type::Int64),
    ("mem_mb", Type::Int64),
    ("gpu", Type::String),
    ("vehicle", Type::String),
    ("dist_m", Type::Int64),
    ("cash", Type::Int64),
    ("busts", Type::Int64),
    ("missions", Type::String),
    ("gfx", Type::String),
    ("iab", Type::Int64),
    ("hidden", Type::Int64),
    ("gpu_model", Type::String),
    ("model", Type::String),
    ("os", Type::String),
    ("os_ver", Type::String),
    ("browser", Type::String),
    ("browser_ver", Type::Int64),
    ("screen_w", Type::Int64),
    ("screen_h", Type::Int64),
    ("dpr_pct", Type::Int64),
    ("canvas_w", Type::Int64),
    ("canvas_h", Type::Int64),
    ("cores", Type::Int64),
    ("ram_mb", Type::Int64),
    ("webgl", Type::Int64),
    ("max_tex", Type::Int64),
    ("perf", Type::String),
];

fn message(dst: &mut Vec<u8>, tag: u32, payload: &[u8]) {
    encode_key(tag, WireType::LengthDelimited, dst);
    encode_varint(payload.len() as u64, dst);
    dst.extend_from_slice(payload);
}

const STAGING: &[(&str, Type)] = &[("ts", Type::Int64), ("payload", Type::String)];
fn schema(staging: bool, columns: &[(&str, Type)]) -> &'static [u8] {
    static STG: OnceLock<Vec<u8>> = OnceLock::new();
    static SCHEMA: OnceLock<Vec<u8>> = OnceLock::new();
    (if staging { &STG } else { &SCHEMA }).get_or_init(|| {
        let descriptor = DescriptorProto {
            name: Some("Event".into()),
            field: columns
                .iter()
                .enumerate()
                .map(|(i, (name, ty))| FieldDescriptorProto {
                    name: Some(name.to_string()),
                    number: Some(i as i32 + 1),
                    r#type: Some(*ty as i32),
                    label: Some(if i == 0 {
                        Label::Required
                    } else {
                        Label::Optional
                    } as i32),
                    ..Default::default()
                })
                .collect(),
            ..Default::default()
        };
        let mut schema = Vec::new();
        message(&mut schema, 1, &descriptor.encode_to_vec());
        schema
    })
}

fn frame(stream: &str, rows: &[Row], micros: i64) -> Option<Vec<u8>> {
    let staging = stream.ends_with("/tables/perf_stg/streams/_default");
    let columns = if staging { STAGING } else { COLUMNS };
    let mut serialized = Vec::new();
    let mut buf = Vec::new();
    for row in rows {
        buf.clear();
        encode_key(1, WireType::Varint, &mut buf);
        encode_varint(micros as u64, &mut buf);
        for (key, val) in row {
            let i = columns.iter().position(|c| c.0 == *key)?;
            if i == 0 {
                return None;
            }
            let tag = i as u32 + 1;
            match (columns[i].1, val) {
                (Type::String, Val::S(v)) => {
                    if let Some(s) = v {
                        message(&mut buf, tag, s.as_bytes());
                    }
                }
                (Type::Int64, Val::I(v)) => {
                    if let Some(n) = v {
                        encode_key(tag, WireType::Varint, &mut buf);
                        encode_varint(*n as u64, &mut buf);
                    }
                }
                _ => return None,
            }
        }
        message(&mut serialized, 1, &buf); // ProtoRows.serialized_rows
    }
    let mut data = Vec::new();
    message(&mut data, 1, schema(staging, columns));
    message(&mut data, 2, &serialized);
    let mut body = vec![0; 5]; // uncompressed gRPC frame
    message(&mut body, 1, stream.as_bytes());
    message(&mut body, 4, &data); // AppendRowsRequest.proto_rows
    let len = u32::try_from(body.len() - 5).ok()?;
    body[1..5].copy_from_slice(&len.to_be_bytes());
    Some(body)
}

#[derive(Message)]
struct Ack {
    #[prost(message, optional, tag = "1")]
    result: Option<()>,
    #[prost(message, optional, tag = "2")]
    error: Option<()>,
    #[prost(message, repeated, tag = "4")]
    row_errors: Vec<()>,
}

fn accepted(bytes: &[u8]) -> bool {
    if bytes.len() < 5 || bytes[0] != 0 || bytes[1..5] != ((bytes.len() - 5) as u32).to_be_bytes() {
        return false;
    }
    matches!(Ack::decode(&bytes[5..]),Ok(Ack{result:Some(_),error:None,row_errors}) if row_errors.is_empty())
}

pub async fn append(
    http: &reqwest::Client,
    token: &str,
    table: &str,
    rows: &[Row],
    micros: i64,
) -> bool {
    if rows.is_empty() {
        return true;
    }
    let stream = format!("{table}/streams/_default");
    let Some(body) = frame(&stream, rows, micros) else {
        return false;
    };
    let Ok(response) = http
        .post(URL)
        .version(reqwest::Version::HTTP_2)
        .bearer_auth(token)
        .header("content-type", "application/grpc")
        .header("te", "trailers")
        .header("x-goog-request-params", format!("write_stream={stream}"))
        .body(body)
        .send()
        .await
    else {
        return false;
    };
    if !response.status().is_success()
        || response
            .headers()
            .get("grpc-status")
            .is_some_and(|v| v != "0")
    {
        return false;
    }
    response.bytes().await.is_ok_and(|bytes| accepted(&bytes))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn must_receive_positive_ack() {
        assert!(accepted(&[0, 0, 0, 0, 2, 10, 0]));
        assert!(!accepted(&[]));
        assert!(!accepted(&[0, 0, 0, 0, 2, 10]));
        assert!(!accepted(&[0, 0, 0, 0, 2, 18, 0]));
        assert!(!accepted(&[0, 0, 0, 0, 4, 10, 0, 34, 0]));
    }
    #[test]
    fn typed_row_and_header() {
        let row = vec![
            ("event", Val::S(Some("alive".into()))),
            ("name", Val::S(None)),
            ("secs", Val::I(Some(0))),
            ("perf", Val::S(Some("[]".into()))),
        ];
        let msg = frame("stream", &[row], 1).unwrap();
        assert_eq!(msg[1..5], ((msg.len() - 5) as u32).to_be_bytes());
        assert!(
            msg.ends_with(&[8, 1, 18, 5, b'a', b'l', b'i', b'v', b'e', 64, 0, 210, 2, 2, 91, 93])
        );
        assert!(frame("stream", &[vec![("bad", Val::I(None))]], 1).is_none());
    }
}
