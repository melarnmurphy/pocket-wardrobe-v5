import httpx
import jwt
import pytest

from garderobe.api.auth import SigningKeys
from garderobe.api.container import Container
from garderobe.api.rate_limits import InMemoryRateLimiter, Limit, UpstashRateLimiter
from garderobe.config import ConfigurationError, Settings
from garderobe.domain.errors import RateLimitedError, UnauthenticatedError
from garderobe.main import create_app
from tests.builders import BUYER, SELLER

LIMIT = Limit("test", 2, 60)
VARIABLES = (
    "SUPABASE_URL",
    "SUPABASE_ANON_KEY",
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "UPSTASH_REDIS_REST_URL",
    "UPSTASH_REDIS_REST_TOKEN",
    "STRIPE_IDENTITY_KEY",
    "STRIPE_IDENTITY_WEBHOOK_SECRET",
    "IDENTITY_RETURN_URL",
    "IDENTITY_ALLOW_LIVE",
    "STRIPE_LOG",
)


@pytest.fixture(autouse=True)
def clean_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in VARIABLES:
        monkeypatch.delenv(name, raising=False)


def test_start_up_names_each_missing_setting() -> None:
    with pytest.raises(ConfigurationError) as caught:
        create_app()
    assert "SUPABASE_URL" in str(caught.value)
    assert "SUPABASE_ANON_KEY" in str(caught.value)


@pytest.mark.parametrize(
    "key", ["sb_secret_abcdef", jwt.encode({"role": "service_role"}, "s" * 32, algorithm="HS256")]
)
def test_a_service_role_key_is_refused_without_being_repeated(
    monkeypatch: pytest.MonkeyPatch, key: str
) -> None:
    monkeypatch.setenv("SUPABASE_URL", "https://project.supabase.test")
    monkeypatch.setenv("SUPABASE_ANON_KEY", key)
    with pytest.raises(ConfigurationError, match="never a service-role key") as caught:
        Settings.load()
    assert key not in str(caught.value)


def test_settings_load_from_the_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SUPABASE_URL", "https://project.supabase.test/")
    monkeypatch.setenv("SUPABASE_ANON_KEY", "sb_publishable_abc")
    assert Settings.load().supabase_base_url == "https://project.supabase.test"
    monkeypatch.setenv("UPSTASH_REDIS_REST_URL", "https://redis.test")
    with pytest.raises(ConfigurationError, match="set together"):
        Settings.load()


