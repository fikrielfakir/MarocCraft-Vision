import pytest


@pytest.mark.django_db
def test_register_login_me_logout(api):
    reg = api.post("/api/v1/auth/register/", {"email": "New@Test.local", "password": "Tres-secret-42",
                                              "display_name": "Salma Benani"}, format="json")
    assert reg.status_code == 201
    assert reg.json()["user"]["role"] == "user"  # cannot self-assign a role

    login = api.post("/api/v1/auth/login/", {"email": "new@test.local", "password": "Tres-secret-42"}, format="json")
    assert login.status_code == 200
    tokens = login.json()
    api.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    me = api.get("/api/v1/users/me/").json()
    assert me["initials"] == "SB"
    assert api.patch("/api/v1/users/me/", {"role": "admin", "display_name": "S. B."}, format="json").json()["role"] == "user"

    assert api.post("/api/v1/auth/logout/", {"refresh": tokens["refresh"]}, format="json").status_code == 204
    again = api.post("/api/v1/auth/refresh/", {"refresh": tokens["refresh"]}, format="json")
    assert again.status_code == 401


@pytest.mark.django_db
def test_bad_login_and_weak_password(api, users):
    bad = api.post("/api/v1/auth/login/", {"email": "user@test.local", "password": "nope"}, format="json")
    assert bad.status_code == 401 and bad.json()["error"]["code"] == "UNAUTHORIZED"
    weak = api.post("/api/v1/auth/register/", {"email": "w@test.local", "password": "12345678"}, format="json")
    assert weak.status_code == 400 and weak.json()["error"]["code"] == "VALIDATION_ERROR"


@pytest.mark.django_db
def test_favorites_require_auth_and_roundtrip(api, catalog, users):
    product = catalog["Tagine bleu"]
    assert api.get("/api/v1/favorites/").status_code == 401
    api.force_authenticate(users["user"])
    assert api.post("/api/v1/favorites/", {"product_id": product.pk}, format="json").status_code == 201
    assert api.post("/api/v1/favorites/", {"product_id": product.pk}, format="json").status_code == 200
    body = api.get("/api/v1/favorites/").json()
    assert body["count"] == 1 and body["results"][0]["is_favorite"] is True
    assert api.get(f"/api/v1/products/{product.pk}/").json()["is_favorite"] is True
    assert api.delete(f"/api/v1/favorites/{product.pk}/").status_code == 204
    assert api.get("/api/v1/favorites/").json()["count"] == 0
