import os
import secrets
import hmac
import math
from datetime import datetime, timezone
from urllib.parse import urlparse

import requests
from flask import Flask, jsonify, render_template, request, session, redirect, url_for, abort


app = Flask(__name__)
app.secret_key = os.getenv("SHOP_SECRET_KEY") or secrets.token_hex(32)
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax")
def csrf_token():
    if "csrf" not in session:
        session["csrf"] = secrets.token_hex(24)
    return session["csrf"]

def check_csrf():
    if not hmac.compare_digest(session.get("csrf", "missing"), request.form.get("csrf", "")):
        abort(400)

@app.route("/admin", methods=["GET", "POST"])
def admin():
    password = os.getenv("SHOP_ADMIN_PASSWORD", "")
    if not password:
        return render_template("admin.html", configured=False), 503
    error = None
    if request.method == "POST":
        check_csrf()
        if hmac.compare_digest(request.form.get("password", "").encode(), password.encode()):
            session.clear()
            session["admin"] = True
            return redirect(url_for("admin"))
        error = "Incorrect password."
    if not session.get("admin"):
        return render_template("admin.html", configured=True, error=error, csrf=csrf_token())
    return render_template("admin.html", configured=True, logged_in=True, csrf=csrf_token())

@app.post("/admin/logout")
def admin_logout():
    check_csrf()
    session.clear()
    return redirect(url_for("admin"))

SERPAPI_URL = "https://serpapi.com/search.json"
SERPAPI_KEY = os.getenv("SERPAPI_KEY", "").strip()
GOOGLE_LOCATION = os.getenv("SHOP_LOCATION", "India")
GOOGLE_COUNTRY = os.getenv("SHOP_GL", "in")
GOOGLE_LANGUAGE = os.getenv("SHOP_HL", "en")

def clean_price(value):
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None

def merchant_label(source):
    if not source:
        return "Unknown seller"
    return str(source).strip()

def search_live_shopping(query, limit=150, minimum=0, maximum=float("inf")):
    """Fetch live shopping results for ANY search term via Google Shopping through SerpApi.

    This is intentionally provider-based: the app does not hardcode products.
    A SERPAPI_KEY is required for live results.
    """
    if not SERPAPI_KEY:
        return {
            "ok": False,
            "provider": "SerpApi / Google Shopping",
            "error": "SERPAPI_KEY is not configured. Add your SerpApi key before searching live prices.",
            "results": [],
        }

    params = {
        "engine": "google_shopping",
        "q": query,
        "api_key": SERPAPI_KEY,
        "location": GOOGLE_LOCATION,
        "gl": GOOGLE_COUNTRY,
        "hl": GOOGLE_LANGUAGE,
        "device": "desktop",
        "no_cache": "true",
    }

    results = []
    seen = set()
    warning = None
    offset = 0
    for _ in range(5):
        try:
            response = requests.get(SERPAPI_URL, params={**params, "start": offset}, timeout=12)
            response.raise_for_status()
            payload = response.json()
            if payload.get("error"):
                raise ValueError("Provider rejected request")
        except (requests.RequestException, ValueError):
            if not results:
                return {"ok": False, "error": "Live provider request failed. Check API key, quota and connection.", "results": []}
            warning = "Some provider pages could not be retrieved. Showing available offers."
            break
        batch = payload.get("shopping_results", [])
        if not batch:
            break
        before = len(seen)
        for item in batch:
            price = clean_price(item.get("extracted_price"))
            if price is None or not minimum <= price <= maximum:
                continue
    
            link = item.get("link") or item.get("product_link")
            identity = (item.get("product_id"), item.get("title"), item.get("source"), price, link)
            if identity in seen:
                continue
            seen.add(identity)
            results.append({
                "id": item.get("product_id"),
                "title": item.get("title", "Unnamed product"),
                "merchant": merchant_label(item.get("source")),
                "price": price,
                "price_display": item.get("price") or f"₹{price:,.0f}",
                "old_price": clean_price(item.get("extracted_old_price")),
                "delivery": item.get("delivery"),
                "rating": item.get("rating"),
                "reviews": item.get("reviews"),
                "thumbnail": item.get("thumbnail"),
                "link": link,
                "product_link": item.get("product_link"),
                "multiple_sources": item.get("multiple_sources", []),
            })
    
        if len(results) >= limit or not payload.get("serpapi_pagination", {}).get("next"):
            break
        from urllib.parse import parse_qs
        next_url = payload["serpapi_pagination"]["next"]
        try:
            next_offset = int(parse_qs(urlparse(next_url).query)["start"][0])
        except (KeyError, ValueError, TypeError):
            break
        if next_offset <= offset:
            break
        offset = next_offset
    results = results[:limit]
    results.sort(key=lambda x: x["price"])
    return {
        "ok": True,
        "provider": "SerpApi / Google Shopping",
        "query": query,
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "result_count": len(results),
        "warning": warning,
        "results": results,
    }

@app.get("/")
def index():
    return render_template("index.html", live_enabled=bool(SERPAPI_KEY))

@app.get("/api/health")
def health():
    return jsonify({
        "ok": True,
        "live_provider_configured": bool(SERPAPI_KEY),
        "provider": "SerpApi / Google Shopping",
    })

@app.get("/api/search")
def api_search():
    query = request.args.get("q", "").strip()
    if len(query) < 2:
        return jsonify({
            "ok": False,
            "error": "Enter at least 2 characters to search for a product.",
            "results": [],
        }), 400

    if len(query) > 200:
        return jsonify(ok=False, error="Search term is too long.", results=[]), 400
    try:
        minimum = float(request.args.get("min", "0") or "0")
        maximum = float(request.args.get("max", "inf") or "inf")
        if not math.isfinite(minimum) or minimum < 0 or math.isnan(maximum) or maximum < minimum:
            raise ValueError
    except ValueError:
        return jsonify(ok=False, error="Enter a valid budget range.", results=[]), 400
    mode = request.args.get("mode", "text")
    if mode not in ("text", "voice", "image", "camera"):
        mode = "text"
    data = search_live_shopping(query, minimum=minimum, maximum=maximum)
    if data.get("ok"):
        data["results"] = [item for item in data["results"] if minimum <= item["price"] <= maximum]
        data["result_count"] = len(data["results"])
    return jsonify(data)

@app.get("/api/products")
def api_products_compat():
    # Backward-compatible endpoint for the old frontend/API shape.
    query = request.args.get("search", "").strip()
    if not query:
        query = request.args.get("q", "").strip()

    if not query:
        return jsonify({
            "ok": True,
            "products": [],
            "message": "This version uses dynamic live search. Pass ?search=<product>.",
        })

    data = search_live_shopping(query)
    return jsonify({
        "ok": data.get("ok", False),
        "products": data.get("results", []),
        "error": data.get("error"),
        "checked_at": data.get("checked_at"),
    })

@app.post("/api/refresh")
def api_refresh():
    query = request.json.get("q", "").strip() if request.is_json else ""
    if len(query) < 2:
        return jsonify({"ok": False, "error": "Provide the product search query."}), 400
    return jsonify(search_live_shopping(query))

if __name__ == "__main__":
    app.run(debug=False, host="127.0.0.1", port=5000)
