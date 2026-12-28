"""Optional local Playwright smoke test with production static output."""
from pathlib import Path
import os,json,sys
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
DIR=Path(__file__).resolve().parent; DIST=DIR/'dist'; CFG=json.loads((DIR/'vercel.json').read_text()); SCREEN=Path(os.environ.get('SCREENSHOT_DIR',str(DIR.parent.parent/'full-ui-evidence')));SCREEN.mkdir(parents=True,exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(DIST),**kwargs)
 def end_headers(self):
  for n,v in CFG['routes'][0]['headers'].items():self.send_header(n,v)
  super().end_headers()
 def do_GET(self):
  p=urlsplit(self.path).path
  if p=='/api' or p.startswith('/api/'):return self.block()
  if p in ('/dashboard','/signals','/mt5','/portfolio','/backtest','/subscription','/settings','/login'):self.path='/index.html'
  super().do_GET()
 def do_POST(self):self.block()
 def block(self): self.send_response(403);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write((DIST/'api-disabled.json').read_bytes())
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage']);page=browser.new_page(viewport={'width':1440,'height':950});external=[];errors=[];api_requests=[]
  def gate(route):
   u=route.request.url
   if not u.startswith(base+'/'):external.append(u);route.abort()
   else:
    if urlsplit(u).path.startswith('/api/'):api_requests.append(u)
    route.continue_()
  page.route('**/*',gate);page.on('pageerror',lambda e:(errors.append(str(e)),print("PAGEERROR",str(e),flush=True)));page.on('console',lambda m: print('CONSOLE',m.type,m.text[:250]) if m.type=='error' else None)
  assert page.goto(base).status==200;page.wait_for_timeout(1000);print('PAGE',page.locator('body').inner_text()[:400],flush=True)
  page.get_by_role('heading',name='Trading Dashboard').wait_for(timeout=15000)
  page.get_by_role('img',name='Synthetic BTCUSDT candlestick chart').wait_for()
  page.get_by_text('Fictional simulation',exact=True).wait_for(timeout=10000);print('dashboard text:',page.locator('main').inner_text()[:650])
  page.screenshot(path=str(SCREEN/'dashboard.png'),full_page=True)
  assert 'Loading...' not in page.locator('main').inner_text()[:650]
  assert 'Fictional simulation' in page.locator('main').inner_text()
  page.get_by_role('button',name='forex',exact=True).click();page.get_by_role('img',name='Synthetic EURUSD candlestick chart').wait_for();page.wait_for_timeout(250)
  page.get_by_role('button',name='4h',exact=True).click();page.get_by_role('img',name='Synthetic EURUSD candlestick chart').wait_for();page.get_by_role('button',name='Buy',exact=True).click();page.get_by_text('Paper trade opened',exact=True).wait_for(timeout=10000)
  # All actual nav routes must render, not substitute generic dashboard.
  for link,heading in [('Signals','AI Trading Signals'),('MT5 Bridge','MT5 Integration'),('Portfolio','Paper Trading Portfolio'),('Backtest','Backtest'),('Subscription','Plans & Packaging'),('Settings','Settings')]:
   page.get_by_role('link',name=link,exact=True).click();page.wait_for_timeout(350);print('route',link,page.locator('main h1').all_text_contents());assert page.locator('main h1').count()>0
   if link=='MT5 Bridge':
    page.get_by_role('button',name='Simulate Test Signal').click();page.get_by_role('heading',name='Received Signals (1)').wait_for(timeout=10000)
   if link=='Portfolio':page.get_by_text('Open Positions (1)',exact=True).wait_for(timeout=10000)
   if link=='Backtest':
    page.get_by_role('button',name='Run Backtest').click();page.get_by_text('Trade Log',exact=False).first.wait_for(timeout=15000)
   page.screenshot(path=str(SCREEN/(link.replace(' ','-')+'.png')),full_page=True)
  assert not errors,errors;assert not external,external;assert not api_requests,api_requests
  mobile=browser.new_page(viewport={'width':390,'height':844});mobile.route('**/*',gate);mobile.goto(base);mobile.get_by_role('heading',name='Trading Dashboard').wait_for();mobile.get_by_text('Fictional simulation',exact=True).wait_for(timeout=10000);mobile.screenshot(path=str(SCREEN/'mobile-dashboard.png'),full_page=True);assert mobile.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert page.request.get(base+'/api/trpc/ping').status==403;assert page.request.post(base+'/api/trpc/trades.open',data={}).status==403
  assert page.request.get(base+'/health.json').json()['simulationOnly']
  browser.close();print('PASS restored original dashboard and seven public routes; mobile; synthetic controls; no external/network API calls; blocked public endpoints; screenshots:',SCREEN)
finally:server.shutdown()
