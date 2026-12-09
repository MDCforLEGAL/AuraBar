using System;
using System.IO;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Threading;
using AuraBar.Core;
using AuraBar.Services;
using AuraBar.UI;
using AuraBar.ViewModels;
using Forms = System.Windows.Forms;

namespace AuraBar;

/// <summary>
/// Application entry point. The window, view model and long-lived services are composed here
/// so the UI stays free of service-location singletons.
/// </summary>
public partial class App : Application
{
    private MediaService? _mediaService;
    private ClipboardService? _clipboardService;
    private PcControlService? _pcControlService;
    private MainWindow? _mainWindow;
    private Forms.NotifyIcon? _trayIcon;
    private bool _startupComplete;

    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);

        DispatcherUnhandledException += OnDispatcherUnhandledException;
        AppDomain.CurrentDomain.UnhandledException += OnDomainUnhandledException;
        TaskScheduler.UnobservedTaskException += OnUnobservedTaskException;

        try
        {
            Bootstrap();
        }
        catch (Exception ex)
        {
            LogCrash("startup", ex);
            MessageBox.Show(
                "AuraBar could not start.\n\n" + ex.Message +
                "\n\nThe details were written to:\n" + CrashLogPath +
                "\n\nIf the problem continues, delete config.json in %AppData%\\AuraBar and try again.",
                "AuraBar — startup failed",
                MessageBoxButton.OK,
                MessageBoxImage.Error);

            Shutdown(1);
        }
    }

    private void Bootstrap()
    {
        ShutdownMode = ShutdownMode.OnMainWindowClose;

        var settingsService = new SettingsService();
        var mediaService = new MediaService();
        var aiService = new AiService();
        var textCaptureService = new TextCaptureService();
        var clipboardService = new ClipboardService();
        var updateService = new UpdateService();
        var chatHistoryService = new ChatHistoryService();

        // Construction is cheap and must never touch the speech stack. PcControlService only
        // builds its SpeechRecognitionEngine when voice input is actually requested.
        var pcControlService = new PcControlService(mediaService);

        _mediaService = mediaService;
        _clipboardService = clipboardService;
        _pcControlService = pcControlService;

        var viewModel = new MainViewModel(
            settingsService,
            aiService,
            mediaService,
            textCaptureService,
            clipboardService,
            updateService,
            pcControlService);

        var window = new MainWindow(viewModel, settingsService, chatHistoryService);
        _mainWindow = window;
        MainWindow = window;

        // The notch appears first and quietly. No centre-screen intro window sits between
        // launch and a visible bar, so a slow WebView2 host can never leave the app invisible.
        window.Show();
        window.Activate();

        _startupComplete = true;

        CreateTrayIcon();

        _ = mediaService.InitializeAsync();
        _ = viewModel.RunStartupUpdateCheckAsync();
    }

    private void CreateTrayIcon()
    {
        try
        {
            var menu = new Forms.ContextMenuStrip();

            menu.Items.Add("Show Notch", null, (_, _) => Dispatcher.Invoke(() => _mainWindow?.ShowNotchFromTray()));
            menu.Items.Add("Settings", null, (_, _) => Dispatcher.Invoke(() => _mainWindow?.OpenSettingsFromTray()));
            menu.Items.Add(new Forms.ToolStripSeparator());
            menu.Items.Add("Exit", null, (_, _) => Dispatcher.Invoke(ExitFromTray));

            _trayIcon = new Forms.NotifyIcon
            {
                Icon = System.Drawing.SystemIcons.Application,
                Text = "AuraBar — AI notch",
                Visible = true,
                ContextMenuStrip = menu
            };

            _trayIcon.DoubleClick += (_, _) => Dispatcher.Invoke(() => _mainWindow?.ShowNotchFromTray());
        }
        catch (Exception ex)
        {
            // A tray icon is a convenience, never a startup requirement.
            LogCrash("tray", ex);
        }
    }

    private void ExitFromTray()
    {
        _mainWindow?.Close();
        Shutdown();
    }

    private void OnDispatcherUnhandledException(object sender, DispatcherUnhandledExceptionEventArgs e)
    {
        LogCrash("dispatcher", e.Exception);

        if (!_startupComplete)
        {
            e.Handled = true;
            MessageBox.Show(
                "AuraBar could not start.\n\n" + e.Exception.Message +
                "\n\nThe details were written to:\n" + CrashLogPath,
                "AuraBar — startup failed",
                MessageBoxButton.OK,
                MessageBoxImage.Error);

            Shutdown(1);
            return;
        }

        // Keep the bar alive after a UI fault, but leave a record the user can send us.
        e.Handled = true;
    }

    private void OnDomainUnhandledException(object sender, UnhandledExceptionEventArgs e)
    {
        LogCrash("appdomain", e.ExceptionObject as Exception ?? new Exception("Unknown fatal error."));
    }

    private void OnUnobservedTaskException(object? sender, UnobservedTaskExceptionEventArgs e)
    {
        LogCrash("task", e.Exception);
        e.SetObserved();
    }

    private static string CrashLogPath =>
        Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
            "AuraBar",
            "crash.log");

    private static readonly object CrashLogLock = new();

    private static void LogCrash(string source, Exception exception)
    {
        try
        {
            var directory = Path.GetDirectoryName(CrashLogPath)!;
            Directory.CreateDirectory(directory);

            var entry =
                "==== " + DateTimeOffset.Now.ToString("yyyy-MM-dd HH:mm:ss zzz") + " [" + source + "] ====" +
                Environment.NewLine +
                exception +
                Environment.NewLine + Environment.NewLine;

            lock (CrashLogLock)
            {
                File.AppendAllText(CrashLogPath, entry);
            }
        }
        catch
        {
            // Never let logging turn a handled error into a second crash.
        }
    }

    protected override void OnExit(ExitEventArgs e)
    {
        if (_trayIcon is not null)
        {
            _trayIcon.Visible = false;
            _trayIcon.Dispose();
            _trayIcon = null;
        }

        _pcControlService?.Dispose();
        _clipboardService?.Dispose();
        _mediaService?.Dispose();
        base.OnExit(e);
    }
}
