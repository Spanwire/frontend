use super::*;
use std::collections::HashMap;
use std::sync::Mutex;

/// What the fake hub saw and how it behaves.
#[derive(Default)]
struct Seen {
    registered: Vec<Value>,
    authorize: Vec<HashMap<String, String>>,
    token: Vec<HashMap<String, String>>,
    api: Vec<(String, String, Option<String>)>,
    /// Each live stream asked for: its path and `Last-Event-ID`.
    live: Vec<(String, Option<String>)>,
    /// The access token `/api/v1` accepts.
    valid: String,
    /// Whether a refresh is answered with a new token.
    refreshes: bool,
    /// Each upgrade to the ACP socket: the subprotocols it offered.
    sockets: Vec<String>,
    /// What the page sent on the socket.
    socket_got: Vec<String>,
    /// The close codes the app sent on the socket.
    socket_closes: Vec<Option<u16>>,
    /// The status the socket's upgrade is refused with though the token is valid (403 read-only, 503 unavailable).
    socket_refuses: Option<u16>,
    /// The `Authorization` of each read of `/version.json`.
    version: Vec<Option<String>>,
}

/// A hub with the endpoints the app uses, as Better Auth answers them in the contract tests' hub.
fn fake_hub() -> (String, Arc<Mutex<Seen>>) {
    let server = tiny_http::Server::http("127.0.0.1:0").unwrap();
    let base = format!("http://{}", server.server_addr().to_ip().unwrap());
    let seen = Arc::new(Mutex::new(Seen {
        valid: "access-1".into(),
        refreshes: true,
        ..Default::default()
    }));
    let s = seen.clone();
    std::thread::spawn(move || {
        for mut req in server.incoming_requests() {
            let url = Url::parse(&format!("http://hub{}", req.url())).unwrap();
            let query: HashMap<String, String> = url.query_pairs().into_owned().collect();
            let mut body = String::new();
            // An upgrade's body is the socket that follows: it isn't read here.
            if url.path() != ACP_PATH {
                req.as_reader().read_to_string(&mut body).unwrap();
            }
            let form: HashMap<String, String> = url::form_urlencoded::parse(body.as_bytes())
                .into_owned()
                .collect();
            let json =
                |v: Value| tiny_http::Response::from_string(v.to_string()).with_status_code(200);
            let mut seen = s.lock().unwrap();
            let res = match url.path() {
                "/api/auth/oauth2/register" => {
                    seen.registered.push(serde_json::from_str(&body).unwrap());
                    json(json!({ "client_id": format!("client-{}", seen.registered.len()) }))
                }
                "/api/auth/oauth2/authorize" => {
                    seen.authorize.push(query.clone());
                    let to = format!(
                        "{}?code=code-1&state={}",
                        query["redirect_uri"], query["state"]
                    );
                    tiny_http::Response::from_string("")
                        .with_status_code(302)
                        .with_header(tiny_http::Header::from_bytes("Location", to).unwrap())
                }
                "/api/auth/oauth2/token" => {
                    seen.token.push(form.clone());
                    if form["grant_type"] == "refresh_token" && !seen.refreshes {
                        json(json!({ "error": "invalid_grant" })).with_status_code(400)
                    } else {
                        let n = seen.token.len();
                        seen.valid = format!("access-{n}");
                        json(
                            json!({ "access_token": seen.valid, "refresh_token": format!("refresh-{n}") }),
                        )
                    }
                }
                "/version.json" => {
                    seen.version.push(header(&req, "Authorization"));
                    json(json!({ "commit": "abc", "committedAt": "2026-12-30T00:00:00Z" }))
                }
                ACP_PATH => {
                    upgrade_acp(req, seen, &s);
                    continue;
                }
                path if path.starts_with("/api/live/") => {
                    seen.live
                        .push((path.to_string(), header(&req, "Last-Event-ID")));
                    let signed_in =
                        header(&req, "Authorization") == Some(format!("Bearer {}", seen.valid));
                    let res = live(path, signed_in);
                    drop(seen);
                    let _ = req.respond(res);
                    continue;
                }
                path => {
                    let auth = header(&req, "Authorization").unwrap_or_default();
                    seen.api.push((
                        req.method().to_string(),
                        path.to_string(),
                        (!body.is_empty()).then_some(body),
                    ));
                    if auth == format!("Bearer {}", seen.valid) {
                        json(json!({ "path": path }))
                    } else {
                        json(json!({ "error": "unauthorized" })).with_status_code(401)
                    }
                }
            };
            drop(seen);
            let _ = req.respond(res);
        }
    });
    (base, seen)
}

