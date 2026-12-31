//! The client of this machine's stations' local doors (station ADR 0017). Each station opens a Unix socket in one
//! folder; only a process signed as Spanwire's app gets in. Over it, one JSON frame per line (Spanwire's local-door
//! wire, `wire/fixtures/local` of Spanwire/api): the station says `hello` and its `sessions`, then pushes `sessions` and `acp` frames
//! as they change and answers each `request` with a `response` of the same id.

use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::os::unix::fs::MetadataExt;
use std::os::unix::net::UnixStream;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime};

/// Where the stations' doors are on this platform. Only macOS has them so far (station ADR 0017).
pub fn default_folder() -> PathBuf {
    #[cfg(target_os = "macos")]
    return dirs::home_dir()
        .unwrap_or_default()
        .join("Library/Application Support/Spanwire/stations");
    #[cfg(not(target_os = "macos"))]
    return dirs::data_dir()
        .unwrap_or_default()
        .join("spanwire/stations");
}

/// How long a request waits for the door's response.
const ANSWER_WITHIN: Duration = Duration::from_secs(30);

/// The pause before a door that refused the app is knocked on again; it doubles with each refusal, up to `LAST_RETRY`.
const FIRST_RETRY: Duration = Duration::from_secs(3);
const LAST_RETRY: Duration = Duration::from_secs(60);

/// The pause after one more refusal.
fn next_retry(wait: Duration) -> Duration {
    (wait * 2).min(LAST_RETRY)
}

/// A socket file as it is now: a station that restarts opens a new one in the old one's place.
fn identity(path: &Path) -> Option<(u64, SystemTime)> {
    let m = std::fs::metadata(path).ok()?;
    Some((m.ino(), m.modified().ok()?))
}

/// What the doors tell the app, for the page.
pub enum Event {
    /// Every station and its sessions, after any change.
    Stations(Value),
    /// A station relayed messages of its driven sessions: `{ station, messages }`.
    Acp(Value),
}

#[derive(Default)]
struct Station {
    hello: Value,
    sessions: Vec<Value>,
    /// The sends and searches the station holds for the person's approval (door protocol 3), in the order it held
    /// them; each leaves with its `settled`.
    pending: Vec<Value>,
    /// Why the door is closed to this app, when it is.
    error: Option<String>,
    writer: Option<UnixStream>,
    waiting: HashMap<String, Sender<Value>>,
    /// While the app is connected or connecting to the door, so one door gets one connection.
    connecting: bool,
    /// After a refusal: the socket as it was, the pause that followed, and when the door is knocked on again.
    refused: Option<Refused>,
}

struct Refused {
    socket: Option<(u64, SystemTime)>,
    wait: Duration,
    again: Instant,
}

impl Station {
    /// Holds a request the station waits on the person for; a repeated one replaces the one it had.
    fn hold(&mut self, frame: Value) {
        self.settle(&frame);
        self.pending.push(frame);
    }

    /// Drops a request the station settled.
    fn settle(&mut self, frame: &Value) {
        self.pending.retain(|p| p["id"] != frame["id"]);
    }

    /// Whether to connect again to a door the app knows: one that refused it, once its socket was replaced (its station
    /// restarted) or its pause is over; never while a connection is open or being made.
    fn knock(&self, path: &Path) -> bool {
        match &self.refused {
            _ if self.connecting => false,
            None => false,
            Some(r) => identity(path) != r.socket || Instant::now() >= r.again,
        }
    }
}

/// Every station of this machine with an open door.
#[derive(Clone)]
pub struct Doors {
    folder: PathBuf,
    stations: Arc<Mutex<HashMap<String, Station>>>,
    event: Arc<dyn Fn(Event) + Send + Sync>,
}

impl Doors {
    pub fn new(folder: PathBuf, event: impl Fn(Event) + Send + Sync + 'static) -> Self {
        Doors {
            folder,
            stations: Default::default(),
            event: Arc::new(event),
        }
    }

    /// Connects to every door in the folder it isn't connected to yet, and again to one that refused the app once its
    /// station restarted or its pause is over; called again now and then, since a door opens and closes with its station.
    pub fn scan(&self) {
        let Ok(entries) = std::fs::read_dir(&self.folder) else {
            return;
        };
        for path in entries.flatten().map(|e| e.path()) {
            if path.extension().and_then(|x| x.to_str()) != Some("sock") {
                continue;
            }
            let name = path
                .file_stem()
                .unwrap_or_default()
                .to_string_lossy()
                .to_string();
            {
                let mut all = self.stations.lock().unwrap();
                let known = all.contains_key(&name);
                let st = all.entry(name.clone()).or_default();
                if known && !st.knock(&path) {
                    continue;
                }
                st.connecting = true;
            }
            let doors = self.clone();
            std::thread::spawn(move || doors.read(&name, &path));
        }
    }

