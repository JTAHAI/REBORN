from __future__ import annotations

import base64
import mimetypes
from pathlib import Path
from urllib.parse import unquote, urlparse

from playwright.sync_api import Browser, Page

WORKSPACE = Path(__file__).resolve().parents[1]
WEBSITE = WORKSPACE / 'src/website'
PLAY = WEBSITE / 'play'
BASE_URL = 'https://reborn.local/play/'


def production_html(*, visual_audit: bool = False, recovery_audit: bool = False, route_audit: bool = False, world_audit: bool = False, blackwater_audit: bool = False, atmosphere_audit: bool = False) -> str:
    html = (PLAY / 'index.html').read_text(encoding='utf-8')
    prefix = f'<base href="{BASE_URL}">'
    if visual_audit:
        prefix += '<script>window.__REBORN_ENABLE_VISUAL_AUDIT__=true;</script>'
    if recovery_audit:
        prefix += '<script>window.__REBORN_ENABLE_RECOVERY_AUDIT__=true;</script>'
    if route_audit:
        prefix += '<script>window.__REBORN_ENABLE_ROUTE_AUDIT__=true;</script>'
    if world_audit:
        prefix += '<script>window.__REBORN_ENABLE_WORLD_AUDIT__=true;</script>'
    if blackwater_audit:
        prefix += '<script>window.__REBORN_ENABLE_BLACKWATER_AUDIT__=true;</script>'
    if atmosphere_audit:
        prefix += '<script>window.__REBORN_ENABLE_ATMOSPHERE_AUDIT__=true;</script>'
    return html.replace('<head>', '<head>' + prefix, 1)


def install_local_routes(page: Page) -> None:
    website_root = WEBSITE.resolve()

    def handler(route):
        parsed = urlparse(route.request.url)
        if parsed.hostname != 'reborn.local':
            route.abort()
            return
        relative = unquote(parsed.path).lstrip('/')
        if relative.endswith('/'):
            relative += 'index.html'
        candidate = (WEBSITE / relative).resolve()
        try:
            candidate.relative_to(website_root)
        except ValueError:
            route.fulfill(status=403, body='forbidden', content_type='text/plain')
            return
        if not candidate.is_file():
            route.fulfill(status=404, body='not found', content_type='text/plain')
            return
        content_type = mimetypes.guess_type(candidate.name)[0] or 'application/octet-stream'
        route.fulfill(status=200, path=str(candidate), content_type=content_type)

    page.route('https://reborn.local/**', handler)


def new_page(browser: Browser, *, visual_audit: bool = False, recovery_audit: bool = False, route_audit: bool = False, world_audit: bool = False, blackwater_audit: bool = False, atmosphere_audit: bool = False, viewport: dict | None = None) -> tuple[Page, list[str]]:
    page = browser.new_page(viewport=viewport or {'width': 960, 'height': 540}, device_scale_factor=1)
    errors: list[str] = []
    page.on('pageerror', lambda error: errors.append(f'pageerror: {error}'))
    page.on('console', lambda message: errors.append(f'console {message.type}: {message.text}') if message.type == 'error' else None)
    install_local_routes(page)
    page.set_content(production_html(visual_audit=visual_audit, recovery_audit=recovery_audit, route_audit=route_audit, world_audit=world_audit, blackwater_audit=blackwater_audit, atmosphere_audit=atmosphere_audit), wait_until='domcontentloaded', timeout=30_000)
    return page, errors


def wait_for_visual_audit(page: Page) -> dict:
    page.wait_for_function(
        "window.REBORN_VISUAL_AUDIT && window.REBORN_VISUAL_AUDIT.ready().ready",
        timeout=90_000,
    )
    return page.evaluate('window.REBORN_VISUAL_AUDIT.ready()')


def capture_scene_png(page: Page, scene: str) -> tuple[bytes, dict]:
    metadata = page.evaluate('(scene) => window.REBORN_VISUAL_AUDIT.capture(scene)', scene)
    encoded = page.evaluate("document.querySelector('#world').toDataURL('image/png').split(',')[1]")
    return base64.b64decode(encoded), metadata


def wait_for_route_audit(page: Page) -> dict:
    page.wait_for_function(
        "window.REBORN_ROUTE_AUDIT && window.REBORN_ROUTE_AUDIT.ready().ready",
        timeout=90_000,
    )
    return page.evaluate('window.REBORN_ROUTE_AUDIT.ready()')


def capture_route_png(page: Page, scene: str, tier: str) -> tuple[bytes, dict]:
    metadata = page.evaluate('(args) => window.REBORN_ROUTE_AUDIT.capture(args.scene, args.tier)', {'scene': scene, 'tier': tier})
    encoded = page.evaluate("document.querySelector('#world').toDataURL('image/png').split(',')[1]")
    return base64.b64decode(encoded), metadata



def wait_for_world_audit(page: Page) -> dict:
    page.wait_for_function(
        "window.REBORN_WORLD_AUDIT && window.REBORN_WORLD_AUDIT.ready().ready",
        timeout=90_000,
    )
    return page.evaluate('window.REBORN_WORLD_AUDIT.ready()')


def capture_world_png(page: Page, scene: str, tier: str) -> tuple[bytes, dict]:
    metadata = page.evaluate('(args) => window.REBORN_WORLD_AUDIT.capture(args.scene, args.tier)', {'scene': scene, 'tier': tier})
    encoded = page.evaluate("document.querySelector('#world').toDataURL('image/png').split(',')[1]")
    return base64.b64decode(encoded), metadata


def wait_for_blackwater_audit(page: Page) -> dict:
    page.wait_for_function(
        "window.REBORN_BLACKWATER_AUDIT && window.REBORN_BLACKWATER_AUDIT.ready().ready",
        timeout=90_000,
    )
    return page.evaluate('window.REBORN_BLACKWATER_AUDIT.ready()')


def capture_blackwater_png(page: Page, scene: str, tier: str) -> tuple[bytes, dict]:
    metadata = page.evaluate('(args) => window.REBORN_BLACKWATER_AUDIT.capture(args.scene, args.tier)', {'scene': scene, 'tier': tier})
    encoded = page.evaluate("document.querySelector('#world').toDataURL('image/png').split(',')[1]")
    return base64.b64decode(encoded), metadata


def wait_for_atmosphere_audit(page: Page) -> dict:
    page.wait_for_function(
        "window.REBORN_ATMOSPHERE_AUDIT && window.REBORN_ATMOSPHERE_AUDIT.ready().ready",
        timeout=90_000,
    )
    return page.evaluate('window.REBORN_ATMOSPHERE_AUDIT.ready()')


def capture_atmosphere_png(page: Page, scene: str, tier: str) -> tuple[bytes, dict]:
    metadata = page.evaluate('(args) => window.REBORN_ATMOSPHERE_AUDIT.capture(args.scene, args.tier)', {'scene': scene, 'tier': tier})
    encoded = page.evaluate("document.querySelector('#world').toDataURL('image/png').split(',')[1]")
    return base64.b64decode(encoded), metadata
