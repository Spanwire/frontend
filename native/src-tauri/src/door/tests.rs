//! The tests of the door's client (`door.rs`), against the hub's fixtures of the local-door wire.

use super::*;
use std::os::unix::net::UnixListener;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::mpsc::Receiver;

/// A fixture of Spanwire's local-door wire, fetched anew once per test run (web/scripts/hub-api.mjs).
fn fixture(name: &str) -> Value {
    static FETCH: std::sync::Once = std::sync::Once::new();
    let web = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../web");
    FETCH.call_once(|| {
        let status = std::process::Command::new("node")
            .arg("scripts/hub-api.mjs")
            .current_dir(&web)
            .status()
            .expect("node runs");
        assert!(status.success(), "the hub's API files were not fetched");
    });
    let path = web.join("wire/fixtures/local").join(name);
    serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap()
}

/// A door that lets everyone in: hello, sessions and relayed messages, then each request answered with
/// `answer(request)`.
fn door(folder: &Path, name: &str, answer: fn(&Value) -> Value) {
    let listener = UnixListener::bind(folder.join(format!("{name}.sock"))).unwrap();
    std::thread::spawn(move || {
        for conn in listener.incoming().flatten() {
            std::thread::spawn(move || {
                let mut w = conn.try_clone().unwrap();
                for f in [
                    fixture("hello.json"),
                    fixture("sessions.json"),
                    fixture("acp.json"),
                    fixture("pending.json"),
                    fixture("pending-search.json"),
                    fixture("settled.json"),
                ] {
                    writeln!(w, "{f}").unwrap();
                }
                for line in BufReader::new(conn).lines().map_while(Result::ok) {
                    let req: Value = serde_json::from_str(&line).unwrap();
                    let mut res = answer(&req);
                    res["id"] = req["id"].clone();
                    writeln!(w, "{res}").unwrap();
                }
            });
        }
    });
}

/// A door that closes every connection at once, as the station's does to an unsigned peer; counts the knocks.
fn shut_door(folder: &Path, name: &str) -> Arc<AtomicUsize> {
    let listener = UnixListener::bind(folder.join(format!("{name}.sock"))).unwrap();
    let knocks = Arc::new(AtomicUsize::new(0));
    let counted = knocks.clone();
    std::thread::spawn(move || {
        for conn in listener.incoming().flatten() {
            counted.fetch_add(1, Ordering::SeqCst);
            drop(conn);
        }
    });
    knocks
}

fn doors(folder: &Path) -> (Doors, Receiver<Value>) {
    let (tx, rx) = channel();
    let tx = Mutex::new(tx);
    let doors = Doors::new(folder.to_path_buf(), move |e| {
        let v = match e {
            Event::Stations(s) => json!({ "stations": s }),
            Event::Acp(a) => json!({ "acp": a }),
        };
        let _ = tx.lock().unwrap().send(v);
    });
    (doors, rx)
}

/// Waits for the first event that `ok` accepts.
fn until(rx: &Receiver<Value>, ok: impl Fn(&Value) -> bool) -> Value {
    loop {
        let e = rx.recv_timeout(Duration::from_secs(5)).expect("no event");
        if ok(&e) {
            return e;
        }
    }
}

#[test]
fn a_station_is_known_by_its_hello_and_sessions() {
    let dir = tempfile::tempdir().unwrap();
    door(dir.path(), "devbox", |_| json!({}));
    let (doors, rx) = doors(dir.path());
    doors.scan();
    let e = until(&rx, |e| {
        e["stations"]["devbox"]["sessions"]
            .as_array()
            .is_some_and(|s| !s.is_empty())
    });
    let st = &e["stations"]["devbox"];
    assert_eq!(st["hello"]["boundary"], fixture("hello.json")["boundary"]);
    assert_eq!(
        st["sessions"],
        fixture("sessions.json")["snapshot"]["sessions"]
    );
    assert!(st["error"].is_null());
}

