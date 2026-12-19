// Bounded v2 events for the staging endpoint and the production play log. Save only canonical, validated JSON.
use crate::report::{Row, Val};
use serde_json::Value;

pub const MAX_BODY: usize = 4096;
const COMMON: &[&str] = &[
    "v", "vid", "g", "seq", "d", "gpu", "browser", "sample", "ms", "t", "hid", "chip",
];
const MEASURES: &[&str] = &[
    "gap",
    "cpu",
    "gpuMs",
    "entryMs",
    "nextEntryMs",
    "outsideMs",
    "world",
    "traffic",
    "crowd",
    "draw",
    "calls",
    "tri",
    "tiles",
    "speed",
    "view",
    "physics",
    "other",
    "jobs",
    "programs",
    "textures",
    "pixels",
    "pre",
    "post",
    "geometry",
    "vegetation",
    "hud",
    "shadow",
    "cockpit",
    "fx",
];

fn chip_ok(chip: &str) -> bool {
    if matches!(
        chip,
        "apple" | "software" | "intel" | "other" | "amd" | "nvidia" | "mali" | "adreno"
    ) {
        return true;
    }
    let digits = chip.strip_prefix("adreno").or_else(|| {
        chip.strip_prefix("mali")
            .map(|s| s.strip_prefix(['g', 'G', 't', 'T']).unwrap_or(s))
    });
    digits.is_some_and(|s| (1..=5).contains(&s.len()) && s.bytes().all(|c| c.is_ascii_digit()))
}

fn valid(v: &Value) -> bool {
    let Some(obj) = v.as_object() else {
        return false;
    };
    let range =
        |a: &Value, min: i64, max: i64| a.as_i64().is_some_and(|x| (min..=max).contains(&x));
    let build = v["g"].as_str().unwrap_or("");
    let id = v["vid"].as_str().unwrap_or("");
    if obj
        .get("chip")
        .is_some_and(|chip| !chip.as_str().is_some_and(chip_ok))
        || v["v"] != 2
        || id.len() != 16
        || !id.bytes().all(|c| c.is_ascii_hexdigit())
        || build.is_empty()
        || build.len() > 48
        || !build
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || b"._-".contains(&c))
        || !matches!(v["d"].as_str(), Some("phone" | "desktop"))
        || !matches!(
            v["browser"].as_str(),
            Some("chrome" | "safari" | "firefox" | "other")
        )
        || !matches!(
            v["gpu"].as_str(),
            Some("apple" | "adreno" | "mali" | "intel" | "amd" | "nvidia" | "other")
        )
        || !range(&v["seq"], 0, 1000000)
        || !range(&v["ms"], 0, 2_000_000_000)
        || !range(&v["sample"], 0, 1)
        || !range(&v["hid"], 0, 1)
    {
        return false;
    }
    let keys = |allowed: &[&str]| {
        obj.keys()
            .all(|k| COMMON.contains(&k.as_str()) || allowed.contains(&k.as_str()))
    };
    match v["t"].as_str() {
        Some("boot" | "ready" | "draw" | "play" | "lost" | "restored" | "recovered" | "error") => {
            keys(&[])
        }
        Some("batch") => {
            let (Some(hist), Some(cells)) = (v["hist"].as_array(), v["cells"].as_array()) else {
                return false;
            };
            // Optional per-batch deltas: sends, combined frames, predictions,
            // corrections, cumulative residual (cm), stationary sleep (ms).
            // Optional suffix includes checks, mismatches, summed lag error, severe mismatches and repairs.
            if !keys(&["hist", "cells", "skips", "net"])
                || v.get("net").is_some_and(|n| {
                    !n.as_array().is_some_and(|a| {
                        matches!(a.len(), 6 | 16) && a.iter().all(|x| range(x, 0, 2_000_000_000))
                            && (a.len() == 6 || (a[9].as_u64() <= a[7].as_u64() && a[7].as_u64() <= a[6].as_u64()))
                    })
                })
                || hist.len() != 15
                || cells.is_empty()
                || cells.len() > 24
                || !range(&v["skips"], 0, 100000000)
                || !hist.iter().all(|a| range(a, 0, 100000000))
            {
                return false;
            }
            let mut total = 0;
            for cell in cells {
                let Some(c) = cell.as_array() else {
                    return false;
                };
                if c.len() != 12
                    || !range(&c[0], -512, 512)
                    || !range(&c[1], -512, 512)
                    || !range(&c[2], 0, 2)
                    || !range(&c[3], 0, 4)
                    || !c[4..].iter().all(|a| range(a, 0, 2_000_000_000))
                {
                    return false;
                }
                let frames = c[4].as_u64().unwrap();
                if frames == 0 || c[8].as_u64().unwrap() > frames || c[9].as_u64() > c[8].as_u64() {
                    return false;
                }
                total += frames;
            }
            total == hist.iter().filter_map(Value::as_u64).sum::<u64>()
        }
        Some("probe") => {
            v["sample"] == 1
                && matches!(v["kind"].as_str(), Some("random" | "stall"))
                && range(&v["x"], -512, 512)
                && range(&v["z"], -512, 512)
                && range(&v["mode"], 0, 2)
                && range(&v["age"], 0, 4)
                && obj.iter().all(|(k, a)| {
                    COMMON.contains(&k.as_str())
                        || ["kind", "x", "z", "mode", "age"].contains(&k.as_str())
                        || (k == "queueBusy" && v["kind"] == "random" && v.get("gpuMs").is_none() && range(a, 0, 1))
                        || (k == "skips" && range(a, 0, 65535))
                        || (k == "queueFrames" && range(a, 0, 3)
                            && v["queueBusy"].as_i64() == Some(if a == 0 { 0 } else { 1 }))
                        || (MEASURES.contains(&k.as_str())
                            && a.as_f64().is_some_and(|n| (0.0..=2e9).contains(&n)))
                })
        }
        _ => false,
    }
}

