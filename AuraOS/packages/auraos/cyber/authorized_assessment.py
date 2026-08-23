"""AuraOS Personal Protector — Authorized Security Assessment (guardrailed).

This module supports the legitimate, *authorized* side of offensive security:
attack-surface reconnaissance and hardening audits performed only against
assets you own or have explicit written permission to test.

WHAT THIS IS (and is not):
  - IT IS: non-intrusive, read-only assessment — reachability checks, TLS/cert
    inspection, HTTP security-header audits, and local host hardening review.
  - IT IS NOT: an exploitation, brute-force, DoS, or payload-delivery tool.
    AuraOS deliberately does not ship autonomous exploitation. This module
    finds and explains weaknesses; a human decides what to do about them.

AUTHORIZATION MODEL (enforced in code):
  - Every assessment call requires an AuthorizationScope: an allowlist of
    targets plus an authorization reference (e.g. an engagement/ticket ID or
    a path to a signed authorization letter).
  - Any target not explicitly in scope is refused. There is no wildcard that
    matches arbitrary external hosts.
  - Every action is written to an audit log for accountability.

This keeps the agent inside "under permission and regulations": it physically
cannot assess a host you haven't declared authorization for.
"""

from __future__ import annotations

import ipaddress
import json
import os
import socket
import ssl
import time
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

_AUDIT_PATH = os.environ.get(
    "AURAOS_ASSESS_AUDIT_LOG",
    os.path.join(os.path.expanduser("~"), ".auraos", "assessment.log"),
)

# Common ports to *check reachability* for (connect-only; no probing payloads).
_COMMON_PORTS = {
    21: "ftp", 22: "ssh", 23: "telnet", 25: "smtp", 53: "dns", 80: "http",
    110: "pop3", 139: "netbios", 143: "imap", 443: "https", 445: "smb",
    3306: "mysql", 3389: "rdp", 5432: "postgres", 5900: "vnc", 6379: "redis",
    8080: "http-alt", 8443: "https-alt", 27017: "mongodb",
}

# Ports whose public exposure is almost always a hardening finding.
_SENSITIVE_PORTS = {23, 139, 445, 3389, 5900, 6379, 3306, 5432, 27017}


def _err(message: str, **extra: Any) -> Dict[str, Any]:
    out = {"success": False, "error": message}
    out.update(extra)
    return out


def _audit(entry: Dict[str, Any]) -> None:
    try:
        os.makedirs(os.path.dirname(_AUDIT_PATH), exist_ok=True)
        with open(_AUDIT_PATH, "a", encoding="utf-8") as fh:
            fh.write(json.dumps({"ts": time.strftime("%Y-%m-%dT%H:%M:%S"),
                                 **entry}) + "\n")
    except Exception:
        pass


@dataclass
class AuthorizationScope:
    """Explicit permission envelope. Assessments are refused outside of it.

    Attributes:
        authorization_ref: Required. Ticket ID, engagement code, or a path to
            a signed authorization document. Empty string is rejected.
        allowed_hosts: Exact hostnames/IPs you are permitted to assess.
        allowed_cidrs: CIDR ranges you are permitted to assess (e.g. your LAN).
        operator: Who is running the assessment (recorded in the audit log).
    """

    authorization_ref: str
    allowed_hosts: List[str] = field(default_factory=list)
    allowed_cidrs: List[str] = field(default_factory=list)
    operator: str = "unknown"

    def is_valid(self) -> bool:
        return bool(self.authorization_ref.strip()) and (
            self.allowed_hosts or self.allowed_cidrs
        )

    def permits(self, host: str) -> bool:
        if host in self.allowed_hosts:
            return True
        # Resolve to IP(s) and test against allowed CIDRs / exact IPs.
        candidates = {host}
        try:
            candidates |= {ai[4][0] for ai in socket.getaddrinfo(host, None)}
        except (socket.gaierror, OSError):
            pass
        for cand in candidates:
            if cand in self.allowed_hosts:
                return True
            try:
                ip = ipaddress.ip_address(cand)
            except ValueError:
                continue
            for cidr in self.allowed_cidrs:
                try:
                    if ip in ipaddress.ip_network(cidr, strict=False):
                        return True
                except ValueError:
                    continue
        return False


def _guard(scope: AuthorizationScope, host: str, action: str) -> Optional[Dict[str, Any]]:
    """Return an error dict if the action is not authorized, else None."""
    if not isinstance(scope, AuthorizationScope) or not scope.is_valid():
        return _err(
            "a valid AuthorizationScope (authorization_ref + at least one "
            "allowed host/CIDR) is required before any assessment"
        )
    if not scope.permits(host):
        _audit({"event": "refused_out_of_scope", "host": host,
                "action": action, "auth_ref": scope.authorization_ref})
        return _err(
            f"'{host}' is not in the authorized scope; refusing {action}. "
            "Add it to allowed_hosts/allowed_cidrs only if you are permitted "
            "to test it."
        )
    return None