#[test]
fn held_sends_reach_the_page_until_they_are_settled() {
    let dir = tempfile::tempdir().unwrap();
    door(dir.path(), "devbox", |_| json!({}));
    let (doors, rx) = doors(dir.path());
    doors.scan();
    // pending.json is settled (settled.json); pending-search.json still waits
    let e = until(&rx, |e| {
        e["stations"]["devbox"]["pending"]
            .as_array()
            .is_some_and(|p| p.len() == 1 && p[0]["kind"] == "search")
    });
    assert_eq!(
        e["stations"]["devbox"]["pending"][0],
        fixture("pending-search.json")
    );
}

#[test]
fn relayed_messages_reach_the_page_with_their_station() {
    let dir = tempfile::tempdir().unwrap();
    door(dir.path(), "devbox", |_| json!({}));
    let (doors, rx) = doors(dir.path());
    doors.scan();
    let e = until(&rx, |e| !e["acp"].is_null());
    assert_eq!(e["acp"]["station"], "devbox");
    assert_eq!(e["acp"]["messages"], fixture("acp.json")["messages"]);
}

#[test]
fn a_request_gets_the_response_of_its_own_id() {
    let dir = tempfile::tempdir().unwrap();
    door(dir.path(), "devbox", |req| {
        assert_eq!(req["action"], "history");
        fixture("response-history.json")
    });
    let (doors, rx) = doors(dir.path());
    doors.scan();
    until(&rx, |e| !e["stations"]["devbox"]["hello"].is_null());
    let args = fixture("request-history.json")["args"].clone();
    let res = doors.request("devbox", "history", args).unwrap();
    assert_eq!(res["ok"], true);
    assert_eq!(res["result"], fixture("response-history.json")["result"]);
}

#[test]
fn a_door_that_refuses_the_app_says_so() {
    let dir = tempfile::tempdir().unwrap();
    shut_door(dir.path(), "apple");
    let (doors, rx) = doors(dir.path());
    doors.scan();
    let e = until(&rx, |e| !e["stations"]["apple"]["error"].is_null());
    assert!(e["stations"]["apple"]["error"]
        .as_str()
        .unwrap()
        .contains("signed"));
    assert!(doors.request("apple", "history", json!({})).is_err());
}

#[test]
fn a_refused_door_that_opens_again_is_let_in_without_restarting_the_app() {
    let dir = tempfile::tempdir().unwrap();
    shut_door(dir.path(), "personal");
    let (doors, rx) = doors(dir.path());
    doors.scan();
    until(&rx, |e| !e["stations"]["personal"]["error"].is_null());
    // The station restarts as a build that lets the app in: a new socket in the old one's place.
    std::fs::remove_file(dir.path().join("personal.sock")).unwrap();
    door(dir.path(), "personal", |_| json!({}));
    doors.scan();
    let e = until(&rx, |e| {
        e["stations"]["personal"]["hello"]["name"] == "devbox"
    });
    assert!(e["stations"]["personal"]["error"].is_null());
}

#[test]
fn a_door_that_keeps_refusing_is_not_knocked_on_in_a_tight_loop() {
    let dir = tempfile::tempdir().unwrap();
    let knocks = shut_door(dir.path(), "apple");
    let (doors, rx) = doors(dir.path());
    doors.scan();
    until(&rx, |e| !e["stations"]["apple"]["error"].is_null());
    for _ in 0..20 {
        doors.scan();
        std::thread::sleep(Duration::from_millis(5));
    }
    assert_eq!(knocks.load(Ordering::SeqCst), 1);
}

#[test]
fn the_pause_before_knocking_again_grows_to_a_limit() {
    let waits: Vec<u64> = std::iter::successors(Some(FIRST_RETRY), |w| Some(next_retry(*w)))
        .take(7)
        .map(|w| w.as_secs())
        .collect();
    assert_eq!(waits, [3, 6, 12, 24, 48, 60, 60]);
}

#[test]
fn an_unknown_station_is_an_error() {
    let dir = tempfile::tempdir().unwrap();
    let (doors, _rx) = doors(dir.path());
    assert_eq!(
        doors.request("nowhere", "stop", json!({})).unwrap_err(),
        "no such station"
    );
}