pub const MAX_INLINE: usize = 12 * 1024;

// A bad attachment must not invalidate the play log. Only keep canonical, validated events.
pub fn inline(raw: &str) -> Option<String> {
    if raw.len() > MAX_INLINE {
        return None;
    }
    let events: Vec<Value> = serde_json::from_str(raw).ok()?;
    if !(1..=16).contains(&events.len()) {
        return None;
    }
    let checked: Vec<_> = events.into_iter().filter(valid).collect();
    let encoded = serde_json::to_string(&checked).ok()?;
    (!checked.is_empty() && encoded.len() <= MAX_INLINE).then_some(encoded)
}

// Retain summary batches first, then diagnostics that fit the remaining allowance.
fn compact(raw: &str, limit: usize) -> Option<String> {
    let mut events: Vec<Value> = serde_json::from_str(raw).ok()?;
    events.sort_by_key(|e| e["t"] != "batch");
    let mut out = String::from("[");
    for e in events {
        let s = e.to_string();
        if out.len() + s.len() + 1 + usize::from(out.len() > 1) <= limit {
            if out.len() > 1 {
                out.push(',');
            }
            out.push_str(&s);
        }
    }
    out.push(']');
    (out.len() > 2).then_some(out)
}

// The server seeds both counters from today's partition. Keep a small tail
// for late arrivals, capped at 25% so typical days retain all timing detail.
pub const DAILY: u64 = 16 * 1024 * 1024;
fn reserve(rows: u64) -> u64 {
    rows.saturating_mul(384).min(DAILY / 4)
}

pub fn budget(row: &mut Row, used: &mut u64, remaining_rows: u64) {
    let Some(("perf", Val::S(Some(payload)))) = row.last_mut() else {
        return;
    };
    let available = DAILY.saturating_sub(*used);
    // As the reserve shrinks, allow at least one compact event until the cap is reached.
    let limit = available
        .saturating_sub(reserve(remaining_rows))
        .max(384)
        .min(available) as usize;
    if payload.len() > limit {
        let Some(smaller) = compact(payload, limit) else {
            row.pop();
            return;
        };
        *payload = smaller;
    }
    *used += payload.len() as u64;
}

