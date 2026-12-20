"""
Retailer product search with pictures.

Every service returns a list of dicts in one shape:
    {source, title, url, image_url, images, price_usd, rating, rating_text}
- image_url: the main (largest available) picture
- images:    extra pictures for the gallery (main picture not repeated)
- rating:    a real star rating out of 5, or None
- rating_text: a human label when the source only has e.g. a feedback percentage

A service whose credentials are missing returns [] and logs why, so the site keeps working
with whichever retailers are configured.
"""

import hashlib
import hmac
import logging
import re
import time

import requests
from django.conf import settings
from django.core.cache import cache

logger = logging.getLogger(__name__)

MAX_IMAGES = 8


# ----------------------------------------------------------------------------- helpers

def _https(url) -> str:
    """Normalise protocol-relative / http image URLs to https; drop anything that isn't a web URL."""
    if not url or not isinstance(url, str):
        return ""
    url = url.strip()
    if url.startswith("//"):
        url = "https:" + url
    elif url.startswith("http://"):
        url = "https://" + url[len("http://"):]
    return url if url.startswith("https://") and len(url) <= 1000 else ""


def _gallery(main: str, extra) -> tuple[str, list]:
    """Returns (main_image, extra_images) with duplicates and blanks removed."""
    seen, out = set(), []
    for u in [main, *(extra or [])]:
        u = _https(u)
        if u and u not in seen:
            seen.add(u)
            out.append(u)
    out = out[: MAX_IMAGES + 1]
    return (out[0] if out else ""), out[1:]


def _price(value):
    if value is None or value == "":
        return None
    try:
        p = float(str(value).replace(",", "").replace("$", "").strip())
    except ValueError:
        return None
    return round(p, 2) if p > 0 else None


def _product(source, title, url, main_image, extra_images, price, rating=None, rating_text=""):
    image_url, images = _gallery(main_image, extra_images)
    return {
        "source": source,
        "title": (title or "Untitled").strip()[:490],
        "url": url or "",
        "image_url": image_url,
        "images": images,
        "price_usd": price,
        "rating": rating,
        "rating_text": (rating_text or "")[:120],
    }


# ----------------------------------------------------------------------------- eBay

class EbayService:
    """eBay Browse API (OAuth2 client-credentials) item_summary search."""

    TOKEN_CACHE_KEY = "ebay:app_token"
    TOKEN_SAFETY_WINDOW = 60  # refresh 60s before expiry
    _SIZE_RE = re.compile(r"/s-l\d+\.(jpg|jpeg|png|webp)", re.I)

    @classmethod
    def _get_token(cls) -> str | None:
        if not settings.EBAY_CLIENT_ID or not settings.EBAY_CLIENT_SECRET:
            return None

        cached = cache.get(cls.TOKEN_CACHE_KEY)
        if cached:
            return cached

        try:
            r = requests.post(
                settings.EBAY_OAUTH_URL,
                auth=(settings.EBAY_CLIENT_ID, settings.EBAY_CLIENT_SECRET),
                data={
                    "grant_type": "client_credentials",
                    "scope": "https://api.ebay.com/oauth/api_scope",
                },
                headers={"Content-Type": "application/x-www-form-urlencoded"},
                timeout=15,
            )
            r.raise_for_status()
            payload = r.json()
        except Exception as exc:
            logger.exception("eBay OAuth error: %s", exc)
            return None

        token = payload.get("access_token")
        expires_in = int(payload.get("expires_in", 7200))
        if token:
            cache.set(cls.TOKEN_CACHE_KEY, token, max(60, expires_in - cls.TOKEN_SAFETY_WINDOW))
        return token

    @classmethod
    def _large(cls, url: str) -> str:
        """eBay serves the same photo at many sizes; ask for 800px instead of the 225px thumbnail."""
        return cls._SIZE_RE.sub(lambda m: f"/s-l800.{m.group(1)}", url or "")

    @classmethod
    def parse(cls, data: dict) -> list:
        products = []
        for item in data.get("itemSummaries", []) or []:
            try:
                main = (item.get("image") or {}).get("imageUrl") or ((item.get("thumbnailImages") or [{}])[0]).get("imageUrl")
                extra = [i.get("imageUrl") for i in item.get("additionalImages") or []]
                seller = item.get("seller") or {}
                fb = seller.get("feedbackPercentage")
                products.append(_product(
                    "ebay",
                    item.get("title"),
                    item.get("itemAffiliateWebUrl") or item.get("itemWebUrl"),
                    cls._large(main),
                    [cls._large(u) for u in extra],
                    _price((item.get("price") or {}).get("value")),
                    rating=None,  # eBay search gives seller feedback, not a product star rating
                    rating_text=f"{fb}% positive seller feedback" if fb else "",
                ))
            except Exception as exc:
                logger.debug("Skipping eBay item: %s", exc)
        return products

    @classmethod
    def search(cls, keyword: str, max_items: int = 6) -> list:
        token = cls._get_token()
        if not token:
            logger.warning("eBay credentials missing — skipping eBay search.")
            return []

        headers = {
            "Authorization": f"Bearer {token}",
            "X-EBAY-C-MARKETPLACE-ID": settings.EBAY_MARKETPLACE_ID,
            "Accept": "application/json",
        }
        if settings.EBAY_CAMPAIGN_ID:  # eBay Partner Network: returns itemAffiliateWebUrl
            headers["X-EBAY-C-ENDUSERCTX"] = f"affiliateCampaignId={settings.EBAY_CAMPAIGN_ID}"
        params = {
            "q": keyword,
            "limit": str(max_items),
            "filter": "buyingOptions:{FIXED_PRICE}",
        }

        try:
            r = requests.get(settings.EBAY_BROWSE_URL, headers=headers, params=params, timeout=15)
            if r.status_code == 401:
                cache.delete(cls.TOKEN_CACHE_KEY)
                token = cls._get_token()
                if not token:
                    return []
                headers["Authorization"] = f"Bearer {token}"
                r = requests.get(settings.EBAY_BROWSE_URL, headers=headers, params=params, timeout=15)
            r.raise_for_status()
            return cls.parse(r.json())
        except Exception as exc:
            logger.exception("eBay API error: %s", exc)
            return []