    /// Scans every three seconds, on a thread of its own.
    pub fn watch(&self) {
        let doors = self.clone();
        std::thread::spawn(move || loop {
            doors.scan();
            std::thread::sleep(Duration::from_secs(3));
        });
    }

    fn read(&self, name: &str, path: &Path) {
        let stream = match UnixStream::connect(path) {
            Ok(s) => s,
            Err(e) => return self.closed(name, path, Some(format!("cannot connect: {e}"))),
        };
        if let Some(st) = self.stations.lock().unwrap().get_mut(name) {
            st.writer = stream.try_clone().ok();
        }
        let mut greeted = false;
        for line in BufReader::new(stream).lines() {
            let Ok(line) = line else { break };
            let Ok(frame) = serde_json::from_str::<Value>(&line) else {
                continue;
            };
            greeted = true;
            self.frame(name, frame);
        }
        // The door closes at once on a peer it doesn't accept, before any hello.
        let reason = (!greeted).then(|| {
            "the door didn't let this app in: is it signed as the station expects?".to_string()
        });
        self.closed(name, path, reason);
    }

    /// Takes one frame of a station's door into its state, or hands it to whoever waits for it.
    fn frame(&self, name: &str, frame: Value) {
        match frame["type"].as_str() {
            Some("hello") => self.update(name, |st| {
                st.hello = frame;
                st.error = None;
                st.refused = None;
            }),
            Some("sessions") => self.update(name, |st| {
                st.sessions = frame["snapshot"]["sessions"]
                    .as_array()
                    .cloned()
                    .unwrap_or_default()
            }),
            Some("pending") => self.update(name, |st| st.hold(frame)),
            Some("settled") => self.update(name, |st| st.settle(&frame)),
            Some("acp") => (self.event)(Event::Acp(
                json!({ "station": name, "messages": frame["messages"] }),
            )),
            Some("response") => {
                let waiter = frame["id"].as_str().and_then(|id| {
                    self.stations
                        .lock()
                        .unwrap()
                        .get_mut(name)
                        .and_then(|st| st.waiting.remove(id))
                });
                if let Some(tx) = waiter {
                    let _ = tx.send(frame);
                }
            }
            _ => {}
        }
    }

    fn update(&self, name: &str, change: impl FnOnce(&mut Station)) {
        if let Some(st) = self.stations.lock().unwrap().get_mut(name) {
            change(st);
        }
        (self.event)(Event::Stations(self.snapshot()));
    }

    /// A station that stopped is forgotten; one whose door refused the app stays, with the reason, and is knocked on
    /// again after a pause that grows with each refusal, or at once when its socket is replaced.
    fn closed(&self, name: &str, path: &Path, refused: Option<String>) {
        {
            let mut all = self.stations.lock().unwrap();
            match refused {
                None => {
                    all.remove(name);
                }
                Some(reason) => {
                    if let Some(st) = all.get_mut(name) {
                        let wait = st
                            .refused
                            .as_ref()
                            .map_or(FIRST_RETRY, |r| next_retry(r.wait));
                        st.writer = None;
                        st.waiting.clear();
                        st.pending.clear();
                        st.error = Some(reason);
                        st.connecting = false;
                        st.refused = Some(Refused {
                            socket: identity(path),
                            wait,
                            again: Instant::now() + wait,
                        });
                    }
                }
            }
        }
        (self.event)(Event::Stations(self.snapshot()));
    }

    /// Every station by its door's name: `{ hello, sessions, pending, error }`.
    pub fn snapshot(&self) -> Value {
        let all = self.stations.lock().unwrap();
        let mut out = Map::new();
        for (name, st) in all.iter() {
            out.insert(
                name.clone(),
                json!({
                    "hello": st.hello,
                    "sessions": st.sessions,
                    "pending": st.pending,
                    "error": st.error
                }),
            );
        }
        Value::Object(out)
    }

    /// Sends one request to a station's door and waits for its response frame.
    pub fn request(&self, station: &str, action: &str, args: Value) -> Result<Value, String> {
        let id = uuid::Uuid::new_v4().to_string();
        let (tx, rx) = channel();
        {
            let mut all = self.stations.lock().unwrap();
            let st = all.get_mut(station).ok_or("no such station")?;
            let mut line =
                json!({ "type": "request", "id": id, "action": action, "args": args }).to_string();
            line.push('\n');
            st.waiting.insert(id.clone(), tx); // before writing: the response may come back at once
            let written = match st.writer.as_mut() {
                Some(w) => w.write_all(line.as_bytes()).map_err(|e| e.to_string()),
                None => Err("the door is not open".to_string()),
            };
            if let Err(e) = written {
                st.waiting.remove(&id);
                return Err(e);
            }
        }
        rx.recv_timeout(ANSWER_WITHIN)
            .map_err(|_| "no answer from the door".to_string())
    }
}

#[cfg(test)]
mod tests;