/// The value of a request's header.
fn header(req: &tiny_http::Request, name: &'static str) -> Option<String> {
    req.headers()
        .iter()
        .find(|h| h.field.equiv(name))
        .map(|h| h.value.to_string())
}

/// The hub's answer on a live stream's path: a stream, or what a hub that has none for it answers.
fn live(path: &str, signed_in: bool) -> tiny_http::ResponseBox {
    let sse = tiny_http::Header::from_bytes("Content-Type", "text/event-stream").unwrap();
    let answer = |status: u16, body: String| {
        tiny_http::Response::from_string(body)
            .with_status_code(status)
            .boxed()
    };
    if !signed_in {
        return answer(401, json!({ "error": "sign in first" }).to_string());
    }
    match path {
        "/api/live/missing" => answer(404, json!({ "error": "no such session" }).to_string()),
        "/api/live/away" => answer(502, "Bad Gateway".into()),
        "/api/live/page" => answer(200, "<html>".into()),
        "/api/live/forever" => {
            tiny_http::Response::new(200.into(), vec![sse], Pings, None, None).boxed()
        }
        _ => tiny_http::Response::from_string(SESSION_STREAM)
            .with_header(sse)
            .boxed(),
    }
}

/// The hub's answer to an upgrade to the ACP socket, as `backend/hub/acp.ts` gives it: a bare 401 without the valid
/// token, the status `socket_refuses` names, or the socket with the `acp` subprotocol.
fn upgrade_acp(
    req: tiny_http::Request,
    mut seen: std::sync::MutexGuard<'_, Seen>,
    shared: &Arc<Mutex<Seen>>,
) {
    seen.sockets
        .push(header(&req, "Sec-WebSocket-Protocol").unwrap_or_default());
    let valid = header(&req, "Authorization") == Some(format!("Bearer {}", seen.valid));
    let refused = if valid {
        seen.socket_refuses
    } else {
        Some(401)
    };
    drop(seen);
    if let Some(status) = refused {
        let _ = req.respond(tiny_http::Response::empty(status));
        return;
    }
    let key = header(&req, "Sec-WebSocket-Key").unwrap();
    let accept = tungstenite::handshake::derive_accept_key(key.as_bytes());
    let res = tiny_http::Response::empty(101)
        .with_header(tiny_http::Header::from_bytes("Sec-WebSocket-Accept", accept).unwrap())
        .with_header(tiny_http::Header::from_bytes("Sec-WebSocket-Protocol", "acp").unwrap());
    let stream = req.upgrade("websocket", res);
    let shared = shared.clone();
    std::thread::spawn(move || acp(stream, shared));
}

/// The hub's end of the ACP socket: answers each message with "echo <message>", and closes the socket itself
/// (1001, "bye") when the page says "bye".
fn acp(stream: Box<dyn tiny_http::ReadWrite + Send>, seen: Arc<Mutex<Seen>>) {
    let mut ws = WebSocket::from_raw_socket(stream, tungstenite::protocol::Role::Server, None);
    loop {
        match ws.read() {
            Ok(Message::Text(t)) if t.as_str() == "bye" => {
                let _ = ws.close(Some(CloseFrame {
                    code: CloseCode::Away,
                    reason: "bye".into(),
                }));
            }
            Ok(Message::Text(t)) => {
                seen.lock().unwrap().socket_got.push(t.to_string());
                let _ = ws.send(Message::text(format!("echo {t}")));
            }
            Ok(Message::Close(frame)) => seen
                .lock()
                .unwrap()
                .socket_closes
                .push(frame.map(|f| u16::from(f.code))),
            Ok(_) => {}
            Err(_) => return,
        }
    }
}

/// Opens the ACP socket on a thread of its own, as the app does: what the page sends goes into the returned
/// sender; what the socket gives, then how it ended, come out of the receiver.
fn open_socket(
    hub: &Hub,
    path: &str,
) -> (
    std::sync::mpsc::Sender<Outgoing>,
    std::sync::mpsc::Receiver<Result<Socket, SocketEnd>>,
) {
    let (send, outgoing) = std::sync::mpsc::channel();
    let (tell, got) = std::sync::mpsc::channel();
    let hub = hub.clone();
    let path = path.to_string();
    std::thread::spawn(move || {
        let end = hub.socket(&path, &outgoing, |s| tell.send(Ok(s)).unwrap());
        let _ = tell.send(Err(end));
    });
    (send, got)
}

