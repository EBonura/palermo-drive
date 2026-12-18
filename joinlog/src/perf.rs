// Separate, bounded, anonymous staging protocol. Save only canonical, validated JSON.
use crate::report::{Row, Val};
use serde_json::Value;

pub const MAX_BODY: usize = 4096;
const COMMON: &[&str] = &[
    "v", "vid", "g", "seq", "d", "gpu", "browser", "sample", "ms", "t", "hid", "chip",
];
const MEASURES: &[&str] = &[
    "gap", "cpu", "gpuMs", "world", "traffic", "crowd", "draw", "calls", "tri", "tiles", "speed",
    "view", "physics", "other", "jobs", "programs", "textures", "pixels", "pre", "post",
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
            if !keys(&["hist", "cells", "skips"])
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
                        || (MEASURES.contains(&k.as_str())
                            && a.as_f64().is_some_and(|n| (0.0..=2e9).contains(&n)))
                })
        }
        _ => false,
    }
}

pub fn parse(body: &[u8]) -> Option<Row> {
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
        v["sample"] = json!(0);
        assert!(!valid(&v));
    }
}