def test_the_names_shared_with_next_js_work_and_the_plain_ones_win(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("NEXT_PUBLIC_SUPABASE_URL", "https://shared.supabase.test")
    monkeypatch.setenv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_publishable_shared")
    assert Settings.load().supabase_base_url == "https://shared.supabase.test"
    monkeypatch.setenv("SUPABASE_URL", "https://own.supabase.test")
    assert Settings.load().supabase_base_url == "https://own.supabase.test"


def test_a_service_role_key_is_refused_under_the_shared_name(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("NEXT_PUBLIC_SUPABASE_URL", "https://shared.supabase.test")
    monkeypatch.setenv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_secret_abcdef")
    with pytest.raises(ConfigurationError, match="never a service-role key"):
        Settings.load()


IDENTITY = {
    "SUPABASE_URL": "https://project.supabase.test",
    "SUPABASE_ANON_KEY": "sb_publishable_abc",
    "STRIPE_IDENTITY_KEY": "rk_test_unmistakable",
    "STRIPE_IDENTITY_WEBHOOK_SECRET": "whsec_unmistakable",
    "IDENTITY_RETURN_URL": "https://garderobe.test/account?id_check=returned",
}


def load_with(monkeypatch: pytest.MonkeyPatch, **changes: str) -> Settings:
    for name, value in {**IDENTITY, **changes}.items():
        monkeypatch.setenv(name, value)
    return Settings.load()


def test_the_key_decides_the_identity_mode(monkeypatch: pytest.MonkeyPatch) -> None:
    identity = load_with(monkeypatch).identity
    assert identity is not None
    assert (identity.mode, identity.return_url) == (
        "test",
        "https://garderobe.test/account?id_check=returned",
    )
    assert "unmistakable" not in repr(identity)
    live = {"STRIPE_IDENTITY_KEY": "rk_live_unmistakable", "IDENTITY_ALLOW_LIVE": "true"}
    identity = load_with(monkeypatch, **live).identity
    assert identity is not None
    assert identity.mode == "live"


def test_identity_is_off_without_its_settings(monkeypatch: pytest.MonkeyPatch) -> None:
    blank = dict.fromkeys(list(IDENTITY)[2:], "")
    assert load_with(monkeypatch, **blank).identity is None


@pytest.mark.parametrize(
    ("changes", "problem"),
    [
        ({"STRIPE_IDENTITY_KEY": ""}, "set together"),
        ({"STRIPE_IDENTITY_WEBHOOK_SECRET": ""}, "set together"),
        ({"IDENTITY_RETURN_URL": ""}, "set together"),
        ({"STRIPE_IDENTITY_KEY": "sk_test_unmistakable"}, "restricted key"),
        ({"STRIPE_IDENTITY_KEY": "rk_live_unmistakable"}, "IDENTITY_ALLOW_LIVE"),
        ({"STRIPE_IDENTITY_WEBHOOK_SECRET": "unmistakable"}, "whsec_"),
        ({"IDENTITY_RETURN_URL": "http://garderobe.test/account?id_check=returned"}, "https"),
        ({"IDENTITY_RETURN_URL": "https://garderobe.test/account"}, "must end in /account"),
        (
            {"IDENTITY_RETURN_URL": "https://garderobe.test/account?id_check=returned#x"},
            "must end in /account",
        ),
        (
            {"IDENTITY_RETURN_URL": "https://garderobe.test/x?id_check=returned"},
            "must end in /account",
        ),
        ({"STRIPE_LOG": "debug"}, "STRIPE_LOG"),
    ],
)
def test_an_unsafe_identity_setup_stops_the_service(
    monkeypatch: pytest.MonkeyPatch, changes: dict[str, str], problem: str
) -> None:
    with pytest.raises(ConfigurationError, match=problem) as caught:
        load_with(monkeypatch, **changes)
    assert "unmistakable" not in str(caught.value)


async def test_the_container_builds_the_stripe_provider(monkeypatch: pytest.MonkeyPatch) -> None:
    container = Container(load_with(monkeypatch))
    with pytest.raises(UnauthenticatedError):
        await container.identity_events.decide(b"{}", "")
    await container.close()


async def test_the_memory_limiter_slides_and_separates_people() -> None:
    now = [0.0]
    limiter = InMemoryRateLimiter(clock=lambda: now[0])
    await limiter.check(LIMIT, BUYER)
    now[0] = 30
    await limiter.check(LIMIT, BUYER)
    with pytest.raises(RateLimitedError) as caught:
        await limiter.check(LIMIT, BUYER)
    assert caught.value.retry_after_seconds == 30
    await limiter.check(LIMIT, SELLER)
    now[0] = 60
    await limiter.check(LIMIT, BUYER)


def upstash(response: httpx.Response) -> UpstashRateLimiter:
    http = httpx.AsyncClient(transport=httpx.MockTransport(lambda _: response))
    # Halfway through a window, half of the previous window still counts.
    return UpstashRateLimiter(http, url="https://redis.test", token="t", clock=lambda: 90)


async def test_the_shared_limiter_weighs_the_previous_window() -> None:
    def counts(current: int, previous: str | None) -> httpx.Response:
        return httpx.Response(200, json=[{"result": current}, {"result": 1}, {"result": previous}])

    await upstash(counts(1, "2")).check(LIMIT, BUYER)
    with pytest.raises(RateLimitedError):
        await upstash(counts(2, "2")).check(LIMIT, BUYER)


@pytest.mark.parametrize(
    "response", [httpx.Response(500), httpx.Response(200, json=[{"error": "down"}])]
)
async def test_the_shared_limiter_allows_requests_when_redis_fails(
    response: httpx.Response,
) -> None:
    await upstash(response).check(LIMIT, BUYER)


async def test_invented_key_names_do_not_cause_endless_fetches() -> None:
    fetches, now = [0], [0.0]

    def answer(_: httpx.Request) -> httpx.Response:
        fetches[0] += 1
        return httpx.Response(200, json={"keys": []})

    http = httpx.AsyncClient(transport=httpx.MockTransport(answer))
    keys = SigningKeys(http, "https://project.supabase.test/keys", clock=lambda: now[0])
    for name in ("a", "b", "c"):
        assert await keys.find(name) is None
    assert fetches[0] == 1
    now[0] = 31
    await keys.find("d")
    assert fetches[0] == 2