fn next<T>(got: &std::sync::mpsc::Receiver<T>) -> T {
    got.recv_timeout(Duration::from_secs(10)).unwrap()
}

#[test]
fn the_acp_socket_relays_messages_both_ways_and_the_page_closes_it() {
    let (base, seen) = fake_hub();
    let (hub, _, _) = hub(&base);
    hub.sign_in().unwrap();
    let (send, got) = open_socket(&hub, ACP_PATH);
    // Sent before the hub took the upgrade: it goes out once the socket is open.
    send.send(Outgoing::Text("hello".into())).unwrap();
    assert_eq!(next(&got), Ok(Socket::Open));
    assert_eq!(next(&got), Ok(Socket::Message("echo hello".into())));
    send.send(Outgoing::Text(r#"{"jsonrpc":"2.0"}"#.into()))
        .unwrap();
    assert_eq!(
        next(&got),
        Ok(Socket::Message(r#"echo {"jsonrpc":"2.0"}"#.into()))
    );
    send.send(Outgoing::Close).unwrap();
    assert_eq!(next(&got), Err(SocketEnd::Stopped));
    let seen = seen.lock().unwrap();
    assert_eq!(seen.sockets, vec!["acp"]);
    assert_eq!(seen.socket_got, vec!["hello", r#"{"jsonrpc":"2.0"}"#]);
    assert_eq!(seen.socket_closes, vec![Some(1000)]);
}

#[test]
fn the_hub_closing_the_socket_ends_it_with_its_code_and_reason() {
    let (base, _) = fake_hub();
    let (hub, _, _) = hub(&base);
    hub.sign_in().unwrap();
    let (send, got) = open_socket(&hub, ACP_PATH);
    assert_eq!(next(&got), Ok(Socket::Open));
    send.send(Outgoing::Text("bye".into())).unwrap();
    assert_eq!(
        next(&got),
        Err(SocketEnd::Closed {
            code: Some(1001),
            reason: "bye".into()
        })
    );
}

#[test]
fn a_socket_the_page_lets_go_of_is_closed() {
    let (base, seen) = fake_hub();
    let (hub, _, _) = hub(&base);
    hub.sign_in().unwrap();
    let (send, got) = open_socket(&hub, ACP_PATH);
    assert_eq!(next(&got), Ok(Socket::Open));
    drop(send);
    assert_eq!(next(&got), Err(SocketEnd::Stopped));
    assert_eq!(seen.lock().unwrap().socket_closes, vec![Some(1000)]);
}

#[test]
fn the_socket_refreshes_an_expired_token_and_a_refused_one_signs_out() {
    let (base, seen) = fake_hub();
    let (hub, _, changes) = hub(&base);
    hub.sign_in().unwrap();
    seen.lock().unwrap().valid = "rotated-away".into();
    let (_send, got) = open_socket(&hub, ACP_PATH);
    assert_eq!(next(&got), Ok(Socket::Open));
    assert_eq!(seen.lock().unwrap().sockets.len(), 2);
    {
        let mut s = seen.lock().unwrap();
        s.valid = "revoked".into();
        s.refreshes = false;
    }
    let (_send, got) = open_socket(&hub, ACP_PATH);
    assert_eq!(
        next(&got),
        Err(SocketEnd::Refused {
            status: Some(401),
            error: "not signed in".into()
        })
    );
    assert!(!hub.signed_in());
    assert_eq!(*changes.lock().unwrap(), vec![true, false]);
    // Tried once more after the refresh, not again and again; signed out, the hub isn't asked at all.
    assert_eq!(seen.lock().unwrap().sockets.len(), 3);
    let (_send, got) = open_socket(&hub, ACP_PATH);
    assert!(matches!(
        next(&got),
        Err(SocketEnd::Refused {
            status: Some(401),
            ..
        })
    ));
    assert_eq!(seen.lock().unwrap().sockets.len(), 3);
}

#[test]
fn a_read_only_token_is_refused_and_an_unavailable_hub_tried_again() {
    let (base, seen) = fake_hub();
    let (hub, _, changes) = hub(&base);
    hub.sign_in().unwrap();
    seen.lock().unwrap().socket_refuses = Some(403);
    let (_send, got) = open_socket(&hub, ACP_PATH);
    assert!(matches!(
        next(&got),
        Err(SocketEnd::Refused {
            status: Some(403),
            ..
        })
    ));
    for away in [502, 503, 504, 530] {
        seen.lock().unwrap().socket_refuses = Some(away);
        let (_send, got) = open_socket(&hub, ACP_PATH);
        assert!(matches!(next(&got), Err(SocketEnd::Lost(_))), "{away}");
    }
    assert!(hub.signed_in());
    assert_eq!(*changes.lock().unwrap(), vec![true]);
}

#[test]
fn only_the_acp_socket_is_opened() {
    let (base, seen) = fake_hub();
    let (hub, _, _) = hub(&base);
    hub.sign_in().unwrap();
    for path in [
        "/api/live/acp/ticket",
        "/api/live/session",
        "/api/v1/me",
        "/api/live/acp?x=1",
        "/api/live/acp#x",
        "/api/live/acp/",
        "/api/live/x/../acp",
        "/api/live/%61cp",
        "/api/live/acp/%2e%2e/acp",
        "//evil.example/api/live/acp",
        "https://evil.example/api/live/acp",
        "api/live/acp",
    ] {
        let (_send, got) = open_socket(&hub, path);
        assert!(
            matches!(next(&got), Err(SocketEnd::Refused { status: None, .. })),
            "{path}"
        );
    }
    assert!(seen.lock().unwrap().sockets.is_empty());
}

#[test]
fn an_unreachable_hub_loses_the_socket() {
    let port = TcpListener::bind(("127.0.0.1", 0))
        .unwrap()
        .local_addr()
        .unwrap()
        .port();
    let (hub, vault, _) = hub(&format!("http://127.0.0.1:{port}"));
    vault
        .set(&hub.key("tokens"), r#"{"access":"a","refresh":null}"#)
        .unwrap();
    let (_send, got) = open_socket(&hub, ACP_PATH);
    assert!(
        matches!(next(&got), Err(SocketEnd::Lost(ref e)) if e.starts_with("the hub can't be reached")),
    );
}

#[test]
fn the_socket_goes_to_the_hubs_address_as_ws() {
    assert_eq!(
        ws_url("https://hub.example/api/live/acp").unwrap().as_str(),
        "wss://hub.example/api/live/acp"
    );
    assert_eq!(
        ws_url("http://127.0.0.1:4000/api/live/acp")
            .unwrap()
            .as_str(),
        "ws://127.0.0.1:4000/api/live/acp"
    );
    assert!(ws_url("file:///api/live/acp").is_none());
}

/// `/api/live/session` as `live.md` describes it: comments, a named event, a numbered one in two data lines, a
/// line break without a carriage return and one with.
const SESSION_STREAM: &str = ": connected\n\nevent: session\ndata: {\"state\":\"idle\"}\n\nevent: acp\nid: 7\ndata: {\"a\":1,\r\ndata: \"b\":2}\r\n\r\n: ping\n\ndata:plain\n\n";

/// A stream that never ends: pings every 20 ms.
struct Pings;

impl std::io::Read for Pings {
    fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
        std::thread::sleep(Duration::from_millis(20));
        // As many pings as fit, so that the server's buffer sends them at once.
        let ping = b": ping\n\n";
        let n = buf.len() / ping.len() * ping.len();
        for chunk in buf[..n].chunks_mut(ping.len()) {
            chunk.copy_from_slice(ping);
        }
        Ok(n)
    }
}

/// Follows a stream until it ends, with what it gave.
fn follow(hub: &Hub, path: &str, last: Option<&str>) -> (Vec<Live>, StreamEnd) {
    let mut got = vec![];
    let end = hub.stream(path, last, &AtomicBool::new(false), |l| got.push(l));
    (got, end)
}

fn event(event: &str, data: &str, id: &str) -> Live {
    Live::Event(Event {
        event: event.into(),
        data: data.into(),
        last_event_id: id.into(),
    })
}

#[test]
fn a_live_stream_comes_as_an_event_source_would_dispatch_it() {
    let (base, seen) = fake_hub();
    let (hub, _, _) = hub(&base);
    hub.sign_in().unwrap();
    let (got, end) = follow(&hub, "/api/live/session?station=s&session=x", Some("6"));
    assert_eq!(
        got,
        vec![
            Live::Open,
            event("session", r#"{"state":"idle"}"#, "6"),
            event("acp", "{\"a\":1,\n\"b\":2}", "7"),
            event("message", "plain", "7"),
        ]
    );
    assert_eq!(end, StreamEnd::Lost("the hub ended the stream".into()));
    assert_eq!(
        seen.lock().unwrap().live,
        vec![("/api/live/session".into(), Some("6".into()))]
    );
}

#[test]
fn only_the_live_streams_are_followed() {
    let (base, seen) = fake_hub();
    let (hub, _, _) = hub(&base);
    hub.sign_in().unwrap();
    for path in [
        "/api/v1/me",
        "/api/live/../auth/x",
        "/api/live/%2e%2e/v1/x",
        "https://evil.example/api/live/sessions",
    ] {
        let (got, end) = follow(&hub, path, None);
        assert!(got.is_empty(), "{path}");
        assert!(
            matches!(end, StreamEnd::Refused { status: None, .. }),
            "{path}"
        );
    }
    assert!(seen.lock().unwrap().live.is_empty());
}

#[test]
fn an_answer_that_is_no_stream_ends_it_for_good() {
    let (base, _) = fake_hub();
    let (hub, _, _) = hub(&base);
    hub.sign_in().unwrap();
    assert_eq!(
        follow(&hub, "/api/live/missing", None).1,
        StreamEnd::Refused {
            status: Some(404),
            error: "no such session".into()
        }
    );
    assert!(matches!(
        follow(&hub, "/api/live/page", None).1,
        StreamEnd::Refused {
            status: Some(200),
            ..
        }
    ));
}

#[test]
fn a_hub_away_behind_its_proxy_is_tried_again() {
    let (base, _) = fake_hub();
    let (hub, _, _) = hub(&base);
    hub.sign_in().unwrap();
    let (got, end) = follow(&hub, "/api/live/away", None);
    assert!(got.is_empty());
    assert!(matches!(end, StreamEnd::Lost(ref e) if e.contains("502")));
    assert!(hub.signed_in());
}

#[test]
fn a_stream_refreshes_an_expired_token_and_a_revoked_one_signs_out() {
    let (base, seen) = fake_hub();
    let (hub, _, changes) = hub(&base);
    hub.sign_in().unwrap();
    seen.lock().unwrap().valid = "rotated-away".into();
    let (got, _) = follow(&hub, "/api/live/sessions", None);
    assert_eq!(got[0], Live::Open);
    {
        let mut s = seen.lock().unwrap();
        s.valid = "revoked".into();
        s.refreshes = false;
    }
    assert_eq!(
        follow(&hub, "/api/live/sessions", None).1,
        StreamEnd::Refused {
            status: Some(401),
            error: "not signed in".into()
        }
    );
    assert!(!hub.signed_in());
    assert_eq!(*changes.lock().unwrap(), vec![true, false]);
}

#[test]
fn a_stream_stops_when_asked() {
    let (base, _) = fake_hub();
    let (hub, _, _) = hub(&base);
    hub.sign_in().unwrap();
    let stop = Arc::new(AtomicBool::new(false));
    let s = stop.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(100));
        s.store(true, Ordering::Relaxed);
    });
    let started = Instant::now();
    let end = hub.stream("/api/live/forever", None, &stop, |_| {});
    assert_eq!(end, StreamEnd::Stopped);
    assert!(started.elapsed() < Duration::from_secs(5));
}

/// A browser that follows the hub's redirect back to the app, as the person's would after consent.
fn browser(url: &str) -> Result<(), String> {
    let url = url.to_string();
    std::thread::spawn(move || {
        let _ = reqwest::blocking::get(url);
    });
    Ok(())
}

fn hub(base: &str) -> (Hub, Arc<Memory>, Arc<Mutex<Vec<bool>>>) {
    let vault = Arc::new(Memory::default());
    let changes = Arc::new(Mutex::new(vec![]));
    let c = changes.clone();
    let hub = Hub::new(base, vault.clone(), Return::loopback(browser), move |s| {
        c.lock().unwrap().push(s)
    })
    .unwrap();
    (hub, vault, changes)
}

/// The iPhone's address of its own, as the app registers it.
const SHEET: &str = "app.spanwire.ios:/callback";

/// A sign-in sheet that follows the hub's redirect and hands back where it went, as ASWebAuthenticationSession
/// does once the address has the scheme it waits for; `answer` may change that address on the way.
fn sheet(
    base: &str,
    asked: Arc<Mutex<Vec<String>>>,
    answer: impl Fn(String) -> Result<String, String> + Send + Sync + 'static,
) -> (Hub, Arc<Mutex<Vec<bool>>>) {
    let changes = Arc::new(Mutex::new(vec![]));
    let c = changes.clone();
    let follow = move |url: &str, scheme: &str| {
        asked.lock().unwrap().push(scheme.to_string());
        let res = reqwest::blocking::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .unwrap()
            .get(url)
            .send()
            .map_err(|e| e.to_string())?;
        let to = res.headers()["location"].to_str().unwrap().to_string();
        assert!(to.starts_with(&format!("{scheme}:")), "{to}");
        answer(to)
    };
    let hub = Hub::new(
        base,
        Arc::new(Memory::default()),
        Return::sheet(SHEET, follow),
        move |s| c.lock().unwrap().push(s),
    )
    .unwrap();
    (hub, changes)
}

#[test]
fn on_the_iphone_the_sheet_comes_back_to_the_apps_own_address() {
    let (base, seen) = fake_hub();
    let asked = Arc::new(Mutex::new(vec![]));
    let (hub, changes) = sheet(&base, asked.clone(), Ok);
    hub.sign_in().unwrap();
    assert!(hub.signed_in());
    assert_eq!(*changes.lock().unwrap(), vec![true]);
    assert_eq!(*asked.lock().unwrap(), vec!["app.spanwire.ios"]);

    let seen = seen.lock().unwrap();
    let reg = &seen.registered[0];
    assert_eq!(reg["application_type"], "native");
    assert_eq!(reg["redirect_uris"], json!([SHEET]));
    let auth = &seen.authorize[0];
    assert_eq!(auth["redirect_uri"], SHEET);
    assert_eq!(auth["code_challenge_method"], "S256");
    let token = &seen.token[0];
    assert_eq!(token["redirect_uri"], SHEET);
    assert_eq!(token["code"], "code-1");
    let challenge = B64.encode(Sha256::digest(token["code_verifier"].as_bytes()));
    assert_eq!(auth["code_challenge"], challenge);
}

#[test]
fn the_sheet_keeps_its_registered_client() {
    let (base, seen) = fake_hub();
    let (hub, _) = sheet(&base, Default::default(), Ok);
    hub.sign_in().unwrap();
    hub.sign_out();
    hub.sign_in().unwrap();
    assert_eq!(seen.lock().unwrap().registered.len(), 1);
}

#[test]
fn a_client_registered_for_another_address_is_registered_again() {
    let (base, seen) = fake_hub();
    let (hub, _) = sheet(&base, Default::default(), Ok);
    hub.save(
        "client",
        &Client {
            id: "old".into(),
            port: 4242,
            redirect: None,
        },
    )
    .unwrap();
    hub.sign_in().unwrap();
    let seen = seen.lock().unwrap();
    assert_eq!(seen.registered.len(), 1);
    assert_eq!(seen.authorize[0]["client_id"], "client-1");
}

/// What a forged answer makes of the real state.
type Forge = fn(&str) -> String;

#[test]
fn a_sheet_answer_with_another_state_or_address_is_refused() {
    let cases: [(Forge, &str); 3] = [
        (
            |_| "app.spanwire.ios:/callback?code=code-1&state=forged".into(),
            "wrong state",
        ),
        (
            |s| format!("app.spanwire.ios:/elsewhere?code=code-1&state={s}"),
            "another address",
        ),
        (
            |s| format!("other.app:/callback?code=code-1&state={s}"),
            "another address",
        ),
    ];
    for (forge, why) in cases {
        let (base, seen) = fake_hub();
        let (hub, changes) = sheet(&base, Default::default(), move |to| {
            let url = Url::parse(&to).unwrap();
            let state = url.query_pairs().find(|(k, _)| k == "state").unwrap().1;
            Ok(forge(&state))
        });
        let err = hub.sign_in().unwrap_err();
        assert!(err.contains(why), "{why}: {err}");
        assert!(!hub.signed_in());
        assert!(changes.lock().unwrap().is_empty());
        assert!(seen.lock().unwrap().token.is_empty(), "{why}");
    }
}

#[test]
fn a_sheet_the_person_closes_signs_nobody_in() {
    let (base, seen) = fake_hub();
    let (hub, changes) = sheet(&base, Default::default(), |_| Err("cancelled".into()));
    assert_eq!(hub.sign_in().unwrap_err(), "cancelled");
    assert!(!hub.signed_in());
    assert!(changes.lock().unwrap().is_empty());
    assert!(seen.lock().unwrap().token.is_empty());
}

#[test]
fn signing_in_registers_a_native_client_and_runs_pkce_for_the_api() {
    let (base, seen) = fake_hub();
    let (hub, _, changes) = hub(&base);
    hub.sign_in().unwrap();
    assert!(hub.signed_in());
    assert_eq!(*changes.lock().unwrap(), vec![true]);

    let seen = seen.lock().unwrap();
    let reg = &seen.registered[0];
    assert_eq!(reg["application_type"], "native");
    assert_eq!(reg["token_endpoint_auth_method"], "none");
    assert_eq!(reg["resources"], json!([format!("{base}/api/v1")]));
    let redirect = reg["redirect_uris"][0].as_str().unwrap();
    assert!(redirect.starts_with("http://127.0.0.1:") && redirect.ends_with("/callback"));

    let auth = &seen.authorize[0];
    assert_eq!(auth["client_id"], "client-1");
    assert_eq!(auth["redirect_uri"], redirect);
    assert_eq!(auth["scope"], "openid offline_access");
    assert_eq!(auth["code_challenge_method"], "S256");
    assert_eq!(auth["resource"], format!("{base}/api/v1"));

    let token = &seen.token[0];
    assert_eq!(token["grant_type"], "authorization_code");
    assert_eq!(token["code"], "code-1");
    assert_eq!(token["resource"], format!("{base}/api/v1"));
    let challenge = B64.encode(Sha256::digest(token["code_verifier"].as_bytes()));
    assert_eq!(
        auth["code_challenge"], challenge,
        "the verifier matches the challenge"
    );
}

#[test]
fn a_second_sign_in_keeps_the_registered_client() {
    let (base, seen) = fake_hub();
    let (hub, _, _) = hub(&base);
    hub.sign_in().unwrap();
    hub.sign_out();
    assert!(!hub.signed_in());
    hub.sign_in().unwrap();
    assert_eq!(seen.lock().unwrap().registered.len(), 1);
}

#[test]
fn the_page_calls_the_api_with_the_apps_token() {
    let (base, seen) = fake_hub();
    let (hub, _, _) = hub(&base);
    hub.sign_in().unwrap();
    let res = hub
        .request(
            "post",
            "/api/v1/stations",
            Some(json!({ "name": "devbox" })),
        )
        .unwrap();
    assert_eq!(
        res,
        json!({ "status": 200, "body": { "path": "/api/v1/stations" } })
    );
    let api = &seen.lock().unwrap().api;
    assert_eq!(api[0].0, "POST");
    assert_eq!(api[0].2.as_deref(), Some(r#"{"name":"devbox"}"#));
}

#[test]
fn the_deployed_version_is_read_without_the_token() {
    let (base, seen) = fake_hub();
    let (hub, _, _) = hub(&base);
    let version = json!({ "status": 200, "body": { "commit": "abc", "committedAt": "2026-12-30T00:00:00Z" } });
    assert_eq!(hub.request("get", "/version.json", None).unwrap(), version);
    hub.sign_in().unwrap();
    assert_eq!(hub.request("GET", "/version.json", None).unwrap(), version);
    for (method, path) in [
        ("POST", "/version.json"),
        ("GET", "/version.json?x=1"),
        ("GET", "/version.json#x"),
        ("GET", "/version.json/x"),
        ("GET", "/x/../version.json"),
        ("GET", "https://evil.example/version.json"),
    ] {
        assert!(hub.request(method, path, None).is_err(), "{method} {path}");
    }
    assert_eq!(seen.lock().unwrap().version, vec![None, None]);
}

#[test]
fn only_the_api_is_reachable() {
    let (base, seen) = fake_hub();
    let (hub, _, _) = hub(&base);
    hub.sign_in().unwrap();
    for path in [
        "/api/auth/oauth2/token",
        "/mcp",
        "/api/v1/../auth/x",
        "/api/v1/%2e%2e/auth/x",
        "/api/v1@evil.example/x",
        "https://evil.example/api/v1/x",
        "api/v1/x",
    ] {
        assert!(hub.request("GET", path, None).is_err(), "{path}");
    }
    assert!(seen.lock().unwrap().api.is_empty());
}

#[test]
fn an_expired_token_is_refreshed_once() {
    let (base, seen) = fake_hub();
    let (hub, _, _) = hub(&base);
    hub.sign_in().unwrap();
    seen.lock().unwrap().valid = "rotated-away".into();
    let res = hub.request("GET", "/api/v1/me", None).unwrap();
    assert_eq!(res["status"], 200);
    let seen = seen.lock().unwrap();
    let refresh = &seen.token[1];
    assert_eq!(refresh["grant_type"], "refresh_token");
    assert_eq!(refresh["refresh_token"], "refresh-1");
    assert_eq!(refresh["resource"], format!("{base}/api/v1"));
}

#[test]
fn a_revoked_token_signs_the_person_out() {
    let (base, seen) = fake_hub();
    let (hub, _, changes) = hub(&base);
    hub.sign_in().unwrap();
    {
        let mut s = seen.lock().unwrap();
        s.valid = "revoked".into();
        s.refreshes = false;
    }
    let signed_out = json!({ "status": 401, "body": { "error": "not signed in" } });
    assert_eq!(hub.request("GET", "/api/v1/me", None).unwrap(), signed_out);
    assert!(!hub.signed_in());
    assert_eq!(*changes.lock().unwrap(), vec![true, false]);
    // Signed out, the page's next call is answered the same, without asking the hub.
    let asked = seen.lock().unwrap().api.len();
    assert_eq!(hub.request("GET", "/api/v1/me", None).unwrap(), signed_out);
    assert_eq!(seen.lock().unwrap().api.len(), asked);
}

#[test]
fn an_unreachable_hub_is_an_error() {
    let port = TcpListener::bind(("127.0.0.1", 0))
        .unwrap()
        .local_addr()
        .unwrap()
        .port();
    let (hub, vault, _) = hub(&format!("http://127.0.0.1:{port}"));
    vault
        .set(&hub.key("tokens"), r#"{"access":"a","refresh":null}"#)
        .unwrap();
    let err = hub.request("GET", "/api/v1/me", None).unwrap_err();
    assert!(err.starts_with("the hub can't be reached"), "{err}");
}

#[test]
fn a_callback_with_the_wrong_state_is_refused() {
    let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
    let port = listener.local_addr().unwrap().port();
    std::thread::spawn(move || {
        let _ = reqwest::blocking::get(format!("http://127.0.0.1:{port}/favicon.ico"));
        let _ = reqwest::blocking::get(format!(
            "http://127.0.0.1:{port}/callback?code=c&state=forged"
        ));
    });
    let err = callback(
        &listener,
        "expected",
        Instant::now() + Duration::from_secs(5),
    )
    .unwrap_err();
    assert!(err.contains("wrong state"), "{err}");
}

/// The chain a missing Secret Service comes as: keyring wraps dbus-secret-service, which wraps the dbus error.
#[cfg(target_os = "linux")]
#[test]
fn a_keychain_without_a_secret_service_says_so_plainly() {
    let missing = |name: &str| {
        keyring::Error::PlatformFailure(Box::new(dbus_secret_service::Error::Dbus(
            dbus::Error::new_custom(name, "no Secret Service here"),
        )))
    };
    assert_eq!(
        plain(missing("org.freedesktop.DBus.Error.ServiceUnknown")),
        "no Secret Service is running, so the app can't keep its tokens"
    );
    assert_eq!(
        plain(missing("org.freedesktop.DBus.Error.NotSupported")),
        "no Secret Service is running, so the app can't keep its tokens"
    );
    assert_eq!(
        plain(missing("org.freedesktop.DBus.Error.FileNotFound")),
        "the session bus the app was pointed at isn't there"
    );
    assert_eq!(
        plain(missing("org.freedesktop.DBus.Error.BadAddress")),
        "the session bus the app was pointed at isn't there"
    );
    // A dbus error the app doesn't name keeps its own words.
    assert_eq!(
        plain(missing("org.freedesktop.DBus.Error.AccessDenied")),
        "Platform secure storage failure: DBus error: no Secret Service here"
    );
}
