// BigQuery over its REST API, as the service's own account. There is no key: on Cloud Run the access token comes from the metadata server and lives in memory for under an hour.
// Rows go in with a streaming insert (tabledata.insertAll): one request writes a whole batch of rows (batch.rs), and the request answers in a fraction of the time a DML statement takes.
// That matters more than BigQuery's own price: the service is billed for the time a request is open, and a DML INSERT kept it open for about 0.85 s a row (measured on 2 Dec 2026, about
// 18,500 s of instance time for 20,000 rows), while streaming costs USD 0.01 per 200 MB with each row counted as at least 1 KB, a few cents a month at the play log's caps. skipInvalidRows is false,
// so a batch with one bad row stores nothing: a row is never acknowledged unless it is in the table. The row count for the daily allowance is still a query, capped at 32 MiB billed (maximumBytesBilled).
use crate::report::{Row, Val};
use serde_json::{json, Value};
use std::time::{Duration, Instant};

const API: &str = "https://bigquery.googleapis.com/bigquery/v2/projects";
const TOKEN_URL: &str = "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token";
const MAX_BILLED: &str = "33554432";

pub struct Bq {
    http: reqwest::Client,
    project: String,
    dataset: String,
    table: String,
    location: String,
    token: tokio::sync::Mutex<Option<(String, Instant)>>,
    dev_sink: Option<String>,
}

impl Bq {
    pub fn new(project: String, dataset: String, table: String, location: String, dev_sink: Option<String>) -> Bq {
        let http = reqwest::Client::builder().timeout(Duration::from_secs(10)).build().expect("http client");
        Bq { http, project, dataset, table, location, token: tokio::sync::Mutex::new(None), dev_sink }
    }

    async fn token(&self) -> Option<String> {
        let mut t = self.token.lock().await;
        if let Some((tok, exp)) = t.as_ref() {
            if Instant::now() < *exp {
                return Some(tok.clone());
            }
        }
        let v: Value = self.http.get(TOKEN_URL).header("Metadata-Flavor", "Google").send().await.ok()?.error_for_status().ok()?.json().await.ok()?;
        let tok = v["access_token"].as_str()?.to_string();
        let life = v["expires_in"].as_u64().unwrap_or(300).saturating_sub(60);
        *t = Some((tok.clone(), Instant::now() + Duration::from_secs(life)));
        Some(tok)
    }

    async fn query(&self, sql: &str, params: Vec<Value>) -> Option<Value> {
        let tok = self.token().await?;
        let body = json!({ "query": sql, "useLegacySql": false, "parameterMode": "NAMED", "queryParameters": params, "location": self.location,
                           "timeoutMs": 8000, "maximumBytesBilled": MAX_BILLED });
        let res = self.http.post(format!("{API}/{}/queries", self.project)).bearer_auth(tok).json(&body).send().await.ok()?;
        if !res.status().is_success() {
            return None;
        }
        let v: Value = res.json().await.ok()?;
        if v["jobComplete"].as_bool() != Some(true) || v.get("errors").is_some() {
            return None;
        }
        Some(v)
    }

    // all rows in one request: with skipInvalidRows false they are stored together or not at all. ts is this server's clock, as CURRENT_TIMESTAMP() was.
    pub async fn insert(&self, rows: Vec<Row>) -> bool {
        if let Some(path) = &self.dev_sink {
            return rows.iter().all(|r| dev_append(path, r));
        }
        let Some(tok) = self.token().await else { return false };
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default();
        if matches!(self.table.as_str(),"events"|"perf_stg") && std::env::var("STORAGE_WRITE").as_deref() == Ok("1") {
            let table = format!("projects/{}/datasets/{}/tables/{}",self.project,self.dataset,self.table);
            return crate::storage::append(&self.http,&tok,&table,&rows,now.as_micros() as i64).await;
        }
        let body = insert_body(&rows, now.as_secs_f64(), now.as_nanos());
        let url = format!("{API}/{}/datasets/{}/tables/{}/insertAll", self.project, self.dataset, self.table);
        let Ok(res) = self.http.post(url).bearer_auth(tok).json(&body).send().await else { return false };
        if !res.status().is_success() {
            return false;
        }
        match res.json::<Value>().await {
            Ok(v) => v.get("insertErrors").map_or(true, |e| e.as_array().is_some_and(|a| a.is_empty())),
            Err(_) => false,
        }
    }

