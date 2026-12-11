# Channel helper for Fashion Studio (runs on your own PC, free).
# Sends product drafts to Naver Smart Store from YOUR PC, so Naver sees the PC's
# registered IP address. Started by start-iopaint.bat. Listens on 127.0.0.1:8082 only.
#
#   GET  /health        -> {"ok": true, "naver": {"configured": bool}}
#   POST /naver/check   -> gets a Naver token only (tests keys + IP; changes nothing)
#   POST /naver/origin-areas -> {"areas": [{"code", "name"}]} (origin codes to pick from)
#   POST /naver/images  {"images": ["data:image/jpeg;base64,...", ...]} -> {"urls": [...]}
#   POST /naver/draft   {"payload": {...}} -> registers the product HIDDEN
#                       (display status SUSPENSION, not on Naver Shopping)
#   POST /coupang/check -> lists shipping/return places (read only; tests keys + IP)
#   POST /coupang/draft {"payload": {...}} -> creates the product as TEMPORARY SAVE
#                       (requested=false: no sale approval request; the owner requests in WING)
#
# Keys: run  python channel_helper.py setup-naver  (the "Naver Keys" shortcut does this)
#       and  python channel_helper.py setup-coupang  (the "Coupang Keys" shortcut).
# They are saved in channel_keys.json next to this file, on this PC only.
# The secret is never printed, logged or sent anywhere except Naver's token request
# (and only as a bcrypt signature, never the secret itself).
import base64
import json
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST, PORT = "127.0.0.1", int(os.environ.get("CHANNEL_HELPER_PORT", "8082"))
NAVER_API = "https://api.commerce.naver.com/external"
COUPANG_API = "https://api-gateway.coupang.com"
# For tests only: a fake Naver server on this PC. Nothing else is accepted.
if re.match(r"^http://127\.0\.0\.1:\d+$", os.environ.get("CHANNEL_HELPER_TEST_NAVER", "")):
    NAVER_API = os.environ["CHANNEL_HELPER_TEST_NAVER"]
if re.match(r"^http://127\.0\.0\.1:\d+$", os.environ.get("CHANNEL_HELPER_TEST_COUPANG", "")):
    COUPANG_API = os.environ["CHANNEL_HELPER_TEST_COUPANG"]
KEYS_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "channel_keys.json")
# Only the Fashion Studio pages may use this helper (other websites are refused).
ALLOWED_ORIGINS = {
    "https://fashion-studio-flax.vercel.app",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
}
MAX_BODY = 60 * 1024 * 1024
MAX_IMAGES = 10
state = {"token": None, "expires": 0.0}
lock = threading.Lock()


class HelperError(Exception):
    """code: short English code; Fashion Studio shows the Korean explanation for it.
    detail: extra text (for example Naver's own message), shown as is."""
    def __init__(self, status, code, detail=""):
        super().__init__(f"{code}: {detail}" if detail else code)
        self.status, self.code, self.detail = status, code, detail


# ---- keys -------------------------------------------------------------------
def load_keys(path=KEYS_FILE):
    try:
        with open(path, encoding="utf-8") as f:
            k = json.load(f).get("naver") or {}
        if k.get("client_id") and k.get("client_secret"):
            return {"client_id": k["client_id"].strip(), "client_secret": k["client_secret"].strip()}
    except (OSError, ValueError):
        pass
    return None


def save_section(name, values, path=KEYS_FILE):
    data = {}
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError):
        data = {}
    data[name] = {k: v.strip() for k, v in values.items()}
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f)


def save_keys(client_id, client_secret, path=KEYS_FILE):
    save_section("naver", {"client_id": client_id, "client_secret": client_secret}, path)


def load_coupang(path=KEYS_FILE):
    try:
        with open(path, encoding="utf-8") as f:
            k = json.load(f).get("coupang") or {}
        if k.get("vendor_id") and k.get("access_key") and k.get("secret_key"):
            return {"vendor_id": k["vendor_id"].strip(), "access_key": k["access_key"].strip(), "secret_key": k["secret_key"].strip()}
    except (OSError, ValueError):
        pass
    return None


