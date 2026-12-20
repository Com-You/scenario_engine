"""HTTP境界ガードの実機テスト（低レベルクライアントで生ヘッダを送る）。"""

import http.client
import json
import threading
from email.message import Message
from http.server import ThreadingHTTPServer

import pytest

from scenario_engine import server as server_mod


@pytest.fixture(scope="module")
def live_server():
    """一時ポートでサーバを起動する。"""
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), server_mod.Handler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    yield port
    httpd.shutdown()
    httpd.server_close()


def _raw(port: int, method: str, path: str, headers: dict, body: bytes = b"{}"):
    """生のリクエストを送って (status, body_text) を返す。"""
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    conn.request(method, path, body=body, headers=headers)
    resp = conn.getresponse()
    result = (resp.status, resp.read().decode("utf-8"))
    conn.close()
    return result


def test_postはorigin必須でnullを拒否する(live_server) -> None:
    """Origin: null のPOSTとOrigin無しのPOSTは403。"""
    port = live_server
    status, _ = _raw(
        port,
        "POST",
        "/api/step",
        {"Origin": "null", "Content-Type": "application/json"},
    )
    assert status == 403
    status, _ = _raw(port, "POST", "/api/step", {"Content-Type": "application/json"})
    assert status == 403


def test_postは不正なcontent_typeと不正なnを拒否する(live_server) -> None:
    """Content-Type不正は415、nの型不正は400、正規POSTは200で進む。"""
    port = live_server
    origin = f"http://127.0.0.1:{port}"
    status, _ = _raw(
        port,
        "POST",
        "/api/step",
        {"Origin": origin, "Content-Type": "text/plain"},
        body=b"{}",
    )
    assert status == 415
    status, _ = _raw(
        port,
        "POST",
        "/api/step",
        {"Origin": origin, "Content-Type": "application/json"},
        body=json.dumps({"n": "x"}).encode("utf-8"),
    )
    assert status == 400
    status, body = _raw(
        port,
        "POST",
        "/api/step",
        {"Origin": origin, "Content-Type": "application/json"},
        body=json.dumps({"n": 1}).encode("utf-8"),
    )
    assert status == 200
    assert json.loads(body)["state"]["tick"] >= 1


def test_getは不正なhostを拒否する(live_server) -> None:
    """Host偽装のGETは403。"""
    port = live_server
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    conn.putrequest("GET", "/api/state", skip_host=True)
    conn.putheader("Host", "evil.example")
    conn.endheaders()
    resp = conn.getresponse()
    resp.read()
    conn.close()
    assert resp.status == 403


def test_content_length不正は400(live_server) -> None:
    """Content-Length が数値でないPOSTは400で落ち着く。"""
    port = live_server
    origin = f"http://127.0.0.1:{port}"
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    conn.putrequest("POST", "/api/step")
    conn.putheader("Origin", origin)
    conn.putheader("Content-Type", "application/json")
    conn.putheader("Content-Length", "abc")
    conn.endheaders()
    resp = conn.getresponse()
    resp.read()
    conn.close()
    assert resp.status == 400


_LARGE_BODY = b"x" * (64 * 1024)
_MIB = 1024 * 1024


def test_大きなbodyでも不正originは403を受信できる(live_server) -> None:
    """64 KiB のボディを送っても 403 応答を正常に受信できる（接続断フレークの回帰）。"""
    status, _ = _raw(
        live_server,
        "POST",
        "/api/step",
        {"Origin": "null", "Content-Type": "application/json"},
        body=_LARGE_BODY,
    )
    assert status == 403


def test_大きなbodyでも不正content_typeは415を受信できる(live_server) -> None:
    """64 KiB のボディを送っても 415 応答を正常に受信できる（接続断フレークの回帰）。"""
    port = live_server
    status, _ = _raw(
        port,
        "POST",
        "/api/step",
        {"Origin": f"http://127.0.0.1:{port}", "Content-Type": "text/plain"},
        body=_LARGE_BODY,
    )
    assert status == 415


class _StubReader:
    def __init__(self, payload: bytes = b"", error: Exception | None = None) -> None:
        self.payload = payload
        self.error = error
        self.requests: list[int] = []

    def read(self, size: int) -> bytes:
        self.requests.append(size)
        if self.error is not None:
            raise self.error
        return self.payload[:size]


class _StubHandler:
    def __init__(self, headers: Message, reader: _StubReader) -> None:
        self.headers = headers
        self.rfile = reader
        self.close_connection = False


def _message(headers: dict[str, str]) -> Message:
    message = Message()
    for key, value in headers.items():
        message[key] = value
    return message


def _discard_body_from(message: Message, reader: _StubReader) -> _StubHandler:
    handler = _StubHandler(message, reader)
    server_mod.Handler._discard_body(handler)  # type: ignore[arg-type]
    return handler


def _discard_body(headers: dict[str, str], reader: _StubReader) -> _StubHandler:
    return _discard_body_from(_message(headers), reader)


@pytest.mark.parametrize("length", [10, _MIB])
def test_discard_bodyは上限内のlengthを読み切る(length: int) -> None:
    """上限内の正の Content-Length は length 分だけ read し、接続は閉じない。"""
    reader = _StubReader(b"x" * length)
    handler = _discard_body({"Content-Length": str(length)}, reader)
    assert sum(reader.requests) == length
    assert handler.close_connection is False


def test_discard_bodyはlength0でreadしない() -> None:
    """Content-Length: 0 のときは read を呼ばず、接続も閉じない。"""
    reader = _StubReader()
    handler = _discard_body({"Content-Length": "0"}, reader)
    assert reader.requests == []
    assert handler.close_connection is False


def test_discard_bodyは重複Content_Lengthで読まずに閉じる() -> None:
    """Content-Length が2つある要求は length を信用せず read せず close_connection=True。"""
    message = Message()
    message["Content-Length"] = "10"
    message["Content-Length"] = "10"
    reader = _StubReader(b"x" * 10)
    handler = _discard_body_from(message, reader)
    assert reader.requests == []
    assert handler.close_connection is True


@pytest.mark.parametrize("raw_length", ["-1", str(_MIB + 1), "abc", ""])
def test_discard_bodyは不正なlengthで読まずに閉じる(raw_length: str) -> None:
    """負値・上限超・非数値の Content-Length は read せず close_connection=True。"""
    reader = _StubReader(b"x" * 10)
    handler = _discard_body({"Content-Length": raw_length}, reader)
    assert reader.requests == []
    assert handler.close_connection is True


@pytest.mark.parametrize(
    "headers",
    [
        {"Content-Length": "10", "Transfer-Encoding": "chunked"},
        {"Transfer-Encoding": "chunked"},
    ],
)
def test_discard_bodyはTransfer_Encodingで読まずに閉じる(headers: dict[str, str]) -> None:
    """Transfer-Encoding がある要求は length を信用せず read せず close_connection=True。"""
    reader = _StubReader(b"x" * 10)
    handler = _discard_body(headers, reader)
    assert reader.requests == []
    assert handler.close_connection is True


def test_discard_bodyはread例外で閉じる() -> None:
    """rfile.read が例外を投げても close_connection=True にして応答を続けられる。"""
    reader = _StubReader(error=OSError("boom"))
    handler = _discard_body({"Content-Length": "10"}, reader)
    assert handler.close_connection is True