def assess_reachable_ports(
    scope: AuthorizationScope,
    host: str,
    ports: Optional[List[int]] = None,
    timeout: float = 1.0,
) -> Dict[str, Any]:
    """Non-intrusive TCP connect check of reachability for common ports.

    This is a connect-scan only: it opens and immediately closes a socket to
    determine if a port accepts connections. It sends no protocol payloads.
    """
    denied = _guard(scope, host, "port reachability check")
    if denied:
        return denied

    targets = ports or sorted(_COMMON_PORTS)
    open_ports: List[Dict[str, Any]] = []
    for port in targets:
        try:
            with socket.create_connection((host, port), timeout=timeout):
                svc = _COMMON_PORTS.get(port, "unknown")
                finding = {"port": port, "service": svc, "state": "open"}
                if port in _SENSITIVE_PORTS:
                    finding["hardening_note"] = (
                        f"{svc} exposed — verify it must be reachable and is "
                        "authenticated, patched, and access-restricted"
                    )
                open_ports.append(finding)
        except (socket.timeout, ConnectionRefusedError, OSError):
            continue

    _audit({"event": "port_check", "host": host, "operator": scope.operator,
            "auth_ref": scope.authorization_ref, "open": len(open_ports)})
    return {
        "success": True,
        "data": {
            "host": host,
            "checked": len(targets),
            "open_ports": open_ports,
            "sensitive_exposed": [p for p in open_ports
                                  if p["port"] in _SENSITIVE_PORTS],
        },
    }


def assess_tls_certificate(
    scope: AuthorizationScope, host: str, port: int = 443, timeout: float = 3.0
) -> Dict[str, Any]:
    """Inspect the TLS certificate and negotiated protocol of an in-scope host."""
    denied = _guard(scope, host, "TLS inspection")
    if denied:
        return denied
    try:
        ctx = ssl.create_default_context()
        with socket.create_connection((host, port), timeout=timeout) as sock:
            with ctx.wrap_socket(sock, server_hostname=host) as tls:
                cert = tls.getpeercert()
                proto = tls.version()
                cipher = tls.cipher()
    except ssl.SSLCertVerificationError as exc:
        return {"success": True, "data": {"host": host, "port": port,
                "verified": False, "issue": str(exc),
                "hardening_note": "certificate failed validation"}}
    except (socket.timeout, ConnectionRefusedError, OSError, ssl.SSLError) as exc:
        return _err(f"could not establish TLS to {host}:{port}: {exc}")

    not_after = cert.get("notAfter")
    days_left = None
    if not_after:
        try:
            exp = ssl.cert_time_to_seconds(not_after)
            days_left = int((exp - time.time()) / 86400)
        except Exception:
            pass
    notes = []
    if proto in ("TLSv1", "TLSv1.1", "SSLv3"):
        notes.append(f"deprecated protocol negotiated: {proto}")
    if days_left is not None and days_left < 14:
        notes.append(f"certificate expires in {days_left} day(s)")

    _audit({"event": "tls_check", "host": host, "operator": scope.operator,
            "auth_ref": scope.authorization_ref})
    return {
        "success": True,
        "data": {
            "host": host, "port": port, "verified": True,
            "protocol": proto, "cipher": cipher[0] if cipher else None,
            "issuer": dict(x[0] for x in cert.get("issuer", [])),
            "subject": dict(x[0] for x in cert.get("subject", [])),
            "expires": not_after, "days_until_expiry": days_left,
            "hardening_notes": notes,
        },
    }


def assess_http_security_headers(
    scope: AuthorizationScope, url: str, timeout: float = 4.0
) -> Dict[str, Any]:
    """Audit an in-scope URL for the presence of key HTTP security headers.

    Read-only: issues a single GET and inspects response headers only.
    """
    host = urlparse(url).hostname or url
    denied = _guard(scope, host, "HTTP header audit")
    if denied:
        return denied

    import urllib.request

    recommended = {
        "strict-transport-security": "enforce HTTPS (HSTS)",
        "content-security-policy": "mitigate XSS/data injection",
        "x-content-type-options": "prevent MIME sniffing (nosniff)",
        "x-frame-options": "clickjacking protection",
        "referrer-policy": "control referrer leakage",
        "permissions-policy": "restrict powerful browser features",
    }
    try:
        req = urllib.request.Request(url, method="GET",
                                     headers={"User-Agent": "AuraOS-Assessor/1.0"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310
            headers = {k.lower(): v for k, v in resp.headers.items()}
    except Exception as exc:  # noqa: BLE001
        return _err(f"could not fetch {url}: {exc}")

    present = {h: headers[h] for h in recommended if h in headers}
    missing = {h: why for h, why in recommended.items() if h not in headers}
    leaks = {h: headers[h] for h in ("server", "x-powered-by", "x-aspnet-version")
             if h in headers}

    _audit({"event": "header_audit", "host": host, "operator": scope.operator,
            "auth_ref": scope.authorization_ref, "missing": len(missing)})
    return {
        "success": True,
        "data": {
            "url": url,
            "present_security_headers": present,
            "missing_security_headers": missing,
            "information_disclosure": leaks,
            "grade": _header_grade(len(missing)),
        },
    }


def _header_grade(missing: int) -> str:
    if missing == 0:
        return "A — all recommended headers present"
    if missing <= 2:
        return "B — minor gaps"
    if missing <= 4:
        return "C — several important headers missing"
    return "D — hardening strongly recommended"
