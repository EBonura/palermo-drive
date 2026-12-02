// Group commit: rows from many requests are written by one statement. A single writer task takes every row that is waiting (at most MAX_BATCH), writes them together, and answers each waiting request
// with the result of that one write. A row that arrives while a write is running waits for it and goes in the next batch, so an idle service writes at once (no timer, no waiting for company) and a busy one
// writes bigger batches. A request is answered only after its row was written (or the write failed), never before, so an instance that stops cannot lose a row that was already acknowledged.
use crate::report::Row;
use std::future::Future;
use tokio::sync::{mpsc, oneshot};

// 100 rows are 4 000 query parameters, well under BigQuery's 10 000 and 1 MB statement limits
pub const MAX_BATCH: usize = 100;

type Waiting = (Row, oneshot::Sender<bool>);

pub struct Batcher(mpsc::UnboundedSender<Waiting>);

impl Batcher {
    // `write` stores all rows of a batch or none and says which
    pub fn start<W, F>(write: W) -> Batcher
    where
        W: Fn(Vec<Row>) -> F + Send + 'static,
        F: Future<Output = bool> + Send + 'static,
    {
        let (tx, rx) = mpsc::unbounded_channel();
        tokio::spawn(run(rx, write));
        Batcher(tx)
    }

    // true: the row is stored
    pub async fn store(&self, row: Row) -> bool {
        let (tx, rx) = oneshot::channel();
        self.0.send((row, tx)).is_ok() && rx.await.unwrap_or(false)
    }
}

async fn run<W, F>(mut rx: mpsc::UnboundedReceiver<Waiting>, write: W)
where
    W: Fn(Vec<Row>) -> F,
    F: Future<Output = bool>,
{
    while let Some(first) = rx.recv().await {
        let mut rows = vec![first.0];
        let mut waiting = vec![first.1];
        while rows.len() < MAX_BATCH {
            match rx.try_recv() {
                Ok((r, w)) => {
                    rows.push(r);
                    waiting.push(w);
                }
                Err(_) => break,
            }
        }
        let ok = write(rows).await;
        for w in waiting {
            let _ = w.send(ok);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::report::Val;
    use std::sync::{Arc, Mutex};
    use std::time::Duration;

    fn row(n: i64) -> Row {
        vec![("secs", Val::I(Some(n)))]
    }

    fn batcher(ok: bool, delay_ms: u64, log: Arc<Mutex<Vec<usize>>>) -> Batcher {
        Batcher::start(move |rows: Vec<Row>| {
            let log = log.clone();
            async move {
                tokio::time::sleep(Duration::from_millis(delay_ms)).await;
                if ok {
                    log.lock().unwrap().push(rows.len());
                }
                ok
            }
        })
    }

    #[tokio::test]
    async fn a_lone_row_is_written_at_once_and_rows_that_arrive_during_a_write_share_the_next() {
        let log = Arc::new(Mutex::new(vec![]));
        let b = Arc::new(batcher(true, 100, log.clone()));
        let first = tokio::spawn({
            let b = b.clone();
            async move { b.store(row(0)).await }
        });
        tokio::time::sleep(Duration::from_millis(20)).await; // the first write is running now
        let rest: Vec<_> = (1..=7).map(|i| tokio::spawn({ let b = b.clone(); async move { b.store(row(i)).await } })).collect();
        assert!(first.await.unwrap());
        for r in rest {
            assert!(r.await.unwrap());
        }
        assert_eq!(*log.lock().unwrap(), vec![1, 7]);
    }

    #[tokio::test]
    async fn a_batch_never_holds_more_than_the_maximum() {
        let log = Arc::new(Mutex::new(vec![]));
        let b = Arc::new(batcher(true, 50, log.clone()));
        let all: Vec<_> = (0..250).map(|i| tokio::spawn({ let b = b.clone(); async move { b.store(row(i)).await } })).collect();
        for r in all {
            assert!(r.await.unwrap());
        }
        let l = log.lock().unwrap();
        assert_eq!(l.iter().sum::<usize>(), 250);
        assert!(l.iter().all(|n| *n <= MAX_BATCH));
    }

    #[tokio::test]
    async fn a_failed_write_answers_every_waiting_request_with_a_failure_and_stores_nothing() {
        let log = Arc::new(Mutex::new(vec![]));
        let b = Arc::new(batcher(false, 50, log.clone()));
        let all: Vec<_> = (0..20).map(|i| tokio::spawn({ let b = b.clone(); async move { b.store(row(i)).await } })).collect();
        for r in all {
            assert!(!r.await.unwrap());
        }
        assert!(log.lock().unwrap().is_empty());
    }
}
