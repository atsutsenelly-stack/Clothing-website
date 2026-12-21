"""client_ip(): which address rate limits and the audit log use behind proxies."""
import pytest
from starlette.requests import Request

from app.core.config import get_settings
from app.core.rate_limit import client_ip


def request(forwarded_for: str | None = None, peer: str = "10.0.0.9") -> Request:
    headers = [(b"x-forwarded-for", forwarded_for.encode())] if forwarded_for is not None else []
    return Request({"type": "http", "method": "GET", "path": "/", "headers": headers, "client": (peer, 1234)})


@pytest.fixture
def hops(monkeypatch):
    def set_hops(n: int) -> None:
        monkeypatch.setattr(get_settings(), "trusted_proxy_hops", n)
    return set_hops


def test_default_ignores_forwarded_header(hops):
    hops(0)
    assert client_ip(request("203.0.113.7")) == "10.0.0.9"


def test_takes_the_entry_written_by_the_outermost_trusted_proxy(hops):
    hops(2)  # e.g. visitor -> Render -> website -> Render -> API
    assert client_ip(request("41.66.1.20, 216.24.57.1")) == "41.66.1.20"


def test_visitor_supplied_entries_on_the_left_are_ignored(hops):
    hops(2)
    assert client_ip(request("1.2.3.4, 5.6.7.8, 41.66.1.20, 216.24.57.1")) == "41.66.1.20"


@pytest.mark.parametrize("header", [None, "", "216.24.57.1", "not-an-ip, 216.24.57.1"])
def test_short_or_malformed_header_falls_back_to_the_socket_peer(hops, header):
    hops(2)
    assert client_ip(request(header)) == "10.0.0.9"


def test_ipv6_is_normalised(hops):
    hops(1)
    assert client_ip(request("2001:DB8::1")) == "2001:db8::1"


def test_render_free_plan_chain_measured_on_21_dec_2026(hops):
    # visitor -> Cloudflare -> Render -> website -> Cloudflare -> Render -> API (documentation addresses)
    hops(6)
    chain = "198.51.100.23, 141.101.76.30, 10.28.140.45, 74.220.51.161, 172.71.247.192, 10.28.140.45"
    assert client_ip(request(chain)) == "198.51.100.23"
    assert client_ip(request("6.6.6.6, " + chain)) == "198.51.100.23"  # a visitor-written entry is ignored