    // rows already written today (UTC), so that a restarted instance cannot start a fresh daily allowance
    pub async fn count_today(&self) -> Option<(u64,u64)> {
        if let Some(path) = &self.dev_sink {
            return Some((std::fs::read_to_string(path).map(|s| s.lines().count() as u64).unwrap_or(0),0));
        }
        let bytes = if self.table == "events" {"COALESCE(SUM(BYTE_LENGTH(perf)),0)"} else {"0"};
        let sql = format!("SELECT COUNT(*), {bytes} FROM `{}.{}.{}` WHERE ts >= TIMESTAMP_TRUNC(CURRENT_TIMESTAMP(), DAY)", self.project, self.dataset, self.table);   // (rows still in the streaming buffer are counted too)
        let v = self.query(&sql, vec![]).await?;
        let fields = &v["rows"][0]["f"];
        Some((fields[0]["v"].as_str()?.parse().ok()?, fields[1]["v"].as_str()?.parse().ok()?))
    }
}

// the insertAll request for a batch: ts in seconds since the epoch (BigQuery takes a number for a TIMESTAMP in streamed JSON), the row's values as they are (null stays null), and an
// insertId per row (the time of the request in nanoseconds and the row's place in it), so that BigQuery drops a duplicate if a request is ever sent twice
fn insert_body(rows: &[Row], ts: f64, nanos: u128) -> Value {
    let rows: Vec<Value> = rows
        .iter()
        .enumerate()
        .map(|(i, row)| {
            let mut o = serde_json::Map::new();
            o.insert("ts".into(), json!(ts));
            for (k, v) in row {
                o.insert((*k).into(), match v {
                    Val::S(s) => json!(s),
                    Val::I(n) => json!(n),
                });
            }
            json!({ "insertId": format!("{nanos}-{i}"), "json": Value::Object(o) })
        })
        .collect();
    json!({ "kind": "bigquery#tableDataInsertAllRequest", "skipInvalidRows": false, "ignoreUnknownValues": false, "rows": rows })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn one_request_for_a_batch_with_all_or_nothing() {
        let rows: Vec<Row> = vec![vec![("event", Val::S(Some("alive".into()))), ("secs", Val::I(Some(600))), ("name", Val::S(None))], vec![("event", Val::S(Some("join".into()))), ("secs", Val::I(Some(0))), ("name", Val::S(Some("Anna".into())))]];
        let b = insert_body(&rows, 1764700000.5, 42);
        assert_eq!(b["skipInvalidRows"], json!(false));
        assert_eq!(b["ignoreUnknownValues"], json!(false));
        let r = b["rows"].as_array().unwrap();
        assert_eq!(r.len(), 2);
        assert_eq!(r[0]["insertId"], json!("42-0"));
        assert_eq!(r[1]["insertId"], json!("42-1"));
        assert_eq!(r[0]["json"]["ts"], json!(1764700000.5));
        assert_eq!(r[0]["json"]["event"], json!("alive"));
        assert_eq!(r[0]["json"]["secs"], json!(600));
        assert!(r[0]["json"]["name"].is_null());
        assert_eq!(r[1]["json"]["name"], json!("Anna"));
    }
}

// local testing only (JOINLOG_DEV_SINK set): one JSON line per row instead of BigQuery
fn dev_append(path: &str, row: &Row) -> bool {
    use std::io::Write;
    let mut o = serde_json::Map::new();
    for (k, v) in row {
        o.insert((*k).into(), match v {
            Val::S(s) => json!(s),
            Val::I(i) => json!(i),
        });
    }
    std::fs::OpenOptions::new().create(true).append(true).open(path).and_then(|mut f| writeln!(f, "{}", Value::Object(o))).is_ok()
}
