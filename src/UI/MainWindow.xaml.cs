using System;
using System.ComponentModel;
using System.Windows;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media.Animation;
using AuraBar.Core;
using AuraBar.ViewModels;

namespace AuraBar.UI;

/// <summary>
/// Borderless topmost pill positioned at the top-centre of the primary screen. The window
/// resizes itself with a cubic ease between the idle, hover, AI and settings states.
/// </summary>
public partial class MainWindow : Window
{
    private const double IdleWidth = 300;
    private const double IdleHeight = 46;
    private const double HoverWidth = 430;
    private const double HoverHeight = 58;
    private const double ExpandedWidth = 600;
    private const double ExpandedHeight = 470;
    private const double UpdateWidth = 470;
    private const double UpdateHeight = 120;

    private static readonly TimeSpan ResizeDuration = TimeSpan.FromMilliseconds(280);
    private static readonly TimeSpan FadeDuration = TimeSpan.FromMilliseconds(180);

    private enum BarState
    {
        Idle,
        Hover,
        Active,
        Settings,
        Update
    }

    private readonly MainViewModel _viewModel;
    private HotkeyManager? _hotkeys;
    private BarState _state = BarState.Idle;
    private bool _disposed;

    public MainWindow(MainViewModel viewModel)
    {
        _viewModel = viewModel;

        InitializeComponent();

        DataContext = viewModel;
        Width = IdleWidth;
        Height = IdleHeight;

        _viewModel.PropertyChanged += OnViewModelPropertyChanged;
        SizeChanged += OnWindowSizeChanged;
        Loaded += OnWindowLoaded;
        Closed += OnWindowClosed;
    }

    protected override void OnSourceInitialized(EventArgs e)
    {
        base.OnSourceInitialized(e);

        var handle = new WindowInteropHelper(this).Handle;
        _hotkeys = new HotkeyManager(handle);

        if (!_hotkeys.TryRegister(NativeMethods.ModAlt, NativeMethods.VkSpace, OnHotkeyPressed))
        {
            _viewModel.StatusMessage = "Alt + Space is already registered by another app.";
        }
    }

    private void OnWindowLoaded(object sender, RoutedEventArgs e)
    {
        Reposition();
        SetState(BarState.Idle, animate: false);
    }

    private void OnWindowSizeChanged(object sender, SizeChangedEventArgs e)
    {
        Reposition();
    }

    private void Reposition()
    {
        var workArea = SystemParameters.WorkArea;
        var width = ActualWidth > 0 ? ActualWidth : Width;

        Left = workArea.Left + ((workArea.Width - width) / 2);
        Top = workArea.Top + 10;
    }

    // The WM_HOTKEY callback is dispatched on the UI thread, so no marshalling is required.
    private async void OnHotkeyPressed()
    {
        try
        {
            if (_state is BarState.Active or BarState.Settings)
            {
                CollapseToIdle();
                return;
            }

            _viewModel.IsSettingsOpen = false;
            await _viewModel.CaptureSelectionAsync();

            SetState(BarState.Active);
            Activate();
            FocusPrompt();
        }
        catch (Exception ex)
        {
            _viewModel.StatusMessage = "Hotkey handling failed: " + ex.Message;
        }
    }

    private void FocusPrompt()
    {
        if (_viewModel.IsSettingsOpen)
        {
            return;
        }

        PromptBox.Focus();
        Keyboard.Focus(PromptBox);
    }

    private void SetState(BarState state, bool animate = true)
    {
        _state = state;

        var (width, height) = state switch
        {
            BarState.Hover => (HoverWidth, HoverHeight),
            BarState.Active => (ExpandedWidth, ExpandedHeight),
            BarState.Settings => (ExpandedWidth, ExpandedHeight),
            BarState.Update => (UpdateWidth, UpdateHeight),
            _ => (IdleWidth, IdleHeight)
        };

        AnimateWindowSize(width, height, animate);
        FadePanel(IdleView, state == BarState.Idle, animate);
        FadePanel(HoverView, state == BarState.Hover, animate);
        FadePanel(ActiveView, state is BarState.Active or BarState.Settings, animate);
        FadePanel(UpdateView, state == BarState.Update, animate);
    }

    private void CollapseToIdle()
    {
        // Shrink first so the IsSettingsOpen change below cannot re-expand the bar.
        if (_state != BarState.Idle)
        {
            SetState(BarState.Idle);
        }

        _viewModel.IsSettingsOpen = false;
        _viewModel.StatusMessage = "Ready";

        if (_viewModel.IsUpdateBannerVisible)
        {
            SetState(BarState.Update);
        }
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

        var easing = new CubicEase { EasingMode = EasingMode.EaseOut };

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

    private static void FadePanel(UIElement panel, bool visible, bool animate)
    {
        panel.IsHitTestVisible = visible;

        if (!animate)
        {
            panel.BeginAnimation(OpacityProperty, null);
            panel.Opacity = visible ? 1 : 0;
            return;
        }

        panel.BeginAnimation(OpacityProperty, new DoubleAnimation(visible ? 1 : 0, FadeDuration)
        {
            EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut },
            FillBehavior = FillBehavior.HoldEnd
        });
    }

    private void OnShellMouseEnter(object sender, MouseEventArgs e)
    {
        if (_state == BarState.Idle)
        {
            SetState(BarState.Hover);
        }
    }

    private void OnShellMouseLeave(object sender, MouseEventArgs e)
    {
        if (_state == BarState.Hover)
        {
            SetState(BarState.Idle);
        }
    }

    private void OnWindowKeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Escape)
        {
            CollapseToIdle();
            e.Handled = true;
        }
    }

    private void OnPromptKeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Enter)
        {
            if (_viewModel.AskCommand.CanExecute(null))
            {
                _viewModel.AskCommand.Execute(null);
            }

            e.Handled = true;
        }
    }

    private void OnViewModelPropertyChanged(object? sender, PropertyChangedEventArgs e)
    {
        switch (e.PropertyName)
        {
            case nameof(MainViewModel.Response):
                ResponseScroll.ScrollToEnd();
                break;

            case nameof(MainViewModel.IsUpdateBannerVisible):
                if (_viewModel.IsUpdateBannerVisible)
                {
                    if (_state is BarState.Idle or BarState.Hover)
                    {
                        SetState(BarState.Update);
                    }
                }
                else if (_state == BarState.Update)
                {
                    SetState(BarState.Idle);
                }

                break;

            case nameof(MainViewModel.IsSettingsOpen):
                if (_viewModel.IsSettingsOpen)
                {
                    SetState(BarState.Settings);
                    ApiKeyBox.Password = _viewModel.ApiKey;
                    ApiKeyBox.Focus();
                }
                else if (_state is BarState.Active or BarState.Settings)
                {
                    SetState(BarState.Active);
                    FocusPrompt();
                }

                break;
        }
    }

    private void OnApiKeyChanged(object sender, RoutedEventArgs e)
    {
        _viewModel.ApiKey = ApiKeyBox.Password;
    }

    private void OnCloseClick(object sender, RoutedEventArgs e)
    {
        CollapseToIdle();
    }

    private void OnExitClick(object sender, RoutedEventArgs e)
    {
        Application.Current?.Shutdown();
    }

    private void OnWindowClosed(object? sender, EventArgs e)
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;

        _viewModel.PropertyChanged -= OnViewModelPropertyChanged;
        SizeChanged -= OnWindowSizeChanged;
        Loaded -= OnWindowLoaded;
        Closed -= OnWindowClosed;

        _hotkeys?.Dispose();
        _hotkeys = null;
        _viewModel.Dispose();
    }
}