# ----------------------------------------------------------------------------- Shopify

class ShopifyService:
    """Searches curated partner Shopify stores via their public /products.json."""

    @staticmethod
    def parse(store: str, data: dict, keywords: list) -> list:
        products = []
        for p in data.get("products", []):
            title = (p.get("title") or "").lower()
            if keywords and not any(k in title for k in keywords):
                continue
            try:
                price = _price(p["variants"][0].get("price"))
            except Exception:
                price = None
            imgs = [i.get("src") for i in p.get("images") or []]
            products.append(_product(
                "shopify",
                p.get("title"),
                f"{store.rstrip('/')}/products/{p.get('handle', '')}",
                imgs[0] if imgs else "",
                imgs[1:],
                price,
            ))
        return products

    @classmethod
    def search(cls, keyword: str, max_per_store: int = 20) -> list:
        stores = settings.SHOPIFY_STORES
        if not stores:
            logger.info("No SHOPIFY_STORES configured — skipping.")
            return []

        products = []
        keywords = [w.lower() for w in keyword.split() if len(w) > 2]
        for store in stores:
            try:
                r = requests.get(f"{store.rstrip('/')}/products.json", params={"limit": max_per_store}, timeout=10)
                r.raise_for_status()
                products += cls.parse(store, r.json(), keywords)
            except Exception as exc:
                logger.warning("Shopify store %s failed: %s", store, exc)
        return products[:10]


# ----------------------------------------------------------------------------- AliExpress

