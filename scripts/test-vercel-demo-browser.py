"""Optional local Chromium smoke test. Requires Python Playwright and Chromium."""
import json
import os
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

OUTPUT = Path(__file__).resolve().parents[1] / '.vercel' / 'output'
CONFIG = json.loads((OUTPUT / 'config.json').read_text())
API_PATHS = ('/api', '/api/trpc/ping', '/api/mt5/webhook', '/api/trpc/trades.open', '/api/oauth/callback', '/api/trpc/notifications.testEmail')
class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(OUTPUT / 'static'), **kwargs)
    def end_headers(self):
        for name, value in CONFIG['routes'][0]['headers'].items():
            self.send_header(name, value)
        super().end_headers()
    def do_GET(self):
        route = urlsplit(self.path).path
        if route == '/api' or route.startswith('/api/'):
            return self.block_api()
        if route in ('/dashboard', '/portfolio', '/login', '/mt5', '/signals', '/settings', '/subscription', '/backtest'):
            self.path = '/index.html'
        super().do_GET()
    def do_POST(self):
        self.block_api()
    def block_api(self):
        body = (OUTPUT / 'static' / 'api-disabled.json').read_bytes()
        self.send_response(403)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def log_message(self, *args): pass
server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
Thread(target=server.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{server.server_port}'
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'), headless=True, args=['--no-sandbox','--disable-dev-shm-usage'])
        page = browser.new_page(viewport={'width':1280,'height':850})
        external, errors = [], []
        def prevent_external(route):
            if not route.request.url.startswith(base):
                external.append(route.request.url)
                route.abort()
            else: route.continue_()
        page.route('**/*', prevent_external)
        page.on('pageerror', lambda err: errors.append(str(err)))
        assert page.goto(base).status == 200
        page.get_by_role('heading', name='Trading dashboard').wait_for()
        page.get_by_text('Simulation only · fictional prices').wait_for()
        assert page.get_by_role('img', name='Fictional BTCUSDT price-series illustration').count() == 1
        page.get_by_role('button', name='forex').click()
        assert page.get_by_role('img', name='Fictional EURUSD price-series illustration').count() == 1
        page.get_by_label('Example asset').select_option('GBPUSD')
        assert page.get_by_role('img', name='Fictional GBPUSD price-series illustration').count() == 1
        page.get_by_role('button', name='4h').click()
        assert page.get_by_role('button', name='4h').evaluate("e=>e.classList.contains('selected')")
        assert page.goto(base+'/portfolio').status == 200
        page.get_by_role('heading', name='Trading dashboard').wait_for()
        for route in API_PATHS:
            # Tests the public demo's deny route, not the private trading service.
            assert page.request.get(base+route).status == 403
        assert page.request.post(base+'/api/trpc/trades.open',data={}).status == 403
        assert page.request.get(base+'/health.json').json() == {'ok': True, 'simulationOnly': True, 'apiEnabled': False}
        mobile=browser.new_page(viewport={'width':390,'height':844})
        mobile.goto(base)
        mobile.get_by_role('heading',name='Trading dashboard').wait_for()
        assert mobile.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        assert not external, external
        assert not errors, errors
        browser.close()
        print('PASS Chromium: public dashboard, controls, synthetic chart, mobile layout, health and blocked API routes; no external requests or runtime errors')
finally:
    server.shutdown()
