// 42: a list of business forms and a preview of the chosen one. The file's text goes to form.html in WebView2;
// reading and formatting it are the Almide module's (kernels/desk.almd).
//   AtlasForms PAGES FORMDIR                  the app
//   AtlasForms PAGES FORMDIR --check REPORT   chooses every form in turn, twice, writes what the page then shows, quits
using System.Text;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        if (args.Length < 2) return 2;
        ApplicationConfiguration.Initialize();
        var window = new Window(Path.GetFullPath(args[0]), Path.GetFullPath(args[1]), args.Length > 3 && args[2] == "--check" ? args[3] : null);
        Application.Run(window);
        return window.Failed ? 1 : 0;
    }
}

sealed class Window : Form
{
    readonly ListBox list = new() { Dock = DockStyle.Left, Width = 220 };
    readonly WebView2 view = new() { Dock = DockStyle.Fill };
    readonly string pages;
    readonly string? report;
    readonly List<string> said = [];
    readonly Queue<int> todo = new();
    public bool Failed { get; private set; }

    public Window(string pages, string forms, string? report)
    {
        (this.pages, this.report) = (pages, report);
        (Text, ClientSize) = ("帳票のプレビュー", new Size(1000, 640));
        Controls.Add(view); Controls.Add(list);
        foreach (var f in Directory.GetFiles(forms, "*.csv").Order(StringComparer.Ordinal)) list.Items.Add(new Entry(f));
        list.SelectedIndexChanged += (_, _) => Show(list.SelectedItem as Entry);
        if (report != null) for (var turn = 0; turn < 2; turn++) for (var i = 0; i < list.Items.Count; i++) todo.Enqueue(i);
        Load += async (_, _) => { try { await Open(); } catch (Exception e) { End(e.ToString()); } };
    }

    async Task Open()
    {
        var data = Path.Combine(Path.GetTempPath(), "atlas-webview2-" + Environment.ProcessId);
        await view.EnsureCoreWebView2Async(await CoreWebView2Environment.CreateAsync(null, data));
        var core = view.CoreWebView2;
        core.SetVirtualHostNameToFolderMapping("atlas.example", pages, CoreWebView2HostResourceAccessKind.DenyCors);
        core.NavigationStarting += (_, e) => e.Cancel = !e.Uri.StartsWith("https://atlas.example/", StringComparison.Ordinal);
        core.WebMessageReceived += (_, e) => Heard(e.TryGetWebMessageAsString());
        core.Navigate("https://atlas.example/form.html");
        if (report != null) { await Task.Delay(TimeSpan.FromSeconds(90)); End("no answer from the page"); }
    }

    async void Show(Entry? form)
    {
        if (form != null) await view.CoreWebView2.ExecuteScriptAsync($"open_form({JsonSerializer.Serialize(File.ReadAllText(form.Path, Encoding.UTF8))})");
    }

    void Heard(string message)
    {
        said.Add(message);
        var kind = JsonDocument.Parse(message).RootElement.GetProperty("kind").GetString();
        if (kind == "ready" && report == null && list.Items.Count > 0) list.SelectedIndex = 0;
        if (report == null) return;
        if (kind == "error") End(message);
        else if (todo.TryDequeue(out var next)) list.SelectedIndex = next;      // as a click on the list does
        else End(null);
    }

    void End(string? failure)
    {
        if (report == null) { if (failure != null) MessageBox.Show(failure, Text); return; }
        Failed = failure != null;
        File.WriteAllText(report, $"{{\"webview2\":{JsonSerializer.Serialize(view.CoreWebView2?.Environment.BrowserVersionString)},\"dotnet\":{JsonSerializer.Serialize(Environment.Version.ToString())},\"failure\":{JsonSerializer.Serialize(failure)},\"reports\":[{string.Join(",", said)}]}}");
        Close();
    }

    sealed record Entry(string Path) { public override string ToString() => System.IO.Path.GetFileNameWithoutExtension(Path); }
}