class AliExpressService:
    """
    AliExpress Affiliate API — method aliexpress.affiliate.product.query.
    Needs an AliExpress Open Platform app (app key + secret) and an affiliate tracking ID.
    """

    ENDPOINT = "https://api-sg.aliexpress.com/sync"
    METHOD = "aliexpress.affiliate.product.query"

    @staticmethod
    def sign(params: dict, secret: str) -> str:
        """IOP signature: HMAC-SHA256 over sorted key+value pairs, uppercase hex."""
        message = "".join(f"{k}{params[k]}" for k in sorted(params))
        return hmac.new(secret.encode("utf-8"), message.encode("utf-8"), hashlib.sha256).hexdigest().upper()

    @staticmethod
    def parse(data: dict) -> list:
        resp = (data.get("aliexpress_affiliate_product_query_response") or {}).get("resp_result") or {}
        if str(resp.get("resp_code", "200")) != "200":
            logger.warning("AliExpress error %s: %s", resp.get("resp_code"), resp.get("resp_msg"))
            return []
        items = ((resp.get("result") or {}).get("products") or {})
        if isinstance(items, dict):
            items = items.get("product") or []
        products = []
        for it in items or []:
            try:
                small = it.get("product_small_image_urls") or {}
                extra = small.get("string") if isinstance(small, dict) else small
                rate = it.get("evaluate_rate")
                currency = (it.get("target_sale_price_currency") or it.get("sale_price_currency") or "USD").upper()
                price = _price(it.get("target_sale_price") or it.get("sale_price")) if currency == "USD" else None
                products.append(_product(
                    "aliexpress",
                    it.get("product_title"),
                    it.get("promotion_link") or it.get("product_detail_url"),
                    it.get("product_main_image_url"),
                    extra if isinstance(extra, list) else [],
                    price,
                    rating_text=f"{rate} positive reviews" if rate else "",
                ))
            except Exception as exc:
                logger.debug("Skipping AliExpress item: %s", exc)
        return products

    @classmethod
    def search(cls, keyword: str, max_items: int = 6) -> list:
        if not settings.ALIEXPRESS_APP_KEY or not settings.ALIEXPRESS_APP_SECRET:
            logger.info("AliExpress credentials missing — skipping.")
            return []
        params = {
            "app_key": settings.ALIEXPRESS_APP_KEY,
            "method": cls.METHOD,
            "sign_method": "sha256",
            "timestamp": str(int(time.time() * 1000)),
            "keywords": keyword,
            "page_no": "1",
            "page_size": str(max_items),
            "target_currency": "USD",
            "target_language": "EN",
            "ship_to_country": settings.ALIEXPRESS_SHIP_TO,
            "sort": "LAST_VOLUME_DESC",
        }
        if settings.ALIEXPRESS_TRACKING_ID:
            params["tracking_id"] = settings.ALIEXPRESS_TRACKING_ID
        params["sign"] = cls.sign(params, settings.ALIEXPRESS_APP_SECRET)
        try:
            r = requests.post(cls.ENDPOINT, data=params, timeout=15)
            r.raise_for_status()
            return cls.parse(r.json())
        except Exception as exc:
            logger.exception("AliExpress API error: %s", exc)
            return []


# ----------------------------------------------------------------------------- Amazon

class AmazonService:
    """
    Amazon Creators API (replaced the Product Advertising API, retired May 2026) — SearchItems.
    Needs an Amazon Associates account with Creators API credentials:
    credential ID, secret, credential version (3.1 NA / 3.2 EU / 3.3 FE) and your partner tag.
    """

    BASE = "https://creatorsapi.amazon/catalog/v1"
    TOKEN_CACHE_KEY = "amazon:creators_token"
    TOKEN_ENDPOINTS = {
        "3.1": "https://api.amazon.com/auth/o2/token",
        "3.2": "https://api.amazon.co.uk/auth/o2/token",
        "3.3": "https://api.amazon.co.jp/auth/o2/token",
        # legacy Cognito credentials
        "2.1": "https://creatorsapi.auth.us-east-1.amazoncognito.com/oauth2/token",
        "2.2": "https://creatorsapi.auth.eu-south-2.amazoncognito.com/oauth2/token",
        "2.3": "https://creatorsapi.auth.us-west-2.amazoncognito.com/oauth2/token",
    }
    RESOURCES = [
        "itemInfo.title",
        "images.primary.large",
        "images.variants.large",
        "offersV2.listings.price",
    ]

    @classmethod
    def _version(cls) -> str:
        return (settings.AMAZON_CREDENTIAL_VERSION or "3.1").strip()

    @classmethod
    def _get_token(cls) -> str | None:
        cid, secret = settings.AMAZON_CREDENTIAL_ID, settings.AMAZON_CREDENTIAL_SECRET
        if not cid or not secret or not settings.AMAZON_PARTNER_TAG:
            return None
        cached = cache.get(cls.TOKEN_CACHE_KEY)
        if cached:
            return cached
        version = cls._version()
        url = cls.TOKEN_ENDPOINTS.get(version)
        if not url:
            logger.error("Unknown AMAZON_CREDENTIAL_VERSION %r", version)
            return None
        try:
            if version.startswith("3."):  # Login with Amazon: JSON body
                r = requests.post(url, json={
                    "grant_type": "client_credentials", "client_id": cid,
                    "client_secret": secret, "scope": "creatorsapi::default",
                }, timeout=15)
            else:  # legacy Cognito: form body + basic auth
                r = requests.post(url, auth=(cid, secret), data={
                    "grant_type": "client_credentials", "scope": "creatorsapi/default",
                }, timeout=15)
            r.raise_for_status()
            payload = r.json()
        except Exception as exc:
            logger.exception("Amazon token error: %s", exc)
            return None
        token = payload.get("access_token")
        if token:
            cache.set(cls.TOKEN_CACHE_KEY, token, max(60, int(payload.get("expires_in", 3600)) - 60))
        return token

    @staticmethod
    def _url(img: dict) -> str:
        for size in ("large", "medium", "small"):
            u = ((img or {}).get(size) or {}).get("url")
            if u:
                return u
        return ""

    @staticmethod
    def _amount(item: dict):
        offers = item.get("offersV2") or item.get("offers") or {}
        for listing in offers.get("listings") or []:
            price = listing.get("price") or {}
            money = price.get("money") or price
            amount = money.get("amount")
            currency = (money.get("currency") or "USD").upper()
            if amount is not None and currency == "USD":
                return _price(amount)
        return None

    @classmethod
    def parse(cls, data: dict) -> list:
        result = data.get("searchResult") or data.get("SearchResult") or {}
        products = []
        for item in result.get("items") or []:
            try:
                images = item.get("images") or {}
                title = ((item.get("itemInfo") or {}).get("title") or {}).get("displayValue")
                products.append(_product(
                    "amazon",
                    title,
                    item.get("detailPageURL") or item.get("detailPageUrl"),
                    cls._url(images.get("primary")),
                    [cls._url(v) for v in images.get("variants") or []],
                    cls._amount(item),
                ))
            except Exception as exc:
                logger.debug("Skipping Amazon item: %s", exc)
        return products

    @classmethod
    def search(cls, keyword: str, max_items: int = 6) -> list:
        token = cls._get_token()
        if not token:
            logger.info("Amazon Creators API credentials missing — skipping Amazon.")
            return []
        marketplace = settings.AMAZON_MARKETPLACE
        auth = f"Bearer {token}" if cls._version().startswith("3.") else f"Bearer {token}, Version {cls._version()}"
        body = {
            "keywords": keyword,
            "partnerTag": settings.AMAZON_PARTNER_TAG,
            "marketplace": marketplace,
            "itemCount": max(1, min(int(max_items), 10)),
            "searchIndex": "Beauty",
            "resources": cls.RESOURCES,
        }
        headers = {"Authorization": auth, "Content-Type": "application/json", "x-marketplace": marketplace}
        try:
            r = requests.post(f"{cls.BASE}/searchItems", json=body, headers=headers, timeout=15)
            if r.status_code == 401:
                cache.delete(cls.TOKEN_CACHE_KEY)
                return []
            r.raise_for_status()
            return cls.parse(r.json())
        except Exception as exc:
            logger.exception("Amazon Creators API error: %s", exc)
            return []


