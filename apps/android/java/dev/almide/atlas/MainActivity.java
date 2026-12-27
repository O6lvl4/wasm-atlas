package dev.almide.atlas;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import androidx.webkit.WebViewAssetLoader;
import java.io.*;
import java.nio.charset.StandardCharsets;

/** Shows one of the bundled pages (`--es page shelf.html`) and keeps what it reports. Everything else happens in the page. */
public class MainActivity extends Activity {
    private WebView view;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        new File(getFilesDir(), "report.jsonl").delete();
        WebViewAssetLoader assets = new WebViewAssetLoader.Builder().addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        view = new WebView(this);
        view.getSettings().setJavaScriptEnabled(true);
        view.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return assets.shouldInterceptRequest(r.getUrl()); }
        });
        view.addJavascriptInterface(new Object() { @JavascriptInterface public void report(String json) { keep(json); } }, "AtlasHost");
        setContentView(view);
        view.requestFocus();
        String page = getIntent().getStringExtra("page");
        keep("{\"kind\":\"host\",\"webview\":\"" + WebView.getCurrentWebViewPackage().versionName + "\"}");
        view.loadUrl("https://" + WebViewAssetLoader.DEFAULT_DOMAIN + "/" + (page == null ? "shelf.html" : page));
    }

    private synchronized void keep(String json) {
        try (OutputStream o = new FileOutputStream(new File(getFilesDir(), "report.jsonl"), true)) {
            o.write((json + "\n").getBytes(StandardCharsets.UTF_8));
        } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    /** The remote's back button closes the detail if the page has one open, and else leaves the app. */
    @Override public void onBackPressed() {
        view.evaluateJavascript("!!(window.back && window.back())", took -> { if (!"true".equals(took)) finish(); });
    }
}
