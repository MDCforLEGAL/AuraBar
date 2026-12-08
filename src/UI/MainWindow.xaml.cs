using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Windows;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media.Animation;
using AuraBar.Core;
using AuraBar.ViewModels;

namespace AuraBar.UI;

/// <summary>
/// Transparent, borderless window that hosts the liquid-glass WebView2 front end at the
/// top-centre of the primary screen. All visuals live in the web layer; this window only
/// owns hotkeys, native drag-and-drop, sizing and window placement.
/// </summary>
public partial class MainWindow : Window
{
    private const double IdleWidth = 420;
    private const double IdleHeight = 150;
    private const double ExpandedHeight = 264;
    private const double IslandTopOffset = 6;
    private const double NotchTopPull = 9;

    private static readonly TimeSpan ResizeDuration = TimeSpan.FromMilliseconds(340);

    private readonly MainViewModel _viewModel;
    private readonly Services.SettingsService _settingsService;
    private readonly Services.ChatHistoryService _chatHistoryService;
    private HotkeyManager? _hotkeys;
    private WebBridge? _bridge;
    private SettingsWindow? _settingsWindow;
    private AiChatWindow? _chatWindow;
    private PcActionOverlayWindow? _pcOverlay;
    private bool _disposed;

    public MainWindow(
        MainViewModel viewModel,
        Services.SettingsService settingsService,
        Services.ChatHistoryService chatHistoryService)
    {
        _viewModel = viewModel;
        _settingsService = settingsService;
        _chatHistoryService = chatHistoryService;

        InitializeComponent();

        Browser.DefaultBackgroundColor = System.Drawing.Color.Transparent;
        Browser.AllowExternalDrop = false;

        DataContext = viewModel;

        Width = IdleWidth;
        Height = IdleHeight;

        _viewModel.PropertyChanged += OnViewModelPropertyChanged;
        _viewModel.PcActionStarted += OnPcActionStarted;
        SizeChanged += OnWindowSizeChanged;
        Loaded += OnWindowLoaded;
        Closed += OnWindowClosed;
    }

    protected override void OnSourceInitialized(EventArgs e)
    {
        base.OnSourceInitialized(e);

        var handle = new WindowInteropHelper(this).Handle;
        _hotkeys = new HotkeyManager(handle);

        RegisterHotkeys();
        _viewModel.HotkeysChanged += OnHotkeysChanged;
    }

    /// <summary>Registers all four rebindable shortcuts from the current settings.</summary>
    private void RegisterHotkeys()
    {
        if (_hotkeys is null)
        {
            return;
        }

        var keybinds = _settingsService.Current.Keybinds;
        var bindings = new List<(string, HotkeyGesture, Action)>();

        AddBinding(bindings, "Toggle AI chat", keybinds.ToggleChat, OnHotkeyPressed);
        AddBinding(bindings, "Quick capture", keybinds.CaptureSelection, OnCaptureHotkeyPressed);
        AddBinding(bindings, "Voice control", keybinds.ToggleVoice,
            () => _viewModel.ToggleVoiceCommand.Execute(null));
        AddBinding(bindings, "Toggle notch", keybinds.ToggleNotch, OnToggleNotchHotkeyPressed);

        var conflicts = _hotkeys.RegisterAll(bindings);

        if (conflicts.Count > 0)
        {
            _viewModel.StatusMessage = "Already in use by another app: " + string.Join(", ", conflicts);
        }
    }

    private static void AddBinding(
        ICollection<(string, HotkeyGesture, Action)> bindings,
        string name,
        string gesture,
        Action callback)
    {
        if (HotkeyGesture.TryParse(gesture, out var parsed))
        {
            bindings.Add((name, parsed, callback));
        }
    }

    private void OnHotkeysChanged(object? sender, EventArgs e) => RegisterHotkeys();

    private async void OnCaptureHotkeyPressed()
    {
        try
        {
            _viewModel.ActiveTab = NotchTab.Ai;
            await _viewModel.CaptureSelectionAsync();
            _bridge?.OpenTab("ai");
            Activate();
            Browser.Focus();
        }
        catch (Exception ex)
        {
            _viewModel.StatusMessage = "Capture hotkey failed: " + ex.Message;
        }
    }

    private void OnToggleNotchHotkeyPressed()
    {
        if (_viewModel.IsNotchShape)
        {
            _viewModel.IsIslandShape = true;
        }
        else
        {
            _viewModel.IsNotchShape = true;
        }

        _bridge?.Refresh();
    }

    private async void OnWindowLoaded(object sender, RoutedEventArgs e)
    {
        Reposition();

        try
        {
            _bridge = new WebBridge(Browser, _viewModel, _settingsService, _chatHistoryService);
            _bridge.ResizeRequested += OnBridgeResizeRequested;
            _bridge.FileDragRequested += OnBridgeFileDragRequested;
            _bridge.SettingsRequested += OnSettingsRequested;
            _bridge.ChatDetachRequested += OnChatDetachRequested;
            await _bridge.InitializeAsync();
        }
        catch (Exception ex)
        {
            _viewModel.StatusMessage = "WebView2 could not start: " + ex.Message;
        }
    }

    private void OnWindowSizeChanged(object sender, SizeChangedEventArgs e) => Reposition();

    private void Reposition()
    {
        var workArea = SystemParameters.WorkArea;
        var width = ActualWidth > 0 ? ActualWidth : Width;

        Left = workArea.Left + ((workArea.Width - width) / 2);
        Top = _viewModel.IsNotchAttached
            ? workArea.Top - NotchTopPull
            : workArea.Top + IslandTopOffset;
    }