# ----------------------------------------------------------------------------- Alibaba

class AlibabaService:
    """
    Alibaba.com has no public product-search API (its open platform is for approved sellers/partners),
    so this uses an Apify actor that collects Alibaba.com search results. It is a paid third-party
    scraping service: check Alibaba's and Apify's terms before enabling it. Off unless APIFY_TOKEN is set.
    Prices on Alibaba are wholesale (often per unit with a minimum order).
    """

    @staticmethod
    def parse(rows: list) -> list:
        products = []
        for row in rows or []:
            if not isinstance(row, dict):
                continue
            try:
                url = row.get("productUrl") or row.get("url") or row.get("link")
                if url and url.startswith("//"):
                    url = "https:" + url
                main = row.get("imageUrl") or row.get("image") or row.get("mainImage")
                extra = row.get("images") or row.get("imageUrls") or []
                price = row.get("price") if row.get("price") is not None else row.get("priceMin")
                currency = (row.get("currency") or "USD").upper()
                moq = row.get("moq") or row.get("minOrder") or row.get("minimumOrder")
                products.append(_product(
                    "alibaba",
                    row.get("productTitle") or row.get("title") or row.get("name"),
                    url,
                    main,
                    extra if isinstance(extra, list) else [],
                    _price(price) if currency == "USD" else None,
                    rating_text=f"Wholesale · min. order {moq}" if moq else "Wholesale price",
                ))
            except Exception as exc:
                logger.debug("Skipping Alibaba item: %s", exc)
        return products

    @classmethod
    def search(cls, keyword: str, max_items: int = 6) -> list:
        if not settings.APIFY_TOKEN:
            logger.info("APIFY_TOKEN missing — skipping Alibaba.")
            return []
        actor = settings.ALIBABA_APIFY_ACTOR
        try:
            r = requests.post(
                f"https://api.apify.com/v2/acts/{actor}/run-sync-get-dataset-items",
                params={"token": settings.APIFY_TOKEN, "timeout": 90, "clean": "true"},
                json={"keywords": [keyword], "maxProducts": max_items},
                timeout=100,
            )
            r.raise_for_status()
            return cls.parse(r.json())[:max_items]
        except Exception as exc:
            logger.exception("Alibaba (Apify) error: %s", exc)
            return []
