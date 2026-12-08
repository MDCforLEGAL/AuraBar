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
    private ClipboardService? _clipboardService;
    private PcControlService? _pcControlService;

    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);

        ShutdownMode = ShutdownMode.OnMainWindowClose;

        var settingsService = new SettingsService();
        var mediaService = new MediaService();
        var aiService = new AiService();
        var textCaptureService = new TextCaptureService();
        var clipboardService = new ClipboardService();
        var updateService = new UpdateService();
        var chatHistoryService = new ChatHistoryService();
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
        MainWindow = window;

        if (settingsService.Current.StartupIntroEnabled)
        {
            var intro = new StartupIntroWindow();
            intro.Finished += (_, _) =>
            {
                window.Show();
                window.Activate();
            };
            intro.Show();
        }
        else
        {
            window.Show();
        }

        _ = mediaService.InitializeAsync();
        _ = viewModel.RunStartupUpdateCheckAsync();
    }

    protected override void OnExit(ExitEventArgs e)
    {
        _pcControlService?.Dispose();
        _clipboardService?.Dispose();
        _mediaService?.Dispose();
        base.OnExit(e);
    }
}