def setup_coupang():
    import getpass
    print("Coupang OPEN API keys (WING > seller info > OPEN API key).")
    print("They are saved on this PC only. Nothing is shown while you type the keys.")
    vendor = input("Vendor code (starts with A): ").strip()
    access = getpass.getpass("Access Key (hidden, right-click to paste, then Enter): ").strip()
    secret = getpass.getpass("Secret Key (hidden, right-click to paste, then Enter): ").strip()
    if not re.match(r"^[A-Z]\d{8}$", vendor) or len(access) < 20 or len(secret) < 20:
        print("[ERROR] Vendor code looks like A01234567 and the keys are long. Nothing was saved. Run this again.")
        return 1
    save_section("coupang", {"vendor_id": vendor, "access_key": access, "secret_key": secret})
    print("Saved. Restart \"IOPaint Start\" and press the Coupang check button in Fashion Studio.")
    return 0


def setup_naver():
    import getpass
    print("Naver Commerce API keys (from apicenter.commerce.naver.com > app detail).")
    print("They are saved on this PC only. Nothing is shown while you type the secret.")
    cid = input("Application ID: ").strip()
    secret = getpass.getpass("Application Secret (hidden, right-click to paste, then Enter): ").strip()
    if not cid or not secret.startswith("$2"):
        print("[ERROR] The secret should start with $2 . Nothing was saved. Run this again.")
        return 1
    save_keys(cid, secret)
    print("Saved. Restart \"IOPaint Start\" and press the Naver check button in Fashion Studio.")
    return 0


# ---- Naver token ------------------------------------------------------------
B64 = "./ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"


def canonical_salt(secret):
    """bcrypt salts are 22 chars = 16 bytes; the last char carries 2 spare bits.
    Java's jBCrypt (used in Naver's docs) ignores those bits, Python's bcrypt refuses
    them. Re-encode the 16 bytes so both give the same result."""
    m = re.match(r"^(\$2[abxy]?\$\d\d\$)([./A-Za-z0-9]{22})(.*)$", secret, re.S)
    if not m:
        return secret
    bits = "".join(format(B64.index(c), "06b") for c in m.group(2))[:128] + "0000"
    salt = "".join(B64[int(bits[i:i + 6], 2)] for i in range(0, 132, 6))
    return m.group(1) + salt + m.group(3)


def signature(client_id, client_secret, timestamp, hashpw=None):
    """Naver docs: base64(bcrypt.hashpw(f"{client_id}_{timestamp}", client_secret))."""
    if hashpw is None:
        import bcrypt
        hashpw = bcrypt.hashpw
    hashed = hashpw(f"{client_id}_{timestamp}".encode("utf-8"), canonical_salt(client_secret).encode("utf-8"))
    return base64.standard_b64encode(hashed).decode("utf-8")


