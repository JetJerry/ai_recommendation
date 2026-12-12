from uuid import uuid4


def api_login(client, email, password="VeryStrong123!"):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return response.json()


def product_payload(slug="api-test-course", title="API Test Course"):
    return {
        "title": title,
        "slug": slug,
        "description": "A practical course with enough detail for API catalog testing.",
        "category": "Programming",
        "level": "Beginner",
        "skills": ["Python", "APIs"],
        "outcomes": ["Build an API"],
        "price": 79,
        "currency": "USD",
        "duration_minutes": 90,
        "rating": 4.7,
        "popularity": 10,
        "status": "active",
    }


def test_api_register_me_logout_and_csrf(client):
    response = client.post(
        "/api/auth/register",
        json={"email_local": "split.user", "display_name": "Split User", "password": "LongEnough123!"},
    )
    assert response.status_code == 201, response.text
    payload = response.json()
    assert payload["authenticated"] is True
    assert payload["user"]["email"] == "split.user@behavioural_recommendation.ai"
    assert payload["csrf_token"]

    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["user"]["id"] == payload["user"]["id"]

    assert client.post("/api/auth/logout").status_code == 403
    logout = client.post("/api/auth/logout", headers={"X-CSRF-Token": payload["csrf_token"]})
    assert logout.status_code == 200
    assert client.get("/api/auth/me").json()["authenticated"] is False


def test_api_catalog_detail_behavior_cart_and_preferences(client, user, products):
    session = api_login(client, user.email)
    csrf = session["csrf_token"]
    product = products[0]

    catalog = client.get("/api/catalog/products")
    assert catalog.status_code == 200
    assert catalog.json()["count"] == len(products)
    assert any(row["id"] == product.id for row in catalog.json()["products"])

    detail = client.get(f"/api/catalog/products/{product.slug}")
    assert detail.status_code == 200
    assert detail.json()["product"]["id"] == product.id
    assert detail.json()["is_in_cart"] is False

    event_payload = {"events": [{"event_id": str(uuid4()), "event_type": "added_to_cart", "product_id": product.id}]}
    assert client.post("/api/events/batch", json=event_payload).status_code == 403
    accepted = client.post("/api/events/batch", json=event_payload, headers={"X-CSRF-Token": csrf})
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()["accepted"] == 1

    cart = client.get("/api/cart")
    assert cart.status_code == 200
    assert cart.json()["count"] == 1
    assert cart.json()["items"][0]["id"] == product.id
    assert client.get(f"/api/catalog/products/{product.slug}").json()["is_in_cart"] is True

    preferences = client.put(
        "/api/account/preferences",
        json={"personalization_enabled": True, "digest_enabled": True},
        headers={"X-CSRF-Token": csrf},
    )
    assert preferences.status_code == 200
    assert preferences.json()["user"]["digest_enabled"] is True


def test_api_admin_product_crud_and_dashboard(client, admin):
    session = api_login(client, admin.email)
    csrf = session["csrf_token"]

    created = client.post("/api/admin/products", json=product_payload(), headers={"X-CSRF-Token": csrf})
    assert created.status_code == 201, created.text
    product = created.json()["product"]

    payload = product_payload(title="API Test Course Updated")
    updated = client.put(f"/api/admin/products/{product['id']}", json=payload, headers={"X-CSRF-Token": csrf})
    assert updated.status_code == 200, updated.text
    assert updated.json()["product"]["title"] == "API Test Course Updated"

    listing = client.get("/api/admin/products")
    assert listing.status_code == 200
    assert any(row["id"] == product["id"] for row in listing.json()["items"])

    dashboard = client.get("/api/admin/dashboard")
    assert dashboard.status_code == 200
    assert "users" in dashboard.json()["metrics"]

    archived = client.post(f"/api/admin/products/{product['id']}/archive", headers={"X-CSRF-Token": csrf})
    assert archived.status_code == 200
    assert archived.json()["product"]["status"] == "archived"


def test_api_cors_allows_configured_frontend_origin(client):
    response = client.options(
        "/api/auth/me",
        headers={
            "Origin": "http://127.0.0.1:8080",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://127.0.0.1:8080"
    assert response.headers["access-control-allow-credentials"] == "true"
