# Tests for public/iopaint/channel_helper.py (no network, no real keys).
# Run: python server/channel_helper_test.py   (needs: pip install bcrypt)
import importlib.util
import json
import os
import sys
import tempfile
import unittest

sys.dont_write_bytecode = True  # keep public/iopaint free of __pycache__
HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("channel_helper", os.path.join(HERE, "..", "public", "iopaint", "channel_helper.py"))
ch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ch)

FAKE = {"client_id": "aaaabbbbcccc", "client_secret": "$2a$10$abcdefghijklmnopqrstuv"}


class Fake:
    def __init__(self, responses):
        self.responses, self.calls = list(responses), []

    def __call__(self, method, url, body=None, headers=None, timeout=60):
        self.calls.append((method, url, body, headers or {}))
        return self.responses.pop(0)


class ChannelHelperTest(unittest.TestCase):
    def setUp(self):
        ch.state.update(token=None, expires=0.0)

    def test_signature_matches_naver_docs_example(self):
        # Example values and expected result are copied from Naver's official API docs.
        self.assertEqual(ch.signature(FAKE["client_id"], FAKE["client_secret"], 1643961623299),
                         "JDJhJDEwJGFiY2RlZmdoaWprbG1ub3BxcnN0dXVCVldZSk42T0VPdEx1OFY0cDQxa2IuTnpVaUEzbmsy")

    def test_token_request_follows_standard_spec_and_is_cached(self):
        f = Fake([(200, json.dumps({"access_token": "T1", "expires_in": 10800}).encode())])
        clock = [1643961623.299]
        t = ch.get_token(FAKE, request=f, now=lambda: clock[0])
        self.assertEqual(t, "T1")
        method, url, body, headers = f.calls[0]
        self.assertEqual((method, url), ("POST", "https://api.commerce.naver.com/external/v1/oauth2/token"))
        self.assertEqual(headers["Content-Type"], "application/x-www-form-urlencoded")
        form = dict(p.split("=", 1) for p in body.decode().split("&"))
        self.assertEqual(form["grant_type"], "client_credentials")
        self.assertEqual(form["type"], "SELF")
        self.assertEqual(form["timestamp"], "1643961623299")
        self.assertNotIn("abcdefghijklmnopqrstuv", body.decode(), "secret itself is never sent")
        clock[0] += 3600
        self.assertEqual(ch.get_token(FAKE, request=f, now=lambda: clock[0]), "T1")
        self.assertEqual(len(f.calls), 1, "token reused while valid")

    def test_ip_refusal_becomes_korean_instruction(self):
        f = Fake([(403, json.dumps({"code": "GW.IP_NOT_ALLOWED", "message": "호출이 허용되지 않은 IP입니다."}).encode())])
        with self.assertRaises(ch.HelperError) as e:
            ch.get_token(FAKE, request=f, now=lambda: 1.0)
        self.assertEqual(e.exception.code, "IP_NOT_ALLOWED")
        self.assertIn("허용되지 않은 IP", e.exception.detail, "Naver's own words are kept")

    def test_words_containing_ip_are_not_ip_errors(self):
        e = ch.naver_error(400, json.dumps({"code": "BAD_REQUEST", "message": "SHIPPING fee invalid"}).encode())
        self.assertEqual(e.code, "NAVER_ERROR")
        self.assertEqual(ch.naver_error(403, b"{}").code, "AUTH_FAILED")
        self.assertEqual(ch.naver_error(429, b"{}").code, "RATE_LIMIT")

    def test_missing_keys_explains_what_to_do(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertIsNone(ch.load_keys(os.path.join(d, "none.json")))
            p = os.path.join(d, "k.json")
            ch.save_keys(" id ", " $2a$secret ", p)
            self.assertEqual(ch.load_keys(p), {"client_id": "id", "client_secret": "$2a$secret"})

    def test_draft_is_always_hidden_even_if_payload_says_on(self):
        payload = {"originProduct": {"statusType": "SALE", "name": "x"},
                   "smartstoreChannelProduct": {"channelProductDisplayStatusType": "ON", "naverShoppingRegistration": True},
                   "windowChannelProduct": {"channelNo": 1}}
        f = Fake([(200, json.dumps({"originProductNo": 11, "smartstoreChannelProductNo": 22}).encode())])
        r = ch.create_draft(payload, request=f, token_fn=lambda: "T")
        sent = json.loads(f.calls[0][2])
        self.assertEqual(f.calls[0][1], "https://api.commerce.naver.com/external/v2/products")
        self.assertEqual(sent["smartstoreChannelProduct"]["channelProductDisplayStatusType"], "SUSPENSION")
        self.assertFalse(sent["smartstoreChannelProduct"]["naverShoppingRegistration"])
        self.assertNotIn("windowChannelProduct", sent)
        self.assertEqual(payload["smartstoreChannelProduct"]["channelProductDisplayStatusType"], "ON", "input not mutated")
        self.assertEqual(r, {"ok": True, "originProductNo": 11, "smartstoreChannelProductNo": 22, "display": "SUSPENSION"})

    def test_draft_error_shows_invalid_fields(self):
        f = Fake([(400, json.dumps({"message": "유효성 검사 실패", "invalidInputs": [{"name": "originProduct.leafCategoryId", "message": "필수"}]}).encode())])
        with self.assertRaises(ch.HelperError) as e:
            ch.create_draft({"originProduct": {}}, request=f, token_fn=lambda: "T")
        self.assertEqual(e.exception.code, "NAVER_ERROR")
        self.assertIn("leafCategoryId", e.exception.detail)

    def test_image_upload_builds_multipart_and_limits_count(self):
        f = Fake([(200, json.dumps({"images": [{"url": "https://shop-phinf.pstatic.net/a.jpg"}]}).encode())])
        urls = ch.upload_images(["data:image/jpeg;base64,/9j/AA=="], request=f, token_fn=lambda: "T")
        self.assertEqual(urls, ["https://shop-phinf.pstatic.net/a.jpg"])
        self.assertIn(b'name="imageFiles"', f.calls[0][2])
        with self.assertRaises(ch.HelperError):
            ch.upload_images(["data:image/png;base64,AA=="] * 11, request=f, token_fn=lambda: "T")
        with self.assertRaises(ch.HelperError):
            ch.upload_images(["https://evil.example/x.jpg"], request=f, token_fn=lambda: "T")

    def test_coupang_signature_follows_official_format(self):
        import hashlib, hmac, time as t
        keys = {"vendor_id": "A00012345", "access_key": "ak-1234567890abcdefghij", "secret_key": "sk-1234567890abcdefghij"}
        fixed = t.strptime("2018-08-09 01:02:03", "%Y-%m-%d %H:%M:%S")
        auth = ch.coupang_auth("GET", "/v2/x", "a=1&b=2", keys, now=lambda: fixed)
        want = hmac.new(b"sk-1234567890abcdefghij", b"180809T010203Z" + b"GET" + b"/v2/x" + b"a=1&b=2", hashlib.sha256).hexdigest()
        self.assertEqual(auth, f"CEA algorithm=HmacSHA256, access-key=ak-1234567890abcdefghij, signed-date=180809T010203Z, signature={want}")
        self.assertNotIn("sk-1234567890abcdefghij", auth, "secret never sent")

    def test_coupang_places_are_read_only_gets_with_vendor_in_path(self):
        keys = {"vendor_id": "A00012345", "access_key": "ak" * 12, "secret_key": "sk" * 12}
        f = Fake([(200, json.dumps({"content": [{"outboundShippingPlaceCode": 111, "shippingPlaceName": "매장", "usable": True}]}).encode()),
                  (200, json.dumps({"code": 200, "data": {"content": [{"returnCenterCode": "R1", "shippingPlaceName": "반품지", "deliverName": "CJ대한통운"}]}}).encode())])
        r = ch.coupang_places(request=f, keys=keys)
        self.assertEqual(r, {"outbound": [{"code": 111, "name": "매장", "usable": True}], "returns": [{"code": "R1", "name": "반품지", "courier": "CJ대한통운", "zip": "", "address": "", "addressDetail": "", "phone": ""}]})
        self.assertTrue(all(c[0] == "GET" for c in f.calls))
        self.assertTrue(f.calls[0][1].startswith("https://api-gateway.coupang.com/v2/providers/marketplace_openapi/apis/api/v2/vendor/shipping-place/outbound?"))
        self.assertIn("/vendors/A00012345/returnShippingCenters?", f.calls[1][1])
        self.assertTrue(f.calls[0][3]["Authorization"].startswith("CEA algorithm=HmacSHA256, access-key="))

    def test_coupang_errors_and_missing_keys(self):
        keys = {"vendor_id": "A00012345", "access_key": "ak" * 12, "secret_key": "sk" * 12}
        f = Fake([(403, json.dumps({"code": "ERROR", "message": "Your IP address is not allowed"}).encode())])
        with self.assertRaises(ch.HelperError) as e:
            ch.coupang_places(request=f, keys=keys)
        self.assertEqual(e.exception.code, "IP_NOT_ALLOWED")
        with tempfile.TemporaryDirectory() as d:
            self.assertIsNone(ch.load_coupang(os.path.join(d, "none.json")))

    def test_coupang_draft_is_always_temporary_and_fills_return_address(self):
        keys = {"vendor_id": "A00012345", "access_key": "ak" * 12, "secret_key": "sk" * 12}
        places = [(200, json.dumps({"content": []}).encode()),
                  (200, json.dumps({"code": 200, "data": {"content": [{"returnCenterCode": "R1", "shippingPlaceName": "반품지", "returnZipCode": "12345", "returnAddress": "서울", "returnAddressDetail": "1층", "companyContactNumber": "02-000-0000"}]}}).encode())]
        ok = (200, json.dumps({"code": "200", "message": "", "data": {"code": "SUCCESS", "message": "", "data": 427011919}}).encode())
        f = Fake(places + [ok])
        r = ch.create_coupang_draft({"requested": True, "vendorId": "WRONG", "returnCenterCode": "R1", "items": [{"itemName": "x"}]}, request=f, keys=keys)
        sent = json.loads(f.calls[-1][2])
        self.assertEqual((f.calls[-1][0], f.calls[-1][1]), ("POST", "https://api-gateway.coupang.com/v2/providers/seller_api/apis/api/v1/marketplace/seller-products"))
        self.assertIs(sent["requested"], False)
        self.assertEqual(sent["vendorId"], "A00012345")
        self.assertEqual((sent["returnZipCode"], sent["returnAddress"], sent["returnAddressDetail"], sent["companyContactNumber"], sent["returnChargeName"]), ("12345", "서울", "1층", "02-000-0000", "반품지"))
        self.assertEqual(r["sellerProductId"], 427011919)
        self.assertIs(r["requested"], False)

    def test_coupang_draft_flat_success_with_warning_and_error(self):
        keys = {"vendor_id": "A00012345", "access_key": "ak" * 12, "secret_key": "sk" * 12}
        full = {"returnCenterCode": "R1", "returnZipCode": "1", "returnAddress": "a", "items": [{"itemName": "x"}]}
        f = Fake([(200, json.dumps({"code": "SUCCESS", "message": "[]", "data": 16009258995, "details": "필수 구매 옵션을 입력해주세요"}).encode())])
        r = ch.create_coupang_draft(full, request=f, keys=keys)
        self.assertEqual(r["sellerProductId"], 16009258995)
        self.assertIn("필수 구매 옵션", r["warnings"])
        self.assertEqual(len(f.calls), 1, "address given: no extra lookup")
        f = Fake([(200, json.dumps({"code": "ERROR", "message": "유효하지 않은 구매 옵션", "data": None}).encode())])
        with self.assertRaises(ch.HelperError) as e:
            ch.create_coupang_draft(full, request=f, keys=keys)
        self.assertEqual(e.exception.code, "COUPANG_ERROR")
        with self.assertRaises(ch.HelperError):
            ch.create_coupang_draft({"items": []}, request=f, keys=keys)

    def test_helper_file_is_ascii_for_the_windows_installer(self):
        with open(ch.__file__, encoding="utf-8") as f:
            self.assertTrue(all(ord(c) < 128 for c in f.read()))

    def test_origin_area_codes_are_listed(self):
        f = Fake([(200, json.dumps({"originAreaCodeNames": [{"code": "00", "name": "국산"}, "bad"]}).encode())])
        self.assertEqual(ch.origin_areas(request=f, token_fn=lambda: "T"), [{"code": "00", "name": "국산"}])
        self.assertEqual(f.calls[0][0], "GET")
        self.assertEqual(f.calls[0][3]["Authorization"], "Bearer T")

    def test_only_fashion_studio_origins_allowed(self):
        self.assertIn("https://fashion-studio-flax.vercel.app", ch.ALLOWED_ORIGINS)
        self.assertNotIn("*", ch.ALLOWED_ORIGINS)
        self.assertEqual(ch.HOST, "127.0.0.1")


if __name__ == "__main__":
    unittest.main()