def http(method, url, body=None, headers=None, timeout=60):
    req = urllib.request.Request(url, data=body, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


IP_WORD = re.compile(r"(?<![A-Za-z])IP(?![A-Za-z])")


def naver_error(status, raw):
    """Turn a Naver error response into a HelperError with a short code."""
    try:
        j = json.loads(raw or b"{}")
    except ValueError:
        j = {}
    code = str(j.get("code") or j.get("error") or "")
    msg = str(j.get("message") or j.get("error_description") or "")
    invalid = j.get("invalidInputs") or []
    fields = "; ".join(f"{i.get('name')}: {i.get('message')}" for i in invalid[:5] if isinstance(i, dict))
    detail = " ".join(x for x in [f"[{status}]", code, msg, f"({fields})" if fields else ""] if x)
    if IP_WORD.search(code.replace("_", " ")) or IP_WORD.search(msg):
        return HelperError(502, "IP_NOT_ALLOWED", detail)
    if status == 429:
        return HelperError(502, "RATE_LIMIT", detail)
    if status in (401, 403):
        return HelperError(502, "AUTH_FAILED", detail)
    return HelperError(502, "NAVER_ERROR", detail)


def get_token(keys=None, request=http, now=time.time, hashpw=None):
    keys = keys or load_keys()
    if not keys:
        raise HelperError(400, "NO_KEYS", "Run the 'Naver Keys' shortcut on the desktop first.")
    with lock:
        if state["token"] and state["expires"] - now() > 60:
            return state["token"]
        ts = int(now() * 1000)
        form = urllib.parse.urlencode({
            "client_id": keys["client_id"],
            "timestamp": ts,
            "client_secret_sign": signature(keys["client_id"], keys["client_secret"], ts, hashpw),
            "grant_type": "client_credentials",
            "type": "SELF",
        }).encode()
        status, raw = request("POST", NAVER_API + "/v1/oauth2/token", form,
                              {"Content-Type": "application/x-www-form-urlencoded"})
        if status != 200:
            raise naver_error(status, raw)
        j = json.loads(raw)
        state["token"] = j["access_token"]
        state["expires"] = now() + float(j.get("expires_in", 10800))
        return state["token"]


# ---- Naver calls ------------------------------------------------------------
def decode_image(data_url):
    if not isinstance(data_url, str) or not data_url.startswith("data:image/") or "," not in data_url:
        raise HelperError(400, "BAD_REQUEST", "image must be a data:image/... URL")
    head, b64 = data_url.split(",", 1)
    ext = "png" if "png" in head else "jpg"
    return base64.b64decode(b64), ext


def upload_images(images, request=http, token_fn=get_token):
    # NOTE: this endpoint is not in the public Naver spec file we could read
    # (it only covers products). Name taken from Naver docs links; confirm on first real use.
    if not isinstance(images, list) or not images or len(images) > MAX_IMAGES:
        raise HelperError(400, "BAD_REQUEST", f"images: 1~{MAX_IMAGES} pictures")
    boundary = "----fs" + uuid.uuid4().hex
    parts = []
    for i, d in enumerate(images):
        data, ext = decode_image(d)
        parts.append((f"--{boundary}\r\nContent-Disposition: form-data; name=\"imageFiles\"; "
                      f"filename=\"image{i}.{ext}\"\r\nContent-Type: image/{'png' if ext == 'png' else 'jpeg'}\r\n\r\n").encode() + data + b"\r\n")
    body = b"".join(parts) + f"--{boundary}--\r\n".encode()
    status, raw = request("POST", NAVER_API + "/v1/product-images/upload", body,
                          {"Authorization": "Bearer " + token_fn(), "Content-Type": f"multipart/form-data; boundary={boundary}"})
    if status != 200:
        raise naver_error(status, raw)
    return [im.get("url") for im in json.loads(raw).get("images", [])]


def origin_areas(request=http, token_fn=get_token):
    # NOTE: the response shape (originAreaCodeNames: [{code, name}]) is in the public spec,
    # the path is not. Confirm on first real use.
    status, raw = request("GET", NAVER_API + "/v1/product-origin-areas", None,
                          {"Authorization": "Bearer " + token_fn()})
    if status != 200:
        raise naver_error(status, raw)
    j = json.loads(raw)
    return [{"code": a.get("code"), "name": a.get("name")} for a in j.get("originAreaCodeNames", []) if isinstance(a, dict)]


def hidden_payload(payload):
    """Force 'hidden draft': on Naver, registration only allows SALE, so we hide it
    from the store (display SUSPENSION) and keep it off Naver Shopping."""
    if not isinstance(payload, dict) or not isinstance(payload.get("originProduct"), dict):
        raise HelperError(400, "BAD_REQUEST", "payload.originProduct is missing")
    p = json.loads(json.dumps(payload))
    p["originProduct"]["statusType"] = "SALE"
    ch = p.get("smartstoreChannelProduct") if isinstance(p.get("smartstoreChannelProduct"), dict) else {}
    ch["channelProductDisplayStatusType"] = "SUSPENSION"
    ch["naverShoppingRegistration"] = False
    p["smartstoreChannelProduct"] = ch
    p.pop("windowChannelProduct", None)
    return p


def create_draft(payload, request=http, token_fn=get_token):
    body = json.dumps(hidden_payload(payload), ensure_ascii=False).encode("utf-8")
    status, raw = request("POST", NAVER_API + "/v2/products", body,
                          {"Authorization": "Bearer " + token_fn(), "Content-Type": "application/json;charset=UTF-8"})
    if status != 200:
        raise naver_error(status, raw)
    j = json.loads(raw)
    return {"ok": True, "originProductNo": j.get("originProductNo"),
            "smartstoreChannelProductNo": j.get("smartstoreChannelProductNo"), "display": "SUSPENSION"}


# ---- Coupang ----------------------------------------------------------------
def coupang_auth(method, path, query, keys, now=time.gmtime):
    """Coupang docs (HMAC Signature): message = signed-date + method + path + query,
    HMAC-SHA256 hex with the secret key, signed-date = yymmddTHHMMSSZ (GMT)."""
    import hashlib
    import hmac
    signed = time.strftime("%y%m%dT%H%M%SZ", now())
    sig = hmac.new(keys["secret_key"].encode("utf-8"), (signed + method + path + query).encode("utf-8"), hashlib.sha256).hexdigest()
    return f"CEA algorithm=HmacSHA256, access-key={keys['access_key']}, signed-date={signed}, signature={sig}"


def coupang_error(status, raw):
    try:
        j = json.loads(raw or b"{}")
    except ValueError:
        j = {}
    msg = str(j.get("message") or j.get("error") or "")
    detail = " ".join(x for x in [f"[{status}]", str(j.get("code") or ""), msg] if x)
    if IP_WORD.search(msg):
        return HelperError(502, "IP_NOT_ALLOWED", detail)
    if status == 429:
        return HelperError(502, "RATE_LIMIT", detail)
    if status in (401, 403):
        return HelperError(502, "AUTH_FAILED", detail)
    return HelperError(502, "COUPANG_ERROR", detail)


def coupang_call(method, path, params=None, body=None, keys=None, request=http, now=time.gmtime):
    keys = keys or load_coupang()
    if not keys:
        raise HelperError(400, "NO_COUPANG_KEYS", "Run the 'Coupang Keys' shortcut on the desktop first.")
    path = path.replace("{vendorId}", keys["vendor_id"])
    query = urllib.parse.urlencode(params or {})
    headers = {"Authorization": coupang_auth(method, path, query, keys, now),
               "Content-Type": "application/json;charset=UTF-8", "X-Requested-By": keys["vendor_id"]}
    data = json.dumps(body, ensure_ascii=False).encode("utf-8") if body is not None else None
    status, raw = request(method, COUPANG_API + path + ("?" + query if query else ""), data, headers)
    if status != 200:
        raise coupang_error(status, raw)
    return json.loads(raw or b"{}")


def coupang_places(request=http, keys=None):
    """Read only: shipping places (outbound) and return centers of this seller."""
    out = coupang_call("GET", "/v2/providers/marketplace_openapi/apis/api/v2/vendor/shipping-place/outbound",
                       {"pageSize": 50, "pageNum": 1}, keys=keys, request=request)
    ret = coupang_call("GET", "/v2/providers/openapi/apis/api/v5/vendors/{vendorId}/returnShippingCenters",
                       {"pageNum": 1, "pageSize": 50}, keys=keys, request=request)
    data = ret.get("data") if isinstance(ret.get("data"), dict) else ret
    return {
        "outbound": [{"code": p.get("outboundShippingPlaceCode"), "name": p.get("shippingPlaceName"), "usable": p.get("usable")}
                     for p in out.get("content", []) if isinstance(p, dict)],
        "returns": [return_info(p) for p in (data.get("content") or []) if isinstance(p, dict)],
    }


def return_info(p):
    """Return center fields that product creation needs (from the return center list)."""
    addr = next((a for a in (p.get("placeAddresses") or []) if isinstance(a, dict)), {})
    return {"code": p.get("returnCenterCode"), "name": p.get("shippingPlaceName"), "courier": p.get("deliverName"),
            "zip": p.get("returnZipCode") or addr.get("returnZipCode") or "",
            "address": p.get("returnAddress") or addr.get("returnAddress") or "",
            "addressDetail": p.get("returnAddressDetail") or addr.get("returnAddressDetail") or "",
            "phone": p.get("companyContactNumber") or addr.get("companyContactNumber") or ""}


def temporary_payload(payload, keys):
    """Force 'temporary save': requested=false, this seller's vendorId."""
    if not isinstance(payload, dict) or not isinstance(payload.get("items"), list) or not payload["items"]:
        raise HelperError(400, "BAD_REQUEST", "payload.items is missing")
    p = json.loads(json.dumps(payload))
    p["requested"] = False
    p["vendorId"] = keys["vendor_id"]
    return p


def create_coupang_draft(payload, request=http, keys=None):
    keys = keys or load_coupang()
    if not keys:
        raise HelperError(400, "NO_COUPANG_KEYS", "Run the 'Coupang Keys' shortcut on the desktop first.")
    p = temporary_payload(payload, keys)
    if not (p.get("returnAddress") and p.get("returnZipCode")):
        places = coupang_places(request=request, keys=keys)
        r = next((x for x in places["returns"] if str(x["code"]) == str(p.get("returnCenterCode"))), None)
        if not r:
            raise HelperError(400, "BAD_REQUEST", "returnCenterCode not found in this seller's return centers")
        p.update({"returnChargeName": p.get("returnChargeName") or r["name"], "returnZipCode": r["zip"], "returnAddress": r["address"],
                  "returnAddressDetail": r["addressDetail"], "companyContactNumber": p.get("companyContactNumber") or r["phone"]})
    j = coupang_call("POST", "/v2/providers/seller_api/apis/api/v1/marketplace/seller-products", body=p, keys=keys, request=request)
    # Docs show both {"code":"SUCCESS","data":id,...} and {"code":"200","data":{"code":"SUCCESS","data":id}}.
    inner = j.get("data") if isinstance(j.get("data"), dict) else j
    if str(inner.get("code")) != "SUCCESS" or not inner.get("data"):
        raise HelperError(502, "COUPANG_ERROR", " ".join(str(x) for x in [inner.get("code"), inner.get("message"), inner.get("details")] if x)[:900])
    return {"ok": True, "sellerProductId": inner.get("data"), "requested": False, "warnings": str(inner.get("details") or "")[:900]}


# ---- local server -----------------------------------------------------------
class Handler(BaseHTTPRequestHandler):
    def origin_ok(self):
        return self.headers.get("Origin") in ALLOWED_ORIGINS

    def cors(self):
        o = self.headers.get("Origin")
        if o in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", o)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Allow-Private-Network", "true")

    def reply(self, code, body):
        body = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204 if self.origin_ok() else 403)
        self.cors()
        self.end_headers()

    def do_GET(self):
        if self.path.split("?")[0] == "/health":
            return self.reply(200, {"ok": True, "helper": "channel", "naver": {"configured": load_keys() is not None},
                                    "coupang": {"configured": load_coupang() is not None}})
        self.reply(404, {"error": "not found"})

    def do_POST(self):
        if not self.origin_ok():
            return self.reply(403, {"error": "FORBIDDEN_ORIGIN", "detail": "Only Fashion Studio pages may use this helper."})
        n = int(self.headers.get("Content-Length") or 0)
        if n < 0 or n > MAX_BODY:
            return self.reply(413, {"error": "BAD_REQUEST", "detail": "request too large"})
        try:
            body = json.loads(self.rfile.read(n) or b"{}")
        except ValueError:
            return self.reply(400, {"error": "BAD_REQUEST", "detail": "invalid JSON"})
        path = self.path.split("?")[0]
        try:
            if path == "/naver/check":
                get_token()
                return self.reply(200, {"ok": True})
            if path == "/coupang/draft":
                r = create_coupang_draft(body.get("payload"))
                print(f"[Channel] Coupang temporary product created: {r['sellerProductId']}", flush=True)
                return self.reply(200, r)
            if path == "/coupang/check":
                return self.reply(200, {"ok": True, **coupang_places()})
            if path == "/naver/origin-areas":
                return self.reply(200, {"ok": True, "areas": origin_areas()})
            if path == "/naver/images":
                return self.reply(200, {"ok": True, "urls": upload_images(body.get("images"))})
            if path == "/naver/draft":
                r = create_draft(body.get("payload"))
                print(f"[Channel] Naver hidden draft created: {r['originProductNo']}", flush=True)
                return self.reply(200, r)
            return self.reply(404, {"error": "not found"})
        except HelperError as e:
            print("[Channel]", e, flush=True)
            return self.reply(e.status, {"error": e.code, "detail": e.detail})
        except Exception as e:
            print("[Channel] Error:", type(e).__name__, flush=True)
            return self.reply(500, {"error": "HELPER_ERROR", "detail": f"{type(e).__name__}: {e}"})

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "setup-naver":
        sys.exit(setup_naver())
    if len(sys.argv) > 1 and sys.argv[1] == "setup-coupang":
        sys.exit(setup_coupang())
    print(f"[Channel] Helper on http://{HOST}:{PORT}  (Naver keys: {'OK' if load_keys() else 'not set'},"
          f" Coupang keys: {'OK' if load_coupang() else 'not set'})", flush=True)
    try:
        ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
    except OSError as e:
        print(f"[Channel] Could not start on port {PORT}: {e}", flush=True)
