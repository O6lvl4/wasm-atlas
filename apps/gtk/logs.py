#!/usr/bin/env python3
# 43: a GTK window with WebKitGTK that shows several machines' logs on one time line. Reading, moving to
# one time zone and sorting are the Almide module's (kernels/desk.almd); this passes the files' text to the page.
#   logs.py PAGES LOGDIR [--check REPORT TIMES]   opens the logs TIMES times, writes what the page shows, quits
import json, mimetypes, os, sys
import gi
gi.require_version('Gtk', '4.0'); gi.require_version('WebKit', '6.0')
from gi.repository import Gio, GLib, Gtk, WebKit

pages, logs = os.path.realpath(sys.argv[1]), sys.argv[2]
report, times = (sys.argv[4], int(sys.argv[5])) if len(sys.argv) > 5 else (None, 1)
mimetypes.add_type('application/wasm', '.wasm'); mimetypes.add_type('text/javascript', '.js')
# In the order that decides between equal instants: router, server, camera. Offset: minutes, for logs that name no zone.
machines = [('router', 540), ('server', 0), ('camera', 0)]
said = []

def serve(request):
    path = os.path.realpath(pages + GLib.Uri.parse(request.get_uri(), GLib.UriFlags.NONE).get_path())
    try:
        if not path.startswith(pages + os.sep): raise OSError('outside the pages')
        body = open(path, 'rb').read()
        request.finish(Gio.MemoryInputStream.new_from_bytes(GLib.Bytes.new(body)), len(body), mimetypes.guess_type(path)[0])
    except OSError as e:
        request.finish_error(GLib.Error(str(e)))

def activate(app):
    context = WebKit.WebContext.new()
    context.register_uri_scheme('atlas', serve)
    context.get_security_manager().register_uri_scheme_as_cors_enabled('atlas')
    view = WebKit.WebView(web_context=context)
    content = view.get_user_content_manager()

    def heard(_, value):
        m = json.loads(value.to_string()); said.append(m)
        if m['kind'] == 'error' or sum(x['kind'] == 'logs' for x in said) >= times and report:
            version = f'{WebKit.get_major_version()}.{WebKit.get_minor_version()}.{WebKit.get_micro_version()}'
            if report: json.dump({'webkitgtk': version, 'gtk': f'{Gtk.get_major_version()}.{Gtk.get_minor_version()}', 'reports': said}, open(report, 'w'), ensure_ascii=False); app.quit()
        elif m['kind'] in ('ready', 'logs') and (report or m['kind'] == 'ready'):
            files = [{'device': d, 'offset': o, 'text': open(os.path.join(logs, d + '.log'), encoding='utf-8').read()} for d, o in machines]
            view.evaluate_javascript(f'open_logs({json.dumps(files)})', -1, None, None, None, None)

    content.connect('script-message-received::atlas', heard)
    content.register_script_message_handler('atlas')
    window = Gtk.ApplicationWindow(application=app, title='ログの時刻合わせ', default_width=900, default_height=600, child=view)
    window.present()
    view.load_uri('atlas://app/logs.html')

app = Gtk.Application(application_id='dev.almide.atlas.logs', flags=Gio.ApplicationFlags.NON_UNIQUE)
app.connect('activate', activate)
if report: GLib.timeout_add_seconds(90, lambda: sys.exit('no answer from the page: ' + json.dumps(said)))
app.run(None)