pub fn parse(body: &[u8]) -> Option<Row> {
    if body.first()==Some(&b'[') {
        let checked = inline(std::str::from_utf8(body).ok()?)?;
        return Some(vec![("payload",Val::S(Some(checked)))]);
    }
    if body.len() > MAX_BODY {
        return None;
    }
    let v: Value = serde_json::from_slice(body).ok()?;
    valid(&v).then(|| vec![("payload", Val::S(Some(v.to_string())))])
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    fn event(t: &str) -> Value {
        json!({"v":2,"vid":"123456789abcdef0","g":"0.5.stg-123", "seq":5,"d":"phone","gpu":"other","browser":"safari","sample":1,"ms":3000,"t":t,"hid":0})
    }
    #[test]
    fn coarse_chips() {
        let mut v = event("ready");
        for chip in [
            "adreno610",
            "maliG76",
            "apple",
            "software",
            "intel",
            "other",
        ] {
            v["chip"] = json!(chip);
            assert!(valid(&v));
        }
        for chip in ["ANGLE (Vendor)", "adreno2foo", "maliG123456", "maliGG3"] {
            v["chip"] = json!(chip);
            assert!(!valid(&v));
        }
    }

    #[test]
    fn inline_contract() {
        let mut probe = event("probe");
        for (k, a) in json!({"kind":"random","x":1,"z":-5,"mode":0,"age":0,"gap":32,
            "queueBusy":1,"geometry":1,"vegetation":0.2,"hud":0.1,"shadow":2,"cockpit":0.3,"fx":0})
        .as_object()
        .unwrap()
        {
            probe[k] = a.clone();
        }
        let mut bad = probe.clone();
        bad["name"] = json!("Private");
        let raw = json!([probe, bad]);
        let got: Value = serde_json::from_str(&inline(&raw.to_string()).unwrap()).unwrap();
        assert_eq!(got, json!([probe]));
        assert!(inline(&json!(vec![probe; 17]).to_string()).is_none());
        assert!(inline(&" ".repeat(MAX_INLINE + 1)).is_none());
    }

    #[test]
    fn compact_keeps_summary_and_budget_after_cold_start() {
        let mut batch = event("batch");
        batch["cells"] = json!([[-5, 2, 1, 0, 15, 500, 250, 0, 0, 0, 33, 800000]]);
        batch["hist"] = json!(vec![1; 15]);
        batch["skips"] = json!(1);
        let mut events = vec![event("boot"); 15];
        events.push(batch.clone());
        let payload = inline(&json!(events).to_string()).unwrap();
        let mut used = DAILY - reserve(2);
        for remain in [1, 0] {
            let mut row = vec![("perf", Val::S(Some(payload.clone())))];
            budget(&mut row, &mut used, remain);
            let Val::S(Some(ref stored)) = row[0].1 else {
                panic!()
            };
            assert_eq!(serde_json::from_str::<Value>(stored).unwrap()[0], batch);
            assert!(used <= DAILY - reserve(remain));
        }
    }

    #[test]
    fn anonymous_only() {
        let mut v = event("boot");
        assert!(parse(v.to_string().as_bytes()).is_some());
        assert!(crate::report::parse(v.to_string().as_bytes()).is_none());
        v["name"] = json!("A");
        assert!(!valid(&v));
        assert!(parse(&[b' '; MAX_BODY + 1]).is_none());
    }
    #[test]
    fn coarse_batches() {
        let mut v = event("batch");
        v["cells"] = json!([[-5, 2, 1, 0, 15, 500, 250, 0, 0, 0, 33, 800000]]);
        v["hist"] = json!(vec![1; 15]);
        v["skips"] = json!(1);
        assert!(valid(&v));
        v["net"] = json!([12, 2, 15, 1, 350, 4000]);
        assert!(valid(&v));
        v["net"] = json!(vec![1; 16]);
        assert!(valid(&v));
        v["net"][7] = json!(2);
        assert!(!valid(&v));
        for bad in [json!(vec![0; 17]), json!(vec![0; 7]), json!([1, 1, 1, 1, 1, -2]), json!("location"), json!(null)] {
            v["net"] = bad;
            assert!(!valid(&v));
        }
        v.as_object_mut().unwrap().remove("net");
        v["cells"][0][4] = json!(16);
        assert!(!valid(&v));
        v["cells"][0][4] = json!(15);
        v["cells"][0][0] = json!(5.3);
        assert!(!valid(&v));
    }
    #[test]
    fn sampled_only() {
        let mut v = event("probe");
        for (k, a) in json!({"kind":"stall","x":-5,"z":4,"mode":2,"age":3,"gap":501.9})
            .as_object()
            .unwrap()
        {
            v[k] = a.clone();
        }
        assert!(valid(&v));
        v["queueBusy"] = json!(1);
        assert!(!valid(&v)); // stalls aren't the random baseline
        v["kind"] = json!("random");
        assert!(valid(&v));
        v["queueBusy"] = json!(2);
        assert!(!valid(&v));
        v["queueBusy"] = json!(0);
        assert!(valid(&v));
        v["queueFrames"] = json!(3);
        assert!(!valid(&v));
        v["queueBusy"] = json!(1);
        assert!(valid(&v));
        v["queueFrames"] = json!(4);
        assert!(!valid(&v));
        v.as_object_mut().unwrap().remove("queueFrames");
        v["gpuMs"] = json!(5);
        assert!(!valid(&v)); // a fence observation never replaces a timer result
        v.as_object_mut().unwrap().remove("queueBusy");
        assert!(valid(&v));
        v["sample"] = json!(0);
        assert!(!valid(&v));
    }
}
