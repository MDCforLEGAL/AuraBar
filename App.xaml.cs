using System;
using System.Windows;
using AuraBar.Core;
using AuraBar.Services;
using AuraBar.UI;
using AuraBar.ViewModels;

namespace AuraBar;

/// <summary>
/// Application entry point. The window, view model and long-lived services are composed here
/// so the UI stays free of service-location singletons.
/// </summary>
public partial class App : Application
{
    private MediaService? _mediaService;

    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);

        ShutdownMode = ShutdownMode.OnMainWindowClose;

        var settingsService = new SettingsService();
        var mediaService = new MediaService();
        var aiService = new AiService(settingsService);
        var textCaptureService = new TextCaptureService();

        _mediaService = mediaService;

        var viewModel = new MainViewModel(
            settingsService,
            aiService,
            mediaService,
            textCaptureService);

        var window = new MainWindow(viewModel);
        MainWindow = window;
        window.Show();

        _ = mediaService.InitializeAsync();
    }

    protected override void OnExit(ExitEventArgs e)
    {
        _mediaService?.Dispose();
        base.OnExit(e);
    }
}