    // WM_HOTKEY is dispatched on the UI thread, so no marshalling is required.
    private async void OnHotkeyPressed()
    {
        try
        {
            if (_bridge?.IsExpanded == true)
            {
                _bridge.Collapse();
                return;
            }

            _viewModel.ActiveTab = NotchTab.Ai;
            await _viewModel.CaptureSelectionAsync();

            _bridge?.OpenTab("ai");
            Activate();
            Browser.Focus();
        }
        catch (Exception ex)
        {
            _viewModel.StatusMessage = "Hotkey handling failed: " + ex.Message;
        }
    }

    private void OnBridgeResizeRequested(double width, double height)
    {
        AnimateWindowSize(
            width,
            Math.Clamp(height, 96, 900),
            animate: true);
    }

    private void AnimateWindowSize(double width, double height, bool animate)
    {
        if (!animate)
        {
            BeginAnimation(WidthProperty, null);
            BeginAnimation(HeightProperty, null);
            Width = width;
            Height = height;
            Reposition();
            return;
        }

        var easing = new BackEase { Amplitude = 0.14, EasingMode = EasingMode.EaseOut };

        BeginAnimation(WidthProperty, new DoubleAnimation(width, ResizeDuration)
        {
            EasingFunction = easing,
            FillBehavior = FillBehavior.HoldEnd
        });

        BeginAnimation(HeightProperty, new DoubleAnimation(height, ResizeDuration)
        {
            EasingFunction = easing,
            FillBehavior = FillBehavior.HoldEnd
        });
    }

    private void OnSettingsRequested()
    {
        if (_settingsWindow is { IsLoaded: true })
        {
            _settingsWindow.Activate();
            return;
        }

        _settingsWindow = new SettingsWindow(_viewModel, _settingsService);
        _settingsWindow.Closed += (_, _) => _settingsWindow = null;
        _settingsWindow.Show();
    }

    private void OnChatDetachRequested()
    {
        if (_chatWindow is { IsLoaded: true })
        {
            _chatWindow.Activate();
            return;
        }

        _chatWindow = new AiChatWindow(_viewModel, _chatHistoryService);
        _chatWindow.Closed += (_, _) => _chatWindow = null;
        _chatWindow.Show();
    }

    private void OnPcActionStarted(object? sender, Services.PcCommandPlan plan)
    {
        if (_pcOverlay is { IsLoaded: true })
        {
            _pcOverlay.Close();
        }

        _pcOverlay = new PcActionOverlayWindow(plan);
        _pcOverlay.Closed += (_, _) => _pcOverlay = null;
        _pcOverlay.Show();
    }

    private void OnBridgeFileDragRequested(string path)
    {
        try
        {
            var data = new DataObject(DataFormats.FileDrop, new[] { path });
            DragDrop.DoDragDrop(this, data, DragDropEffects.Copy | DragDropEffects.Move);
        }
        catch (Exception ex)
        {
            _viewModel.StatusMessage = "Could not start the drag: " + ex.Message;
        }
    }

    private void OnWindowKeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key != Key.Escape)
        {
            return;
        }

        _bridge?.Collapse();
        e.Handled = true;
    }

    private void OnDragEnter(object sender, DragEventArgs e) => HandleDrag(e);

    private void OnDragOver(object sender, DragEventArgs e) => HandleDrag(e);

    private void HandleDrag(DragEventArgs e)
    {
        if (e.Data.GetDataPresent(DataFormats.FileDrop))
        {
            e.Effects = DragDropEffects.Copy;
            _viewModel.SetDraggingFiles(true);
        }
        else
        {
            e.Effects = DragDropEffects.None;
        }

        e.Handled = true;
    }

    private void OnDragLeave(object sender, DragEventArgs e)
    {
        _viewModel.SetDraggingFiles(false);
    }

    private void OnFileDrop(object sender, DragEventArgs e)
    {
        _viewModel.SetDraggingFiles(false);

        if (e.Data.GetData(DataFormats.FileDrop) is string[] paths && paths.Length > 0)
        {
            _viewModel.AddFiles(paths);
            _bridge?.OpenTab("files");
            _bridge?.Refresh();
            Activate();
            Browser.Focus();
        }

        e.Handled = true;
    }

    private void OnViewModelPropertyChanged(object? sender, PropertyChangedEventArgs e)
    {
        if (e.PropertyName is nameof(MainViewModel.IsNotchAttached))
        {
            Reposition();
        }
    }

    private void OnWindowClosed(object? sender, EventArgs e)
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;

        _viewModel.PropertyChanged -= OnViewModelPropertyChanged;
        _viewModel.PcActionStarted -= OnPcActionStarted;
        SizeChanged -= OnWindowSizeChanged;
        Loaded -= OnWindowLoaded;
        Closed -= OnWindowClosed;

        if (_bridge is not null)
        {
            _bridge.ResizeRequested -= OnBridgeResizeRequested;
            _bridge.FileDragRequested -= OnBridgeFileDragRequested;
            _bridge.SettingsRequested -= OnSettingsRequested;
            _bridge.ChatDetachRequested -= OnChatDetachRequested;
            _bridge.Dispose();
            _bridge = null;
        }

        _viewModel.HotkeysChanged -= OnHotkeysChanged;

        _hotkeys?.Dispose();
        _hotkeys = null;

        if (_settingsWindow is { IsLoaded: true })
        {
            _settingsWindow.Close();
        }

        if (_chatWindow is { IsLoaded: true })
        {
            _chatWindow.Close();
        }

        if (_pcOverlay is { IsLoaded: true })
        {
            _pcOverlay.Close();
        }

        _viewModel.Dispose();
    }
}
